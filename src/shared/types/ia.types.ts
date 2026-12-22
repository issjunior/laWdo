import { PROVEDORES_IA, type ProvedorIa } from '../catalogos/modelos-ia.catalogo.js';
import type { DestinoDescricaoIa } from './ia-figuras.types.js';

export const ACOES_IA = [
  'ortografia',
  'tecnico_pericial',
  'reescrever',
  'clareza',
  'resumir',
  'expandir',
  'inserir',
] as const;

export const ESCOPOS_IA = ['selecao', 'secao', 'laudo_completo', 'cursor'] as const;

export type AcaoIa = typeof ACOES_IA[number];
export type EscopoIa = typeof ESCOPOS_IA[number];
/** `conversa` é saudação ou mensagem sem pedido sobre o laudo: não traz evidência nem conclusão. */
export const ESTADOS_CONSULTA_IA = ['respondida', 'insuficiente', 'conflitante', 'conversa'] as const;
export type EstadoConsultaIa = typeof ESTADOS_CONSULTA_IA[number];

export function estadoConsultaIaValido(valor: unknown): valor is EstadoConsultaIa {
  return ESTADOS_CONSULTA_IA.includes(valor as EstadoConsultaIa);
}

export const LIMITE_PROXIMA_PERGUNTA_IA = 160;

function proximaPerguntaIaValida(valor: unknown): valor is string | undefined {
  return valor === undefined || (typeof valor === 'string' && Boolean(valor.trim()));
}
export type FaseConsultaIa = 'preparando' | 'analisando' | 'consolidando' | 'verificando';
export type EstadoOperacaoPainelIa = 'ocioso' | 'preparando' | 'analisando' | 'consolidando' | 'verificando' | 'concluido' | 'insuficiente' | 'conflitante' | 'cancelado' | 'erro';

export interface BlocoContextoIa {
  id: string;
  tipo: 'titulo' | 'paragrafo' | 'lista' | 'tabela' | 'figura' | 'legenda' | 'bloco';
  ordem: number;
  secaoId: string;
  secaoTitulo: string;
  titulo: string;
  texto: string;
  ancora: string;
  /** Presente nas figuras enviadas: identifica a imagem citada, para navegar e notar a troca. */
  imagemId?: string;
}

/** Ocorrência cuja imagem acompanha a pergunta. */
export interface FiguraConsultaIa {
  blocoId: string;
  imagemId: string;
}

export interface SolicitacaoFigurasConsultaIa {
  laudoId: string;
  /** Vazia quando o contexto tem figuras e nenhuma imagem segue. */
  itens: FiguraConsultaIa[];
  /** O perito recusou a troca da qualidade Original pela Econômica. */
  manterOriginal?: boolean;
}

/** O que a resposta levou em conta, em números de figura. */
export interface FigurasRespostaIa {
  enviadas: number[];
  fora: number[];
  qualidade?: QualidadeImagemIa;
}

export type MotivoFigurasIa = 'sem_visao' | 'protegido' | 'contexto_grande';

/** Figuras do contexto escolhido e o que seguirá com a próxima pergunta. */
export interface FigurasPerguntaIa {
  itens: Array<{ chave: string; numero: number; legenda: string; imagemId: string }>;
  incluir: boolean;
  /** Chaves das ocorrências que seguirão. */
  incluidas: string[];
  /** Máximo de imagens diferentes por pergunta no modelo escolhido. */
  limite: number;
  cabemTodas: boolean;
  motivo: MotivoFigurasIa | null;
  qualidade: QualidadeImagemIa;
  qualidadeSalva: QualidadeImagemIa;
  /** Oferecido quando o modelo escolhido não analisa imagens. */
  modeloCompativel: { id: string; rotulo: string } | null;
}

export interface EvidenciaConsultaIa {
  blocoId: string;
}

export interface SolicitacaoConsultaIa {
  operationId: string;
  pergunta: string;
  escopo: 'secao' | 'laudo_completo';
  modelo?: string;
  fingerprint: string;
  blocos: BlocoContextoIa[];
  memoria: Array<{ pergunta: string; resposta: string }>;
  /** Os campos resolvidos foram retirados dos blocos antes do envio. */
  conteudoProtegido?: boolean;
  /** Presente quando o contexto tem figuras. */
  figuras?: SolicitacaoFigurasConsultaIa;
}

export interface RespostaConsultaIa {
  operationId: string;
  estado: EstadoConsultaIa;
  resposta: string;
  evidencias: EvidenciaConsultaIa[];
  itens?: string[];
  total?: number;
  modelo: string;
  recomendacao?: string;
  /** Pergunta que a IA sugere para continuar, respondível pelo conteúdo consultado. */
  proximaPergunta?: string;
}

export interface ProgressoConsultaIa {
  operationId: string;
  fase: FaseConsultaIa;
}

export function progressoConsultaIaValido(valor: unknown): valor is ProgressoConsultaIa {
  if (!valor || typeof valor !== 'object') return false;
  const progresso = valor as Record<string, unknown>;
  return typeof progresso.operationId === 'string' && Boolean(progresso.operationId)
    && ['preparando', 'analisando', 'consolidando', 'verificando'].includes(String(progresso.fase));
}

