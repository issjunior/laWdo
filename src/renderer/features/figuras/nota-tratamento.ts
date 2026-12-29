import { SELETOR_NOTA_TRATAMENTO } from '@shared/figura/html';
import { TRATAMENTOS_FIGURA, tratamentosFiguraValidos, type TratamentoFigura } from '@shared/types/imagem-laudo.types';

const NOMES: Record<TratamentoFigura, string> = {
  brilho: 'brilho', contraste: 'contraste', sombras: 'sombras', realces: 'realces', saturacao: 'saturação', nitidez: 'nitidez',
  cinza: 'tons de cinza', inverter: 'inversão de cores',
};
const AJUSTE = '(?:brilho|contraste|sombras|realces|saturação|nitidez)';
/** Formato anterior, escrito no fim da própria legenda. Só é reconhecido para passar à linha própria. */
const TERMOS_ANTERIORES: Record<TratamentoFigura, string> = { ...NOMES, inverter: 'cores invertidas' };
const NOTA_NA_LEGENDA = new RegExp(`\\s*\\(imagem (?:com ajuste de ${AJUSTE}(?:(?:, | e )${AJUSTE})*(?:, em tons de cinza)?(?:, com cores invertidas)?`
  + '|em tons de cinza(?:, com cores invertidas)?|com cores invertidas)\\)\\s*$');

export function formatarNotaTratamento(tratamentos: readonly TratamentoFigura[]): string {
  const nomes = TRATAMENTOS_FIGURA.filter(tratamento => tratamentos.includes(tratamento)).map(tratamento => NOMES[tratamento]);
  if (nomes.length === 0) return '';
  return `Tratamento da imagem: ${nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0]}.`;
}

/** Linha própria, abaixo da legenda, para não misturar a descrição do perito com o registro do que foi feito na imagem. */
export function criarHtmlNotaTratamento(tratamentos: readonly TratamentoFigura[] = []): string {
  const texto = formatarNotaTratamento(tratamentos);
  return texto ? `<div class="nota-tratamento-figura" data-tratamentos="${tratamentos.join(',')}" contenteditable="false" `
    + `style="text-align:center;font-size:8pt;color:#666;font-style:italic;font-weight:normal;margin-top:2px">${texto}</div>` : '';
}

export function lerNotaTratamento(figura: Element): TratamentoFigura[] | undefined {
  const valor = figura.querySelector(SELETOR_NOTA_TRATAMENTO)?.getAttribute('data-tratamentos')?.split(',');
  if (tratamentosFiguraValidos(valor)) return valor;
  return separarNotaDaLegenda(figura.querySelector('figcaption')?.textContent || '').tratamentos;
}

/** Descrição sem a nota do formato anterior, que é devolvida à parte. */
export function separarNotaDaLegenda(legenda: string): { legenda: string; tratamentos?: TratamentoFigura[] } {
  const anterior = legenda.match(NOTA_NA_LEGENDA)?.[0];
  return anterior
    ? { legenda: legenda.slice(0, -anterior.length), tratamentos: TRATAMENTOS_FIGURA.filter(tratamento => anterior.includes(TERMOS_ANTERIORES[tratamento])) }
    : { legenda };
}

export function definirNotaTratamento(figura: Element, tratamentos: readonly TratamentoFigura[] = []): void {
  figura.querySelectorAll(SELETOR_NOTA_TRATAMENTO).forEach(nota => nota.remove());
  const legenda = figura.querySelector('figcaption');
  if (legenda) retirarNotaDaLegenda(figura, legenda);
  const html = criarHtmlNotaTratamento(tratamentos);
  if (!html) return;
  if (legenda) legenda.insertAdjacentHTML('afterend', html);
  else figura.insertAdjacentHTML('beforeend', html);
}

/** Apaga só o trecho da nota, preservando a formatação da descrição. */
function retirarNotaDaLegenda(figura: Element, legenda: Element): void {
  const texto = legenda.textContent || '';
  const { legenda: descricao, tratamentos } = separarNotaDaLegenda(texto);
  if (!tratamentos) return;
  // Sem descrição, sobra "Figura 04:"; os dois-pontos também saem.
  const semNota = descricao.replace(/^(\s*Fig(?:ura|\.)\s*(?:\d+|XX))\s*:$/i, '$1');
  const inicio = semNota.length;
  const textos = legenda.ownerDocument.createTreeWalker(legenda, NodeFilter.SHOW_TEXT);
  let posicao = 0;
  while (textos.nextNode()) {
    const no = textos.currentNode as Text;
    const tamanho = no.length;
    if (posicao + tamanho > inicio) no.data = no.data.slice(0, Math.max(0, inicio - posicao));
    posicao += tamanho;
  }
  figura.querySelector('img')?.setAttribute('alt', semNota);
}
