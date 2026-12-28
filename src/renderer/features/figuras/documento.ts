/**
 * Funções utilitárias para manipulação de figuras e legendas no laudo
 */
import {
  AJUSTE_VISUAL_PADRAO_PAR_FIGURAS,
  ajusteVisualParFigurasValido,
  alturaEnquadramentoLegado,
  alturaMaximaLinhaFiguras,
  alturaParFigurasValida,
  ALTURA_PADRAO_PAR_FIGURAS,
  ATRIBUTO_FIGURA_LINHA,
  ATRIBUTO_LAYOUT_PARES_FIGURAS,
  enquadramentoParFigurasValido,
  normalizarAlturaParFiguras,
  normalizarAjusteVisualParFiguras,
  tamanhoFiguraLinhaValido,
  type AjusteVisualParFiguras,
  type TamanhoFiguraLinha,
} from '@shared/figura/enquadramento';
import { criarHtmlFigura, PREFIXO_LEGENDA_FIGURA, SELETOR_NOTA_TRATAMENTO, URL_FIGURA_DUMMY } from '@shared/figura/html';
import type { TratamentoFigura } from '@shared/types/imagem-laudo.types';
import { criarHtmlNotaTratamento, definirNotaTratamento, lerNotaTratamento, separarNotaDaLegenda } from './nota-tratamento';

export function criarFiguraLaudoHtml(
  url: string,
  imagemId: string,
  legenda: string,
  opcoes: { dummy?: boolean; previa?: boolean; quebraFinal?: boolean; tratamentos?: TratamentoFigura[] } = {},
): string {
  // A legenda guardada com a imagem pode trazer a nota do formato anterior.
  const separada = separarNotaDaLegenda(legenda);
  const tratamentos = opcoes.tratamentos ?? separada.tratamentos;
  let html = criarHtmlFigura(url, imagemId, separada.legenda, opcoes.dummy).replace('<figure ', `<figure data-figure-id="${crypto.randomUUID()}" `);
  if (opcoes.previa) html = html.replace('<figure ', '<figure data-imagem-previa="true" ');
  if (tratamentos?.length) html = html.replace('</figure>', `${criarHtmlNotaTratamento(tratamentos)}</figure>`);
  return opcoes.quebraFinal ? `${html}<br>` : html;
}

/** Imagem pronta para entrar no documento. */
export interface FiguraInserida { url: string; id: string; legenda: string; previa?: boolean; tratamentos?: TratamentoFigura[] }

export function criarFigurasLaudoHtml(imagens: FiguraInserida[]): string {
  return imagens.map(imagem => criarFiguraLaudoHtml(imagem.url, imagem.id, imagem.legenda, { previa: imagem.previa, quebraFinal: true, tratamentos: imagem.tratamentos })).join('');
}

function prepararIdentidadesFiguras(raiz: ParentNode): void {
  const identidades = new Set<string>();
  raiz.querySelectorAll<HTMLElement>('figure.laudo-figure').forEach(figura => {
    let identidade = figura.getAttribute('data-figure-id');
    if (!identidade || identidades.has(identidade)) {
      identidade = crypto.randomUUID();
      figura.setAttribute('data-figure-id', identidade);
    }
    identidades.add(identidade);
  });
}

export function prepararIdentidadesFigurasHtml(html: string): string {
  if (!html.includes('laudo-figure')) return html;
  const documento = new DOMParser().parseFromString(html, 'text/html');
  prepararIdentidadesFiguras(documento.body);
  return documento.body.innerHTML;
}
const ID_MOLDURA_VAZIA_LOCAL_NECROPSIA = 'dummy-b601-local-necropsia-material-apresentado-1';
const ATRIBUTO_ENQUADRAMENTO = 'data-enquadramento-figura';
const ATRIBUTO_LAYOUT_LINHA = 'data-layout-figuras';
const ATRIBUTO_ALTURA_PAR = 'data-altura-par-figuras';
const ATRIBUTO_AJUSTE_VISUAL_PAR = 'data-ajuste-visual-par';
const ATRIBUTO_LAYOUT_TABELA = ATRIBUTO_LAYOUT_PARES_FIGURAS;
const ATRIBUTO_TABELA_SEM_BORDA = 'data-tabela-sem-borda';
const ATRIBUTO_QUADRO_IMAGEM = 'data-quadro-figura';
const ATRIBUTO_CONTÊINER_QUADRO = 'data-conteiner-quadro-figura';

export function obterTabelaParFigura(figura: Element): HTMLTableElement | null {
  return figura.closest<HTMLTableElement>(`table[${ATRIBUTO_LAYOUT_TABELA}]`);
}

export function obterAtributosObservadosFiguras(): string[] {
  return [
    'src', 'style', 'data-image-id', 'data-image-original-id', 'data-dummy',
    ATRIBUTO_LAYOUT_TABELA, ATRIBUTO_TABELA_SEM_BORDA, ATRIBUTO_LAYOUT_LINHA, ATRIBUTO_ALTURA_PAR, ATRIBUTO_AJUSTE_VISUAL_PAR, ATRIBUTO_ENQUADRAMENTO, ATRIBUTO_FIGURA_LINHA,
    ATRIBUTO_QUADRO_IMAGEM, ATRIBUTO_CONTÊINER_QUADRO,
  ];
}
type PropriedadeEstiloEnquadramento = 'width' | 'height' | 'aspectRatio' | 'objectFit' | 'objectPosition'
  | 'backgroundColor' | 'boxSizing' | 'display' | 'verticalAlign' | 'overflow' | 'paddingBottom'
  | 'position' | 'top' | 'left' | 'tableLayout' | 'margin' | 'padding' | 'border';

function definirEstilo(elemento: HTMLElement, propriedade: PropriedadeEstiloEnquadramento, valor: string): boolean {
  if (elemento.style[propriedade] === valor) return false;
  elemento.style[propriedade] = valor;
  elemento.removeAttribute('data-mce-style');
  return true;
}

function removerEstilo(elemento: HTMLElement, propriedade: PropriedadeEstiloEnquadramento): boolean {
  if (!elemento.style[propriedade]) return false;
  elemento.style[propriedade] = '';
  elemento.removeAttribute('data-mce-style');
  if (!elemento.getAttribute('style')?.trim()) elemento.removeAttribute('style');
  return true;
}

