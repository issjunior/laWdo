import { ANCORAS_CROQUI } from '@shared/croqui/documento';
import type { ElementoCroqui, ExtremidadeCota, ObjetoCroqui, PontoCroqui } from '@shared/types/croqui.types';

/** Posição das rodas em relação ao centro, como fração do comprimento. */
export const RECUO_RODA = 0.32;

const ANCORAS_LOCAIS: Record<string, { comprimento: number; largura: number }> = {
  centro: { comprimento: 0, largura: 0 },
  'roda-dianteira-esquerda': { comprimento: RECUO_RODA, largura: -0.5 },
  'roda-dianteira-direita': { comprimento: RECUO_RODA, largura: 0.5 },
  'roda-traseira-esquerda': { comprimento: -RECUO_RODA, largura: -0.5 },
  'roda-traseira-direita': { comprimento: -RECUO_RODA, largura: 0.5 },
};

export const NOMES_ANCORAS: Record<string, string> = {
  centro: 'centro',
  'roda-dianteira-esquerda': 'roda dianteira esquerda',
  'roda-dianteira-direita': 'roda dianteira direita',
  'roda-traseira-esquerda': 'roda traseira esquerda',
  'roda-traseira-direita': 'roda traseira direita',
};

const ehElemento = (objeto: ObjetoCroqui): objeto is ElementoCroqui => objeto.tipo === 'automovel' || objeto.tipo === 'poste';

function posicaoAncora(elemento: ElementoCroqui, ancora: string): PontoCroqui {
  const local = ANCORAS_LOCAIS[ancora] ?? ANCORAS_LOCAIS.centro;
  const x = local.comprimento * elemento.comprimento;
  const y = local.largura * elemento.largura;
  const radianos = elemento.rotacao * Math.PI / 180;
  return {
    x: elemento.x + x * Math.cos(radianos) - y * Math.sin(radianos),
    y: elemento.y + x * Math.sin(radianos) + y * Math.cos(radianos),
  };
}

export function posicaoExtremidade(extremidade: ExtremidadeCota, objetos: ObjetoCroqui[]): PontoCroqui {
  if (extremidade.tipo === 'livre') return { x: extremidade.x, y: extremidade.y };
  const alvo = objetos.find(objeto => objeto.id === extremidade.objetoId);
  return alvo && ehElemento(alvo) ? posicaoAncora(alvo, extremidade.ancora) : { x: 0, y: 0 };
}

export function listarAncoras(objetos: ObjetoCroqui[]) {
  return objetos.filter(ehElemento).flatMap(elemento => ANCORAS_CROQUI[elemento.tipo]
    .map(ancora => ({ objetoId: elemento.id, ancora, ...posicaoAncora(elemento, ancora) })));
}

/** No poste o texto sai do centro, para o lado oposto ao das cotas presas, sem encobri-las. */
export function alturaRotulo(elemento: ElementoCroqui, objetos: ObjetoCroqui[]): number {
  if (elemento.tipo !== 'poste') return elemento.y;
  const presa = (ponta: ExtremidadeCota) => ponta.tipo === 'ancora' && ponta.objetoId === elemento.id;
  let inclinacao = 0;
  for (const objeto of objetos) {
    if (objeto.tipo !== 'cota') continue;
    for (const [ponta, oposta] of [[objeto.inicio, objeto.fim], [objeto.fim, objeto.inicio]]) {
      if (presa(ponta)) inclinacao += Math.sign(posicaoExtremidade(oposta, objetos).y - elemento.y);
    }
  }
  const afastamento = elemento.comprimento / 2 + 24;
  return elemento.y + (inclinacao > 0 ? -afastamento : afastamento);
}

/** Extremidade presa à âncora mais próxima dentro da tolerância; caso contrário, ponto livre. */
export function extremidadeEm(ponto: PontoCroqui, objetos: ObjetoCroqui[], tolerancia: number): ExtremidadeCota {
  let melhor: ExtremidadeCota = { tipo: 'livre', x: ponto.x, y: ponto.y };
  let distancia = tolerancia;
  for (const ancora of listarAncoras(objetos)) {
    const atual = Math.hypot(ancora.x - ponto.x, ancora.y - ponto.y);
    if (atual <= distancia) {
      distancia = atual;
      melhor = { tipo: 'ancora', objetoId: ancora.objetoId, ancora: ancora.ancora };
    }
  }
  return melhor;
}