function blocoContextoIaValido(valor: unknown): valor is BlocoContextoIa {
  if (!valor || typeof valor !== 'object') return false;
  const bloco = valor as Record<string, unknown>;
  return typeof bloco.id === 'string' && Boolean(bloco.id)
    && ['titulo', 'paragrafo', 'lista', 'tabela', 'figura', 'legenda', 'bloco'].includes(String(bloco.tipo))
    && Number.isInteger(bloco.ordem) && (bloco.ordem as number) >= 0
    && ['secaoId', 'secaoTitulo', 'titulo', 'texto', 'ancora'].every(campo => typeof bloco[campo] === 'string')
    && (bloco.imagemId === undefined || (typeof bloco.imagemId === 'string' && Boolean(bloco.imagemId)));
}

/** Cada imagem enviada precisa corresponder a um bloco de figura, sem repetição. */
function figurasConsultaIaValidas(valor: unknown, blocos: BlocoContextoIa[]): boolean {
  if (!valor || typeof valor !== 'object') return false;
  const figuras = valor as Record<string, unknown>;
  if (typeof figuras.laudoId !== 'string' || !figuras.laudoId || !Array.isArray(figuras.itens)
    || (figuras.manterOriginal !== undefined && typeof figuras.manterOriginal !== 'boolean')) return false;
  const imagens = new Map(blocos.filter(bloco => bloco.tipo === 'figura').map(bloco => [bloco.id, bloco.imagemId]));
  const vistos = new Set<string>();
  return figuras.itens.every(item => {
    if (!item || typeof item !== 'object') return false;
    const { blocoId, imagemId } = item as Record<string, unknown>;
    if (typeof blocoId !== 'string' || typeof imagemId !== 'string' || !imagemId
      || vistos.has(blocoId) || imagens.get(blocoId) !== imagemId) return false;
    vistos.add(blocoId);
    return true;
  });
}

export function solicitacaoConsultaIaValida(valor: unknown): valor is SolicitacaoConsultaIa {
  if (!valor || typeof valor !== 'object') return false;
  const solicitacao = valor as Record<string, unknown>;
  return typeof solicitacao.operationId === 'string' && Boolean(solicitacao.operationId)
    && typeof solicitacao.pergunta === 'string' && solicitacao.pergunta.trim().length > 0 && solicitacao.pergunta.length <= 10_000
    && (solicitacao.escopo === 'secao' || solicitacao.escopo === 'laudo_completo')
    && (solicitacao.conteudoProtegido === undefined || typeof solicitacao.conteudoProtegido === 'boolean')
    && typeof solicitacao.fingerprint === 'string' && Boolean(solicitacao.fingerprint)
    && Array.isArray(solicitacao.blocos) && solicitacao.blocos.length > 0 && solicitacao.blocos.every(blocoContextoIaValido)
    && Array.isArray(solicitacao.memoria) && solicitacao.memoria.length <= 3
    && solicitacao.memoria.every(item => item && typeof item === 'object' && typeof item.pergunta === 'string' && typeof item.resposta === 'string')
    && (solicitacao.figuras === undefined || figurasConsultaIaValidas(solicitacao.figuras, solicitacao.blocos));
}

export function respostaConsultaIaValida(valor: unknown, blocos?: BlocoContextoIa[]): valor is RespostaConsultaIa {
  if (!valor || typeof valor !== 'object') return false;
  const resposta = valor as Record<string, unknown>;
  if (typeof resposta.operationId !== 'string' || !resposta.operationId
    || !estadoConsultaIaValido(resposta.estado)
    || !proximaPerguntaIaValida(resposta.proximaPergunta)
    || typeof resposta.resposta !== 'string' || typeof resposta.modelo !== 'string'
    || !Array.isArray(resposta.evidencias)) return false;
  const ids = new Set<string>();
  const idsBlocos = blocos ? new Set(blocos.map(bloco => bloco.id)) : null;
  return resposta.evidencias.every(evidencia => {
    if (!evidencia || typeof evidencia !== 'object' || typeof (evidencia as Record<string, unknown>).blocoId !== 'string') return false;
    const id = (evidencia as Record<string, unknown>).blocoId as string;
    if (ids.has(id) || (idsBlocos && !idsBlocos.has(id))) return false;
    ids.add(id);
    return true;
  }) && (resposta.itens === undefined || (Array.isArray(resposta.itens) && resposta.itens.every(item => typeof item === 'string')))
    && (resposta.total === undefined || (Number.isInteger(resposta.total) && (resposta.total as number) >= 0))
    && (resposta.recomendacao === undefined || (typeof resposta.recomendacao === 'string' && resposta.recomendacao.length <= 500));
}
export type TomRespostaIa = 'tecnico_pericial' | 'formal' | 'direto';
export type DetalhamentoRespostaIa = 'conciso' | 'equilibrado' | 'detalhado';

export interface PerfilRespostaIa {
  versao: 1;
  tom: TomRespostaIa;
  detalhamento: DetalhamentoRespostaIa;
  instrucoesPersonalizadas: string;
  temperatura?: number;
}

export const PERFIL_RESPOSTA_IA_PADRAO: PerfilRespostaIa = {
  versao: 1,
  tom: 'tecnico_pericial',
  detalhamento: 'equilibrado',
  instrucoesPersonalizadas: '',
  temperatura: 0.2,
};

export function perfilRespostaIaValido(valor: unknown): valor is PerfilRespostaIa {
  if (!valor || typeof valor !== 'object') return false;
  const perfil = valor as Record<string, unknown>;
  return perfil.versao === 1
    && ['tecnico_pericial', 'formal', 'direto'].includes(String(perfil.tom))
    && ['conciso', 'equilibrado', 'detalhado'].includes(String(perfil.detalhamento))
    && typeof perfil.instrucoesPersonalizadas === 'string'
    && perfil.instrucoesPersonalizadas.length <= 2_000
    && (perfil.temperatura === undefined || (
      typeof perfil.temperatura === 'number'
      && Number.isFinite(perfil.temperatura)
      && perfil.temperatura >= 0
      && perfil.temperatura <= 1
    ));
}

