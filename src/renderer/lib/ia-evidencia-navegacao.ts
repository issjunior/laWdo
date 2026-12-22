import type { BlocoContextoIa } from '@shared/types/ia.types';
import { SELETOR_BLOCOS_CONTEXTO_IA } from '@/lib/ia-consulta-contexto';

const ATRIBUTO_ORIGEM = 'data-ia-origem';
/** Atributos `data-mce-*` não são serializados: o destaque nunca entra no HTML do laudo. */
export const ATRIBUTO_DESTAQUE_EVIDENCIA = 'data-mce-ia-evidencia';

const normalizarTexto = (elemento: Element | undefined): string => (
  (elemento?.textContent || '').replace(/\s+/g, ' ').trim()
);

/**
 * Localiza, dentro da raiz da própria seção, o bloco que originou a evidência. A âncora de reserva
 * numera os blocos do HTML preparado para a consulta, que difere do HTML em tela; por isso uma
 * cópia com os blocos marcados passa pela mesma preparação antes da contagem.
 */
export function localizarAlvoEvidencia(
  raiz: HTMLElement,
  evidencia: BlocoContextoIa,
  preparar: (html: string) => string = html => html,
): HTMLElement {
  if (evidencia.imagemId) {
    const figuras = Array.from(raiz.querySelectorAll<HTMLElement>('.laudo-figure[data-image-id]'))
      .filter(figura => figura.getAttribute('data-image-id') === evidencia.imagemId);
    return figuras.find(figura => figura.getAttribute('data-figure-id') === evidencia.ancora) ?? figuras[0] ?? raiz;
  }
  const identificado = Array.from(raiz.querySelectorAll<HTMLElement>('[id], [data-arma-chave], [data-arma-indice]'))
    .find(elemento => elemento.id === evidencia.ancora
      || elemento.getAttribute('data-arma-chave') === evidencia.ancora
      || elemento.getAttribute('data-arma-indice') === evidencia.ancora);
  if (identificado) return identificado;

  const originais = Array.from(raiz.querySelectorAll<HTMLElement>(SELETOR_BLOCOS_CONTEXTO_IA));
  const copia = raiz.cloneNode(true) as HTMLElement;
  copia.querySelectorAll(SELETOR_BLOCOS_CONTEXTO_IA)
    .forEach((elemento, indice) => elemento.setAttribute(ATRIBUTO_ORIGEM, String(indice)));
  const documento = new DOMParser().parseFromString(preparar(copia.innerHTML), 'text/html');
  documento.querySelectorAll('script, style, [data-mce-bogus]').forEach(elemento => elemento.remove());
  const preparados = Array.from(documento.body.querySelectorAll(SELETOR_BLOCOS_CONTEXTO_IA));

  const prefixo = `${evidencia.secaoId}-`;
  const posicao = evidencia.ancora.startsWith(prefixo) ? Number(evidencia.ancora.slice(prefixo.length)) : NaN;
  const texto = evidencia.texto.replace(/\s+/g, ' ').trim();
  let candidato: Element | undefined = preparados[posicao - 1];
  if (normalizarTexto(candidato) !== texto) {
    candidato = preparados.find(elemento => normalizarTexto(elemento) === texto) ?? candidato;
  }
  const origem = candidato?.closest(`[${ATRIBUTO_ORIGEM}]`)?.getAttribute(ATRIBUTO_ORIGEM);
  return (origem === null || origem === undefined ? undefined : originais[Number(origem)]) ?? raiz;
}

export function destacarEvidencia(alvo: HTMLElement): void {
  alvo.setAttribute(ATRIBUTO_DESTAQUE_EVIDENCIA, 'true');
  alvo.scrollIntoView({ behavior: 'smooth', block: 'center' });
  window.setTimeout(() => alvo.removeAttribute(ATRIBUTO_DESTAQUE_EVIDENCIA), 2_000);
}
