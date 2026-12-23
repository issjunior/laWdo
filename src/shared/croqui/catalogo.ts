/** Elementos posicionados do croqui. A lista é a fonte única de tipos, medidas iniciais, pontos de vínculo e rótulos. */

export const TIPOS_ELEMENTO = [
  'automovel', 'caminhonete', 'van', 'motocicleta', 'bicicleta', 'patinete', 'onibus', 'caminhao', 'carreta',
  'pedestre', 'vitima', 'animal',
  'ponto-impacto', 'mancha-oleo', 'mancha-sangue', 'norte',
  'semaforo', 'poste', 'arvore', 'muro', 'meio-fio', 'defensa', 'cone', 'buraco', 'lombada',
  'placa-parada', 'placa-preferencia', 'placa-velocidade', 'placa-proibido',
] as const;

export type TipoElementoCroqui = typeof TIPOS_ELEMENTO[number];

export type GrupoElementoCroqui = 'veiculo' | 'pessoa' | 'marcacao' | 'urbano' | 'sinalizacao';

export interface DefinicaoElemento {
  nome: string;
  grupo: GrupoElementoCroqui;
  /** Medidas iniciais em unidades do documento (0,1 mm na figura). */
  comprimento: number;
  largura: number;
  cor: string;
  /** O redimensionamento mantém a proporção. */
  proporcional: boolean;
  ancoras: readonly string[];
  /** Prefixo do identificador sugerido; sem ele o elemento nasce sem identificação. */
  prefixo?: string;
  /** O identificador fica no meio da figura ou abaixo dela. */
  rotuloAbaixo?: boolean;
  /** Valor inicial do texto desenhado dentro da figura. */
  valor?: string;
}

const RODAS = ['centro', 'roda-dianteira-esquerda', 'roda-dianteira-direita', 'roda-traseira-esquerda', 'roda-traseira-direita'] as const;
const DUAS_RODAS = ['centro', 'roda-dianteira', 'roda-traseira'] as const;
const CENTRO = ['centro'] as const;

const veiculo = (nome: string, comprimento: number, largura: number, extra: Partial<DefinicaoElemento> = {}): DefinicaoElemento => (
  { nome, grupo: 'veiculo', comprimento, largura, cor: '#2563eb', proporcional: false, ancoras: RODAS, prefixo: 'V', ...extra }
);
/** Figuras estreitas levam o identificador abaixo, para não sumirem sob o texto. */
const DUAS = { ancoras: DUAS_RODAS, rotuloAbaixo: true };
const fixo = (
  nome: string, grupo: GrupoElementoCroqui, comprimento: number, largura: number, cor: string, extra: Partial<DefinicaoElemento> = {},
): DefinicaoElemento => ({ nome, grupo, comprimento, largura, cor, proporcional: true, ancoras: CENTRO, ...extra });

export const ELEMENTOS_CROQUI: Record<TipoElementoCroqui, DefinicaoElemento> = {
  automovel: veiculo('Automóvel', 220, 100),
  caminhonete: veiculo('Caminhonete', 260, 110),
  van: veiculo('Van', 250, 115),
  motocicleta: veiculo('Motocicleta', 120, 46, DUAS),
  bicicleta: veiculo('Bicicleta', 110, 40, DUAS),
  patinete: veiculo('Patinete', 80, 34, DUAS),
  onibus: veiculo('Ônibus', 560, 130),
  caminhao: veiculo('Caminhão', 420, 130),
  carreta: veiculo('Carreta', 720, 130),
  pedestre: fixo('Pedestre', 'pessoa', 56, 70, '#f97316', { prefixo: 'P', rotuloAbaixo: true }),
  vitima: fixo('Vítima em repouso', 'pessoa', 150, 90, '#b91c1c', { prefixo: 'P', rotuloAbaixo: true }),
  animal: fixo('Animal', 'pessoa', 120, 56, '#92400e', { prefixo: 'A', rotuloAbaixo: true }),
  'ponto-impacto': fixo('Ponto de impacto', 'marcacao', 70, 70, '#dc2626', { prefixo: 'PI', rotuloAbaixo: true }),
  'mancha-oleo': fixo('Mancha de óleo', 'marcacao', 140, 100, '#1c1917', { proporcional: false, prefixo: 'MO', rotuloAbaixo: true }),
  'mancha-sangue': fixo('Mancha de sangue', 'marcacao', 110, 90, '#7f1d1d', { proporcional: false, prefixo: 'MS', rotuloAbaixo: true }),
  norte: fixo('Norte', 'marcacao', 90, 130, '#111827'),
  semaforo: fixo('Semáforo', 'urbano', 90, 34, '#1f2937', { rotuloAbaixo: true }),
  poste: fixo('Poste', 'urbano', 44, 44, '#6b7280', { rotuloAbaixo: true }),
  arvore: fixo('Árvore', 'urbano', 110, 110, '#4d7c0f', { rotuloAbaixo: true }),
  muro: fixo('Muro', 'urbano', 300, 26, '#78716c', { proporcional: false, rotuloAbaixo: true }),
  'meio-fio': fixo('Meio-fio', 'urbano', 300, 14, '#d4d4d8', { proporcional: false, rotuloAbaixo: true }),
  defensa: fixo('Defensa', 'urbano', 300, 20, '#9ca3af', { proporcional: false, rotuloAbaixo: true }),
  cone: fixo('Cone', 'urbano', 40, 40, '#f97316', { rotuloAbaixo: true }),
  buraco: fixo('Buraco', 'urbano', 90, 70, '#292524', { proporcional: false, rotuloAbaixo: true }),
  lombada: fixo('Lombada', 'urbano', 50, 280, '#facc15', { proporcional: false, rotuloAbaixo: true }),
  'placa-parada': fixo('Parada obrigatória', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true }),
  'placa-preferencia': fixo('Dê a preferência', 'sinalizacao', 80, 80, '#dc2626', { rotuloAbaixo: true }),
  'placa-velocidade': fixo('Velocidade máxima', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true, valor: '60' }),
  'placa-proibido': fixo('Sentido proibido', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true }),
};

export const NOMES_ANCORAS: Record<string, string> = {
  centro: 'centro',
  inicio: 'início',
  fim: 'fim',
  'roda-dianteira': 'roda dianteira',
  'roda-traseira': 'roda traseira',
  'roda-dianteira-esquerda': 'roda dianteira esquerda',
  'roda-dianteira-direita': 'roda dianteira direita',
  'roda-traseira-esquerda': 'roda traseira esquerda',
  'roda-traseira-direita': 'roda traseira direita',
};

/** Pontos de vínculo dos objetos que não são elementos posicionados. */
export const ANCORAS_POR_TIPO: Record<string, readonly string[]> = {
  frenagem: ['inicio', 'centro', 'fim'],
  sulcagem: ['inicio', 'fim'],
  detritos: CENTRO,
  trajetoria: ['inicio', 'fim'],
  pintura: CENTRO,
};

export const ehTipoElemento = (tipo: string): tipo is TipoElementoCroqui => (TIPOS_ELEMENTO as readonly string[]).includes(tipo);

/** Exames de trânsito que oferecem o croqui no laudo. */
const EXAMES_COM_CROQUI = new Set(['A410', 'A411', 'A460', 'A470', 'A480']);

/** Recebe o código já normalizado, sem espaços ou hífens. */
export const permiteCroqui = (codigoNormalizado: string): boolean => EXAMES_COM_CROQUI.has(codigoNormalizado);
