/** Rotatória: um cruzamento cujos braços terminam em um anel com ilha central. */
import type { BracoCroqui, CruzamentoCroqui, PontoCroqui, RotatoriaCroqui } from '@shared/types/croqui.types';
import {
  bordaDireita, bordaEsquerda, calcularCantos, desenharCruzamento, meioCanteiro, pistaDireita, pistaEsquerda, pontoDoBraco, raioDoAnel,
  vegetacaoDoCruzamento,
} from './cruzamento';
import {
  AFASTAMENTO_MEIO_FIO, COR_CANTEIRO, CORES_PISTA, linhaBorda, linhaDivisoria, linhasEixo, linhasMeioFio, RECUO_BORDA, SOBRA_VEGETACAO,
  type DesenhoPista, type LinhaPista, type Preenchimento,
} from './pista';

/** Trecho mínimo de braço visível além do anel. */
const SOBRA_BRACO = 60;
const PASSO_ARCO = Math.PI / 45;

const coordenadas = (pontos: PontoCroqui[]) => pontos.flatMap(p => [p.x, p.y]);

export const comprimentoMinimo = (cruzamento: CruzamentoCroqui) => Math.max(200, raioDoAnel(cruzamento) + SOBRA_BRACO);

/** Aplica novas medidas ao anel; o trecho visível de cada braço continua do mesmo tamanho. */
export function alterarRotatoria(cruzamento: CruzamentoCroqui, rotatoria: RotatoriaCroqui): CruzamentoCroqui {
  const novo = { ...cruzamento, rotatoria };
  const minimo = comprimentoMinimo(novo);
  const variacao = raioDoAnel(novo) - raioDoAnel(cruzamento);
  return { ...novo, bracos: novo.bracos.map(braco => ({ ...braco, comprimento: Math.max(minimo, Math.min(3000, braco.comprimento + variacao)) })) };
}

function arco({ x, y }: PontoCroqui, raio: number, de: number, ate: number): PontoCroqui[] {
  const passos = Math.max(1, Math.ceil(Math.abs(ate - de) / PASSO_ARCO));
  return Array.from({ length: passos + 1 }, (_, i) => {
    const angulo = de + (ate - de) * i / passos;
    return { x: x + Math.cos(angulo) * raio, y: y + Math.sin(angulo) * raio };
  });
}

const circulo = (centro: PontoCroqui, raio: number) => coordenadas(arco(centro, raio, 0, Math.PI * 2));

/** Distância do centro em que uma lateral a `d` do eixo do braço encontra o círculo. */
const encontro = (raio: number, d: number) => Math.sqrt(Math.max(0, raio * raio - d * d));

interface Contorno {
  raio: number;
  aDireita: (braco: BracoCroqui) => number;
  aEsquerda: (braco: BracoCroqui) => number;
}

/** Entre cada braço e o seguinte: a lateral de um, o trecho do anel e a lateral do outro. */
function trechos(cruzamento: CruzamentoCroqui, { raio, aDireita, aEsquerda }: Contorno) {
  const { bracos } = cruzamento;
  const cantos = calcularCantos(cruzamento, aDireita, aEsquerda);
  return cantos.pares.map(({ a, b }) => {
    const [bracoA, bracoB] = [bracos[a], bracos[b]];
    const [dA, dB] = [aDireita(bracoA), aEsquerda(bracoB)];
    const inicio = bracoA.angulo * Math.PI / 180;
    const volta = ((bracoB.angulo - bracoA.angulo) % 360 + 360) % 360 * Math.PI / 180;
    const desvio = (d: number) => Math.asin(Math.max(-1, Math.min(1, d / raio)));
    const [de, ate] = [inicio + desvio(dA), inicio + volta + desvio(dB)];
    // Braços muito próximos se encontram antes do anel, que então não aparece entre eles.
    const separados = ate > de && Math.abs(dA) < raio && Math.abs(dB) < raio;
    const [sA, sB] = separados ? [encontro(raio, dA), encontro(raio, dB)] : [cantos.direita[a], cantos.esquerda[b]];
    return {
      bracoA, bracoB,
      lateralA: [pontoDoBraco(cruzamento, bracoA, bracoA.comprimento, dA), pontoDoBraco(cruzamento, bracoA, Math.min(sA, bracoA.comprimento), dA)],
      anel: separados ? arco(cruzamento, raio, de, ate) : [],
      lateralB: [pontoDoBraco(cruzamento, bracoB, Math.min(sB, bracoB.comprimento), dB), pontoDoBraco(cruzamento, bracoB, bracoB.comprimento, dB)],
    };
  });
}

