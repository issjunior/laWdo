import { lerReferencia, normalizarChave, segmentarReferencias } from '@shared/placeholders/referencia';
import { limparConteudoInterativo } from './conteudo-interativo-limpeza';
import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"
import { normalizarApresentacaoTabelas } from './tabelas-apresentacao';
import { limparInteracaoCamposB601 } from './b601-campos-projetil';
import { limparInteracaoColetaB601 } from './b601-coleta';

/**
 * Utilitário para combinar classes Tailwind CSS
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function removerFormatacaoPlaceholders(html: string): string {
  if (!html) return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  removerFormatacaoPlaceholdersDoDom(doc.body);
  return doc.body.innerHTML;
}

export function removerFormatacaoPlaceholdersDoDom(raiz: HTMLElement): void {
  limparConteudoInterativo(raiz);
  limparInteracaoCamposB601(raiz);
  limparInteracaoColetaB601(raiz);
  raiz.querySelectorAll('[data-placeholder-preview="true"]').forEach(elemento => elemento.remove());
  raiz.querySelectorAll('[data-acao-suprimir-bloco="true"]').forEach(elemento => elemento.remove());
  raiz.querySelectorAll('[data-controles-bloco-condicional="true"], [data-acao-bloco-condicional]').forEach(elemento => elemento.remove());
  raiz.querySelectorAll<HTMLElement>('.cond-bloco[data-cond-bloco]').forEach(bloco => {
    bloco.removeAttribute('data-cond-em-edicao');
    bloco.removeAttribute('contenteditable');
  });
  raiz.querySelectorAll('[data-acao-tabela-placeholder]').forEach(elemento => elemento.remove());
  raiz.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada="true"]').forEach(tabela => {
    tabela.removeAttribute('data-placeholder-preview-id');
    tabela.removeAttribute('contenteditable');
    if (tabela.style.display === 'none') tabela.style.removeProperty('display');
    tabela.querySelectorAll<HTMLElement>('[contenteditable]').forEach(celula => celula.removeAttribute('contenteditable'));
  });
  raiz.querySelectorAll<HTMLElement>('[data-tooltip-xxx="true"]').forEach(elemento => {
    elemento.removeAttribute('data-tooltip-xxx');
    elemento.removeAttribute('data-origem-xxx');
    elemento.removeAttribute('title');
    elemento.removeAttribute('aria-label');
  });
  raiz.querySelectorAll<HTMLElement>('[data-placeholder]').forEach(placeholder => {
    const chave = placeholder.getAttribute('data-placeholder');
    if (!chave) return;
    const tabelaPersonalizada = placeholder.hasAttribute('data-placeholder-tabela-personalizada-id');
    const possuiPrevia = placeholder.hasAttribute('data-placeholder-preview-id');
    if (!placeholder.hasAttribute('data-placeholder-personalizado-html')) placeholder.textContent = chave;
    placeholder.removeAttribute('contenteditable');
    placeholder.removeAttribute('data-placeholder-apresentacao');
    placeholder.removeAttribute('data-placeholder-preview-id');
    placeholder.classList.remove('campo-reservado');
    placeholder.removeAttribute('data-reservado');
    if (tabelaPersonalizada) placeholder.style.display = 'none';
    else if (possuiPrevia) placeholder.style.removeProperty('display');
  });
}

/** Compara sem diferenciar maiúsculas; uma base `_N_` vale para qualquer índice. */
export function placeholderChaveEhValida(chave: string, chavesValidas: Iterable<string>): boolean {
  return correspondeChave(chave, new Set(Array.from(chavesValidas, normalizarChave)));
}

function correspondeChave(chave: string, normalizadas: Set<string>): boolean {
  const normalizada = normalizarChave(chave);
  return normalizadas.has(normalizada) || normalizadas.has(normalizada.replace(/_\d+_/, '_n_'));
}

export function segmentarTextoComPlaceholders(texto: string, chavesValidas: Iterable<string>) {
  const validas = new Set(Array.from(chavesValidas, normalizarChave));
  return segmentarReferencias(texto).map((segmento): { tipo: 'texto' | 'placeholder'; valor: string } => (
    segmento.tipo === 'texto'
      ? { tipo: 'texto', valor: segmento.valor }
      : { tipo: correspondeChave(segmento.chave, validas) ? 'placeholder' : 'texto', valor: segmento.original }
  ));
}