export interface ConfiguracaoPrivacidadeIa {
  versao: 1;
  enviarConteudoIntegral: boolean;
}

export const CONFIGURACAO_PRIVACIDADE_IA_PADRAO: ConfiguracaoPrivacidadeIa = {
  versao: 1,
  enviarConteudoIntegral: true,
};

export function configuracaoPrivacidadeIaValida(valor: unknown): valor is ConfiguracaoPrivacidadeIa {
  if (!valor || typeof valor !== 'object') return false;
  const configuracao = valor as Record<string, unknown>;
  return configuracao.versao === 1
    && typeof configuracao.enviarConteudoIntegral === 'boolean';
}

export function deveMascararConteudoIa(configuracao: ConfiguracaoPrivacidadeIa): boolean {
  return !configuracao.enviarConteudoIntegral;
}

export const MENSAGEM_LEGENDA_IA_BLOQUEADA = 'Legenda com IA desativada no Modo protegido. Ative o Conteúdo integral em Modelos de IA.';
export const MENSAGEM_DESCRICAO_IA_BLOQUEADA = 'Descrição com IA desativada no Modo protegido. Ative o Conteúdo integral em Modelos de IA.';

// Main e renderer precisam da mesma regra: divergir faz a interface liberar o que o main bloqueia.
export function interpretarPrivacidadeIa(valor: string | null | undefined): ConfiguracaoPrivacidadeIa {
  if (valor == null) return CONFIGURACAO_PRIVACIDADE_IA_PADRAO;
  let configuracao: unknown = null;
  try {
    configuracao = JSON.parse(valor);
  } catch {
    // Tratado abaixo como qualquer outro formato desconhecido.
  }
  // Sem saber qual foi a escolha salva, o padrão não se aplica e nada é enviado.
  if (!configuracaoPrivacidadeIaValida(configuracao)) throw new Error('PRIVACIDADE_INVALIDA');
  return configuracao;
}

export type QualidadeImagemIa = 'original' | 'alta' | 'equilibrada' | 'economica' | 'muito_economica';

export interface ConfiguracaoImagemIa {
  versao: 1;
  qualidade: QualidadeImagemIa;
}

export const CONFIGURACAO_IMAGEM_IA_PADRAO: ConfiguracaoImagemIa = {
  versao: 1,
  qualidade: 'economica',
};

export function qualidadeImagemIaValida(valor: unknown): valor is QualidadeImagemIa {
  return ['original', 'alta', 'equilibrada', 'economica', 'muito_economica'].includes(String(valor));
}

export function configuracaoImagemIaValida(valor: unknown): valor is ConfiguracaoImagemIa {
  if (!valor || typeof valor !== 'object') return false;
  const configuracao = valor as Record<string, unknown>;
  return configuracao.versao === 1 && qualidadeImagemIaValida(configuracao.qualidade);
}

export interface FragmentoIa {
  id: string;
  texto: string;
}

export interface SolicitacaoIa {
  operationId: string;
  acao: AcaoIa;
  escopo: EscopoIa;
  instrucao?: string;
  contextoResolvido?: string;
  modelo?: string;
  planoId?: string;
  retomadaId?: string;
  fragmentos: FragmentoIa[];
}

export function solicitacaoIaValida(valor: unknown): valor is SolicitacaoIa {
  if (!valor || typeof valor !== 'object') return false;
  const solicitacao = valor as Record<string, unknown>;
  if (
    typeof solicitacao.operationId !== 'string'
    || !solicitacao.operationId.trim()
    || typeof solicitacao.acao !== 'string'
    || !ACOES_IA.includes(solicitacao.acao as AcaoIa)
    || typeof solicitacao.escopo !== 'string'
    || !ESCOPOS_IA.includes(solicitacao.escopo as EscopoIa)
    || (solicitacao.instrucao !== undefined && (typeof solicitacao.instrucao !== 'string' || solicitacao.instrucao.length > 10_000))
    || (solicitacao.contextoResolvido !== undefined && (typeof solicitacao.contextoResolvido !== 'string' || solicitacao.contextoResolvido.length > 200_000))
    || (solicitacao.modelo !== undefined && (typeof solicitacao.modelo !== 'string' || !solicitacao.modelo.trim() || solicitacao.modelo.length > 200))
    || (solicitacao.planoId !== undefined && (typeof solicitacao.planoId !== 'string' || !solicitacao.planoId))
    || (solicitacao.retomadaId !== undefined && (typeof solicitacao.retomadaId !== 'string' || !solicitacao.retomadaId))
    || !Array.isArray(solicitacao.fragmentos)
    || solicitacao.fragmentos.length === 0
  ) return false;

  const ids = new Set<string>();
  return solicitacao.fragmentos.every(fragmento => {
    if (!fragmento || typeof fragmento !== 'object') return false;
    const item = fragmento as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id || ids.has(item.id) || typeof item.texto !== 'string' || !item.texto) return false;
    ids.add(item.id);
    return true;
  });
}

