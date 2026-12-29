import type { Editor as TinyMceEditorInstance } from 'tinymce';
import { obterTabelaParFigura, removerOcorrenciaFigura } from './documento';
import { SELETOR_NOTA_TRATAMENTO } from '@shared/figura/html';

/**
 * Ponto central das regras de teclado que preservam a estrutura das figuras do laudo.
 * O contenteditable do Chrome divide ou mescla <figure>/<figcaption> em Enter e em
 * Backspace/Delete nas bordas, gerando figura sem <img> ou legenda solta.
 * Toda nova proteção estrutural de figura no editor deve entrar aqui.
 */

type SolicitarExclusaoFigura = (imagemId: string, ocorrenciaId: string) => void;

interface OpcoesProtecaoEstruturaFiguras {
  obterSolicitacaoExclusao: () => SolicitarExclusaoFigura | undefined;
}

const SELETOR_FIGURA = 'figure.laudo-figure';
const ESPACOS_INVISIVEIS = new RegExp(`[${String.fromCharCode(0xa0, 0x200b, 0xfeff)}]`, 'g');
const MENSAGEM_NOTA_TRATAMENTO = 'A nota de tratamento é controlada em Editar imagem.';
const MENSAGEM_SELECAO_PARCIAL = 'Para remover uma figura, selecione a imagem e pressione Delete.';

export function localizarFiguraImagemSelecionada(editor: TinyMceEditorInstance): HTMLElement | null {
  let imagem: Element | null = editor.selection.getNode();
  if (imagem.tagName !== 'IMG') {
    const intervalo = editor.selection.getRng();
    if (intervalo.collapsed || intervalo.startContainer !== intervalo.endContainer || intervalo.endOffset !== intervalo.startOffset + 1) return null;
    const selecionado = intervalo.startContainer.childNodes[intervalo.startOffset];
    imagem = selecionado?.nodeType === 1 && (selecionado as Element).tagName === 'IMG' ? selecionado as Element : null;
  }
  return imagem?.closest<HTMLElement>('figure.laudo-figure[data-image-id][data-figure-id]') ?? null;
}

function elementoDe(no: Node | null): Element | null {
  if (!no) return null;
  return no.nodeType === 1 ? no as Element : no.parentElement;
}

function figuraDe(no: Node | null): HTMLElement | null {
  return elementoDe(no)?.closest<HTMLElement>(SELETOR_FIGURA) ?? null;
}

function legendaDe(no: Node | null): HTMLElement | null {
  return elementoDe(no)?.closest<HTMLElement>(`${SELETOR_FIGURA} figcaption`) ?? null;
}

/** Seleção da nota ou cursor ao lado dela: fora da imagem e da legenda, onde nada pode ser digitado. */
function juntoDaNota(editor: TinyMceEditorInstance): boolean {
  const { startContainer, endContainer } = editor.selection.getRng();
  const figura = figuraDe(startContainer);
  return Boolean(figura?.querySelector(SELETOR_NOTA_TRATAMENTO)) && figura === figuraDe(endContainer)
    && !legendaDe(startContainer) && !localizarFiguraImagemSelecionada(editor);
}

function estruturaDaFigura(figura: HTMLElement): HTMLElement {
  return obterTabelaParFigura(figura) ?? figura;
}

function ehEstruturaDeFigura(elemento: Element | null): elemento is HTMLElement {
  if (!elemento) return false;
  if (elemento.matches(SELETOR_FIGURA)) return true;
  if (elemento.tagName !== 'TABLE') return false;
  const figura = elemento.querySelector(SELETOR_FIGURA);
  return Boolean(figura && obterTabelaParFigura(figura) === elemento);
}

function semTexto(texto: string): boolean {
  return !texto.replace(ESPACOS_INVISIVEIS, ' ').trim();
}

function trechoVazio(intervalo: Range): boolean {
  return semTexto(intervalo.toString()) && !intervalo.cloneContents().querySelector('img, table, figure');
}

function cursorNoInicio(conteiner: Element, intervalo: Range): boolean {
  const trecho = conteiner.ownerDocument.createRange();
  trecho.setStart(conteiner, 0);
  trecho.setEnd(intervalo.startContainer, intervalo.startOffset);
  return trechoVazio(trecho);
}

function cursorNoFim(conteiner: Element, intervalo: Range): boolean {
  const trecho = conteiner.ownerDocument.createRange();
  trecho.setStart(intervalo.endContainer, intervalo.endOffset);
  trecho.setEnd(conteiner, conteiner.childNodes.length);
  return trechoVazio(trecho);
}

function blocoVazio(bloco: Element): boolean {
  return semTexto(bloco.textContent || '') && !bloco.querySelector('img, table, figure, input, [data-placeholder]');
}

function irmaoElemento(elemento: Element, direcao: 'anterior' | 'proximo'): Element | null {
  return direcao === 'anterior' ? elemento.previousElementSibling : elemento.nextElementSibling;
}

function posicionarNaLegenda(editor: TinyMceEditorInstance, estrutura: HTMLElement, noFim: boolean): void {
  const legendas = estrutura.querySelectorAll<HTMLElement>('figcaption');
  const legenda = noFim ? legendas[legendas.length - 1] : legendas[0];
  if (!legenda) return;
  editor.selection.select(legenda, true);
  editor.selection.collapse(!noFim);
}

