// Fonte do sistema: a figura não muda quando o aplicativo está sem rede.
export const FONTE_CROQUI = 'Arial';

let medidor: CanvasRenderingContext2D | null = null;

export function larguraTexto(texto: string, tamanho: number, negrito = false): number {
  medidor ??= document.createElement('canvas').getContext('2d');
  if (!medidor) return texto.length * tamanho * 0.6;
  medidor.font = `${negrito ? 'bold ' : ''}${tamanho}px ${FONTE_CROQUI}`;
  return medidor.measureText(texto).width;
}
