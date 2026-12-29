import type { BracoCroqui, CruzamentoCroqui, PontoCroqui } from '@shared/types/croqui.types';
import {
  AFASTAMENTO_MEIO_FIO, COR_CANTEIRO, CORES_PISTA, linhaBorda, linhaDivisoria, linhasEixo, linhasMeioFio, RECUO_BORDA,
  SOBRA_VEGETACAO, type DesenhoPista, type LinhaPista, type Preenchimento,
} from './pista';

export const NOMES_BRACOS = ['A', 'B', 'C', 'D'];
const ANGULO_MINIMO = 30;

const radianos = (graus: number) => graus * Math.PI / 180;
const diferencaAngular = (a: number, b: number) => (((a - b) % 360) + 540) % 360 - 180;

/** Ponto a `s` do centro ao longo do braço, deslocado `d` para a direita. */
export function pontoDoBraco(cruzamento: CruzamentoCroqui, braco: BracoCroqui, s: number, d = 0): PontoCroqui {
  const cos = Math.cos(radianos(braco.angulo));
  const sen = Math.sin(radianos(braco.angulo));
  return { x: cruzamento.x + cos * s - sen * d, y: cruzamento.y + sen * s + cos * d };
}

/** Ângulo aceito para o braço; mantém a posição atual quando não há folga entre os vizinhos. */
export function anguloPermitido(cruzamento: CruzamentoCroqui, indice: number, angulo: number): number {
  const outros = cruzamento.bracos.filter((_, i) => i !== indice).map(braco => braco.angulo);
  let proposto = diferencaAngular(angulo, 0);
  for (const outro of outros) {
    const diferenca = diferencaAngular(proposto, outro);
    if (Math.abs(diferenca) < ANGULO_MINIMO) proposto = diferencaAngular(outro + (diferenca < 0 ? -ANGULO_MINIMO : ANGULO_MINIMO), 0);
  }
  return outros.every(outro => Math.abs(diferencaAngular(proposto, outro)) >= ANGULO_MINIMO - 1e-6)
    ? proposto : cruzamento.bracos[indice].angulo;
}

export const meioCanteiro = (braco: BracoCroqui) => braco.faixasEsquerda && braco.faixasDireita ? braco.canteiro / 2 : 0;
/** Raio externo do anel; zero no cruzamento comum. */
export const raioDoAnel = ({ rotatoria }: CruzamentoCroqui) => rotatoria ? rotatoria.raioIlha + rotatoria.faixas * rotatoria.larguraFaixa : 0;
export const pistaDireita = (braco: BracoCroqui) => meioCanteiro(braco) + braco.faixasDireita * braco.larguraFaixa;
export const pistaEsquerda = (braco: BracoCroqui) => -(meioCanteiro(braco) + braco.faixasEsquerda * braco.larguraFaixa);
export const bordaDireita = (braco: BracoCroqui) => pistaDireita(braco) + braco.acostamentoDireita;
export const bordaEsquerda = (braco: BracoCroqui) => pistaEsquerda(braco) - braco.acostamentoEsquerda;

/**
 * Encontro das laterais vizinhas, para uma família de deslocamentos. `direita[i]` e `esquerda[i]` são
 * as distâncias do centro em que as laterais do braço `i` começam.
 */