export interface SolicitacaoDescricaoImagemIa {
  operationId: string;
  laudoId: string;
  imagemId: string;
  modo?: 'descricao' | 'legenda';
  /** Substitui o modelo configurado nesta chamada. */
  modelo?: string;
}

export interface ContextoIa {
  configurado: boolean;
  provedor?: 'groq' | 'gemini';
  modelo?: string;
  suportaVisao: boolean;
  /** Provedores com chave salva, cujos modelos podem ser escolhidos no painel. */
  provedoresConfigurados?: ProvedorIa[];
}

export interface SolicitacaoTesteConexaoIa {
  operationId: string;
  provedor: 'groq' | 'gemini';
  apiKey: string;
  modelo: string;
}

export function solicitacaoTesteConexaoIaValida(valor: unknown): valor is SolicitacaoTesteConexaoIa {
  if (!valor || typeof valor !== 'object') return false;
  const solicitacao = valor as Record<string, unknown>;
  return Object.keys(solicitacao).length === 4
    && typeof solicitacao.operationId === 'string'
    && Boolean(solicitacao.operationId.trim())
    && (solicitacao.provedor === 'groq' || solicitacao.provedor === 'gemini')
    // Vazia: o processo principal usa a chave guardada.
    && typeof solicitacao.apiKey === 'string'
    && typeof solicitacao.modelo === 'string'
    && Boolean(solicitacao.modelo.trim());
}

export interface ErroIa {
  codigo:
    | 'CONFIGURACAO_AUSENTE'
    | 'NAO_AUTORIZADO'
    | 'ENTRADA_INVALIDA'
    | 'LIMITE_EXCEDIDO'
    | 'LIMITE_REQUISICOES'
    | 'MODELO_INCOMPATIVEL'
    | 'FORMATO_IMAGEM_NAO_SUPORTADO'
    | 'IMAGEM_MUITO_GRANDE'
    | 'IMAGEM_PROTEGIDA'
    | 'FIGURA_ILEGIVEL'
    | 'FIGURAS_CONTEXTO_GRANDE'
    | 'REQUISICAO_GRANDE'
    | 'CANCELADO'
    | 'TIMEOUT'
    | 'SEM_CONEXAO'
    | 'DNS_INDISPONIVEL'
    | 'REDE_INDISPONIVEL'
    | 'CONEXAO_RECUSADA'
    | 'CONEXAO_INTERROMPIDA'
    | 'CERTIFICADO_TLS_INVALIDO'
    | 'PROXY_AUTENTICACAO'
    | 'PROVEDOR_INDISPONIVEL'
    | 'RESPOSTA_INVALIDA'
    | 'RESPOSTA_VAZIA'
    | 'CONFIRMACAO_NECESSARIA'
    | 'PLANO_ALTERADO'
    | 'RETOMADA_INDISPONIVEL'
    | 'RETOMADA_INVALIDA'
    | 'OPERACAO_EM_ANDAMENTO'
    | 'ERRO_INTERNO';
  mensagem: string;
  retryable: boolean;
  acaoSugerida: string;
}

export type CategoriaLimiteUsoIa = 'requisicoes' | 'tokens' | 'diario' | 'gasto' | 'desconhecido';

export interface LimiteUsoIa {
  provedor: 'groq' | 'gemini';
  categoria: CategoriaLimiteUsoIa;
  tentarNovamenteEm?: number;
  fonteTempo?: 'retry_info' | 'retry_after' | 'cabecalho_provedor';
  identificadorCota?: string;
}

export interface RespostaIa {
  operationId: string;
  fragmentos: FragmentoIa[];
}

export interface PlanoExecucaoIaResumo {
  planoId: string;
  acao: AcaoIa;
  escopo: EscopoIa;
  provedor: 'groq' | 'gemini';
  modelo: string;
  totalLotes: number;
  chamadasBase: number;
  limiteMaximoChamadas: number;
  requerConfirmacao: boolean;
}

export function planoExecucaoIaResumoValido(valor: unknown): valor is PlanoExecucaoIaResumo {
  if (!valor || typeof valor !== 'object') return false;
  const plano = valor as Record<string, unknown>;
  return typeof plano.planoId === 'string'
    && Boolean(plano.planoId)
    && typeof plano.acao === 'string'
    && ACOES_IA.includes(plano.acao as AcaoIa)
    && typeof plano.escopo === 'string'
    && ESCOPOS_IA.includes(plano.escopo as EscopoIa)
    && (plano.provedor === 'groq' || plano.provedor === 'gemini')
    && typeof plano.modelo === 'string'
    && Boolean(plano.modelo)
    && Number.isInteger(plano.totalLotes)
    && (plano.totalLotes as number) > 0
    && plano.chamadasBase === plano.totalLotes
    && Number.isInteger(plano.limiteMaximoChamadas)
    && (plano.limiteMaximoChamadas as number) >= (plano.chamadasBase as number)
    && typeof plano.requerConfirmacao === 'boolean';
}

export interface RetomadaIa {
  retomadaId: string;
  planoId: string;
  lotesConcluidos: number;
  totalLotes: number;
}

export function retomadaIaValida(valor: unknown): valor is RetomadaIa {
  if (!valor || typeof valor !== 'object') return false;
  const retomada = valor as Record<string, unknown>;
  return typeof retomada.retomadaId === 'string'
    && Boolean(retomada.retomadaId)
    && typeof retomada.planoId === 'string'
    && Boolean(retomada.planoId)
    && Number.isInteger(retomada.lotesConcluidos)
    && (retomada.lotesConcluidos as number) > 0
    && Number.isInteger(retomada.totalLotes)
    && (retomada.totalLotes as number) > (retomada.lotesConcluidos as number);
}

