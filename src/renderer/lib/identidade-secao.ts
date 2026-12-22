import { normalizarTituloSecao } from '@/lib/estrutura-laudo';

export interface SecaoIdentificavel {
  id?: string;
  parentId?: string | null;
  nivel: number;
  titulo: string;
}

/**
 * Identidade estável da seção. Seções sem `id` (ILUSTRAÇÕES criada em tela e laudos legados)
 * usam uma reserva determinística por nível, seção superior, título e repetição.
 */
export function chaveSecao(secoes: readonly SecaoIdentificavel[], indice: number): string {
  const secao = secoes[indice];
  if (secao.id) return secao.id;
  const titulo = normalizarTituloSecao(secao.titulo);
  const repeticao = secoes.slice(0, indice).filter(anterior => anterior.nivel === secao.nivel
    && (anterior.parentId || '') === (secao.parentId || '')
    && normalizarTituloSecao(anterior.titulo) === titulo).length;
  return `legado-${secao.nivel}-${secao.parentId || ''}-${titulo}-${repeticao}`;
}
