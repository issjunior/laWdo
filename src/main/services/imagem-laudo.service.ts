import path from 'path'
import { readFile, mkdir, access, writeFile, rename, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { processarImagem } from './processador-imagens.service.js'
import { createHash } from 'crypto'
import { app, nativeImage } from 'electron'
import { DomUtils, parseDocument } from 'htmlparser2'
import { executeNonQuery, executeQuery, withTransaction } from '../database/sqlite.js'
import { getLogger } from '../utils/logger.js'
import { configuracaoService } from './configuracao.service.js'
import type { CodigoFalhaImagemImpressao } from '../../shared/types/imagem-laudo.types.js'
import { LIMITES_PREVIA_EDITOR, PERFIL_PREVIA_EDITOR_PADRAO, perfilPreviaEditorValido, LIMITES_FIGURA_LAUDO, PERFIL_FIGURA_LAUDO_PADRAO, perfilFiguraLaudoValido, ajustesFiguraValidos, obterTratamentosFigura } from '../../shared/types/imagem-laudo.types.js'
import type {
  AtualizarOrdemImagemLaudoEntrada,
  ImagemLaudoPersistida,
  ImagemLaudoDuplicada,
  ImagemLaudoResumo,
  MiniaturaImagemLaudo,
  ResultadoReconciliacaoImagensLaudo,
  SalvarImagemLaudoEntrada,
  SalvarImagemLaudoBytesEntrada,
  ImagemEstagiadaLaudo,
  AjustesFigura,
  ImagemPreparadaEditor,
} from '../../shared/types/imagem-laudo.types.js'

const log = getLogger('database')

export class ErroImagemImpressao extends Error {
  constructor(readonly codigo: CodigoFalhaImagemImpressao) {
    super(codigo)
  }
}
const DIRETORIO_IMAGENS = path.join(app.getPath('userData'), 'imagens', 'laudos')

interface ImagemLaudoRow {
  id: string
  laudo_id: string
  nome_arquivo: string
  caminho_relativo: string
  mime_type: string
  tamanho: number
  sha256: string
  legenda: string
  origem: 'local' | 'gdl'
  sequencia: number
  imagem_origem_id: string | null
  ajustes_json: string | null
  disponivel_painel: number
  temporaria_sessao: number
  created_at: string
}

const EXTENSAO_POR_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/webp': 'webp',
}
const LADO_MAXIMO_FOTO_LAUDO = 1600
const QUALIDADE_JPEG_FOTO_LAUDO = 82
const LADO_MAXIMO_PREVIA_EDITOR = 960
const LIMITE_BYTES_ESTAGIO = 256 * 1024 * 1024
type ImagemEstagioInterna = SalvarImagemLaudoBytesEntrada & { thumbnailDataUri: string }
const imagensEstagiadas = new Map<string, Map<string, ImagemEstagioInterna>>()
export const VERSAO_OTIMIZACAO_FOTO_GDL = 'original-local-v1'

function validarIdentificador(valor: string, campo: string): string {
  const normalizado = valor.trim()
  if (!normalizado || !/^[a-zA-Z0-9_-]+$/.test(normalizado)) throw new Error(`${campo} inválido.`)
  return normalizado
}

function interpretarDataUri(dataUri: string): { mimeType: string; bytes: Buffer } {
  const correspondencia = dataUri.match(/^data:(image\/(?:jpeg|png|gif|bmp|webp));base64,([A-Za-z0-9+/=\s]+)$/i)
  if (!correspondencia) throw new Error('Formato de imagem não compatível para armazenamento.')
  const mimeType = correspondencia[1].toLowerCase()
  const bytes = Buffer.from(correspondencia[2].replace(/\s/g, ''), 'base64')
  if (bytes.length === 0) throw new Error('A imagem está vazia.')
  return { mimeType, bytes }
}

async function obterPerfilFiguraLaudo() {
  const valor = await configuracaoService.obter('perfil_figura_laudo')
  return LIMITES_FIGURA_LAUDO[perfilFiguraLaudoValido(valor) ? valor : PERFIL_FIGURA_LAUDO_PADRAO]
}

async function tratarFigura(bytesOriginais: Buffer, mimeOriginal: string, limite: { maiorLado: number; qualidadeJpeg: number }) {
  const resultado = await processarImagem({ bytes: bytesOriginais, mimeOriginal, finalidade: 'figura', formato: 'automatico',
    maiorLado: limite.maiorLado, qualidade: limite.qualidadeJpeg, conservarSeMaior: true })
  return { bytes: Buffer.from(resultado.bytes), mimeType: resultado.mimeType }
}

function caminhoAbsoluto(caminhoRelativo: string): string {
  const absoluto = path.resolve(app.getPath('userData'), caminhoRelativo)
  const raiz = path.resolve(DIRETORIO_IMAGENS)
  if (!absoluto.startsWith(`${raiz}${path.sep}`)) throw new Error('Caminho de imagem inválido.')
  return absoluto
}

function nomeSeguro(nomeArquivo: string): string {
  return path.basename(nomeArquivo).replace(/[^a-zA-Z0-9._-]/g, '_') || 'imagem'
}