export interface RespostaExecucaoIaIpc {
  success: boolean;
  data?: RespostaIa;
  error?: string;
  retomada?: RetomadaIa;
  limiteRequisicoes?: LimiteUsoIa;
}

export type FaseProgressoIa = 'preparando' | 'processando' | 'concluido';

export interface ProgressoIa {
  operationId: string;
  fase: FaseProgressoIa;
  loteAtual: number;
  totalLotes: number;
  tentativa: number;
  chamadasConcluidas: number;
}

export function progressoIaValido(valor: unknown): valor is ProgressoIa {
  if (!valor || typeof valor !== 'object') return false;
  const progresso = valor as Record<string, unknown>;
  return typeof progresso.operationId === 'string'
    && Boolean(progresso.operationId)
    && (progresso.fase === 'preparando' || progresso.fase === 'processando' || progresso.fase === 'concluido')
    && Number.isInteger(progresso.loteAtual)
    && (progresso.loteAtual as number) >= 0
    && Number.isInteger(progresso.totalLotes)
    && (progresso.totalLotes as number) > 0
    && (progresso.loteAtual as number) <= (progresso.totalLotes as number)
    && Number.isInteger(progresso.tentativa)
    && (progresso.tentativa as number) >= 0
    && Number.isInteger(progresso.chamadasConcluidas)
    && (progresso.chamadasConcluidas as number) >= 0
    && (progresso.chamadasConcluidas as number) <= (progresso.totalLotes as number);
}

export interface RespostaDescricaoImagemIa {
  operationId: string;
  descricao: string;
  miniaturaDataUri: string;
  limitePalavras: number;
  excedeuLimite: boolean;
}

export type AcaoPainelIa = AcaoIa | 'descrever_imagem';

/** Seção a que a mensagem se refere, com o rótulo do momento em que foi enviada. */
export interface ContextoMensagemIa {
  chave: string;
  rotulo: string;
}

export interface MensagemPainelIa {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  aplicacao?: 'inserir' | 'substituir';
  acao?: AcaoPainelIa;
  evidencias?: BlocoContextoIa[];
  estadoConsulta?: EstadoConsultaIa;
  modeloConsulta?: string;
  perguntaConsulta?: string;
  recomendacao?: string;
  permiteAplicacao?: boolean;
  proposalId?: string;
  miniaturaDataUri?: string;
  /** Limite de palavras que a descrição não conseguiu respeitar. */
  limiteExcedido?: number;
  /** Destino em que o texto já foi inserido no laudo. */
  inseridaEm?: DestinoDescricaoIa;
  proximaPergunta?: string;
  contexto?: ContextoMensagemIa;
  contextoIndisponivel?: boolean;
  /** Ids das evidências cujo trecho mudou depois da resposta. */
  evidenciasDesatualizadas?: string[];
  figurasConsulta?: FigurasRespostaIa;
  /** A pergunta não foi enviada porque estas figuras não puderam ser lidas. */
  figurasIlegiveis?: number[];
  permiteReenvio?: boolean;
}

export interface SelecaoPainelIa {
  palavras: number;
  /** Explicação de por que o trecho não pode ser reescrito; `null` quando pode. */
  impedimento: string | null;
}

/** Contexto que o perito pode escolher para a pergunta; `id` -1 é o laudo inteiro. */
export interface OpcaoEscopoIa {
  id: number;
  titulo: string;
  /** Profundidade na estrutura do laudo: 0 para seção, 1 para subseção. */
  nivel?: number;
}

export interface EstadoPainelIa {
  revisao: number;
  titulo: string;
  carregando: boolean;
  estadoOperacao?: EstadoOperacaoPainelIa;
  erro: string | null;
  avisoLimite?: { mensagem: string; tentarNovamenteEm?: number } | null;
  editorDisponivel: boolean;
  /** Figura indicada no editor; ausente quando não há indicação. */
  rotuloFigura?: string | null;
  /** Trecho selecionado no editor; ausente quando não há seleção. */
  selecao?: SelecaoPainelIa | null;
  modoAplicacao: 'inserir' | 'substituir';
  progresso: ProgressoIa | null;
  progressoConsulta?: ProgressoConsultaIa | null;
  planoPendente: PlanoExecucaoIaResumo | null;
  retomada: RetomadaIa | null;
  mensagens: MensagemPainelIa[];
  escopos: OpcaoEscopoIa[];
  escopoSelecionado?: number | null;
  modeloSelecionado?: string;
  /** Provedores cujos modelos o painel oferece. */
  provedoresIa?: ProvedorIa[];
  /** Perguntas anteriores que acompanham a próxima pergunta no contexto escolhido. */
  memoriaConsiderada?: number;
  /** Pergunta digitada e não enviada; só é aplicada quando a janela abre. */
  rascunho?: string;
  /** A conversa não pôde ser carregada ou salva no computador. */
  falhaConversa?: string | null;
  /** Ausente quando o contexto não tem figuras. */
  figurasPergunta?: FigurasPerguntaIa | null;
}

export type CamposEstadoPainelIa = Omit<EstadoPainelIa, 'revisao'>;

export interface SnapshotPainelIa {
  tipo: 'snapshot';
  estado: EstadoPainelIa;
}

/** Somente o que mudou na conversa: mensagens novas ou alteradas e ids removidos. */
export interface DiferencaMensagensPainelIa {
  alteradas: MensagemPainelIa[];
  removidas: string[];
}

