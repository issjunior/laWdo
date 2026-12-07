import type { FormaTratamentoLaudo } from '../utils/perito-tratamento.js'

export type FormatoPlaceholder = 'texto' | 'html' | 'html-inline'

/** 'pdf': token resolvido pelo Chromium, nunca pelo mapa. */
export type OrigemPlaceholder = 'sistema' | 'pdf'

export interface DefinicaoPlaceholder {
  chave: string
  descricao: string
  /** Nome do campo exibido ao usuário em pendências e no índice. */
  rotulo?: string
  categoriaId: string
  formato: FormatoPlaceholder
  origem: OrigemPlaceholder
  exame?: string
  /** Chave base com `_N_`, que vale para qualquer índice. */
  indexado?: boolean
  /** Chaves antigas, aceitas apenas na leitura. */
  aliases?: readonly string[]
}

export interface ValorPlaceholderResolvido {
  chave: string
  valor: string
  preenchido: boolean
  formato: FormatoPlaceholder
}

export type MapaPlaceholdersResolvidos = Record<string, ValorPlaceholderResolvido>

export interface RepPlaceholders {
  numero?: string
  data_requisicao?: string
  prazo?: string
  tipo_solicitacao?: string
  numero_documento?: string
  data_documento?: string
  data_acionamento?: string
  data_chegada?: string
  data_saida?: string
  observacoes?: string
  local_fato?: string
  autoridade_solicitante?: string
  latitude?: string
  longitude?: string
  campos_especificos?: string
}

export interface PeritoPlaceholders {
  nome?: string
  cargo?: string
  especialidade?: string
  lotacao?: string
  matricula?: string
  forma_tratamento?: FormaTratamentoLaudo
}

/** Tudo de que a montagem depende; ela não lê sessão, banco nem DOM. */
export interface ContextoPlaceholders {
  repData: RepPlaceholders
  perito?: PeritoPlaceholders | null
  solicitanteNome?: string
  tipoExameNome?: string
  tipoExameCodigo?: string
  ambienteGdl?: 'producao' | 'homologacao' | null
  placeholdersPersonalizados?: Array<{ chave: string; valor: string }>
}

export interface EntradaResolvedor {
  contexto: ContextoPlaceholders
  /** `campos_especificos` da REP já interpretado. */
  especificos: Record<string, unknown>
  /** Valores já montados; o resolvedor lê e acrescenta, preservando o que fez se falhar. */
  valores: Record<string, string>
  /** Solicitante da REP; sem ele, o informado no exame e, por último, o órgão importado do GDL. */
  nomeSolicitante(informadoNoExame?: unknown): string
}

export interface ResolvedorNatureza {
  codigo: string
  definicoes: readonly DefinicaoPlaceholder[]
  resolver(entrada: EntradaResolvedor): void
}