export function otimizarFotoGdl(bytesOriginais: Buffer): { mimeType: 'image/jpeg'; bytes: Buffer } {
  const imagem = nativeImage.createFromBuffer(bytesOriginais)
  if (imagem.isEmpty()) throw new Error('A foto do GDL não pôde ser processada.')
  const dimensoes = imagem.getSize()
  if (!dimensoes.width || !dimensoes.height) throw new Error('A foto do GDL possui dimensões inválidas.')
  const maiorLado = Math.max(dimensoes.width, dimensoes.height)
  const imagemAjustada = maiorLado > LADO_MAXIMO_FOTO_LAUDO
    ? imagem.resize({
      width: Math.max(1, Math.round(dimensoes.width * (LADO_MAXIMO_FOTO_LAUDO / maiorLado))),
      height: Math.max(1, Math.round(dimensoes.height * (LADO_MAXIMO_FOTO_LAUDO / maiorLado))),
      quality: 'best',
    })
    : imagem
  const bytesOtimizados = imagemAjustada.toJPEG(QUALIDADE_JPEG_FOTO_LAUDO)
  if (bytesOtimizados.length === 0) throw new Error('A foto do GDL não pôde ser otimizada.')
  return { mimeType: 'image/jpeg', bytes: bytesOtimizados }
}

function criarResumoImagem(registro: ImagemLaudoRow): ImagemLaudoResumo {
  return {
    id: registro.id,
    laudoId: registro.laudo_id,
    nomeArquivo: registro.nome_arquivo,
    mimeType: registro.mime_type,
    tamanho: registro.tamanho,
    sha256: registro.sha256,
    legenda: registro.legenda,
    origem: registro.origem,
    sequencia: registro.sequencia,
    imagemOrigemId: registro.imagem_origem_id,
    createdAt: registro.created_at,
  }
}

export async function listarResumosImagensLaudo(laudoIdEntrada: string): Promise<ImagemLaudoResumo[]> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const registros = await executeQuery<ImagemLaudoRow>(
    'SELECT * FROM imagens_laudo WHERE laudo_id = ? AND disponivel_painel = 1 ORDER BY sequencia, created_at',
    [laudoId],
  )
  return registros.map(criarResumoImagem)
}

/** Só fotos já gravadas no laudo: as que ainda aguardam inserção ficam de fora. */
export async function listarIdsImagensVinculadasLaudo(laudoIdEntrada: string, idsEntrada: string[]): Promise<Set<string>> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const ids = idsEntrada.map(id => validarIdentificador(id, 'Imagem'))
  if (ids.length === 0) return new Set()
  const registros = await executeQuery<Pick<ImagemLaudoRow, 'id'>>(
    `SELECT id FROM imagens_laudo WHERE laudo_id = ? AND id IN (${ids.map(() => '?').join(', ')})`,
    [laudoId, ...ids],
  )
  return new Set(registros.map(registro => registro.id))
}

export async function listarHashesImagensLaudo(laudoIdEntrada: string): Promise<Set<string>> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const registros = await executeQuery<Pick<ImagemLaudoRow, 'sha256'>>(
    'SELECT sha256 FROM imagens_laudo WHERE laudo_id = ?',
    [laudoId],
  )
  return new Set(registros.map(registro => registro.sha256))
}

function extrairIdsDeImagemDoConteudo(conteudo: string): Set<string> {
  const ids = new Set<string>()
  const padrao = /\bdata-image-id\s*=\s*(?:"([^"]+)"|'([^']+)')/gi
  for (const correspondencia of conteudo.matchAll(padrao)) {
    const id = (correspondencia[1] || correspondencia[2] || '').trim()
    if (/^[a-zA-Z0-9_-]+$/.test(id)) ids.add(id)
  }
  return ids
}

/**
 * Versões antigas de um croqui não voltam ao painel. Com o croqui fora do texto, fica visível só a mais recente,
 * para que possa ser reinserida.
 */
async function figurasDeCroquiSubstituidas(laudoId: string, idsPresentes: Set<string>): Promise<Set<string>> {
  const figuras = await executeQuery<{ croqui_id: string; imagem_id: string }>(
    `SELECT f.croqui_id, f.imagem_id FROM croqui_figuras f JOIN croquis_laudo c ON c.id = f.croqui_id
     WHERE c.laudo_id = ? ORDER BY f.croqui_id, f.revisao DESC, f.rowid DESC`,
    [laudoId],
  )
  const noTexto = new Set(figuras.filter(figura => idsPresentes.has(figura.imagem_id)).map(figura => figura.croqui_id))
  const representados = new Set<string>()
  const substituidas = new Set<string>()
  for (const figura of figuras) {
    if (!noTexto.has(figura.croqui_id) && !representados.has(figura.croqui_id)) representados.add(figura.croqui_id)
    else if (!idsPresentes.has(figura.imagem_id)) substituidas.add(figura.imagem_id)
  }
  return substituidas
}

