import type { Editor } from 'tinymce';
import { editorBloqueadoParaSeletores } from '@/lib/seletores-tabela-laudo';
import { obterAcoesReorganizacao, type AcaoReorganizacaoFiguras, type OpcoesReorganizacaoFigura } from './documento';
import type { PedidoFiguraPainel } from './tipos';

export interface ControlesFiguraLaudo {
  iaBloqueada: boolean;
  ampliar: (ocorrenciaId: string) => void;
  solicitarNoPainel: (pedido: PedidoFiguraPainel) => void;
  descrever: (imagemId: string, ocorrenciaId: string) => void;
  reorganizar: (ocorrenciaId: string, acao: AcaoReorganizacaoFiguras) => void;
  remover: (imagemId: string, ocorrenciaId: string) => void;
}

export interface SessaoBarraFigura {
  ancora: string;
  imagemId: string;
  ocorrenciaId: string;
  exemplo: boolean;
  reorganizacao: OpcoesReorganizacaoFigura | null;
  /** Mantém a barra enquanto o ponteiro está nela ou o menu está aberto. */
  reter: (motivo: 'ponteiro' | 'menu', ativo: boolean) => void;
  fechar: () => void;
  sairDaTelaCheia: () => void;
}

const ATRASO_OCULTAR_MS = 250;
const AFASTAMENTO_TOPO_PX = 8;
const ALTURA_BARRA_PX = 40;
const MEIA_LARGURA_BARRA_PX = 130;

function limiteSuperiorVisivel(editor: Editor, quadro: Element): number {
  let limite = 0;
  for (let elemento = quadro.parentElement; elemento; elemento = elemento.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(elemento).overflowY)) limite = Math.max(limite, elemento.getBoundingClientRect().top);
  }
  const barraFerramentas = editor.getContainer()?.querySelector('.tox-editor-header')?.getBoundingClientRect();
  return Math.max(limite, barraFerramentas?.bottom ?? 0);
}