function desenharRotatoria(cruzamento: CruzamentoCroqui, rotatoria: RotatoriaCroqui): DesenhoPista {
  const { bracos } = cruzamento;
  const raio = raioDoAnel(cruzamento);
  const faixa = (braco: BracoCroqui, de: number, dA: number, dB: number) => coordenadas([
    pontoDoBraco(cruzamento, braco, de, dA), pontoDoBraco(cruzamento, braco, braco.comprimento, dA),
    pontoDoBraco(cruzamento, braco, braco.comprimento, dB), pontoDoBraco(cruzamento, braco, de, dB),
  ]);

  // Os braços partem do centro e o anel os cobre, sem fresta na emenda.
  const preenchimentos: Preenchimento[] = bracos.map(braco => (
    { pontos: faixa(braco, 0, bordaEsquerda(braco), bordaDireita(braco)), cor: CORES_PISTA[braco.superficie].pista }
  ));
  for (const braco of bracos) {
    const cor = CORES_PISTA[braco.superficie].acostamento;
    if (braco.acostamentoDireita) preenchimentos.push({ pontos: faixa(braco, 0, pistaDireita(braco), bordaDireita(braco)), cor });
    if (braco.acostamentoEsquerda) preenchimentos.push({ pontos: faixa(braco, 0, bordaEsquerda(braco), pistaEsquerda(braco)), cor });
    const centro = meioCanteiro(braco);
    if (centro) preenchimentos.push({ pontos: faixa(braco, 0, -centro, centro), cor: COR_CANTEIRO });
  }
  preenchimentos.push(
    { pontos: circulo(cruzamento, raio), cor: CORES_PISTA[bracos[0].superficie].pista },
    { pontos: circulo(cruzamento, rotatoria.raioIlha), cor: COR_CANTEIRO },
  );

  const linhas: LinhaPista[] = [];
  const contornar = (contorno: Contorno, temDireita: (b: BracoCroqui) => boolean, temEsquerda: (b: BracoCroqui) => boolean, estilo: (pontos: number[]) => LinhaPista[]) => {
    for (const { bracoA, bracoB, lateralA, anel, lateralB } of trechos(cruzamento, contorno)) {
      const [temA, temB] = [temDireita(bracoA), temEsquerda(bracoB)];
      if (temA || temB) linhas.push(...estilo(coordenadas([...(temA ? lateralA : []), ...anel, ...(temB ? lateralB : [])])));
    }
  };
  const comBorda = (braco: BracoCroqui) => braco.pintura.bordas;
  contornar(
    { raio: raio - RECUO_BORDA, aDireita: b => pistaDireita(b) - RECUO_BORDA, aEsquerda: b => pistaEsquerda(b) + RECUO_BORDA },
    comBorda, comBorda, pontos => [linhaBorda(pontos)],
  );
  contornar(
    { raio: raio + AFASTAMENTO_MEIO_FIO, aDireita: b => bordaDireita(b) + AFASTAMENTO_MEIO_FIO, aEsquerda: b => bordaEsquerda(b) - AFASTAMENTO_MEIO_FIO },
    b => b.meioFioDireita, b => b.meioFioEsquerda, linhasMeioFio,
  );
  linhas.push(...linhasMeioFio(circulo(cruzamento, rotatoria.raioIlha)));
  for (let n = 1; n < rotatoria.faixas; n += 1) {
    linhas.push(...linhaDivisoria('seccionada', circulo(cruzamento, rotatoria.raioIlha + n * rotatoria.larguraFaixa)));
  }

  for (const braco of bracos) {
    if (raio >= braco.comprimento) continue;
    const paralela = (d: number) => coordenadas([pontoDoBraco(cruzamento, braco, raio, d), pontoDoBraco(cruzamento, braco, braco.comprimento, d)]);
    const centro = meioCanteiro(braco);
    if (centro) {
      if (braco.pintura.bordas) linhas.push(linhaBorda(paralela(centro + RECUO_BORDA)), linhaBorda(paralela(-centro - RECUO_BORDA)));
    } else if (braco.faixasEsquerda && braco.faixasDireita) linhas.push(...linhasEixo(braco.pintura.eixo, paralela));
    for (const [lado, quantidade] of [[1, braco.faixasDireita], [-1, braco.faixasEsquerda]]) {
      for (let n = 1; n < quantidade; n += 1) linhas.push(...linhaDivisoria(braco.pintura.divisorias, paralela(lado * (centro + n * braco.larguraFaixa))));
    }
  }
  return { preenchimentos, linhas };
}

/** Mata ao longo dos braços e, onde os dois vizinhos a têm, também em volta do anel. */
function vegetacaoDaRotatoria(cruzamento: CruzamentoCroqui): number[][] {
  const raio = raioDoAnel(cruzamento);
  const dentro = trechos(cruzamento, {
    raio: raio - SOBRA_VEGETACAO, aDireita: b => bordaDireita(b) - SOBRA_VEGETACAO, aEsquerda: b => bordaEsquerda(b) + SOBRA_VEGETACAO,
  });
  const maior = Math.max(...cruzamento.bracos.flatMap(b => [b.vegetacaoEsquerda, b.vegetacaoDireita]));
  const fora = trechos(cruzamento, {
    raio: raio + maior, aDireita: b => bordaDireita(b) + b.vegetacaoDireita, aEsquerda: b => bordaEsquerda(b) - b.vegetacaoEsquerda,
  });
  return dentro.flatMap((interno, i) => {
    const externo = fora[i];
    const [temA, temB] = [interno.bracoA.vegetacaoDireita > 0, interno.bracoB.vegetacaoEsquerda > 0];
    if (temA && temB) {
      return [coordenadas([
        ...interno.lateralA, ...interno.anel, ...interno.lateralB,
        ...[...externo.lateralA, ...externo.anel, ...externo.lateralB].reverse(),
      ])];
    }
    if (temA) return [coordenadas([...interno.lateralA, ...[...externo.lateralA].reverse()])];
    return temB ? [coordenadas([...interno.lateralB, ...[...externo.lateralB].reverse()])] : [];
  });
}

/** Cruzamento comum ou rotatória, conforme o objeto. */
export const desenharIntersecao = (cruzamento: CruzamentoCroqui): DesenhoPista => cruzamento.rotatoria
  ? desenharRotatoria(cruzamento, cruzamento.rotatoria) : desenharCruzamento(cruzamento);

export const vegetacaoDaIntersecao = (cruzamento: CruzamentoCroqui): number[][] => {
  if (!cruzamento.rotatoria) return vegetacaoDoCruzamento(cruzamento);
  return cruzamento.bracos.some(b => b.vegetacaoEsquerda || b.vegetacaoDireita) ? vegetacaoDaRotatoria(cruzamento) : [];
};