function removerEnquadramentoFigura(figura: HTMLElement): boolean {
  if (!figura.hasAttribute(ATRIBUTO_ENQUADRAMENTO)
    && !figura.hasAttribute(ATRIBUTO_ALTURA_PAR)
    && !figura.hasAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR)) return false;
  let alterou = true;
  figura.removeAttribute(ATRIBUTO_ENQUADRAMENTO);
  figura.removeAttribute(ATRIBUTO_ALTURA_PAR);
  figura.removeAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR);
  if (figura.style.width === '100%' || figura.style.width === '50%') alterou = removerEstilo(figura, 'width') || alterou;
  if (figura.style.display === 'block') alterou = removerEstilo(figura, 'display') || alterou;
  if (figura.style.boxSizing === 'border-box') alterou = removerEstilo(figura, 'boxSizing') || alterou;
  if (figura.style.margin === '0px' || figura.style.margin === '0px auto') alterou = removerEstilo(figura, 'margin') || alterou;
  const imagem = figura.querySelector<HTMLElement>('img');
  if (!imagem) return alterou;
  const conteiner = imagem.parentElement?.hasAttribute(ATRIBUTO_CONTÊINER_QUADRO)
    ? imagem.parentElement : null;
  if (imagem.hasAttribute(ATRIBUTO_QUADRO_IMAGEM)) imagem.removeAttribute(ATRIBUTO_QUADRO_IMAGEM);
  for (const propriedade of [
    'width', 'height', 'aspectRatio', 'objectFit', 'objectPosition', 'backgroundColor', 'boxSizing', 'display',
    'position', 'top', 'left', 'margin',
  ] as const) {
    alterou = removerEstilo(imagem, propriedade) || alterou;
  }
  if (conteiner) conteiner.replaceWith(imagem);
  return alterou;
}

function celulaSemConteudoAlemDaFigura(celula: HTMLTableCellElement, figura?: Element): boolean {
  const copia = celula.cloneNode(true) as HTMLTableCellElement;
  if (figura) {
    const figuras = Array.from(celula.querySelectorAll('figure.laudo-figure'));
    copia.querySelectorAll('figure.laudo-figure').item(figuras.indexOf(figura))?.remove();
  }
  const possuiElementoEstrutural = Array.from(copia.querySelectorAll('*')).some(elemento => {
    if (!elemento.matches('p, div, span, br')) return true;
    return Array.from(elemento.attributes)
      .some(atributo => atributo.name.startsWith('data-') && !atributo.name.startsWith('data-mce-'));
  });
  if (possuiElementoEstrutural) return false;
  return !copia.textContent?.replace(/[\u00a0\u200B\uFEFF]/g, ' ').trim();
}

function removerNosAuxiliaresVazios(celula: HTMLTableCellElement): void {
  Array.from(celula.children).forEach(elemento => {
    if (!elemento.matches('p, div, span, br')) return;
    if (elemento.querySelector('figure.laudo-figure')) return;
    if (!celulaSemConteudoAlemDaFigura(elemento as HTMLTableCellElement)) return;
    elemento.remove();
  });
}

function ehCelulaTabela(elemento: Element): elemento is HTMLTableCellElement {
  return elemento.tagName === 'TD' || elemento.tagName === 'TH';
}

function obterParFotografico(linha: HTMLTableRowElement): {
  celulas: [HTMLTableCellElement, HTMLTableCellElement];
  figuras: [HTMLElement, HTMLElement];
} | null {
  const celulas = Array.from(linha.children).filter(ehCelulaTabela);
  if (celulas.length !== 2 || celulas.some(celula => celula.colSpan !== 1 || celula.rowSpan !== 1)) return null;
  const figuras = celulas.map(celula => Array.from(celula.querySelectorAll<HTMLElement>('figure.laudo-figure'))
    .filter(figura => figura.closest('td, th') === celula));
  if (figuras.some(lista => lista.length !== 1)
    || celulas.some((celula, indice) => !celulaSemConteudoAlemDaFigura(celula, figuras[indice][0]))) return null;
  return {
    celulas: celulas as [HTMLTableCellElement, HTMLTableCellElement],
    figuras: [figuras[0][0], figuras[1][0]],
  };
}

interface LinhaUnica {
  celula: HTMLTableCellElement;
  figura: HTMLElement;
  /** Ausente na figura apenas centralizada, que conserva o tamanho natural da imagem. */
  tamanho?: TamanhoFiguraLinha;
}

function obterLinhaUnica(linha: HTMLTableRowElement): LinhaUnica | null {
  const celulas = Array.from(linha.children).filter(ehCelulaTabela);
  if (celulas.length !== 1 || celulas[0].colSpan !== 2 || celulas[0].rowSpan !== 1) return null;
  const [celula] = celulas;
  const figuras = Array.from(celula.querySelectorAll<HTMLElement>('figure.laudo-figure'))
    .filter(figura => figura.closest('td, th') === celula);
  if (figuras.length !== 1 || !celulaSemConteudoAlemDaFigura(celula, figuras[0])) return null;
  const tamanho = linha.getAttribute(ATRIBUTO_FIGURA_LINHA);
  return { celula, figura: figuras[0], tamanho: tamanhoFiguraLinhaValido(tamanho) ? tamanho : undefined };
}

interface LinhaFotografica {
  celulas: HTMLTableCellElement[];
  figuras: HTMLElement[];
  /** Presente somente na linha com uma única figura. */
  tamanho?: TamanhoFiguraLinha;
}

/** Linha cujas figuras usam quadro: um par ou uma figura única com tamanho definido. */
function obterLinhaFotografica(linha: HTMLTableRowElement): LinhaFotografica | null {
  const par = obterParFotografico(linha);
  if (par) return par;
  const unica = obterLinhaUnica(linha);
  return unica?.tamanho ? { celulas: [unica.celula], figuras: [unica.figura], tamanho: unica.tamanho } : null;
}

function lerAlturaParAtributo(elemento: Element): number | undefined {
  const valor = Number(elemento.getAttribute(ATRIBUTO_ALTURA_PAR));
  return alturaParFigurasValida(valor) ? valor : undefined;
}

