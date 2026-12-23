/** Copiar e colar objetos entre croquis da mesma execução, sem levar o conteúdo à área de transferência do sistema. */
import { useEffect, useRef, type RefObject } from 'react';
import type { ObjetoCroqui } from '@shared/types/croqui.types';

/** Texto gravado no lugar dos objetos; distingue esta cópia de uma imagem a colar como fundo. */
export const PREFIXO_COPIA = 'lawdo-croqui:';

let copiados: { marca: string; objetos: ObjetoCroqui[]; colagens: number } | null = null;

interface Acoes {
  /** Objetos a copiar; vazio quando não há seleção. */
  copiar: () => ObjetoCroqui[];
  /** `vez` conta as colagens da mesma cópia, para não empilhá-las. */
  colar: (objetos: ObjetoCroqui[], vez: number) => boolean;
  indisponivel: () => void;
}

export function useAreaDeTransferencia(raizRef: RefObject<HTMLDivElement | null>, acoes: Acoes) {
  const acoesRef = useRef(acoes);
  acoesRef.current = acoes;

  useEffect(() => {
    // Mesmo alcance dos atalhos: o foco no croqui e fora de campos de texto.
    const noCroqui = (evento: ClipboardEvent) => {
      const alvo = evento.target instanceof HTMLElement ? evento.target : null;
      const raiz = raizRef.current;
      if (!alvo || !raiz || (alvo !== document.body && !raiz.contains(alvo) && !alvo.contains(raiz))) return false;
      return !alvo.closest('input, textarea, [contenteditable="true"]');
    };
    const aoCopiar = (evento: ClipboardEvent) => {
      if (!evento.clipboardData || !noCroqui(evento) || window.getSelection()?.isCollapsed === false) return;
      const objetos = acoesRef.current.copiar();
      if (!objetos.length) return;
      copiados = { marca: `${PREFIXO_COPIA}${crypto.randomUUID()}`, objetos, colagens: 0 };
      evento.clipboardData.setData('text/plain', copiados.marca);
      evento.preventDefault();
    };
    const aoColar = (evento: ClipboardEvent) => {
      const texto = evento.clipboardData?.getData?.('text/plain') ?? '';
      if (!texto.startsWith(PREFIXO_COPIA) || !noCroqui(evento)) return;
      evento.preventDefault();
      if (copiados?.marca !== texto) acoesRef.current.indisponivel();
      else if (acoesRef.current.colar(copiados.objetos, copiados.colagens + 1)) copiados.colagens += 1;
    };
    window.addEventListener('copy', aoCopiar);
    window.addEventListener('paste', aoColar);
    return () => {
      window.removeEventListener('copy', aoCopiar);
      window.removeEventListener('paste', aoColar);
    };
  }, [raizRef]);
}
