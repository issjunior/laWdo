export const ENQUADRAMENTOS_PARES_FIGURAS = ['conter-3x2', 'conter-4x3', 'conter-1x1'] as const;

export type EnquadramentoParFiguras = typeof ENQUADRAMENTOS_PARES_FIGURAS[number];

export const ALTURA_MINIMA_PAR_FIGURAS = 67;
export const ALTURA_MAXIMA_PAR_FIGURAS = 150;
export const ALTURA_MAXIMA_LINHA_INTEIRA = 125;
export const AJUSTE_VISUAL_MINIMO_ALTURA_PAR = 0;
export const AJUSTE_VISUAL_MAXIMO_ALTURA_PAR = 100;
export const PASSO_AJUSTE_VISUAL_ALTURA_PAR = 5;
export const AJUSTE_VISUAL_PADRAO_ALTURA_PAR = 0;
export const ALTURA_PADRAO_PAR_FIGURAS = 67;

export const ENQUADRAMENTO_PADRAO_PAR_FIGURAS: EnquadramentoParFiguras = 'conter-3x2';

export const PROPORCOES_ENQUADRAMENTO_PAR: Record<EnquadramentoParFiguras, number> = {
  'conter-3x2': 3 / 2,
  'conter-4x3': 4 / 3,
  'conter-1x1': 1,
};

export const ROTULOS_ENQUADRAMENTO_PAR: Record<EnquadramentoParFiguras, string> = {
  'conter-3x2': '3:2',
  'conter-4x3': '4:3',
  'conter-1x1': '1:1',
};

export const ALTURAS_ENQUADRAMENTO_LEGADO: Record<EnquadramentoParFiguras, number> = {
  'conter-3x2': 67,
  'conter-4x3': 75,
  'conter-1x1': 100,
};

export const AJUSTES_VISUAIS_PAR_FIGURAS = ['preencher', 'conter'] as const;
export type AjusteVisualParFiguras = typeof AJUSTES_VISUAIS_PAR_FIGURAS[number];
export const AJUSTE_VISUAL_PADRAO_PAR_FIGURAS: AjusteVisualParFiguras = 'conter';

export function ajusteVisualParFigurasValido(valor: unknown): valor is AjusteVisualParFiguras {
  return typeof valor === 'string' && AJUSTES_VISUAIS_PAR_FIGURAS.includes(valor as AjusteVisualParFiguras);
}

export function normalizarAjusteVisualParFiguras(valor: unknown): AjusteVisualParFiguras {
  return ajusteVisualParFigurasValido(valor) ? valor : AJUSTE_VISUAL_PADRAO_PAR_FIGURAS;
}

export function enquadramentoParFigurasValido(valor: unknown): valor is EnquadramentoParFiguras {
  return typeof valor === 'string' && ENQUADRAMENTOS_PARES_FIGURAS.includes(valor as EnquadramentoParFiguras);
}

export function alturaParFigurasValida(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor)
    && valor >= ALTURA_MINIMA_PAR_FIGURAS && valor <= ALTURA_MAXIMA_PAR_FIGURAS;
}

export function normalizarAlturaParFiguras(valor: unknown): number {
  const numero = typeof valor === 'string' && valor.trim() ? Number(valor) : valor;
  return alturaParFigurasValida(numero) ? numero : ALTURA_PADRAO_PAR_FIGURAS;
}

export function alturaEnquadramentoLegado(valor: unknown): number | undefined {
  return enquadramentoParFigurasValido(valor) ? ALTURAS_ENQUADRAMENTO_LEGADO[valor] : undefined;
}

export function proporcaoPorAlturaParFiguras(alturaPercentual: number): number {
  return 100 / normalizarAlturaParFiguras(alturaPercentual);
}

/** Altura máxima da linha: a figura em largura máxima é menor para caber na folha com a legenda. */
export function alturaMaximaLinhaFiguras(linhaInteira = false): number {
  return linhaInteira ? ALTURA_MAXIMA_LINHA_INTEIRA : ALTURA_MAXIMA_PAR_FIGURAS;
}

export function alturaParPorAjusteVisual(ajusteVisual: number, linhaInteira = false): number {
  const ajuste = Math.min(AJUSTE_VISUAL_MAXIMO_ALTURA_PAR, Math.max(AJUSTE_VISUAL_MINIMO_ALTURA_PAR, ajusteVisual));
  return Math.round(ALTURA_MINIMA_PAR_FIGURAS
    + ((alturaMaximaLinhaFiguras(linhaInteira) - ALTURA_MINIMA_PAR_FIGURAS) * ajuste / AJUSTE_VISUAL_MAXIMO_ALTURA_PAR));
}

export function ajusteVisualPorAlturaPar(alturaPercentual: number, linhaInteira = false): number {
  const maxima = alturaMaximaLinhaFiguras(linhaInteira);
  const altura = Math.min(maxima, normalizarAlturaParFiguras(alturaPercentual));
  const ajuste = ((altura - ALTURA_MINIMA_PAR_FIGURAS) * AJUSTE_VISUAL_MAXIMO_ALTURA_PAR)
    / (maxima - ALTURA_MINIMA_PAR_FIGURAS);
  return Math.round(ajuste / PASSO_AJUSTE_VISUAL_ALTURA_PAR) * PASSO_AJUSTE_VISUAL_ALTURA_PAR;
}

/** Marca a tabela que mantém linhas de figuras em quadro (pares ou figuras únicas dimensionadas). */
export const ATRIBUTO_LAYOUT_PARES_FIGURAS = 'data-layout-pares-figuras';

/** Marca a linha com uma única figura: `metade` repete o tamanho de um par; `inteira` ocupa a largura. */
export const ATRIBUTO_FIGURA_LINHA = 'data-figura-linha';
export const TAMANHOS_FIGURA_LINHA = ['metade', 'inteira'] as const;
export type TamanhoFiguraLinha = typeof TAMANHOS_FIGURA_LINHA[number];

export function tamanhoFiguraLinhaValido(valor: unknown): valor is TamanhoFiguraLinha {
  return typeof valor === 'string' && TAMANHOS_FIGURA_LINHA.includes(valor as TamanhoFiguraLinha);
}
