import { escaparHtml } from '@shared/placeholders/escape';
import type { FragmentoIa } from '@shared/types/ia.types';

export type TipoAlvoIa = 'selecao' | 'secao' | 'laudo_completo' | 'cursor';

export const converterHtmlEmTexto = (html: string): string => {
  try {
    return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() || '';
  } catch {
    return html;
  }
};

export const converterTextoEmHtmlSeguro = (texto: string): string => {
  return texto
    .split(/\r?\n/)
    .map(linha => linha.trim() ? `<p>${escaparHtml(linha)}</p>` : '<p>&nbsp;</p>')
    .join('');
};

const seletorTextoProtegidoIa = 'figure, figcaption, script, style, [data-placeholder], [contenteditable="false"]';

export const extrairFragmentosIa = (html: string): FragmentoIa[] => {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  const walker = documento.createTreeWalker(documento.body, NodeFilter.SHOW_TEXT);
  const fragmentos: FragmentoIa[] = [];
  let no: Node | null;
  while ((no = walker.nextNode())) {
    const pai = no.parentElement;
    if (!pai || pai.closest(seletorTextoProtegidoIa) || !no.textContent?.trim()) continue;
    fragmentos.push({ id: `texto-${fragmentos.length}`, texto: no.textContent });
  }
  return fragmentos;
};

export const reconstruirHtmlIa = (htmlOriginal: string, fragmentos: FragmentoIa[]): string | null => {
  const documento = new DOMParser().parseFromString(htmlOriginal, 'text/html');
  const walker = documento.createTreeWalker(documento.body, NodeFilter.SHOW_TEXT);
  const nos: Text[] = [];
  let no: Node | null;
  while ((no = walker.nextNode())) {
    if (no.parentElement && !no.parentElement.closest(seletorTextoProtegidoIa) && no.textContent?.trim()) nos.push(no as Text);
  }
  if (nos.length !== fragmentos.length || fragmentos.some((fragmento, indice) => fragmento.id !== `texto-${indice}`)) return null;
  nos.forEach((texto, indice) => { texto.textContent = fragmentos[indice].texto; });
  return documento.body.innerHTML;
};

export const assinaturaEstruturalIa = (html: string): string => {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  const descrever = (elemento: Element): string => {
    const atributos = Array.from(elemento.attributes)
      .map(atributo => `${atributo.name}=${atributo.value}`)
      .sort()
      .join(';');
    return `<${elemento.tagName.toLowerCase()} ${atributos}>${Array.from(elemento.children).map(descrever).join('')}</${elemento.tagName.toLowerCase()}>`;
  };
  return Array.from(documento.body.children).map(descrever).join('');
};

export const calcularFingerprintIa = async (tipo: TipoAlvoIa, html: string): Promise<string> => {
  const dados = `${tipo}\n${assinaturaEstruturalIa(html)}\n${extrairFragmentosIa(html).map(fragmento => `${fragmento.id}:${fragmento.texto}`).join('\n')}`;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dados));
  return Array.from(new Uint8Array(hash)).map(byte => byte.toString(16).padStart(2, '0')).join('');
};
