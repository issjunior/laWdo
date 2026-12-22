import { FONTE_REFERENCIA } from './placeholders/referencia.js';

/** Referências, URLs, números de processo e de REP, datas e números isolados. */
export const FONTE_DADO_PROTEGIDO_IA = `${FONTE_REFERENCIA}|${/https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|\b\d{5,7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b|\b(?:REP|RDO|LAUDO)\s*[-:]?\s*\d+[-/]\d{2,4}\b|\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b|\b\d+(?:[.,]\d+)?\b/.source}`;

/**
 * Mascaramento aplicado no processo principal ao que sai para o provedor. O prefixo difere do
 * usado pelo renderer (`DADO_PROTEGIDO`) para que as duas camadas não colidam.
 */
export function criarProtecaoTextoIa() {
  const tokenPorValor = new Map<string, string>();
  const valorPorToken = new Map<string, string>();
  return {
    proteger(texto: string): string {
      return texto.replace(new RegExp(FONTE_DADO_PROTEGIDO_IA, 'gi'), valor => {
        const existente = tokenPorValor.get(valor);
        if (existente) return existente;
        const token = `[[DADO_RESERVADO_${String(tokenPorValor.size + 1).padStart(4, '0')}]]`;
        tokenPorValor.set(valor, token);
        valorPorToken.set(token, valor);
        return token;
      });
    },
    restaurar(texto: string): string {
      return texto.replace(/\[\[DADO_RESERVADO_\d{4,}\]\]/g, token => valorPorToken.get(token) ?? token);
    },
  };
}

export type ProtecaoTextoIa = ReturnType<typeof criarProtecaoTextoIa>;
