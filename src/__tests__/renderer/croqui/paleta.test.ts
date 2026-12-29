import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TIPOS_ELEMENTO } from '@shared/croqui/catalogo';
import {
  acrescentarRecente, buscarItens, CATEGORIAS, chaveDoItem, gravarRecolhido, itemDaChave, lerRecentes, lerRecolhido, objetoDeExemplo,
} from '@/components/croqui/paleta';
import { criarDocumento } from '@/components/croqui/objetos';
import { limitesDosObjetos } from '@/components/croqui/transformacao';
import { interpretarCroqui } from '@shared/croqui/documento';
import { usarIdentificadoresDistintos } from './identificadores';

usarIdentificadoresDistintos();
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

const itens = CATEGORIAS.flatMap(categoria => categoria.itens);
const CHAVE_RECENTES = 'lawdo:croqui:objetos-recentes:v1';

describe('itens do painel', () => {
  it('oferece todo o catálogo, sem chaves repetidas', () => {
    const chaves = itens.map(chaveDoItem);
    expect(new Set(chaves).size).toBe(chaves.length);
    expect(chaves).toEqual(expect.arrayContaining([...TIPOS_ELEMENTO]));
  });

  it('cria para cada item um objeto que o contrato aceita e que tem área para a miniatura', () => {
    for (const item of itens) {
      const documento = { ...criarDocumento(), objetos: [objetoDeExemplo(item)] };
      expect(interpretarCroqui(documento).ok, item.rotulo).toBe(true);
      const caixa = limitesDosObjetos(documento.objetos, documento);
      expect(caixa && caixa.largura > 0 && caixa.altura > 0, item.rotulo).toBe(true);
    }
  });
});

describe('busca de objetos', () => {
  it.each([
    ['carro', 'Automóvel'], ['guard rail', 'Defensa'], ['QUEBRA MOLAS', 'Lombada'], ['arvore', 'Árvore'], ['rotatoria', 'Rotatória'],
  ])('"%s" traz %s em primeiro lugar', (termo, rotulo) => {
    expect(buscarItens(termo)[0].rotulo).toBe(rotulo);
  });

  it('acha pela categoria e não devolve nada para termo vazio ou desconhecido', () => {
    expect(buscarItens('veiculos').map(item => item.rotulo)).toEqual(expect.arrayContaining(['Automóvel', 'Trator']));
    expect(buscarItens(' - ')).toEqual([]);
    expect(buscarItens('submarino')).toEqual([]);
  });
});

describe('preferências locais', () => {
  // O armazenamento do setup não guarda nada.
  beforeEach(() => {
    const dados = new Map<string, string>();
    vi.mocked(localStorage.getItem).mockImplementation(chave => dados.get(chave) ?? null);
    vi.mocked(localStorage.setItem).mockImplementation((chave, valor) => { dados.set(chave, valor); });
  });

  it('guarda os seis últimos, sem repetir', () => {
    let recentes = lerRecentes();
    for (const item of itens.slice(0, 7)) recentes = acrescentarRecente(recentes, item);
    recentes = acrescentarRecente(recentes, itens[3]);
    expect(recentes).toHaveLength(6);
    expect(recentes[0]).toBe(itens[3]);
    expect(lerRecentes()).toEqual(recentes);
  });

  it.each(['{', '"texto"', '{"a":1}', 'null'])('ignora conteúdo inválido: %s', valor => {
    localStorage.setItem(CHAVE_RECENTES, valor);
    expect(lerRecentes()).toEqual([]);
  });

  it('descarta chaves desconhecidas e mantém as válidas', () => {
    localStorage.setItem(CHAVE_RECENTES, JSON.stringify(['inexistente', 7, 'poste', 'poste']));
    expect(lerRecentes()).toEqual([itemDaChave('poste')]);
  });

  it('lembra se o painel está recolhido', () => {
    expect(lerRecolhido()).toBe(false);
    gravarRecolhido(true);
    expect(lerRecolhido()).toBe(true);
  });
});
