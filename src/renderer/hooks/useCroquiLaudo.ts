import { useCallback, useRef, useState } from 'react';
import type { Editor } from 'tinymce';
import type { PedidoFigura, ResultadoFigura, SituacaoFigura } from '@/components/croqui/CroquiLaudoDialog';
import type { CroquiPendente } from '@/components/croqui/PendenciasCroqui';
import { inserirFiguraNaSelecao, prepararImagemParaEditor } from '@/features/figuras/editor';
import type { ImagemLaudo } from '@/features/figuras/tipos';
import type { FiguraCroquiLaudo } from '@shared/types/croqui.types';

export interface FonteConteudoLaudo {
  editor: Editor | null;
  /** HTML da seção quando o editor dela ainda não foi montado. */
  html: string;
}

interface Dependencias {
  laudoId: string | undefined;
  editorUnico: boolean;
  sessaoEditor: number;
  sessaoAtual: (sessao: number) => boolean;
  obterFontes: () => FonteConteudoLaudo[];
  /** Editor onde o cursor do perito está; `null` quando não há um identificável. */
  obterEditorDoCursor: () => Editor | null;
  executarOperacaoFigura: <T>(operacao: () => Promise<T>) => Promise<T>;
  substituirFigura: (imagemAnteriorId: string, nova: ImagemLaudo, previa: string) => boolean;
  concluirInsercao: (editor: Editor, imagemId: string) => void;
}

interface Ocorrencia {
  editor: Editor | null;
  ocorrenciaId: string;
  imagemId: string;
  revisao: number;
  anotada: boolean;
}

const MOTIVO_CURSOR = 'Feche o croqui, clique no texto do laudo onde a figura deve entrar e abra o croqui novamente. O rascunho está salvo.';
const MOTIVO_ALVO = 'O laudo mudou durante a preparação. O rascunho está salvo; escolha o local e tente novamente.';

/** A figura pertence ao croqui pela própria imagem ou pela imagem que a originou. */
function localizar(fontes: FonteConteudoLaudo[], figuras: FiguraCroquiLaudo[]): Ocorrencia[] {
  if (!figuras.length) return [];
  const revisoes = new Map(figuras.map(figura => [figura.imagemId, figura.revisao]));
  return fontes.flatMap(({ editor, html }) => {
    if (!editor && !html.includes('laudo-figure')) return [];
    const raiz = editor?.getBody() ?? new DOMParser().parseFromString(html, 'text/html').body;
    return Array.from(raiz.querySelectorAll<HTMLElement>('.laudo-figure[data-image-id][data-figure-id]')).flatMap(figura => {
      const imagemId = figura.getAttribute('data-image-id') ?? '';
      const direta = revisoes.get(imagemId);
      const revisao = direta ?? revisoes.get(figura.getAttribute('data-image-original-id') ?? '');
      return revisao === undefined ? []
        : [{ editor, ocorrenciaId: figura.getAttribute('data-figure-id') ?? '', imagemId, revisao, anotada: direta === undefined }];
    });
  });
}

/**
 * A figura redimensionada à mão guarda a altura, que distorceria um recorte de outra proporção.
 * A largura escolhida pelo perito é mantida.
 */
function liberarAltura(ocorrencias: Ocorrencia[]) {
  for (const { editor, ocorrenciaId } of ocorrencias) {
    if (!editor) continue;
    const figuras = Array.from(editor.getBody().querySelectorAll('.laudo-figure[data-figure-id]'))
      .filter(figura => figura.getAttribute('data-figure-id') === ocorrenciaId);
    for (const imagem of figuras.flatMap(figura => Array.from(figura.querySelectorAll<HTMLImageElement>('img:not([data-quadro-figura])')))) {
      if (!imagem.hasAttribute('height') && (!imagem.style.height || imagem.style.height === 'auto')) continue;
      editor.dom.setStyle(imagem, 'height', 'auto');
      editor.dom.setAttrib(imagem, 'height', null);
    }
  }
}

interface CursorCapturado {
  editor: Editor;
  marcador: ReturnType<Editor['selection']['getBookmark']>;
}

/** Restaura o cursor capturado e devolve o intervalo, se ainda for um local de inserção. */
function posicionarCursor({ editor, marcador }: CursorCapturado, editorUnico: boolean): Range | null {
  if (editor.removed || editor.destroyed) return null;
  const corpo = editor.getBody();
  if (!corpo) return null;
  editor.selection.moveToBookmark(marcador);
  const intervalo = editor.selection.getRng();
  const no = editor.selection.getNode();
  if (!corpo.contains(intervalo.startContainer) || !corpo.contains(intervalo.endContainer) || no.closest('.laudo-figure')) return null;
  if (editorUnico) return no.closest('[data-laudo-secao-content="true"]') ? intervalo.cloneRange() : null;
  // Um editor de seção nunca clicado mantém o cursor no começo; inserir ali surpreenderia.
  const noInicio = intervalo.collapsed && intervalo.startOffset === 0
    && (intervalo.startContainer === corpo || intervalo.startContainer === corpo.firstChild);
  return noInicio ? null : intervalo.cloneRange();
}

