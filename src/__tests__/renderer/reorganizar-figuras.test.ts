import type { Editor } from 'tinymce';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  centralizarFigurasSozinhas, definirAlturaParFiguras, normalizarParesFiguras, obterAcoesReorganizacao, obterAlturaParFigura,
  removerOcorrenciaFigura, reorganizarFiguras, type AcaoReorganizacaoFiguras,
} from '@/features/figuras/documento';
import { reorganizarFigurasNoEditor } from '@/features/figuras/editor';
import { parseHtmlParaEstrutura } from '@/lib/exportacao-parser';
import { criarHtmlFigura } from '@shared/figura/html';

const FONTE = 'data:image/png;base64,AA';

function htmlFigura(id: string, exemplo = false): string {
  return criarHtmlFigura(FONTE, id, `Legenda ${id}`, exemplo).replace('<figure ', `<figure data-figure-id="o-${id}" `);
}

/** Tabela 1x2 dos templates: foto `a` e, à direita, `b` (exemplo por padrão). */
function montarTabela({ titulo = false, exemploB = true } = {}): Document {
  const documento = document.implementation.createHTMLDocument('');
  documento.body.innerHTML = '<p>Antes</p><table border="0" style="border-width:0px">'
    + (titulo ? '<thead><tr><th colspan="2">TOMADAS FOTOGRÁFICAS</th></tr></thead>' : '')
    + `<tbody><tr><td style="border-width:0px">${htmlFigura('a')}</td><td style="border-width:0px">${htmlFigura('b', exemploB)}</td></tr></tbody></table><p>Depois</p>`;
  normalizarParesFiguras(documento.body);
  return documento;
}

const obterFiguras = (documento: Document) => Array.from(documento.querySelectorAll<HTMLElement>('figure'));
const obterFigura = (documento: Document, id: string) => documento.querySelector<HTMLElement>(`[data-figure-id="o-${id}"]`)!;
const obterIds = (documento: Document) => obterFiguras(documento).map(figura => figura.getAttribute('data-image-id'));
const obterLegendas = (documento: Document) => Array.from(documento.querySelectorAll('figcaption')).map(legenda => legenda.textContent);
const obterFormatos = (documento: Document) => Array.from(documento.querySelectorAll('tbody tr'))
  .map(linha => linha.getAttribute('data-figura-linha') ?? (linha.children.length === 2 ? 'par' : 'outro'));

/** Compara os próprios nós: `toEqual` aceitaria a troca entre exemplos de mesmo conteúdo. */
function esperarMesmosNos(atuais: HTMLElement[], esperados: HTMLElement[]): void {
  expect(atuais).toHaveLength(esperados.length);
  atuais.forEach((figura, indice) => expect(figura).toBe(esperados[indice]));
}

/** Abrir ou salvar de novo não pode mudar o HTML; do contrário surgiria uma falsa pendência. */
function esperarEstavel(documento: Document): void {
  const html = documento.body.innerHTML;
  expect(centralizarFigurasSozinhas(documento.body)).toBe(false);
  expect(normalizarParesFiguras(documento.body)).toBe(false);
  const reaberto = new DOMParser().parseFromString(html, 'text/html');
  normalizarParesFiguras(reaberto.body);
  expect(reaberto.body.innerHTML).toBe(html);
}