export async function reconciliarImagensLaudo(
  laudoIdEntrada: string,
  conteudoLaudo: string,
): Promise<ResultadoReconciliacaoImagensLaudo> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  if (typeof conteudoLaudo !== 'string') throw new Error('Conteúdo do laudo inválido.')
  const idsInseridos = extrairIdsDeImagemDoConteudo(conteudoLaudo)
  const registros = await executeQuery<ImagemLaudoRow>(
    'SELECT * FROM imagens_laudo WHERE laudo_id = ? ORDER BY sequencia, created_at',
    [laudoId],
  )
  const idsOriginais = new Set(registros.map(registro => registro.imagem_origem_id).filter((id): id is string => Boolean(id)))
  const idsConhecidos = new Set(registros.map(registro => registro.id))
  const caminhos = registros.map(registro => caminhoAbsoluto(registro.caminho_relativo))
  const substituidas = await figurasDeCroquiSubstituidas(laudoId, new Set([...idsInseridos, ...idsOriginais]))
  let recuperadasParaPainel = 0
  let arquivadasComoInseridas = 0
  let arquivosAusentes = 0
  await withTransaction(async () => {
    for (const registro of registros) {
      const deveFicarNoPainel = !idsInseridos.has(registro.id) && !idsOriginais.has(registro.id) && !substituidas.has(registro.id)
      const disponivelEsperado = deveFicarNoPainel ? 1 : 0
      if (registro.disponivel_painel !== disponivelEsperado) {
        await executeNonQuery('UPDATE imagens_laudo SET disponivel_painel = ? WHERE id = ? AND laudo_id = ?', [disponivelEsperado, registro.id, laudoId])
        if (deveFicarNoPainel) recuperadasParaPainel += 1
        else arquivadasComoInseridas += 1
      }
    }
  })
  for (const caminho of caminhos) {
    try { await access(caminho) } catch { arquivosAusentes += 1 }
  }
  const referenciasSemImagem = [...idsInseridos].filter(id => !idsConhecidos.has(id)).length
  if (recuperadasParaPainel || arquivadasComoInseridas || referenciasSemImagem || arquivosAusentes) {
    log.warn('Reconciliação de imagens do laudo encontrou divergências', {
      laudoId,
      recuperadasParaPainel,
      arquivadasComoInseridas,
      referenciasSemImagem,
      arquivosAusentes,
    })
  }
  return { recuperadasParaPainel, arquivadasComoInseridas, referenciasSemImagem, arquivosAusentes }
}

export async function obterMiniaturasImagensLaudo(
  laudoIdEntrada: string,
  idsEntrada: string[],
  opcoes: { larguraMaxima?: number; qualidadeJpeg?: number } = {},
): Promise<MiniaturaImagemLaudo[]> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const ids = [...new Set(idsEntrada.map(id => validarIdentificador(id, 'Imagem')))]
  if (ids.length > 30) throw new Error('Solicite no máximo 30 miniaturas por vez.')
  if (ids.length === 0) return []
  const larguraMaxima = Math.min(2_048, Math.max(1, Math.trunc(opcoes.larguraMaxima ?? 300)))
  const qualidadeJpeg = Math.min(100, Math.max(1, Math.trunc(opcoes.qualidadeJpeg ?? 75)))
  const marcadores = ids.map(() => '?').join(', ')
  const registros = await executeQuery<ImagemLaudoRow>(
    `SELECT * FROM imagens_laudo WHERE laudo_id = ? AND id IN (${marcadores})`,
    [laudoId, ...ids],
  )
  const miniaturas: MiniaturaImagemLaudo[] = []
  const porId = new Map(registros.map(registro => [registro.id, registro]))
  for (const id of ids) {
    try {
      const registro = porId.get(id)
      const estagiada = imagensEstagiadas.get(laudoId)?.get(id)
      if (!registro && !estagiada) continue
      const bytes = registro ? await readFile(caminhoAbsoluto(registro.caminho_relativo)) : Buffer.from(estagiada!.bytes)
      const resultado = await processarImagem({ bytes, mimeOriginal: registro?.mime_type ?? estagiada!.mimeType,
        finalidade: 'miniatura', formato: 'jpeg', largura: larguraMaxima, qualidade: qualidadeJpeg })
      miniaturas.push({ id, thumbnailDataUri: `data:${resultado.mimeType};base64,${Buffer.from(resultado.bytes).toString('base64')}` })
    } catch (error) {
      log.warn('Miniatura da imagem do laudo ausente ou ilegível', { laudoId, imagemId: id, error })
    }
  }
  return miniaturas
}

export async function obterPreviaEditorImagemLaudo(laudoIdEntrada: string, imagemIdEntrada: string, maiorLadoPermitido = LADO_MAXIMO_PREVIA_EDITOR): Promise<string> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  const registro = (await executeQuery<ImagemLaudoRow>(
    'SELECT * FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [imagemId, laudoId],
  ))[0]
  if (!registro) throw new Error('Arquivo local da figura não encontrado.')
  if (!Number.isInteger(maiorLadoPermitido) || maiorLadoPermitido < 1 || maiorLadoPermitido > 1280) throw new Error('Resolução da prévia inválida.')
  const bytes = await readFile(caminhoAbsoluto(registro.caminho_relativo))
  if (createHash('sha256').update(bytes).digest('hex') !== registro.sha256) throw new Error('Arquivo local da figura não passou na verificação de integridade.')
  const resultado = await processarImagem({ bytes, mimeOriginal: registro.mime_type, finalidade: 'previa',
    maiorLado: maiorLadoPermitido, qualidade: 80, formato: ['image/png', 'image/gif'].includes(registro.mime_type) ? 'png' : 'jpeg' })
  return `data:${resultado.mimeType};base64,${Buffer.from(resultado.bytes).toString('base64')}`
}

