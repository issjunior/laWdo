// Gramática das referências {{chave}}.

/** Leitura: qualquer conteúdo sem chaves, para que personalizados antigos (acento, espaço) continuem resolvendo. */
const PADRAO_REFERENCIA = /\{\{([^{}]+)\}\}/g
const PADRAO_REFERENCIA_UNICA = /^\{\{([^{}]+)\}\}$/

/** Criação: chaves novas de personalizados. */
export const PADRAO_CRIACAO = /^[a-z0-9_]+$/

/** Para compor padrões maiores que precisem reconhecer referências. */
export const FONTE_REFERENCIA = PADRAO_REFERENCIA.source

export type SegmentoReferencia =
  | { tipo: 'texto'; valor: string }
  | { tipo: 'referencia'; chave: string; original: string }

export function normalizarChave(chave: string): string {
  return chave.trim().toLowerCase()
}

/** Chave de um valor que é exatamente uma referência, como o atributo `data-placeholder`. */
export function lerReferencia(valor: string | null | undefined): string | null {
  return valor?.match(PADRAO_REFERENCIA_UNICA)?.[1].trim() || null
}

export function segmentarReferencias(texto: string): SegmentoReferencia[] {
  const segmentos: SegmentoReferencia[] = []
  let cursor = 0
  for (const correspondencia of texto.matchAll(PADRAO_REFERENCIA)) {
    if (correspondencia.index > cursor) segmentos.push({ tipo: 'texto', valor: texto.slice(cursor, correspondencia.index) })
    segmentos.push({ tipo: 'referencia', chave: correspondencia[1].trim(), original: correspondencia[0] })
    cursor = correspondencia.index + correspondencia[0].length
  }
  if (cursor < texto.length) segmentos.push({ tipo: 'texto', valor: texto.slice(cursor) })
  return segmentos
}

export function localizarReferencias(texto: string): Array<{ chave: string; original: string; indice: number }> {
  return Array.from(texto.matchAll(PADRAO_REFERENCIA), item => ({ chave: item[1].trim(), original: item[0], indice: item.index }))
}

export function extrairReferencias(texto: string): string[] {
  return segmentarReferencias(texto).flatMap(segmento => segmento.tipo === 'referencia' ? [segmento.chave] : [])
}

/** Uma única passada: o texto devolvido por `substituir` não é varrido de novo. */
export function substituirReferencias(texto: string, substituir: (chave: string, original: string) => string): string {
  return texto.replace(PADRAO_REFERENCIA, (original: string, chave: string) => substituir(chave.trim(), original))
}

/** Busca pela chave exata e, na falta dela, sem diferenciar maiúsculas. */
export function criarConsultaPorChave<T>(entradas: Record<string, T>): (chave: string) => T | undefined {
  const exatas = new Map(Object.entries(entradas))
  const normalizadas = new Map<string, T>()
  for (const [chave, valor] of exatas) {
    const normalizada = normalizarChave(chave)
    if (!normalizadas.has(normalizada)) normalizadas.set(normalizada, valor)
  }
  return chave => {
    const normalizada = normalizarChave(chave)
    return exatas.get(chave) ?? exatas.get(normalizada) ?? normalizadas.get(normalizada)
  }
}
