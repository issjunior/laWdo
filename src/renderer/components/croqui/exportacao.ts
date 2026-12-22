/** Composição da figura exportada, inteira ou recortada no que foi desenhado. */
import { FOLHAS_CROQUI } from '@shared/croqui/documento';
import type { OrientacaoCroqui } from '@shared/types/croqui.types';
import type { Retangulo } from './transformacao';

/** Margem do recorte em unidades da folha, cerca de 3 mm. */
const MARGEM = 30;
/** Abaixo desta opacidade o pixel é considerado vazio. */
const ALFA_MINIMO = 8;
/** Uma figura mais estreita que isto ficaria mais alta que a página do laudo. */
const PROPORCAO_MINIMA = FOLHAS_CROQUI.retrato.larguraPx / FOLHAS_CROQUI.retrato.alturaPx;

export function limitesOpacos(dados: Uint8ClampedArray, largura: number, altura: number): Retangulo | null {
  let [minX, minY, maxX, maxY] = [largura, altura, -1, -1];
  for (let y = 0; y < altura; y += 1) {
    for (let x = 0; x < largura; x += 1) {
      if (dados[(y * largura + x) * 4 + 3] <= ALFA_MINIMO) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      maxY = y;
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, largura: maxX - minX + 1, altura: maxY - minY + 1 };
}

/** Área do recorte em pixels: o conteúdo com margem, dentro da folha e sem ficar estreito demais. */
export function areaDoRecorte(
  usado: Retangulo, folha: { larguraPx: number; alturaPx: number }, margem: number, minimo: { largura: number; altura: number },
): Retangulo {
  const topo = Math.max(0, Math.floor(usado.y - margem));
  const base = Math.min(folha.alturaPx, Math.ceil(usado.y + usado.altura + margem));
  const altura = Math.min(folha.alturaPx, Math.max(base - topo, Math.ceil(minimo.altura)));
  const esquerda = Math.max(0, Math.floor(usado.x - margem));
  const direita = Math.min(folha.larguraPx, Math.ceil(usado.x + usado.largura + margem));
  const largura = Math.min(folha.larguraPx, Math.max(direita - esquerda, Math.ceil(altura * PROPORCAO_MINIMA), Math.ceil(minimo.largura)));
  const centrado = (inicio: number, fim: number, tamanho: number, maximo: number) => (
    Math.round(Math.min(maximo - tamanho, Math.max(0, (inicio + fim - tamanho) / 2)))
  );
  return { x: centrado(esquerda, direita, largura, folha.larguraPx), y: centrado(topo, base, altura, folha.alturaPx), largura, altura };
}

function novaTela(largura: number, altura: number) {
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  const contexto = tela.getContext('2d');
  if (!contexto) throw new Error('Não foi possível gerar a figura.');
  return { tela, contexto };
}

interface Composicao {
  camadas: HTMLCanvasElement[];
  /** Camada da atribuição e o tamanho do quadro dela, em unidades da folha. */
  credito: { tela: HTMLCanvasElement; largura: number; altura: number } | null;
  orientacao: OrientacaoCroqui;
  recortar: boolean;
}

export async function comporFigura({ camadas, credito, orientacao, recortar }: Composicao): Promise<Uint8Array> {
  const folha = FOLHAS_CROQUI[orientacao];
  const escala = folha.larguraPx / folha.largura;
  const desenho = novaTela(folha.larguraPx, folha.alturaPx);
  camadas.forEach(camada => desenho.contexto.drawImage(camada, 0, 0));
  const quadro = credito && { largura: Math.round(credito.largura * escala), altura: Math.round(credito.altura * escala) };

  let area: Retangulo = { x: 0, y: 0, largura: folha.larguraPx, altura: folha.alturaPx };
  if (recortar) {
    const usado = limitesOpacos(desenho.contexto.getImageData(0, 0, folha.larguraPx, folha.alturaPx).data, folha.larguraPx, folha.alturaPx);
    if (!usado) throw new Error('O croqui está vazio. Desenhe algo antes de exportar.');
    area = areaDoRecorte(usado, folha, MARGEM * escala, quadro ?? { largura: 0, altura: 0 });
  }

  const figura = novaTela(area.largura, area.altura);
  figura.contexto.fillStyle = '#ffffff';
  figura.contexto.fillRect(0, 0, area.largura, area.altura);
  figura.contexto.drawImage(desenho.tela, -area.x, -area.y);
  // A atribuição é copiada do canto da folha para o canto da figura.
  if (credito && quadro) {
    figura.contexto.drawImage(
      credito.tela, folha.larguraPx - quadro.largura, folha.alturaPx - quadro.altura, quadro.largura, quadro.altura,
      area.largura - quadro.largura, area.altura - quadro.altura, quadro.largura, quadro.altura,
    );
  }
  const imagem = await new Promise<Blob | null>(resolver => figura.tela.toBlob(resolver, 'image/png'));
  if (!imagem) throw new Error('Não foi possível gerar a figura.');
  return new Uint8Array(await imagem.arrayBuffer());
}
