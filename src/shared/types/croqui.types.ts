export type OrientacaoCroqui = 'paisagem' | 'retrato';

export interface PontoCroqui {
  x: number;
  y: number;
}

export type SuperficiePistaCroqui = 'asfalto' | 'terra';
export type SuperficieCroqui = SuperficiePistaCroqui | 'calcada' | 'vegetacao';
export type EstiloEixoCroqui = 'seccionada' | 'continua' | 'dupla' | 'nenhuma';
export type EstiloDivisoriaCroqui = 'seccionada' | 'continua' | 'nenhuma';

/** Características comuns a um trecho de via e a um braço de cruzamento. Larguras zeradas omitem o item. */
export interface PerfilViaCroqui {
  superficie: SuperficiePistaCroqui;
  acostamentoEsquerda: number;
  acostamentoDireita: number;
  canteiro: number;
  meioFioEsquerda: boolean;
  meioFioDireita: boolean;
  pintura: { eixo: EstiloEixoCroqui; divisorias: EstiloDivisoriaCroqui; bordas: boolean };
}

/** Esquerda e direita são relativas ao sentido do eixo; na mão dupla, a direita segue esse sentido. */
export interface FaixasCroqui {
  faixasEsquerda: number;
  faixasDireita: number;
  larguraFaixa: number;
}

/**
 * Configuração que passa a valer ao longo do eixo (0 a 1). A transição a partir da seção anterior
 * começa em `posicao` e se completa em `fim`; a primeira seção tem ambos em zero.
 */
export interface SecaoViaCroqui extends FaixasCroqui {
  posicao: number;
  fim: number;
}

export interface ViaCroqui extends PerfilViaCroqui {
  id: string;
  tipo: 'via';
  /** `meio` é o ponto por onde a curva passa na metade do eixo. */
  eixo: { inicio: PontoCroqui; meio: PontoCroqui; fim: PontoCroqui };
  secoes: SecaoViaCroqui[];
}

/** Braço reto que sai do centro; o sentido do eixo é do centro para a ponta. */
export interface BracoCroqui extends PerfilViaCroqui, FaixasCroqui {
  angulo: number;
  comprimento: number;
}

/** Três braços formam um T e quatro um cruzamento; os dois primeiros são a via principal. */
export interface CruzamentoCroqui {
  id: string;
  tipo: 'cruzamento';
  x: number;
  y: number;
  bracos: BracoCroqui[];
}

export interface AreaCroqui {
  id: string;
  tipo: 'area';
  superficie: SuperficieCroqui;
  pontos: PontoCroqui[];
}

export type TipoElementoCroqui = 'automovel' | 'poste';

export interface ElementoCroqui {
  id: string;
  tipo: TipoElementoCroqui;
  x: number;
  y: number;
  rotacao: number;
  comprimento: number;
  largura: number;
  cor: string;
  rotulo: string;
}

export type ExtremidadeCota =
  | { tipo: 'livre'; x: number; y: number }
  | { tipo: 'ancora'; objetoId: string; ancora: string };

export interface CotaCroqui {
  id: string;
  tipo: 'cota';
  inicio: ExtremidadeCota;
  fim: ExtremidadeCota;
  /** Medida digitada pelo perito; o comprimento desenhado não a determina. */
  texto: string;
}

export type ObjetoCroqui = ViaCroqui | CruzamentoCroqui | AreaCroqui | ElementoCroqui | CotaCroqui;

export interface DocumentoCroqui {
  formato: 'lawdo-croqui';
  versao: 1;
  id: string;
  enquadramento: OrientacaoCroqui;
  objetos: ObjetoCroqui[];
}

export interface RespostaArquivoCroqui {
  success: boolean;
  canceled?: boolean;
  error?: string;
  nomeArquivo?: string;
}

export interface RespostaAberturaCroqui extends RespostaArquivoCroqui {
  documento?: DocumentoCroqui;
}

export interface ApiCroqui {
  abrir: () => Promise<RespostaAberturaCroqui>;
  salvar: (documento: DocumentoCroqui, salvarComo: boolean) => Promise<RespostaArquivoCroqui>;
  exportarPng: (imagem: Uint8Array, enquadramento: OrientacaoCroqui) => Promise<RespostaArquivoCroqui>;
  exportarPdf: (imagem: Uint8Array, enquadramento: OrientacaoCroqui) => Promise<RespostaArquivoCroqui>;
}
