import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type { ObjetoCroqui } from '@shared/types/croqui.types';
import { ehElemento } from './geometria';
import { identificacaoDesenhada } from './veiculos';

const NOMES_PINTURA = { 'faixa-pedestres': 'Faixa de pedestres', retencao: 'Linha de retenção', seta: 'Seta de direção' };

const NOMES: Record<Exclude<ObjetoCroqui, { tipo: keyof typeof ELEMENTOS_CROQUI | 'pintura' }>['tipo'], string> = {
  via: 'Via', cruzamento: 'Cruzamento', area: 'Superfície', linha: 'Linha pintada', frenagem: 'Marca de frenagem', sulcagem: 'Sulcagem',
  detritos: 'Detritos', trajetoria: 'Trajetória', texto: 'Texto', cota: 'Medição', seta: 'Linha', balao: 'Balão', circulo: 'Circunferência',
};

export function nomeDoObjeto(objeto: ObjetoCroqui): string {
  if (objeto.tipo === 'cruzamento' && objeto.rotatoria) return 'Rotatória';
  if (objeto.tipo === 'pintura') return NOMES_PINTURA[objeto.forma];
  return ehElemento(objeto) ? ELEMENTOS_CROQUI[objeto.tipo].nome : NOMES[objeto.tipo];
}

/** Nome de cada objeto com o identificador ou o texto; os repetidos sem nenhum dos dois são numerados. */
export function listarNomes(objetos: ObjetoCroqui[]): { objeto: ObjetoCroqui; nome: string }[] {
  const complemento = (objeto: ObjetoCroqui) => {
    const texto = identificacaoDesenhada(objeto) || ('texto' in objeto ? objeto.texto.replace(/\s+/g, ' ').trim() : '');
    return texto && `${nomeDoObjeto(objeto)}: ${texto}`;
  };
  const totais = new Map<string, number>();
  for (const objeto of objetos) {
    if (!complemento(objeto)) totais.set(nomeDoObjeto(objeto), (totais.get(nomeDoObjeto(objeto)) ?? 0) + 1);
  }
  const contagem = new Map<string, number>();
  return objetos.map(objeto => {
    const completo = complemento(objeto);
    if (completo) return { objeto, nome: completo };
    const nome = nomeDoObjeto(objeto);
    const numero = (contagem.get(nome) ?? 0) + 1;
    contagem.set(nome, numero);
    return { objeto, nome: (totais.get(nome) ?? 0) > 1 ? `${nome} ${numero}` : nome };
  });
}
