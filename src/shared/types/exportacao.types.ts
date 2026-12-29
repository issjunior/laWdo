import type { AjusteVisualParFiguras, EnquadramentoParFiguras } from '../figura/enquadramento.js';

export type AlinhamentoDocumento = 'left' | 'center' | 'right' | 'justify';

export interface EstiloTextoExportacao {
  negrito?: boolean; italico?: boolean; sublinhado?: boolean; tachado?: boolean;
  subscrito?: boolean; sobrescrito?: boolean; fonte?: string; tamanhoPt?: number;
  cor?: string; realce?: string; link?: string;
}

export interface TrechoExportacao { texto: string; estilo?: EstiloTextoExportacao; quebraLinha?: boolean; }
export interface ParagrafoExportacao {
  tipo: 'paragrafo'; trechos: TrechoExportacao[]; alinhamento?: AlinhamentoDocumento;
  nivelTitulo?: number; recuoEsquerdoPt?: number; recuoDireitoPt?: number;
  recuoPrimeiraLinhaPt?: number; espacamentoAntesPt?: number; espacamentoDepoisPt?: number;
  espacamentoLinha?: number; citacao?: boolean; preFormatado?: boolean;
}
export interface ListaExportacao { tipo: 'lista'; ordenada: boolean; nivel: number; itens: ParagrafoExportacao[]; }
export interface CelulaTabelaExportacao { paragrafos: ParagrafoExportacao[]; blocos?: BlocoExportacao[]; colspan?: number; rowspan?: number; larguraPercentual?: number; corFundo?: string; margemInternaPx?: number; }
export interface TabelaExportacao { tipo: 'tabela'; linhas: CelulaTabelaExportacao[][]; largurasPercentuais?: number[]; }
export interface FiguraExportacao { tipo: 'figura'; base64: string; formato: string; larguraPx?: number; alturaPx?: number; alturaParPercentual?: number; enquadramento?: EnquadramentoParFiguras; ajusteVisualPar?: AjusteVisualParFiguras; linhaInteira?: boolean; alinhamento?: AlinhamentoDocumento; legenda?: ParagrafoExportacao; notaTratamento?: ParagrafoExportacao; }
export interface LinhaHorizontalExportacao { tipo: 'linha-horizontal'; }
export interface QuebraPaginaExportacao { tipo: 'quebra-pagina'; }
export type BlocoExportacao = ParagrafoExportacao | ListaExportacao | TabelaExportacao | FiguraExportacao | LinhaHorizontalExportacao | QuebraPaginaExportacao;
export interface SecaoExportacao { titulo?: ParagrafoExportacao; blocos: BlocoExportacao[]; }
export interface CabecalhoExportacao { logoBase64?: string; texto?: string; alinhamento?: AlinhamentoDocumento; }
export interface MargensExportacao { top: number; right: number; bottom: number; left: number; }
export interface DocumentoExportacao { versao: 1; fontePadrao: string; tamanhoPadraoPt: number; secoes: SecaoExportacao[]; fechamento?: { blocos: BlocoExportacao[]; espacamentoAntesPt: number }; cabecalho?: CabecalhoExportacao; margens?: MargensExportacao; }
