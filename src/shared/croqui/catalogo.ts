/** Elementos posicionados do croqui. A lista é a fonte única de tipos, medidas iniciais, pontos de vínculo e rótulos. */

export const TIPOS_ELEMENTO = [
  'automovel', 'caminhonete', 'van', 'motocicleta', 'bicicleta', 'patinete', 'onibus', 'caminhao', 'carreta',
  'viatura', 'ambulancia', 'trator', 'carroca',
  'pedestre', 'vitima', 'animal',
  'ponto-impacto', 'mancha-oleo', 'mancha-sangue', 'norte',
  'semaforo', 'poste', 'arvore', 'palmeira', 'muro', 'meio-fio', 'defensa', 'barreira-concreto', 'cone', 'buraco', 'lombada',
  'boca-de-lobo', 'hidrante', 'lixeira', 'ponto-onibus',
  'placa-parada', 'placa-preferencia', 'placa-velocidade', 'placa-proibido', 'placa-proibido-ultrapassar', 'placa-proibido-estacionar',
  'placa-obrigatorio', 'placa-curva', 'placa-lombada', 'placa-pedestres',
] as const;

/** Tipos presentes na versão 1 do documento; os demais exigem a versão 2. */
export const TIPOS_VERSAO_1: ReadonlySet<string> = new Set([
  'automovel', 'caminhonete', 'van', 'motocicleta', 'bicicleta', 'patinete', 'onibus', 'caminhao', 'carreta',
  'pedestre', 'vitima', 'animal', 'ponto-impacto', 'mancha-oleo', 'mancha-sangue', 'norte',
  'semaforo', 'poste', 'arvore', 'muro', 'meio-fio', 'defensa', 'cone', 'buraco', 'lombada',
  'placa-parada', 'placa-preferencia', 'placa-velocidade', 'placa-proibido',
]);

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
  /** Outros nomes pelos quais o perito pode procurar o objeto. */
  sinonimos?: readonly string[];
}

const RODAS = ['centro', 'roda-dianteira-esquerda', 'roda-dianteira-direita', 'roda-traseira-esquerda', 'roda-traseira-direita'] as const;
const DUAS_RODAS = ['centro', 'roda-dianteira', 'roda-traseira'] as const;
const CENTRO = ['centro'] as const;
/** Figuras desenhadas de frente: a base é o ponto em que tocam o chão. */
const COM_BASE = { ancoras: ['centro', 'base'] as const, rotuloAbaixo: true };

const veiculo = (nome: string, comprimento: number, largura: number, extra: Partial<DefinicaoElemento> = {}): DefinicaoElemento => (
  { nome, grupo: 'veiculo', comprimento, largura, cor: '#2563eb', proporcional: false, ancoras: RODAS, prefixo: 'V', ...extra }
);
/** Figuras estreitas levam o identificador abaixo, para não sumirem sob o texto. */
const DUAS = { ancoras: DUAS_RODAS, rotuloAbaixo: true };
const fixo = (
  nome: string, grupo: GrupoElementoCroqui, comprimento: number, largura: number, cor: string, extra: Partial<DefinicaoElemento> = {},
): DefinicaoElemento => ({ nome, grupo, comprimento, largura, cor, proporcional: true, ancoras: CENTRO, ...extra });