function obterAlturaParLinha(linha: HTMLTableRowElement, { figuras, tamanho }: LinhaFotografica): number {
  return Math.min(lerAlturaParLinha(linha, figuras), alturaMaximaLinhaFiguras(tamanho === 'inteira'));
}

function lerAlturaParLinha(linha: HTMLTableRowElement, figuras: HTMLElement[]): number {
  const alturaPersistida = lerAlturaParAtributo(linha)
    ?? figuras.map(lerAlturaParAtributo).find((valor): valor is number => valor !== undefined);
  if (alturaPersistida !== undefined) return alturaPersistida;
  const enquadramentoLinha = linha.getAttribute(ATRIBUTO_LAYOUT_LINHA);
  const enquadramentoFigura = figuras.map(figura => figura.getAttribute(ATRIBUTO_ENQUADRAMENTO))
    .find(enquadramentoParFigurasValido);
  return alturaEnquadramentoLegado(enquadramentoParFigurasValido(enquadramentoLinha) ? enquadramentoLinha : enquadramentoFigura)
    ?? ALTURA_PADRAO_PAR_FIGURAS;
}

function obterAjusteVisualParLinha(linha: HTMLTableRowElement, figuras: HTMLElement[]): AjusteVisualParFiguras {
  const valorLinha = linha.getAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR);
  if (ajusteVisualParFigurasValido(valorLinha)) return valorLinha;
  const valorFigura = figuras.map(figura => figura.getAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR))
    .find(ajusteVisualParFigurasValido);
  return valorFigura ?? AJUSTE_VISUAL_PADRAO_PAR_FIGURAS;
}

export function obterAlturaParFigura(figura: Element): number | undefined {
  const fotografica = obterLinhaDaFigura(figura);
  return fotografica ? obterAlturaParLinha(fotografica.linha, fotografica) : undefined;
}

export function obterAjusteVisualParFigura(figura: Element): AjusteVisualParFiguras | undefined {
  const fotografica = obterLinhaDaFigura(figura);
  return fotografica ? obterAjusteVisualParLinha(fotografica.linha, fotografica.figuras) : undefined;
}

export function figuraOcupaLinhaInteira(figura: Element): boolean {
  return obterLinhaDaFigura(figura)?.tamanho === 'inteira';
}

function centralizarFiguraRestante(
  linha: HTMLTableRowElement,
  celulaFigura: HTMLTableCellElement,
  figura: HTMLElement,
  celulaVazia: HTMLTableCellElement,
): void {
  removerNosAuxiliaresVazios(celulaFigura);
  removerNosAuxiliaresVazios(celulaVazia);
  linha.removeAttribute(ATRIBUTO_LAYOUT_LINHA);
  linha.removeAttribute(ATRIBUTO_ALTURA_PAR);
  linha.removeAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR);
  removerEnquadramentoFigura(figura);
  [celulaFigura, celulaVazia].forEach(celula => {
    if (celula.style.verticalAlign === 'top') removerEstilo(celula, 'verticalAlign');
    if (celula.style.width === '50%') removerEstilo(celula, 'width');
    if (celula.style.padding === '2px') removerEstilo(celula, 'padding');
  });
  const tabela = linha.closest<HTMLTableElement>('table');
  if (tabela && !Array.from(tabela.rows).some(obterLinhaFotografica)) {
    const eraLayoutDePar = tabela.hasAttribute(ATRIBUTO_LAYOUT_TABELA);
    tabela.removeAttribute(ATRIBUTO_LAYOUT_TABELA);
    if (tabela.style.tableLayout === 'fixed') removerEstilo(tabela, 'tableLayout');
    if (eraLayoutDePar) {
      tabela.setAttribute(ATRIBUTO_TABELA_SEM_BORDA, 'true');
      definirEstilo(tabela, 'border', '0px');
    }
  }
  if (tabela?.hasAttribute('border') && tabela.getAttribute('border') === '0') definirEstilo(celulaFigura, 'border', '0px');
  celulaVazia.remove();
  celulaFigura.colSpan = 2;
  celulaFigura.style.textAlign = 'center';
  figura.style.marginLeft = 'auto';
  figura.style.marginRight = 'auto';
}

function removerFiguraEReorganizarPar(figura: HTMLElement): boolean {
  const linha = figura.closest<HTMLTableRowElement>('tr');
  if (!linha) return false;
  const par = obterParFotografico(linha);
  if (!par) return false;
  const indiceFigura = par.figuras.indexOf(figura);
  if (indiceFigura < 0) return false;
  const indiceRestante = 1 - indiceFigura;
  figura.remove();
  centralizarFiguraRestante(
    linha,
    par.celulas[indiceRestante],
    par.figuras[indiceRestante],
    par.celulas[indiceFigura],
  );
  return true;
}

function removerFiguraELinhaUnica(figura: HTMLElement): boolean {
  const linha = figura.closest<HTMLTableRowElement>('tr');
  const unica = linha && obterLinhaUnica(linha);
  if (!linha || !unica?.tamanho || unica.figura !== figura) return false;
  const tabela = linha.closest<HTMLTableElement>('table');
  if (tabela && tabela.rows.length > 1 && Array.from(tabela.rows).some(outra => outra !== linha && outra.querySelector('.laudo-figure'))) {
    linha.remove();
  } else if (tabela && !tabela.querySelector('caption')
    && Array.from(tabela.rows).every(outra => outra === linha || !outra.textContent?.trim())) {
    if (tabela.previousElementSibling || tabela.nextElementSibling) tabela.remove();
    else {
      const paragrafo = tabela.ownerDocument.createElement('p');
      paragrafo.innerHTML = '&nbsp;';
      tabela.replaceWith(paragrafo);
    }
  } else {
    // A tabela com título permanece, com a célula livre para uma nova figura.
    unica.celula.innerHTML = '<br>';
    linha.removeAttribute(ATRIBUTO_FIGURA_LINHA);
    normalizarParesFiguras(linha.ownerDocument.body);
  }
  return true;
}

