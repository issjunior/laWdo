import { limparConteudoInterativo } from './conteudo-interativo-limpeza';
import { lerUsuarioSessao } from '@/lib/usuario-sessao';
import { normalizarCodigoPlaceholders } from '@/lib/utils';
import { normalizarApresentacaoTabelas } from '@/lib/tabelas-apresentacao';
import { ajustarTabelasBalistica } from '@/lib/tabelas-balistica-layout';
import { limparInteracaoCamposB601 } from '@/lib/b601-campos-projetil';
import { limparInteracaoColetaB601 } from '@/lib/b601-coleta';
import { ajustarLayoutTabelas, aplicarMapaNoDocumento } from '@/lib/placeholders/aplicacao';
import { criarConsultaPlaceholder, obterDefinicao } from '@shared/placeholders/registro';
import { substituirReferencias } from '@shared/placeholders/referencia';
import { lerValoresCadastrados, montarValores, resolverValores } from '@shared/placeholders/resolvedor';
import { criarCampoReservado, valorComoHtml } from '@shared/placeholders/valores';
import type { ContextoPlaceholders, MapaPlaceholdersResolvidos, PeritoPlaceholders } from '@shared/placeholders/tipos';

export type { MapaPlaceholdersResolvidos, ValorPlaceholderResolvido } from '@shared/placeholders/tipos';

/** Contexto de uma operação. Sem `perito`, vale o usuário da sessão. */
export interface ExportacaoContext extends ContextoPlaceholders {
  larguraUtilTabelasCm?: number;
}

function lerPeritoSessao(): PeritoPlaceholders | null {
  const parsed = lerUsuarioSessao();
  if (!parsed) return null;
  return {
    nome: typeof parsed.nome === 'string' ? parsed.nome : undefined,
    cargo: typeof parsed.cargo === 'string' ? parsed.cargo : undefined,
    especialidade: typeof parsed.especialidade === 'string' ? parsed.especialidade : undefined,
    lotacao: typeof parsed.lotacao === 'string' ? parsed.lotacao : undefined,
    matricula: typeof parsed.matricula === 'string' ? parsed.matricula : undefined,
    forma_tratamento: parsed.forma_tratamento,
  };
}

export function buildPlaceholderMapping(ctx: ExportacaoContext): Record<string, string> {
  const valores = montarValores({ ...ctx, perito: ctx.perito === undefined ? lerPeritoSessao() : ctx.perito });
  ajustarLayoutTabelas(valores, lerValoresCadastrados(ctx), ctx.larguraUtilTabelasCm);
  return valores;
}

export function construirMapaPlaceholdersResolvidos(ctx: ExportacaoContext): MapaPlaceholdersResolvidos {
  return resolverValores(buildPlaceholderMapping(ctx), ctx);
}

function paragrafoContemSomentePlaceholder(paragrafo: HTMLParagraphElement, placeholder: Element): boolean {
  return Array.from(paragrafo.childNodes).every(no => (
    no === placeholder || (no.nodeType === 3 && !no.textContent?.trim())
  ));
}

function removerAncorasTabelasPersonalizadas(doc: Document): void {
  doc.querySelectorAll('[data-acao-tabela-placeholder]').forEach(acao => acao.remove());
  doc.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada="true"]').forEach(tabela => {
    const identificador = tabela.getAttribute('data-placeholder-tabela-personalizada-id');
    if (identificador) {
      const ancora = Array.from(doc.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada-id]'))
        .find(elemento => elemento !== tabela && elemento.getAttribute('data-placeholder-tabela-personalizada-id') === identificador);
      if (ancora) {
        const pai = ancora.parentElement;
        if (pai instanceof HTMLParagraphElement && paragrafoContemSomentePlaceholder(pai, ancora)) pai.remove();
        else ancora.remove();
      }
    }
    tabela.removeAttribute('data-placeholder-tabela-personalizada');
    tabela.removeAttribute('data-placeholder-tabela-personalizada-id');
    tabela.classList.remove('placeholder-tabela-personalizada');
    tabela.querySelectorAll<HTMLElement>('[contenteditable]').forEach(celula => celula.removeAttribute('contenteditable'));
  });
}