export async function estagiarImagemLaudoPorBytes(laudoIdEntrada: string, entrada: SalvarImagemLaudoBytesEntrada): Promise<ImagemEstagiadaLaudo> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const id = validarIdentificador(entrada.id, 'Imagem')
  const mimeType = entrada.mimeType.toLowerCase()
  if (!EXTENSAO_POR_MIME[mimeType]) throw new Error('Formato de imagem não compatível.')
  const bytes = Buffer.from(entrada.bytes)
  if (bytes.length === 0) throw new Error('A imagem está vazia.')
  const resultado = await processarImagem({ bytes, mimeOriginal: mimeType, finalidade: 'miniatura', maiorLado: 300,
    qualidade: 75, formato: ['image/png', 'image/gif'].includes(mimeType) ? 'png' : 'jpeg' })
  const total = [...imagensEstagiadas.values()].flatMap(grupo => [...grupo.values()])
    .reduce((soma, item) => soma + item.bytes.byteLength, 0)
  const anterior = imagensEstagiadas.get(laudoId)?.get(id)?.bytes.byteLength ?? 0
  if (total - anterior + bytes.length > LIMITE_BYTES_ESTAGIO) throw new Error('O painel atingiu o limite de imagens temporárias. Insira ou remova algumas fotos.')
  const thumbnailDataUri = `data:${resultado.mimeType};base64,${Buffer.from(resultado.bytes).toString('base64')}`
  const grupo = imagensEstagiadas.get(laudoId) ?? new Map<string, ImagemEstagioInterna>()
  grupo.set(id, { ...entrada, id, mimeType, bytes, thumbnailDataUri })
  imagensEstagiadas.set(laudoId, grupo)
  return {
    id,
    thumbnailDataUri,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    nomeArquivo: entrada.nomeArquivo,
    tamanho: bytes.length,
    legenda: entrada.legenda,
    origem: entrada.origem,
    sequencia: entrada.sequencia,
  }
}

export function listarImagensEstagiadasLaudo(laudoIdEntrada: string): ImagemEstagiadaLaudo[] {
  const grupo = imagensEstagiadas.get(validarIdentificador(laudoIdEntrada, 'Laudo'))
  return [...(grupo?.entries() || [])].map(([id, entrada]) => ({
    id, thumbnailDataUri: entrada.thumbnailDataUri,
    sha256: createHash('sha256').update(entrada.bytes).digest('hex'),
    nomeArquivo: entrada.nomeArquivo, tamanho: entrada.bytes.byteLength,
    legenda: entrada.legenda, origem: entrada.origem, sequencia: entrada.sequencia,
  }))
}

export async function estagiarImagemLaudoPorDataUri(laudoId: string, entrada: SalvarImagemLaudoEntrada): Promise<ImagemEstagiadaLaudo> {
  const { mimeType, bytes } = interpretarDataUri(entrada.dataUri)
  return estagiarImagemLaudoPorBytes(laudoId, {
    id: entrada.id,
    nomeArquivo: entrada.nomeArquivo,
    mimeType,
    bytes,
    legenda: entrada.legenda,
    origem: entrada.origem,
    sequencia: entrada.sequencia,
  })
}

export function descartarImagensEstagiadasLaudo(laudoIdEntrada: string): void {
  imagensEstagiadas.delete(validarIdentificador(laudoIdEntrada, 'Laudo'))
}

