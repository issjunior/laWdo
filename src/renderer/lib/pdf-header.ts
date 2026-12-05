import { lerApresentacaoLaudo } from '@shared/configuracoes/apresentacao-laudo';
import { carregarApresentacaoPadrao, montarFechamentoHtml } from './apresentacao-laudo';
import { criarSessaoPlaceholders, type SessaoPlaceholders } from './placeholders/sessao';
import { criarCampoReservado, valorComoHtml } from '@shared/placeholders/valores';
import { escaparHtml } from '@shared/placeholders/escape';
import { criarConsultaPlaceholder, obterDefinicao } from '@shared/placeholders/registro';
import { lerReferencia, substituirReferencias } from '@shared/placeholders/referencia';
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

const SPAN_PLACEHOLDER_RE = /<span\b[^>]*\bdata-placeholder="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi;

function stripDataPlaceholderSpans(html: string): string {
  return html.replace(SPAN_PLACEHOLDER_RE, (span, referencia: string) => lerReferencia(referencia) ? referencia : span);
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

  const consultar = criarConsultaPlaceholder(replacements);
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
  /** Sessão da operação, compartilhada com o corpo. Sem ela, só o número da REP é conhecido. */
  sessao?: SessaoPlaceholders;
}

/**
 * Loads header configurations from DB and builds the complete PDF header config.
 * Centralizes the DB loading + template building logic that was duplicated across pages.
 */
export async function buildPdfHeaderConfig(opts: PdfHeaderOptions = {}): Promise<PdfHeaderConfig> {
  try {
    const apresentacao = opts.usarCopiaLaudo ? lerApresentacaoLaudo(opts.apresentacaoJson) : await carregarApresentacaoPadrao();
    const sessao = opts.sessao ?? criarSessaoPlaceholders({ repData: { numero: opts.numeroRepFallback ?? '' } });
    const { cabecalho, perito } = apresentacao;
    // Com o perito gravado no laudo, nada é completado pelo da sessão: dado ausente fica pendente.
    const consultarPerito = criarConsultaPlaceholder(perito);
    const chavesPerito = Object.keys(sessao.mapa).filter(chave => obterDefinicao(chave)?.categoriaId === 'cat-perito');
    const ausentes = opts.usarCopiaLaudo ? chavesPerito.filter(chave => consultarPerito(chave) === undefined) : [];
    const sessaoApresentacao = opts.usarCopiaLaudo
      ? sessao.comValores(Object.fromEntries(chavesPerito.map(chave => [chave, consultarPerito(chave) ?? ''])))
      : sessao;
    const textos: Record<string, string> = { ...opts.extraReplacements, ...perito };
    // O dado gravado só com a chave antiga também vale para a canônica.
    for (const chave of chavesPerito) {
      const gravado = consultarPerito(chave);
      if (gravado !== undefined) textos[chave] = gravado;
    }
    if (opts.numeroRepFallback) textos.numero_rep = opts.numeroRepFallback;
    const replacements = Object.fromEntries([
      ...Object.entries(sessaoApresentacao.mapa).map(([chave, resolvido]) => [chave, valorComoHtml(resolvido)]),
      ...ausentes.map(chave => [chave, criarCampoReservado()]),
      ...Object.entries(textos).map(([chave, valor]) => [chave, escaparHtml(valor)]),
    ]);
    // Cabeçalho e fechamento usam o perito gravado no laudo; o corpo, o da sessão.
    // `pagina` e `totalPaginas` ficam com o Chromium.
    return {
      // `replacements` já dá precedência ao perito do laudo.
      headerTemplate: buildHeaderTemplate(cabecalho.todasPaginasHabilitadas ? cabecalho.todasPaginas : '', replacements).html,
      cabecalhoPrimeiraPagina: sessaoApresentacao.aplicarEmHtml(cabecalho.primeiraPaginaHabilitada ? cabecalho.primeiraPagina : '', perito),
      fechamentoHtml: montarFechamentoHtml(apresentacao.fechamento, perito, sessaoApresentacao),
    };
  } catch (erro: unknown) {
    if (opts.estrito) throw new ErroCabecalhoPdf();
    throw erro;
  }
}