export function calcularCantos(cruzamento: CruzamentoCroqui, aDireita: (b: BracoCroqui) => number, aEsquerda: (b: BracoCroqui) => number) {
  const { bracos } = cruzamento;
  const volta = (angulo: number) => (angulo % 360 + 360) % 360;
  const ordem = bracos.map((_, i) => i).sort((a, b) => volta(bracos[a].angulo) - volta(bracos[b].angulo));
  const direita: number[] = [];
  const esquerda: number[] = [];
  const pares = ordem.map((a, posicao) => {
    const b = ordem[(posicao + 1) % ordem.length];
    const [anguloA, anguloB] = [radianos(bracos[a].angulo), radianos(bracos[b].angulo)];
    const dA = aDireita(bracos[a]);
    const dB = aEsquerda(bracos[b]);
    const uA = { x: Math.cos(anguloA), y: Math.sin(anguloA) };
    const uB = { x: Math.cos(anguloB), y: Math.sin(anguloB) };
    const vetor = { x: -uB.y * dB + uA.y * dA, y: uB.x * dB - uA.x * dA };
    const cruz = uA.x * uB.y - uA.y * uB.x;
    let s = (vetor.x * uB.y - vetor.y * uB.x) / cruz;
    let t = (vetor.x * uA.y - vetor.y * uA.x) / cruz;
    // Em braços quase alinhados o encontro não existe ou, com larguras diferentes, cai muito longe:
    // as laterais partem então do centro, formando um degrau.
    const quaseAlinhados = uA.x * uB.x + uA.y * uB.y < -0.7;
    if (Math.abs(cruz) < 0.05 || (quaseAlinhados && Math.max(Math.abs(s), Math.abs(t)) > 1.5 * Math.max(Math.abs(dA), Math.abs(dB)))) {
      s = 0;
      t = 0;
    }
    const limitar = (valor: number, braco: BracoCroqui) => Math.max(-braco.comprimento * 0.9, Math.min(braco.comprimento * 0.9, valor));
    direita[a] = limitar(s, bracos[a]);
    esquerda[b] = limitar(t, bracos[b]);
    return { a, b, pontoA: pontoDoBraco(cruzamento, bracos[a], direita[a], dA), pontoB: pontoDoBraco(cruzamento, bracos[b], esquerda[b], dB) };
  });
  return { direita, esquerda, pares };
}

/** Faixas de mata além das bordas dos braços, unidas nas esquinas. */
export function vegetacaoDoCruzamento(cruzamento: CruzamentoCroqui): number[][] {
  const { bracos } = cruzamento;
  if (!bracos.some(braco => braco.vegetacaoEsquerda || braco.vegetacaoDireita)) return [];
  const bordas = calcularCantos(cruzamento, bordaDireita, bordaEsquerda);
  const mata = calcularCantos(cruzamento, b => bordaDireita(b) + b.vegetacaoDireita, b => bordaEsquerda(b) - b.vegetacaoEsquerda);
  return bracos.flatMap((braco, i) => [
    { largura: braco.vegetacaoDireita, borda: bordaDireita(braco), lado: 1, naBorda: bordas.direita[i], naMata: mata.direita[i] },
    { largura: braco.vegetacaoEsquerda, borda: bordaEsquerda(braco), lado: -1, naBorda: bordas.esquerda[i], naMata: mata.esquerda[i] },
  ].filter(item => item.largura > 0).map(({ largura, borda, lado, naBorda, naMata }) => {
    const dentro = borda - lado * SOBRA_VEGETACAO;
    const fora = borda + lado * largura;
    return [
      pontoDoBraco(cruzamento, braco, naBorda, dentro), pontoDoBraco(cruzamento, braco, braco.comprimento, dentro),
      pontoDoBraco(cruzamento, braco, braco.comprimento, fora), pontoDoBraco(cruzamento, braco, naMata, fora),
      // Com o canto da borda, as matas de braços vizinhos encostam sem filete.
      pontoDoBraco(cruzamento, braco, naBorda, borda),
    ].flatMap(p => [p.x, p.y]);
  }));
}

