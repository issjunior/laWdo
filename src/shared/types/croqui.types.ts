import type { TipoElementoCroqui } from '../croqui/catalogo.js';

export type { TipoElementoCroqui };

export type OrientacaoCroqui = 'paisagem' | 'retrato';

export interface PontoCroqui {
  x: number;
  y: number;
}

/** O objeto travado pode ser selecionado, mas não se move nem é apagado. */
export interface BaseObjetoCroqui {
  id: string;
  bloqueado?: boolean;
}

export type VistaVeiculoCroqui = 'cima' | 'tombado-direita' | 'tombado-esquerda';
export type PosicaoVeiculoCroqui = 'anterior' | 'impacto' | 'repouso';
export type TracoCroqui = 'cheio' | 'tracejado' | 'pontilhado' | 'traco-ponto';
export type PontaCroqui = 'nenhuma' | 'seta' | 'bola' | 'traco';

/** Aparência de medições e linhas; o que estiver ausente segue o padrão do tipo. */
export interface EstiloLinhaCroqui {
  traco?: TracoCroqui;
  inicio?: PontaCroqui;
  fim?: PontaCroqui;
  espessura?: number;
  cor?: string;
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
  /** Largura da faixa de mata além da borda; zero a omite. */
  vegetacaoEsquerda: number;
  vegetacaoDireita: number;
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

export interface ViaCroqui extends PerfilViaCroqui, BaseObjetoCroqui {
  tipo: 'via';
  /** `meio` é o ponto por onde a curva passa na metade do eixo. */
  eixo: EixoCroqui;
  secoes: SecaoViaCroqui[];
}

/** Braço reto que sai do centro; o sentido do eixo é do centro para a ponta. */
export interface BracoCroqui extends PerfilViaCroqui, FaixasCroqui {
  angulo: number;
  comprimento: number;
}

/** Anel em torno do centro, com a ilha no meio. */
export interface RotatoriaCroqui {
  raioIlha: number;
  faixas: number;
  larguraFaixa: number;
}

/** Três braços formam um T e quatro um cruzamento; os dois primeiros são a via principal. */
export interface CruzamentoCroqui extends BaseObjetoCroqui {
  tipo: 'cruzamento';
  x: number;
  y: number;
  bracos: BracoCroqui[];
  /** Presente nas rotatórias, cujos acessos são os braços. */
  rotatoria?: RotatoriaCroqui;
}

export interface AreaCroqui extends BaseObjetoCroqui {
  tipo: 'area';
  superficie: SuperficieCroqui;
  pontos: PontoCroqui[];
}

export interface ElementoCroqui extends BaseObjetoCroqui {
  tipo: TipoElementoCroqui;
  x: number;
  y: number;
  rotacao: number;
  comprimento: number;
  largura: number;
  cor: string;
  rotulo: string;
  /** Texto desenhado dentro da figura, como a velocidade de uma placa. */
  valor?: string;
  /** Somente veículos; ausente é a vista de cima. */
  vista?: VistaVeiculoCroqui;
  /** Momento que o desenho representa, quando o mesmo veículo aparece mais de uma vez. */
  posicao?: PosicaoVeiculoCroqui;
  /** Identificador comum aos desenhos do mesmo veículo, que compartilham código e cor. */
  grupo?: string;
}

/** Curva que passa por `meio`, na mesma forma do eixo da via. */
export interface EixoCroqui {
  inicio: PontoCroqui;
  meio: PontoCroqui;
  fim: PontoCroqui;
}

export interface FrenagemCroqui extends BaseObjetoCroqui {
  tipo: 'frenagem';
  eixo: EixoCroqui;
  largura: number;
  rotulo: string;
}

export interface SulcagemCroqui extends BaseObjetoCroqui {
  tipo: 'sulcagem';
  pontos: PontoCroqui[];
  espessura: number;
  rotulo: string;
}

export interface FragmentoCroqui extends PontoCroqui {
  tamanho: number;
  rotacao: number;
}

/** As posições são gravadas uma a uma: reabrir não sorteia outra distribuição. */
export interface DetritosCroqui extends BaseObjetoCroqui {
  tipo: 'detritos';
  fragmentos: FragmentoCroqui[];
  rotulo: string;
}

/** Prende a pintura a uma via ou a um braço de cruzamento; as posições são frações do eixo ou do braço. */
export interface VinculoViaCroqui {
  objetoId: string;
  /** Índice do braço; `null` quando o alvo é uma via. */
  braco: number | null;
  posicao: number;
  /** Fim do trecho, usado pelas linhas. */
  fim: number;
  /** Distância lateral ao eixo, positiva para a direita do sentido dele. */
  deslocamento: number;
}

export type FormaPinturaCroqui = 'faixa-pedestres' | 'retencao' | 'seta';
export type DirecaoSetaCroqui = 'frente' | 'esquerda' | 'direita' | 'frente-esquerda' | 'frente-direita';

/** Pintura em área: `comprimento` acompanha o sentido da via e `largura` a atravessa. */
export interface PinturaCroqui extends BaseObjetoCroqui {
  tipo: 'pintura';
  forma: FormaPinturaCroqui;
  direcao: DirecaoSetaCroqui;
  x: number;
  y: number;
  rotacao: number;
  comprimento: number;
  largura: number;
  vinculo: VinculoViaCroqui | null;
}

export interface LinhaPinturaCroqui extends BaseObjetoCroqui {
  tipo: 'linha';
  estilo: 'continua' | 'seccionada' | 'dupla';
  cor: 'branca' | 'amarela';
  pontos: PontoCroqui[];
  espessura: number;
  vinculo: VinculoViaCroqui | null;
}

export type ExtremidadeCota =
  | { tipo: 'livre'; x: number; y: number }
  | { tipo: 'ancora'; objetoId: string; ancora: string };

export interface CotaCroqui extends BaseObjetoCroqui {
  tipo: 'cota';
  inicio: ExtremidadeCota;
  fim: ExtremidadeCota;
  /** Medida digitada pelo perito; o comprimento desenhado não a determina. */
  texto: string;
  /** Afastamento do texto em relação à posição automática, para evitar sobreposições. */
  deslocamentoTexto?: PontoCroqui;
  estilo?: EstiloLinhaCroqui;
}

export interface SetaCroqui extends BaseObjetoCroqui {
  tipo: 'seta';
  inicio: ExtremidadeCota;
  /** Sem estilo próprio, é a extremidade que recebe a ponta. */
  fim: ExtremidadeCota;
  texto: string;
  deslocamentoTexto?: PontoCroqui;
  estilo?: EstiloLinhaCroqui;
}

export interface BalaoCroqui extends BaseObjetoCroqui {
  tipo: 'balao';
  alvo: ExtremidadeCota;
  x: number;
  y: number;
  /** Vazio: mostra o identificador atual do objeto apontado. */
  texto: string;
}

export interface CirculoCroqui extends BaseObjetoCroqui {
  tipo: 'circulo';
  centro: ExtremidadeCota;
  raio: number;
  tracejado: boolean;
  texto: string;
  deslocamentoTexto?: PontoCroqui;
}

export interface TextoCroqui extends BaseObjetoCroqui {
  tipo: 'texto';
  x: number;
  y: number;
  rotacao: number;
  tamanho: number;
  texto: string;
}

export interface TrajetoriaCroqui extends BaseObjetoCroqui {
  tipo: 'trajetoria';
  pontos: PontoCroqui[];
  cor: string;
  rotulo: string;
}

export type AnotacaoCroqui = CotaCroqui | SetaCroqui | BalaoCroqui | CirculoCroqui;

/** Personalização de uma entrada da legenda; a ordem da lista é a ordem de exibição. */
export interface ItemLegendaCroqui {
  objetoId: string;
  descricao?: string;
  oculto?: boolean;
}

export interface LegendaCroqui {
  visivel: boolean;
  x: number;
  y: number;
  itens: ItemLegendaCroqui[];
}

export type ObjetoCroqui =
  | ViaCroqui
  | CruzamentoCroqui
  | AreaCroqui
  | ElementoCroqui
  | FrenagemCroqui
  | SulcagemCroqui
  | DetritosCroqui
  | PinturaCroqui
  | LinhaPinturaCroqui
  | TextoCroqui
  | TrajetoriaCroqui
  | AnotacaoCroqui;

/** Origem informada para a imagem de fundo; define o crédito sugerido. */
export type FonteFundoCroqui = 'google' | 'osm' | 'outra';

/** Imagem incorporada ao projeto, guardada uma vez e referenciada por identificador. */
export interface RecursoCroqui {
  id: string;
  mime: 'image/jpeg' | 'image/png';
  /** Conteúdo em base64, sem o prefixo de data URL. */
  dados: string;
  largura: number;
  altura: number;
}

export interface FundoCroqui {
  recursoId: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
  rotacao: number;
  opacidade: number;
  bloqueado: boolean;
  /** Visibilidade durante a edição; a inclusão é escolhida a cada exportação. */
  visivel: boolean;
  fonte: FonteFundoCroqui;
  /** Data da consulta, no formato AAAA-MM-DD. */
  consultadoEm: string;
  credito: string;
}

export type ProvedorMapaCroqui = 'google' | 'osm';

export interface TelaCapturada {
  nome: string;
  imagem: Uint8Array;
}

export interface RespostaCapturaCroqui {
  success: boolean;
  error?: string;
  telas?: TelaCapturada[];
}

export interface DocumentoCroqui {
  formato: 'lawdo-croqui';
  /** A versão 2 marca projetos com recursos que a primeira não conhece. */
  versao: 1 | 2;
  id: string;
  enquadramento: OrientacaoCroqui;
  objetos: ObjetoCroqui[];
  legenda?: LegendaCroqui;
  recursos?: RecursoCroqui[];
  fundo?: FundoCroqui;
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

export interface FiguraCroquiLaudo {
  imagemId: string;
  /** Revisão do rascunho que gerou a imagem. */
  revisao: number;
}

export interface CroquiLaudoResumo {
  id: string;
  nome: string;
  revisao: number;
  atualizadoEm: string;
  figuras: FiguraCroquiLaudo[];
}

export interface CroquiLaudo extends CroquiLaudoResumo {
  documento: DocumentoCroqui;
}

export interface RespostaCroquiLaudo<T> {
  success: boolean;
  error?: string;
  data?: T;
}

export interface ApiCroquiLaudo {
  listar: (laudoId: string) => Promise<RespostaCroquiLaudo<CroquiLaudoResumo[]>>;
  obter: (laudoId: string, croquiId: string) => Promise<RespostaCroquiLaudo<CroquiLaudo>>;
  criar: (laudoId: string, nome: string, documento: DocumentoCroqui) => Promise<RespostaCroquiLaudo<CroquiLaudoResumo>>;
  salvar: (laudoId: string, croquiId: string, revisao: number, nome: string, documento: DocumentoCroqui) => Promise<RespostaCroquiLaudo<CroquiLaudoResumo>>;
  excluir: (laudoId: string, croquiId: string) => Promise<RespostaCroquiLaudo<null>>;
  registrarFigura: (laudoId: string, croquiId: string, imagemId: string, revisao: number) => Promise<RespostaCroquiLaudo<CroquiLaudoResumo>>;
}

export interface ApiCroqui {
  abrir: () => Promise<RespostaAberturaCroqui>;
  salvar: (documento: DocumentoCroqui, salvarComo: boolean) => Promise<RespostaArquivoCroqui>;
  exportarPng: (imagem: Uint8Array, enquadramento: OrientacaoCroqui) => Promise<RespostaArquivoCroqui>;
  exportarPdf: (imagem: Uint8Array, enquadramento: OrientacaoCroqui) => Promise<RespostaArquivoCroqui>;
  abrirMapa: (provedor: ProvedorMapaCroqui, latitude: number, longitude: number) => Promise<RespostaArquivoCroqui>;
  capturarTela: () => Promise<RespostaCapturaCroqui>;
}

export interface ModeloCroquiResumo {
  id: string;
  nome: string;
  /** JPEG pequeno em data URI, gerado na gravação. */
  miniatura: string;
  atualizadoEm: string;
}

export interface ModeloCroqui extends ModeloCroquiResumo {
  documento: DocumentoCroqui;
}

export interface ModeloCroquiArquivo {
  nome: string;
  documento: DocumentoCroqui;
}

export interface RespostaModeloCroqui<T> {
  success: boolean;
  canceled?: boolean;
  data?: T;
  error?: string;
}

export interface ApiCroquiModelo {
  listar: () => Promise<RespostaModeloCroqui<ModeloCroquiResumo[]>>;
  obter: (modeloId: string) => Promise<RespostaModeloCroqui<ModeloCroqui>>;
  salvar: (nome: string, documento: DocumentoCroqui, miniatura: string) => Promise<RespostaModeloCroqui<ModeloCroquiResumo>>;
  excluir: (modeloId: string) => Promise<RespostaModeloCroqui<null>>;
  exportarArquivo: (modeloId: string) => Promise<RespostaModeloCroqui<null>>;
  abrirArquivo: () => Promise<RespostaModeloCroqui<ModeloCroquiArquivo>>;
}
