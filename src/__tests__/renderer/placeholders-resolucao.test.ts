import { beforeEach, describe, expect, it, vi } from 'vitest'
import { criarSessaoPlaceholders } from '@/lib/placeholders/sessao'
import { buildPdfHeaderConfig } from '@/lib/pdf-header'
import { construirMapaPlaceholdersResolvidos, resolverPlaceholdersExportacao, type ExportacaoContext } from '@/lib/exportacao-placeholders'
import { PLACEHOLDERS_LISTADOS, obterDefinicao, validarChavePersonalizada } from '@shared/placeholders/registro'
import { criarDadosB601 } from '@shared/types/b601.types'

const PERITO_SESSAO = {
  id: '1', username: 'perito', name: 'Perita da Sessão', nome: 'Perita da Sessão', email: 'perita@exemplo.test',
  cargo: 'Perito Criminal', forma_tratamento: 'feminino', lotacao: 'Lotação da Sessão', matricula: '999',
}

const NATUREZAS: Array<[string, Record<string, unknown>]> = [
  ['B-601', { b601: criarDadosB601() }],
  ['B-602', { b602: { pecas: [] } }],
  ['I-801', { i801: { pecas: [] } }],
]

function contexto(
  codigo: string,
  especificos: Record<string, unknown>,
  repData: ExportacaoContext['repData'] = {},
  extras: Partial<ExportacaoContext> = {},
): ExportacaoContext {
  return { ...extras, tipoExameCodigo: codigo, repData: { numero: '1/2026', ...repData, campos_especificos: JSON.stringify(especificos) } }
}

beforeEach(() => vi.mocked(window.sessionStorage.getItem).mockReturnValue(JSON.stringify(PERITO_SESSAO)))

describe.each(NATUREZAS)('dados importados do GDL no %s', (codigo, especificos) => {
  const comGdl = { ...especificos, integracaoGdl: { dadosSolicitacao: { orgao: 'Órgão GDL', autoridade: ' Autoridade GDL ' } } }

  it('usa autoridade e órgão do GDL quando a REP não os informa', () => {
    const mapa = construirMapaPlaceholdersResolvidos(contexto(codigo, comGdl))
    expect(mapa.autoridade_solicitante_rep.valor).toBe('Autoridade GDL')
    expect(mapa.solicitante_nome.valor).toBe('Órgão GDL')
  })

  it('preserva o que foi informado na REP', () => {
    const mapa = construirMapaPlaceholdersResolvidos(contexto(
      codigo, comGdl, { autoridade_solicitante: 'Autoridade da REP' }, { solicitanteNome: 'Solicitante da REP' },
    ))
    expect(mapa.autoridade_solicitante_rep.valor).toBe('Autoridade da REP')
    expect(mapa.solicitante_nome.valor).toBe('Solicitante da REP')
  })

  it('não converte valor externo que não seja texto', () => {
    const mapa = construirMapaPlaceholdersResolvidos(contexto(codigo, {
      ...especificos, integracaoGdl: { dadosSolicitacao: { autoridade: { nome: 'objeto' } } },
    }))
    expect(mapa.autoridade_solicitante_rep.preenchido).toBe(false)
  })
})

describe('órgão solicitante do B-602', () => {
  it.each([
    ['vinculado à REP', 'Vinculado', 'Do exame', 'Vinculado'],
    ['informado no exame', '', 'Do exame', 'Do exame'],
    ['importado do GDL', '', '', 'Órgão GDL'],
  ])('é o mesmo na chave comum, na específica e na tabela quando %s', (_caso, vinculado, noExame, esperado) => {
    const mapa = construirMapaPlaceholdersResolvidos(contexto('B-602', {
      b602: { solicitante_nome: noExame, pecas: [] },
      integracaoGdl: { dadosSolicitacao: { orgao: 'Órgão GDL' } },
    }, {}, { solicitanteNome: vinculado }))
    expect(mapa.solicitante_nome.valor).toBe(esperado)
    expect(mapa.b602_solicitante_nome.valor).toBe(esperado)
    expect(mapa.b602_tabela_dados_investigacao.valor).toContain(esperado)
  })
})

describe('perito gravado no laudo', () => {
  const apresentacao = (perito: Record<string, string>) => ({
    versao: 1,
    cabecalho: {
      primeiraPaginaHabilitada: true, todasPaginasHabilitadas: true,
      primeiraPagina: '<p>{{perito_nome}} | {{perito_matricula}} | {{assinatura}}</p>',
      todasPaginas: '<p>{{perito_nome}} | {{perito_matricula}}</p>',
    },
    fechamento: { habilitado: true, conteudo: '<p>{{perito_nome}} | {{perito_lotacao}}</p>', espacamentoAntesPt: 0 },
    perito,
  })

  async function montar(perito: Record<string, string>) {
    const sessao = criarSessaoPlaceholders({
      repData: { numero: '1/2026' },
      placeholdersPersonalizados: [{ chave: 'assinatura', valor: 'Assina {{perito_nome}}' }],
    })
    const config = await buildPdfHeaderConfig({ usarCopiaLaudo: true, apresentacaoJson: apresentacao(perito), sessao })
    return { sessao, ...config }
  }

  it('não completa dado ausente com o do usuário atual no cabeçalho e fechamento', async () => {
    const saida = await montar({ perito_nome: 'Perito do Laudo' })
    for (const trecho of [saida.cabecalhoPrimeiraPagina, saida.headerTemplate, saida.fechamentoHtml]) {
      expect(trecho).toContain('Perito do Laudo')
      expect(trecho).toContain('XXX')
      expect(trecho).not.toContain('999')
      expect(trecho).not.toContain('Lotação da Sessão')
    }
    // O corpo continua com o perito da sessão.
    expect(saida.sessao.aplicarEmHtml('<p>{{perito_nome}}</p>')).toContain('Perita da Sessão')
  })

  it('aceita o retrato antigo, gravado só com a chave anterior', async () => {
    const saida = await montar({ 'perito.nome': 'Nome Antigo' })
    expect(saida.headerTemplate).toContain('Nome Antigo')
    expect(saida.fechamentoHtml).toContain('Nome Antigo')
    expect(saida.headerTemplate).not.toContain('Perita da Sessão')
  })

  it('aplica o perito do laudo também ao personalizado que o referencia', async () => {
    const saida = await montar({ perito_nome: 'Perito do Laudo' })
    expect(saida.cabecalhoPrimeiraPagina).toContain('Assina Perito do Laudo')
  })
})

describe('especialidade do perito', () => {
  it('não é oferecida, mas conteúdo salvo continua reconhecido e a chave segue reservada', () => {
    expect(PLACEHOLDERS_LISTADOS.map(item => item.chave)).not.toContain('perito_especialidade')
    expect(obterDefinicao('perito.especialidade')?.chave).toBe('perito_especialidade')
    expect(validarChavePersonalizada('perito_especialidade')).not.toBeNull()
    const html = resolverPlaceholdersExportacao('<p>{{perito.especialidade}}</p>', { repData: {} })
    expect(html).toContain('XXX')
    expect(html).not.toContain('{{')
  })
})
