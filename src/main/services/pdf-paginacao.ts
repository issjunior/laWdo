import { DomUtils, parseDocument } from 'htmlparser2';
import type { ChildNode, Element } from 'domhandler';
import { normalizarQuebrasPaginaHtml } from '../../shared/utils/quebra-pagina.js';

/**
 * Ponto único de controle da paginação do PDF (exportação e prévia).
 * Vale para qualquer natureza de exame: título acompanha o conteúdo seguinte
 * e o fechamento não fica sozinho em uma folha.
 */
export const ESTILOS_PAGINACAO_PDF = `
  h2 { margin-top: 14px; margin-bottom: 6px; }
  h3 { margin-top: 10px; margin-bottom: 5px; }
  h2, h3 { break-after: avoid-page; page-break-after: avoid; }
  p { orphans: 2; widows: 2; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  .laudo-figure { break-inside: avoid-page; page-break-inside: avoid; }
  [data-laudo-fechamento] { break-before: avoid; page-break-before: avoid; }
  [data-quebra-pagina="true"] { break-after: page; page-break-after: always; height: 0; }
`;

const ATRIBUTO_GRUPO = 'data-paginacao-grupo';
const ESTILO_GRUPO = 'break-inside: avoid; page-break-inside: avoid;';
const BLOCOS_AGRUPAVEIS_APOS_TITULO = new Set(['p', 'ul', 'ol', 'figure']);

function ehTag(no: ChildNode | null): no is Element {
  return no?.type === 'tag';
}

function ehTextoVazio(no: ChildNode): boolean {
  return no.type === 'text' && !DomUtils.textContent(no).trim();
}

function ehParagrafoEspacador(no: ChildNode): boolean {
  return ehTag(no) && no.name === 'p'
    && !DomUtils.textContent(no).replace(/\u00a0/g, ' ').trim()
    && !no.attribs.style && !no.attribs['data-quebra-pagina'];
}

function ehEspacador(no: ChildNode): boolean {
  return ehTextoVazio(no)
    || (ehParagrafoEspacador(no) && !DomUtils.findOne(filho => filho.name === 'img', (no as Element).children));
}

function ehQuebraManual(no: Element): boolean {
  return no.attribs['data-quebra-pagina'] === 'true';
}

function ehFigura(no: Element): boolean {
  return no.name === 'figure' || (no.attribs.class ?? '').split(/\s+/).includes('laudo-figure');
}

function vizinhoSignificativo(no: ChildNode, direcao: 'prev' | 'next'): ChildNode | null {
  let atual = no[direcao];
  while (atual && ehEspacador(atual)) atual = atual[direcao];
  return atual;
}

function ehGrupo(no: unknown): boolean {
  return !!no && (no as Element).type === 'tag' && (no as Element).attribs[ATRIBUTO_GRUPO] === 'true';
}

/** Reúne `primeiro..ultimo` (irmãos) em um contêiner indivisível. */
function agrupar(primeiro: ChildNode, ultimo: ChildNode): void {
  const membros: ChildNode[] = [];
  for (let atual: ChildNode | null = primeiro; atual; atual = atual.next) {
    membros.push(atual);
    if (atual === ultimo) break;
  }
  const contenedor = parseDocument(`<div ${ATRIBUTO_GRUPO}="true" style="${ESTILO_GRUPO}"></div>`).children[0];
  DomUtils.append(ultimo, contenedor);
  for (const membro of membros) DomUtils.appendChild(contenedor as Element, membro);
}

export function removerEspacadoresEntreSecoes(html: string): string {
  const documento = parseDocument(html);
  const titulos = DomUtils.findAll(no => no.name === 'h2' || no.name === 'h3', documento.children);
  for (const titulo of titulos) {
    let anterior = titulo.prev;
    while (anterior && ehTextoVazio(anterior)) anterior = anterior.prev;
    while (anterior && ehParagrafoEspacador(anterior)) {
      const previo = anterior.prev;
      DomUtils.removeElement(anterior);
      anterior = previo;
      while (anterior && ehTextoVazio(anterior)) anterior = anterior.prev;
    }
  }
  return DomUtils.getOuterHTML(documento);
}

/** Título + primeiro bloco seguinte, e último bloco do corpo + fechamento, ficam juntos. */
export function agruparTitulosEFechamento(html: string): string {
  const documento = parseDocument(html);

  const titulos = DomUtils.findAll(no => no.name === 'h2' || no.name === 'h3', documento.children);
  for (const titulo of titulos) {
    if (ehGrupo(titulo.parent)) continue;
    const proximo = vizinhoSignificativo(titulo, 'next');
    if (!ehTag(proximo) || ehQuebraManual(proximo)) continue;
    if (BLOCOS_AGRUPAVEIS_APOS_TITULO.has(proximo.name) || ehFigura(proximo)) agrupar(titulo, proximo);
  }

  const fechamentos = DomUtils.findAll(no => no.attribs?.['data-laudo-fechamento'] === 'true', documento.children);
  for (const fechamento of fechamentos) {
    if (ehGrupo(fechamento.parent)) continue;
    const anterior = vizinhoSignificativo(fechamento, 'prev');
    if (!ehTag(anterior) || ehQuebraManual(anterior) || anterior.name === 'table') continue;
    agrupar(anterior, fechamento);
  }

  return DomUtils.getOuterHTML(documento);
}

export function prepararHtmlParaPdf(html: string): string {
  return agruparTitulosEFechamento(removerEspacadoresEntreSecoes(normalizarQuebrasPaginaHtml(html)));
}
