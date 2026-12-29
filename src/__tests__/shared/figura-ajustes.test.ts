import { describe, expect, it } from 'vitest';
import {
  LIMITE_MARCACOES_FIGURA, LIMITES_TOM_FIGURA, ajustesFiguraValidos, obterTratamentosFigura, tratamentosFiguraValidos, type AjustesFigura,
} from '../../shared/types/imagem-laudo.types';

const base: AjustesFigura = { angulo: 0, espelharHorizontal: false, espelharVertical: false, corte: { x: 0, y: 0, largura: 100, altura: 100 } };
const ponto = { x: 10, y: 10 };
const seta = { id: 'seta', tipo: 'seta', pontos: [ponto, { x: 20, y: 30 }], cor: 'vermelho', tamanho: 'medio' };
const numero = { id: 'numero', tipo: 'numero', pontos: [ponto], cor: 'azul', tamanho: 'grande', numero: 3 };
const circulo = { id: 'circulo', tipo: 'circulo', pontos: [ponto, ponto, ponto, ponto], cor: 'preto', tamanho: 'pequeno' };

describe('contrato dos ajustes da figura', () => {
  it('aceita todos os recursos e as faixas inteiras de luz e cor', () => {
    const extremos = (lado: 'minimo' | 'maximo') => Object.fromEntries(Object.entries(LIMITES_TOM_FIGURA).map(([ajuste, limites]) => [ajuste, limites[lado]]));
    for (const tom of [extremos('minimo'), extremos('maximo'), { cinza: true, inverter: false }, {}]) {
      expect(ajustesFiguraValidos({ ...base, tom, marcacoes: [seta, numero, circulo], tratamentosAnteriores: ['brilho'], informarTratamento: false })).toBe(true);
    }
  });

  it.each([
    ['brilho acima da faixa', { brilho: 101 }], ['valor fracionado', { contraste: 1.5 }], ['nitidez negativa', { nitidez: -1 }],
    ['valor não numérico', { sombras: '10' }], ['NaN', { realces: NaN }], ['interruptor em texto', { cinza: 'sim' }],
  ])('recusa luz e cor com %s', (_nome, tom) => {
    expect(ajustesFiguraValidos({ ...base, tom })).toBe(false);
  });

  it.each([
    ['tipo desconhecido', { ...seta, tipo: 'tarja' }], ['seta com um ponto', { ...seta, pontos: [ponto] }],
    ['forma com três cantos', { ...circulo, pontos: [ponto, ponto, ponto] }], ['ponto não finito', { ...numero, pontos: [{ x: Infinity, y: 0 }] }],
    ['marcador sem número', { ...numero, numero: undefined }], ['número além do limite', { ...numero, numero: 1000 }],
    ['número em seta', { ...seta, numero: 1 }], ['cor desconhecida', { ...seta, cor: '#ff0000' }],
  ])('recusa marcação com %s', (_nome, marcacao) => {
    expect(ajustesFiguraValidos({ ...base, marcacoes: [marcacao] })).toBe(false);
  });

  it('recusa marcações repetidas ou em excesso e campos de tratamento malformados', () => {
    const muitas = (quantidade: number) => Array.from({ length: quantidade }, (_, indice) => ({ ...seta, id: String(indice) }));
    expect(ajustesFiguraValidos({ ...base, marcacoes: [seta, seta] })).toBe(false);
    expect(ajustesFiguraValidos({ ...base, marcacoes: muitas(LIMITE_MARCACOES_FIGURA) })).toBe(true);
    expect(ajustesFiguraValidos({ ...base, marcacoes: muitas(LIMITE_MARCACOES_FIGURA + 1) })).toBe(false);
    expect(ajustesFiguraValidos({ ...base, informarTratamento: 'não' })).toBe(false);
    expect(ajustesFiguraValidos({ ...base, tratamentosAnteriores: ['retoque'] })).toBe(false);
    expect(tratamentosFiguraValidos('brilho')).toBe(false);
  });

  it('aceita texto fora do recorte somente quando a posição se refere à foto', () => {
    const texto = { id: 'a', conteudo: 'A', x: 130, y: -20, tamanho: 'medio', cor: 'branco' };
    expect(ajustesFiguraValidos({ ...base, textos: [texto] })).toBe(false);
    expect(ajustesFiguraValidos({ ...base, textos: [{ ...texto, referencia: 'imagem' }] })).toBe(true);
    expect(ajustesFiguraValidos({ ...base, textos: [{ ...texto, referencia: 'resultado' }] })).toBe(false);
  });
});

describe('tratamentos informados', () => {
  it('lista só o que foi aplicado, em ordem fixa, somando os anteriores sem repetir', () => {
    expect(obterTratamentosFigura({ ...base, tom: { inverter: true, contraste: -5, brilho: 0, cinza: false } })).toEqual(['contraste', 'inverter']);
    expect(obterTratamentosFigura({ ...base, tom: { contraste: 10 }, tratamentosAnteriores: ['cinza', 'brilho', 'contraste'] })).toEqual(['brilho', 'contraste', 'cinza']);
  });

  it('não informa ajustes de posição, marcações nem textos, ou quando a opção está desligada', () => {
    expect(obterTratamentosFigura({ ...base, angulo: 90, espelharVertical: true, corte: { x: 1, y: 1, largura: 50, altura: 50 }, marcacoes: [], textos: [] })).toEqual([]);
    expect(obterTratamentosFigura({ ...base, tom: { brilho: 10 }, tratamentosAnteriores: ['cinza'], informarTratamento: false })).toEqual([]);
  });
});