export function desenharCruzamento(cruzamento: CruzamentoCroqui): DesenhoPista {
  const { bracos } = cruzamento;
  const coordenadas = (...pontos: PontoCroqui[]) => pontos.flatMap(p => [p.x, p.y]);
  const segmento = (braco: BracoCroqui, de: number, ate: number, d: number) => coordenadas(
    pontoDoBraco(cruzamento, braco, de, d), pontoDoBraco(cruzamento, braco, ate, d),
  );
  const faixa = (braco: BracoCroqui, [deA, dA]: [number, number], [deB, dB]: [number, number]) => coordenadas(
    pontoDoBraco(cruzamento, braco, deA, dA), pontoDoBraco(cruzamento, braco, braco.comprimento, dA),
    pontoDoBraco(cruzamento, braco, braco.comprimento, dB), pontoDoBraco(cruzamento, braco, deB, dB),
  );

  const externos = calcularCantos(cruzamento, bordaDireita, bordaEsquerda);
  const pista = calcularCantos(cruzamento, pistaDireita, pistaEsquerda);
  // O miolo assume o piso da via principal; os demais começam na borda dela.
  const preenchimentos: Preenchimento[] = [{
    pontos: coordenadas(...externos.pares.flatMap(par => [par.pontoA, par.pontoB])),
    cor: CORES_PISTA[bracos[0].superficie].pista,
  }];
  bracos.forEach((braco, i) => preenchimentos.push({
    pontos: faixa(braco, [externos.esquerda[i], bordaEsquerda(braco)], [externos.direita[i], bordaDireita(braco)]),
    cor: CORES_PISTA[braco.superficie].pista,
  }));
  bracos.forEach((braco, i) => {
    const cor = CORES_PISTA[braco.superficie].acostamento;
    if (braco.acostamentoDireita) preenchimentos.push({ pontos: faixa(braco, [pista.direita[i], pistaDireita(braco)], [externos.direita[i], bordaDireita(braco)]), cor });
    if (braco.acostamentoEsquerda) preenchimentos.push({ pontos: faixa(braco, [externos.esquerda[i], bordaEsquerda(braco)], [pista.esquerda[i], pistaEsquerda(braco)]), cor });
  });

  const linhas: LinhaPista[] = [];

  /** Linha que contorna as esquinas. Onde as duas laterais a têm, o traçado é único, sem falha na emenda. */
  const contornar = (
    aDireita: (b: BracoCroqui) => number, aEsquerda: (b: BracoCroqui) => number,
    temDireita: (b: BracoCroqui) => boolean, temEsquerda: (b: BracoCroqui) => boolean,
    estilo: (pontos: number[]) => LinhaPista[],
  ) => {
    for (const { a, b, pontoA, pontoB } of calcularCantos(cruzamento, aDireita, aEsquerda).pares) {
      const fimA = pontoDoBraco(cruzamento, bracos[a], bracos[a].comprimento, aDireita(bracos[a]));
      const fimB = pontoDoBraco(cruzamento, bracos[b], bracos[b].comprimento, aEsquerda(bracos[b]));
      const canto = Math.hypot(pontoA.x - pontoB.x, pontoA.y - pontoB.y) > 1 ? [pontoA, pontoB] : [pontoA];
      const [temA, temB] = [temDireita(bracos[a]), temEsquerda(bracos[b])];
      if (temA && temB) linhas.push(...estilo(coordenadas(fimA, ...canto, fimB)));
      else if (temA) linhas.push(...estilo(coordenadas(pontoA, fimA)));
      else if (temB) linhas.push(...estilo(coordenadas(pontoB, fimB)));
    }
  };

  const comBorda = (braco: BracoCroqui) => braco.pintura.bordas;
  // Diante de um vizinho sem pintura, a linha termina na borda dele, sem invadi-lo.
  contornar(
    b => comBorda(b) ? pistaDireita(b) - RECUO_BORDA : bordaDireita(b),
    b => comBorda(b) ? pistaEsquerda(b) + RECUO_BORDA : bordaEsquerda(b),
    comBorda, comBorda, pontos => [linhaBorda(pontos)],
  );
  // Sem meio-fio, a lateral vizinha é encontrada na própria borda, para não sobrar vão.
  contornar(
    b => bordaDireita(b) + (b.meioFioDireita ? AFASTAMENTO_MEIO_FIO : 0),
    b => bordaEsquerda(b) - (b.meioFioEsquerda ? AFASTAMENTO_MEIO_FIO : 0),
    b => b.meioFioDireita, b => b.meioFioEsquerda, linhasMeioFio,
  );

  bracos.forEach((braco, i) => {
    // A pintura interna do braço termina no encontro.
    const recuo = Math.max(0, externos.direita[i], externos.esquerda[i]);
    if (recuo >= braco.comprimento) return;
    const paralela = (d: number) => segmento(braco, recuo, braco.comprimento, d);
    const centro = meioCanteiro(braco);
    const maoDupla = braco.faixasEsquerda > 0 && braco.faixasDireita > 0;
    if (centro) {
      preenchimentos.push({ pontos: faixa(braco, [recuo, -centro], [recuo, centro]), cor: COR_CANTEIRO });
      if (braco.pintura.bordas) linhas.push(linhaBorda(paralela(centro + RECUO_BORDA)), linhaBorda(paralela(-centro - RECUO_BORDA)));
    } else if (maoDupla) linhas.push(...linhasEixo(braco.pintura.eixo, paralela));
    for (const [lado, quantidade] of [[1, braco.faixasDireita], [-1, braco.faixasEsquerda]]) {
      for (let n = 1; n < quantidade; n += 1) {
        linhas.push(...linhaDivisoria(braco.pintura.divisorias, paralela(lado * (centro + n * braco.larguraFaixa))));
      }
    }
  });

  return { preenchimentos, linhas };
}
