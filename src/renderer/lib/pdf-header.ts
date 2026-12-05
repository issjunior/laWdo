import { lerApresentacaoLaudo } from '@shared/configuracoes/apresentacao-laudo';
import { carregarApresentacaoPadrao, montarFechamentoHtml, resolverDadosPerito } from './apresentacao-laudo';
import { construirMapaPlaceholdersResolvidos, resolverPlaceholdersExportacao, type ExportacaoContext } from './exportacao-placeholders';
import { valorComoHtml } from './placeholders/aplicacao';
import { escaparHtml } from '@shared/placeholders/escape';
import { obterDefinicao } from '@shared/placeholders/registro';
import { criarConsultaPorChave, substituirReferencias } from '@shared/placeholders/referencia';
import type { FalhaPdf } from '@shared/types/pdf.types';
import { normalizarRotuloCabecalho } from '@shared/configuracoes/cabecalhos-padrao';

export class ErroCabecalhoPdf extends Error {
  readonly falhaPdf: FalhaPdf = {
    codigo: 'CABECALHO_INDISPONIVEL',
    etapa: 'carregamento',
    tentarNovamente: true,
    origem: 'cabecalho',
  };
  constructor() {
    super('Não foi possível ler a configuração do cabeçalho do PDF.');
  }
}

const DATA_PLACEHOLDER_SPAN_RE = /<span\b[^>]*\bdata-placeholder="\{\{([^}]+)\}\}"[^>]*>[\s\S]*?<\/span>/gi;

function stripDataPlaceholderSpans(html: string): string {
  return html.replace(DATA_PLACEHOLDER_SPAN_RE, '{{$1}}');
}

function detectAlignment(html: string): string {
  const match = html.match(/text-align:\s*(right|center|left)/i);
  if (!match || match[1].toLowerCase() === 'left') return 'flex-start';
  if (match[1].toLowerCase() === 'center') return 'center';
  return 'flex-end';
}

/**
 * Converts user-authored HTML into Chromium's headerTemplate format.
 * - Strips TinyMCE's data-placeholder spans, extracting {{chave}} from attributes
 * - Replaces {{pagina}} / {{totalPaginas}} with Chromium's page number spans
 * - Replaces other placeholders using the provided replacements map
 * - Detects text-align from TinyMCE and returns appropriate flex alignment
 */
export function buildHeaderTemplate(templateHtml: string, replacements: Record<string, string> = {}): { html: string; align: string } {
  if (!templateHtml) return { html: '', align: 'flex-start' };

  const consultar = criarConsultaPorChave(replacements);
  const html = substituirReferencias(stripDataPlaceholderSpans(normalizarRotuloCabecalho(templateHtml)), (chave, original) => {
    const definicao = obterDefinicao(chave);
    if (definicao?.origem === 'pdf') {
      return `<span class="${definicao.chave === 'pagina' ? 'pageNumber' : 'totalPages'}"></span>`;
    }
    return consultar(chave) ?? original;
  });

  const align = detectAlignment(html);

  return { html: `{{ALIGN:${align}}}${html}`, align };
}

export interface PdfHeaderConfig {
  headerTemplate: string;
  cabecalhoPrimeiraPagina: string;
  fechamentoHtml: string;
}

export function montarCabecalhoPrimeiraPagina(html: string): string {
  return html ? `<div class="cabecalho" style="padding-bottom:24px;margin-bottom:0;">${html}</div>` : '';
}

export interface PdfHeaderOptions {
  numeroRepFallback?: string;
  extraReplacements?: Record<string, string>;
  estrito?: boolean;
  apresentacaoJson?: unknown;
  usarCopiaLaudo?: boolean;
  contexto?: ExportacaoContext;
}

/**
 * Loads header configurations from DB and builds the complete PDF header config.
 * Centralizes the DB loading + template building logic that was duplicated across pages.
 */
export async function buildPdfHeaderConfig(opts: PdfHeaderOptions = {}): Promise<PdfHeaderConfig> {
  try {
    const apresentacao = opts.usarCopiaLaudo ? lerApresentacaoLaudo(opts.apresentacaoJson) : await carregarApresentacaoPadrao();
    const contexto: ExportacaoContext = opts.contexto ?? { repData: { numero: opts.numeroRepFallback ?? '' } };
    const textos: Record<string, string> = { ...opts.extraReplacements, ...apresentacao.perito };
    if (opts.numeroRepFallback) textos.numero_rep = opts.numeroRepFallback;
    const replacements = Object.fromEntries([
      ...Object.entries(construirMapaPlaceholdersResolvidos(contexto)).map(([chave, resolvido]) => [chave, valorComoHtml(resolvido)]),
      ...Object.entries(textos).map(([chave, valor]) => [chave, escaparHtml(valor)]),
    ]);
    const primeiraPagina = apresentacao.cabecalho.primeiraPaginaHabilitada ? resolverDadosPerito(apresentacao.cabecalho.primeiraPagina, apresentacao.perito) : '';
    const todasPaginas = apresentacao.cabecalho.todasPaginasHabilitadas ? resolverDadosPerito(apresentacao.cabecalho.todasPaginas, apresentacao.perito) : '';
    return {
      headerTemplate: buildHeaderTemplate(todasPaginas, replacements).html,
      cabecalhoPrimeiraPagina: resolverPlaceholdersExportacao(primeiraPagina, contexto),
      fechamentoHtml: resolverPlaceholdersExportacao(montarFechamentoHtml(apresentacao.fechamento, apresentacao.perito), contexto),
    };
  } catch (erro: unknown) {
    if (opts.estrito) throw new ErroCabecalhoPdf();
    throw erro;
  }
}