export function removerOcorrenciaFigura(raiz: ParentNode, figura: HTMLElement): boolean {
  if (!raiz.contains(figura)) return false;
  if (removerFiguraEReorganizarPar(figura) || removerFiguraELinhaUnica(figura)) return true;
  const proximo = figura.nextElementSibling;
  figura.remove();
  if (proximo && (proximo.tagName === 'BR' || (proximo.tagName === 'P' && (proximo as HTMLElement).innerHTML === '&nbsp;'))) {
    proximo.remove();
  }
  centralizarFigurasSozinhas(raiz);
  return true;
}

export function renumerarFigurasNaRaiz(raiz: ParentNode, quantidadeAnterior = 0): void {
  raiz.querySelectorAll<HTMLElement>('.laudo-figure').forEach((figura, indice) => {
    atualizarNumeroFigura(figura, quantidadeAnterior + indice + 1);
  });
}

export function centralizarFigurasSozinhas(raiz: ParentNode): boolean {
  let alterou = false;
  raiz.querySelectorAll<HTMLTableRowElement>('table tr').forEach(linha => {
    const celulas = Array.from(linha.children).filter(ehCelulaTabela);
    if (celulas.length !== 2 || celulas.some(celula => celula.colSpan !== 1 || celula.rowSpan !== 1)) return;
    const figuras = celulas.map(celula => Array.from(celula.querySelectorAll('figure.laudo-figure'))
      .filter(figura => figura.closest('td, th') === celula));
    const indice = figuras.findIndex((lista, posicao) => lista.length === 1 && figuras[1 - posicao].length === 0);
    if (indice < 0) return;
    const celulaFigura = celulas[indice];
    const figura = figuras[indice][0];
    const celulaVazia = celulas[1 - indice];
    if (!celulaSemConteudoAlemDaFigura(celulaFigura, figura) || !celulaSemConteudoAlemDaFigura(celulaVazia)) return;
    centralizarFiguraRestante(linha, celulaFigura, figura as HTMLElement, celulaVazia);
    alterou = true;
  });
  return alterou;
}

