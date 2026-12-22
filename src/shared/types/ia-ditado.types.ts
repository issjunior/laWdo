export const TAXA_AMOSTRAGEM_DITADO = 16_000;
export const DURACAO_MAXIMA_DITADO_SEGUNDOS = 120;
export const DURACAO_MINIMA_DITADO_SEGUNDOS = 0.5;
/** Dois minutos de PCM16 mono, com folga para o cabeçalho WAV. */
export const LIMITE_BYTES_AUDIO_DITADO = DURACAO_MAXIMA_DITADO_SEGUNDOS * TAXA_AMOSTRAGEM_DITADO * 2 + 1024;

export interface SolicitacaoTranscricaoIa {
  operationId: string;
  modelo: string;
  /** WAV PCM16, mono, 16 kHz. */
  audio: Uint8Array;
}

export interface TranscricaoIa {
  operationId: string;
  /** Vazia quando não há fala na gravação. */
  transcricao: string;
  modelo: string;
}

const textoCurto = (valor: unknown): boolean => typeof valor === 'string' && Boolean(valor.trim()) && valor.length <= 200;

export function solicitacaoTranscricaoIaValida(valor: unknown): valor is SolicitacaoTranscricaoIa {
  if (!valor || typeof valor !== 'object') return false;
  const solicitacao = valor as Record<string, unknown>;
  return Object.keys(solicitacao).every(chave => ['operationId', 'modelo', 'audio'].includes(chave))
    && textoCurto(solicitacao.operationId)
    && textoCurto(solicitacao.modelo)
    && solicitacao.audio instanceof Uint8Array
    && solicitacao.audio.byteLength > 0
    && solicitacao.audio.byteLength <= LIMITE_BYTES_AUDIO_DITADO;
}

export function transcricaoIaValida(valor: unknown): valor is TranscricaoIa {
  if (!valor || typeof valor !== 'object') return false;
  const resposta = valor as Record<string, unknown>;
  return typeof resposta.operationId === 'string'
    && typeof resposta.transcricao === 'string'
    && typeof resposta.modelo === 'string';
}
