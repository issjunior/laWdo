import { describe, expect, it } from 'vitest';
import { ESTILOS_PAGINACAO_PDF, prepararHtmlParaPdf } from '../../main/services/pdf-paginacao';

const FECHAMENTO = '<div data-laudo-fechamento="true"><p>Perito</p></div>';
const QUEBRA = '<div data-quebra-pagina="true" style="break-after: page;"></div>';
const contarGrupos = (html: string) => (html.match(/data-paginacao-grupo/g) ?? []).length;

describe('prepararHtmlParaPdf', () => {
  it('mantém o título no mesmo grupo do parágrafo seguinte', () => {
    const html = prepararHtmlParaPdf('<h2>Titulo</h2><p>texto</p><p>outro</p>');
    expect(html).toMatch(/data-paginacao-grupo="true"[^>]*><h2>Titulo<\/h2><p>texto<\/p><\/div><p>outro<\/p>/);
  });

  it('remove espaçador antes do título e mantém o que fica entre título e texto no grupo', () => {
    const html = prepararHtmlParaPdf('<p>antes</p><p>&nbsp;</p><h2>T</h2><p>&nbsp;</p><p>texto</p>');
    expect(html).toContain('<p>antes</p><div');
    expect(html).toMatch(/<h2>T<\/h2>.*<p>texto<\/p><\/div>/);
  });

  it('não agrupa título seguido de tabela nem de quebra manual', () => {
    expect(contarGrupos(prepararHtmlParaPdf('<h2>T</h2><table><tr><td>a</td></tr></table>'))).toBe(0);
    expect(contarGrupos(prepararHtmlParaPdf(`<h3>T</h3>${QUEBRA}<p>x</p>`))).toBe(0);
  });

  it('une o último bloco do corpo ao fechamento', () => {
    const html = prepararHtmlParaPdf(`<p>corpo</p><p>fim</p>${FECHAMENTO}`);
    expect(html).toMatch(/data-paginacao-grupo="true"[^>]*><p>fim<\/p><div data-laudo-fechamento/);
    expect(html).toContain('<p>corpo</p><div data-paginacao-grupo');
  });

  it('não agrupa o fechamento após quebra manual ou tabela', () => {
    expect(contarGrupos(prepararHtmlParaPdf(`<p>x</p>${QUEBRA}${FECHAMENTO}`))).toBe(0);
    expect(contarGrupos(prepararHtmlParaPdf(`<table><tr><td>a</td></tr></table>${FECHAMENTO}`))).toBe(0);
  });

  it('funciona sem fechamento e sem títulos', () => {
    expect(prepararHtmlParaPdf('<p>so texto</p>')).toBe('<p>so texto</p>');
    expect(contarGrupos(prepararHtmlParaPdf('<h2>T</h2><p>a</p>'))).toBe(1);
  });

  it('é idempotente', () => {
    const entrada = `<h2>A</h2><p>a</p><h3>B</h3><p>b</p><p>fim</p>${FECHAMENTO}`;
    const uma = prepararHtmlParaPdf(entrada);
    expect(prepararHtmlParaPdf(uma)).toBe(uma);
  });

  it('preserva parágrafo vazio com estilo e a quebra de página', () => {
    const html = prepararHtmlParaPdf(`<p style="margin-top:20pt"></p>${QUEBRA}<h2>T</h2><p>x</p>`);
    expect(html).toContain('<p style="margin-top:20pt"></p>');
    expect(html).toContain('data-quebra-pagina="true"');
  });

  it('preserva parágrafo que contém somente imagem ao localizar vizinhos', () => {
    const html = prepararHtmlParaPdf('<h2>T</h2><p><img src="a.png"></p>');
    expect(html).toMatch(/<h2>T<\/h2><p><img src="a.png"><\/p><\/div>/);
  });

  it('normaliza <!-- pagebreak --> para o marcador canônico', () => {
    const html = prepararHtmlParaPdf('<p>a</p><!-- pagebreak --><p>b</p>');
    expect(html).toContain('data-quebra-pagina="true"');
    expect(html).not.toContain('pagebreak');
  });
});

describe('ESTILOS_PAGINACAO_PDF', () => {
  it('cobre título, tabela, figura, fechamento e quebra manual', () => {
    expect(ESTILOS_PAGINACAO_PDF).toMatch(/h2, h3 \{[^}]*break-after: avoid-page/);
    expect(ESTILOS_PAGINACAO_PDF).toMatch(/tr \{[^}]*break-inside: avoid/);
    expect(ESTILOS_PAGINACAO_PDF).toMatch(/\.laudo-figure \{[^}]*break-inside: avoid-page/);
    expect(ESTILOS_PAGINACAO_PDF).toMatch(/\[data-laudo-fechamento\] \{[^}]*break-before: avoid/);
    expect(ESTILOS_PAGINACAO_PDF).toMatch(/\[data-quebra-pagina="true"\] \{[^}]*break-after: page/);
  });
});
