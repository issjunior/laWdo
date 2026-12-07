import { aplicarMapaExportacao, buildPlaceholderMapping, type ExportacaoContext } from '@/lib/exportacao-placeholders';
import { resolverValores } from '@shared/placeholders/resolvedor';
import type { MapaPlaceholdersResolvidos } from '@shared/placeholders/tipos';

export interface SessaoPlaceholders {
  mapa: MapaPlaceholdersResolvidos;
  aplicarEmHtml(html: string, fixos?: Record<string, string>): string;
  /** Mesmos valores com as substituições; os personalizados que os referenciam acompanham. */
  comValores(substituicoes: Record<string, string>): SessaoPlaceholders;
}

/** Monta o mapa uma vez para todas as aplicações de uma operação (cabeçalho, corpo, fechamento). */
export function criarSessaoPlaceholders(contexto: ExportacaoContext): SessaoPlaceholders {
  return montarSessao(buildPlaceholderMapping(contexto), contexto);
}

function montarSessao(valores: Record<string, string>, contexto: ExportacaoContext): SessaoPlaceholders {
  const mapa = resolverValores(valores, contexto);
  return {
    mapa,
    aplicarEmHtml: (html, fixos) => aplicarMapaExportacao(html, mapa, contexto, fixos),
    comValores: substituicoes => montarSessao({ ...valores, ...substituicoes }, contexto),
  };
}
