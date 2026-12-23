import { LIMITE_FAIXAS_POR_LADO, LIMITE_SECOES_CROQUI } from '@shared/croqui/documento';
import type { SecaoViaCroqui, ViaCroqui } from '@shared/types/croqui.types';

export type LadoVia = 'faixasEsquerda' | 'faixasDireita';

/** Menor extensão de uma transição, como fração do eixo. */
export const EXTENSAO_MINIMA = 0.02;

const valida = (secao: SecaoViaCroqui) => secao.faixasEsquerda >= 0 && secao.faixasDireita >= 0
  && secao.faixasEsquerda <= LIMITE_FAIXAS_POR_LADO && secao.faixasDireita <= LIMITE_FAIXAS_POR_LADO
  && secao.faixasEsquerda + secao.faixasDireita > 0;

/** Acrescenta ou retira uma faixa em toda a via; `null` quando algum trecho ficaria inválido. */
export function alterarFaixas(via: ViaCroqui, lado: LadoVia, variacao: number): ViaCroqui | null {
  const secoes = via.secoes.map(secao => ({ ...secao, [lado]: secao[lado] + variacao }));
  return secoes.every(valida) ? { ...via, secoes } : null;
}

export function alterarLarguraFaixa(via: ViaCroqui, larguraFaixa: number): ViaCroqui {
  return { ...via, secoes: via.secoes.map(secao => ({ ...secao, larguraFaixa })) };
}

/** Fecha ou abre uma faixa depois da última mudança; `null` quando não há espaço ou faixa para isso. */
export function acrescentarTransicao(via: ViaCroqui, lado: LadoVia, variacao: 1 | -1): ViaCroqui | null {
  const ultima = via.secoes[via.secoes.length - 1];
  const livre = 1 - ultima.fim;
  if (livre < EXTENSAO_MINIMA * 4 || via.secoes.length >= LIMITE_SECOES_CROQUI) return null;
  const posicao = ultima.fim + livre * 0.25;
  const secao = { ...ultima, [lado]: ultima[lado] + variacao, posicao, fim: posicao + Math.min(0.15, livre * 0.35) };
  return valida(secao) ? { ...via, secoes: [...via.secoes, secao] } : null;
}

export function alterarTransicao(via: ViaCroqui, indice: number, lado: LadoVia, valor: number): ViaCroqui | null {
  const secao = { ...via.secoes[indice], [lado]: valor };
  return valida(secao) ? { ...via, secoes: via.secoes.map((item, i) => i === indice ? secao : item) } : null;
}

/** Remove a transição e as seguintes que deixarem de mudar alguma coisa. */
export function removerTransicao(via: ViaCroqui, indice: number): ViaCroqui {
  const secoes: SecaoViaCroqui[] = [];
  via.secoes.forEach((secao, i) => {
    if (i === indice) return;
    const anterior = secoes[secoes.length - 1];
    if (anterior && anterior.faixasEsquerda === secao.faixasEsquerda && anterior.faixasDireita === secao.faixasDireita
      && anterior.larguraFaixa === secao.larguraFaixa) return;
    secoes.push(secao);
  });
  return { ...via, secoes };
}

/** Move uma ponta da transição sem invadir as vizinhas, que permanecem onde estão. */
export function moverTransicao(via: ViaCroqui, indice: number, ponta: 'posicao' | 'fim', t: number): ViaCroqui {
  const secao = via.secoes[indice];
  const minimo = ponta === 'posicao' ? via.secoes[indice - 1].fim : secao.posicao + EXTENSAO_MINIMA;
  const maximo = ponta === 'posicao' ? secao.fim - EXTENSAO_MINIMA : via.secoes[indice + 1]?.posicao ?? 1;
  const valor = Math.max(minimo, Math.min(maximo, t));
  return { ...via, secoes: via.secoes.map((item, i) => i === indice ? { ...item, [ponta]: valor } : item) };
}