export interface DeltaPainelIa {
  tipo: 'delta';
  revisao: number;
  alteracoes: Partial<CamposEstadoPainelIa>;
  mensagens?: DiferencaMensagensPainelIa;
}

export type AtualizacaoPainelIa = SnapshotPainelIa | DeltaPainelIa;

const CAMPOS_ESTADO_PAINEL_IA: Array<keyof CamposEstadoPainelIa> = [
  'titulo',
  'carregando',
  'estadoOperacao',
  'erro',
  'avisoLimite',
  'editorDisponivel',
  'rotuloFigura',
  'selecao',
  'modoAplicacao',
  'progresso',
  'progressoConsulta',
  'planoPendente',
  'retomada',
  'mensagens',
  'escopos',
  'escopoSelecionado',
  'modeloSelecionado',
  'provedoresIa',
  'memoriaConsiderada',
  'rascunho',
  'falhaConversa',
  'figurasPergunta',
];

function mensagensPainelIaValidas(valor: unknown): valor is MensagemPainelIa[] {
  return Array.isArray(valor) && valor.every(mensagem => {
    if (!mensagem || typeof mensagem !== 'object') return false;
    const item = mensagem as Record<string, unknown>;
    return typeof item.id === 'string'
      && Boolean(item.id)
      && (item.role === 'user' || item.role === 'assistant')
      && typeof item.content === 'string'
      && typeof item.timestamp === 'number'
      && (item.miniaturaDataUri === undefined || typeof item.miniaturaDataUri === 'string')
      && (item.limiteExcedido === undefined || Number.isInteger(item.limiteExcedido))
      && (item.inseridaEm === undefined || item.inseridaEm === 'cursor' || item.inseridaEm === 'abaixo')
      && proximaPerguntaIaValida(item.proximaPergunta)
      && (item.evidencias === undefined || Array.isArray(item.evidencias))
      && (item.estadoConsulta === undefined || estadoConsultaIaValido(item.estadoConsulta))
      && (item.modeloConsulta === undefined || typeof item.modeloConsulta === 'string')
      && (item.perguntaConsulta === undefined || typeof item.perguntaConsulta === 'string')
      && (item.recomendacao === undefined || typeof item.recomendacao === 'string')
      && (item.contexto === undefined || contextoMensagemIaValido(item.contexto))
      && (item.contextoIndisponivel === undefined || typeof item.contextoIndisponivel === 'boolean')
      && (item.evidenciasDesatualizadas === undefined || textosValidos(item.evidenciasDesatualizadas))
      && (item.figurasConsulta === undefined || figurasRespostaIaValidas(item.figurasConsulta))
      && (item.figurasIlegiveis === undefined || numerosValidos(item.figurasIlegiveis))
      && (item.permiteReenvio === undefined || typeof item.permiteReenvio === 'boolean');
  });
}

function numerosValidos(valor: unknown): valor is number[] {
  return Array.isArray(valor) && valor.every(item => Number.isInteger(item));
}

function figurasRespostaIaValidas(valor: unknown): valor is FigurasRespostaIa {
  if (!valor || typeof valor !== 'object') return false;
  const figuras = valor as Record<string, unknown>;
  return numerosValidos(figuras.enviadas) && numerosValidos(figuras.fora)
    && (figuras.qualidade === undefined || qualidadeImagemIaValida(figuras.qualidade));
}

function figurasPerguntaIaValidas(valor: unknown): valor is FigurasPerguntaIa {
  if (!valor || typeof valor !== 'object') return false;
  const figuras = valor as Record<string, unknown>;
  return Array.isArray(figuras.itens) && figuras.itens.every(item => Boolean(item) && typeof item === 'object'
    && typeof item.chave === 'string' && Number.isInteger(item.numero)
    && typeof item.legenda === 'string' && typeof item.imagemId === 'string')
    && typeof figuras.incluir === 'boolean'
    && textosValidos(figuras.incluidas)
    && Number.isInteger(figuras.limite)
    && typeof figuras.cabemTodas === 'boolean'
    && (figuras.motivo === null || ['sem_visao', 'protegido', 'contexto_grande'].includes(String(figuras.motivo)))
    && qualidadeImagemIaValida(figuras.qualidade)
    && qualidadeImagemIaValida(figuras.qualidadeSalva)
    && (figuras.modeloCompativel === null || (typeof figuras.modeloCompativel === 'object'
      && typeof (figuras.modeloCompativel as { id?: unknown }).id === 'string'
      && typeof (figuras.modeloCompativel as { rotulo?: unknown }).rotulo === 'string'));
}

function textosValidos(valor: unknown): valor is string[] {
  return Array.isArray(valor) && valor.every(item => typeof item === 'string');
}

function contextoMensagemIaValido(valor: unknown): valor is ContextoMensagemIa {
  if (!valor || typeof valor !== 'object') return false;
  const contexto = valor as Record<string, unknown>;
  return typeof contexto.chave === 'string' && typeof contexto.rotulo === 'string';
}

function diferencaMensagensValida(valor: unknown): valor is DiferencaMensagensPainelIa {
  if (!valor || typeof valor !== 'object') return false;
  const diferenca = valor as Record<string, unknown>;
  return mensagensPainelIaValidas(diferenca.alteradas) && textosValidos(diferenca.removidas);
}

