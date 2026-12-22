import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type { ObjetoCroqui } from '@shared/types/croqui.types';
import { ehElemento } from './geometria';

const NOMES_PINTURA = { 'faixa-pedestres': 'Faixa de pedestres', retencao: 'Linha de retenção', seta: 'Seta de direção' };

const NOMES: Record<Exclude<ObjetoCroqui, { tipo: keyof typeof ELEMENTOS_CROQUI | 'pintura' }>['tipo'], string> = {
  via: 'Via', cruzamento: 'Cruzamento', area: 'Superfície', linha: 'Linha pintada', frenagem: 'Marca de frenagem', sulcagem: 'Sulcagem',
  detritos: 'Detritos', trajetoria: 'Trajetória', texto: 'Texto', cota: 'Medição', seta: 'Linha', balao: 'Balão', circulo: 'Circunferência',
};

export function nomeDoObjeto(objeto: ObjetoCroqui): string {
  if (objeto.tipo === 'pintura') return NOMES_PINTURA[objeto.forma];
  return ehElemento(objeto) ? ELEMENTOS_CROQUI[objeto.tipo].nome : NOMES[objeto.tipo];
}