export const ELEMENTOS_CROQUI: Record<TipoElementoCroqui, DefinicaoElemento> = {
  automovel: veiculo('Automóvel', 220, 100, { sinonimos: ['carro', 'auto', 'sedã', 'hatch', 'passeio'] }),
  caminhonete: veiculo('Caminhonete', 260, 110, { sinonimos: ['picape', 'pickup', 'utilitário', 'SUV'] }),
  van: veiculo('Van', 250, 115, { sinonimos: ['furgão', 'kombi', 'micro-ônibus'] }),
  motocicleta: veiculo('Motocicleta', 120, 46, { ...DUAS, sinonimos: ['moto', 'motoneta', 'ciclomotor'] }),
  bicicleta: veiculo('Bicicleta', 110, 40, { ...DUAS, sinonimos: ['bike', 'ciclista'] }),
  patinete: veiculo('Patinete', 80, 34, { ...DUAS, sinonimos: ['scooter', 'patinete elétrico'] }),
  onibus: veiculo('Ônibus', 560, 130, { sinonimos: ['coletivo', 'bus'] }),
  caminhao: veiculo('Caminhão', 420, 130, { sinonimos: ['truck', 'carga', 'baú'] }),
  carreta: veiculo('Carreta', 720, 130, { sinonimos: ['cavalo mecânico', 'semirreboque', 'caminhão', 'jamanta'] }),
  viatura: veiculo('Viatura', 220, 100, { cor: '#f8fafc', sinonimos: ['polícia', 'patrulha', 'guarda', 'carro'] }),
  ambulancia: veiculo('Ambulância', 250, 115, { cor: '#f8fafc', sinonimos: ['SAMU', 'resgate', 'socorro'] }),
  trator: veiculo('Trator', 190, 120, { cor: '#16a34a', ancoras: CENTRO, sinonimos: ['máquina agrícola', 'máquina'] }),
  carroca: veiculo('Carroça', 300, 100, { cor: '#b45309', ancoras: CENTRO, sinonimos: ['charrete', 'tração animal', 'cavalo'] }),
  pedestre: fixo('Pedestre', 'pessoa', 56, 70, '#f97316', { prefixo: 'P', rotuloAbaixo: true, sinonimos: ['pessoa', 'testemunha', 'transeunte'] }),
  vitima: fixo('Vítima em repouso', 'pessoa', 150, 90, '#b91c1c', { prefixo: 'P', rotuloAbaixo: true, sinonimos: ['corpo', 'cadáver', 'pessoa caída'] }),
  animal: fixo('Animal', 'pessoa', 120, 56, '#92400e', { prefixo: 'A', rotuloAbaixo: true, sinonimos: ['cavalo', 'boi', 'vaca', 'cachorro'] }),
  'ponto-impacto': fixo('Ponto de impacto', 'marcacao', 70, 70, '#dc2626', { prefixo: 'PI', rotuloAbaixo: true, sinonimos: ['colisão', 'sítio de colisão', 'batida', 'choque'] }),
  'mancha-oleo': fixo('Mancha de óleo', 'marcacao', 140, 100, '#1c1917', { proporcional: false, prefixo: 'MO', rotuloAbaixo: true, sinonimos: ['fluido', 'combustível', 'vazamento'] }),
  'mancha-sangue': fixo('Mancha de sangue', 'marcacao', 110, 90, '#7f1d1d', { proporcional: false, prefixo: 'MS', rotuloAbaixo: true, sinonimos: ['hemático', 'poça'] }),
  norte: fixo('Norte', 'marcacao', 90, 130, '#111827', { sinonimos: ['bússola', 'rosa dos ventos', 'orientação'] }),
  semaforo: fixo('Semáforo', 'urbano', 90, 34, '#1f2937', { rotuloAbaixo: true, sinonimos: ['sinaleira', 'farol'] }),
  poste: fixo('Poste', 'urbano', 70, 180, '#b4b8bd', { ...COM_BASE, sinonimos: ['poste de luz', 'energia', 'rede elétrica', 'iluminação'] }),
  arvore: fixo('Árvore', 'urbano', 130, 150, '#3f7d2c', { ...COM_BASE, sinonimos: ['planta', 'vegetação'] }),
  palmeira: fixo('Palmeira', 'urbano', 130, 170, '#4d8b31', { ...COM_BASE, sinonimos: ['coqueiro', 'árvore', 'planta'] }),
  muro: fixo('Muro', 'urbano', 300, 26, '#78716c', { proporcional: false, rotuloAbaixo: true, sinonimos: ['parede', 'edificação'] }),
  'meio-fio': fixo('Meio-fio', 'urbano', 300, 14, '#d4d4d8', { proporcional: false, rotuloAbaixo: true, sinonimos: ['guia', 'sarjeta', 'calçada'] }),
  defensa: fixo('Defensa', 'urbano', 300, 20, '#9ca3af', { proporcional: false, rotuloAbaixo: true, sinonimos: ['guard rail', 'defensa metálica', 'mureta'] }),
  'barreira-concreto': fixo('Barreira de concreto', 'urbano', 300, 34, '#d4d4d8', { proporcional: false, rotuloAbaixo: true, sinonimos: ['new jersey', 'mureta', 'defensa'] }),
  cone: fixo('Cone', 'urbano', 40, 40, '#f97316', { rotuloAbaixo: true, sinonimos: ['cavalete', 'isolamento'] }),
  buraco: fixo('Buraco', 'urbano', 90, 70, '#292524', { proporcional: false, rotuloAbaixo: true, sinonimos: ['cratera', 'panela', 'depressão'] }),
  lombada: fixo('Lombada', 'urbano', 50, 280, '#facc15', { proporcional: false, rotuloAbaixo: true, sinonimos: ['quebra-molas', 'ondulação', 'redutor'] }),
  'boca-de-lobo': fixo('Boca de lobo', 'urbano', 100, 44, '#27272a', { proporcional: false, rotuloAbaixo: true, sinonimos: ['bueiro', 'grelha', 'drenagem'] }),
  hidrante: fixo('Hidrante', 'urbano', 50, 76, '#dc2626', { ...COM_BASE, sinonimos: ['bombeiros', 'incêndio'] }),
  lixeira: fixo('Lixeira', 'urbano', 54, 76, '#15803d', { ...COM_BASE, sinonimos: ['lixo', 'contêiner', 'caçamba'] }),
  'ponto-onibus': fixo('Ponto de ônibus', 'urbano', 220, 140, '#2563eb', { ...COM_BASE, sinonimos: ['parada de ônibus', 'abrigo'] }),
  'placa-parada': fixo('Parada obrigatória', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true, sinonimos: ['placa pare', 'pare'] }),
  'placa-preferencia': fixo('Dê a preferência', 'sinalizacao', 80, 80, '#dc2626', { rotuloAbaixo: true, sinonimos: ['placa', 'triângulo'] }),
  'placa-velocidade': fixo('Velocidade máxima', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true, valor: '60', sinonimos: ['placa', 'limite', 'km/h'] }),
  'placa-proibido': fixo('Sentido proibido', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true, sinonimos: ['placa', 'contramão'] }),
  'placa-proibido-ultrapassar': fixo('Proibido ultrapassar', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true, sinonimos: ['placa', 'ultrapassagem'] }),
  'placa-proibido-estacionar': fixo('Proibido estacionar', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true, sinonimos: ['placa', 'estacionamento'] }),
  'placa-obrigatorio': fixo('Sentido obrigatório', 'sinalizacao', 76, 76, '#dc2626', { rotuloAbaixo: true, sinonimos: ['placa', 'siga em frente', 'sentido de circulação', 'mão única'] }),
  'placa-curva': fixo('Placa de curva', 'sinalizacao', 90, 90, '#facc15', { rotuloAbaixo: true, sinonimos: ['advertência', 'curva acentuada'] }),
  'placa-lombada': fixo('Placa de lombada', 'sinalizacao', 90, 90, '#facc15', { rotuloAbaixo: true, sinonimos: ['advertência', 'saliência', 'placa de quebra-molas'] }),
  'placa-pedestres': fixo('Placa de pedestres', 'sinalizacao', 90, 90, '#facc15', { rotuloAbaixo: true, sinonimos: ['advertência', 'passagem de pedestres', 'travessia'] }),
};

export const NOMES_ANCORAS: Record<string, string> = {
  centro: 'centro',
  base: 'base',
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