function aplicarDiferencaMensagens(atuais: MensagemPainelIa[], diferenca: DiferencaMensagensPainelIa): MensagemPainelIa[] {
  const removidas = new Set(diferenca.removidas);
  const alteradas = new Map(diferenca.alteradas.map(mensagem => [mensagem.id, mensagem]));
  const mantidas = atuais
    .filter(mensagem => !removidas.has(mensagem.id))
    .map(mensagem => {
      const nova = alteradas.get(mensagem.id);
      alteradas.delete(mensagem.id);
      return nova ?? mensagem;
    });
  return [...mantidas, ...alteradas.values()];
}

function escoposPainelIaValidos(valor: unknown): valor is EstadoPainelIa['escopos'] {
  return Array.isArray(valor) && valor.every(escopo => {
    if (!escopo || typeof escopo !== 'object') return false;
    const item = escopo as Record<string, unknown>;
    return Number.isInteger(item.id) && typeof item.titulo === 'string'
      && (item.nivel === undefined || (Number.isInteger(item.nivel) && (item.nivel as number) >= 0));
  });
}

function campoEstadoPainelIaValido(campo: keyof CamposEstadoPainelIa, valor: unknown): boolean {
  switch (campo) {
    case 'titulo': return typeof valor === 'string';
    case 'avisoLimite': return valor === undefined || valor === null || (
      typeof valor === 'object'
      && typeof (valor as { mensagem?: unknown }).mensagem === 'string'
      && (!('tentarNovamenteEm' in valor)
        || (valor as { tentarNovamenteEm?: unknown }).tentarNovamenteEm === undefined
        || Number.isFinite((valor as { tentarNovamenteEm?: unknown }).tentarNovamenteEm))
    );
    case 'carregando':
    case 'editorDisponivel': return typeof valor === 'boolean';
    case 'rotuloFigura': return valor === undefined || valor === null || typeof valor === 'string';
    case 'selecao': return valor === undefined || valor === null || (
      typeof valor === 'object'
      && Number.isInteger((valor as { palavras?: unknown }).palavras)
      && ((valor as { impedimento?: unknown }).impedimento === null
        || typeof (valor as { impedimento?: unknown }).impedimento === 'string')
    );
    case 'estadoOperacao': return valor === undefined || ['ocioso', 'preparando', 'analisando', 'consolidando', 'verificando', 'concluido', 'insuficiente', 'conflitante', 'cancelado', 'erro'].includes(String(valor));
    case 'erro': return valor === null || typeof valor === 'string';
    case 'modoAplicacao': return valor === 'inserir' || valor === 'substituir';
    case 'progresso': return valor === null || progressoIaValido(valor);
    case 'progressoConsulta': return valor === undefined || valor === null || progressoConsultaIaValido(valor);
    case 'planoPendente': return valor === null || planoExecucaoIaResumoValido(valor);
    case 'retomada': return valor === null || retomadaIaValida(valor);
    case 'mensagens': return mensagensPainelIaValidas(valor);
    case 'escopos': return escoposPainelIaValidos(valor);
    case 'escopoSelecionado': return valor === null || Number.isInteger(valor);
    case 'modeloSelecionado': return valor === undefined || (typeof valor === 'string' && Boolean(valor));
    case 'provedoresIa': return valor === undefined || (Array.isArray(valor) && valor.every(item => PROVEDORES_IA.includes(item as ProvedorIa)));
    case 'memoriaConsiderada': return valor === undefined || Number.isInteger(valor);
    case 'rascunho': return valor === undefined || (typeof valor === 'string' && valor.length <= 10_000);
    case 'falhaConversa': return valor === undefined || valor === null || typeof valor === 'string';
    case 'figurasPergunta': return valor === undefined || valor === null || figurasPerguntaIaValidas(valor);
  }
}

export function estadoPainelIaValido(valor: unknown): valor is EstadoPainelIa {
  if (!valor || typeof valor !== 'object') return false;
  const estado = valor as Record<string, unknown>;
  return Number.isInteger(estado.revisao)
    && (estado.revisao as number) > 0
    // O contexto pode estar ausente antes de ser escolhido; presente, precisa ser válido.
    && CAMPOS_ESTADO_PAINEL_IA.every(campo => (campo === 'escopoSelecionado' && !(campo in estado))
      || campoEstadoPainelIaValido(campo, estado[campo]));
}

export function atualizacaoPainelIaValida(valor: unknown): valor is AtualizacaoPainelIa {
  if (!valor || typeof valor !== 'object') return false;
  const atualizacao = valor as Record<string, unknown>;
  if (atualizacao.tipo === 'snapshot') return estadoPainelIaValido(atualizacao.estado);
  if (atualizacao.tipo !== 'delta'
    || !Number.isInteger(atualizacao.revisao)
    || (atualizacao.revisao as number) <= 0
    || !atualizacao.alteracoes
    || typeof atualizacao.alteracoes !== 'object') return false;

  const alteracoes = atualizacao.alteracoes as Record<string, unknown>;
  const campos = Object.keys(alteracoes);
  if (atualizacao.mensagens !== undefined && !diferencaMensagensValida(atualizacao.mensagens)) return false;
  return (campos.length > 0 || atualizacao.mensagens !== undefined)
    && campos.every(campo => CAMPOS_ESTADO_PAINEL_IA.includes(campo as keyof CamposEstadoPainelIa)
      && campoEstadoPainelIaValido(campo as keyof CamposEstadoPainelIa, alteracoes[campo]));
}

