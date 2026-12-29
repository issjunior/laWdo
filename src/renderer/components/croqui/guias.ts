/** Aderência do objeto arrastado às bordas e aos centros dos vizinhos. */
import { ehAnotacao, FOLHAS_CROQUI } from '@shared/croqui/documento';
import type { DocumentoCroqui } from '@shared/types/croqui.types';
import { limitesDosObjetos, type Retangulo } from './transformacao';
import { ehPintura } from './vinculos';

export interface Guia {
  /** Uma guia em `x` é uma linha vertical. */
  eixo: 'x' | 'y';
  posicao: number;
}

export interface Apoios {
  x: number[];
  y: number[];
}

const emX = ({ x, largura }: Retangulo) => [x, x + largura / 2, x + largura];
const emY = ({ y, altura }: Retangulo) => [y, y + altura / 2, y + altura];

/** Posições a que o conjunto pode aderir: os demais objetos e o centro da folha. */
export function listarApoios(documento: DocumentoCroqui, ids: ReadonlySet<string>): Apoios {
  const folha = FOLHAS_CROQUI[documento.enquadramento];
  const apoios: Apoios = { x: [folha.largura / 2], y: [folha.altura / 2] };
  for (const objeto of documento.objetos) {
    if (ids.has(objeto.id) || ehAnotacao(objeto) || (ehPintura(objeto) && objeto.vinculo)) continue;
    const caixa = limitesDosObjetos([objeto], documento);
    if (!caixa) continue;
    apoios.x.push(...emX(caixa));
    apoios.y.push(...emY(caixa));
  }
  return apoios;
}

function maisProximo(posicoes: number[], apoios: number[], tolerancia: number): { ajuste: number; posicao: number } | null {
  let melhor: { ajuste: number; posicao: number } | null = null;
  for (const posicao of posicoes) {
    for (const apoio of apoios) {
      const ajuste = apoio - posicao;
      if (Math.abs(ajuste) <= tolerancia && (!melhor || Math.abs(ajuste) < Math.abs(melhor.ajuste))) melhor = { ajuste, posicao: apoio };
    }
  }
  return melhor;
}

/** Correção a somar à posição da caixa e as linhas que a explicam. */
export function aderir(caixa: Retangulo, apoios: Apoios, tolerancia: number): { dx: number; dy: number; guias: Guia[] } {
  const x = maisProximo(emX(caixa), apoios.x, tolerancia);
  const y = maisProximo(emY(caixa), apoios.y, tolerancia);
  return {
    dx: x?.ajuste ?? 0,
    dy: y?.ajuste ?? 0,
    guias: [...(x ? [{ eixo: 'x' as const, posicao: x.posicao }] : []), ...(y ? [{ eixo: 'y' as const, posicao: y.posicao }] : [])],
  };
}