export function normalizarCodigoPlaceholders(raiz: ParentNode, chavesValidas: Iterable<string>): void {
  const chaves = new Set(Array.from(chavesValidas, normalizarChave));
  raiz.querySelectorAll('code').forEach(codigo => {
    if (codigo.closest('pre') || codigo.hasAttribute('data-placeholder')) return;
    const ancora = codigo.querySelector('[data-placeholder]');
    if (ancora && codigo.textContent?.trim() !== ancora.textContent?.trim()) return;
    const texto = ancora?.getAttribute('data-placeholder') || codigo.textContent?.trim() || '';
    const chave = lerReferencia(texto);
    if (chave && correspondeChave(chave, chaves)) codigo.replaceWith(...codigo.childNodes);
  });
}

/** Fragmento com as referências válidas convertidas em etiquetas, ou null quando não há nenhuma. */
export function criarFragmentoComPlaceholders(texto: string, chavesValidas: Iterable<string>): DocumentFragment | null {
  const segmentos = segmentarTextoComPlaceholders(texto, chavesValidas);
  if (!segmentos.some(segmento => segmento.tipo === 'placeholder')) return null;

  const fragment = document.createDocumentFragment();
  for (const segmento of segmentos) {
    if (segmento.tipo === 'texto') {
      fragment.appendChild(document.createTextNode(segmento.valor));
      continue;
    }
    const span = document.createElement('span');
    span.className = 'placeholder-tag';
    span.setAttribute('contenteditable', 'false');
    span.setAttribute('data-placeholder', segmento.valor);
    span.textContent = segmento.valor;
    fragment.appendChild(span);
  }
  return fragment;
}

export function converterPlaceholdersTextuais(html: string, chavesValidas: string[], converterReservados = false): string {
  if (!html) return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  normalizarCodigoPlaceholders(doc.body, chavesValidas);
  normalizarApresentacaoTabelas(doc.body);
  if (chavesValidas.length > 0) {
    const walker = document.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    while (walker.nextNode()) {
      textNodes.push(walker.currentNode as Text);
    }

    for (const textNode of textNodes) {
      const parent = textNode.parentElement;
      if (parent?.classList?.contains('placeholder-tag')) continue;
      if (parent?.getAttribute?.('data-placeholder')) continue;

      const fragment = criarFragmentoComPlaceholders(textNode.textContent || '', chavesValidas);
      if (fragment) textNode.parentNode?.replaceChild(fragment, textNode);
    }
  }

  if (converterReservados) {
    const walker = document.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    while (walker.nextNode()) {
      textNodes.push(walker.currentNode as Text);
    }

    const regex = /XXX/gi;

    for (const textNode of textNodes) {
      const parent = textNode.parentElement;
      if (parent?.classList?.contains('campo-reservado')) continue;
      if (parent?.getAttribute?.('data-reservado')) continue;

      const text = textNode.textContent || '';
      const substituicoes: { pos: number; fim: number; padrao: string }[] = [];
      let match: RegExpExecArray | null;

      while ((match = regex.exec(text)) !== null) {
        substituicoes.push({ pos: match.index, fim: match.index + match[0].length, padrao: match[0] });
      }

      if (substituicoes.length === 0) continue;

      const fragment = document.createDocumentFragment();
      let cursor = 0;
      for (const s of substituicoes) {
        if (s.pos > cursor) {
          fragment.appendChild(document.createTextNode(text.substring(cursor, s.pos)));
        }
        const span = document.createElement('span');
        span.className = 'campo-reservado';
        span.setAttribute('data-reservado', 'true');
        span.textContent = s.padrao;
        fragment.appendChild(span);
        cursor = s.fim;
      }
      if (cursor < text.length) {
        fragment.appendChild(document.createTextNode(text.substring(cursor)));
      }

      textNode.parentNode?.replaceChild(fragment, textNode);
    }
  }

  return doc.body.innerHTML;
}
