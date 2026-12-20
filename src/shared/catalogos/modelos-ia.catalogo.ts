export const PROVEDORES_IA = ['groq', 'gemini'] as const;

export type ProvedorIa = typeof PROVEDORES_IA[number];
export const PERFIS_MODELO_IA = ['rapido', 'equilibrado', 'maior_precisao'] as const;
export type PerfilModeloIa = typeof PERFIS_MODELO_IA[number];

export interface ModeloIaCatalogo {
  id: string;
  provedor: ProvedorIa;
  /** Nome exibido, no padrão empresa/modelo/capacidade. */
  rotulo: string;
  emPrevia?: true;
  suportaVisao: boolean;
  /** Aceita áudio; é o que habilita o ditado por voz no painel. */
  suportaAudio: boolean;
  mimesImagem: readonly string[];
  limiteBytesImagem: number;
  limiteImagensPorRequisicao: number;
  /** Teto da requisição quando há imagens, já contando a codificação em base64. */
  limiteBytesRequisicao: number;
  janelaContextoCaracteres: number;
  reservaRespostaCaracteres: number;
  /** Modelos que ignoram ou descontinuaram o parâmetro não o recebem. */
  aceitaTemperatura: boolean;
  perfil: PerfilModeloIa;
}

const MARGEM_SEGURANCA_CONTEXTO = 0.2;
const MEGABYTE = 1024 * 1024;

const SEM_IMAGENS = {
  suportaVisao: false,
  mimesImagem: [],
  limiteBytesImagem: 0,
  limiteImagensPorRequisicao: 0,
  limiteBytesRequisicao: 0,
} as const;

// Limites conforme a documentação dos provedores em 18/12/2026.
const IMAGENS_GEMINI = {
  suportaVisao: true,
  mimesImagem: ['image/jpeg', 'image/png', 'image/webp'],
  limiteBytesImagem: 14 * MEGABYTE,
  limiteImagensPorRequisicao: 3_600,
  limiteBytesRequisicao: 20 * MEGABYTE,
} as const;

export const MODELOS_IA: readonly ModeloIaCatalogo[] = [
  {
    ...SEM_IMAGENS,
    id: 'openai/gpt-oss-120b',
    provedor: 'groq',
    rotulo: 'OpenAI/GPT-OSS/120B',
    suportaAudio: false,
    janelaContextoCaracteres: 96_000,
    reservaRespostaCaracteres: 16_000,
    aceitaTemperatura: true,
    perfil: 'equilibrado',
  },
  {
    id: 'qwen/qwen3.8-27b',
    provedor: 'groq',
    rotulo: 'Alibaba/Qwen 3.8/27B',
    emPrevia: true,
    suportaVisao: true,
    mimesImagem: ['image/jpeg', 'image/png'],
    limiteBytesImagem: 4 * MEGABYTE,
    limiteImagensPorRequisicao: 3,
    limiteBytesRequisicao: 20 * MEGABYTE,
    suportaAudio: false,
    janelaContextoCaracteres: 96_000,
    reservaRespostaCaracteres: 16_000,
    aceitaTemperatura: true,
    perfil: 'equilibrado',
  },
  {
    ...SEM_IMAGENS,
    id: 'openai/gpt-oss-20b',
    provedor: 'groq',
    rotulo: 'OpenAI/GPT-OSS/20B',
    suportaAudio: false,
    janelaContextoCaracteres: 96_000,
    reservaRespostaCaracteres: 16_000,
    aceitaTemperatura: true,
    perfil: 'rapido',
  },
  {
    ...IMAGENS_GEMINI,
    id: 'gemini-3.5-flash-lite',
    provedor: 'gemini',
    rotulo: 'Google/Gemini 3.5/Flash-Lite',
    suportaAudio: true,
    janelaContextoCaracteres: 80_000,
    reservaRespostaCaracteres: 20_000,
    aceitaTemperatura: false,
    perfil: 'rapido',
  },
  {
    ...IMAGENS_GEMINI,
    id: 'gemini-3.8-flash',
    provedor: 'gemini',
    rotulo: 'Google/Gemini 3.8/Flash',
    suportaAudio: true,
    janelaContextoCaracteres: 160_000,
    reservaRespostaCaracteres: 20_000,
    aceitaTemperatura: false,
    perfil: 'maior_precisao',
  },
];

export const ROTULOS_PROVEDORES_IA: Readonly<Record<ProvedorIa, string>> = {
  groq: 'GROQ',
  gemini: 'GEMINI',
};

export const PROVEDOR_RECOMENDADO_IA: ProvedorIa = 'gemini';