export async function limparImagensTemporariasSemReferencia(laudoIdEntrada?: string): Promise<number> {
  const laudoId = laudoIdEntrada ? validarIdentificador(laudoIdEntrada, 'Laudo') : undefined
  if (laudoId) {
    const pendente = await executeQuery<{ id: string }>(
      'SELECT id FROM imagens_laudo WHERE laudo_id = ? AND temporaria_sessao = 1 LIMIT 1', [laudoId],
    )
    if (pendente.length === 0) return 0
  }
  const laudos = await executeQuery<{ id: string; conteudo: string }>(
    laudoId ? 'SELECT id, conteudo FROM laudos WHERE id = ?' : 'SELECT id, conteudo FROM laudos WHERE id IN (SELECT DISTINCT laudo_id FROM imagens_laudo WHERE temporaria_sessao = 1)',
    laudoId ? [laudoId] : [],
  )
  let removidas = 0
  for (const laudo of laudos) {
    const registros = await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE laudo_id = ?', [laudo.id])
    const porId = new Map(registros.map(registro => [registro.id, registro]))
    const preservar = extrairIdsDeImagemDoConteudo(laudo.conteudo || '')
    const fila = [...preservar]
    while (fila.length > 0) {
      const origem = porId.get(fila.pop() || '')?.imagem_origem_id
      if (origem && !preservar.has(origem)) {
        preservar.add(origem)
        fila.push(origem)
      }
    }
    const remover = registros.filter(registro => registro.temporaria_sessao === 1 && !preservar.has(registro.id))
    if (remover.length === 0) continue
    await withTransaction(async () => {
      for (const registro of remover) {
        await executeNonQuery('DELETE FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [registro.id, laudo.id])
      }
    })
    for (const caminho of new Set(remover.map(registro => registro.caminho_relativo))) {
      await removerArquivoSemReferencias(caminho)
    }
    removidas += remover.length
  }
  return removidas
}

async function gravarImagemAtomica(caminho: string, bytes: Buffer): Promise<void> {
  try { await access(caminho); return } catch { /* Ainda não existe. */ }
  await mkdir(path.dirname(caminho), { recursive: true })
  const temporario = `${caminho}.${randomUUID()}.tmp`
  try { await writeFile(temporario, bytes, { flag: 'wx' }); await rename(temporario, caminho) }
  finally { await rm(temporario, { force: true }).catch(() => undefined) }
}

export async function prepararConclusaoImagensLaudo(laudoIdEntrada: string) {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const laudo = (await executeQuery<{ conteudo: string }>('SELECT conteudo FROM laudos WHERE id = ?', [laudoId]))[0]
  if (!laudo) throw new Error('Laudo não encontrado para conclusão.')
  const documento = parseDocument(laudo.conteudo || '')
  for (const exemplo of DomUtils.findAll(elemento => elemento.attribs['data-dummy'] === 'true', documento.children)) DomUtils.removeElement(exemplo)
  const ids = new Set(DomUtils.findAll(elemento => 'data-image-id' in elemento.attribs, documento.children)
    .map(elemento => elemento.attribs['data-image-id'].trim()))
  const registros = await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE laudo_id = ?', [laudoId])
  const porId = new Map(registros.map(registro => [registro.id, registro]))
  const limite = await obterPerfilFiguraLaudo()
  const preparados: Array<{ registro: ImagemLaudoRow; caminhoRelativo: string; mimeType: string; bytes: Buffer; sha256: string }> = []
  for (const id of ids) {
    const registro = porId.get(id)
    if (!registro) throw new Error(`Figura ${id} não está disponível para concluir o laudo.`)
    const originais = await readFile(caminhoAbsoluto(registro.caminho_relativo))
    if (createHash('sha256').update(originais).digest('hex') !== registro.sha256) throw new Error(`Figura ${id} não passou na verificação de integridade.`)
    const tratada = await tratarFigura(originais, registro.mime_type, limite)
    const sha256 = createHash('sha256').update(tratada.bytes).digest('hex')
    const extensao = EXTENSAO_POR_MIME[tratada.mimeType]
    const caminho = path.join(DIRETORIO_IMAGENS, laudoId, `${sha256}.${extensao}`)
    preparados.push({ registro, caminhoRelativo: path.relative(app.getPath('userData'), caminho).replace(/\\/g, '/'),
      mimeType: tratada.mimeType, bytes: tratada.bytes, sha256 })
  }
  return { laudoId, conteudo: laudo.conteudo, registros, ids: [...ids], preparados }
}

export async function concluirImagensLaudo(laudoIdEntrada: string,
  preparacao?: Awaited<ReturnType<typeof prepararConclusaoImagensLaudo>>): Promise<string[]> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const dados = preparacao ?? await prepararConclusaoImagensLaudo(laudoId)
  if (dados.laudoId !== laudoId) throw new Error('Preparação de outro laudo.')
  const [atual] = await executeQuery<{ conteudo: string }>('SELECT conteudo FROM laudos WHERE id = ?', [laudoId])
  const registrosAtuais = await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE laudo_id = ?', [laudoId])
  const ordenar = (registros: ImagemLaudoRow[]) => [...registros].sort((a, b) => a.id.localeCompare(b.id))
  if (atual?.conteudo !== dados.conteudo || JSON.stringify(ordenar(registrosAtuais)) !== JSON.stringify(ordenar(dados.registros))) {
    throw new Error('O laudo ou suas figuras foram alterados durante a preparação. Tente novamente.')
  }
  const { preparados, registros } = dados
  const ids = new Set(dados.ids)
  const laudo = { conteudo: dados.conteudo }
  const caminhosPreparados = new Set<string>()
  try {
    for (const item of preparados) {
      await gravarImagemAtomica(caminhoAbsoluto(item.caminhoRelativo), item.bytes)
      caminhosPreparados.add(item.caminhoRelativo)
    }
    await withTransaction(async () => {
      for (const item of preparados) {
        await executeNonQuery(`UPDATE imagens_laudo SET caminho_relativo = ?, mime_type = ?, tamanho = ?, sha256 = ?,
          imagem_origem_id = NULL, ajustes_json = NULL, disponivel_painel = 0, temporaria_sessao = 0 WHERE id = ? AND laudo_id = ?`,
        [item.caminhoRelativo, item.mimeType, item.bytes.length, item.sha256, item.registro.id, laudoId])
      }
      for (const registro of registros) {
        if (!ids.has(registro.id)) await executeNonQuery('DELETE FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [registro.id, laudoId])
      }
      const conteudoSemVinculos = laudo.conteudo.replace(/\sdata-image-original-id\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
      if (conteudoSemVinculos !== laudo.conteudo) {
        await executeNonQuery('UPDATE laudos SET conteudo = ? WHERE id = ?', [conteudoSemVinculos, laudoId])
      }
    })
  } catch (erro) {
    for (const caminho of caminhosPreparados) await removerArquivoSemReferencias(caminho)
    throw erro
  }
  return [...new Set(registros.map(registro => registro.caminho_relativo))]
}

export async function descartarArquivosConcluidos(laudoId: string, caminhos: string[]): Promise<void> {
  descartarImagensEstagiadasLaudo(laudoId)
  for (const caminho of caminhos) await removerArquivoSemReferencias(caminho)
}

export async function descartarPreparacaoImagens(preparacao: Awaited<ReturnType<typeof prepararConclusaoImagensLaudo>>): Promise<void> {
  for (const caminho of new Set(preparacao.preparados.map(item => item.caminhoRelativo))) await removerArquivoSemReferencias(caminho)
}

export function descartarImagemEstagiadaLaudo(laudoIdEntrada: string, imagemIdEntrada: string): void {
  imagensEstagiadas.get(validarIdentificador(laudoIdEntrada, 'Laudo'))?.delete(validarIdentificador(imagemIdEntrada, 'Imagem'))
}

export function obterImagemEstagiadaLaudo(laudoIdEntrada: string, imagemIdEntrada: string): { id: string; dataUri: string } {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  const entrada = imagensEstagiadas.get(laudoId)?.get(imagemId)
  if (!entrada) throw new Error('Imagem temporária não encontrada.')
  return { id: imagemId, dataUri: `data:${entrada.mimeType};base64,${Buffer.from(entrada.bytes).toString('base64')}` }
}

function lerAjustesFigura(json: string | null | undefined): AjustesFigura | undefined {
  if (!json) return undefined
  try {
    const ajustes: unknown = JSON.parse(json)
    return ajustesFiguraValidos(ajustes) ? ajustes : undefined
  } catch { return undefined }
}

export async function prepararImagemEditorLaudo(
  laudoIdEntrada: string, imagemIdEntrada: string, larguraCss: number, alturaCss: number, densidade: number,
): Promise<ImagemPreparadaEditor> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  if (![larguraCss, alturaCss, densidade].every(Number.isFinite) || larguraCss < 1 || alturaCss < 1 || densidade <= 0) {
    throw new Error('Dimensões de exibição inválidas.')
  }
  const valorPerfil = await configuracaoService.obter('perfil_previa_editor')
  const perfil = perfilPreviaEditorValido(valorPerfil) ? valorPerfil : PERFIL_PREVIA_EDITOR_PADRAO
  const limites = LIMITES_PREVIA_EDITOR[perfil]
  const densidadeAplicada = Math.max(1, Math.min(4, densidade))
  const maiorLado = Math.max(limites.minimo, Math.min(limites.maximo, Math.round(Math.max(larguraCss, alturaCss) * densidadeAplicada)))
  const estagiada = imagensEstagiadas.get(laudoId)?.get(imagemId)
  if (estagiada) {
    await salvarImagemLaudoPorBytes(laudoId, { ...estagiada, permitirDuplicada: true })
  }
  try {
    const previaDataUri = await obterPreviaEditorImagemLaudo(laudoId, imagemId, maiorLado)
    if (estagiada) imagensEstagiadas.get(laudoId)?.delete(imagemId)
    const [registro] = await executeQuery<Pick<ImagemLaudoRow, 'ajustes_json'>>(
      'SELECT ajustes_json FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [imagemId, laudoId],
    )
    const ajustes = lerAjustesFigura(registro?.ajustes_json)
    return { id: imagemId, previaDataUri, maiorLado, ...(ajustes ? { tratamentos: obterTratamentosFigura(ajustes) } : {}) }
  } catch (erro) {
    if (estagiada) await excluirImagemLaudo(laudoId, imagemId)
    throw erro
  }
}

export async function obterImagemLaudoPorId(laudoIdEntrada: string, imagemIdEntrada: string): Promise<ImagemLaudoPersistida> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  const registro = (await executeQuery<ImagemLaudoRow>(
    'SELECT * FROM imagens_laudo WHERE id = ? AND laudo_id = ?',
    [imagemId, laudoId],
  ))[0]
  if (!registro) {
    const estagiada = imagensEstagiadas.get(laudoId)?.get(imagemId)
    if (estagiada) {
      const bytes = Buffer.from(estagiada.bytes)
      return {
        id: imagemId, laudoId, nomeArquivo: estagiada.nomeArquivo, mimeType: estagiada.mimeType,
        tamanho: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
        legenda: estagiada.legenda, origem: estagiada.origem, sequencia: estagiada.sequencia,
        createdAt: new Date().toISOString(), dataUri: `data:${estagiada.mimeType};base64,${bytes.toString('base64')}`,
      }
    }
    const imagemEmOutroLaudo = (await executeQuery<Pick<ImagemLaudoRow, 'id'>>(
      'SELECT id FROM imagens_laudo WHERE id = ?',
      [imagemId],
    ))[0]
    throw new Error(imagemEmOutroLaudo ? 'IMAGEM_DE_OUTRO_LAUDO' : 'IMAGEM_NAO_VINCULADA')
  }
  try {
    const bytes = await readFile(caminhoAbsoluto(registro.caminho_relativo))
    const ajustesFigura = lerAjustesFigura(registro.ajustes_json)
    return {
      ...criarResumoImagem(registro),
      tamanho: bytes.length,
      dataUri: `data:${registro.mime_type};base64,${bytes.toString('base64')}`,
      ...(ajustesFigura ? { ajustesFigura } : {}),
    }
  } catch (error) {
    log.warn('Imagem selecionada para IA ausente ou ilegível', { laudoId, imagemId, error })
    throw new Error('A imagem selecionada não está disponível para descrição.')
  }
}

