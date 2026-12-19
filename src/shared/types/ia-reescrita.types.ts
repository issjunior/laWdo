/** Instrução de redação usada pela reescrita da seleção. */
import { TAMANHO_MAXIMO_INSTRUCAO_IA } from './ia-figuras.types.js';

export const CHAVE_INSTRUCAO_REESCRITA_IA = 'instrucao_reescrita_ia';

export interface InstrucaoReescritaIa {
  versao: 1;
  instrucao: string;
}

export const INSTRUCAO_REESCRITA_IA_PADRAO: InstrucaoReescritaIa = {
  versao: 1,
  instrucao: 'Reescreva em linguagem técnico-pericial, formal, objetiva e impessoal. Melhore gramática, clareza e coesão. Preserve sentido, dados, medidas, referências e grau de certeza. Não acrescente fatos nem conclusões.',
};

export function instrucaoReescritaIaValida(valor: unknown): valor is InstrucaoReescritaIa {
  if (!valor || typeof valor !== 'object') return false;
  const item = valor as Record<string, unknown>;
  return item.versao === 1
    && typeof item.instrucao === 'string'
    && item.instrucao.trim().length > 0
    && item.instrucao.length <= TAMANHO_MAXIMO_INSTRUCAO_IA;
}