export function aplicarAtualizacaoPainelIa(
  estadoAtual: EstadoPainelIa | null,
  atualizacao: AtualizacaoPainelIa,
): { estado: EstadoPainelIa | null; requerRessincronizacao: boolean } {
  if (atualizacao.tipo === 'snapshot') {
    return {
      estado: !estadoAtual || atualizacao.estado.revisao > estadoAtual.revisao
        ? atualizacao.estado
        : estadoAtual,
      requerRessincronizacao: false,
    };
  }
  if (!estadoAtual) return { estado: null, requerRessincronizacao: true };
  if (atualizacao.revisao <= estadoAtual.revisao) {
    return { estado: estadoAtual, requerRessincronizacao: false };
  }
  if (atualizacao.revisao !== estadoAtual.revisao + 1) {
    return { estado: estadoAtual, requerRessincronizacao: true };
  }
  const estado = { ...estadoAtual, ...atualizacao.alteracoes, revisao: atualizacao.revisao };
  return {
    estado: atualizacao.mensagens
      ? { ...estado, mensagens: aplicarDiferencaMensagens(estado.mensagens, atualizacao.mensagens) }
      : estado,
    requerRessincronizacao: false,
  };
}

export type ComandoPainelIa =
  | { tipo: 'executar_acao'; acao: AcaoIa; complemento?: string }
  | { tipo: 'enviar_pedido_livre'; mensagem: string }
  | { tipo: 'perguntar_documento_completo'; pergunta: string }
  | { tipo: 'reenviar_mensagem'; mensagemId: string; semIlegiveis?: boolean }
  | { tipo: 'definir_figuras'; incluir: boolean; chaves?: string[] }
  | { tipo: 'definir_qualidade_figuras'; manterOriginal: boolean }
  | { tipo: 'limpar_conversa' }
  | { tipo: 'repetir_conversa' }
  | { tipo: 'aplicar_resposta'; mensagemId: string }
  | { tipo: 'navegar_evidencia'; evidencia: BlocoContextoIa }
  | { tipo: 'cancelar_operacao' }
  | { tipo: 'retomar_operacao' }
  | { tipo: 'confirmar_execucao' }
  | { tipo: 'cancelar_confirmacao' }
  | { tipo: 'descrever_imagem' }
  | { tipo: 'inserir_descricao'; mensagemId: string; destino: DestinoDescricaoIa; texto: string }
  | { tipo: 'liberar_insercao'; mensagemId: string }
  | { tipo: 'remover_figura' }
  | { tipo: 'solicitar_ressincronizacao' }
  | { tipo: 'selecionar_escopo'; indice: number }
  | { tipo: 'selecionar_modelo'; modelo: string }
  | { tipo: 'atualizar_rascunho'; texto: string };

export function comandoPainelIaValido(valor: unknown): valor is ComandoPainelIa {
  if (!valor || typeof valor !== 'object') return false;
  const comando = valor as Record<string, unknown>;
  if (comando.tipo === 'executar_acao') {
    return typeof comando.acao === 'string' && ACOES_IA.includes(comando.acao as AcaoIa)
      && (comando.complemento === undefined || (typeof comando.complemento === 'string' && comando.complemento.length <= 2_000));
  }
  if (comando.tipo === 'enviar_pedido_livre') return typeof comando.mensagem === 'string' && comando.mensagem.trim().length > 0;
  if (comando.tipo === 'perguntar_documento_completo') return typeof comando.pergunta === 'string' && Boolean(comando.pergunta.trim());
  if (comando.tipo === 'reenviar_mensagem') {
    return typeof comando.mensagemId === 'string' && Boolean(comando.mensagemId)
      && (comando.semIlegiveis === undefined || typeof comando.semIlegiveis === 'boolean');
  }
  if (comando.tipo === 'aplicar_resposta' || comando.tipo === 'liberar_insercao') return typeof comando.mensagemId === 'string' && Boolean(comando.mensagemId);
  if (comando.tipo === 'definir_figuras') {
    return typeof comando.incluir === 'boolean' && (comando.chaves === undefined || textosValidos(comando.chaves));
  }
  if (comando.tipo === 'definir_qualidade_figuras') return typeof comando.manterOriginal === 'boolean';
  if (comando.tipo === 'inserir_descricao') {
    return typeof comando.mensagemId === 'string' && Boolean(comando.mensagemId)
      && (comando.destino === 'cursor' || comando.destino === 'abaixo')
      && typeof comando.texto === 'string' && Boolean(comando.texto.trim()) && comando.texto.length <= 20_000;
  }
  if (comando.tipo === 'navegar_evidencia') return blocoContextoIaValido(comando.evidencia);
  if (comando.tipo === 'cancelar_operacao'
    || comando.tipo === 'retomar_operacao'
    || comando.tipo === 'limpar_conversa'
    || comando.tipo === 'repetir_conversa'
    || comando.tipo === 'confirmar_execucao'
    || comando.tipo === 'cancelar_confirmacao'
    || comando.tipo === 'descrever_imagem'
    || comando.tipo === 'remover_figura'
    || comando.tipo === 'solicitar_ressincronizacao') return true;
  if (comando.tipo === 'selecionar_escopo') return Number.isInteger(comando.indice);
  if (comando.tipo === 'atualizar_rascunho') return typeof comando.texto === 'string' && comando.texto.length <= 10_000;
  return comando.tipo === 'selecionar_modelo' && typeof comando.modelo === 'string' && Boolean(comando.modelo.trim()) && comando.modelo.length <= 200;
}