function selecaoParcialEmFigura(intervalo: Range): boolean {
  if (intervalo.collapsed) return false;
  const figuraInicio = figuraDe(intervalo.startContainer);
  const figuraFim = figuraDe(intervalo.endContainer);
  if (!figuraInicio && !figuraFim) return false;
  const legendaInicio = legendaDe(intervalo.startContainer);
  return !(legendaInicio && legendaInicio === legendaDe(intervalo.endContainer));
}

function abrirLinhaAposFigura(editor: TinyMceEditorInstance, figura: HTMLElement): void {
  const estrutura = estruturaDaFigura(figura);
  const pai = estrutura.parentNode;
  if (!pai) return;
  editor.undoManager.transact(() => {
    const paragrafo = editor.dom.create('p', {}, '<br data-mce-bogus="1">');
    pai.insertBefore(paragrafo, estrutura.nextSibling);
    editor.selection.setCursorLocation(paragrafo, 0);
  });
  editor.nodeChanged();
}

function tratarApagarDentroDaFigura(intervalo: Range, apagarParaTras: boolean): boolean {
  const legenda = legendaDe(intervalo.startContainer);
  if (!legenda) return true;
  return apagarParaTras ? cursorNoInicio(legenda, intervalo) : cursorNoFim(legenda, intervalo);
}

function tratarApagarJuntoDaFigura(editor: TinyMceEditorInstance, intervalo: Range, apagarParaTras: boolean): boolean {
  const corpo = editor.getBody();
  const bloco = editor.dom.getParent(intervalo.startContainer, no => editor.dom.isBlock(no), corpo);
  if (!bloco || bloco === corpo || !(bloco instanceof Element)) return false;
  const vizinho = irmaoElemento(bloco, apagarParaTras ? 'anterior' : 'proximo');
  if (!ehEstruturaDeFigura(vizinho)) return false;
  if (apagarParaTras ? !cursorNoInicio(bloco, intervalo) : !cursorNoFim(bloco, intervalo)) return false;
  if (blocoVazio(bloco)) {
    editor.undoManager.transact(() => {
      bloco.remove();
      posicionarNaLegenda(editor, vizinho, apagarParaTras);
    });
    editor.nodeChanged();
  }
  return true;
}

function excluirFiguraSelecionada(editor: TinyMceEditorInstance, figura: HTMLElement, solicitar: SolicitarExclusaoFigura | undefined): void {
  const imagemId = figura.getAttribute('data-image-id');
  const ocorrenciaId = figura.getAttribute('data-figure-id');
  if (solicitar && imagemId && ocorrenciaId) {
    solicitar(imagemId, ocorrenciaId);
    return;
  }
  editor.undoManager.transact(() => { removerOcorrenciaFigura(editor.getBody(), figura); });
  editor.nodeChanged();
}

export function registrarProtecaoEstruturaFiguras(editor: TinyMceEditorInstance, opcoes: OpcoesProtecaoEstruturaFiguras): void {
  let avisoNota: ReturnType<TinyMceEditorInstance['notificationManager']['open']> | undefined;
  const aoTeclar = (evento: KeyboardEvent) => {
    const apagar = evento.key === 'Backspace' || evento.key === 'Delete';
    // Ctrl e Alt juntos equivalem a AltGr, que também digita.
    const digitacao = evento.key.length === 1 && evento.ctrlKey === evento.altKey && !evento.metaKey;
    if ((!apagar && evento.key !== 'Enter' && !digitacao) || evento.isComposing || editor.mode.isReadOnly()) return;
    const bloquear = () => { evento.preventDefault(); evento.stopPropagation(); };
    if ((apagar || digitacao) && juntoDaNota(editor)) {
      bloquear();
      if (!avisoNota || !editor.notificationManager.getNotifications().includes(avisoNota)) {
        avisoNota = editor.notificationManager.open({ text: MENSAGEM_NOTA_TRATAMENTO, type: 'info', timeout: 4000 });
      }
      return;
    }
    if (digitacao) return;

    if (apagar) {
      const figuraSelecionada = localizarFiguraImagemSelecionada(editor);
      if (figuraSelecionada) {
        bloquear();
        excluirFiguraSelecionada(editor, figuraSelecionada, opcoes.obterSolicitacaoExclusao());
        return;
      }
    }

    const intervalo = editor.selection.getRng();
    if (selecaoParcialEmFigura(intervalo)) {
      bloquear();
      editor.notificationManager.open({ text: MENSAGEM_SELECAO_PARCIAL, type: 'info', timeout: 4000 });
      return;
    }

    const figura = figuraDe(intervalo.startContainer);
    if (evento.key === 'Enter') {
      if (!figura) return;
      bloquear();
      abrirLinhaAposFigura(editor, figura);
      return;
    }

    if (!intervalo.collapsed) return;
    const apagarParaTras = evento.key === 'Backspace';
    const tratado = figura
      ? tratarApagarDentroDaFigura(intervalo, apagarParaTras)
      : tratarApagarJuntoDaFigura(editor, intervalo, apagarParaTras);
    if (tratado) bloquear();
  };

  /** Colar ou recortar sobre a nota a substituiria. */
  const aoTransferir = (evento: Event) => {
    if (editor.mode.isReadOnly() || !juntoDaNota(editor)) return;
    evento.preventDefault();
    evento.stopPropagation();
  };

  editor.on('keydown', aoTeclar);
  editor.on('cut paste', aoTransferir, true);
  editor.on('remove', () => { editor.off('keydown', aoTeclar); editor.off('cut paste', aoTransferir); });
}