export async function obterImagemImpressaoLaudo(
  laudoIdEntrada: string, imagemIdEntrada: string, larguraMaxima: number,
): Promise<{ id: string; dataUri: string }> {
  let laudoId: string
  let imagemId: string
  try {
    laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
    imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  } catch {
    throw new ErroImagemImpressao('ENTRADA_INVALIDA')
  }
  if (!Number.isInteger(larguraMaxima) || larguraMaxima < 1 || larguraMaxima > 3000) throw new ErroImagemImpressao('ENTRADA_INVALIDA')
  let registro: ImagemLaudoRow | undefined
  try {
    registro = (await executeQuery<ImagemLaudoRow>(
      'SELECT * FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [imagemId, laudoId],
    ))[0]
  } catch {
    throw new ErroImagemImpressao('CONSULTA_FALHOU')
  }
  if (!registro) throw new ErroImagemImpressao('REGISTRO_AUSENTE')
  let bytesOriginais: Buffer
  try {
    bytesOriginais = await readFile(caminhoAbsoluto(registro.caminho_relativo))
  } catch (erro) {
    throw new ErroImagemImpressao(erro instanceof Error && 'code' in erro && erro.code === 'ENOENT' ? 'ARQUIVO_AUSENTE' : 'LEITURA_FALHOU')
  }
  if (createHash('sha256').update(bytesOriginais).digest('hex') !== registro.sha256) throw new ErroImagemImpressao('INTEGRIDADE_FALHOU')
  let resultado: Awaited<ReturnType<typeof processarImagem>>
  try {
    const limite = await obterPerfilFiguraLaudo()
    const tratada = await tratarFigura(bytesOriginais, registro.mime_type, limite)
    resultado = await processarImagem({ bytes: tratada.bytes, mimeOriginal: tratada.mimeType, finalidade: 'figura',
      largura: larguraMaxima, qualidade: limite.qualidadeJpeg, formato: tratada.mimeType === 'image/jpeg' ? 'jpeg' : 'png', preservarSeCouber: true })
  } catch {
    throw new ErroImagemImpressao('PROCESSAMENTO_FALHOU')
  }
  return { id: imagemId, dataUri: `data:${resultado.mimeType};base64,${Buffer.from(resultado.bytes).toString('base64')}` }
}

