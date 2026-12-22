/** Contratos das ações de IA sobre figuras: legenda e descrição. */

export const CHAVE_INSTRUCOES_FIGURAS_IA = 'instrucoes_figuras_ia';
export const LIMITE_PALAVRAS_MAXIMO = 1_000;
export const TAMANHO_MAXIMO_INSTRUCAO_IA = 2_000;

export type FinalidadeFiguraIa = 'legenda' | 'descricao';
export type DestinoDescricaoIa = 'cursor' | 'abaixo';

export interface InstrucaoFiguraIa {
  instrucao: string;
  maxPalavras: number;
}

export interface InstrucoesFigurasIa {
  versao: 1;
  legenda: InstrucaoFiguraIa;
  descricao: InstrucaoFiguraIa;
}

export const INSTRUCOES_FIGURAS_IA_PADRAO: InstrucoesFigurasIa = {
  versao: 1,
  legenda: {
    instrucao: 'Identifique o elemento principal e o aspecto visível mais relevante em uma frase técnico-pericial, sem prefixo ou numeração.',
    maxPalavras: 15,
  },
  descricao: {
    instrucao: 'Descreva os elementos observáveis, suas características e posições relativas. Evite inferir causas, identidades ou circunstâncias não visíveis.',
    maxPalavras: 100,
  },
};

export function instrucaoFiguraIaValida(valor: unknown): valor is InstrucaoFiguraIa {
  if (!valor || typeof valor !== 'object') return false;
  const item = valor as Record<string, unknown>;
  return typeof item.instrucao === 'string'
    && item.instrucao.trim().length > 0
    && item.instrucao.length <= TAMANHO_MAXIMO_INSTRUCAO_IA
    && Number.isInteger(item.maxPalavras)
    && (item.maxPalavras as number) > 0
    && (item.maxPalavras as number) <= LIMITE_PALAVRAS_MAXIMO;
}

export function instrucoesFigurasIaValidas(valor: unknown): valor is InstrucoesFigurasIa {
  if (!valor || typeof valor !== 'object') return false;
  const instrucoes = valor as Record<string, unknown>;
  return instrucoes.versao === 1
    && instrucaoFiguraIaValida(instrucoes.legenda)
    && instrucaoFiguraIaValida(instrucoes.descricao);
}

/** Sinais soltos, como travessões, não contam como palavra. */
export function contarPalavras(texto: string): number {
  return texto.split(/\s+/).filter(trecho => /[\p{L}\p{N}]/u.test(trecho)).length;
}

export function normalizarTextoFiguraIa(texto: string, finalidade: FinalidadeFiguraIa): string {
  const limpo = texto.trim().replace(/^["“](.*)["”]$/s, '$1').trim();
  if (finalidade === 'descricao') return limpo;
  return limpo.replace(/\s+/g, ' ').replace(/^(?:legenda\s*:\s*)?(?:fig(?:ura|\.)\s*(?:\d+|XX)\s*[:.–—-]\s*)?/i, '').trim();
}

/** Resultado de uma ação sobre figura, igual nos painéis integrados e destacados. */
export type ResultadoFiguraIa =
  | { tipo: 'texto'; texto: string; miniaturaDataUri?: string }
  /** O limite não foi respeitado nem após a correção: nada é aplicado sozinho. */
  | { tipo: 'excesso'; texto: string; limite: number; miniaturaDataUri?: string }
  | { tipo: 'modelo_incompativel'; modelo: { id: string; rotulo: string } | null; mensagem: string }
  | { tipo: 'ocupada' }
  | { tipo: 'erro'; mensagem: string };

export function resultadoFiguraIaValido(valor: unknown): valor is ResultadoFiguraIa {
  if (!valor || typeof valor !== 'object') return false;
  const resultado = valor as Record<string, unknown>;
  const miniaturaValida = resultado.miniaturaDataUri === undefined || typeof resultado.miniaturaDataUri === 'string';
  switch (resultado.tipo) {
    case 'texto': return typeof resultado.texto === 'string' && miniaturaValida;
    case 'excesso': return typeof resultado.texto === 'string' && Number.isInteger(resultado.limite) && miniaturaValida;
    case 'modelo_incompativel': {
      const modelo = resultado.modelo as Record<string, unknown> | null;
      return typeof resultado.mensagem === 'string'
        && (modelo === null || (typeof modelo === 'object' && typeof modelo.id === 'string' && typeof modelo.rotulo === 'string'));
    }
    case 'ocupada': return true;
    case 'erro': return typeof resultado.mensagem === 'string';
    default: return false;
  }
}
