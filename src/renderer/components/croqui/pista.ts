import type { PerfilViaCroqui, PontoCroqui, SecaoViaCroqui, SuperficiePistaCroqui, ViaCroqui } from '@shared/types/croqui.types';

export interface Preenchimento {
  pontos: number[];
  cor: string;
}

export interface LinhaPista {
  pontos: number[];
  cor: string;
  largura: number;
  tracejado?: number[];
}

/** Geometria pronta para desenhar: primeiro os preenchimentos, depois as linhas. */
export interface DesenhoPista {
  preenchimentos: Preenchimento[];
  linhas: LinhaPista[];
}

export const CORES_PISTA: Record<SuperficiePistaCroqui, { pista: string; acostamento: string }> = {
  asfalto: { pista: '#52525b', acostamento: '#71717a' },
  terra: { pista: '#a8825c', acostamento: '#c2a27e' },
};
export const COR_CANTEIRO = '#86a873';

export const RECUO_BORDA = 8;
export const AFASTAMENTO_MEIO_FIO = 8;
const BRANCO = '#ffffff';
const AMARELO = '#facc15';

export function linhaBorda(pontos: number[]): LinhaPista {
  return { pontos, cor: BRANCO, largura: 6 };
}

export function linhasMeioFio(pontos: number[]): LinhaPista[] {
  return [{ pontos, cor: '#3f3f46', largura: 18 }, { pontos, cor: '#d4d4d8', largura: 12 }];
}

/** Linha central entre sentidos opostos; `paralela(d)` devolve o trecho deslocado de `d`. */
export function linhasEixo(estilo: PerfilViaCroqui['pintura']['eixo'], paralela: (deslocamento: number) => number[]): LinhaPista[] {
  if (estilo === 'nenhuma') return [];
  if (estilo === 'dupla') return [-7, 7].map(deslocamento => ({ pontos: paralela(deslocamento), cor: AMARELO, largura: 5 }));
  return [{ pontos: paralela(0), cor: AMARELO, largura: 7, tracejado: estilo === 'seccionada' ? [60, 40] : undefined }];
}

export function linhaDivisoria(estilo: PerfilViaCroqui['pintura']['divisorias'], pontos: number[]): LinhaPista[] {
  if (estilo === 'nenhuma') return [];
  return [{ pontos, cor: BRANCO, largura: 5, tracejado: estilo === 'seccionada' ? [50, 50] : undefined }];
}

const AMOSTRAS_EIXO = 64;

export interface AmostraEixo extends PontoCroqui {
  t: number;
  /** Normal unitária para a direita do sentido do eixo. */
  nx: number;
  ny: number;
}

/** Eixo como curva quadrática que passa por `meio`. */
export function pontoDoEixo({ inicio, meio, fim }: ViaCroqui['eixo'], t: number): AmostraEixo {
  const controle = { x: 2 * meio.x - (inicio.x + fim.x) / 2, y: 2 * meio.y - (inicio.y + fim.y) / 2 };
  const u = 1 - t;
  let dx = 2 * u * (controle.x - inicio.x) + 2 * t * (fim.x - controle.x);
  let dy = 2 * u * (controle.y - inicio.y) + 2 * t * (fim.y - controle.y);
  if (!dx && !dy) { dx = fim.x - inicio.x || 1; dy = fim.y - inicio.y; }
  const modulo = Math.hypot(dx, dy);
  return {
    t,
    x: u * u * inicio.x + 2 * u * t * controle.x + t * t * fim.x,
    y: u * u * inicio.y + 2 * u * t * controle.y + t * t * fim.y,
    nx: -dy / modulo,
    ny: dx / modulo,
  };
}

/** Posição ao longo do eixo mais próxima de um ponto do desenho. */
export function posicaoNoEixo(eixo: ViaCroqui['eixo'], ponto: PontoCroqui): number {
  let melhor = 0;
  let distancia = Infinity;
  for (let indice = 0; indice <= AMOSTRAS_EIXO * 4; indice += 1) {
    const amostra = pontoDoEixo(eixo, indice / (AMOSTRAS_EIXO * 4));
    const atual = Math.hypot(amostra.x - ponto.x, amostra.y - ponto.y);
    if (atual < distancia) {
      distancia = atual;
      melhor = amostra.t;
    }
  }
  return melhor;
}