export function limparIndicadoresCondicionais(html: string): string {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  limparInteracaoCamposB601(documento.body);
  limparInteracaoColetaB601(documento.body);
  documento.querySelectorAll('[data-b601-referencias]').forEach(elemento => elemento.removeAttribute('data-b601-referencias'));
  documento.querySelectorAll('[data-b601-sinab="opcional"]:not(:has([data-b601-sinab-texto]))').forEach(elemento => elemento.remove());
  documento.querySelectorAll('[data-acao-suprimir-bloco="true"], [data-controles-bloco-condicional="true"], [data-acao-bloco-condicional]').forEach(elemento => elemento.remove());
  documento.querySelectorAll<HTMLElement>('.cond-bloco[data-cond-bloco]').forEach(bloco => {
    bloco.removeAttribute('data-cond-em-edicao');
    bloco.removeAttribute('contenteditable');
  });

  let result = documento.body.innerHTML.replace(
    /<[^>]+\bdata-acao-suprimir-bloco="true"[^>]*>[\s\S]*?<\/[^>]+>/gi,
    '',
  ).replace(
    /<p[^>]*data-cond-label="true"[^>]*>\[Condicional:\s*([^\]]+)\]<\/p>/gi,
    '<h3>$1</h3>'
  );
  result = result.replace(
    /<div[^>]*\bdata-cond-bloco="[^"]*"[^>]*>/gi,
    (match) => match.replace(/\s*(?:style|data-cond-em-edicao|contenteditable)="[^"]*"/gi, '')
  );
  return result;
}

/** Aplica um mapa já montado. `fixos` são os dados do perito gravados no laudo. */
export function aplicarMapaExportacao(
  html: string,
  mapa: MapaPlaceholdersResolvidos,
  ctx: ExportacaoContext,
  fixos?: Record<string, string>,
): string {
  // Os aliases das chaves presentes também são reconhecidos no conteúdo salvo.
  const chaves = Object.keys(mapa).flatMap(chave => [chave, ...obterDefinicao(chave)?.aliases ?? []]);

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    normalizarCodigoPlaceholders(doc.body, chaves);
    if (/^B-?60[12]$/i.test(ctx.tipoExameCodigo || '') || chaves.some(chave => /^b60[12]_tabela_/.test(chave))) {
      doc.querySelectorAll<HTMLTableElement>('table:has([data-placeholder-celula-fixa])').forEach(tabela => {
        if (!tabela.querySelector('figure')) tabela.setAttribute('data-tabela-laudo', 'balistica');
      });
    }
    limparConteudoInterativo(doc.body);
    normalizarApresentacaoTabelas(doc.body);
    doc.querySelectorAll('[data-placeholder-preview="true"], [data-cond-suprimido="true"], [data-acao-suprimir-bloco="true"], [data-controles-bloco-condicional="true"], [data-acao-bloco-condicional]').forEach(elemento => elemento.remove());
    doc.querySelectorAll<HTMLElement>('.cond-bloco[data-cond-bloco]').forEach(bloco => {
      bloco.removeAttribute('data-cond-em-edicao');
      bloco.removeAttribute('contenteditable');
    });
    removerAncorasTabelasPersonalizadas(doc);
    doc.querySelectorAll<HTMLElement>('[data-placeholder-personalizado-livre="true"]').forEach(campo => {
      campo.classList.remove('placeholder-personalizado');
      campo.removeAttribute('data-placeholder-personalizado-livre');
      campo.removeAttribute('data-placeholder-personalizado-html');
      campo.removeAttribute('aria-label');
    });
    aplicarMapaNoDocumento(doc, mapa, fixos);
    const resultado = doc.body.innerHTML;

    doc.body.innerHTML = limparIndicadoresCondicionais(preencherBlocosPericiaisVazios(resultado));
    ajustarTabelasBalistica(doc.body, ctx.larguraUtilTabelasCm, true);
    return doc.body.innerHTML;
  } catch {
    const consultar = criarConsultaPlaceholder(mapa);
    const resultado = substituirReferencias(html, (chave, original) => {
      const resolvido = consultar(chave);
      if (!resolvido) return original;
      return resolvido.valor.trim() ? valorComoHtml(resolvido) : criarCampoReservado();
    });
    return limparIndicadoresCondicionais(preencherBlocosPericiaisVazios(resultado));
  }
}

/** Monta o mapa e aplica uma única vez; quem aplica várias usa `criarSessaoPlaceholders`. */
export function resolverPlaceholdersExportacao(html: string, ctx: ExportacaoContext, fixos?: Record<string, string>): string {
  return aplicarMapaExportacao(html, construirMapaPlaceholdersResolvidos(ctx), ctx, fixos);
}

function preencherBlocosPericiaisVazios(html: string): string {
  return html.replace(
    /(<div\b[^>]*\bdata-bloco-pericial="[^"]+"[^>]*>)\s*(?:<p>(?:&nbsp;|\s)*<\/p>)?\s*(<\/div>)/gi,
    `$1<p>${criarCampoReservado()}</p>$2`,
  );
}