export async function salvarImagemLaudo(
  laudoIdEntrada: string,
  entrada: SalvarImagemLaudoEntrada,
): Promise<ImagemLaudoPersistida> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const id = validarIdentificador(entrada.id, 'Imagem')
  const { mimeType, bytes } = interpretarDataUri(entrada.dataUri)
  if (entrada.imagemOrigemId) {
    const imagemOrigemId = validarIdentificador(entrada.imagemOrigemId, 'Imagem de origem')
    if (imagemOrigemId === id) throw new Error('Uma imagem editada não pode ser sua própria origem.')
    const origem = await executeQuery<{ id: string }>('SELECT id FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [imagemOrigemId, laudoId])
    if (origem.length === 0) throw new Error('Imagem de origem não encontrada neste laudo.')
  }
  if (entrada.ajustesJson) {
    let ajustes: unknown
    try { ajustes = JSON.parse(entrada.ajustesJson) } catch { throw new Error('Ajustes da figura inválidos.') }
    if (!ajustesFiguraValidos(ajustes)) throw new Error('Ajustes da figura inválidos.')
  }
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const extensao = EXTENSAO_POR_MIME[mimeType]
  const diretorioLaudo = path.join(DIRETORIO_IMAGENS, laudoId)
  const caminho = path.join(diretorioLaudo, `${sha256}.${extensao}`)
  const caminhoRelativo = path.relative(app.getPath('userData'), caminho).replace(/\\/g, '/')
  const anterior = (await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE id = ?', [id]))[0]

  await gravarImagemAtomica(caminho, bytes)

  await executeNonQuery(
    `INSERT INTO imagens_laudo
      (id, laudo_id, nome_arquivo, caminho_relativo, mime_type, tamanho, sha256, legenda, origem, sequencia, imagem_origem_id, ajustes_json, temporaria_sessao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(id) DO UPDATE SET
       nome_arquivo = excluded.nome_arquivo,
       caminho_relativo = excluded.caminho_relativo,
       mime_type = excluded.mime_type,
       tamanho = excluded.tamanho,
       sha256 = excluded.sha256,
       legenda = excluded.legenda,
       origem = excluded.origem,
       sequencia = excluded.sequencia,
       imagem_origem_id = COALESCE(excluded.imagem_origem_id, imagens_laudo.imagem_origem_id),
       ajustes_json = COALESCE(excluded.ajustes_json, imagens_laudo.ajustes_json),
       disponivel_painel = 1`,
    [id, laudoId, nomeSeguro(entrada.nomeArquivo), caminhoRelativo, mimeType, bytes.length, sha256, entrada.legenda, entrada.origem, entrada.sequencia, entrada.imagemOrigemId ?? null, entrada.ajustesJson ?? null],
  )

  if (anterior && anterior.caminho_relativo !== caminhoRelativo) await removerArquivoSemReferencias(anterior.caminho_relativo)
  const registro = (await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [id, laudoId]))[0]
  if (!registro) throw new Error('Não foi possível reler a imagem armazenada.')
  return { ...criarResumoImagem(registro), tamanho: bytes.length, dataUri: `data:${mimeType};base64,${bytes.toString('base64')}` }
}

