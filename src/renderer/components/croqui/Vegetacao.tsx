import { memo } from 'react';
import type { Context } from 'konva/lib/Context';
import type { Shape as FormaKonva } from 'konva/lib/Shape';
import type { ObjetoCroqui } from '@shared/types/croqui.types';
import { vegetacaoDoCruzamento } from './cruzamento';
import { Shape } from './konva';
import { vegetacaoDaVia } from './pista';

const COR_FUNDO = '#5b8a3c';
/** Lado do ladrilho em pixels; desenhado à metade para continuar nítido com aproximação. */
const LADO = 240;
/** Copas fixas [x, y, raio]: a figura é sempre a mesma, na tela e na exportação. */
const COPAS: [number, number, number][] = [
  [18, 26, 30], [84, 12, 24], [142, 38, 34], [210, 16, 27], [50, 82, 36], [116, 92, 28], [186, 88, 33], [236, 66, 22],
  [10, 138, 26], [78, 150, 31], [150, 148, 37], [218, 140, 28], [36, 204, 33], [108, 212, 26], [178, 208, 30], [232, 200, 24],
];

let textura: HTMLCanvasElement | null = null;

function texturaDeCopas(): HTMLCanvasElement | null {
  if (textura) return textura;
  const tela = document.createElement('canvas');
  tela.width = LADO;
  tela.height = LADO;
  const contexto = tela.getContext('2d');
  if (!contexto) return null;
  contexto.fillStyle = COR_FUNDO;
  contexto.fillRect(0, 0, LADO, LADO);
  const disco = (x: number, y: number, raio: number, cor: string) => {
    contexto.fillStyle = cor;
    contexto.beginPath();
    contexto.arc(x, y, raio, 0, Math.PI * 2);
    contexto.fill();
  };
  // Cada copa é repetida nos vizinhos para o ladrilho emendar sem costura.
  for (const [x, y, raio] of COPAS) {
    for (const dx of [-LADO, 0, LADO]) {
      for (const dy of [-LADO, 0, LADO]) {
        disco(x + dx + 5, y + dy + 6, raio, '#365f24');
        disco(x + dx, y + dy, raio, '#4a7c2f');
        disco(x + dx - raio * 0.25, y + dy - raio * 0.3, raio * 0.55, '#679e42');
      }
    }
  }
  textura = tela;
  return tela;
}

const aplicarTextura = (no: FormaKonva | null) => {
  const imagem = no && texturaDeCopas();
  if (imagem) no.fillPatternImage(imagem);
};

/** Todos os trechos giram no mesmo sentido, para as sobreposições não abrirem buracos. */
function orientar(pontos: number[]): [number, number][] {
  const vertices = Array.from({ length: pontos.length / 2 }, (_, i): [number, number] => [pontos[2 * i], pontos[2 * i + 1]]);
  const area = vertices.reduce((soma, [x, y], i) => {
    const [px, py] = vertices[(i + 1) % vertices.length];
    return soma + x * py - px * y;
  }, 0);
  return area < 0 ? vertices.reverse() : vertices;
}

/** Trechos preenchidos com copas de árvores, de uma só vez para não sobrar filete onde se encostam. */
export function Mata({ trechos }: { trechos: number[][] }) {
  const desenhar = (contexto: Context, forma: FormaKonva) => {
    contexto.beginPath();
    for (const trecho of trechos) {
      orientar(trecho).forEach(([x, y], i) => { if (i) contexto.lineTo(x, y); else contexto.moveTo(x, y); });
      contexto.closePath();
    }
    contexto.fillStrokeShape(forma);
  };
  return <Shape ref={aplicarTextura} sceneFunc={desenhar} fill={COR_FUNDO} fillPriority="pattern" fillPatternRepeat="repeat"
    fillPatternScaleX={0.5} fillPatternScaleY={0.5} listening={false} />;
}

/** Passo único, abaixo de todas as pistas, para a mata de uma via não cobrir a vizinha. */
export const Vegetacao = memo(function Vegetacao({ objetos }: { objetos: ObjetoCroqui[] }) {
  const trechos = objetos.flatMap(objeto => {
    if (objeto.tipo === 'via') return vegetacaoDaVia(objeto);
    return objeto.tipo === 'cruzamento' ? vegetacaoDoCruzamento(objeto) : [];
  });
  return trechos.length ? <Mata trechos={trechos} /> : null;
});
