import { aplicarMapaExportacao, construirMapaPlaceholdersResolvidos, type ExportacaoContext } from '@/lib/exportacao-placeholders';
import type { MapaPlaceholdersResolvidos } from '@shared/placeholders/tipos';

export interface SessaoPlaceholders {
  mapa: MapaPlaceholdersResolvidos;
  aplicarEmHtml(html: string, fixos?: Record<string, string>): string;
  /** Mesma sessão, com as chaves informadas pendentes. */
  comPendentes(chaves: string[]): SessaoPlaceholders;
}

/** Monta o mapa uma vez para todas as aplicações de uma operação (cabeçalho, corpo, fechamento). */
export function criarSessaoPlaceholders(contexto: ExportacaoContext): SessaoPlaceholders {
  return montarSessao(construirMapaPlaceholdersResolvidos(contexto), contexto);
}

function montarSessao(mapa: MapaPlaceholdersResolvidos, contexto: ExportacaoContext): SessaoPlaceholders {
  return {
    mapa,
    aplicarEmHtml: (html, fixos) => aplicarMapaExportacao(html, mapa, contexto, fixos),
    comPendentes: chaves => montarSessao({
      ...mapa,
      ...Object.fromEntries(chaves.map(chave => [chave, { chave, valor: '', formato: 'texto' as const, preenchido: false }])),
    }, contexto),
  };
}