describe('reorganização da tabela de figuras', () => {
  beforeEach(() => {
    let sequencia = 0;
    vi.spyOn(crypto, 'randomUUID').mockImplementation(() => `figura-${++sequencia}-0-0-0`);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('monta duas figuras em cima e uma embaixo, em largura média e em largura máxima', () => {
    const documento = montarTabela({ titulo: true });
    definirAlturaParFiguras(obterFigura(documento, 'a'), 140);

    expect(reorganizarFiguras(obterFigura(documento, 'a'), 'adicionar-abaixo').alterou).toBe(true);
    const nova = obterFiguras(documento)[2];
    expect(obterFormatos(documento)).toEqual(['par', 'metade']);
    expect(nova.getAttribute('data-dummy')).toBe('true');
    expect(nova.style.width).toBe('50%');
    expect(obterAlturaParFigura(nova)).toBe(140);
    expect(nova.closest('td')?.colSpan).toBe(2);
    expect(nova.closest('td')?.style.borderWidth).toBe('0px');
    esperarEstavel(documento);

    reorganizarFiguras(nova, 'tamanho-inteira');
    expect(obterFormatos(documento)).toEqual(['par', 'inteira']);
    expect(obterAlturaParFigura(nova)).toBe(67);
    esperarEstavel(documento);

    reorganizarFiguras(nova, 'tamanho-metade');
    expect(obterFormatos(documento)).toEqual(['par', 'metade']);
    expect(obterAlturaParFigura(nova)).toBe(140);
    expect(documento.querySelector('thead')?.textContent).toBe('TOMADAS FOTOGRÁFICAS');
  });

  it('limita a altura em largura máxima para a figura caber na folha', () => {
    const documento = montarTabela();
    const figura = obterFigura(documento, 'a');
    reorganizarFiguras(figura, 'usar-so-uma');
    definirAlturaParFiguras(figura, 150);
    expect(obterAlturaParFigura(figura)).toBe(125);
    esperarEstavel(documento);
  });

  it.each(['a', 'b'])('usa só a foto real e retira o exemplo ao agir sobre a figura %s', id => {
    const documento = montarTabela();
    const real = obterFigura(documento, 'a');
    expect(reorganizarFiguras(obterFigura(documento, id), 'usar-so-uma').alterou).toBe(true);
    esperarMesmosNos(obterFiguras(documento), [real]);
    expect(obterFormatos(documento)).toEqual(['inteira']);
    esperarEstavel(documento);
  });

  it('separa e junta duas fotos reais sem perder nós, ordem ou legendas', () => {
    const documento = montarTabela({ exemploB: false });
    const figuras = obterFiguras(documento);
    const legendas = obterLegendas(documento);
    expect(obterAcoesReorganizacao(figuras[0])?.acoes).not.toContain('usar-so-uma');

    reorganizarFiguras(figuras[1], 'uma-por-linha');
    expect(obterFormatos(documento)).toEqual(['inteira', 'inteira']);
    expect(obterAcoesReorganizacao(figuras[0])?.acoes).toEqual(expect.arrayContaining(['juntar-abaixo']));
    expect(obterAcoesReorganizacao(figuras[0])?.acoes).not.toContain('juntar-acima');

    for (const [indice, acao] of [[0, 'juntar-abaixo'], [1, 'juntar-acima']] as const) {
      reorganizarFiguras(figuras[indice], acao);
      expect(obterFormatos(documento)).toEqual(['par']);
      esperarMesmosNos(obterFiguras(documento), figuras);
      expect(obterLegendas(documento)).toEqual(legendas);
      esperarEstavel(documento);
      reorganizarFiguras(figuras[0], 'uma-por-linha');
    }
  });

  it('adiciona um exemplo ao lado da figura única e volta a usar só ela', () => {
    const documento = montarTabela();
    const real = obterFigura(documento, 'a');
    const legendas = obterLegendas(documento).slice(0, 1);
    reorganizarFiguras(real, 'usar-so-uma');

    expect(reorganizarFiguras(real, 'adicionar-ao-lado').alterou).toBe(true);
    const [primeira, exemplo] = obterFiguras(documento);
    expect(obterFormatos(documento)).toEqual(['par']);
    expect(primeira).toBe(real);
    expect(exemplo.getAttribute('data-dummy')).toBe('true');
    expect(exemplo.getAttribute('data-figure-id')).not.toBe(real.getAttribute('data-figure-id'));
    esperarEstavel(documento);

    reorganizarFiguras(exemplo, 'usar-so-uma');
    expect(obterFormatos(documento)).toEqual(['inteira']);
    esperarMesmosNos(obterFiguras(documento), [real]);
    expect(obterLegendas(documento)).toEqual(legendas);
    esperarEstavel(documento);
  });

  it('mantém a tabela com título, com a célula livre, ao remover a última figura dimensionada', () => {
    const documento = montarTabela({ titulo: true });
    reorganizarFiguras(obterFigura(documento, 'a'), 'usar-so-uma');
    removerOcorrenciaFigura(documento.body, obterFigura(documento, 'a'));
    expect(documento.querySelector('thead')?.textContent).toBe('TOMADAS FOTOGRÁFICAS');
    expect(documento.querySelector('figure')).toBeNull();
    expect(documento.querySelectorAll('tbody td')).toHaveLength(1);
    expect(documento.querySelector('tbody td')?.textContent).toBe('');
    expect(documento.querySelector('[data-figura-linha]')).toBeNull();
    esperarEstavel(documento);
  });

  it('retira a linha da figura única removida e a tabela sem outro conteúdo', () => {
    const comTitulo = montarTabela({ titulo: true });
    reorganizarFiguras(obterFigura(comTitulo, 'a'), 'adicionar-abaixo');
    removerOcorrenciaFigura(comTitulo.body, obterFiguras(comTitulo)[2]);
    expect(obterFormatos(comTitulo)).toEqual(['par']);
    expect(comTitulo.querySelector('thead')).not.toBeNull();

    const semTitulo = montarTabela();
    reorganizarFiguras(obterFigura(semTitulo, 'a'), 'usar-so-uma');
    removerOcorrenciaFigura(semTitulo.body, obterFigura(semTitulo, 'a'));
    expect(semTitulo.querySelector('table')).toBeNull();
    expect(semTitulo.body.textContent).toContain('Antes');
    expect(semTitulo.body.textContent).toContain('Depois');
  });

  it('não oferece reorganização fora de tabela, com texto na célula ou com imagem em processamento', () => {
    const solta = document.implementation.createHTMLDocument('');
    solta.body.innerHTML = htmlFigura('a');
    expect(obterAcoesReorganizacao(obterFigura(solta, 'a'))).toBeNull();

    const comTexto = montarTabela();
    obterFigura(comTexto, 'a').closest('td')!.append('Observação do perito');
    expect(obterAcoesReorganizacao(obterFigura(comTexto, 'a'))).toBeNull();

    const processando = montarTabela();
    obterFigura(processando, 'b').setAttribute('data-imagem-processando', 'true');
    const html = processando.body.innerHTML;
    expect(obterAcoesReorganizacao(obterFigura(processando, 'a'))).toBeNull();
    expect(reorganizarFiguras(obterFigura(processando, 'a'), 'adicionar-abaixo').alterou).toBe(false);
    expect(processando.body.innerHTML).toBe(html);
  });

  it('mantém formatos válidos e preserva as figuras em sequências variadas de ações', () => {
    let semente = 7;
    const sortear = (limite: number) => {
      semente = (semente * 1103515245 + 12345) & 0x7fffffff;
      return (semente >> 8) % limite;
    };
    const aplicadas = new Set<AcaoReorganizacaoFiguras>();
    for (let rodada = 0; rodada < 6; rodada++) {
      const documento = montarTabela({ titulo: rodada % 2 === 0 });
      for (let passo = 0; passo < 10; passo++) {
        const antes = obterFiguras(documento);
        const alvo = antes[sortear(antes.length)];
        const acoes = obterAcoesReorganizacao(alvo)!.acoes;
        const acao = acoes[sortear(acoes.length)];
        reorganizarFiguras(alvo, acao);
        aplicadas.add(acao);
        const depois = obterFiguras(documento);
        if (acao === 'usar-so-uma') expect(depois).toHaveLength(antes.length - 1);
        else esperarMesmosNos(depois.filter(figura => antes.includes(figura)), antes);
        obterFormatos(documento).forEach(formato => expect(['par', 'metade', 'inteira']).toContain(formato));
        esperarEstavel(documento);
      }
    }
    expect(aplicadas.size).toBeGreaterThanOrEqual(6);
  }, 30_000);

  it('aplica a ação no editor em um único passo de desfazer e renumera as legendas', () => {
    const documento = montarTabela({ exemploB: false });
    const segunda = documento.createElement('div');
    segunda.innerHTML = htmlFigura('c');
    documento.body.append(segunda.firstElementChild!);
    const transact = vi.fn((executar: () => void) => executar());
    const editor = {
      getBody: () => documento.body, undoManager: { transact }, execCommand: vi.fn(), nodeChanged: vi.fn(),
    } as unknown as Editor;

    expect(reorganizarFigurasNoEditor(editor, obterFigura(documento, 'a'), 'adicionar-abaixo')).toBe(true);
    expect(transact).toHaveBeenCalledOnce();
    expect(obterIds(documento)[3]).toBe('c');
    expect(obterLegendas(documento).map(legenda => legenda?.match(/^Figura \d+/)?.[0])).toEqual(['Figura 01', 'Figura 02', 'Figura 03', 'Figura 04']);
    expect(reorganizarFigurasNoEditor(editor, obterFigura(documento, 'c'), 'adicionar-abaixo')).toBe(false);
  });

  it('marca na exportação somente a figura em largura máxima', () => {
    const documento = montarTabela({ exemploB: false });
    const [a] = obterFiguras(documento);
    reorganizarFiguras(a, 'adicionar-abaixo');
    const nova = obterFiguras(documento)[2];
    nova.removeAttribute('data-dummy');
    nova.querySelector('img')!.setAttribute('src', FONTE);
    const contar = () => {
      const [tabela] = parseHtmlParaEstrutura(documento.body.innerHTML).secoes.flatMap(secao => secao.blocos).filter(bloco => bloco.tipo === 'tabela');
      return tabela.linhas.map(linha => linha.map(celula => celula.blocos?.some(bloco => bloco.tipo === 'figura' && bloco.linhaInteira) ?? false));
    };
    expect(contar()).toEqual([[false, false], [false]]);
    reorganizarFiguras(nova, 'tamanho-inteira');
    expect(contar()).toEqual([[false, false], [true]]);
  });
});
