import {
  DURACAO_MAXIMA_DITADO_SEGUNDOS,
  DURACAO_MINIMA_DITADO_SEGUNDOS,
  TAXA_AMOSTRAGEM_DITADO,
} from '@shared/types/ia-ditado.types';

/** Volume médio abaixo do qual um trecho é silêncio; ajustar com microfone real. */
const LIMIAR_SILENCIO = 0.01;
const AMOSTRAS_POR_TRECHO = TAXA_AMOSTRAGEM_DITADO / 10;
const BYTES_CABECALHO_WAV = 44;

/** Decodifica a gravação já reamostrada para 16 kHz, em mono. */
export async function decodificarAudio(gravacao: Blob): Promise<Float32Array> {
  if (!gravacao.size) return new Float32Array(0);
  const contexto = new OfflineAudioContext(1, 1, TAXA_AMOSTRAGEM_DITADO);
  const audio = await contexto.decodeAudioData(await gravacao.arrayBuffer());
  const canais = Array.from({ length: audio.numberOfChannels }, (_, indice) => audio.getChannelData(indice));
  if (canais.length === 1) return canais[0];
  return canais[0].map((_, i) => canais.reduce((total, canal) => total + canal[i], 0) / canais.length);
}

/** O gravador passa um pouco do limite até parar; o excedente é cortado. */
export function limitarDuracao(amostras: Float32Array): Float32Array {
  return amostras.subarray(0, DURACAO_MAXIMA_DITADO_SEGUNDOS * TAXA_AMOSTRAGEM_DITADO);
}

/** Gravação curta ou muda não é enviada: gera custo e texto inventado. */
export function possuiFalaAudivel(amostras: Float32Array): boolean {
  if (amostras.length < DURACAO_MINIMA_DITADO_SEGUNDOS * TAXA_AMOSTRAGEM_DITADO) return false;
  for (let inicio = 0; inicio < amostras.length; inicio += AMOSTRAS_POR_TRECHO) {
    const trecho = amostras.subarray(inicio, inicio + AMOSTRAS_POR_TRECHO);
    const energia = trecho.reduce((total, valor) => total + valor * valor, 0) / trecho.length;
    if (Math.sqrt(energia) >= LIMIAR_SILENCIO) return true;
  }
  return false;
}

/** WAV PCM16 mono a 16 kHz. */
export function gerarWav(amostras: Float32Array): Uint8Array {
  const bytesDados = amostras.length * 2;
  const buffer = new ArrayBuffer(BYTES_CABECALHO_WAV + bytesDados);
  const visao = new DataView(buffer);
  const marcar = (posicao: number, texto: string) => {
    for (let i = 0; i < texto.length; i += 1) visao.setUint8(posicao + i, texto.charCodeAt(i));
  };
  marcar(0, 'RIFF');
  visao.setUint32(4, 36 + bytesDados, true);
  marcar(8, 'WAVE');
  marcar(12, 'fmt ');
  visao.setUint32(16, 16, true);
  visao.setUint16(20, 1, true);
  visao.setUint16(22, 1, true);
  visao.setUint32(24, TAXA_AMOSTRAGEM_DITADO, true);
  visao.setUint32(28, TAXA_AMOSTRAGEM_DITADO * 2, true);
  visao.setUint16(32, 2, true);
  visao.setUint16(34, 16, true);
  marcar(36, 'data');
  visao.setUint32(40, bytesDados, true);
  amostras.forEach((amostra, i) => {
    const limitada = Math.max(-1, Math.min(1, amostra));
    visao.setInt16(BYTES_CABECALHO_WAV + i * 2, limitada < 0 ? limitada * 0x8000 : limitada * 0x7fff, true);
  });
  return new Uint8Array(buffer);
}
