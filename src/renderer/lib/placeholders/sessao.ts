import { aplicarMapaExportacao, construirMapaPlaceholdersResolvidos, type ExportacaoContext } from '@/lib/exportacao-placeholders';
import type { MapaPlaceholdersResolvidos } from '@shared/placeholders/tipos';

export interface SessaoPlaceholders {
  mapa: MapaPlaceholdersResolvidos;
  aplicarEmHtml(html: string, fixos?: Record<string, string>): string;
}

/** Monta o mapa uma vez para todas as aplicações de uma operação (cabeçalho, corpo, fechamento). */
export function criarSessaoPlaceholders(contexto: ExportacaoContext): SessaoPlaceholders {
  const mapa = construirMapaPlaceholdersResolvidos(contexto);
  return { mapa, aplicarEmHtml: (html, fixos) => aplicarMapaExportacao(html, mapa, contexto, fixos) };
}
