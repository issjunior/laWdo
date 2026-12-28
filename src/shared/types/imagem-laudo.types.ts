import type { ResultadoFiguraIa } from './ia-figuras.types.js'

export interface ImagemLaudoResumo {
  id: string
  laudoId: string
  nomeArquivo: string
  mimeType: string
  tamanho: number
  sha256: string
  legenda: string
  origem: 'local' | 'gdl'
  sequencia: number
  imagemOrigemId?: string | null
  createdAt: string
}

export interface ResultadoAtualizacaoFiguras {
  restauradas: number
  semDescricao: number
  falhasConsulta: number
  erro?: string
}

export type CodigoFalhaImagemImpressao = 'ENTRADA_INVALIDA' | 'CONSULTA_FALHOU' | 'REGISTRO_AUSENTE'
  | 'ARQUIVO_AUSENTE' | 'LEITURA_FALHOU' | 'INTEGRIDADE_FALHOU' | 'PROCESSAMENTO_FALHOU'
  | 'COMUNICACAO_FALHOU' | 'RESPOSTA_INVALIDA' | 'INDETERMINADA'

export interface FalhaImagemImpressao {
  codigo: CodigoFalhaImagemImpressao
}

export function codigoFalhaImagemImpressaoValido(valor: unknown): valor is CodigoFalhaImagemImpressao {
  return valor === 'ENTRADA_INVALIDA' || valor === 'CONSULTA_FALHOU' || valor === 'REGISTRO_AUSENTE'
    || valor === 'ARQUIVO_AUSENTE' || valor === 'LEITURA_FALHOU' || valor === 'INTEGRIDADE_FALHOU'
    || valor === 'PROCESSAMENTO_FALHOU' || valor === 'COMUNICACAO_FALHOU'
    || valor === 'RESPOSTA_INVALIDA' || valor === 'INDETERMINADA'
}

export interface ImagemLaudoPersistida extends ImagemLaudoResumo {
  dataUri: string
  ajustesFigura?: AjustesFigura
}

export const CORES_ANOTACAO = ['branco', 'preto', 'vermelho', 'amarelo', 'azul'] as const
export type CorAnotacao = typeof CORES_ANOTACAO[number]
export const TAMANHOS_ANOTACAO = ['pequeno', 'medio', 'grande'] as const
export type TamanhoAnotacao = typeof TAMANHOS_ANOTACAO[number]

export interface PontoFigura { x: number; y: number }

export interface TextoFigura {
  id: string
  conteudo: string
  x: number
  y: number
  tamanho: TamanhoAnotacao
  cor: CorAnotacao
  /** Com `imagem`, a posição é percentual da foto original; sem o campo (formato antigo), do resultado recortado. */
  referencia?: 'imagem'
}

export const LIMITES_TOM_FIGURA = {
  brilho: { minimo: -100, maximo: 100 },
  contraste: { minimo: -100, maximo: 100 },
  sombras: { minimo: -100, maximo: 100 },
  realces: { minimo: -100, maximo: 100 },
  saturacao: { minimo: -100, maximo: 100 },
  nitidez: { minimo: 0, maximo: 100 },
} as const
export type AjusteTomFigura = keyof typeof LIMITES_TOM_FIGURA
export const AJUSTES_TOM_FIGURA = Object.keys(LIMITES_TOM_FIGURA) as AjusteTomFigura[]

/** Ajustes ausentes são neutros. */
export type TomFigura = Partial<Record<AjusteTomFigura, number>> & { cinza?: boolean; inverter?: boolean }

/** Tratamentos informados abaixo da legenda, na ordem em que aparecem. */
export type TratamentoFigura = AjusteTomFigura | 'cinza' | 'inverter'
export const TRATAMENTOS_FIGURA: readonly TratamentoFigura[] = [...AJUSTES_TOM_FIGURA, 'cinza', 'inverter']

export const TIPOS_MARCACAO_FIGURA = ['seta', 'circulo', 'retangulo', 'numero'] as const
export type TipoMarcacaoFigura = typeof TIPOS_MARCACAO_FIGURA[number]
export const LIMITE_MARCACOES_FIGURA = 40
export const LIMITE_TEXTOS_FIGURA = 20
export const NUMERO_MAXIMO_MARCACAO = 999

const PONTOS_POR_MARCACAO: Record<TipoMarcacaoFigura, number> = { seta: 2, circulo: 4, retangulo: 4, numero: 1 }

/** Pontos em percentual da foto original, para a marcação acompanhar giro, espelhamento e recorte. */
export interface MarcacaoFigura {
  id: string
  tipo: TipoMarcacaoFigura
  /** Seta: início e ponta. Formas: quatro cantos em sequência. Número: centro. */
  pontos: PontoFigura[]
  cor: CorAnotacao
  tamanho: TamanhoAnotacao
  numero?: number
}