export function normalizarParesFiguras(raiz: ParentNode): boolean {
  let alterou = false;
  const figurasEmPares = new Set<HTMLElement>();
  const linhasEmPares = new Set<HTMLTableRowElement>();
  const tabelasComPares = new Set<HTMLTableElement>();

  raiz.querySelectorAll<HTMLTableRowElement>('table tr').forEach(linha => {
    const fotografica = obterLinhaFotografica(linha);
    if (!fotografica) return;
    const { celulas, figuras, tamanho } = fotografica;
    const alturaPercentual = obterAlturaParLinha(linha, fotografica);
    const ajusteVisual = obterAjusteVisualParLinha(linha, figuras);
    const alturaCss = `${alturaPercentual}%`;
    const tabela = linha.closest<HTMLTableElement>('table');

    linhasEmPares.add(linha);
    if (tabela) {
      tabelasComPares.add(tabela);
      tabela.setAttribute(ATRIBUTO_LAYOUT_TABELA, 'true');
      alterou = definirEstilo(tabela, 'width', '100%') || alterou;
      alterou = definirEstilo(tabela, 'tableLayout', 'fixed') || alterou;
    }
    figuras.forEach(figura => figurasEmPares.add(figura));
    if (linha.getAttribute(ATRIBUTO_ALTURA_PAR) !== String(alturaPercentual)) {
      linha.setAttribute(ATRIBUTO_ALTURA_PAR, String(alturaPercentual));
      alterou = true;
    }
    if (linha.getAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR) !== ajusteVisual) {
      linha.setAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR, ajusteVisual);
      alterou = true;
    }
    if (linha.hasAttribute(ATRIBUTO_LAYOUT_LINHA)) { linha.removeAttribute(ATRIBUTO_LAYOUT_LINHA); alterou = true; }
    if (!tamanho && linha.hasAttribute(ATRIBUTO_FIGURA_LINHA)) { linha.removeAttribute(ATRIBUTO_FIGURA_LINHA); alterou = true; }
    celulas.forEach(celula => {
      alterou = definirEstilo(celula, 'verticalAlign', 'top') || alterou;
      alterou = definirEstilo(celula, 'width', tamanho ? '100%' : '50%') || alterou;
      alterou = definirEstilo(celula, 'padding', '2px') || alterou;
    });
    figuras.forEach(figura => {
      if (figura.getAttribute(ATRIBUTO_ALTURA_PAR) !== String(alturaPercentual)) {
        figura.setAttribute(ATRIBUTO_ALTURA_PAR, String(alturaPercentual));
        alterou = true;
      }
      if (figura.getAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR) !== ajusteVisual) {
        figura.setAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR, ajusteVisual);
        alterou = true;
      }
      if (figura.hasAttribute(ATRIBUTO_ENQUADRAMENTO)) { figura.removeAttribute(ATRIBUTO_ENQUADRAMENTO); alterou = true; }
      alterou = definirEstilo(figura, 'width', tamanho === 'metade' ? '50%' : '100%') || alterou;
      alterou = definirEstilo(figura, 'display', 'block') || alterou;
      alterou = definirEstilo(figura, 'boxSizing', 'border-box') || alterou;
      alterou = definirEstilo(figura, 'margin', tamanho === 'metade' ? '0px auto' : '0px') || alterou;
      const imagem = figura.querySelector<HTMLElement>('img');
      if (!imagem) return;
      let conteiner = imagem.parentElement?.hasAttribute(ATRIBUTO_CONTÊINER_QUADRO)
        ? imagem.parentElement : null;
      if (!conteiner) {
        conteiner = linha.ownerDocument.createElement('div');
        conteiner.setAttribute(ATRIBUTO_CONTÊINER_QUADRO, 'true');
        imagem.replaceWith(conteiner);
        conteiner.append(imagem);
        alterou = true;
      } else if (conteiner.getAttribute(ATRIBUTO_CONTÊINER_QUADRO) !== 'true') {
        conteiner.setAttribute(ATRIBUTO_CONTÊINER_QUADRO, 'true');
        alterou = true;
      }
      if (conteiner.getAttribute(ATRIBUTO_ALTURA_PAR) !== String(alturaPercentual)) {
        conteiner.setAttribute(ATRIBUTO_ALTURA_PAR, String(alturaPercentual));
        alterou = true;
      }
      alterou = definirEstilo(conteiner, 'width', '100%') || alterou;
      alterou = definirEstilo(conteiner, 'height', '0px') || alterou;
      alterou = definirEstilo(conteiner, 'paddingBottom', alturaCss) || alterou;
      alterou = removerEstilo(conteiner, 'aspectRatio') || alterou;
      alterou = definirEstilo(conteiner, 'position', 'relative') || alterou;
      alterou = definirEstilo(conteiner, 'backgroundColor', 'rgb(255, 255, 255)') || alterou;
      alterou = definirEstilo(conteiner, 'boxSizing', 'border-box') || alterou;
      alterou = definirEstilo(conteiner, 'display', 'block') || alterou;
      alterou = definirEstilo(conteiner, 'overflow', 'hidden') || alterou;
      if (imagem.getAttribute(ATRIBUTO_QUADRO_IMAGEM) !== 'true') {
        imagem.setAttribute(ATRIBUTO_QUADRO_IMAGEM, 'true');
        alterou = true;
      }
      if (imagem.hasAttribute('width')) { imagem.removeAttribute('width'); alterou = true; }
      if (imagem.hasAttribute('height')) { imagem.removeAttribute('height'); alterou = true; }
      alterou = definirEstilo(imagem, 'width', '100%') || alterou;
      alterou = definirEstilo(imagem, 'height', '100%') || alterou;
      alterou = definirEstilo(imagem, 'position', 'absolute') || alterou;
      alterou = definirEstilo(imagem, 'top', '0px') || alterou;
      alterou = definirEstilo(imagem, 'left', '0px') || alterou;
      alterou = removerEstilo(imagem, 'aspectRatio') || alterou;
      alterou = definirEstilo(imagem, 'objectFit', ajusteVisual === 'preencher' ? 'cover' : 'contain') || alterou;
      alterou = definirEstilo(imagem, 'objectPosition', 'center center') || alterou;
      alterou = definirEstilo(imagem, 'boxSizing', 'border-box') || alterou;
      alterou = definirEstilo(imagem, 'display', 'block') || alterou;
      alterou = definirEstilo(imagem, 'margin', '0px') || alterou;
    });
  });

  raiz.querySelectorAll<HTMLTableRowElement>(`tr[${ATRIBUTO_LAYOUT_LINHA}], tr[${ATRIBUTO_ALTURA_PAR}], tr[${ATRIBUTO_AJUSTE_VISUAL_PAR}], tr[${ATRIBUTO_FIGURA_LINHA}]`).forEach(linha => {
    if (linhasEmPares.has(linha)) return;
    linha.removeAttribute(ATRIBUTO_LAYOUT_LINHA);
    linha.removeAttribute(ATRIBUTO_ALTURA_PAR);
    linha.removeAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR);
    const eraLinhaUnica = linha.hasAttribute(ATRIBUTO_FIGURA_LINHA);
    linha.removeAttribute(ATRIBUTO_FIGURA_LINHA);
    alterou = true;
    Array.from(linha.children).filter(ehCelulaTabela)
      .forEach(celula => {
        if (celula.style.verticalAlign === 'top') alterou = removerEstilo(celula, 'verticalAlign') || alterou;
        if (celula.style.width === '50%' || (eraLinhaUnica && celula.style.width === '100%')) alterou = removerEstilo(celula, 'width') || alterou;
        if (celula.style.padding === '2px') alterou = removerEstilo(celula, 'padding') || alterou;
      });
  });
  raiz.querySelectorAll<HTMLTableElement>(`table[${ATRIBUTO_LAYOUT_TABELA}]`).forEach(tabela => {
    if (tabelasComPares.has(tabela)) return;
    tabela.removeAttribute(ATRIBUTO_LAYOUT_TABELA);
    if (tabela.style.tableLayout === 'fixed') alterou = removerEstilo(tabela, 'tableLayout') || alterou;
    if (tabela.style.width === '100%') alterou = removerEstilo(tabela, 'width') || alterou;
  });
  raiz.querySelectorAll<HTMLElement>(`figure[${ATRIBUTO_ENQUADRAMENTO}], figure[${ATRIBUTO_ALTURA_PAR}], figure[${ATRIBUTO_AJUSTE_VISUAL_PAR}]`).forEach(figura => {
    if (!figurasEmPares.has(figura)) alterou = removerEnquadramentoFigura(figura) || alterou;
  });
  return alterou;
}

function obterLinhaDaFigura(figura: Element): (LinhaFotografica & { linha: HTMLTableRowElement }) | null {
  const linha = figura.closest<HTMLTableRowElement>('tr');
  const fotografica = linha && obterLinhaFotografica(linha);
  if (!linha || !fotografica?.figuras.includes(figura as HTMLElement)) return null;
  return { ...fotografica, linha };
}

export function previsualizarAlturaParFiguras(figura: HTMLElement, alturaPercentual: number): HTMLElement[] {
  const par = obterLinhaDaFigura(figura);
  if (!par || !alturaParFigurasValida(alturaPercentual)) return [];
  const alturaCss = `${Math.min(alturaPercentual, alturaMaximaLinhaFiguras(par.tamanho === 'inteira'))}%`;
  for (const figuraPar of par.figuras) {
    const conteiner = figuraPar.querySelector<HTMLElement>(`[${ATRIBUTO_CONTÊINER_QUADRO}]`);
    if (conteiner) definirEstilo(conteiner, 'paddingBottom', alturaCss);
  }
  return par.figuras;
}

export function cancelarPrevisualizacaoAlturaParFiguras(figura: HTMLElement): boolean {
  if (!obterLinhaDaFigura(figura)) return false;
  return normalizarParesFiguras(figura.ownerDocument.body);
}

export function definirAlturaParFiguras(
  figura: HTMLElement,
  alturaPercentual: number,
): { alterou: boolean; alturaPercentual?: number; figuras: HTMLElement[] } {
  const par = obterLinhaDaFigura(figura);
  if (!par) return { alterou: false, figuras: [] };
  const altura = Math.min(normalizarAlturaParFiguras(alturaPercentual), alturaMaximaLinhaFiguras(par.tamanho === 'inteira'));
  const atual = obterAlturaParLinha(par.linha, par);
  par.linha.setAttribute(ATRIBUTO_ALTURA_PAR, String(altura));
  par.linha.removeAttribute(ATRIBUTO_LAYOUT_LINHA);
  normalizarParesFiguras(par.linha.ownerDocument.body);
  return { alterou: atual !== altura, alturaPercentual: altura, figuras: par.figuras };
}