/** Acompanha a figura sob o ponteiro. A barra fica fora do iframe para não entrar no HTML do laudo. */
export function registrarBarraFigura(editor: Editor, aoMudar: (sessao: SessaoBarraFigura | null) => void): void {
  const documento = editor.getDoc();
  const janela = documento?.defaultView;
  const quadro = janela?.frameElement;
  if (!janela || !quadro) return;
  const ancora = `barra-figura-${crypto.randomUUID()}`;
  const estilo = document.createElement('style');
  document.head.append(estilo);
  const indice = estilo.sheet?.insertRule(`[data-barra-figura-ancora="${ancora}"] {}`);
  const regra = indice === undefined ? null : estilo.sheet?.cssRules[indice];
  if (!(regra instanceof CSSStyleRule)) { estilo.remove(); return; }

  let figuraAtiva: HTMLElement | null = null;
  let imagemAtivaId = '';
  let temporizador: number | null = null;
  const retencoes = new Set<'ponteiro' | 'menu'>();

  const cancelarOcultacao = () => {
    if (temporizador !== null) window.clearTimeout(temporizador);
    temporizador = null;
  };
  const fechar = () => {
    cancelarOcultacao();
    retencoes.clear();
    if (!figuraAtiva) return;
    figuraAtiva = null;
    aoMudar(null);
  };
  const agendarOcultacao = () => {
    if (!figuraAtiva || retencoes.size > 0 || temporizador !== null) return;
    temporizador = window.setTimeout(() => { temporizador = null; if (retencoes.size === 0) fechar(); }, ATRASO_OCULTAR_MS);
  };
  const posicionar = (figura: HTMLElement): boolean => {
    const imagem = figura.querySelector('img');
    if (!imagem) return false;
    const limites = imagem.getBoundingClientRect();
    const limitesQuadro = quadro.getBoundingClientRect();
    const deslocamentoTopo = limitesQuadro.top + quadro.clientTop;
    const topo = Math.max(limites.top + deslocamentoTopo, limiteSuperiorVisivel(editor, quadro)) + AFASTAMENTO_TOPO_PX;
    if (topo + ALTURA_BARRA_PX > limites.bottom + deslocamentoTopo) return false;
    const centro = limites.left + (limites.width / 2) + limitesQuadro.left + quadro.clientLeft;
    regra.style.setProperty('left', `${Math.min(window.innerWidth - MEIA_LARGURA_BARRA_PX, Math.max(MEIA_LARGURA_BARRA_PX, centro))}px`);
    regra.style.setProperty('top', `${topo}px`);
    return true;
  };
  const aoMover = (evento: MouseEvent) => {
    if (retencoes.has('menu')) return;
    const figura = evento.target instanceof janela.Element
      ? evento.target.closest<HTMLElement>('figure.laudo-figure[data-image-id][data-figure-id]') : null;
    if (figura && figura === figuraAtiva) { cancelarOcultacao(); return; }
    if (evento.buttons !== 0) return;
    const imagemId = figura?.getAttribute('data-image-id');
    const ocorrenciaId = figura?.getAttribute('data-figure-id');
    if (!figura || !imagemId || !ocorrenciaId || editorBloqueadoParaSeletores(editor)
      || figura.getAttribute('data-imagem-processando') === 'true' || !posicionar(figura)) { agendarOcultacao(); return; }
    const previa = figura.closest('[data-placeholder-preview="true"]');
    const tabelaEditavel = !previa || previa.getAttribute('data-placeholder-preview-tabela') === 'true';
    cancelarOcultacao();
    retencoes.clear();
    figuraAtiva = figura;
    imagemAtivaId = imagemId;
    aoMudar({
      ancora, imagemId, ocorrenciaId,
      exemplo: figura.getAttribute('data-dummy') === 'true',
      reorganizacao: tabelaEditavel ? obterAcoesReorganizacao(figura) : null,
      reter: (motivo, ativo) => {
        if (ativo) { retencoes.add(motivo); cancelarOcultacao(); return; }
        retencoes.delete(motivo);
        agendarOcultacao();
      },
      fechar,
      sairDaTelaCheia: () => { if (editor.getContainer().classList.contains('tox-fullscreen')) editor.execCommand('mceFullScreen'); },
    });
  };
  const aoRolar = () => { if (!retencoes.has('menu')) fechar(); };
  const observador = new janela.MutationObserver(() => {
    if (figuraAtiva && (!editor.getBody()?.contains(figuraAtiva) || figuraAtiva.getAttribute('data-image-id') !== imagemAtivaId
      || figuraAtiva.getAttribute('data-imagem-processando') === 'true')) fechar();
  });

  documento.addEventListener('mousemove', aoMover);
  documento.addEventListener('mouseleave', agendarOcultacao);
  documento.addEventListener('mousedown', fechar);
  documento.addEventListener('keydown', fechar);
  janela.addEventListener('scroll', aoRolar, true);
  janela.addEventListener('resize', fechar);
  window.addEventListener('scroll', aoRolar, true);
  window.addEventListener('resize', fechar);
  observador.observe(editor.getBody(), { childList: true, subtree: true, attributes: true, attributeFilter: ['data-imagem-processando', 'data-image-id'] });
  editor.on('SwitchMode DisabledStateChange SetContent LoadContent Undo Redo ObjectResizeStart FullscreenStateChanged', fechar);
  editor.on('remove', () => {
    fechar();
    observador.disconnect();
    estilo.remove();
    documento.removeEventListener('mousemove', aoMover);
    documento.removeEventListener('mouseleave', agendarOcultacao);
    documento.removeEventListener('mousedown', fechar);
    documento.removeEventListener('keydown', fechar);
    janela.removeEventListener('scroll', aoRolar, true);
    janela.removeEventListener('resize', fechar);
    window.removeEventListener('scroll', aoRolar, true);
    window.removeEventListener('resize', fechar);
  });
}
