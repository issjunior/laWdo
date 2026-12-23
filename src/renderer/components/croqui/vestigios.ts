import { LIMITE_FRAGMENTOS } from '@shared/croqui/documento';
import type { DetritosCroqui, EixoCroqui, FragmentoCroqui, FrenagemCroqui, PontoCroqui } from '@shared/types/croqui.types';
import { centroide } from './geometria';
import { pontoDoEixo } from './pista';

const AMOSTRAS = 40;

export function amostrarEixo(eixo: EixoCroqui): number[] {
  return Array.from({ length: AMOSTRAS + 1 }, (_, i) => pontoDoEixo(eixo, i / AMOSTRAS)).flatMap(p => [p.x, p.y]);
}

/** Traçado em zigue-zague calculado apenas pelos pontos, para se repetir a cada abertura. */
export function tracadoIrregular(pontos: PontoCroqui[], espessura: number): number[] {
  const resultado = [pontos[0].x, pontos[0].y];
  let passo = 0;
  for (let i = 1; i < pontos.length; i += 1) {
    const [de, ate] = [pontos[i - 1], pontos[i]];
    const comprimento = Math.hypot(ate.x - de.x, ate.y - de.y);
    const partes = Math.max(1, Math.round(comprimento / 20));
    for (let parte = 1; parte <= partes; parte += 1) {
      passo += 1;
      const fracao = parte / partes;
      const desvio = parte === partes ? 0 : Math.sin(passo * 2.4) * espessura * 0.8;
      resultado.push(
        de.x + (ate.x - de.x) * fracao - (ate.y - de.y) / (comprimento || 1) * desvio,
        de.y + (ate.y - de.y) * fracao + (ate.x - de.x) / (comprimento || 1) * desvio,
      );
    }
  }
  return resultado;
}

/** Fragmentos sorteados em um círculo; o sorteio ocorre somente na criação, e o resultado é gravado. */
export function sortearFragmentos(centro: PontoCroqui, quantidade: number, tamanho: number, raio: number): FragmentoCroqui[] {
  return Array.from({ length: quantidade }, () => {
    const angulo = Math.random() * Math.PI * 2;
    const distancia = Math.sqrt(Math.random()) * raio;
    return {
      x: Math.round(centro.x + Math.cos(angulo) * distancia),
      y: Math.round(centro.y + Math.sin(angulo) * distancia),
      tamanho: Math.round(tamanho * (0.6 + Math.random() * 0.8)),
      rotacao: Math.round(Math.random() * 360 - 180),
    };
  });
}

export function raioDispersao(detritos: DetritosCroqui): number {
  const centro = centroide(detritos.fragmentos);
  return Math.max(0, ...detritos.fragmentos.map(f => Math.hypot(f.x - centro.x, f.y - centro.y)));
}

export const tamanhoMedio = (detritos: DetritosCroqui) =>
  detritos.fragmentos.reduce((soma, f) => soma + f.tamanho, 0) / detritos.fragmentos.length;

/** Acrescenta ou retira fragmentos do fim; os existentes permanecem onde estão. */
export function alterarQuantidade(detritos: DetritosCroqui, quantidade: number): DetritosCroqui {
  const total = Math.min(LIMITE_FRAGMENTOS, Math.max(1, Math.round(quantidade)));
  const atuais = detritos.fragmentos;
  if (total <= atuais.length) return { ...detritos, fragmentos: atuais.slice(0, total) };
  const novos = sortearFragmentos(centroide(atuais), total - atuais.length, tamanhoMedio(detritos), raioDispersao(detritos) || 100);
  return { ...detritos, fragmentos: [...atuais, ...novos] };
}

export function alterarTamanho(detritos: DetritosCroqui, tamanho: number): DetritosCroqui {
  const razao = tamanho / tamanhoMedio(detritos);
  return { ...detritos, fragmentos: detritos.fragmentos.map(f => ({ ...f, tamanho: Math.max(1, f.tamanho * razao) })) };
}

/** Aproxima ou afasta os fragmentos do centro, sem sortear outra distribuição. */
export function alterarDispersao(detritos: DetritosCroqui, raio: number): DetritosCroqui {
  const atual = raioDispersao(detritos);
  if (!atual) return detritos;
  const centro = centroide(detritos.fragmentos);
  const razao = raio / atual;
  return {
    ...detritos,
    fragmentos: detritos.fragmentos.map(f => ({ ...f, x: centro.x + (f.x - centro.x) * razao, y: centro.y + (f.y - centro.y) * razao })),
  };
}

/** Segunda marca do par, deslocada para a direita do traçado; depois de criada, é independente. */
export function marcaParalela(marca: FrenagemCroqui, afastamento: number): Omit<FrenagemCroqui, 'id' | 'rotulo'> {
  const deslocar = (chave: keyof EixoCroqui, t: number) => {
    const { nx, ny } = pontoDoEixo(marca.eixo, t);
    return { x: marca.eixo[chave].x + nx * afastamento, y: marca.eixo[chave].y + ny * afastamento };
  };
  return {
    tipo: 'frenagem',
    eixo: { inicio: deslocar('inicio', 0), meio: deslocar('meio', 0.5), fim: deslocar('fim', 1) },
    largura: marca.largura,
  };
}