export async function salvarImagemLaudoPorBytes(
  laudoIdEntrada: string,
  entrada: SalvarImagemLaudoBytesEntrada,
): Promise<ImagemLaudoResumo | ImagemLaudoDuplicada> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const id = validarIdentificador(entrada.id, 'Imagem')
  const mimeTypeEntrada = entrada.mimeType.toLowerCase()
  if (!EXTENSAO_POR_MIME[mimeTypeEntrada]) throw new Error('Formato de imagem não compatível para armazenamento.')
  const bytesEntrada = Buffer.from(entrada.bytes)
  if (bytesEntrada.length === 0) throw new Error('A imagem está vazia.')
  const mimeType = mimeTypeEntrada
  const bytes = bytesEntrada
  const extensao = EXTENSAO_POR_MIME[mimeType]
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const diretorioLaudo = path.join(DIRETORIO_IMAGENS, laudoId)
  const caminho = path.join(diretorioLaudo, `${sha256}.${extensao}`)
  const caminhoRelativo = path.relative(app.getPath('userData'), caminho).replace(/\\/g, '/')
  const anterior = (await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE id = ?', [id]))[0]
  const duplicada = (await executeQuery<Pick<ImagemLaudoRow, 'id' | 'nome_arquivo' | 'disponivel_painel'>>(
    'SELECT id FROM imagens_laudo WHERE laudo_id = ? AND sha256 = ? AND id != ? LIMIT 1',
    [laudoId, sha256, id],
  ))[0]
  if (duplicada && !entrada.permitirDuplicada) {
    return {
      id: duplicada.id,
      nomeArquivo: duplicada.nome_arquivo,
      localizacao: duplicada.disponivel_painel === 1 ? 'painel' : 'laudo',
    }
  }

  await gravarImagemAtomica(caminho, bytes)
  await executeNonQuery(
    `INSERT INTO imagens_laudo
      (id, laudo_id, nome_arquivo, caminho_relativo, mime_type, tamanho, sha256, legenda, origem, sequencia, temporaria_sessao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(id) DO UPDATE SET
       nome_arquivo = excluded.nome_arquivo,
       caminho_relativo = excluded.caminho_relativo,
       mime_type = excluded.mime_type,
       tamanho = excluded.tamanho,
       sha256 = excluded.sha256,
       legenda = excluded.legenda,
       origem = excluded.origem,
       sequencia = excluded.sequencia,
       disponivel_painel = 1`,
    [id, laudoId, nomeSeguro(entrada.nomeArquivo), caminhoRelativo, mimeType, bytes.length, sha256, entrada.legenda, entrada.origem, entrada.sequencia],
  )
  if (anterior && anterior.caminho_relativo !== caminhoRelativo) await removerArquivoSemReferencias(anterior.caminho_relativo)
  const registro = (await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [id, laudoId]))[0]
  if (!registro) throw new Error('Não foi possível reler a imagem armazenada.')
  return criarResumoImagem(registro)
}

async function removerArquivoSemReferencias(caminhoRelativo: string): Promise<void> {
  const referencias = await executeQuery<{ existe: number }>(
    'SELECT 1 AS existe FROM imagens_laudo WHERE caminho_relativo = ? LIMIT 1',
    [caminhoRelativo],
  )
  if (referencias.length === 0) {
    const caminho = caminhoAbsoluto(caminhoRelativo)
    await rm(caminho, { force: true })
  }
}

export async function excluirImagemLaudo(laudoIdEntrada: string, imagemIdEntrada: string): Promise<void> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  const caminhoRelativo = await withTransaction(async () => {
    const registro = (await executeQuery<ImagemLaudoRow>('SELECT * FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [imagemId, laudoId]))[0]
    if (!registro) return null
    const laudo = (await executeQuery<{ conteudo: string }>('SELECT conteudo FROM laudos WHERE id = ?', [laudoId]))[0]
    if (laudo && extrairIdsDeImagemDoConteudo(laudo.conteudo || '').has(imagemId)) {
      throw new Error('Esta imagem está no laudo salvo e não pode ser excluída permanentemente.')
    }
    const derivados = await executeQuery<{ id: string }>('SELECT id FROM imagens_laudo WHERE imagem_origem_id = ? AND laudo_id = ? LIMIT 1', [imagemId, laudoId])
    if (derivados.length > 0) throw new Error('Esta imagem é a base de uma figura editada e não pode ser excluída.')
    await executeNonQuery('DELETE FROM imagens_laudo WHERE id = ? AND laudo_id = ?', [imagemId, laudoId])
    return registro.caminho_relativo
  })
  if (caminhoRelativo) await removerArquivoSemReferencias(caminhoRelativo)
}

export async function atualizarLegendaImagemLaudo(laudoIdEntrada: string, imagemIdEntrada: string, legenda: string): Promise<void> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  await executeNonQuery('UPDATE imagens_laudo SET legenda = ? WHERE id = ? AND laudo_id = ?', [legenda, imagemId, laudoId])
}

export async function arquivarImagemLaudo(laudoIdEntrada: string, imagemIdEntrada: string): Promise<void> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  await executeNonQuery(
    'UPDATE imagens_laudo SET disponivel_painel = 0 WHERE id = ? AND laudo_id = ?',
    [imagemId, laudoId],
  )
}

export async function disponibilizarImagemLaudo(laudoIdEntrada: string, imagemIdEntrada: string): Promise<void> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  const imagemId = validarIdentificador(imagemIdEntrada, 'Imagem')
  await executeNonQuery(
    'UPDATE imagens_laudo SET disponivel_painel = 1 WHERE id = ? AND laudo_id = ?',
    [imagemId, laudoId],
  )
}

export async function atualizarOrdemImagensLaudo(laudoIdEntrada: string, ordem: AtualizarOrdemImagemLaudoEntrada[]): Promise<void> {
  const laudoId = validarIdentificador(laudoIdEntrada, 'Laudo')
  await withTransaction(async () => {
    for (const item of ordem) {
      const id = validarIdentificador(item.id, 'Imagem')
      await executeNonQuery('UPDATE imagens_laudo SET sequencia = ? WHERE id = ? AND laudo_id = ?', [item.sequencia, id, laudoId])
    }
  })
}
