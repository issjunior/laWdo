/** Alinhamento e distribuição dos objetos selecionados pela caixa que cada um ocupa. */
import { ehAnotacao } from '@shared/croqui/documento';
import type { DocumentoCroqui, ObjetoCroqui } from '@shared/types/croqui.types';
import { limitesDosObjetos, transformarObjetos, translacao, unirRetangulos, type Retangulo } from './transformacao';
import { ehPintura } from './vinculos';

export type Alinhamento = 'esquerda' | 'centro' | 'direita' | 'topo' | 'meio' | 'base';
export type Distribuicao = 'horizontal' | 'vertical';

/** Anotações acompanham o que apontam e a pintura presa segue a via: nenhuma das duas é alinhada. */
const alinhavel = (objeto: ObjetoCroqui) => !ehAnotacao(objeto) && !(ehPintura(objeto) && objeto.vinculo);

interface Bloco {
  id: string;
  travado: boolean;
  caixa: Retangulo;
}

function blocos(documento: DocumentoCroqui, ids: ReadonlySet<string>): Bloco[] {
  return documento.objetos.filter(objeto => ids.has(objeto.id) && alinhavel(objeto)).flatMap(objeto => {
    const caixa = limitesDosObjetos([objeto], documento);
    return caixa ? [{ id: objeto.id, travado: objeto.bloqueado === true, caixa }] : [];
  });
}

/** Quantos objetos entram em cada operação, para habilitar os botões. */
export function contarAlinhaveis(objetos: ObjetoCroqui[]): { total: number; livres: number } {
  const validos = objetos.filter(alinhavel);
  return { total: validos.length, livres: validos.filter(objeto => !objeto.bloqueado).length };
}

function mover(documento: DocumentoCroqui, id: string, dx: number, dy: number): DocumentoCroqui {
  return Math.hypot(dx, dy) < 0.01 ? documento : transformarObjetos(documento, new Set([id]), translacao(dx, dy));
}

/** Os travados não se movem, mas contam para definir a borda comum. */
export function alinhar(documento: DocumentoCroqui, ids: ReadonlySet<string>, modo: Alinhamento): DocumentoCroqui {
  const itens = blocos(documento, ids);
  const alvo = unirRetangulos(...itens.map(item => item.caixa));
  if (!alvo || itens.length < 2) return documento;
  return itens.filter(item => !item.travado).reduce((atual, { id, caixa }) => {
    switch (modo) {
      case 'esquerda': return mover(atual, id, alvo.x - caixa.x, 0);
      case 'centro': return mover(atual, id, alvo.x + alvo.largura / 2 - caixa.x - caixa.largura / 2, 0);
      case 'direita': return mover(atual, id, alvo.x + alvo.largura - caixa.x - caixa.largura, 0);
      case 'topo': return mover(atual, id, 0, alvo.y - caixa.y);
      case 'meio': return mover(atual, id, 0, alvo.y + alvo.altura / 2 - caixa.y - caixa.altura / 2);
      case 'base': return mover(atual, id, 0, alvo.y + alvo.altura - caixa.y - caixa.altura);
    }
  }, documento);
}

/** Iguala os vãos entre os objetos livres; o primeiro e o último ficam onde estão. */
export function distribuir(documento: DocumentoCroqui, ids: ReadonlySet<string>, eixo: Distribuicao): DocumentoCroqui {
  const inicio = ({ caixa }: Bloco) => eixo === 'horizontal' ? caixa.x : caixa.y;
  const tamanho = ({ caixa }: Bloco) => eixo === 'horizontal' ? caixa.largura : caixa.altura;
  const itens = blocos(documento, ids).filter(item => !item.travado)
    .sort((a, b) => inicio(a) + tamanho(a) / 2 - inicio(b) - tamanho(b) / 2);
  if (itens.length < 3) return documento;
  const ultimo = itens[itens.length - 1];
  const ocupado = itens.reduce((soma, item) => soma + tamanho(item), 0);
  const vao = (inicio(ultimo) + tamanho(ultimo) - inicio(itens[0]) - ocupado) / (itens.length - 1);
  let posicao = inicio(itens[0]);
  let resultado = documento;
  for (const item of itens) {
    const delta = posicao - inicio(item);
    resultado = mover(resultado, item.id, eixo === 'horizontal' ? delta : 0, eixo === 'vertical' ? delta : 0);
    posicao += tamanho(item) + vao;
  }
  return resultado;
}