export function definirAjusteVisualParFiguras(
  figura: HTMLElement,
  ajusteVisual: AjusteVisualParFiguras,
): { alterou: boolean; ajusteVisual?: AjusteVisualParFiguras; figuras: HTMLElement[] } {
  const par = obterLinhaDaFigura(figura);
  if (!par) return { alterou: false, figuras: [] };
  const ajuste = normalizarAjusteVisualParFiguras(ajusteVisual);
  const atual = obterAjusteVisualParLinha(par.linha, par.figuras);
  par.linha.setAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR, ajuste);
  normalizarParesFiguras(par.linha.ownerDocument.body);
  return { alterou: atual !== ajuste, ajusteVisual: ajuste, figuras: par.figuras };
}

export const ACOES_REORGANIZACAO_FIGURAS = [
  'uma-por-linha', 'usar-so-uma', 'tamanho-metade', 'tamanho-inteira',
  'juntar-acima', 'juntar-abaixo', 'adicionar-ao-lado', 'adicionar-abaixo',
] as const;
export type AcaoReorganizacaoFiguras = typeof ACOES_REORGANIZACAO_FIGURAS[number];

export interface OpcoesReorganizacaoFigura {
  tamanho?: TamanhoFiguraLinha;
  acoes: AcaoReorganizacaoFiguras[];
}

interface EstiloLinhaFiguras {
  altura: number;
  ajuste: AjusteVisualParFiguras;
}

function ehFiguraExemplo(figura: Element): boolean {
  return figura.getAttribute('data-dummy') === 'true';
}

function tabelaComDuasColunas(tabela: HTMLTableElement): boolean {
  return Array.from(tabela.rows).every(linha => {
    const celulas = Array.from(linha.cells);
    return celulas.every(celula => celula.rowSpan === 1)
      && celulas.reduce((total, celula) => total + celula.colSpan, 0) === 2;
  });
}

function obterUnicaVizinha(linha: HTMLTableRowElement, sentido: 'acima' | 'abaixo'): { linha: HTMLTableRowElement; unica: LinhaUnica } | null {
  const vizinha = sentido === 'acima' ? linha.previousElementSibling : linha.nextElementSibling;
  if (vizinha?.tagName !== 'TR') return null;
  const unica = obterLinhaUnica(vizinha as HTMLTableRowElement);
  return unica ? { linha: vizinha as HTMLTableRowElement, unica } : null;
}

/** Ações de reorganização aplicáveis à linha da figura; `null` quando ela não está em uma tabela de figuras. */
export function obterAcoesReorganizacao(figura: HTMLElement): OpcoesReorganizacaoFigura | null {
  const linha = figura.closest<HTMLTableRowElement>('tr');
  const tabela = linha?.closest<HTMLTableElement>('table');
  if (!linha || !tabela || !tabelaComDuasColunas(tabela)
    || tabela.querySelector('.laudo-figure[data-imagem-processando="true"]')) return null;
  const par = obterParFotografico(linha);
  if (par?.figuras.includes(figura)) {
    return { acoes: ['uma-por-linha', ...(par.figuras.some(ehFiguraExemplo) ? ['usar-so-uma' as const] : []), 'adicionar-abaixo'] };
  }
  const unica = obterLinhaUnica(linha);
  if (unica?.figura !== figura) return null;
  return {
    tamanho: unica.tamanho,
    acoes: [
      'tamanho-metade', 'tamanho-inteira',
      ...(obterUnicaVizinha(linha, 'acima') ? ['juntar-acima' as const] : []),
      ...(obterUnicaVizinha(linha, 'abaixo') ? ['juntar-abaixo' as const] : []),
      'adicionar-ao-lado', 'adicionar-abaixo',
    ],
  };
}

function obterEstiloLinha(linha: HTMLTableRowElement): EstiloLinhaFiguras | null {
  const fotografica = obterLinhaFotografica(linha);
  if (!fotografica) return null;
  return { altura: obterAlturaParLinha(linha, fotografica), ajuste: obterAjusteVisualParLinha(linha, fotografica.figuras) };
}

/** Estilo das figuras em largura média mais próximas, para que o tamanho resultante seja o mesmo. */
function obterEstiloMeiaLargura(linha: HTMLTableRowElement): EstiloLinhaFiguras {
  const linhas = Array.from(linha.closest<HTMLTableElement>('table')?.rows ?? []);
  const posicao = linhas.indexOf(linha);
  const referencia = [linha, ...linhas.slice(0, posicao).reverse(), ...linhas.slice(posicao + 1)]
    .find(candidata => {
      const fotografica = obterLinhaFotografica(candidata);
      return fotografica && fotografica.tamanho !== 'inteira';
    });
  return {
    altura: (referencia && obterEstiloLinha(referencia)?.altura) ?? ALTURA_PADRAO_PAR_FIGURAS,
    ajuste: (obterEstiloLinha(linha) ?? (referencia && obterEstiloLinha(referencia)))?.ajuste ?? AJUSTE_VISUAL_PADRAO_PAR_FIGURAS,
  };
}

function aplicarEstiloLinha(linha: HTMLTableRowElement, { altura, ajuste }: EstiloLinhaFiguras): void {
  linha.setAttribute(ATRIBUTO_ALTURA_PAR, String(altura));
  linha.setAttribute(ATRIBUTO_AJUSTE_VISUAL_PAR, ajuste);
}

function preencherCelula(celula: HTMLTableCellElement, figura: HTMLElement, colunas: 1 | 2): void {
  celula.replaceChildren(figura);
  if (colunas === 2) celula.colSpan = 2;
  else celula.removeAttribute('colspan');
}