export interface AjustesFigura {
  angulo: number
  espelharHorizontal: boolean
  espelharVertical: boolean
  corte: { x: number; y: number; largura: number; altura: number }
  textos?: TextoFigura[]
  tom?: TomFigura
  marcacoes?: MarcacaoFigura[]
  /** Já presentes na imagem de partida, como a de um laudo concluído, que não guarda os ajustes. */
  tratamentosAnteriores?: TratamentoFigura[]
  /** Ausente equivale a ligado. */
  informarTratamento?: boolean
}

const incluido = <T extends string>(lista: readonly T[], valor: unknown): valor is T => typeof valor === 'string' && (lista as readonly string[]).includes(valor)
const entre = (valor: unknown, minimo: number, maximo: number): valor is number => typeof valor === 'number' && Number.isFinite(valor) && valor >= minimo && valor <= maximo
const objeto = (valor: unknown): valor is Record<string, unknown> => Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor)
const idValido = (valor: unknown): valor is string => typeof valor === 'string' && valor.length > 0 && valor.length <= 100
/** Pontos podem cair fora da foto, sobre os cantos em branco de uma imagem girada. */
const LIMITE_COORDENADA = 10_000

function textoFiguraValido(valor: unknown): valor is TextoFigura {
  if (!objeto(valor) || (valor.referencia !== undefined && valor.referencia !== 'imagem')) return false
  const [minimo, maximo] = valor.referencia === 'imagem' ? [-LIMITE_COORDENADA, LIMITE_COORDENADA] : [0, 100]
  return idValido(valor.id)
    && typeof valor.conteudo === 'string' && valor.conteudo.length <= 500
    && entre(valor.x, minimo, maximo) && entre(valor.y, minimo, maximo)
    && incluido(TAMANHOS_ANOTACAO, valor.tamanho) && incluido(CORES_ANOTACAO, valor.cor)
}

function tomFiguraValido(valor: unknown): valor is TomFigura {
  if (!objeto(valor)) return false
  return AJUSTES_TOM_FIGURA.every(ajuste => valor[ajuste] === undefined
    || (Number.isInteger(valor[ajuste]) && entre(valor[ajuste], LIMITES_TOM_FIGURA[ajuste].minimo, LIMITES_TOM_FIGURA[ajuste].maximo)))
    && (valor.cinza === undefined || typeof valor.cinza === 'boolean')
    && (valor.inverter === undefined || typeof valor.inverter === 'boolean')
}

function marcacaoFiguraValida(valor: unknown): valor is MarcacaoFigura {
  if (!objeto(valor) || !incluido(TIPOS_MARCACAO_FIGURA, valor.tipo) || !Array.isArray(valor.pontos)) return false
  return idValido(valor.id) && valor.pontos.length === PONTOS_POR_MARCACAO[valor.tipo]
    && valor.pontos.every(ponto => objeto(ponto) && entre(ponto.x, -LIMITE_COORDENADA, LIMITE_COORDENADA) && entre(ponto.y, -LIMITE_COORDENADA, LIMITE_COORDENADA))
    && incluido(CORES_ANOTACAO, valor.cor) && incluido(TAMANHOS_ANOTACAO, valor.tamanho)
    && (valor.tipo === 'numero' ? Number.isInteger(valor.numero) && entre(valor.numero, 0, NUMERO_MAXIMO_MARCACAO) : valor.numero === undefined)
}

function listaValida<T extends { id: string }>(valor: unknown, limite: number, itemValido: (item: unknown) => item is T): boolean {
  return valor === undefined || (Array.isArray(valor) && valor.length <= limite && valor.every(itemValido)
    && new Set(valor.map(item => item.id)).size === valor.length)
}

export function tratamentosFiguraValidos(valor: unknown): valor is TratamentoFigura[] {
  return Array.isArray(valor) && valor.length <= TRATAMENTOS_FIGURA.length && valor.every(item => incluido(TRATAMENTOS_FIGURA, item))
}

export function obterTratamentosFigura({ tom, tratamentosAnteriores, informarTratamento }: AjustesFigura): TratamentoFigura[] {
  if (informarTratamento === false) return []
  return TRATAMENTOS_FIGURA.filter(tratamento => Boolean(tom?.[tratamento]) || Boolean(tratamentosAnteriores?.includes(tratamento)))
}

