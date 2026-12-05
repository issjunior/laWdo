import { normalizarHtmlCampo } from '@/lib/campos-reservados';
import { escaparHtml } from '@shared/placeholders/escape';
import { obterDefinicao } from '@shared/placeholders/registro';
import { criarConsultaPorChave, lerReferencia, segmentarReferencias } from '@shared/placeholders/referencia';
import type { MapaPlaceholdersResolvidos, ValorPlaceholderResolvido } from '@shared/placeholders/tipos';

export const HTML_CAMPO_PENDENTE = '<span class="campo-reservado" data-reservado="true">XXX</span>';

export function valorComoHtml({ valor, formato }: Pick<ValorPlaceholderResolvido, 'valor' | 'formato'>): string {
  return formato === 'texto' ? escaparHtml(valor) : valor;
}

function normalizarLarguraTabela(tabela: HTMLTableElement): void {
  tabela.setAttribute('width', '100%');
  tabela.style.setProperty('width', '100%', 'important');
  tabela.style.setProperty('max-width', '100%', 'important');
}

function criarFragmentoHtml(doc: Document, html: string): DocumentFragment {
  const fragmento = doc.createRange().createContextualFragment(html);
  fragmento.querySelectorAll('table').forEach(normalizarLarguraTabela);
  return fragmento;
}

function criarFragmentoValor(doc: Document, resolvido: ValorPlaceholderResolvido | undefined): DocumentFragment {
  if (!resolvido?.valor.trim()) return criarFragmentoHtml(doc, HTML_CAMPO_PENDENTE);
  if (resolvido.formato !== 'texto') return criarFragmentoHtml(doc, resolvido.valor);
  const fragmento = doc.createDocumentFragment();
  fragmento.append(doc.createTextNode(resolvido.valor));
  return fragmento;
}

export function listarNosTexto(raiz: Node): Text[] {
  const doc = raiz.ownerDocument ?? (raiz as Document);
  const caminhador = doc.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const nos: Text[] = [];
  while (caminhador.nextNode()) nos.push(caminhador.currentNode as Text);
  return nos;
}

function paragrafoContemSomente(paragrafo: Element, elemento: Element): boolean {
  return Array.from(paragrafo.childNodes).every(no => (
    no === elemento || (no.nodeType === Node.TEXT_NODE && !no.textContent?.trim())
  ));
}

function substituirAncora(ancora: Element, fragmento: DocumentFragment): void {
  const pai = ancora.parentElement;
  if (!fragmento.querySelector('table') || pai?.tagName !== 'P') {
    ancora.replaceWith(fragmento);
    return;
  }
  if (paragrafoContemSomente(pai, ancora)) {
    pai.replaceWith(fragmento);
  } else {
    pai.after(fragmento);
    ancora.remove();
  }
}

/**
 * Substitui as âncoras e as referências soltas em uma passada sobre os nós originais:
 * o que foi inserido nunca é varrido de novo.
 *
 * `fixos` (dados do perito gravados no laudo) prevalece sobre o mapa, entra como
 * texto e, vazio, sai vazio em vez de campo pendente.
 */
export function aplicarMapaNoDocumento(
  doc: Document,
  mapa: MapaPlaceholdersResolvidos,
  fixos: Record<string, string> = {},
): void {
  const fixo = (chave: string) => Object.hasOwn(fixos, chave) ? doc.createTextNode(fixos[chave]) : undefined;
  const consultar = criarConsultaPorChave(mapa);
  const textos = listarNosTexto(doc.body);

  doc.querySelectorAll('span[data-placeholder]').forEach(ancora => {
    const chave = lerReferencia(ancora.getAttribute('data-placeholder'));
    const textoFixo = chave ? fixo(chave) : undefined;
    if (textoFixo) {
      ancora.replaceWith(textoFixo);
      return;
    }
    const personalizado = ancora.getAttribute('data-placeholder-personalizado-html');
    if (personalizado) {
      try {
        const fragmento = criarFragmentoHtml(doc, normalizarHtmlCampo(decodeURIComponent(personalizado)));
        // Conteúdo escrito pelo usuário no laudo: suas referências continuam valendo.
        textos.push(...listarNosTexto(fragmento));
        ancora.replaceWith(fragmento);
        return;
      } catch { /* valor inválido volta à resolução da REP */ }
    }
    if (!chave) return;
    const resolvido = consultar(chave);
    const definicao = obterDefinicao(chave);
    if (!resolvido && definicao?.origem === 'pdf') {
      ancora.replaceWith(doc.createTextNode(`{{${definicao.chave}}}`));
      return;
    }
    substituirAncora(ancora, criarFragmentoValor(doc, resolvido));
  });

  for (const no of textos) {
    // Nós de âncoras já substituídas saíram do documento.
    if (!no.isConnected) continue;
    const segmentos = segmentarReferencias(no.data);
    if (!segmentos.some(segmento => segmento.tipo === 'referencia'
      && (Object.hasOwn(fixos, segmento.chave) || consultar(segmento.chave)))) continue;
    const fragmento = doc.createDocumentFragment();
    for (const segmento of segmentos) {
      const textoFixo = segmento.tipo === 'referencia' ? fixo(segmento.chave) : undefined;
      if (textoFixo) {
        fragmento.append(textoFixo);
        continue;
      }
      const resolvido = segmento.tipo === 'referencia' ? consultar(segmento.chave) : undefined;
      if (resolvido) fragmento.append(criarFragmentoValor(doc, resolvido));
      else fragmento.append(doc.createTextNode(segmento.tipo === 'texto' ? segmento.valor : segmento.original));
    }
    no.replaceWith(fragmento);
  }
}
