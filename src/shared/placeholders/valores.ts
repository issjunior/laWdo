import { criarHtmlCampoReservado } from '../utils/campo-reservado.js';
import { escaparHtml } from './escape.js';
import { descreverPlaceholderPendente } from './pendente.js';
import type { ValorPlaceholderResolvido } from './tipos.js';

export const HTML_CAMPO_PENDENTE = '<span class="campo-reservado" data-reservado="true">XXX</span>';

export function valorComoHtml({ valor, formato }: Pick<ValorPlaceholderResolvido, 'valor' | 'formato'>): string {
  return formato === 'texto' ? escaparHtml(valor) : valor;
}

export function criarCampoReservado(chaveRep?: string): string {
  if (chaveRep) {
    return criarHtmlCampoReservado(descreverPlaceholderPendente(chaveRep, [], {}), chaveRep);
  }
  return HTML_CAMPO_PENDENTE;
}

export function isRecord(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

export function formatarData(iso: string | undefined): string {
  if (!iso) return '-';
  try {
    const data = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');
    if (isNaN(data.getTime())) return iso;
    return data.toLocaleDateString('pt-BR');
  } catch {
    return iso;
  }
}

export function juntarComE(itens: string[]): string {
  if (itens.length <= 1) return itens[0] || '';
  if (itens.length === 2) return `${itens[0]} e ${itens[1]}`;
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

export function formatarNumeroLacre(valor: unknown, chaveRep?: string): string {
  const lacre = typeof valor === 'string' ? valor.trim() : '';
  return lacre ? escaparHtml(lacre) : criarCampoReservado(chaveRep);
}
