import type { DocumentoCroqui, ItemLegendaCroqui, LegendaCroqui } from '@shared/types/croqui.types';
import { ehElemento } from './geometria';
import { nomeDoObjeto } from './nomes';
import { larguraTexto } from './texto';
import { representanteDoGrupo } from './veiculos';

export interface EntradaLegenda {
  objetoId: string;
  /** Identificador atual do objeto; renomeá-lo atualiza a legenda e os balões. */
  codigo: string;
  descricao: string;
  descricaoPadrao: string;
  oculto: boolean;
}

export const LEGENDA_PADRAO: LegendaCroqui = { visivel: true, x: 40, y: 40, itens: [] };

export const LINHA_LEGENDA = 44;
export const MARGEM_LEGENDA = 20;

/** Objetos identificados, na ordem escolhida pelo perito; os novos entram no fim. */
export function entradasLegenda(documento: DocumentoCroqui): EntradaLegenda[] {
  const itens = documento.legenda?.itens ?? [];
  const posicao = new Map(itens.map((item, indice) => [item.objetoId, indice]));
  return documento.objetos
    .flatMap(objeto => 'rotulo' in objeto && objeto.rotulo ? [{ objeto, codigo: objeto.rotulo }] : [])
    // As posições do mesmo veículo formam uma única entrada.
    .filter(({ objeto }) => !('grupo' in objeto) || !objeto.grupo || representanteDoGrupo(documento.objetos, objeto.grupo) === objeto)
    // Sem ordem escolhida, veículos e pessoas vêm antes dos vestígios e trajetórias.
    .sort((a, b) => (posicao.get(a.objeto.id) ?? itens.length) - (posicao.get(b.objeto.id) ?? itens.length)
      || Number(ehElemento(b.objeto)) - Number(ehElemento(a.objeto)))
    .map(({ objeto, codigo }) => {
      const item = itens[posicao.get(objeto.id) ?? -1];
      const descricaoPadrao = nomeDoObjeto(objeto);
      return { objetoId: objeto.id, codigo, descricaoPadrao, descricao: item?.descricao || descricaoPadrao, oculto: item?.oculto ?? false };
    });
}

/** Grava a ordem e as personalizações a partir das entradas exibidas. */
export function itensDaLegenda(entradas: EntradaLegenda[]): ItemLegendaCroqui[] {
  return entradas.map(entrada => ({
    objetoId: entrada.objetoId,
    ...(entrada.descricao !== entrada.descricaoPadrao ? { descricao: entrada.descricao } : {}),
    ...(entrada.oculto ? { oculto: true } : {}),
  }));
}

/** Medidas do quadro impresso; `null` quando não há o que mostrar. */
export function quadroDaLegenda(documento: DocumentoCroqui) {
  const entradas = entradasLegenda(documento).filter(entrada => !entrada.oculto);
  if (!entradas.length) return null;
  const coluna = Math.max(...entradas.map(entrada => larguraTexto(entrada.codigo, 30, true))) + 24;
  const largura = MARGEM_LEGENDA * 2 + Math.max(
    larguraTexto('Legenda', 30, true), ...entradas.map(entrada => coluna + larguraTexto(entrada.descricao, 30)),
  ) + 8;
  const altura = MARGEM_LEGENDA * 2 + (entradas.length + 1) * LINHA_LEGENDA - 10;
  return { entradas, coluna, largura, altura };
}
