import { describe, expect, it, vi } from 'vitest';
import { interpretarCroqui } from '@shared/croqui/documento';
import type { CruzamentoCroqui, DocumentoCroqui, LinhaPinturaCroqui, ObjetoCroqui, PinturaCroqui } from '@shared/types/croqui.types';
import { desenharCruzamento, pontoDoBraco, raioDoAnel } from '@/components/croqui/cruzamento';
import { adicionarObjeto, criarCruzamento, criarDocumento, criarPintura, criarRotatoria, substituirObjeto } from '@/components/croqui/objetos';
import { alterarRotatoria, comprimentoMinimo, desenharIntersecao, vegetacaoDaIntersecao } from '@/components/croqui/rotatoria';
import { escalaEntre, transformarObjetos } from '@/components/croqui/transformacao';
import { projetarNaPista, sincronizarPintura } from '@/components/croqui/vinculos';
import { usarIdentificadoresDistintos } from './identificadores';

usarIdentificadoresDistintos();
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

const centro = { x: 800, y: 600 };
const comObjetos = (...objetos: ObjetoCroqui[]) => objetos.reduce(adicionarObjeto, criarDocumento());
const achar = <T extends ObjetoCroqui>(documento: DocumentoCroqui, id: string) => documento.objetos.find(objeto => objeto.id === id) as T;
const distancias = (pontos: number[], { x, y }: { x: number; y: number }) => (
  Array.from({ length: pontos.length / 2 }, (_, i) => Math.hypot(pontos[i * 2] - x, pontos[i * 2 + 1] - y))
);

/** Rotatória com faixa de pedestres presa ao acesso da direita. */
function comFaixa() {
  const rotatoria = criarRotatoria(centro, 4);
  const faixa = criarPintura('faixa-pedestres', { x: centro.x + 500, y: centro.y }, [rotatoria]);
  return { rotatoria, faixa, documento: comObjetos(rotatoria, faixa) };
}
/** Distância do centro à borda da faixa mais próxima dele. */
const inicioDaFaixa = (faixa: PinturaCroqui, { x, y }: CruzamentoCroqui) => Math.hypot(faixa.x - x, faixa.y - y) - faixa.comprimento / 2;

describe('desenho da rotatória', () => {
  it.each([3, 4] as const)('desenha anel e ilha com %i acessos, sem valores inválidos', acessos => {
    const rotatoria = criarRotatoria(centro, acessos);
    const { preenchimentos, linhas } = desenharIntersecao(rotatoria);
    const [anel, ilha] = preenchimentos.slice(-2);
    distancias(anel.pontos, centro).forEach(raio => expect(raio).toBeCloseTo(320));
    distancias(ilha.pontos, centro).forEach(raio => expect(raio).toBeCloseTo(160));
    for (const pontos of [...preenchimentos, ...linhas].map(item => item.pontos)) expect(pontos.every(Number.isFinite)).toBe(true);
  });

  it('continua válida com acessos quase encostados e anel mínimo', () => {
    const base = criarRotatoria(centro, 3);
    const justa: CruzamentoCroqui = {
      ...base, rotatoria: { raioIlha: 40, faixas: 1, larguraFaixa: 60 },
      bracos: base.bracos.map((braco, i) => ({ ...braco, angulo: [180, 0, 20][i], faixasDireita: 4, vegetacaoDireita: 90, vegetacaoEsquerda: 90 })),
    };
    const pontos = [...desenharIntersecao(justa).linhas.map(linha => linha.pontos), ...vegetacaoDaIntersecao(justa)].flat();
    expect(pontos.every(Number.isFinite)).toBe(true);
  });

  it('desenha a mata só do lado que a tem e não altera o cruzamento comum', () => {
    const rotatoria = criarRotatoria(centro, 4);
    expect(vegetacaoDaIntersecao(rotatoria)).toEqual([]);
    const comMata = { ...rotatoria, bracos: rotatoria.bracos.map((braco, i) => i === 0 ? { ...braco, vegetacaoDireita: 90 } : braco) };
    const areas = vegetacaoDaIntersecao(comMata);
    expect(areas).toHaveLength(1);
    const cruzamento = criarCruzamento(centro, 4);
    expect(desenharIntersecao(cruzamento)).toEqual(desenharCruzamento(cruzamento));
  });
});

