import { describe, expect, it } from 'vitest';
import { buildPlaceholderMapping } from '@/lib/exportacao-placeholders';
import { criarDadosB601 } from '@shared/types/b601.types';
import { criarPecaColeta } from '../fixtures/b601-coleta';

const IDENTIFICACAO = 'Identificação da peça';
const pecas = [criarPecaColeta(IDENTIFICACAO, '94')];
const manual = (...textos: string[]) => ({
  material_enc: textos.map(texto => ({ natureza: 'Arma', quantidade: '01', tipo: 'Pistola', dito_oficio: texto, numero_lacre: 'L1' })),
});

/** Células de "Dito no Ofício", localizadas pelo cabeçalho da tabela. */
function colunaDitoNoOficio(chave: string, especificos: Record<string, unknown>): HTMLTableCellElement[] {
  const mapa = buildPlaceholderMapping({ repData: { campos_especificos: JSON.stringify(especificos) } });
  const documento = new DOMParser().parseFromString(mapa[chave], 'text/html');
  const linhas = Array.from(documento.querySelectorAll('tr'));
  const cabecalho = linhas.findIndex(linha => linha.textContent?.includes('Dito no Ofício'));
  const coluna = Array.from(linhas[cabecalho].cells).findIndex(celula => celula.textContent === 'Dito no Ofício');
  return linhas.slice(cabecalho + 1).map(linha => linha.cells[coluna]);
}

describe('coluna Dito no Ofício', () => {
  const naturezas = [
    ['b601', { b601: { ...criarDadosB601(), pecas } }],
    ['b602', { b602: { pecas } }],
  ] as const;

  it.each(naturezas)('fica pendente entre aspas nas peças do GDL, sem usar a identificação: %s', (natureza, especificos) => {
    const [celula, ...demais] = colunaDitoNoOficio(`${natureza}_tabela_material_oficio`, especificos);
    expect(demais).toHaveLength(0);
    expect(celula.textContent).toBe('"\u00a0XXX\u00a0"');
    expect(celula.querySelector('.campo-reservado[data-reservado="true"]')?.textContent).toBe('\u00a0XXX\u00a0');
  });

  it.each(naturezas)('mantém a identificação na chave usada pelos laudos existentes: %s', (natureza, especificos) => {
    const [celula] = colunaDitoNoOficio(`${natureza}_tabela_material_enc`, especificos);
    expect(celula.textContent).toBe(IDENTIFICACAO);
    expect(celula.querySelector('[data-reservado]')).toBeNull();
  });

  it('conserva o texto digitado no B-602 manual, sem duplicar as aspas', () => {
    const celulas = colunaDitoNoOficio('b602_tabela_material_oficio', { b602: manual('pistola preta', '"pistola preta"', '“pistola preta”') });
    expect(celulas.map(celula => celula.textContent)).toEqual(Array(3).fill('"pistola preta"'));
  });

  it('deixa pendente o texto vazio do B-602 manual', () => {
    const celulas = colunaDitoNoOficio('b602_tabela_material_oficio', { b602: manual('', '""', '  ') });
    expect(celulas.map(celula => celula.querySelectorAll('[data-reservado="true"]').length)).toEqual([1, 1, 1]);
  });

  it('trata o texto digitado como texto, não como marcação', () => {
    const [celula] = colunaDitoNoOficio('b602_tabela_material_oficio', { b602: manual('<img src=x> & "cano" curto') });
    expect(celula.querySelector('img')).toBeNull();
    expect(celula.textContent).toBe('"<img src=x> & "cano" curto"');
  });
});
