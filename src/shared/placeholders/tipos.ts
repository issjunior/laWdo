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