describe('medidas do anel', () => {
  it('conserva o trecho visível dos acessos ao crescer e ao diminuir', () => {
    const original = criarRotatoria(centro, 4);
    const maior = alterarRotatoria(original, { raioIlha: 550, faixas: 2, larguraFaixa: 160 });
    expect(raioDoAnel(maior)).toBe(870);
    expect(maior.bracos.map(braco => braco.comprimento)).toEqual([1250, 1250, 1250, 1250]);
    expect(alterarRotatoria(maior, original.rotatoria!)).toEqual(original);
  });

  it('respeita o comprimento mínimo fora do anel', () => {
    const original = criarRotatoria(centro, 3);
    const curta = { ...original, bracos: original.bracos.map(braco => ({ ...braco, comprimento: 330 })) };
    const maior = alterarRotatoria(curta, { ...original.rotatoria!, faixas: 2 });
    expect(maior.bracos.every(braco => braco.comprimento === comprimentoMinimo(maior))).toBe(true);
    expect(comprimentoMinimo(maior)).toBe(540);
  });
});

describe('pintura presa ao acesso', () => {
  it('fica fora do anel quando ele cresce e volta ao lugar ao desfazer', () => {
    const { rotatoria, faixa, documento } = comFaixa();
    expect(faixa.vinculo).toMatchObject({ objetoId: rotatoria.id, braco: 1 });
    const maior = alterarRotatoria(rotatoria, { raioIlha: 550, faixas: 2, larguraFaixa: 160 });
    const novo = substituirObjeto(documento, maior);
    expect(inicioDaFaixa(achar(novo, faixa.id), maior)).toBeGreaterThanOrEqual(870 - 0.01);
    const devolta = achar<PinturaCroqui>(substituirObjeto(novo, rotatoria), faixa.id);
    expect(devolta.x).toBeCloseTo(faixa.x);
  });

  it('também recorta a linha que entraria no anel', () => {
    const rotatoria = criarRotatoria(centro, 4);
    const linha: LinhaPinturaCroqui = {
      id: 'linha', tipo: 'linha', estilo: 'continua', cor: 'branca', espessura: 7, pontos: [centro, { x: 1400, y: 600 }],
      vinculo: { objetoId: rotatoria.id, braco: 1, posicao: 0.1, fim: 0.9, deslocamento: 0 },
    };
    const { pontos } = sincronizarPintura(linha, [rotatoria]);
    expect(pontos[0].x).toBeCloseTo(centro.x + 320);
    expect(pontos[pontos.length - 1].x).toBeCloseTo(centro.x + 630);
  });

  it('não prende pintura solta sobre o anel', () => {
    const rotatoria = criarRotatoria(centro, 4);
    expect(projetarNaPista({ x: centro.x + 200, y: centro.y }, [rotatoria])).toBeNull();
    expect(projetarNaPista({ x: centro.x + 500, y: centro.y }, [rotatoria])).toMatchObject({ braco: 1 });
  });

  it('acompanha a rotatória girada e redimensionada, que continua válida depois de salva', () => {
    const { rotatoria, faixa, documento } = comFaixa();
    const giradaBase = { ...rotatoria, bracos: rotatoria.bracos.map(braco => ({ ...braco, angulo: braco.angulo + 30 })) };
    const girada = achar<PinturaCroqui>(substituirObjeto(documento, giradaBase), faixa.id);
    expect(girada.rotacao).toBeCloseTo(30);

    const menor = transformarObjetos(documento, new Set([rotatoria.id, faixa.id]), escalaEntre(0.5, centro, centro));
    const reduzida = achar<CruzamentoCroqui>(menor, rotatoria.id);
    expect(reduzida.rotatoria).toEqual({ raioIlha: 80, faixas: 1, larguraFaixa: 80 });
    const borda = pontoDoBraco(reduzida, reduzida.bracos[1], 250, 0);
    expect(achar<PinturaCroqui>(menor, faixa.id).x).toBeCloseTo(borda.x);

    const leitura = interpretarCroqui(JSON.parse(JSON.stringify(menor)));
    expect(leitura.ok && achar<CruzamentoCroqui>(leitura.documento, rotatoria.id).rotatoria).toEqual(reduzida.rotatoria);
  });
});