export function ajustesFiguraValidos(valor: unknown): valor is AjustesFigura {
  if (!objeto(valor) || !objeto(valor.corte)) return false
  if (!listaValida(valor.textos, LIMITE_TEXTOS_FIGURA, textoFiguraValido)
    || !listaValida(valor.marcacoes, LIMITE_MARCACOES_FIGURA, marcacaoFiguraValida)
    || (valor.tom !== undefined && !tomFiguraValido(valor.tom))
    || (valor.tratamentosAnteriores !== undefined && !tratamentosFiguraValidos(valor.tratamentosAnteriores))
    || (valor.informarTratamento !== undefined && typeof valor.informarTratamento !== 'boolean')) return false
  const { x, y, largura, altura } = valor.corte
  if (!entre(x, 0, 100) || !entre(y, 0, 100) || !entre(largura, 0, 100) || !entre(altura, 0, 100)) return false
  return typeof valor.angulo === 'number' && Number.isFinite(valor.angulo)
    && typeof valor.espelharHorizontal === 'boolean' && typeof valor.espelharVertical === 'boolean'
    && largura > 0 && altura > 0 && x + largura <= 100 && y + altura <= 100
}

export interface MiniaturaImagemLaudo {
  id: string
  thumbnailDataUri: string
}

export type PerfilPreviaEditor = 'economico' | 'equilibrado' | 'nitido'

export type PerfilFiguraLaudo = 'nitido' | 'equilibrado' | 'compacto' | 'maxima_economia'

export const PERFIL_FIGURA_LAUDO_PADRAO: PerfilFiguraLaudo = 'maxima_economia'

export const LIMITES_FIGURA_LAUDO: Record<PerfilFiguraLaudo, { maiorLado: number; qualidadeJpeg: number }> = {
  nitido: { maiorLado: 2048, qualidadeJpeg: 85 },
  equilibrado: { maiorLado: 1600, qualidadeJpeg: 78 },
  compacto: { maiorLado: 1280, qualidadeJpeg: 70 },
  maxima_economia: { maiorLado: 1024, qualidadeJpeg: 62 },
}

export function perfilFiguraLaudoValido(valor: unknown): valor is PerfilFiguraLaudo {
  return valor === 'nitido' || valor === 'equilibrado' || valor === 'compacto' || valor === 'maxima_economia'
}

export const PERFIL_PREVIA_EDITOR_PADRAO: PerfilPreviaEditor = 'economico'

export const LIMITES_PREVIA_EDITOR: Record<PerfilPreviaEditor, { minimo: number; maximo: number }> = {
  economico: { minimo: 480, maximo: 640 },
  equilibrado: { minimo: 640, maximo: 960 },
  nitido: { minimo: 960, maximo: 1280 },
}

export function perfilPreviaEditorValido(valor: unknown): valor is PerfilPreviaEditor {
  return valor === 'economico' || valor === 'equilibrado' || valor === 'nitido'
}

export interface ImagemPreparadaEditor {
  id: string
  previaDataUri: string
  maiorLado: number
  /** Ausente quando a imagem não tem registro de ajustes. */
  tratamentos?: TratamentoFigura[]
}

export interface ImagemEstagiadaLaudo {
  id: string
  thumbnailDataUri: string
  sha256: string
  nomeArquivo: string
  tamanho: number
  legenda: string
  origem: 'local' | 'gdl'
  sequencia: number
}

export interface SalvarImagemLaudoEntrada {
  id: string
  nomeArquivo: string
  dataUri: string
  legenda: string
  origem: 'local' | 'gdl'
  sequencia: number
  imagemOrigemId?: string
  ajustesJson?: string
}

export interface SalvarImagemLaudoBytesEntrada {
  id: string
  nomeArquivo: string
  mimeType: string
  bytes: Uint8Array
  legenda: string
  origem: 'local' | 'gdl'
  sequencia: number
  permitirDuplicada?: boolean
}

export interface ImagemLaudoDuplicada {
  id: string
  nomeArquivo: string
  localizacao: 'painel' | 'laudo'
}

export interface ResultadoReconciliacaoImagensLaudo {
  recuperadasParaPainel: number
  arquivadasComoInseridas: number
  referenciasSemImagem: number
  arquivosAusentes: number
}

export type OperacaoPainelFiguras =
  | 'insertImage'
  | 'insertAll'
  | 'deleteImage'
  | 'deleteFile'
  | 'updateLegenda'
  | 'replaceImage'
  | 'editImage'
  | 'generateCaption'
  | 'applyCaption'
  | 'cancelAi'
  | 'describeFigure'
  | 'refreshHtml'
  | 'commitPairHeight'
  | 'setPairVisualMode';

export interface ResultadoInsercaoFiguras {
  inseridas: string[]
  falhas: Array<{ imagemId: string; mensagem: string }>
}

export interface ResultadoExclusaoArquivoImagem {
  preservarNoPainel: boolean
}

export interface ResultadoOperacaoPainelFiguras {
  solicitacaoId: string
  sucesso: boolean
  valor?: boolean | string | string[] | ResultadoInsercaoFiguras | ResultadoAtualizacaoFiguras | ResultadoExclusaoArquivoImagem | ResultadoFiguraIa | null
  erro?: string
}

export interface AtualizarOrdemImagemLaudoEntrada {
  id: string
  sequencia: number
}
