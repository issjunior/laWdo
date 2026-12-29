import { describe, expect, it, vi } from 'vitest';
import type { DocumentoCroqui, ElementoCroqui, ObjetoCroqui, TipoElementoCroqui } from '@shared/types/croqui.types';
import { alinhar, contarAlinhaveis, distribuir, type Alinhamento } from '@/components/croqui/alinhamento';
import { aderir, listarApoios } from '@/components/croqui/guias';
import { adicionarObjeto, criarCota, criarDocumento, criarElemento, criarPintura, criarVia } from '@/components/croqui/objetos';
import { usarIdentificadoresDistintos } from './identificadores';

usarIdentificadoresDistintos();
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

const elemento = (tipo: TipoElementoCroqui, x: number, y: number, comprimento: number, largura: number): ElementoCroqui => (
  { ...criarElemento(tipo, { x, y }, criarDocumento()), comprimento, largura }
);
const comObjetos = (...objetos: ObjetoCroqui[]) => objetos.reduce(adicionarObjeto, criarDocumento());
const ids = (...objetos: ObjetoCroqui[]) => new Set(objetos.map(objeto => objeto.id));
const achar = (documento: DocumentoCroqui, { id }: ObjetoCroqui) => documento.objetos.find(objeto => objeto.id === id) as ElementoCroqui;

describe('alinhar', () => {
  const a = elemento('poste', 200, 300, 100, 200);
  const b = elemento('arvore', 700, 500, 60, 80);
  const borda: Record<Alinhamento, (objeto: ElementoCroqui) => number> = {
    esquerda: o => o.x - o.comprimento / 2, centro: o => o.x, direita: o => o.x + o.comprimento / 2,
    topo: o => o.y - o.largura / 2, meio: o => o.y, base: o => o.y + o.largura / 2,
  };

  it.each([
    ['esquerda', 150], ['centro', 440], ['direita', 730], ['topo', 200], ['meio', 370], ['base', 540],
  ] as const)('leva os objetos à mesma referência: %s', (modo, esperado) => {
    const resultado = alinhar(comObjetos(a, b), ids(a, b), modo);
    expect(borda[modo](achar(resultado, a))).toBeCloseTo(esperado);
    expect(borda[modo](achar(resultado, b))).toBeCloseTo(esperado);
  });

  it('não move o travado, que ainda define a borda comum', () => {
    const travado = { ...a, bloqueado: true };
    const resultado = alinhar(comObjetos(travado, b), ids(travado, b), 'esquerda');
    expect(achar(resultado, travado)).toEqual(travado);
    expect(achar(resultado, b).x).toBeCloseTo(180);
  });

  it('deixa de fora a pintura presa à via e a anotação, que acompanham os outros', () => {
    const via = criarVia({ x: 800, y: 600 });
    const pintura = criarPintura('faixa-pedestres', { x: 800, y: 600 }, [via]);
    const cota = criarCota({ tipo: 'ancora', objetoId: a.id, ancora: 'base' }, { tipo: 'livre', x: 0, y: 0 });
    expect(pintura.vinculo).not.toBeNull();
    expect(contarAlinhaveis([a, { ...b, bloqueado: true }, pintura, cota])).toEqual({ total: 2, livres: 1 });
    const documento = comObjetos(a, cota);
    expect(alinhar(documento, ids(a, cota), 'direita')).toBe(documento);
  });
});

describe('distribuir', () => {
  const a = elemento('poste', 100, 100, 100, 100);
  const b = elemento('arvore', 250, 180, 60, 40);
  const c = elemento('hidrante', 900, 900, 200, 80);

  it('iguala os vãos mantendo as pontas', () => {
    const documento = distribuir(comObjetos(c, a, b), ids(a, b, c), 'horizontal');
    const [x, y, z] = [a, b, c].map(objeto => achar(documento, objeto));
    expect([x.x, z.x]).toEqual([100, 900]);
    expect(y.x - 30 - (x.x + 50)).toBeCloseTo(z.x - 100 - (y.x + 30));
    expect(y.y).toBe(180);

    const vertical = distribuir(comObjetos(a, b, c), ids(a, b, c), 'vertical');
    const meio = achar(vertical, b);
    expect(meio.y - 20 - 150).toBeCloseTo(860 - (meio.y + 20));
  });

  it('exige três objetos livres', () => {
    const travado = { ...b, bloqueado: true };
    const documento = comObjetos(a, travado, c);
    expect(distribuir(documento, ids(a, travado, c), 'horizontal')).toBe(documento);
  });
});

describe('guias ao arrastar', () => {
  it('considera os vizinhos e o centro da folha, mas não o próprio objeto nem anotações', () => {
    const poste = elemento('poste', 400, 300, 100, 200);
    const arrastado = elemento('arvore', 50, 50, 20, 20);
    const cota = criarCota({ tipo: 'livre', x: 11, y: 12 }, { tipo: 'livre', x: 13, y: 14 });
    expect(listarApoios(comObjetos(poste, arrastado, cota), ids(arrastado))).toEqual({ x: [800, 350, 400, 450], y: [600, 200, 300, 400] });
  });

  it('adere ao apoio mais próximo em cada eixo e só dentro da tolerância', () => {
    const caixa = { x: 344, y: 1000, largura: 20, altura: 20 };
    expect(aderir(caixa, { x: [350, 352], y: [1040] }, 10)).toEqual({ dx: -2, dy: 0, guias: [{ eixo: 'x', posicao: 352 }] });
    expect(aderir(caixa, { x: [600], y: [1040] }, 10)).toEqual({ dx: 0, dy: 0, guias: [] });
  });
});