interface Estado {
  /** Quantidades fracionárias durante uma transição. */
  esquerda: number;
  direita: number;
  /** Largura ocupada pelas faixas de cada lado. */
  larguraEsquerda: number;
  larguraDireita: number;
  faixaEsquerda: number;
  faixaDireita: number;
  meioCanteiro: number;
}

const misturar = (de: number, para: number, fator: number) => de + (para - de) * fator;

export function estadoDaVia(via: ViaCroqui, t: number): Estado {
  let indice = 0;
  while (indice + 1 < via.secoes.length && via.secoes[indice + 1].posicao <= t) indice += 1;
  const atual = via.secoes[indice];
  const anterior: SecaoViaCroqui = indice > 0 && t < atual.fim ? via.secoes[indice - 1] : atual;
  const fator = anterior === atual ? 1 : (t - atual.posicao) / (atual.fim - atual.posicao);
  const esquerda = misturar(anterior.faixasEsquerda, atual.faixasEsquerda, fator);
  const direita = misturar(anterior.faixasDireita, atual.faixasDireita, fator);
  const faixa = misturar(anterior.larguraFaixa, atual.larguraFaixa, fator);
  return {
    esquerda,
    direita,
    larguraEsquerda: esquerda * faixa,
    larguraDireita: direita * faixa,
    faixaEsquerda: faixa,
    faixaDireita: faixa,
    // O canteiro se fecha junto com o último sentido oposto.
    meioCanteiro: via.canteiro / 2 * Math.min(1, esquerda, direita),
  };
}

/** Abaixo desta fração a faixa em formação ou extinção ainda não recebe divisória. */
const FRACAO_MINIMA_DIVISORIA = 0.25;

/** Sobreposição sob a pista, para não sobrar fresta entre a mata e a borda. */
export const SOBRA_VEGETACAO = 2;

/** Faixas de mata além das bordas, cada uma como um polígono próprio. */
export function vegetacaoDaVia(via: ViaCroqui): number[][] {
  if (!via.vegetacaoEsquerda && !via.vegetacaoDireita) return [];
  const posicoes = new Set(Array.from({ length: AMOSTRAS_EIXO + 1 }, (_, indice) => indice / AMOSTRAS_EIXO));
  for (const secao of via.secoes) {
    posicoes.add(secao.posicao);
    posicoes.add(secao.fim);
  }
  const amostras = [...posicoes].sort((a, b) => a - b).map(t => ({ ...pontoDoEixo(via.eixo, t), estado: estadoDaVia(via, t) }));
  return [
    { lado: 1, largura: via.vegetacaoDireita, acostamento: via.acostamentoDireita },
    { lado: -1, largura: via.vegetacaoEsquerda, acostamento: via.acostamentoEsquerda },
  ].filter(item => item.largura > 0).map(({ lado, largura, acostamento }) => {
    const linha = (afastamento: number, trecho: typeof amostras) => trecho.flatMap(a => {
      const d = lado * (a.estado.meioCanteiro + (lado > 0 ? a.estado.larguraDireita : a.estado.larguraEsquerda) + acostamento + afastamento);
      return [a.x + a.nx * d, a.y + a.ny * d];
    });
    return [...linha(-SOBRA_VEGETACAO, amostras), ...linha(largura, [...amostras].reverse())];
  });
}

