import { DomUtils, parseDocument } from 'htmlparser2'
import { CAMPOS_DATA_CIVIL_REP, normalizarDataCivil } from '../utils/data-civil.js'
import { montarValores, resolverValores } from '../../shared/placeholders/resolvedor.js'
import { extrairReferencias } from '../../shared/placeholders/referencia.js'
import { criarConsultaPlaceholder } from '../../shared/placeholders/registro.js'
import { laudoService } from './laudo.service.js'
import { placeholderService } from './placeholder.service.js'
import { solicitanteService } from './solicitante.service.js'
import { tipoExameService } from './tipo-exame.service.js'
import type { LaudoRow, REPRow } from '../types/database.js'
import type { AdaptadorAtualizacaoGdl, ImportacaoAtualizacaoGdl } from './gdl-atualizacao-adaptadores.service.js'
import type { PecaBalistica } from '../../shared/types/pecas-balistica.types.js'
import type { DiferencaAtualizacaoRepGdl, MudancaBlocoGdl } from '../../shared/types/atualizacao-rep-gdl.types.js'

export interface EstadoRep {
  rep: REPRow
  especificos: Record<string, unknown>
}

export interface MudancaRep extends MudancaBlocoGdl {
  aplicar: (estado: EstadoRep) => EstadoRep
}

type Assinatura = (estado: EstadoRep) => Promise<string>

const METADADOS_GDL: Record<string, string> = {
  dataExecucaoLaudo: 'Data de execução do laudo',
  dadosSolicitacao: 'Dados da solicitação',
  dadosInvestigacao: 'Dados da investigação',
}

function registro(valor: unknown): Record<string, unknown> {
  return typeof valor === 'object' && valor !== null ? valor as Record<string, unknown> : {}
}

function apresentar(valor: unknown): string {
  if (valor === undefined || valor === null || valor === '') return 'Não preenchido'
  return typeof valor === 'object' ? 'Dados anteriores' : String(valor)
}

export function aplicarMudancas(estado: EstadoRep, mudancas: MudancaRep[]): EstadoRep {
  return mudancas.reduce((atual, mudanca) => mudanca.aplicar(atual), estado)
}

/** Decompõe a importação em mudanças isoladas. Valor vazio no GDL não apaga o local. */
export function listarMudancasBloco(
  rep: REPRow,
  especificos: Record<string, unknown>,
  adaptador: AdaptadorAtualizacaoGdl,
  importacao: ImportacaoAtualizacaoGdl,
  diferencas: DiferencaAtualizacaoRepGdl[],
): MudancaRep[] {
  const chave = adaptador.chaveDados
  const alterarDados = (estado: EstadoRep, alterar: (dados: Record<string, unknown>) => Record<string, unknown>): EstadoRep => (
    { ...estado, especificos: { ...estado.especificos, [chave]: alterar(registro(estado.especificos[chave])) } }
  )

  const gerais = diferencas.flatMap((diferenca): MudancaRep[] => {
    if (diferenca.categoria !== 'campo') return []
    const campo = diferenca.id.slice('campo:'.length)
    const valor = importacao.camposGerais[campo]
    if (campo === 'tipo_exame_id' || !valor?.trim()) return []
    const { rotulo, valorLocal, valorGdl } = diferenca
    if (campo.startsWith(`${chave}_`)) {
      return [{ rotulo, valorLocal, valorGdl, aplicar: estado => alterarDados(estado, dados => adaptador.aplicarCampos(dados, importacao, new Set([diferenca.id]))) }]
    }
    const dado = (CAMPOS_DATA_CIVIL_REP as readonly string[]).includes(campo)
      ? normalizarDataCivil(valor, campo, campo === 'data_requisicao')
      : valor
    return dado === rep[campo as keyof REPRow] ? [] : [{ rotulo, valorLocal, valorGdl, aplicar: estado => ({ ...estado, rep: { ...estado.rep, [campo]: dado } }) }]
  })

  const recebidas = 'pecas' in importacao.camposEspecificos ? importacao.camposEspecificos.pecas as PecaBalistica[] : []
  const pecas = adaptador.listarMudancasPecas(adaptador.obterPecas(registro(especificos[chave])), recebidas)
    .map(({ rotulo, valorLocal, valorGdl, aplicar }): MudancaRep => ({
      rotulo, valorLocal, valorGdl,
      aplicar: estado => alterarDados(estado, dados => ({ ...dados, pecas: aplicar(adaptador.obterPecas(dados)) })),
    }))

  const recebidos = registro(importacao.metadadosIntegracaoGdl)
  const locais = registro(especificos.integracaoGdl)
  const metadados = Object.entries(METADADOS_GDL).flatMap(([campo, rotulo]): MudancaRep[] => {
    const valor = recebidos[campo]
    if (!valor || JSON.stringify(valor) === JSON.stringify(locais[campo])) return []
    return [{
      rotulo, valorLocal: apresentar(locais[campo]), valorGdl: typeof valor === 'object' ? 'Dados do GDL' : String(valor),
      aplicar: estado => ({ ...estado, especificos: { ...estado.especificos, integracaoGdl: { ...registro(estado.especificos.integracaoGdl), [campo]: valor } } }),
    }]
  })

  return [...gerais, ...pecas, ...metadados]
}

/** Retrato do que o bloco exibiria: texto do modelo e valor de cada placeholder contido nele. */
export async function montarAssinaturaBloco(laudo: LaudoRow, rep: REPRow, origem: string): Promise<Assinatura> {
  const personalizados = await placeholderService.findAll()
  const solicitante = rep.solicitante_id ? await solicitanteService.findById(rep.solicitante_id) : null
  const tipoExame = rep.tipo_exame_id ? await tipoExameService.findById(rep.tipo_exame_id) : null

  return async estado => {
    const html = await laudoService.montarBlocoCondicional(laudo, origem, estado.especificos)
    if (html === null) return ''
    const contexto = {
      repData: {
        ...estado.rep,
        latitude: estado.rep.latitude ? String(estado.rep.latitude) : undefined,
        longitude: estado.rep.longitude ? String(estado.rep.longitude) : undefined,
        campos_especificos: JSON.stringify(estado.especificos),
      },
      solicitanteNome: solicitante?.nome ?? '',
      tipoExameNome: tipoExame?.nome,
      tipoExameCodigo: tipoExame?.codigo,
      placeholdersPersonalizados: personalizados,
    }
    const consultar = criarConsultaPlaceholder(resolverValores(montarValores(contexto), contexto))
    const atributos = DomUtils.findAll(no => Boolean(no.attribs['data-placeholder']), parseDocument(html).children)
      .map(no => no.attribs['data-placeholder'])
    const chaves = [...new Set([...extrairReferencias(html), ...atributos.flatMap(extrairReferencias)])]
    return JSON.stringify([html, chaves.map(chaveBloco => [chaveBloco, consultar(chaveBloco)?.valor ?? ''])])
  }
}

/** Menor conjunto de mudanças que deixa o bloco igual ao que ficaria com todas elas. */
export async function reduzirAoBloco(estado: EstadoRep, mudancas: MudancaRep[], assinatura: Assinatura): Promise<MudancaRep[]> {
  const completa = await assinatura(aplicarMudancas(estado, mudancas))
  if (completa === '') throw new Error('Com os dados do GDL, este bloco deixaria de fazer parte do laudo. Use "Atualizar REP".')
  let mantidas = mudancas
  for (const mudanca of mudancas) {
    const sem = mantidas.filter(item => item !== mudanca)
    if (await assinatura(aplicarMudancas(estado, sem)) === completa) mantidas = sem
  }
  return mantidas
}