/** Croquis que seriam perdidos na conclusão, comparados com o conteúdo salvo do laudo. */
export async function avaliarPendenciasCroqui(laudoId: string, conteudo: string): Promise<CroquiPendente[]> {
  const resposta = await window.ipcAPI.croquiLaudo.listar(laudoId);
  if (!resposta.success || !resposta.data) throw new Error(resposta.error || 'Não foi possível verificar os croquis do laudo.');
  return resposta.data.flatMap<CroquiPendente>(croqui => {
    const ocorrencias = localizar([{ editor: null, html: conteudo }], croqui.figuras);
    if (!ocorrencias.length) return [{ id: croqui.id, nome: croqui.nome, situacao: 'nao-inserido' }];
    return ocorrencias.some(item => item.revisao < croqui.revisao) ? [{ id: croqui.id, nome: croqui.nome, situacao: 'nao-aplicado' }] : [];
  });
}

function paraDataUri(bytes: Uint8Array): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result));
    leitor.onerror = () => rejeitar(new Error('Não foi possível preparar a figura.'));
    leitor.readAsDataURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
  });
}

/** Liga o croqui ao texto do laudo: abertura do modal, situação das figuras, inserção e atualização. */
export function useCroquiLaudo(dependencias: Dependencias) {
  const dependenciasRef = useRef(dependencias);
  dependenciasRef.current = dependencias;
  const [abertoEm, setAbertoEm] = useState<string | null>(null);
  const cursorRef = useRef<CursorCapturado | null>(null);
  const aberto = Boolean(abertoEm) && abertoEm === dependencias.laudoId;

  const abrir = useCallback(() => {
    const { laudoId, obterEditorDoCursor } = dependenciasRef.current;
    const editor = obterEditorDoCursor();
    // O cursor é guardado antes de o foco ir para o croqui.
    cursorRef.current = editor?.getBody() ? { editor, marcador: editor.selection.getBookmark(2, true) } : null;
    setAbertoEm(laudoId ?? null);
  }, []);
  const fechar = useCallback(() => {
    cursorRef.current = null;
    setAbertoEm(null);
  }, []);

  const situarFigura = useCallback((figuras: FiguraCroquiLaudo[]): SituacaoFigura | null => {
    const ocorrencias = localizar(dependenciasRef.current.obterFontes(), figuras);
    if (!ocorrencias.length) return null;
    return { revisao: Math.min(...ocorrencias.map(item => item.revisao)), anotada: ocorrencias.some(item => item.anotada) };
  }, []);

  const aplicarFigura = useCallback(({ bytes, nome, figuras, vincular }: PedidoFigura): Promise<ResultadoFigura> => {
    const { laudoId, sessaoEditor, executarOperacaoFigura } = dependenciasRef.current;
    return executarOperacaoFigura<ResultadoFigura>(async () => {
      const atual = () => dependenciasRef.current.laudoId === laudoId && dependenciasRef.current.sessaoAtual(sessaoEditor);
      const alvos = () => localizar(dependenciasRef.current.obterFontes(), figuras);
      const cursor = () => cursorRef.current && posicionarCursor(cursorRef.current, dependenciasRef.current.editorUnico);
      if (!laudoId || !atual()) return { ok: false, motivo: MOTIVO_ALVO };
      const existentes = alvos();
      if (!existentes.length && !cursor()) return { ok: false, motivo: MOTIVO_CURSOR };
      const editorPrevia = existentes[0]?.editor ?? cursorRef.current?.editor
        ?? dependenciasRef.current.obterFontes().find(fonte => fonte.editor)?.editor;
      if (!editorPrevia) return { ok: false, motivo: MOTIVO_ALVO };

      const id = crypto.randomUUID();
      if (!await vincular(id)) return { ok: false, motivo: 'Não foi possível vincular a figura ao croqui. Tente novamente.' };
      const previa = await prepararImagemParaEditor(editorPrevia, laudoId, await paraDataUri(bytes), id, `${nome}.png`);
      if (!atual()) return { ok: false, motivo: MOTIVO_ALVO };

      if (existentes.length) {
        // Revalida o alvo depois das esperas; a legenda e a posição são preservadas.
        const ocorrencias = alvos();
        if (!ocorrencias.length) return { ok: false, motivo: MOTIVO_ALVO };
        liberarAltura(ocorrencias);
        for (const ocorrencia of ocorrencias) {
          const nova: ImagemLaudo = {
            id, ocorrenciaId: ocorrencia.ocorrenciaId, url: '', thumbnailUrl: '', legenda: '', numero_figura: 0, sequencia: 0, created_at: '',
          };
          if (!dependenciasRef.current.substituirFigura(ocorrencia.imagemId, nova, previa)) return { ok: false, motivo: MOTIVO_ALVO };
        }
        return { ok: true, atualizou: true };
      }

      const intervalo = cursor();
      const editor = cursorRef.current?.editor;
      if (!editor || !intervalo || !inserirFiguraNaSelecao(editor, intervalo, { id, legenda: `${nome} (ilustração sem escala)` }, previa)) {
        return { ok: false, motivo: MOTIVO_CURSOR };
      }
      // Outra figura no mesmo ponto exige que o perito escolha novamente.
      cursorRef.current = null;
      dependenciasRef.current.concluirInsercao(editor, id);
      return { ok: true, atualizou: false };
    }).catch((erro: unknown) => ({ ok: false, motivo: erro instanceof Error ? erro.message : 'Erro inesperado' }));
  }, []);

  return { aberto, abrir, fechar, situarFigura, aplicarFigura };
}