function montarLinhaUnica(linha: HTMLTableRowElement, figura: HTMLElement, tamanho: TamanhoFiguraLinha, estilo: EstiloLinhaFiguras): void {
  const [celula, ...demais] = Array.from(linha.cells);
  preencherCelula(celula, figura, 2);
  demais.forEach(outra => outra.remove());
  linha.setAttribute(ATRIBUTO_FIGURA_LINHA, tamanho);
  aplicarEstiloLinha(linha, estilo);
}

function montarLinhaPar(linha: HTMLTableRowElement, figuras: [HTMLElement, HTMLElement], estilo: EstiloLinhaFiguras): void {
  const [celula] = Array.from(linha.cells);
  const segunda = celula.cloneNode(false) as HTMLTableCellElement;
  segunda.removeAttribute('id');
  preencherCelula(celula, figuras[0], 1);
  preencherCelula(segunda, figuras[1], 1);
  celula.after(segunda);
  linha.removeAttribute(ATRIBUTO_FIGURA_LINHA);
  aplicarEstiloLinha(linha, estilo);
}

function inserirLinhaUnicaAbaixo(linha: HTMLTableRowElement, figura: HTMLElement, tamanho: TamanhoFiguraLinha, estilo: EstiloLinhaFiguras): void {
  const nova = linha.cloneNode(false) as HTMLTableRowElement;
  nova.removeAttribute('id');
  const celula = linha.cells[0].cloneNode(false) as HTMLTableCellElement;
  celula.removeAttribute('id');
  nova.append(celula);
  linha.after(nova);
  montarLinhaUnica(nova, figura, tamanho, estilo);
}

function criarFiguraExemplo(documento: Document): HTMLElement {
  const modelo = documento.createElement('div');
  modelo.innerHTML = criarFiguraLaudoHtml(URL_FIGURA_DUMMY, crypto.randomUUID(), '', { dummy: true });
  return modelo.firstElementChild as HTMLElement;
}

/** Aplica a ação à linha da figura. Move os próprios nós, preservando identidade, ordem e legendas. */
export function reorganizarFiguras(figura: HTMLElement, acao: AcaoReorganizacaoFiguras): { alterou: boolean; figuras: HTMLElement[] } {
  const semAlteracao = { alterou: false, figuras: [] };
  const opcoes = obterAcoesReorganizacao(figura);
  const linha = figura.closest<HTMLTableRowElement>('tr');
  if (!linha || !opcoes?.acoes.includes(acao)) return semAlteracao;
  const documento = figura.ownerDocument;
  const par = obterParFotografico(linha);
  const estiloMeiaLargura = obterEstiloMeiaLargura(linha);
  const estiloInteira = { altura: ALTURA_PADRAO_PAR_FIGURAS, ajuste: estiloMeiaLargura.ajuste };
  let figuras: HTMLElement[] = [figura];

  if (acao === 'uma-por-linha' && par) {
    figuras = par.figuras;
    inserirLinhaUnicaAbaixo(linha, par.figuras[1], 'inteira', estiloInteira);
    montarLinhaUnica(linha, par.figuras[0], 'inteira', estiloInteira);
  } else if (acao === 'usar-so-uma' && par) {
    const outra = par.figuras[1 - par.figuras.indexOf(figura)];
    const mantida = ehFiguraExemplo(figura) && !ehFiguraExemplo(outra) ? outra : figura;
    figuras = [mantida];
    montarLinhaUnica(linha, mantida, 'inteira', estiloInteira);
  } else if (acao === 'tamanho-metade' || acao === 'tamanho-inteira') {
    const tamanho = acao === 'tamanho-metade' ? 'metade' : 'inteira';
    if (opcoes.tamanho === tamanho) return semAlteracao;
    montarLinhaUnica(linha, figura, tamanho, tamanho === 'metade' ? estiloMeiaLargura : estiloInteira);
  } else if (acao === 'juntar-acima' || acao === 'juntar-abaixo') {
    const vizinha = obterUnicaVizinha(linha, acao === 'juntar-acima' ? 'acima' : 'abaixo');
    if (!vizinha) return semAlteracao;
    const ordenadas: [HTMLElement, HTMLElement] = acao === 'juntar-acima'
      ? [vizinha.unica.figura, figura] : [figura, vizinha.unica.figura];
    montarLinhaPar(linha, ordenadas, estiloMeiaLargura);
    vizinha.linha.remove();
    figuras = ordenadas;
  } else if (acao === 'adicionar-ao-lado') {
    const exemplo = criarFiguraExemplo(documento);
    montarLinhaPar(linha, [figura, exemplo], estiloMeiaLargura);
    figuras = [figura, exemplo];
  } else if (acao === 'adicionar-abaixo') {
    const exemplo = criarFiguraExemplo(documento);
    const inteira = opcoes.tamanho === 'inteira';
    inserirLinhaUnicaAbaixo(linha, exemplo, inteira ? 'inteira' : 'metade', inteira ? obterEstiloLinha(linha) ?? estiloInteira : estiloMeiaLargura);
    figuras = [exemplo];
  } else return semAlteracao;

  normalizarParesFiguras(documento.body);
  return { alterou: true, figuras };
}

export function centralizarFigurasSozinhasHtml(html: string): string {
  if (!html.includes('laudo-figure') || !/<table\b/i.test(html)) return html;
  const documento = new DOMParser().parseFromString(html, 'text/html');
  const alterou = centralizarFigurasSozinhas(documento.body);
  return (normalizarParesFiguras(documento.body) || alterou) ? documento.body.innerHTML : html;
}

export function corrigirMolduraVaziaLocalNecropsia(html: string): string {
  if (!html.includes(ID_MOLDURA_VAZIA_LOCAL_NECROPSIA)) return html;
  const documento = new DOMParser().parseFromString(html, 'text/html');
  const moldura = Array.from(documento.querySelectorAll<HTMLElement>('figure.laudo-figure[data-dummy="true"]'))
    .find(figura => figura.getAttribute('data-image-id') === ID_MOLDURA_VAZIA_LOCAL_NECROPSIA);
  if (!moldura) return html;
  const filhos = Array.from(moldura.childNodes).filter(no => no.nodeType !== Node.TEXT_NODE || Boolean(no.textContent?.trim()));
  if (filhos.length !== 1 || !(filhos[0] instanceof HTMLElement)) return html;
  const figura = filhos[0];
  if (!figura.matches('figure.laudo-figure') || !Array.from(figura.children).some(filho => filho.tagName === 'IMG')
    || !Array.from(figura.children).some(filho => filho.tagName === 'FIGCAPTION')) return html;
  moldura.replaceWith(figura);
  return documento.body.innerHTML;
}