const MODELOS_PADRAO: Record<ProvedorIa, string> = {
  groq: 'openai/gpt-oss-120b',
  gemini: 'gemini-3.5-flash-lite',
};

/** Modelos desligados pelo provedor e o substituto usado no lugar de preferências já salvas. */
const MODELOS_SUBSTITUIDOS: Readonly<Record<string, string>> = {
  'llama-3.3-70b-versatile': 'openai/gpt-oss-120b',
  'meta-llama/llama-4-scout-17b-16e-instruct': 'qwen/qwen3.8-27b',
  'gemma2-9b-it': 'openai/gpt-oss-20b',
  'mixtral-8x7b-32768': 'openai/gpt-oss-120b',
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-3.8-flash',
};

export function listarModelosIa(provedor: ProvedorIa): ModeloIaCatalogo[] {
  return MODELOS_IA.filter(modelo => modelo.provedor === provedor);
}

/** O identificador é único no catálogo inteiro e, por isso, define também o provedor. */
export function localizarModeloIaPorId(id: string | null | undefined): ModeloIaCatalogo | undefined {
  if (!id) return undefined;
  const atual = Object.hasOwn(MODELOS_SUBSTITUIDOS, id) ? MODELOS_SUBSTITUIDOS[id] : id;
  return MODELOS_IA.find(modelo => modelo.id === atual);
}

export function localizarModeloIa(provedor: ProvedorIa, id: string | null | undefined): ModeloIaCatalogo | undefined {
  const modelo = localizarModeloIaPorId(id);
  return modelo?.provedor === provedor ? modelo : undefined;
}

export function obterModeloIa(provedor: ProvedorIa, id: string | null | undefined): ModeloIaCatalogo {
  return localizarModeloIa(provedor, id) || MODELOS_IA.find(modelo => modelo.id === MODELOS_PADRAO[provedor])!;
}

export function obterModeloPadraoIa(provedor: ProvedorIa): ModeloIaCatalogo {
  return obterModeloIa(provedor, MODELOS_PADRAO[provedor]);
}

/** Nome de exibição do identificador recebido do provedor; sem registro no catálogo, ele próprio. */
export function nomeModeloIa(id: string): string {
  return MODELOS_IA.find(modelo => modelo.id === id)?.rotulo ?? id;
}

/** Lista única: todo modelo responde a todas as capacidades, na mesma ordem. */
const CAPACIDADES_MODELO_IA: readonly { rotulo: string; atende: (modelo: ModeloIaCatalogo) => boolean }[] = [
  { rotulo: 'rápido', atende: modelo => modelo.perfil === 'rapido' },
  { rotulo: 'equilibrado', atende: modelo => modelo.perfil === 'equilibrado' },
  { rotulo: 'maior precisão', atende: modelo => modelo.perfil === 'maior_precisao' },
  { rotulo: 'imagem', atende: modelo => modelo.suportaVisao },
  { rotulo: 'áudio', atende: modelo => modelo.suportaAudio },
];

export interface CapacidadeModeloIa {
  rotulo: string;
  disponivel: boolean;
}

export interface OpcaoModeloIa {
  id: string;
  provedor: ProvedorIa;
  rotulo: string;
  perfil: PerfilModeloIa;
  capacidades: CapacidadeModeloIa[];
  /** Situação do modelo no catálogo, como padrão ou em prévia. */
  situacao: string[];
}

export function opcoesModelosIa(provedor: ProvedorIa): OpcaoModeloIa[] {
  return listarModelosIa(provedor).map(modelo => ({
    id: modelo.id,
    provedor,
    rotulo: modelo.rotulo,
    perfil: modelo.perfil,
    capacidades: CAPACIDADES_MODELO_IA.map(({ rotulo, atende }) => ({ rotulo, disponivel: atende(modelo) })),
    situacao: [
      modelo.id === MODELOS_PADRAO[provedor] && 'padrão',
      modelo.emPrevia && 'em prévia',
    ].filter(situacao => typeof situacao === 'string'),
  }));
}

/** Primeira opção capaz de transcrever o ditado, na ordem em que o seletor as oferece. */
export function localizarOpcaoComAudioIa(opcoes: readonly OpcaoModeloIa[]): OpcaoModeloIa | undefined {
  return opcoes.find(opcao => localizarModeloIaPorId(opcao.id)?.suportaAudio);
}

export function calcularOrcamentoEntradaIa(modelo: ModeloIaCatalogo): number {
  const disponivel = modelo.janelaContextoCaracteres - modelo.reservaRespostaCaracteres;
  return Math.floor(disponivel * (1 - MARGEM_SEGURANCA_CONTEXTO));
}
