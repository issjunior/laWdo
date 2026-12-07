import type { MapaPlaceholdersResolvidos, ValorPlaceholderResolvido } from '@/lib/exportacao-placeholders';
import { criarConsultaPlaceholder, obterDefinicao } from '@shared/placeholders/registro';
import { extrairReferencias, lerReferencia } from '@shared/placeholders/referencia';

export interface MetadadoPlaceholderIndice {
  chave: string;
  descricao?: string | null;
}

export interface TabelaIndicePlaceholder {
  linhas: CelulaIndicePlaceholder[][];
}

export type AlinhamentoCelulaIndice = 'left' | 'center' | 'right' | 'justify';

interface CelulaIndicePlaceholder {
  valor: string;
  alinhamento: AlinhamentoCelulaIndice;
}

export interface ItemIndicePlaceholder {
  chave: string;
  campoFormulario: string;
  valor: string;
  preenchido: boolean;
  tabela?: TabelaIndicePlaceholder;
}

export function obterCampoFormulario(chave: string, metadados: MetadadoPlaceholderIndice[]): string {
  const rotulo = obterDefinicao(chave)?.rotulo;
  if (rotulo) {
    const arma = chave.match(/_arma_(\d+)_/)?.[1];
    return arma ? `${rotulo} · Arma ${arma}` : rotulo;
  }
  return metadados.find(placeholder => placeholder.chave === chave)?.descricao || 'Campo não identificado';
}

function normalizarTexto(valor: string | null | undefined): string {
  return (valor || '').replace(/\s+/g, ' ').trim();
}

function obterAlinhamentoCelula(celula: HTMLElement): AlinhamentoCelulaIndice {
  let elemento: HTMLElement | null = celula;
  while (elemento) {
    const alinhamento = (elemento.style.textAlign || elemento.getAttribute('align') || '').toLowerCase();
    if (alinhamento === 'center' || alinhamento === 'right' || alinhamento === 'justify' || alinhamento === 'left') {
      return alinhamento;
    }
    elemento = elemento.parentElement;
  }
  return 'left';
}

function extrairTabela(html: string): TabelaIndicePlaceholder | undefined {
  try {
    const tabela = new DOMParser().parseFromString(html, 'text/html').querySelector('table');
    if (!tabela) return undefined;

    const linhas = Array.from(tabela.querySelectorAll('tr'))
      .map(linha => Array.from(linha.querySelectorAll<HTMLTableCellElement>(':scope > th, :scope > td'))
        .map(celula => ({
          valor: normalizarTexto(celula.textContent),
          alinhamento: obterAlinhamentoCelula(celula),
        })))
      .filter(linha => linha.length > 0);

    return linhas.length > 0 ? { linhas } : undefined;
  } catch {
    return undefined;
  }
}

function textoDoHtml(html: string): string {
  try {
    return normalizarTexto(new DOMParser().parseFromString(html, 'text/html').body.textContent);
  } catch {
    return normalizarTexto(html);
  }
}

function obterValor(
  chave: string,
  valores: MapaPlaceholdersResolvidos,
  metadados: MetadadoPlaceholderIndice[],
  tabelaPersonalizada?: string,
): ItemIndicePlaceholder {
  const campoFormulario = obterCampoFormulario(chave, metadados);
  if (tabelaPersonalizada) {
    const tabela = extrairTabela(tabelaPersonalizada);
    return {
      chave,
      campoFormulario,
      valor: tabela ? '' : textoDoHtml(tabelaPersonalizada),
      preenchido: Boolean(tabela || textoDoHtml(tabelaPersonalizada)),
      tabela,
    };
  }

  const resolvido: ValorPlaceholderResolvido | undefined = criarConsultaPlaceholder(valores)(chave);
  if (!resolvido?.preenchido) return { chave, campoFormulario, valor: '', preenchido: false };

  const tabela = resolvido.formato === 'html' ? extrairTabela(resolvido.valor) : undefined;
  return {
    chave,
    campoFormulario,
    valor: tabela ? '' : (resolvido.formato === 'texto' ? resolvido.valor : textoDoHtml(resolvido.valor)),
    preenchido: true,
    tabela,
  };
}

export function extrairIndicePlaceholders(
  conteudosHtml: string[],
  valores: MapaPlaceholdersResolvidos,
  metadados: MetadadoPlaceholderIndice[] = [],
): ItemIndicePlaceholder[] {
  const itens: ItemIndicePlaceholder[] = [];
  const chavesEncontradas = new Set<string>();

  const adicionar = (chave: string, tabelaPersonalizada?: string) => {
    if (!chave || chavesEncontradas.has(chave)) return;
    chavesEncontradas.add(chave);
    itens.push(obterValor(chave, valores, metadados, tabelaPersonalizada));
  };

  for (const html of conteudosHtml) {
    try {
      const documento = new DOMParser().parseFromString(html, 'text/html');
      documento.querySelectorAll('script, style, [data-placeholder-preview="true"]').forEach(elemento => elemento.remove());

      const tabelasPersonalizadas = new Map<string, string>();
      documento.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada="true"]').forEach(tabela => {
        const identificador = tabela.getAttribute('data-placeholder-tabela-personalizada-id');
        if (identificador) tabelasPersonalizadas.set(identificador, tabela.innerHTML);
      });

      documento.querySelectorAll<HTMLElement>('[data-placeholder]').forEach(ancora => {
        const chave = lerReferencia(ancora.getAttribute('data-placeholder'));
        const identificador = ancora.getAttribute('data-placeholder-tabela-personalizada-id');
        adicionar(chave || '', identificador ? tabelasPersonalizadas.get(identificador) : undefined);
      });

      const texto = documento.body.textContent || '';
      extrairReferencias(texto).forEach(chave => adicionar(chave));
    } catch {
      extrairReferencias(html).forEach(chave => adicionar(chave));
    }
  }

  return itens;
}