export function extrairDescricaoFigura(texto: string): string {
  return texto.replace(PREFIXO_LEGENDA_FIGURA, '').trim();
}

export function legendaFiguraAusente(figura: Element): boolean {
  const legenda = figura.querySelector('figcaption');
  return !legenda || !legenda.textContent?.trim();
}

export function restaurarLegendaFigura(figura: Element, numero: number, descricao: string): boolean {
  if (!legendaFiguraAusente(figura)) return false;
  const legenda = figura.querySelector('figcaption') || figura.ownerDocument.createElement('figcaption');
  if (!legenda.hasAttribute('style')) {
    legenda.setAttribute('style', 'font-size:13px;color:#666;font-weight:bold;margin-top:4px');
  }
  const texto = `Figura ${String(numero).padStart(2, '0')}${descricao ? `: ${descricao}` : ''}`;
  legenda.textContent = texto;
  if (!legenda.parentElement) figura.insertBefore(legenda, figura.querySelector(SELETOR_NOTA_TRATAMENTO));
  const imagem = figura.querySelector('img');
  if (imagem) imagem.alt = texto;
  return true;
}

export function atualizarNumeroFigura(figura: Element, numero: number): boolean {
  const legenda = figura.querySelector('figcaption');
  if (!legenda?.textContent?.trim()) return false;

  const texto = legenda.textContent;
  const prefixoAtual = texto.match(PREFIXO_LEGENDA_FIGURA)?.[0] || '';
  const descricao = extrairDescricaoFigura(texto);
  const prefixoNovo = `Figura ${String(numero).padStart(2, '0')}${descricao ? ': ' : ''}`;
  const textoNovo = `${prefixoNovo}${descricao}`;
  const imagem = figura.querySelector('img');
  if (prefixoAtual === prefixoNovo) {
    if (imagem && imagem.alt !== textoNovo) imagem.alt = textoNovo;
    return false;
  }

  if (prefixoAtual) {
    const documento = legenda.ownerDocument;
    const range = documento.createRange();
    const textos = documento.createTreeWalker(legenda, 4);
    let restante = prefixoAtual.length;
    range.setStart(legenda, 0);
    while (textos.nextNode()) {
      const no = textos.currentNode as Text;
      if (restante <= no.length) {
        range.setEnd(no, restante);
        break;
      }
      restante -= no.length;
    }
    range.deleteContents();
    range.insertNode(documento.createTextNode(prefixoNovo));
  } else {
    legenda.insertBefore(legenda.ownerDocument.createTextNode(prefixoNovo), legenda.firstChild);
  }
  if (imagem) imagem.alt = textoNovo;
  return true;
}

export function atualizarLegendaOcorrencia(raiz: ParentNode, imagemId: string, descricao: string, ocorrenciaId?: string): boolean {
  const figura = Array.from(raiz.querySelectorAll<HTMLElement>('.laudo-figure[data-image-id]'))
    .find(elemento => elemento.getAttribute('data-image-id') === imagemId
      && (!ocorrenciaId || elemento.getAttribute('data-figure-id') === ocorrenciaId));
  const legenda = figura?.querySelector('figcaption');
  if (!figura || !legenda) return false;
  const numero = (legenda.textContent || '').match(/Fig(?:ura|\.)\s*(\d+|XX)/i)?.[1] || 'XX';
  const numeroFormatado = numero === 'XX' ? numero : numero.padStart(2, '0');
  const texto = `Figura ${numeroFormatado}${descricao ? `: ${descricao}` : ''}`;
  const imagem = figura.querySelector('img');
  if (legenda.textContent === texto && (!imagem || imagem.alt === texto)) return false;
  // Uma nota ainda escrita na legenda passa à linha própria, para não se perder com o texto trocado.
  definirNotaTratamento(figura, lerNotaTratamento(figura));
  legenda.textContent = texto;
  if (imagem) imagem.alt = texto;
  return true;
}

export function atualizarOrigemImagemFigura(imagem: HTMLImageElement, origem: string): void {
  imagem.setAttribute('src', origem);
  imagem.removeAttribute('data-mce-src');
}

export function substituirImagemOcorrencia(
  raiz: ParentNode,
  figura: HTMLElement,
  dados: { url: string; imagemId?: string; imagemOrigemId?: string; previa?: boolean; tratamentos?: TratamentoFigura[] },
): boolean {
  if (!raiz.contains(figura)) return false;
  const imagem = figura.querySelector('img');
  if (!imagem) return false;
  atualizarOrigemImagemFigura(imagem, dados.url);
  if (dados.imagemId) figura.setAttribute('data-image-id', dados.imagemId);
  if (dados.previa) figura.setAttribute('data-imagem-previa', 'true');
  else figura.removeAttribute('data-imagem-previa');
  if (dados.imagemOrigemId) figura.setAttribute('data-image-original-id', dados.imagemOrigemId);
  else figura.removeAttribute('data-image-original-id');
  if (!figura.hasAttribute('data-figure-id')) figura.setAttribute('data-figure-id', crypto.randomUUID());
  figura.removeAttribute('data-dummy');
  figura.style.cursor = '';
  // A nota descreve a imagem que entrou; sem tratamento informado, a anterior sai.
  definirNotaTratamento(figura, dados.tratamentos);
  normalizarParesFiguras(raiz);
  return true;
}

/**
 * Reindexa todas as figuras no HTML do laudo, garantindo que a numeração (Figura 01, 02...)
 * siga a ordem física de aparição no documento.
 */
export function reindexarFiguras(html: string): string {
  if (!html) return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  centralizarFigurasSozinhas(doc.body);
  normalizarParesFiguras(doc.body);
  const figures = doc.querySelectorAll('.laudo-figure');

  figures.forEach((figure, index) => { atualizarNumeroFigura(figure, index + 1); });

  return doc.body.innerHTML;
}