export function desenharVia(via: ViaCroqui): DesenhoPista {
  const posicoes = new Set(Array.from({ length: AMOSTRAS_EIXO + 1 }, (_, indice) => indice / AMOSTRAS_EIXO));
  for (const secao of via.secoes) {
    posicoes.add(secao.posicao);
    posicoes.add(secao.fim);
  }
  const amostras = [...posicoes].sort((a, b) => a - b)
    .map(t => ({ ...pontoDoEixo(via.eixo, t), estado: estadoDaVia(via, t) }));
  type Amostra = (typeof amostras)[number];
  type Deslocamento = (amostra: Amostra) => number;

  const paralela = (deslocamento: Deslocamento, trecho: Amostra[] = amostras) => trecho.flatMap(a => {
    const d = deslocamento(a);
    return [a.x + a.nx * d, a.y + a.ny * d];
  });
  const faixaEntre = (de: Deslocamento, ate: Deslocamento) => [...paralela(de), ...paralela(ate, [...amostras].reverse())];
  /** Trechos contínuos em que a condição vale; cada um vira uma linha independente. */
  const trechos = (condicao: (estado: Estado) => boolean) => {
    const resultado: Amostra[][] = [];
    let aberto: Amostra[] = [];
    for (const amostra of amostras) {
      if (condicao(amostra.estado)) aberto.push(amostra);
      else if (aberto.length) {
        resultado.push(aberto);
        aberto = [];
      }
    }
    if (aberto.length) resultado.push(aberto);
    return resultado.filter(trecho => trecho.length > 1);
  };

  const pistaDireita: Deslocamento = ({ estado }) => estado.meioCanteiro + estado.larguraDireita;
  const pistaEsquerda: Deslocamento = ({ estado }) => -(estado.meioCanteiro + estado.larguraEsquerda);
  const bordaDireita: Deslocamento = a => pistaDireita(a) + via.acostamentoDireita;
  const bordaEsquerda: Deslocamento = a => pistaEsquerda(a) - via.acostamentoEsquerda;
  const cores = CORES_PISTA[via.superficie];

  const preenchimentos: Preenchimento[] = [{ pontos: faixaEntre(bordaEsquerda, bordaDireita), cor: cores.pista }];
  if (via.acostamentoDireita) preenchimentos.push({ pontos: faixaEntre(pistaDireita, bordaDireita), cor: cores.acostamento });
  if (via.acostamentoEsquerda) preenchimentos.push({ pontos: faixaEntre(bordaEsquerda, pistaEsquerda), cor: cores.acostamento });

  const linhas: LinhaPista[] = [];
  const { eixo, divisorias, bordas } = via.pintura;
  if (bordas) {
    linhas.push(linhaBorda(paralela(a => pistaEsquerda(a) + RECUO_BORDA)), linhaBorda(paralela(a => pistaDireita(a) - RECUO_BORDA)));
  }

  if (via.canteiro) {
    for (const trecho of trechos(estado => estado.meioCanteiro > 0)) {
      const direita = paralela(a => a.estado.meioCanteiro, trecho);
      const esquerda = paralela(a => -a.estado.meioCanteiro, [...trecho].reverse());
      preenchimentos.push({ pontos: [...direita, ...esquerda], cor: COR_CANTEIRO });
      if (bordas) {
        linhas.push(
          linhaBorda(paralela(a => a.estado.meioCanteiro + RECUO_BORDA, trecho)),
          linhaBorda(paralela(a => -a.estado.meioCanteiro - RECUO_BORDA, trecho)),
        );
      }
    }
  }

  // Sem canteiro, a linha central separa os sentidos opostos enquanto ambos existem.
  const maoDupla = (estado: Estado) => estado.esquerda > 0.05 && estado.direita > 0.05;
  if (!via.canteiro) {
    for (const trecho of trechos(maoDupla)) linhas.push(...linhasEixo(eixo, d => paralela(() => d, trecho)));
  }

  for (const lado of [1, -1]) {
    const faixasDoLado = (estado: Estado) => lado > 0 ? estado.direita : estado.esquerda;
    const larguraDaFaixa = (estado: Estado) => lado > 0 ? estado.faixaDireita : estado.faixaEsquerda;
    const maximo = Math.max(...via.secoes.map(secao => lado > 0 ? secao.faixasDireita : secao.faixasEsquerda));
    for (let faixa = 1; faixa < maximo; faixa += 1) {
      for (const trecho of trechos(estado => faixasDoLado(estado) > faixa + FRACAO_MINIMA_DIVISORIA)) {
        linhas.push(...linhaDivisoria(divisorias, paralela(a => lado * (a.estado.meioCanteiro + faixa * larguraDaFaixa(a.estado)), trecho)));
      }
    }
  }

  if (via.meioFioDireita) linhas.push(...linhasMeioFio(paralela(a => bordaDireita(a) + AFASTAMENTO_MEIO_FIO)));
  if (via.meioFioEsquerda) linhas.push(...linhasMeioFio(paralela(a => bordaEsquerda(a) - AFASTAMENTO_MEIO_FIO)));

  return { preenchimentos, linhas };
}
