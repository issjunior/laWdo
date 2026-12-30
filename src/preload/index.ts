import type { ApiBkpLaudo, ApiGoogleDrive } from './types.js';
import type { ContextoWizardLaudo, PecaIncorporadaCalculada, RespostasIncorporadas } from '../shared/types/laudo-bkp.types.js';
import type { ConsultaIdentificacaoRepGdl } from '../shared/gdl/natureza-exame.js';
import type { AvisoReiteracaoGdl } from '../shared/gdl/reiteracao.js';
import type { RepsMesmoCasoGdl } from './types.js';
import type { EstadoConexaoGdl } from './types.js';
import type { SalvarTemplateCompletoInput, CriarSecaoTemplateInput, AtualizarSecaoTemplateInput } from '../shared/types/template.types.js';
import { contextBridge, ipcRenderer } from 'electron';
import type { SugestoesCorretor } from '../shared/types/corretor.types.js';
import type { ApiCorretor } from './types.js';
import type { ApiCroqui, ApiCroquiLaudo, ApiCroquiModelo } from '../shared/types/croqui.types.js';
import type { ProjetilPersonalizadoEntrada, ProjetilReferencia } from '../shared/types/projetil.types.js';
import type { FalhaPdf } from '../shared/types/pdf.types.js';
import type { FalhaImagemImpressao } from '../shared/types/imagem-laudo.types.js';
import type { SolicitacaoTranscricaoIa, TranscricaoIa } from '../shared/types/ia-ditado.types.js';
import type { EstadoPainelFiguras } from '../shared/figura/painel.js';
import type {
  AtualizacaoPainelIa,
  ContextoIa,
  LimiteUsoIa,
  PerfilRespostaIa,
  PlanoExecucaoIaResumo,
  RespostaDescricaoImagemIa,
  RespostaExecucaoIaIpc,
  RespostaConsultaIa,
  ComandoPainelIa,
  SolicitacaoDescricaoImagemIa,
  SolicitacaoIa,
  SolicitacaoConsultaIa,
  SolicitacaoTesteConexaoIa,
  ProgressoIa,
  ProgressoConsultaIa,
} from '../shared/types/ia.types.js';
import type { ConversaIaCarregada, MensagemConversaIa, RespostaConversaIa } from '../shared/types/conversa-ia.types.js';
import type {
  ApiCredenciaisGdl,
  DashboardResponse,
  ImportarArquivoResponse,
  SalvarTemplateCompletoResponse,
  UserFilters,
  PaginationOptions,
  UserCreateData,
  UserUpdateData,
  UserProfileUpdateData,
  UserResponse,
  RespostaGdl,
  PaginatedUserResponse,
  UserAvatarResponse,
  SolicitanteFilters,
  SolicitanteCreateData,
  SolicitanteUpdateData,
  TipoExameCreateData,
  TipoExameUpdateData
} from './types.js';
import type {
  DashboardConsultaLaudosEntrada,
  DashboardConsultaLaudosResultado,
  DashboardProducaoLaudosEntrada,
  DashboardProducaoLaudosResultado,
  DashboardCronologiaLaudo,
  DashboardResumo,
} from '../types/dashboard.js';
import type { ResultadoImportacaoGdl } from '../shared/types/gdl-importacao.types.js';
import type { SnapshotMinhasRepsGdl } from '../shared/types/gdl-minhas-reps.types.js';
import type { AplicarAtualizacaoRepGdlEntrada, PreviaAtualizacaoRepGdl, PreviaBlocoGdl, ResultadoAtualizacaoRepGdl } from '../shared/types/atualizacao-rep-gdl.types.js';
import type { ListaImagensRepGdl, MiniaturaArquivoRepGdl, ProgressoListaFotosGdl, ResultadoCapturaImagensLaudoGdl } from '../shared/types/gdl-arquivos.types.js';
import type {
  AtualizarOrdemImagemLaudoEntrada,
  ImagemLaudoPersistida,
  ImagemLaudoResumo,
  ImagemEstagiadaLaudo,
  ImagemPreparadaEditor,
  MiniaturaImagemLaudo,
  ResultadoReconciliacaoImagensLaudo,
  SalvarImagemLaudoEntrada,
} from '../shared/types/imagem-laudo.types.js';
import type { AutorizacaoReinicioAtualizacao, EstadoAtualizacaoResposta, FalhaAtualizacao, ProgressoAtualizacao, RespostaAtualizacao } from '../shared/atualizacao/atualizacao.types.js';
import type { AmostraDesempenho, EstadoCapturaDesempenho, EventoDesempenhoEntrada } from '../shared/desempenho/contratos.js';
import type { EstadoCapturaLogs, ResumoCapturaLogs, SondaCapturaLogs } from '../shared/captura-logs/contratos.js';
import type { EventoEditorLaudo } from '../shared/diagnostico/contratos.js';
import type { LaudoConteudo, LaudoResumoLista } from '../shared/types/laudo.types.js';
import type { PersonalizacaoLaudo } from '../shared/configuracoes/apresentacao-laudo.js';

// O preload sandboxado não pode carregar módulos locais em tempo de execução.
function progressoIaValidoNoPreload(valor: unknown): valor is ProgressoIa {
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

function progressoConsultaIaValidoNoPreload(valor: unknown): valor is ProgressoConsultaIa {
  if (!valor || typeof valor !== 'object') return false;
  const progresso = valor as Record<string, unknown>;
  return typeof progresso.operationId === 'string' && Boolean(progresso.operationId)
    && ['preparando', 'analisando', 'consolidando', 'verificando'].includes(String(progresso.fase));
}

function progressoAtualizacaoValidoNoPreload(valor: unknown): valor is ProgressoAtualizacao {
  if (!valor || typeof valor !== 'object') return false;
  const progresso = valor as Record<string, unknown>;
  return Number.isInteger(progresso.percentual) && (progresso.percentual as number) >= 0 && (progresso.percentual as number) <= 100
    && ['verificando', 'baixando', 'validando', 'confirmando', 'backup', 'agendando', 'conferindo_pacote', 'abrindo_instalador', 'reiniciando'].includes(String(progresso.etapa))
    && typeof progresso.descricao === 'string'
    && [progresso.atual, progresso.total].every(valorContagem => valorContagem === undefined || (Number.isInteger(valorContagem) && (valorContagem as number) >= 0));
}

function estadoAtualizacaoValidoNoPreload(valor: unknown): valor is EstadoAtualizacaoResposta {
  if (!valor || typeof valor !== 'object') return false;
  const estado = valor as Record<string, unknown>;
  return typeof estado.versaoInstalada === 'string'
    && ['ociosa', 'verificando', 'disponivel', 'baixando', 'baixada', 'aguardando_reinicio', 'instalando', 'concluida', 'falhou'].includes(String(estado.estado));
}

function progressoListaFotosGdlValidoNoPreload(valor: unknown): valor is ProgressoListaFotosGdl {
  if (!valor || typeof valor !== 'object') return false;
  const progresso = valor as Record<string, unknown>;
  return typeof progresso.laudoId === 'string' && Boolean(progresso.laudoId)
    && ['consultando', 'baixando', 'preparando'].includes(String(progresso.fase))
    && typeof progresso.descricao === 'string'
    && (progresso.percentual === null || (typeof progresso.percentual === 'number' && progresso.percentual >= 0 && progresso.percentual <= 100))
    && typeof progresso.bytesRecebidos === 'number' && progresso.bytesRecebidos >= 0
    && (progresso.totalBytes === null || (typeof progresso.totalBytes === 'number' && progresso.totalBytes >= 0));
}

function autorizacaoReinicioValida(valor: unknown): valor is AutorizacaoReinicioAtualizacao {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
  const resposta = valor as Record<string, unknown>;
  return typeof resposta.autorizado === 'boolean'
    && Array.isArray(resposta.impedimentos)
    && resposta.impedimentos.every(impedimento => typeof impedimento === 'string' && impedimento.length <= 200);
}

// Tipo para entrada de log do sistema
interface LogEntry {
  id: string;
  timestamp: string;
  level: 'error' | 'warn' | 'info' | 'debug';
  message: string;
}

type IpcPayload = unknown;
type IpcParams = unknown[];
type IpcResult = unknown;
type PacoteTemplateResponse = { success: boolean; data?: IpcPayload; nome?: string; error?: string };
type RespostaExclusaoComSenha = UserResponse & { senhaRecusada?: boolean; esperaMs?: number };
type BackupResponse = { success: boolean; path?: string; error?: string; canceled?: boolean; esperaMs?: number };
type TipoBackup = 'completo' | 'configuracao';
type PreviaBackup = Record<string, unknown>;
type ListaAuditoriaResponse = { success: boolean; data?: IpcPayload[]; temProxima?: boolean; proximoCursor?: string; error?: string };
type TimelineResponse = { success: boolean; data?: IpcPayload[]; error?: string };
type ExportacaoLaudoParams = {
  laudoId: string;
  formato: 'pdf' | 'docx' | 'odt';
  html: string;
  estrutura?: IpcPayload;
  cabecalho?: IpcPayload;
  cabecalhoPaginasHtml?: string;
  margens?: IpcPayload;
};

// Tipos para a API exposta
export interface IpcAPI {
  corretor: ApiCorretor;
  croqui: ApiCroqui;
  croquiLaudo: ApiCroquiLaudo;
  croquiModelo: ApiCroquiModelo;
  projetil: {
    listarPersonalizados: () => Promise<{ success: boolean; data?: ProjetilReferencia[]; error?: string }>;
    salvarPersonalizado: (dados: ProjetilPersonalizadoEntrada, id?: string) => Promise<{ success: boolean; data?: ProjetilReferencia; error?: string }>;
    excluirPersonalizado: (id: string) => Promise<{ success: boolean; error?: string }>;
    importarCsv: (texto: string) => Promise<{ success: boolean; data?: number; error?: string }>;
  };
  // Utilitários
  ping: () => Promise<string>;
  getAppInfo: () => Promise<{
    version: string;
    name: string;
    platform: string;
    osVersion: string;
    arch: string;
    memory: string;
    dbVersion: number;
  }>;
  copiarEmailContato: () => Promise<{ success: boolean }>;

  // Logs
  logInfo: (module: string, message: string) => void;
  logError: (module: string, message: string, error?: IpcPayload) => void;
  logWarning: (module: string, message: string) => void;

  // Sistema
  restartApp: () => Promise<void>;
  closeApp: () => Promise<void>;
  protegerFechamento: (ativo: boolean) => void;
  onSolicitarFechamento: (callback: () => void) => () => void;
  confirmarFechamento: () => Promise<void>;
  cancelarFechamento: () => Promise<void>;
  openDevTools: () => void;
  atualizarBarraTitulo: (cores: { cor: string; corSimbolo: string }) => Promise<void>;

  // Autenticação
  login: (username: string, password: string) => Promise<{ success: boolean; user?: IpcPayload; error?: string; esperaMs?: number }>;
  logout: () => Promise<{ success: boolean }>;
  verifyPassword: (password: string) => Promise<{ success: boolean; valid: boolean; error?: string; esperaMs?: number }>;

  // Usuários
  user: {
    findAll: (filters?: UserFilters, options?: PaginationOptions) => Promise<PaginatedUserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    create: (userData: UserCreateData) => Promise<UserResponse>;
    update: (id: string, updateData: UserUpdateData) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
    findByEmail: (email: string) => Promise<UserResponse>;
    findActivePeritos: () => Promise<UserResponse>;
    temUsuarios: () => Promise<UserResponse<boolean>>;
    updateProfile: (profileData: UserProfileUpdateData) => Promise<UserResponse & { esperaMs?: number }>;
    uploadAvatar: (base64Data: string) => Promise<UserAvatarResponse>;
    getAvatar: () => Promise<UserAvatarResponse>;
  };

  // Solicitantes
  solicitante: {
    findAll: (filters?: SolicitanteFilters, options?: PaginationOptions) => Promise<UserResponse>;
    findAllSemFiltroStatus: (filters?: SolicitanteFilters, options?: PaginationOptions) => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    create: (solicitanteData: SolicitanteCreateData) => Promise<UserResponse>;
    update: (id: string, updateData: SolicitanteUpdateData) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
    hardDelete: (id: string) => Promise<UserResponse>;
    toggleStatus: (id: string) => Promise<UserResponse>;
    findByTipo: (tipo: string) => Promise<UserResponse>;
    findTipos: () => Promise<UserResponse>;
    findAtivos: (filters?: { tipo?: string }, options?: PaginationOptions) => Promise<UserResponse>;
  };

  // Tipos de Exame
  tipoExame: {
    findAll: () => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    create: (tipoExameData: TipoExameCreateData) => Promise<UserResponse>;
    update: (id: string, updateData: TipoExameUpdateData) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
    findComTemplate: () => Promise<UserResponse>;
    atualizarTemplate: (id: string, template: string) => Promise<UserResponse>;
    obterTemplate: (id: string) => Promise<UserResponse>;
    toggleStatus: (id: string) => Promise<UserResponse>;
    findAllSemFiltroStatus: () => Promise<UserResponse>;
  };

  // REPs
  rep: {
    findAll: () => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    findByNumero: (numero: string) => Promise<UserResponse>;
    create: (data: IpcPayload) => Promise<UserResponse>;
    update: (id: string, data: IpcPayload) => Promise<UserResponse>;
    delete: (id: string, senha?: string) => Promise<RespostaExclusaoComSenha>;
    updateStatus: (id: string, status: string) => Promise<UserResponse>;
  };

  dashboard: {
    resumo: () => Promise<DashboardResponse<DashboardResumo>>;
    cronologiaLaudo: (laudoId: string) => Promise<DashboardResponse<DashboardCronologiaLaudo | null>>;
    consultarLaudos: (entrada: DashboardConsultaLaudosEntrada) => Promise<DashboardResponse<DashboardConsultaLaudosResultado>>;
    producaoLaudos: (entrada?: DashboardProducaoLaudosEntrada) => Promise<DashboardResponse<DashboardProducaoLaudosResultado[]>>;
  };

  // Configurações
  configuracao: {
    obter: (chave: string) => Promise<UserResponse>;
    salvar: (chave: string, valor: string, tipo?: string, descricao?: string) => Promise<UserResponse>;
  };

  // Rede
  rede: {
    estadoProxy: () => Promise<UserResponse>;
    salvarCredenciaisProxy: (usuario: string, senha: string) => Promise<UserResponse>;
    removerCredenciaisProxy: () => Promise<UserResponse>;
    onAutenticacaoNecessaria: (callback: (aviso: import('../shared/types/rede.types.js').AvisoProxyRede) => void) => () => void;
  };

  // GDL
  gdl: ApiCredenciaisGdl & {
    obterEstadoCredenciais: (ambiente: 'producao' | 'homologacao') => Promise<RespostaGdl<{ configuradas: boolean; cpfValido: boolean; login: string; cpfUsuario: string; protegida: boolean; ilegiveis: boolean }>>;
    salvarCredenciais: (ambiente: 'producao' | 'homologacao', credenciais: { login: string; senha: string; cpfUsuario: string }) => Promise<RespostaGdl>;
    obterEstadoConexao: () => Promise<RespostaGdl<EstadoConexaoGdl>>;
    verificarConexao: () => Promise<RespostaGdl<EstadoConexaoGdl>>;
    onEstadoConexaoAlterado: (callback: (estado: EstadoConexaoGdl) => void) => () => void;
    confirmarCertificado: (impressaoDigital: string) => Promise<RespostaGdl>;
    consultarRepsMesmoCaso: (laudoId: string) => Promise<RespostaGdl<RepsMesmoCasoGdl>>;
    copiarEmailSuporte: () => Promise<RespostaGdl<{ email: string }>>;
    obterPreferenciaListagem: () => Promise<RespostaGdl<{ habilitada: boolean }>>;
    definirPreferenciaListagem: (habilitada: boolean) => Promise<RespostaGdl<{ habilitada: boolean }>>;
    obterAvisosReiteracao: () => Promise<RespostaGdl<AvisoReiteracaoGdl[]>>;
    onAvisosAlterados: (callback: (reiniciar: boolean) => void) => () => void;
    obterMinhasRepsCache: () => Promise<RespostaGdl<SnapshotMinhasRepsGdl | null>>;
    atualizarMinhasRepsCache: (forcar: boolean) => Promise<RespostaGdl<SnapshotMinhasRepsGdl>>;
    testarConexao: (ambiente?: string) => Promise<RespostaGdl>;
    obterValidacaoSessao: (ambiente?: string) => Promise<RespostaGdl>;
    limparValidacaoSessao: (ambiente?: string) => Promise<RespostaGdl>;
    validarCredenciais: (ambiente: string, credenciais: { login: string; senha: string; cpfUsuario?: string }, numero: string, ano: string) => Promise<RespostaGdl>;
    identificarRep: (numero: string, ano: string, naturezaLista?: string) => Promise<RespostaGdl<ConsultaIdentificacaoRepGdl>>;
    completarConsultaRep: (consultaId: string, abrirDetalhes: boolean) => Promise<RespostaGdl<ConsultaIdentificacaoRepGdl>>;
    descartarConsultaRep: () => Promise<RespostaGdl>;
    converterConsultaRep: (consultaId: string, tipoExameId: string) => Promise<RespostaGdl<ResultadoImportacaoGdl>>;
    consultarRep: (numero: string, ano: string) => Promise<RespostaGdl<ResultadoImportacaoGdl>>;
    completarAtualizacaoRep: (repId: string, consultaId: string, abrirDetalhes: boolean) => Promise<RespostaGdl<PreviaAtualizacaoRepGdl>>;
    prepararAtualizacaoRep: (repId: string) => Promise<RespostaGdl<PreviaAtualizacaoRepGdl>>;
    aplicarAtualizacaoRep: (entrada: AplicarAtualizacaoRepGdlEntrada) => Promise<RespostaGdl<ResultadoAtualizacaoRepGdl>>;
    prepararBlocoCondicional: (laudoId: string, origem: string, consultaConfirmada: string | null) => Promise<RespostaGdl<PreviaBlocoGdl>>;
    aplicarBlocoCondicional: (operacaoId: string) => Promise<RespostaGdl<void>>;
    listarImagensLaudo: (laudoId: string) => Promise<RespostaGdl<ListaImagensRepGdl>>;
    obterMiniaturasImagensLaudo: (laudoId: string, sessaoId: string, idsSelecao: string[]) => Promise<RespostaGdl<MiniaturaArquivoRepGdl[]>>;
    onProgressoImagensLaudo: (callback: (progresso: ProgressoListaFotosGdl) => void) => () => void;
    capturarImagensLaudo: (laudoId: string, sessaoId: string, idsSelecao: string[], permitirDuplicadas?: boolean) => Promise<RespostaGdl<ResultadoCapturaImagensLaudoGdl>>;
    fecharSessaoImagensLaudo: (laudoId: string, sessaoId: string) => Promise<RespostaGdl>;
  };

  // Placeholder para outras APIs que serão implementadas

  // Placeholders
  categoria: {
    findAll: () => Promise<UserResponse>;
    findArvore: () => Promise<UserResponse>;
    create: (data: IpcPayload) => Promise<UserResponse>;
    update: (id: string, data: IpcPayload) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
  };

  placeholder: {
    findAll: () => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    create: (data: IpcPayload) => Promise<UserResponse>;
    update: (id: string, data: IpcPayload) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
  };

  // Templates
  template: {
    findAll: () => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    findByTipoExame: (tipoExameId: string) => Promise<UserResponse>;
    statusIntegrados: () => Promise<UserResponse>;
    create: (data: IpcPayload) => Promise<UserResponse>;
    update: (id: string, data: IpcPayload) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
    findSecoes: (templateId: string) => Promise<UserResponse>;
    createSecao: (data: CriarSecaoTemplateInput) => Promise<UserResponse>;
    updateSecao: (id: string, data: AtualizarSecaoTemplateInput) => Promise<UserResponse>;
    deleteSecao: (id: string) => Promise<UserResponse>;
    reordenarSecoes: (templateId: string, idsOrdenados: string[]) => Promise<UserResponse>;
    previewPDF: (html: string, margins?: { top: number; right: number; bottom: number; left: number }, headerTemplate?: string, titulo?: string) => Promise<UserResponse>;
    importarArquivo: () => Promise<ImportarArquivoResponse>;
    exportarPacote: (templateId: string) => Promise<UserResponse>;
    selecionarPacote: () => Promise<PacoteTemplateResponse>;
    importarPacote: (caminho: string, criarTipo: boolean) => Promise<PacoteTemplateResponse>;
    clonar: (templateId: string) => Promise<UserResponse>;
    salvarCompleto: (dados: SalvarTemplateCompletoInput) => Promise<SalvarTemplateCompletoResponse>;
  };

  // Laudos
  laudo: ApiBkpLaudo & {
    obterBlocoCondicionalOriginal: (laudoId: string, origem: string) => Promise<UserResponse<string>>;
    contextoWizard: (laudoId: string) => Promise<UserResponse<ContextoWizardLaudo | null>>;
    calcularPecasWizard: (laudoId: string, respostas: RespostasIncorporadas, wizardId?: string) => Promise<UserResponse<PecaIncorporadaCalculada[]>>;
    findAll: () => Promise<UserResponse<LaudoResumoLista[]>>;
    findAllByRepId: (repId: string) => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse<LaudoConteudo | null>>;
    findByRepId: (repId: string) => Promise<UserResponse>;
    updateConteudo: (laudoId: string, conteudo: string) => Promise<UserResponse>;
    atualizarApresentacao: (laudoId: string, personalizacao: PersonalizacaoLaudo) => Promise<UserResponse>;
    create: (data: { rep_id: string; template_id: string }) => Promise<UserResponse>;
    delete: (laudoId: string, senha?: string) => Promise<RespostaExclusaoComSenha>;
    updateStatus: (laudoId: string, status: string) => Promise<UserResponse>;
    gerarWizard: (params: IpcPayload) => Promise<UserResponse>;
    salvarProgressoWizard: (laudoId: string, respostas: IpcPayload) => Promise<UserResponse>;
    getRespostasWizard: (laudoId: string) => Promise<UserResponse>;
    exportar: (params: ExportacaoLaudoParams) => Promise<UserResponse & { falhaPdf?: FalhaPdf }>;
    verificarLibreOffice: () => Promise<UserResponse>;
    sincronizarSecoes: (laudoId: string) => Promise<UserResponse>;
  };

  googleDrive: Pick<ApiGoogleDrive, 'estadoRapido' | 'estado' | 'resumoCache' | 'resumo' | 'conectar' | 'cancelarConexao' | 'desconectar' | 'abrirPasta' | 'abrirPastaCopia' | 'definirEnvioAutomatico' | 'listarCopias' | 'listarLaudosConcluidos' | 'enviarLaudo' | 'verificar' | 'cancelarVerificacao' | 'onProgressoVerificacao' | 'prepararVisualizacao' | 'analisarRestauracao' | 'confirmarRestauracao' | 'cancelarRestauracao' | 'moverParaLixeira'>;

  // Wizard
  wizard: {
    findAll: () => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    findByTipoExame: (tipoExameId: string) => Promise<UserResponse>;
    create: (data: IpcPayload) => Promise<UserResponse>;
    update: (id: string, data: IpcPayload) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
    getArvore: (wizardId: string) => Promise<UserResponse>;
    saveArvore: (wizardId: string, arvore: IpcPayload) => Promise<UserResponse>;
  };

  // Peças (Banco de Peças)
  categoriaPeca: {
    findAll: () => Promise<UserResponse>;
    findArvore: () => Promise<UserResponse>;
    create: (data: IpcPayload) => Promise<UserResponse>;
    update: (id: string, data: IpcPayload) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
  };

  peca: {
    findAll: () => Promise<UserResponse>;
    findById: (id: string) => Promise<UserResponse>;
    create: (data: IpcPayload) => Promise<UserResponse>;
    update: (id: string, data: IpcPayload) => Promise<UserResponse>;
    delete: (id: string) => Promise<UserResponse>;
    search: (query: string) => Promise<UserResponse>;
    findByCategoria: (categoriaId: string) => Promise<UserResponse>;
    findByCategoriaRecursiva: (categoriaId: string) => Promise<UserResponse>;
  };

  // Regras do Wizard
  regraWizard: {
    findByWizard: (wizardId: string) => Promise<UserResponse>;
    save: (regras: IpcPayload[]) => Promise<UserResponse>;
    calcularPecas: (wizardId: string, respostas: IpcPayload) => Promise<UserResponse>;
  };

  // IA
  ia: {
    obterEstadoCredenciais: () => Promise<UserResponse<{ groqConfigurada: boolean; geminiConfigurada: boolean; protegida: boolean }>>;
    salvarCredenciais: (credenciais: { groq?: string; gemini?: string }) => Promise<UserResponse>;
    obterContexto: () => Promise<UserResponse<ContextoIa>>;
    obterPerfil: () => Promise<UserResponse<PerfilRespostaIa>>;
    salvarPerfil: (perfil: PerfilRespostaIa) => Promise<UserResponse>;
    planejar: (solicitacao: SolicitacaoIa) => Promise<UserResponse<PlanoExecucaoIaResumo>>;
    executar: (solicitacao: SolicitacaoIa) => Promise<RespostaExecucaoIaIpc>;
    consultar: (solicitacao: SolicitacaoConsultaIa) => Promise<UserResponse<RespostaConsultaIa>>;
    transcreverAudio: (solicitacao: SolicitacaoTranscricaoIa) => Promise<UserResponse<TranscricaoIa> & { limiteRequisicoes?: LimiteUsoIa }>;
    descreverImagem: (solicitacao: SolicitacaoDescricaoImagemIa) => Promise<UserResponse<RespostaDescricaoImagemIa>>;
    cancelar: (operationId: string) => Promise<UserResponse>;
    descartarRetomada: (retomadaId: string) => Promise<UserResponse>;
    carregarConversa: (laudoId: string) => Promise<RespostaConversaIa<ConversaIaCarregada>>;
    gravarConversa: (laudoId: string, geracao: number, mensagens: MensagemConversaIa[]) => Promise<RespostaConversaIa>;
    testarConexao: (solicitacao: SolicitacaoTesteConexaoIa) => Promise<UserResponse<ContextoIa>>;
    copiarResposta: (texto: string, html?: string) => Promise<UserResponse>;
    onProgresso: (callback: (progresso: ProgressoIa) => void) => () => void;
    onProgressoConsulta: (callback: (progresso: ProgressoConsultaIa) => void) => () => void;
    painelAbrir: (sessionId: string) => void;
    painelFechar: () => void;
    painelPronto: () => void;
    painelPublicar: (sessionId: string, atualizacao: AtualizacaoPainelIa) => void;
    painelEnviarComando: (comando: ComandoPainelIa) => void;
    painelReencaixar: () => void;
    onPainelPronto: (callback: (sessionId: string) => void) => () => void;
    onPainelEstado: (callback: (estado: unknown) => void) => () => void;
    onPainelComando: (callback: (comando: ComandoPainelIa) => void) => () => void;
    onPainelReencaixar: (callback: (sessionId: string) => void) => () => void;
    onPainelFechado: (callback: (sessionId: string) => void) => () => void;
  };

  notebooklm: {
    abrir: () => Promise<{ success: boolean; reutilizada?: boolean; error?: string }>;
  };

  // Backup e Restauração
  backup: {
    criar: (tipo: TipoBackup, senha: string) => Promise<BackupResponse>;
    selecionar: (tipo: TipoBackup) => Promise<BackupResponse & { selecaoId?: string; nomeArquivo?: string }>;
    analisar: (selecaoId: string, senha: string) => Promise<BackupResponse & { operacaoId?: string; previa?: PreviaBackup }>;
    confirmar: (operacaoId: string, senha: string) => Promise<BackupResponse & { reinicio?: boolean }>;
    cancelar: (operacaoId: string) => Promise<BackupResponse>;
  };

  atualizacao: {
    estado: () => Promise<RespostaAtualizacao>;
    verificar: () => Promise<RespostaAtualizacao>;
    baixar: () => Promise<RespostaAtualizacao>;
    adiar: () => Promise<RespostaAtualizacao>;
    instalarAgora: () => Promise<RespostaAtualizacao>;
    agendar: () => Promise<RespostaAtualizacao>;
    mostrarPacote: () => Promise<{ success: boolean }>;
    copiarDetalhes: (falha: FalhaAtualizacao) => Promise<{ success: boolean }>;
    onProgresso: (callback: (progresso: ProgressoAtualizacao) => void) => () => void;
    onEstado: (callback: (estado: EstadoAtualizacaoResposta) => void) => () => void;
    onSolicitarReinicio: (callback: () => AutorizacaoReinicioAtualizacao) => () => void;
  };

  // Logs do sistema
  log: {
    listar: (filters?: Record<string, unknown>) => Promise<{ success: boolean; data?: LogEntry[]; error?: string }>;
    limpar: () => Promise<{ success: boolean; error?: string }>;
    listarAuditoria: (filters?: Record<string, unknown>) => Promise<ListaAuditoriaResponse>;
    limparAuditoria: (userId?: string) => Promise<{ success: boolean; count?: number; error?: string }>;
    contar: () => Promise<{ success: boolean; data?: { sistema: number; auditoria: number }; error?: string }>;
    timelineRep: (repId: string) => Promise<TimelineResponse>;
  };

  desempenho: {
    estado: () => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
    configurarPerfil: (perfil: 'importante' | 'critico') => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
    iniciarDetalhada: () => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
    pararDetalhada: () => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
    marcarProblema: () => Promise<{ success: boolean; error?: string }>;
    listar: () => Promise<{ success: boolean; data?: AmostraDesempenho[]; error?: string }>;
    exportarCsv: () => Promise<{ success: boolean; canceled?: boolean; error?: string }>;
    registrar: (entrada: EventoDesempenhoEntrada) => void;
    onPerfilAlterado: (callback: (estado: EstadoCapturaDesempenho) => void) => () => void;
  };

  capturaLogs: {
    estado: () => Promise<{ success: boolean; data?: EstadoCapturaLogs; error?: string }>;
    iniciar: (sondas: SondaCapturaLogs[]) => Promise<{ success: boolean; data?: EstadoCapturaLogs; error?: string }>;
    parar: () => Promise<{ success: boolean; data?: EstadoCapturaLogs; error?: string }>;
    marcarProblema: () => Promise<{ success: boolean; error?: string }>;
    listar: () => Promise<{ success: boolean; data?: ResumoCapturaLogs[]; error?: string }>;
    exportar: (id: string) => Promise<{ success: boolean; canceled?: boolean; error?: string }>;
    excluir: (id: string) => Promise<{ success: boolean; error?: string }>;
    limpar: () => Promise<{ success: boolean; error?: string }>;
    onEstadoAlterado: (callback: (estado: EstadoCapturaLogs) => void) => () => void;
  };

  diagnosticoInterno: {
    atualizarContextoRenderer: (contexto: Record<string, unknown>) => void;
    registrarErroFatalRenderer: (erro: Record<string, unknown>) => void;
    capturaProblemaAtiva: () => boolean;
    registrarEventoEditorLaudo: (evento: EventoEditorLaudo) => void;
  };

  // Painel de Ilustrações (janela separada)
  ilustracoes: {
    reconciliarImagens: (laudoId: string) => Promise<{ success: boolean; data?: ResultadoReconciliacaoImagensLaudo; error?: string }>;
    listarImagens: (laudoId: string) => Promise<{ success: boolean; data?: ImagemLaudoResumo[]; error?: string }>;
    obterImagem: (laudoId: string, imagemId: string) => Promise<{ success: boolean; data?: ImagemLaudoPersistida; error?: string }>;
    obterImagemEstagio: (laudoId: string, imagemId: string) => Promise<{ success: boolean; data?: { id: string; dataUri: string }; error?: string }>;
    obterImagemImpressao: (laudoId: string, imagemId: string, larguraMaxima: number) => Promise<{ success: boolean; data?: { id: string; dataUri: string }; error?: string; falhaImagem?: FalhaImagemImpressao }>;
    obterMiniaturas: (laudoId: string, ids: string[]) => Promise<{ success: boolean; data?: MiniaturaImagemLaudo[]; error?: string }>;
    salvarImagem: (laudoId: string, imagem: SalvarImagemLaudoEntrada) => Promise<{ success: boolean; data?: ImagemLaudoPersistida; error?: string }>;
    estagiarImagem: (laudoId: string, imagem: SalvarImagemLaudoEntrada) => Promise<{ success: boolean; data?: ImagemEstagiadaLaudo; error?: string }>;
    listarEstagio: (laudoId: string) => Promise<{ success: boolean; data?: ImagemEstagiadaLaudo[]; error?: string }>;
    prepararInsercao: (laudoId: string, imagemId: string, larguraCss: number, alturaCss: number, densidade: number) => Promise<{ success: boolean; data?: ImagemPreparadaEditor; error?: string }>;
    descartarEstagio: (laudoId: string, imagemId?: string) => Promise<{ success: boolean; error?: string }>;
    encerrarSessao: (laudoId: string) => Promise<{ success: boolean; error?: string }>;
      excluirImagem: (laudoId: string, imagemId: string) => Promise<{ success: boolean; error?: string }>;
      arquivarImagem: (laudoId: string, imagemId: string) => Promise<{ success: boolean; error?: string }>;
      disponibilizarImagem: (laudoId: string, imagemId: string) => Promise<{ success: boolean; error?: string }>;
    atualizarLegenda: (laudoId: string, imagemId: string, legenda: string) => Promise<{ success: boolean; error?: string }>;
    atualizarOrdem: (laudoId: string, ordem: AtualizarOrdemImagemLaudoEntrada[]) => Promise<{ success: boolean; error?: string }>;
    openPanel: (laudoId: string, tituloLaudo?: string) => void;
    closePanel: () => void;
    syncToPanel: (data: EstadoPainelFiguras) => void;
    sendAction: (action: string, ...args: unknown[]) => void;
    onPanelAction: (cb: (action: string, ...args: unknown[]) => void) => () => void;
    onStateSync: (cb: (data: unknown) => void) => () => void;
    onPanelClosed: (cb: () => void) => () => void;
  };
}

// Validar canais IPC permitidos
function ehEstadoConexaoGdl(valor: unknown): valor is EstadoConexaoGdl {
  const registro = (dado: unknown): dado is Record<string, unknown> => Boolean(dado && typeof dado === 'object');
  const data = (dado: unknown) => dado === null || (typeof dado === 'string' && Number.isFinite(Date.parse(dado)));
  if (!registro(valor) || !['producao', 'homologacao'].includes(String(valor.ambiente))
    || !Number.isSafeInteger(valor.revisao) || typeof valor.revisao !== 'number' || valor.revisao < 0
    || !Number.isSafeInteger(valor.versaoEstado) || typeof valor.versaoEstado !== 'number' || valor.versaoEstado < 0
    || !['desconhecida', 'acessivel', 'indisponivel'].includes(String(valor.rede))
    || !data(valor.redeVerificadaEm) || !data(valor.credenciaisValidadasEm)
    || !['ausentes', 'ilegiveis', 'pendentes', 'validadas', 'rejeitadas'].includes(String(valor.credenciais))
    || !['desconhecida', 'disponivel', 'atencao'].includes(String(valor.web)) || typeof valor.verificando !== 'boolean') return false;
  const teste = valor.ultimoTesteRede;
  if (teste !== undefined && teste !== null && (!registro(teste) || typeof teste.sucesso !== 'boolean'
    || typeof teste.verificadoEm !== 'string' || !data(teste.verificadoEm)
    || typeof teste.duracaoMs !== 'number' || !Number.isFinite(teste.duracaoMs) || teste.duracaoMs < 0)) return false;
  const pendente = valor.certificadoPendente;
  const certificado = (dado: unknown) => registro(dado) && [dado.impressaoDigital, dado.impressaoHexadecimal, dado.emissor].every(item => typeof item === 'string')
    && typeof dado.validoAte === 'string' && data(dado.validoAte);
  if (pendente !== undefined && (!registro(pendente) || !certificado(pendente.atual)
    || (pendente.anterior !== null && !certificado(pendente.anterior)))) return false;
  const acesso = valor.acessoAutenticado;
  return acesso === undefined || acesso === null || (registro(acesso)
    && ['api', 'web'].includes(String(acesso.origem)) && ['sucesso', 'rejeitada', 'falha'].includes(String(acesso.resultado))
    && typeof acesso.realizadaEm === 'string' && data(acesso.realizadaEm) && data(acesso.confirmadoEm)
    && typeof acesso.rejeicaoPendente === 'boolean' && (acesso.motivo === undefined || typeof acesso.motivo === 'string')
    && (acesso.condicaoEsperada === undefined || acesso.condicaoEsperada === 'acesso_rede_institucional'));
}

const ALLOWED_CHANNELS = new Set([
  'corretor:obter', 'corretor:configurar', 'corretor:adicionar', 'corretor:remover',
  'projetil:listarPersonalizados',
  'projetil:salvarPersonalizado',
  'projetil:excluirPersonalizado',
  'projetil:importarCsv',
  'croqui:abrir', 'croqui:salvar', 'croqui:exportarPng', 'croqui:exportarPdf', 'croqui:abrirMapa', 'croqui:capturarTela',
  'croqui-laudo:listar', 'croqui-laudo:obter', 'croqui-laudo:criar', 'croqui-laudo:salvar', 'croqui-laudo:excluir', 'croqui-laudo:registrarFigura',
  'croqui-modelo:listar', 'croqui-modelo:obter', 'croqui-modelo:salvar', 'croqui-modelo:excluir', 'croqui-modelo:exportarArquivo', 'croqui-modelo:abrirArquivo',
  // Utilitários
  'ping',
  'get-app-info',
  'app:copiar-email-contato',

  // Logs
  'log-info',
  'log-error',
  'log-warning',
  'log-batch',

  // Sistema
  'restart-app',
  'close-app',
  'janela:proteger-fechamento',
  'janela:confirmar-fechamento',
  'janela:cancelar-fechamento',
  'open-dev-tools',
  'janela:atualizar-barra-titulo',

  // Autenticação
  'login',
  'logout',
  'user:verifyPassword',

  // Usuários
  'user:findAll',
  'user:findById',
  'user:create',
  'user:update',
  'user:delete',
  'user:findByEmail',
  'user:findActivePeritos',
  'user:temUsuarios',
  'user:updateProfile',
  'user:uploadAvatar',
  'user:getAvatar',

  // Solicitantes
  'solicitante:findAll',
  'solicitante:findAllSemFiltroStatus',
  'solicitante:findById',
  'solicitante:create',
  'solicitante:update',
  'solicitante:delete',
  'solicitante:hardDelete',
  'solicitante:toggleStatus',
  'solicitante:findByTipo',
  'solicitante:findTipos',
  'solicitante:findAtivos',

  // Tipos de Exame
  'tipo-exame:findAll',
  'tipo-exame:findById',
  'tipo-exame:create',
  'tipo-exame:update',
  'tipo-exame:delete',
  'tipo-exame:findComTemplate',
  'tipo-exame:atualizarTemplate',
  'tipo-exame:obterTemplate',
  'tipo-exame:toggleStatus',
  'tipo-exame:findAllSemFiltroStatus',
  'configuracao:obter',
  'configuracao:salvar',
  'rede:estado-proxy',
  'rede:salvar-credenciais-proxy',
  'rede:remover-credenciais-proxy',

  // GDL
  'gdl:excluir-credenciais',
  'gdl:obter-estado-credenciais',
  'gdl:salvar-credenciais',
  'gdl:obter-preferencia-listagem',
  'gdl:obter-estado-conexao',
  'gdl:verificar-conexao',
  'gdl:estado-conexao-alterado',
  'gdl:confirmar-certificado',
  'gdl:definir-preferencia-listagem',
  'gdl:testar-conexao',
  'gdl:obter-validacao-sessao',
  'gdl:limpar-validacao-sessao',
  'gdl:validar-credenciais',
  'gdl:consultar-rep',
  'gdl:consultar-reps-mesmo-caso',
  'gdl:identificar-rep',
  'gdl:copiar-email-suporte',
  'gdl:completar-consulta-rep',
  'gdl:descartar-consulta-rep',
  'gdl:converter-consulta-rep',
  'gdl:obter-minhas-reps-cache',
  'gdl:obter-avisos-reiteracao',
  'gdl:atualizar-minhas-reps-cache',
  'gdl:preparar-atualizacao-rep',
  'gdl:completar-atualizacao-rep',
  'gdl:aplicar-atualizacao-rep',
  'gdl:preparar-bloco-condicional',
  'gdl:aplicar-bloco-condicional',
  'gdl:listar-imagens-laudo',
  'gdl:obter-miniaturas-imagens-laudo',
  'gdl:progresso-imagens-laudo',
  'gdl:capturar-imagens-laudo',
  'gdl:fechar-sessao-imagens-laudo',
  'rep:create',
  'rep:findAll',
  'rep:findById',
  'rep:findByNumero',
  'rep:update',
  'rep:delete',
  'rep:updateStatus',
  'dashboard:resumo',
  'dashboard:cronologia-laudo',
  'dashboard:consultar-laudos',
  'dashboard:producao-laudos',

  // Categorias de Placeholders
  'categoria:findAll',
  'categoria:findArvore',
  'categoria:create',
  'categoria:update',
  'categoria:delete',

  // Placeholders
  'placeholder:findAll',
  'placeholder:findById',
  'placeholder:create',
  'placeholder:update',
  'placeholder:delete',

  // Templates
  'template:findAll',
  'template:findById',
  'template:findByTipoExame',
  'template:statusIntegrados',
  'template:create',
  'template:update',
  'template:delete',
  'template:findSecoes',
  'template:createSecao',
  'template:updateSecao',
  'template:deleteSecao',
  'template:reordenarSecoes',
  'template:previewPDF',
  'template:importarArquivo',
  'template:exportarPacote',
  'template:selecionarPacote',
  'template:importarPacote',
  'template:clonar',
  'template:salvarCompleto',

  // Laudos
  'laudo:findById',
  'laudo:obterBlocoCondicionalOriginal',
  'laudo:findByRepId',
  'laudo:findAllByRepId',
  'laudo:findAll',
  'laudo:cancelarBkp',
  'laudo:importarBkp',
  'laudo:analisarBkp',
  'laudo:selecionarBkp',
  'laudo:exportarBkp',
  'google-drive:estado',
  'google-drive:estado-rapido',
  'google-drive:resumo',
  'google-drive:conectar',
  'google-drive:cancelar-conexao',
  'google-drive:desconectar',
  'google-drive:abrir-pasta',
  'google-drive:definir-envio-automatico',
  'google-drive:listar-copias',
    'google-drive:listar-laudos-concluidos',
    'google-drive:enviar-laudo',
    'google-drive:verificar',
    'google-drive:cancelar-verificacao',
    'google-drive:preparar-visualizacao',
    'google-drive:analisar-restauracao',
    'google-drive:confirmar-restauracao',
    'google-drive:cancelar-restauracao',
    'google-drive:mover-para-lixeira',
  'laudo:contextoWizard',
  'laudo:calcularPecasWizard',
  'laudo:updateConteudo',
  'laudo:atualizarApresentacao',
  'laudo:create',
  'laudo:delete',
  'laudo:updateStatus',
  'laudo:gerarWizard',
  'laudo:salvarProgressoWizard',
  'laudo:getRespostasWizard',
  'laudo:exportar',
  'laudo:verificarLibreOffice',
  'laudo:sincronizarSecoes',

  // Wizards
  'wizard:findAll',
  'wizard:findById',
  'wizard:findByTipoExame',
  'wizard:create',
  'wizard:update',
  'wizard:delete',
  'wizard:getArvore',
  'wizard:saveArvore',

  // Peças
  'peca:findAll',
  'peca:findById',
  'peca:create',
  'peca:update',
  'peca:delete',
  'peca:search',
  'peca:findByCategoria',
  'peca:findByCategoriaRecursiva',

  // Categorias de Peças
  'categoria-peca:findAll',
  'categoria-peca:findArvore',
  'categoria-peca:create',
  'categoria-peca:update',
  'categoria-peca:delete',

  // Regras Wizard
  'regra-wizard:findByWizard',
  'regra-wizard:save',
  'regra-wizard:calcularPecas',

  // IA
  'ia:obter-estado-credenciais',
  'ia:salvar-credenciais',
  'ia:descrever-imagem',
  'ia:obter-contexto',
  'ia:obter-perfil',
  'ia:salvar-perfil',
  'ia:planejar',
  'ia:executar',
  'ia:consultar',
  'ia:transcrever-audio',
  'ia:cancelar',
  'ia:descartar-retomada',
  'ia:carregar-conversa',
  'ia:gravar-conversa',
  'ia:testar-conexao',
  'ia:copiar-resposta',
  'ia:progresso',
  'ia:painel-abrir',
  'ia:painel-fechar',
  'ia:painel-pronto',
  'ia:painel-publicar',
  'ia:painel-comando',
  'ia:painel-reencaixar',

  // NotebookLM
  'notebooklm:abrir',

  // Backup
  'backup:criar',
  'backup:selecionar',
  'backup:analisar',
  'backup:confirmar',
  'backup:cancelar',

  // Atualização
  'atualizacao:estado',
  'atualizacao:verificar',
  'atualizacao:baixar',
  'atualizacao:adiar',
  'atualizacao:instalar-agora',
  'atualizacao:agendar',
  'atualizacao:mostrar-pacote',
  'atualizacao:copiar-detalhes',
  'atualizacao:responder-reinicio',

  // Logs do sistema
  'log:listar',
  'log:limpar',
  'log:listar-auditoria',
  'log:limpar-auditoria',
  'log:contar',
  'log:timeline-rep',

  // Captura de desempenho
  'desempenho:estado',
  'desempenho:configurar-perfil',
  'desempenho:iniciar-detalhada',
  'desempenho:parar-detalhada',
  'desempenho:marcar-problema',
  'desempenho:listar',
  'desempenho:exportar-csv',
  'desempenho:registrar',
  'desempenho:registrar-lote',
  'desempenho:perfil-alterado',

  // Captura central de logs
  'captura-logs:estado',
  'captura-logs:iniciar',
  'captura-logs:parar',
  'captura-logs:marcar-problema',
  'captura-logs:listar',
  'captura-logs:exportar',
  'captura-logs:excluir',
  'captura-logs:limpar',
  'captura-logs:estado-alterado',

  // Diagnóstico interno
  'diagnostico:atualizar-contexto-renderer',
  'diagnostico:erro-fatal-renderer',
  'diagnostico:registrar-evento',

  // Painel de Ilustrações
  'ilustracoes:open-panel',
  'ilustracoes:reconciliar-imagens',
  'ilustracoes:listar-imagens',
  'ilustracoes:obter-imagem',
  'ilustracoes:obter-imagem-estagio',
  'ilustracoes:obter-imagem-impressao',
  'ilustracoes:obter-miniaturas',
  'ilustracoes:salvar-imagem',
  'ilustracoes:estagiar-imagem',
  'ilustracoes:listar-estagio',
  'ilustracoes:preparar-insercao',
  'ilustracoes:descartar-estagio',
  'ilustracoes:encerrar-sessao',
    'ilustracoes:excluir-imagem',
    'ilustracoes:arquivar-imagem',
    'ilustracoes:disponibilizar-imagem',
  'ilustracoes:atualizar-legenda',
  'ilustracoes:atualizar-ordem',
  'ilustracoes:close-panel',
  'ilustracoes:sync-to-panel',
  'ilustracoes:panel-action',
  'ilustracoes:state-sync',
  'ilustracoes:panel-closed',
]);

const validarCanal = (channel: string): void => {
  if (!ALLOWED_CHANNELS.has(channel)) {
    throw new Error(`Canal IPC não permitido: ${channel}`);
  }
};

const canaisDiagnosticoInternos = new Set([
  'diagnostico:atualizar-contexto-renderer',
  'diagnostico:erro-fatal-renderer',
  'diagnostico:registrar-evento',
  'desempenho:estado',
  'desempenho:configurar-perfil',
  'desempenho:iniciar-detalhada',
  'desempenho:parar-detalhada',
  'desempenho:marcar-problema',
  'desempenho:listar',
  'desempenho:exportar-csv',
]);

let perfilDesempenhoAtual: 'importante' | 'critico' | 'detalhado' = 'importante';
let temporizadorResumoIpc: ReturnType<typeof setTimeout> | null = null;
let temporizadorLoteIpc: ReturnType<typeof setTimeout> | null = null;
const eventosIpcDetalhados: EventoDesempenhoEntrada[] = [];
const resumoIpcPorCanal = new Map<string, { quantidade: number; falhas: number; duracaoTotalMs: number; duracaoMaximaMs: number; bytesEntrada: number; bytesSaida: number }>();

function tamanhoAproximado(valor: unknown, profundidade = 0): number {
  if (valor == null) return 0;
  if (typeof valor === 'string') return valor.length;
  if (typeof valor === 'number' || typeof valor === 'boolean') return 8;
  // Binários têm o tamanho conhecido; percorrê-los byte a byte travaria a interface.
  if (ArrayBuffer.isView(valor)) return valor.byteLength;
  if (profundidade >= 2 || typeof valor !== 'object') return 0;
  if (Array.isArray(valor)) return valor.slice(0, 20).reduce((total, item) => total + tamanhoAproximado(item, profundidade + 1), 0);
  return Object.entries(valor as Record<string, unknown>).slice(0, 20).reduce((total, [chave, item]) => total + chave.length + tamanhoAproximado(item, profundidade + 1), 0);
}

function descarregarIpcDetalhado(): void {
  temporizadorLoteIpc = null;
  const lote = eventosIpcDetalhados.splice(0, 100);
  if (lote.length) ipcRenderer.send('desempenho:registrar-lote', lote);
  if (eventosIpcDetalhados.length) agendarIpcDetalhado();
}

function agendarIpcDetalhado(): void {
  if (!temporizadorLoteIpc) temporizadorLoteIpc = setTimeout(descarregarIpcDetalhado, 1_000);
}

function descarregarResumoIpc(): void {
  temporizadorResumoIpc = null;
  const resumoIpc = [...resumoIpcPorCanal.entries()].slice(0, 10).map(([canal, dados]) => ({ canal, quantidade: dados.quantidade, falhas: dados.falhas, duracaoMaximaMs: dados.duracaoMaximaMs, duracaoMediaMs: dados.quantidade ? dados.duracaoTotalMs / dados.quantidade : 0, bytesEntrada: dados.bytesEntrada || null, bytesSaida: dados.bytesSaida || null }));
  resumoIpcPorCanal.clear();
  if (resumoIpc.length) ipcRenderer.send('desempenho:registrar', { origem: 'ipc', categoria: 'canal', evento: 'resumo_ipc', resumoIpc });
}

type ResultadoFuncionalIpc = 'sucesso' | 'falha' | 'indeterminado' | 'cancelado' | 'indisponivel';
type DesfechoIpc = ResultadoFuncionalIpc | 'rejeicao_transporte';

// O preload sandboxed mantém as listas locais: imports de execução além de Electron não estão disponíveis.
const codigosFalhaListaRepsGdl = [
  'desativada',
  'credenciais', 'credenciais_ilegiveis', 'autenticacao', 'rede', 'tempo_esgotado', 'limite_gdl', 'servidor',
  'sessao', 'estrutura', 'detalhes_reps', 'lista_inconsistente',
  'cache_local', 'certificado', 'certificado_alterado', 'inesperado',
] as const;
const etapasFalhaListaRepsGdl = [
  'consulta_lista', 'preferencia', 'salvar_cache', 'configuracao', 'rede_gdl',
  'formulario_login', 'login_web', 'abrir_lista', 'detalhes_reps', 'conferir_lista',
  'sessao_web', 'interpretar_lista', 'carregar_formulario', 'validar_formulario',
  'submeter_login', 'validar_login',
] as const;
const codigosSistemaFalhaGdl = [
  'EACCES', 'EPERM', 'ENOSPC', 'EROFS', 'EMFILE', 'ENOTFOUND', 'ECONNREFUSED',
  'ECONNRESET', 'ECONNABORTED', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'EPIPE',
  'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET',
  'ERR_CONNECTION_REFUSED', 'ERR_CONNECTION_RESET', 'ERR_CONNECTION_CLOSED',
  'ERR_CONNECTION_ABORTED', 'ERR_CONNECTION_TIMED_OUT', 'ERR_NAME_NOT_RESOLVED',
  'ERR_INTERNET_DISCONNECTED', 'ERR_NETWORK_CHANGED', 'ERR_ADDRESS_UNREACHABLE',
  'ERR_PROXY_CONNECTION_FAILED', 'ERR_TUNNEL_CONNECTION_FAILED', 'ERR_TIMED_OUT',
  'ERR_CERT_AUTHORITY_INVALID', 'ERR_CERT_DATE_INVALID', 'ERR_CERT_COMMON_NAME_INVALID', 'ERR_CERT_REVOKED',
  'ERR_SSL_PROTOCOL_ERROR',
] as const;

function normalizarFalhaDiagnosticoGdl(valor: unknown) {
  if (!valor || typeof valor !== 'object' || !('codigo' in valor)) return undefined;
  const codigo = codigosFalhaListaRepsGdl.find(item => item === valor.codigo);
  if (!codigo) return undefined;
  const etapa = 'etapa' in valor ? etapasFalhaListaRepsGdl.find(item => item === valor.etapa) : undefined;
  const codigoSistema = 'codigoSistema' in valor ? codigosSistemaFalhaGdl.find(item => item === valor.codigoSistema) : undefined;
  const statusHttp = 'statusHttp' in valor && typeof valor.statusHttp === 'number' && Number.isInteger(valor.statusHttp) && valor.statusHttp >= 100 && valor.statusHttp <= 599 ? valor.statusHttp : undefined;
  const referencia = 'referencia' in valor && typeof valor.referencia === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(valor.referencia) ? valor.referencia : undefined;
  const tentarNovamenteEmSegundos = 'tentarNovamenteEmSegundos' in valor && typeof valor.tentarNovamenteEmSegundos === 'number' && Number.isInteger(valor.tentarNovamenteEmSegundos) && valor.tentarNovamenteEmSegundos >= 1 && valor.tentarNovamenteEmSegundos <= 60 ? valor.tentarNovamenteEmSegundos : undefined;
  const bloqueioTemporario = 'bloqueioTemporario' in valor && valor.bloqueioTemporario === true && tentarNovamenteEmSegundos !== undefined ? true : undefined;
  const condicaoEsperada = 'condicaoEsperada' in valor && valor.condicaoEsperada === 'acesso_rede_institucional'
    && referencia !== undefined && etapa !== undefined && (!('statusHttp' in valor) || valor.statusHttp === undefined || statusHttp !== undefined)
    && ['rede', 'tempo_esgotado'].includes(codigo) && codigoSistema && statusHttp === undefined
    && !/^(?:EACCES|EPERM|ENOSPC|EROFS|EMFILE|ERR_CERT_|ERR_SSL_)/.test(codigoSistema) ? 'acesso_rede_institucional' as const : undefined;
  return { codigo, etapa, codigoSistema, statusHttp, referencia, bloqueioTemporario, tentarNovamenteEmSegundos, condicaoEsperada };
}

function normalizarFalhaDiagnosticoImagem(valor: unknown) {
  if (!valor || typeof valor !== 'object' || !('codigo' in valor)) return undefined;
  const codigos = ['ENTRADA_INVALIDA', 'CONSULTA_FALHOU', 'REGISTRO_AUSENTE', 'ARQUIVO_AUSENTE',
    'LEITURA_FALHOU', 'INTEGRIDADE_FALHOU', 'PROCESSAMENTO_FALHOU', 'COMUNICACAO_FALHOU',
    'RESPOSTA_INVALIDA', 'INDETERMINADA'] as const;
  const codigo = codigos.find(item => item === valor.codigo);
  return codigo ? { codigo } : undefined;
}

function classificarResultadoFuncionalIpc(canal: string, resposta: unknown): ResultadoFuncionalIpc {
  if (resposta === null || typeof resposta !== 'object' || Array.isArray(resposta) || !Object.prototype.hasOwnProperty.call(resposta, 'success')) return 'indeterminado';
  if (!('success' in resposta) || typeof resposta.success !== 'boolean') return 'indeterminado';
  if ((('canceled' in resposta && resposta.canceled === true)
    || (canal === 'template:importarArquivo' && resposta.success === false && 'cancelado' in resposta && resposta.cancelado === true)) && !('error' in resposta && resposta.error)) return 'cancelado';
  if (canal.startsWith('gdl:') && 'falha' in resposta) {
    const falha = normalizarFalhaDiagnosticoGdl(resposta.falha);
    if (falha?.condicaoEsperada) return 'indisponivel';
    if (falha?.referencia && falha.etapa) return 'falha';
  }
  return resposta.success ? 'sucesso' : 'falha';
}

function registrarIpcDesempenho(canal: string, duracaoMs: number, desfecho: DesfechoIpc, entrada: unknown[], resposta?: unknown): void {
  const bytesEntrada = Array.from(entrada as unknown[]).reduce<number>((total, item) => total + tamanhoAproximado(item), 0);
  const sucesso = desfecho === 'sucesso' ? true : desfecho === 'indeterminado' ? null : false;
  const falhou = desfecho === 'indeterminado' ? null : desfecho === 'falha' || desfecho === 'rejeicao_transporte';
  const esperado = desfecho === 'cancelado' || desfecho === 'indisponivel';
  const interacaoUsuario = ['backup:criar', 'backup:selecionar', 'captura-logs:exportar', 'desempenho:exportar-csv', 'template:importarArquivo', 'laudo:exportarBkp', 'laudo:selecionarBkp', 'template:exportarPacote', 'template:selecionarPacote', 'croqui:abrir', 'croqui:salvar', 'croqui:exportarPng', 'croqui:exportarPdf', 'croqui-modelo:exportarArquivo', 'croqui-modelo:abrirArquivo'].includes(canal);
  const evento: EventoDesempenhoEntrada = { origem: 'ipc', categoria: 'canal', evento: esperado ? desfecho : desfecho === 'sucesso' ? 'concluido' : desfecho === 'indeterminado' ? 'indeterminado' : 'falhou', canal, duracaoMs, metadados: { sucesso, falhou, cancelado: desfecho === 'cancelado', indisponivel: desfecho === 'indisponivel', interacaoUsuario, bytesEntrada, bytesSaida: tamanhoAproximado(resposta) } };
  if (esperado || interacaoUsuario || falhou || duracaoMs >= 2_000) { ipcRenderer.send('desempenho:registrar', evento); return; }
  if (perfilDesempenhoAtual === 'detalhado') {
    eventosIpcDetalhados.push(evento);
    if (eventosIpcDetalhados.length >= 100) descarregarIpcDetalhado(); else agendarIpcDetalhado();
    return;
  }
  if (perfilDesempenhoAtual === 'importante') {
    const resumo = resumoIpcPorCanal.get(canal) ?? { quantidade: 0, falhas: 0, duracaoTotalMs: 0, duracaoMaximaMs: 0, bytesEntrada: 0, bytesSaida: 0 };
    resumo.quantidade += 1; resumo.duracaoTotalMs += duracaoMs; resumo.duracaoMaximaMs = Math.max(resumo.duracaoMaximaMs, duracaoMs);
    resumo.bytesEntrada += evento.metadados?.bytesEntrada as number; resumo.bytesSaida += evento.metadados?.bytesSaida as number;
    resumoIpcPorCanal.set(canal, resumo);
    if (!temporizadorResumoIpc) temporizadorResumoIpc = setTimeout(descarregarResumoIpc, 10_000);
  }
}

ipcRenderer.on('desempenho:perfil-alterado', (_evento, estado: EstadoCapturaDesempenho) => {
  perfilDesempenhoAtual = estado.sessao?.ativa ? 'detalhado' : estado.perfil;
});

const registrarEventoIpcDiagnostico = (dados: Record<string, unknown>): void => {
  ipcRenderer.send('diagnostico:registrar-evento', dados);
};

function diagnosticoGoogleDriveSeguro(resposta: unknown): Record<string, string> | undefined {
  if (!resposta || typeof resposta !== 'object' || !('diagnostico' in resposta)) return undefined;
  const diagnostico = resposta.diagnostico;
  if (!diagnostico || typeof diagnostico !== 'object') return undefined;
  const etapa = 'etapa' in diagnostico && typeof diagnostico.etapa === 'string' ? diagnostico.etapa : undefined;
  const codigo = 'codigo' in diagnostico && typeof diagnostico.codigo === 'string' ? diagnostico.codigo : undefined;
  return etapa && codigo ? { etapa, codigo } : undefined;
}

function descreverElementoDiagnostico(alvo: EventTarget | null): Record<string, unknown> {
  if (!(alvo instanceof HTMLElement)) return { tipoElemento: 'desconhecido' };
  return {
    tipoElemento: alvo.tagName.toLowerCase(),
    papel: alvo.getAttribute('role'),
    identificador: alvo.getAttribute('data-diagnostico-id') || null,
  };
}

let ultimoRegistroRolagemDiagnostico = 0;
let capturaProblemaDiagnosticoAtiva = false;
let editorProntoParaSondasDiagnostico = false;
let ultimoWheelDiagnostico = 0;
let ultimaEntradaUsuarioDiagnostico = 0;
let observadorIframesDiagnostico: MutationObserver | null = null;
let observadorEstruturalDiagnostico: MutationObserver | null = null;
let observadorResizeDiagnostico: ResizeObserver | null = null;
let observadorPerformanceDiagnostico: PerformanceObserver | null = null;
const iframesDiagnosticoInstalados = new WeakSet<HTMLIFrameElement>();
const posicoesRolagemDiagnostico = new Map<string, number>();

function ativarSondasIframesDiagnostico(): void {
  instalarSondasIframesDiagnostico();
  observadorIframesDiagnostico ??= new MutationObserver(instalarSondasIframesDiagnostico);
  observadorIframesDiagnostico.observe(document.documentElement, { childList: true, subtree: true });
}

ipcRenderer.on('diagnostico:alterar-captura', (_evento, dados: unknown) => {
  capturaProblemaDiagnosticoAtiva = Boolean(
    dados && typeof dados === 'object' && (dados as Record<string, unknown>).ativa && (dados as Record<string, unknown>).finalidade === 'problema',
  );
  if (capturaProblemaDiagnosticoAtiva) {
    editorProntoParaSondasDiagnostico = Boolean(document.querySelector('iframe.tox-edit-area__iframe[data-diagnostico-pronto="true"]'));
    instalarSondasLayoutDiagnostico();
    if (editorProntoParaSondasDiagnostico) ativarSondasIframesDiagnostico();
  } else {
    editorProntoParaSondasDiagnostico = false;
    observadorIframesDiagnostico?.disconnect();
    observadorIframesDiagnostico = null;
    observadorEstruturalDiagnostico?.disconnect();
    observadorEstruturalDiagnostico = null;
    observadorResizeDiagnostico?.disconnect();
    observadorResizeDiagnostico = null;
    observadorPerformanceDiagnostico?.disconnect();
    observadorPerformanceDiagnostico = null;
    posicoesRolagemDiagnostico.clear();
  }
});

function cadeiaRolavelDiagnostico(alvo: EventTarget | null): Array<Record<string, unknown>> {
  const cadeia: Array<Record<string, unknown>> = [];
  let atual = alvo instanceof HTMLElement ? alvo : null;
  while (atual && cadeia.length < 8) {
    const estilo = getComputedStyle(atual);
    if (/(auto|scroll|overlay)/.test(estilo.overflowY) || atual.scrollHeight > atual.clientHeight) {
      cadeia.push({ identificador: atual.getAttribute('data-diagnostico-id') || atual.id || atual.tagName.toLowerCase(), scrollTop: Math.round(atual.scrollTop), scrollHeight: atual.scrollHeight, clientHeight: atual.clientHeight });
    }
    atual = atual.parentElement;
  }
  return cadeia;
}

function registrarEventoInterfaceDiagnostico(tipo: string, alvo: EventTarget | null, dados: Record<string, unknown> = {}): void {
  if (!capturaProblemaDiagnosticoAtiva) return;
  registrarEventoIpcDiagnostico({ categoria: 'acao', nivel: 'debug', tipo, ...dados, ...descreverElementoDiagnostico(alvo) });
}

function instalarSondasLayoutDiagnostico(): void {
  const raizes = Array.from(document.querySelectorAll<HTMLElement>('[data-diagnostico-id]')).slice(0, 25);
  observadorResizeDiagnostico?.disconnect();
  observadorResizeDiagnostico = new ResizeObserver(entradas => {
    if (!capturaProblemaDiagnosticoAtiva) return;
    for (const entrada of entradas.slice(0, 25)) {
      const alvo = entrada.target;
      registrarEventoInterfaceDiagnostico('redimensionamento', alvo, {
        largura: Math.round(entrada.contentRect.width), altura: Math.round(entrada.contentRect.height),
      });
    }
  });
  raizes.forEach(raiz => observadorResizeDiagnostico?.observe(raiz));
  observadorEstruturalDiagnostico ??= new MutationObserver(mudancas => {
    if (!capturaProblemaDiagnosticoAtiva) return;
    const relevantes = mudancas.filter(mudanca => mudanca.target instanceof HTMLElement && mudanca.target.closest('[data-diagnostico-id]')).slice(0, 10);
    if (relevantes.length) registrarEventoInterfaceDiagnostico('mutacao_estrutural', relevantes[0]?.target ?? null, { quantidade: relevantes.length });
    if (editorProntoParaSondasDiagnostico) instalarSondasIframesDiagnostico();
  });
  observadorEstruturalDiagnostico.observe(document.documentElement, { childList: true, subtree: true });
  if (typeof PerformanceObserver !== 'undefined') {
    observadorPerformanceDiagnostico?.disconnect();
    try {
      observadorPerformanceDiagnostico = new PerformanceObserver(lista => {
        for (const entrada of lista.getEntries().slice(-20)) {
          const shift = entrada as PerformanceEntry & { value?: number; hadRecentInput?: boolean; sources?: Array<{ node?: Node }> };
          if (typeof shift.value !== 'number' || shift.hadRecentInput) continue;
          registrarEventoInterfaceDiagnostico('layout_shift', shift.sources?.[0]?.node ?? null, { valor: Number(shift.value.toFixed(4)), teveEntradaRecente: false });
        }
      });
      observadorPerformanceDiagnostico.observe({ type: 'layout-shift', buffered: true });
    } catch { observadorPerformanceDiagnostico = null; }
  }
}

window.addEventListener('click', evento => {
  if (!capturaProblemaDiagnosticoAtiva) return;
  registrarEventoIpcDiagnostico({
    categoria: 'acao', nivel: 'info', tipo: 'clique_usuario', ...descreverElementoDiagnostico(evento.target),
  });
}, { capture: true });

window.addEventListener('pointerdown', evento => {
  ultimaEntradaUsuarioDiagnostico = performance.now();
  registrarEventoInterfaceDiagnostico('pointerdown', evento.target, { botao: evento.button, ponteiro: evento.pointerType });
}, { capture: true, passive: true });

window.addEventListener('keydown', evento => {
  ultimaEntradaUsuarioDiagnostico = performance.now();
  registrarEventoInterfaceDiagnostico('keydown', evento.target, { tecla: evento.key.length <= 32 ? evento.key : 'desconhecida', codigo: evento.code });
}, { capture: true });

window.addEventListener('focusin', evento => registrarEventoInterfaceDiagnostico('foco', evento.target), { capture: true });
window.addEventListener('hashchange', () => registrarEventoInterfaceDiagnostico('mudanca_rota', document.documentElement, { rota: window.location.hash }));
window.addEventListener('popstate', () => registrarEventoInterfaceDiagnostico('mudanca_rota', document.documentElement, { rota: window.location.hash }));

window.addEventListener('change', evento => {
  if (!capturaProblemaDiagnosticoAtiva) return;
  registrarEventoIpcDiagnostico({
    categoria: 'acao', nivel: 'info', tipo: 'alteracao_usuario', ...descreverElementoDiagnostico(evento.target),
  });
}, { capture: true });

window.addEventListener('load', evento => {
  if (!capturaProblemaDiagnosticoAtiva) return;
  if (!(evento.target instanceof HTMLImageElement)) return;
  registrarEventoIpcDiagnostico({
    categoria: 'acao', nivel: 'debug', tipo: 'imagem_carregada', largura: evento.target.naturalWidth, altura: evento.target.naturalHeight,
  });
}, { capture: true });

window.addEventListener('scroll', evento => {
  if (!capturaProblemaDiagnosticoAtiva) return;
  const agora = performance.now();
  if (agora - ultimoRegistroRolagemDiagnostico < 250) return;
  ultimoRegistroRolagemDiagnostico = agora;
  const alvo = evento.target;
  const elemento = alvo instanceof Document ? document.scrollingElement : alvo instanceof HTMLElement ? alvo : null;
  const y = elemento?.scrollTop ?? window.scrollY;
  const maximoY = Math.max(0, (elemento?.scrollHeight ?? document.documentElement.scrollHeight) - (elemento?.clientHeight ?? window.innerHeight));
  const identificador = elemento instanceof HTMLElement ? elemento.getAttribute('data-diagnostico-id') || elemento.tagName.toLowerCase() : 'documento';
  const anterior = posicoesRolagemDiagnostico.get(identificador) ?? y;
  posicoesRolagemDiagnostico.set(identificador, y);
  registrarEventoIpcDiagnostico({ categoria: 'acao', nivel: 'debug', tipo: 'scroll', y, maximoY, distancia: y - anterior, direcao: y === anterior ? 'nenhuma' : y > anterior ? 'baixo' : 'cima', teveWheelRecente: performance.now() - ultimoWheelDiagnostico <= 150, teveEntradaRecente: performance.now() - ultimaEntradaUsuarioDiagnostico <= 150, cadeiaRolavel: cadeiaRolavelDiagnostico(elemento), ...descreverElementoDiagnostico(elemento) });
}, { capture: true, passive: true });

window.addEventListener('wheel', evento => {
  if (!capturaProblemaDiagnosticoAtiva) return;
  ultimoWheelDiagnostico = performance.now();
  ultimaEntradaUsuarioDiagnostico = ultimoWheelDiagnostico;
  registrarEventoIpcDiagnostico({ categoria: 'acao', nivel: 'debug', tipo: 'wheel', deltaX: Math.round(evento.deltaX), deltaY: Math.round(evento.deltaY), cadeiaRolavel: cadeiaRolavelDiagnostico(evento.target), ...descreverElementoDiagnostico(evento.target) });
}, { capture: true, passive: true });

function registrarWheelIframeDiagnostico(evento: WheelEvent): void {
  if (!capturaProblemaDiagnosticoAtiva) return;
  ultimoWheelDiagnostico = performance.now();
  registrarEventoIpcDiagnostico({ categoria: 'acao', nivel: 'debug', tipo: 'wheel', origemDocumento: 'tinymce_iframe', deltaX: Math.round(evento.deltaX), deltaY: Math.round(evento.deltaY), cadeiaRolavel: cadeiaRolavelDiagnostico(evento.target), ...descreverElementoDiagnostico(evento.target) });
}

function registrarScrollIframeDiagnostico(evento: Event): void {
  if (!capturaProblemaDiagnosticoAtiva) return;
  const agora = performance.now();
  if (agora - ultimoRegistroRolagemDiagnostico < 250) return;
  ultimoRegistroRolagemDiagnostico = agora;
  const alvo = evento.target;
  const documento = alvo && typeof alvo === 'object' && 'scrollingElement' in alvo ? alvo as Document : null;
  const elemento = documento?.scrollingElement;
  if (!elemento) return;
  const maximoY = Math.max(0, elemento.scrollHeight - elemento.clientHeight);
  registrarEventoIpcDiagnostico({ categoria: 'acao', nivel: 'debug', tipo: 'scroll', origemDocumento: 'tinymce_iframe', y: elemento.scrollTop, maximoY, teveWheelRecente: performance.now() - ultimoWheelDiagnostico <= 150, cadeiaRolavel: cadeiaRolavelDiagnostico(elemento), ...descreverElementoDiagnostico(elemento) });
}

function registrarInteracaoIframeDiagnostico(evento: Event): void {
  if (!capturaProblemaDiagnosticoAtiva) return;
  const tipo = evento.type === 'pointerdown' ? 'pointerdown' : evento.type === 'keydown' ? 'keydown' : evento.type === 'focusin' ? 'foco' : 'alteracao_usuario';
  if (evento instanceof PointerEvent || evento instanceof KeyboardEvent) ultimaEntradaUsuarioDiagnostico = performance.now();
  const dados = evento instanceof KeyboardEvent ? { tecla: evento.key.length <= 32 ? evento.key : 'desconhecida', codigo: evento.code } : {};
  registrarEventoIpcDiagnostico({ categoria: 'acao', nivel: 'debug', tipo, origemDocumento: 'tinymce_iframe', ...dados, ...descreverElementoDiagnostico(evento.target) });
}

function instalarSondasIframesDiagnostico(): void {
  for (const iframe of Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe.tox-edit-area__iframe[data-diagnostico-pronto="true"]'))) {
    if (iframesDiagnosticoInstalados.has(iframe)) continue;
    iframesDiagnosticoInstalados.add(iframe);
    iframe.addEventListener('load', () => {
      try {
        const documento = iframe.contentDocument;
        if (!documento) return;
        documento.addEventListener('wheel', registrarWheelIframeDiagnostico, { capture: true, passive: true });
        documento.addEventListener('scroll', registrarScrollIframeDiagnostico, { capture: true, passive: true });
        documento.addEventListener('pointerdown', registrarInteracaoIframeDiagnostico, { capture: true, passive: true });
        documento.addEventListener('keydown', registrarInteracaoIframeDiagnostico, { capture: true });
        documento.addEventListener('focusin', registrarInteracaoIframeDiagnostico, { capture: true });
        documento.addEventListener('change', registrarInteracaoIframeDiagnostico, { capture: true });
      } catch { /* iframe fora da mesma origem não é instrumentado. */ }
    }, { once: true });
    if (iframe.contentDocument?.readyState === 'complete') iframe.dispatchEvent(new Event('load'));
  }
}

const invocarComDiagnostico = <T = IpcResult>(channel: string, ...args: IpcParams): Promise<T> => {
  const correlacaoId = crypto.randomUUID();
  const inicio = performance.now();
  if (!canaisDiagnosticoInternos.has(channel)) {
    registrarEventoIpcDiagnostico({ fase: 'inicio', canal: channel, correlacaoId });
  }
  return (ipcRenderer.invoke(channel, ...args) as Promise<T>).then(
    resposta => {
      if (!canaisDiagnosticoInternos.has(channel)) {
        const resultadoFuncional = classificarResultadoFuncionalIpc(channel, resposta);
        const duracaoMs = performance.now() - inicio;
        const fase = resultadoFuncional === 'sucesso' ? 'sucesso' : resultadoFuncional === 'falha' ? 'falha_funcional' : resultadoFuncional === 'cancelado' || resultadoFuncional === 'indisponivel' ? resultadoFuncional : 'resposta_indeterminada';
        const falha = (resultadoFuncional === 'falha' || resultadoFuncional === 'indisponivel') && channel.startsWith('gdl:') && resposta && typeof resposta === 'object' && 'falha' in resposta
          ? normalizarFalhaDiagnosticoGdl(resposta.falha) : undefined;
        const falhaImagem = resultadoFuncional === 'falha' && channel === 'ilustracoes:obter-imagem-impressao'
          && resposta && typeof resposta === 'object' && 'falhaImagem' in resposta
          ? normalizarFalhaDiagnosticoImagem(resposta.falhaImagem) : undefined;
        const diagnosticoGoogleDrive = resultadoFuncional === 'falha' && channel.startsWith('google-drive:')
          ? diagnosticoGoogleDriveSeguro(resposta) : undefined;
        registrarEventoIpcDiagnostico({ fase, resultadoFuncional, canal: channel, correlacaoId, duracaoMs,
          ...(falha ? { falha } : {}), ...(falhaImagem ? { falhaImagem } : {}), ...(diagnosticoGoogleDrive ? { diagnosticoGoogleDrive } : {}) });
        registrarIpcDesempenho(channel, duracaoMs, resultadoFuncional, args, resposta);
      }
      return resposta;
    },
    erro => {
      if (!canaisDiagnosticoInternos.has(channel)) {
        const duracaoMs = performance.now() - inicio;
        registrarEventoIpcDiagnostico({
          fase: 'erro',
          resultadoFuncional: 'indeterminado',
          tipoFalha: 'transporte',
          canal: channel,
          correlacaoId,
          duracaoMs,
        });
        registrarIpcDesempenho(channel, duracaoMs, 'rejeicao_transporte', args);
      }
      throw erro;
    },
  );
};

const enviarComDiagnostico = (channel: string, ...args: IpcParams): void => {
  const correlacaoId = crypto.randomUUID();
  if (!canaisDiagnosticoInternos.has(channel)) {
    registrarEventoIpcDiagnostico({ fase: 'envio', canal: channel, correlacaoId });
  }
  ipcRenderer.send(channel, ...args);
};

const invokeSeguro = <T = IpcResult>(channel: string, ...args: IpcParams): Promise<T> => {
  validarCanal(channel);
  return invocarComDiagnostico<T>(channel, ...args);
};

const sendSeguro = (channel: string, ...args: IpcParams): void => {
  validarCanal(channel);
  enviarComDiagnostico(channel, ...args);
};

// Expor API segura para o renderer
contextBridge.exposeInMainWorld('ipcAPI', {
  corretor: {
    obter: () => invocarComDiagnostico('corretor:obter'),
    configurar: ativo => invocarComDiagnostico('corretor:configurar', ativo),
    adicionar: palavra => invocarComDiagnostico('corretor:adicionar', palavra),
    remover: palavra => invocarComDiagnostico('corretor:remover', palavra),
    onSugestoes: callback => {
      const listener = (_evento: Electron.IpcRendererEvent, dados: unknown) => {
        if (!dados || typeof dados !== 'object') return;
        const valor = dados as Record<string, unknown>;
        if (typeof valor.palavra !== 'string' || valor.palavra.length > 100 || !Array.isArray(valor.sugestoes)) return;
        const sugestoes = valor.sugestoes.filter((item): item is string => typeof item === 'string' && item.length <= 100).slice(0, 5);
        const resposta: SugestoesCorretor = { palavra: valor.palavra, sugestoes };
        callback(resposta);
      };
      ipcRenderer.on('corretor:sugestoes', listener);
      return () => ipcRenderer.removeListener('corretor:sugestoes', listener);
    },
  },
  projetil: {
    listarPersonalizados: () => invocarComDiagnostico('projetil:listarPersonalizados'),
    salvarPersonalizado: (dados: ProjetilPersonalizadoEntrada, id?: string) => invocarComDiagnostico('projetil:salvarPersonalizado', dados, id),
    excluirPersonalizado: (id: string) => invocarComDiagnostico('projetil:excluirPersonalizado', id),
    importarCsv: (texto: string) => invocarComDiagnostico('projetil:importarCsv', texto),
  },
  croquiLaudo: {
    listar: laudoId => invocarComDiagnostico('croqui-laudo:listar', laudoId),
    obter: (laudoId, croquiId) => invocarComDiagnostico('croqui-laudo:obter', laudoId, croquiId),
    criar: (laudoId, nome, documento) => invocarComDiagnostico('croqui-laudo:criar', laudoId, nome, documento),
    salvar: (laudoId, croquiId, revisao, nome, documento) => invocarComDiagnostico('croqui-laudo:salvar', laudoId, croquiId, revisao, nome, documento),
    excluir: (laudoId, croquiId) => invocarComDiagnostico('croqui-laudo:excluir', laudoId, croquiId),
    registrarFigura: (laudoId, croquiId, imagemId, revisao) => invocarComDiagnostico('croqui-laudo:registrarFigura', laudoId, croquiId, imagemId, revisao),
  },
  croquiModelo: {
    listar: () => invocarComDiagnostico('croqui-modelo:listar'),
    obter: modeloId => invocarComDiagnostico('croqui-modelo:obter', modeloId),
    salvar: (nome, documento, miniatura) => invocarComDiagnostico('croqui-modelo:salvar', nome, documento, miniatura),
    excluir: modeloId => invocarComDiagnostico('croqui-modelo:excluir', modeloId),
    exportarArquivo: modeloId => invocarComDiagnostico('croqui-modelo:exportarArquivo', modeloId),
    abrirArquivo: () => invocarComDiagnostico('croqui-modelo:abrirArquivo'),
  },
  croqui: {
    abrir: () => invocarComDiagnostico('croqui:abrir'),
    salvar: (documento, salvarComo) => invocarComDiagnostico('croqui:salvar', documento, salvarComo),
    exportarPng: (imagem, enquadramento) => invocarComDiagnostico('croqui:exportarPng', imagem, enquadramento),
    exportarPdf: (imagem, enquadramento) => invocarComDiagnostico('croqui:exportarPdf', imagem, enquadramento),
    abrirMapa: (provedor, latitude, longitude) => invocarComDiagnostico('croqui:abrirMapa', provedor, latitude, longitude),
    capturarTela: () => invocarComDiagnostico('croqui:capturarTela'),
  },
  // Utilitários
  ping: () => invokeSeguro<string>('ping'),
  getAppInfo: () => invokeSeguro('get-app-info'),
  copiarEmailContato: () => invokeSeguro<{ success: boolean }>('app:copiar-email-contato'),

  // Logs
  logInfo: (module: string, message: string) => {
    if (typeof message !== 'string') {
      console.error('Tentativa de log com mensagem inválida:', message);
      return;
    }
    sendSeguro('log-info', module, message);
  },

  logError: (module: string, message: string, error?: IpcPayload) => {
    if (typeof message !== 'string') {
      console.error('Tentativa de log de erro com mensagem inválida:', message);
      return;
    }
    sendSeguro('log-error', module, message, error);
  },

  logWarning: (module: string, message: string) => {
    if (typeof message !== 'string') {
      console.error('Tentativa de log de warning com mensagem inválida:', message);
      return;
    }
    sendSeguro('log-warning', module, message);
  },

  // Sistema
  restartApp: () => invokeSeguro<void>('restart-app'),
  closeApp: () => invokeSeguro<void>('close-app'),
  protegerFechamento: ativo => sendSeguro('janela:proteger-fechamento', ativo),
  onSolicitarFechamento: callback => {
    const listener = () => callback();
    ipcRenderer.on('janela:solicitar-fechamento', listener);
    return () => ipcRenderer.removeListener('janela:solicitar-fechamento', listener);
  },
  confirmarFechamento: () => invokeSeguro<void>('janela:confirmar-fechamento'),
  cancelarFechamento: () => invokeSeguro<void>('janela:cancelar-fechamento'),
  openDevTools: () => sendSeguro('open-dev-tools'),
  atualizarBarraTitulo: cores => invokeSeguro<void>('janela:atualizar-barra-titulo', cores),

  // Autenticação
  login: (username: string, password: string) => {
    if (typeof username !== 'string' || typeof password !== 'string') {
      throw new Error('Username e password devem ser strings');
    }

    if (!username.trim() || password.length === 0) {
      throw new Error('Username e password não podem ser vazios');
    }

    return invocarComDiagnostico('login', username.trim(), password);
  },
  logout: () => invocarComDiagnostico('logout'),

  verifyPassword: (password: string) => {
    if (typeof password !== 'string') return Promise.resolve({ success: false, valid: false, error: 'Dados inválidos' });
    return invocarComDiagnostico('user:verifyPassword', password);
  },

  // Usuários
  user: {
    findAll: (filters = {}, options = {}) => {
      return invocarComDiagnostico('user:findAll', filters, options);
    },

    findById: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('user:findById', id.trim());
    },

    create: (userData: UserCreateData) => {
      if (!userData || typeof userData !== 'object') {
        throw new Error('Dados do usuário inválidos');
      }
      if (!userData.nome || !userData.email) {
        throw new Error('Nome e email são obrigatórios');
      }
      return invocarComDiagnostico('user:create', userData);
    },

    update: (id: string, updateData: UserUpdateData) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      if (!updateData || typeof updateData !== 'object') {
        throw new Error('Dados de atualização inválidos');
      }
      return invocarComDiagnostico('user:update', id.trim(), updateData);
    },

    delete: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('user:delete', id.trim());
    },

    findByEmail: (email: string) => {
      if (typeof email !== 'string' || !email.trim()) {
        throw new Error('Email inválido');
      }
      return invocarComDiagnostico('user:findByEmail', email.trim());
    },

    findActivePeritos: () => {
      return invocarComDiagnostico('user:findActivePeritos');
    },
    temUsuarios: () => invocarComDiagnostico('user:temUsuarios'),

    updateProfile: (profileData: UserProfileUpdateData) => {
      if (!profileData || typeof profileData !== 'object') {
        throw new Error('Dados do perfil inválidos');
      }
      return invocarComDiagnostico('user:updateProfile', profileData);
    },

    uploadAvatar: (base64Data: string) => {
      if (typeof base64Data !== 'string' || !base64Data) {
        throw new Error('Dados da imagem inválidos');
      }
      return invocarComDiagnostico('user:uploadAvatar', base64Data);
    },

    getAvatar: () => {
      return invocarComDiagnostico('user:getAvatar');
    },
  },

  // Solicitantes
  solicitante: {
    findAll: (filters?: SolicitanteFilters, options?: PaginationOptions) => {
      return invocarComDiagnostico('solicitante:findAll', filters, options);
    },

    findAllSemFiltroStatus: (filters?: SolicitanteFilters, options?: PaginationOptions) => {
      return invocarComDiagnostico('solicitante:findAllSemFiltroStatus', filters, options);
    },

    findById: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('solicitante:findById', id.trim());
    },

    create: (solicitanteData: SolicitanteCreateData) => {
      if (!solicitanteData || typeof solicitanteData !== 'object') {
        throw new Error('Dados do solicitante inválidos');
      }
      if (!solicitanteData.nome) {
        throw new Error('Nome é obrigatório');
      }
      return invocarComDiagnostico('solicitante:create', solicitanteData);
    },

    update: (id: string, updateData: SolicitanteUpdateData) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      if (!updateData || typeof updateData !== 'object') {
        throw new Error('Dados de atualização inválidos');
      }
      return invocarComDiagnostico('solicitante:update', id.trim(), updateData);
    },

    delete: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('solicitante:delete', id.trim());
    },

    hardDelete: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('solicitante:hardDelete', id.trim());
    },

    toggleStatus: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('solicitante:toggleStatus', id.trim());
    },

    findByTipo: (tipo: string) => {
      if (typeof tipo !== 'string' || !tipo.trim()) {
        throw new Error('Tipo inválido');
      }
      return invocarComDiagnostico('solicitante:findByTipo', tipo.trim());
    },

    findTipos: () => {
      return invocarComDiagnostico('solicitante:findTipos');
    },

    findAtivos: (filters = {}, options = {}) => {
      return invocarComDiagnostico('solicitante:findAtivos', filters, options);
    },
  },

  // Tipos de Exame
  tipoExame: {
    findAll: () => {
      return invocarComDiagnostico('tipo-exame:findAll');
    },

    findById: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('tipo-exame:findById', id.trim());
    },

    create: (tipoExameData: TipoExameCreateData) => {
      if (!tipoExameData || typeof tipoExameData !== 'object') {
        throw new Error('Dados do tipo de exame inválidos');
      }
      if (!tipoExameData.codigo) {
        throw new Error('Código é obrigatório');
      }
      if (!tipoExameData.nome) {
        throw new Error('Nome é obrigatório');
      }
      return invocarComDiagnostico('tipo-exame:create', tipoExameData);
    },

    update: (id: string, updateData: TipoExameUpdateData) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      if (!updateData || typeof updateData !== 'object') {
        throw new Error('Dados de atualização inválidos');
      }
      return invocarComDiagnostico('tipo-exame:update', id.trim(), updateData);
    },

    delete: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('tipo-exame:delete', id.trim());
    },

    findComTemplate: () => {
      return invocarComDiagnostico('tipo-exame:findComTemplate');
    },

    atualizarTemplate: (id: string, template: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      if (typeof template !== 'string') {
        throw new Error('Template inválido');
      }
      return invocarComDiagnostico('tipo-exame:atualizarTemplate', id.trim(), template);
    },

    obterTemplate: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('tipo-exame:obterTemplate', id.trim());
    },

    toggleStatus: (id: string) => {
      if (typeof id !== 'string' || !id.trim()) {
        throw new Error('ID inválido');
      }
      return invocarComDiagnostico('tipo-exame:toggleStatus', id.trim());
    },

    findAllSemFiltroStatus: () => {
      return invocarComDiagnostico('tipo-exame:findAllSemFiltroStatus');
    },
  },

  configuracao: {
    obter: (chave: string) => {
      if (typeof chave !== 'string' || !chave.trim()) {
        throw new Error('Chave inválida');
      }
      return invocarComDiagnostico('configuracao:obter', chave.trim());
    },
    salvar: (chave: string, valor: string, tipo?: string, descricao?: string) => {
      if (typeof chave !== 'string' || !chave.trim()) {
        throw new Error('Chave inválida');
      }
      return invocarComDiagnostico('configuracao:salvar', chave.trim(), valor, tipo, descricao);
    },
  },

  rede: {
    estadoProxy: () => invocarComDiagnostico('rede:estado-proxy'),
    salvarCredenciaisProxy: (usuario: string, senha: string) => invocarComDiagnostico('rede:salvar-credenciais-proxy', { usuario, senha }),
    removerCredenciaisProxy: () => invocarComDiagnostico('rede:remover-credenciais-proxy'),
    onAutenticacaoNecessaria: (callback: (aviso: import('../shared/types/rede.types.js').AvisoProxyRede) => void) => {
      const listener = (_evento: Electron.IpcRendererEvent, valor: unknown) => {
        if (typeof valor !== 'object' || valor === null) return;
        const { motivo } = valor as Record<string, unknown>;
        if (motivo === 'sem_credenciais' || motivo === 'credenciais_recusadas') callback({ motivo });
      };
      ipcRenderer.on('rede:proxy-autenticacao-necessaria', listener);
      return () => ipcRenderer.removeListener('rede:proxy-autenticacao-necessaria', listener);
    },
  },

  gdl: {
    obterEstadoCredenciais: (ambiente: 'producao' | 'homologacao') => invocarComDiagnostico('gdl:obter-estado-credenciais', ambiente),
    salvarCredenciais: (ambiente: 'producao' | 'homologacao', credenciais: { login: string; senha: string; cpfUsuario: string }) => invocarComDiagnostico('gdl:salvar-credenciais', ambiente, credenciais),
    excluirCredenciais: (ambiente: 'producao' | 'homologacao'): Promise<UserResponse> => invocarComDiagnostico('gdl:excluir-credenciais', ambiente),
    obterEstadoConexao: (): Promise<UserResponse<EstadoConexaoGdl>> => invocarComDiagnostico('gdl:obter-estado-conexao'),
    verificarConexao: (): Promise<UserResponse<EstadoConexaoGdl>> => invocarComDiagnostico('gdl:verificar-conexao'),
    onEstadoConexaoAlterado: (callback: (estado: EstadoConexaoGdl) => void) => {
      const ouvinte = (_evento: Electron.IpcRendererEvent, estado: unknown) => {
        if (ehEstadoConexaoGdl(estado)) callback(estado);
      };
      ipcRenderer.on('gdl:estado-conexao-alterado', ouvinte);
      return () => ipcRenderer.removeListener('gdl:estado-conexao-alterado', ouvinte);
    },
    confirmarCertificado: (impressaoDigital: string): Promise<UserResponse> => {
      if (typeof impressaoDigital !== 'string' || !impressaoDigital) throw new Error('Certificado inválido');
      return invocarComDiagnostico('gdl:confirmar-certificado', impressaoDigital);
    },
    consultarRepsMesmoCaso: (laudoId: string): Promise<UserResponse<RepsMesmoCasoGdl>> => invocarComDiagnostico('gdl:consultar-reps-mesmo-caso', laudoId),
    copiarEmailSuporte: (): Promise<UserResponse<{ email: string }>> => invocarComDiagnostico('gdl:copiar-email-suporte'),
    obterPreferenciaListagem: (): Promise<UserResponse<{ habilitada: boolean }>> => invocarComDiagnostico('gdl:obter-preferencia-listagem'),
    definirPreferenciaListagem: (habilitada: boolean): Promise<UserResponse<{ habilitada: boolean }>> => {
      if (typeof habilitada !== 'boolean') throw new Error('Preferência de listagem inválida');
      return invocarComDiagnostico('gdl:definir-preferencia-listagem', habilitada);
    },
    obterAvisosReiteracao: (): Promise<UserResponse<AvisoReiteracaoGdl[]>> => invocarComDiagnostico('gdl:obter-avisos-reiteracao'),
    onAvisosAlterados: (callback: (reiniciar: boolean) => void) => {
      const listener = (_evento: Electron.IpcRendererEvent, reiniciar: unknown) => callback(reiniciar === true);
      ipcRenderer.on('gdl:avisos-alterados', listener);
      return () => ipcRenderer.removeListener('gdl:avisos-alterados', listener);
    },
    obterMinhasRepsCache: (): Promise<UserResponse<SnapshotMinhasRepsGdl | null>> => invocarComDiagnostico('gdl:obter-minhas-reps-cache'),
    atualizarMinhasRepsCache: (forcar: boolean): Promise<UserResponse<SnapshotMinhasRepsGdl>> => {
      if (typeof forcar !== 'boolean') throw new Error('Opção de atualização inválida');
      return invocarComDiagnostico('gdl:atualizar-minhas-reps-cache', forcar);
    },
    testarConexao: (ambiente?: string) => invocarComDiagnostico('gdl:testar-conexao', ambiente),
    obterValidacaoSessao: (ambiente?: string) => invocarComDiagnostico('gdl:obter-validacao-sessao', ambiente),
    limparValidacaoSessao: (ambiente?: string) => invocarComDiagnostico('gdl:limpar-validacao-sessao', ambiente),
    validarCredenciais: (ambiente: string, credenciais: { login: string; senha: string; cpfUsuario?: string }, numero: string, ano: string) => {
      if (typeof ambiente !== 'string' || !ambiente.trim()) {
        throw new Error('Ambiente GDL é obrigatório');
      }
      if (typeof numero !== 'string' || !numero.trim()) {
        throw new Error('Número da REP é obrigatório');
      }
      if (typeof ano !== 'string' || !ano.trim()) {
        throw new Error('Ano da REP é obrigatório');
      }
      return invocarComDiagnostico('gdl:validar-credenciais', ambiente.trim(), credenciais, numero.trim(), ano.trim());
    },
    identificarRep: (numero: string, ano: string, naturezaLista?: string): Promise<UserResponse<ConsultaIdentificacaoRepGdl>> =>
      invocarComDiagnostico('gdl:identificar-rep', numero.replace(/\D/g, ''), ano.trim(), naturezaLista),
    completarConsultaRep: (consultaId: string, abrirDetalhes: boolean): Promise<UserResponse<ConsultaIdentificacaoRepGdl>> => invocarComDiagnostico('gdl:completar-consulta-rep', consultaId, abrirDetalhes),
    descartarConsultaRep: (): Promise<UserResponse> => invocarComDiagnostico('gdl:descartar-consulta-rep'),
    converterConsultaRep: (consultaId: string, tipoExameId: string): Promise<UserResponse<ResultadoImportacaoGdl>> =>
      invocarComDiagnostico('gdl:converter-consulta-rep', consultaId, tipoExameId),
    consultarRep: (numero: string, ano: string) => {
      if (typeof numero !== 'string' || !numero.trim()) {
        throw new Error('Número da REP é obrigatório');
      }
      if (typeof ano !== 'string' || !ano.trim()) {
        throw new Error('Ano da REP é obrigatório');
      }
      return invocarComDiagnostico('gdl:consultar-rep', numero.trim(), ano.trim());
    },
    completarAtualizacaoRep: (repId: string, consultaId: string, abrirDetalhes: boolean): Promise<UserResponse<PreviaAtualizacaoRepGdl>> => invocarComDiagnostico('gdl:completar-atualizacao-rep', repId, consultaId, abrirDetalhes),
    prepararAtualizacaoRep: (repId: string): Promise<UserResponse<PreviaAtualizacaoRepGdl>> => {
      if (typeof repId !== 'string' || !repId.trim()) throw new Error('REP inválida');
      return invocarComDiagnostico('gdl:preparar-atualizacao-rep', repId);
    },
    aplicarAtualizacaoRep: (entrada: AplicarAtualizacaoRepGdlEntrada): Promise<UserResponse<ResultadoAtualizacaoRepGdl>> => {
      if (!entrada || typeof entrada.operacaoId !== 'string' || !Array.isArray(entrada.diferencasSelecionadas)) throw new Error('Dados de atualização inválidos');
      return invocarComDiagnostico('gdl:aplicar-atualizacao-rep', entrada);
    },
    prepararBlocoCondicional: (laudoId: string, origem: string, consultaConfirmada: string | null): Promise<UserResponse<PreviaBlocoGdl>> => invocarComDiagnostico('gdl:preparar-bloco-condicional', laudoId, origem, consultaConfirmada),
    aplicarBlocoCondicional: (operacaoId: string): Promise<UserResponse<void>> => invocarComDiagnostico('gdl:aplicar-bloco-condicional', operacaoId),
    listarImagensLaudo: (laudoId: string) => {
      if (typeof laudoId !== 'string' || !laudoId.trim()) throw new Error('Laudo inválido');
      return invocarComDiagnostico('gdl:listar-imagens-laudo', laudoId);
    },
    obterMiniaturasImagensLaudo: (laudoId: string, sessaoId: string, idsSelecao: string[]) => {
      if (typeof laudoId !== 'string' || !laudoId.trim()) throw new Error('Laudo inválido');
      if (typeof sessaoId !== 'string' || !sessaoId.trim()) throw new Error('Sessão de imagens inválida');
      if (!Array.isArray(idsSelecao) || idsSelecao.length > 30 || idsSelecao.some(id => typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id))) {
        throw new Error('Solicitação de miniaturas inválida');
      }
      return invocarComDiagnostico('gdl:obter-miniaturas-imagens-laudo', laudoId, sessaoId, idsSelecao);
    },
    onProgressoImagensLaudo: (callback: (progresso: ProgressoListaFotosGdl) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, progresso: unknown) => {
        if (progressoListaFotosGdlValidoNoPreload(progresso)) callback(progresso);
      };
      ipcRenderer.on('gdl:progresso-imagens-laudo', listener);
      return () => ipcRenderer.removeListener('gdl:progresso-imagens-laudo', listener);
    },
    capturarImagensLaudo: (laudoId: string, sessaoId: string, idsSelecao: string[], permitirDuplicadas?: boolean) => {
      if (typeof laudoId !== 'string' || !laudoId.trim()) throw new Error('Laudo inválido');
      if (typeof sessaoId !== 'string' || !sessaoId.trim()) throw new Error('Sessão de imagens inválida');
      if (!Array.isArray(idsSelecao) || idsSelecao.some(id => typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id))) {
        throw new Error('Seleção de imagens inválida');
      }
      return invocarComDiagnostico('gdl:capturar-imagens-laudo', laudoId, sessaoId, idsSelecao, permitirDuplicadas);
    },
    fecharSessaoImagensLaudo: (laudoId: string, sessaoId: string) => invocarComDiagnostico('gdl:fechar-sessao-imagens-laudo', laudoId, sessaoId),
  },

  rep: {
    findAll: () => invocarComDiagnostico('rep:findAll'),
    findById: (id: string) => invocarComDiagnostico('rep:findById', id),
    findByNumero: (numero: string) => invocarComDiagnostico('rep:findByNumero', numero),
    create: (data: IpcPayload) => invocarComDiagnostico('rep:create', data),
    update: (id: string, data: IpcPayload) => invocarComDiagnostico('rep:update', id, data),
    delete: (id: string, senha?: string) => invocarComDiagnostico('rep:delete', id, ...(senha === undefined ? [] : [senha])),
    updateStatus: (id: string, status: string) => invocarComDiagnostico('rep:updateStatus', id, status),
  },

  dashboard: {
    resumo: () => invocarComDiagnostico('dashboard:resumo'),
    cronologiaLaudo: (laudoId: string) => invocarComDiagnostico('dashboard:cronologia-laudo', laudoId),
    consultarLaudos: (entrada: DashboardConsultaLaudosEntrada) => invocarComDiagnostico('dashboard:consultar-laudos', entrada),
    producaoLaudos: (entrada?: DashboardProducaoLaudosEntrada) => invocarComDiagnostico('dashboard:producao-laudos', entrada),
  },

  categoria: {
    findAll: () => invocarComDiagnostico('categoria:findAll'),
    findArvore: () => invocarComDiagnostico('categoria:findArvore'),
    create: (data: IpcPayload) => invocarComDiagnostico('categoria:create', data),
    update: (id: string, data: IpcPayload) => invocarComDiagnostico('categoria:update', id, data),
    delete: (id: string) => invocarComDiagnostico('categoria:delete', id),
  },

  placeholder: {
    findAll: () => invocarComDiagnostico('placeholder:findAll'),
    findById: (id: string) => invocarComDiagnostico('placeholder:findById', id),
    create: (data: IpcPayload) => invocarComDiagnostico('placeholder:create', data),
    update: (id: string, data: IpcPayload) => invocarComDiagnostico('placeholder:update', id, data),
    delete: (id: string) => invocarComDiagnostico('placeholder:delete', id),
  },

  template: {
    findAll: () => invocarComDiagnostico('template:findAll'),
    findById: (id: string) => invocarComDiagnostico('template:findById', id),
    findByTipoExame: (tipoExameId: string) => invocarComDiagnostico('template:findByTipoExame', tipoExameId),
    statusIntegrados: () => invocarComDiagnostico('template:statusIntegrados'),
    create: (data: IpcPayload) => invocarComDiagnostico('template:create', data),
    update: (id: string, data: IpcPayload) => invocarComDiagnostico('template:update', id, data),
    delete: (id: string) => invocarComDiagnostico('template:delete', id),
    findSecoes: (templateId: string) => invocarComDiagnostico('template:findSecoes', templateId),
    createSecao: (data: CriarSecaoTemplateInput) => invocarComDiagnostico('template:createSecao', data),
    updateSecao: (id: string, data: AtualizarSecaoTemplateInput) => invocarComDiagnostico('template:updateSecao', id, data),
    deleteSecao: (id: string) => invocarComDiagnostico('template:deleteSecao', id),
    reordenarSecoes: (templateId: string, idsOrdenados: string[]) => invocarComDiagnostico('template:reordenarSecoes', templateId, idsOrdenados),
    previewPDF: (html: string, margins?: { top: number; right: number; bottom: number; left: number }, headerTemplate?: string, titulo?: string) => invocarComDiagnostico('template:previewPDF', { html, margins, headerTemplate, titulo }),
    importarArquivo: (): Promise<ImportarArquivoResponse> => invocarComDiagnostico('template:importarArquivo'),
    exportarPacote: (templateId: string) => invocarComDiagnostico('template:exportarPacote', templateId),
    selecionarPacote: () => invocarComDiagnostico('template:selecionarPacote'),
    importarPacote: (caminho: string, criarTipo: boolean) => invocarComDiagnostico('template:importarPacote', caminho, criarTipo),
    clonar: (templateId: string) => invocarComDiagnostico('template:clonar', templateId),
    salvarCompleto: (dados: SalvarTemplateCompletoInput): Promise<SalvarTemplateCompletoResponse> => invocarComDiagnostico('template:salvarCompleto', dados),
  },

  laudo: {
    obterBlocoCondicionalOriginal: (laudoId: string, origem: string) => invocarComDiagnostico('laudo:obterBlocoCondicionalOriginal', laudoId, origem),
    exportarBkp: (laudoId, senha, incluirConversa) => invocarComDiagnostico('laudo:exportarBkp', laudoId, senha, incluirConversa),
    selecionarBkp: () => invocarComDiagnostico('laudo:selecionarBkp'),
    analisarBkp: (selecaoId, senha) => invocarComDiagnostico('laudo:analisarBkp', selecaoId, senha),
    importarBkp: (operacaoId, senha, confirmar) => invocarComDiagnostico('laudo:importarBkp', operacaoId, senha, confirmar),
    cancelarBkp: id => invocarComDiagnostico('laudo:cancelarBkp', id),
    contextoWizard: (laudoId: string) => invocarComDiagnostico('laudo:contextoWizard', laudoId),
    calcularPecasWizard: (laudoId: string, respostas: RespostasIncorporadas, wizardId?: string) => invocarComDiagnostico('laudo:calcularPecasWizard', laudoId, respostas, wizardId),
    findAll: () => invocarComDiagnostico('laudo:findAll'),
    findAllByRepId: (repId: string) => invocarComDiagnostico('laudo:findAllByRepId', repId),
    findById: (id: string) => invocarComDiagnostico('laudo:findById', id),
    findByRepId: (repId: string) => invocarComDiagnostico('laudo:findByRepId', repId),
    updateConteudo: (laudoId: string, conteudo: string) => invocarComDiagnostico('laudo:updateConteudo', laudoId, conteudo),
    atualizarApresentacao: (laudoId: string, personalizacao: PersonalizacaoLaudo) => invocarComDiagnostico('laudo:atualizarApresentacao', laudoId, personalizacao),
    create: (data: { rep_id: string; template_id: string }) => invocarComDiagnostico('laudo:create', data),
    delete: (laudoId: string, senha?: string) => invocarComDiagnostico('laudo:delete', laudoId, ...(senha === undefined ? [] : [senha])),
    updateStatus: (laudoId: string, status: string) => invocarComDiagnostico('laudo:updateStatus', laudoId, status),
    gerarWizard: (params: IpcPayload) => invocarComDiagnostico('laudo:gerarWizard', params),
    salvarProgressoWizard: (laudoId: string, respostas: IpcPayload) => invocarComDiagnostico('laudo:salvarProgressoWizard', laudoId, respostas),
    getRespostasWizard: (laudoId: string) => invocarComDiagnostico('laudo:getRespostasWizard', laudoId),
    exportar: (params: ExportacaoLaudoParams) => invocarComDiagnostico('laudo:exportar', params),
    verificarLibreOffice: () => invocarComDiagnostico('laudo:verificarLibreOffice'),
    sincronizarSecoes: (laudoId: string) => invocarComDiagnostico('laudo:sincronizarSecoes', laudoId),
  },

  googleDrive: {
    estadoRapido: () => invocarComDiagnostico('google-drive:estado-rapido'),
    estado: () => invocarComDiagnostico('google-drive:estado'),
    resumoCache: () => invocarComDiagnostico('google-drive:resumo-cache'),
    resumo: (forcarAtualizacao = false) => invocarComDiagnostico('google-drive:resumo', forcarAtualizacao),
    conectar: () => invocarComDiagnostico('google-drive:conectar'),
    cancelarConexao: () => invocarComDiagnostico('google-drive:cancelar-conexao'),
    desconectar: () => invocarComDiagnostico('google-drive:desconectar'),
    abrirPasta: () => invocarComDiagnostico('google-drive:abrir-pasta'),
    abrirPastaCopia: (copiaId: string, revisao: string) => invocarComDiagnostico('google-drive:abrir-pasta-copia', copiaId, revisao),
    definirEnvioAutomatico: (ativo: boolean) => invocarComDiagnostico('google-drive:definir-envio-automatico', ativo),
    listarCopias: () => invocarComDiagnostico('google-drive:listar-copias'),
      listarLaudosConcluidos: () => invocarComDiagnostico('google-drive:listar-laudos-concluidos'),
      enviarLaudo: (laudoId: string, confirmarSubstituicao: boolean) => invocarComDiagnostico('google-drive:enviar-laudo', laudoId, confirmarSubstituicao),
      verificar: (copiaId: string, operacaoId: string) => invocarComDiagnostico('google-drive:verificar', copiaId, operacaoId),
      cancelarVerificacao: (operacaoId: string) => invocarComDiagnostico('google-drive:cancelar-verificacao', operacaoId),
      onProgressoVerificacao: (callback) => {
        const ouvinte = (_evento: Electron.IpcRendererEvent, progresso: unknown) => {
          if (!progresso || typeof progresso !== 'object') return;
          const dados = progresso as Record<string, unknown>;
          if (typeof dados.operacaoId !== 'string' || typeof dados.recebidos !== 'number' || !Number.isFinite(dados.recebidos)) return;
          callback({ operacaoId: dados.operacaoId, recebidos: dados.recebidos, total: typeof dados.total === 'number' && Number.isFinite(dados.total) ? dados.total : undefined });
        };
        ipcRenderer.on('google-drive:progresso-verificacao', ouvinte);
        return () => ipcRenderer.removeListener('google-drive:progresso-verificacao', ouvinte);
      },
      prepararVisualizacao: (copiaId: string) => invocarComDiagnostico('google-drive:preparar-visualizacao', copiaId),
      analisarRestauracao: (copiaId: string) => invocarComDiagnostico('google-drive:analisar-restauracao', copiaId),
      confirmarRestauracao: (operacaoId: string, confirmarSubstituicao: boolean) => invocarComDiagnostico('google-drive:confirmar-restauracao', operacaoId, confirmarSubstituicao),
      cancelarRestauracao: (operacaoId: string) => invocarComDiagnostico('google-drive:cancelar-restauracao', operacaoId),
      moverParaLixeira: (copiaId: string, revisao: string) => invocarComDiagnostico('google-drive:mover-para-lixeira', copiaId, revisao),
  },

  wizard: {
    findAll: () => invocarComDiagnostico('wizard:findAll'),
    findById: (id: string) => invocarComDiagnostico('wizard:findById', id),
    findByTipoExame: (tipoExameId: string) => invocarComDiagnostico('wizard:findByTipoExame', tipoExameId),
    create: (data: IpcPayload) => invocarComDiagnostico('wizard:create', data),
    update: (id: string, data: IpcPayload) => invocarComDiagnostico('wizard:update', id, data),
    delete: (id: string) => invocarComDiagnostico('wizard:delete', id),
    getArvore: (wizardId: string) => invocarComDiagnostico('wizard:getArvore', wizardId),
    saveArvore: (wizardId: string, arvore: IpcPayload) => invocarComDiagnostico('wizard:saveArvore', wizardId, arvore),
  },

  categoriaPeca: {
    findAll: () => invocarComDiagnostico('categoria-peca:findAll'),
    findArvore: () => invocarComDiagnostico('categoria-peca:findArvore'),
    create: (data: IpcPayload) => invocarComDiagnostico('categoria-peca:create', data),
    update: (id: string, data: IpcPayload) => invocarComDiagnostico('categoria-peca:update', id, data),
    delete: (id: string) => invocarComDiagnostico('categoria-peca:delete', id),
  },

  peca: {
    findAll: () => invocarComDiagnostico('peca:findAll'),
    findById: (id: string) => invocarComDiagnostico('peca:findById', id),
    create: (data: IpcPayload) => invocarComDiagnostico('peca:create', data),
    update: (id: string, data: IpcPayload) => invocarComDiagnostico('peca:update', id, data),
    delete: (id: string) => invocarComDiagnostico('peca:delete', id),
    search: (query: string) => invocarComDiagnostico('peca:search', query),
    findByCategoria: (categoriaId: string) => invocarComDiagnostico('peca:findByCategoria', categoriaId),
    findByCategoriaRecursiva: (categoriaId: string) => invocarComDiagnostico('peca:findByCategoriaRecursiva', categoriaId),
  },

  regraWizard: {
    findByWizard: (wizardId: string) => invocarComDiagnostico('regra-wizard:findByWizard', wizardId),
    save: (regras: IpcPayload[]) => invocarComDiagnostico('regra-wizard:save', regras),
    calcularPecas: (wizardId: string, respostas: IpcPayload) => invocarComDiagnostico('regra-wizard:calcularPecas', wizardId, respostas),
  },

  ia: {
    obterEstadoCredenciais: () => invocarComDiagnostico('ia:obter-estado-credenciais'),
    salvarCredenciais: (credenciais: { groq?: string; gemini?: string }) => invocarComDiagnostico('ia:salvar-credenciais', credenciais),
    obterContexto: () => invocarComDiagnostico('ia:obter-contexto'),
    obterPerfil: () => invocarComDiagnostico('ia:obter-perfil'),
    salvarPerfil: (perfil: PerfilRespostaIa) => invocarComDiagnostico('ia:salvar-perfil', perfil),
    planejar: (solicitacao: SolicitacaoIa) => invocarComDiagnostico('ia:planejar', solicitacao),
    executar: (solicitacao: SolicitacaoIa) => invocarComDiagnostico('ia:executar', solicitacao),
    consultar: (solicitacao: SolicitacaoConsultaIa) => invocarComDiagnostico('ia:consultar', solicitacao),
    transcreverAudio: (solicitacao: SolicitacaoTranscricaoIa) => invocarComDiagnostico('ia:transcrever-audio', solicitacao),
    descreverImagem: (solicitacao: SolicitacaoDescricaoImagemIa) => invocarComDiagnostico('ia:descrever-imagem', solicitacao),
    cancelar: (operationId: string) => invocarComDiagnostico('ia:cancelar', operationId),
    descartarRetomada: (retomadaId: string) => invocarComDiagnostico('ia:descartar-retomada', retomadaId),
    carregarConversa: (laudoId: string) => invocarComDiagnostico('ia:carregar-conversa', laudoId),
    gravarConversa: (laudoId: string, geracao: number, mensagens: MensagemConversaIa[]) => invocarComDiagnostico('ia:gravar-conversa', laudoId, geracao, mensagens),
    testarConexao: (solicitacao: SolicitacaoTesteConexaoIa) => invocarComDiagnostico('ia:testar-conexao', solicitacao),
    copiarResposta: (texto: string, html?: string) => invocarComDiagnostico('ia:copiar-resposta', texto, html),
    onProgresso: (callback: (progresso: ProgressoIa) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, progresso: unknown) => {
        if (progressoIaValidoNoPreload(progresso)) callback(progresso);
      };
      ipcRenderer.on('ia:progresso', listener);
      return () => ipcRenderer.removeListener('ia:progresso', listener);
    },
    onProgressoConsulta: (callback: (progresso: ProgressoConsultaIa) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, progresso: unknown) => {
        if (progressoConsultaIaValidoNoPreload(progresso)) callback(progresso);
      };
      ipcRenderer.on('ia:consulta-progresso', listener);
      return () => ipcRenderer.removeListener('ia:consulta-progresso', listener);
    },
    painelAbrir: (sessionId: string) => enviarComDiagnostico('ia:painel-abrir', sessionId),
    painelFechar: () => enviarComDiagnostico('ia:painel-fechar'),
    painelPronto: () => enviarComDiagnostico('ia:painel-pronto'),
    painelPublicar: (sessionId: string, atualizacao: AtualizacaoPainelIa) => enviarComDiagnostico('ia:painel-publicar', sessionId, atualizacao),
    painelEnviarComando: (comando: ComandoPainelIa) => enviarComDiagnostico('ia:painel-comando', comando),
    painelReencaixar: () => enviarComDiagnostico('ia:painel-reencaixar'),
    onPainelPronto: (callback: (sessionId: string) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, sessionId: string) => callback(sessionId);
      ipcRenderer.on('ia:painel-pronto', listener);
      return () => ipcRenderer.removeListener('ia:painel-pronto', listener);
    },
    onPainelEstado: (callback: (estado: unknown) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, estado: unknown) => callback(estado);
      ipcRenderer.on('ia:painel-estado', listener);
      return () => ipcRenderer.removeListener('ia:painel-estado', listener);
    },
    onPainelComando: (callback: (comando: ComandoPainelIa) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, comando: ComandoPainelIa) => callback(comando);
      ipcRenderer.on('ia:painel-comando', listener);
      return () => ipcRenderer.removeListener('ia:painel-comando', listener);
    },
    onPainelReencaixar: (callback: (sessionId: string) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, sessionId: string) => callback(sessionId);
      ipcRenderer.on('ia:painel-reencaixar', listener);
      return () => ipcRenderer.removeListener('ia:painel-reencaixar', listener);
    },
    onPainelFechado: (callback: (sessionId: string) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, sessionId: string) => callback(sessionId);
      ipcRenderer.on('ia:painel-fechado', listener);
      return () => ipcRenderer.removeListener('ia:painel-fechado', listener);
    },
  },

  notebooklm: {
    abrir: () => invocarComDiagnostico('notebooklm:abrir'),
  },

  backup: {
    criar: (tipo: TipoBackup, senha: string) => invocarComDiagnostico('backup:criar', tipo, senha),
    selecionar: (tipo: TipoBackup) => invocarComDiagnostico('backup:selecionar', tipo),
    analisar: (selecaoId: string, senha: string) => invocarComDiagnostico('backup:analisar', selecaoId, senha),
    confirmar: (operacaoId: string, senha: string) => invocarComDiagnostico('backup:confirmar', operacaoId, senha),
    cancelar: (operacaoId: string) => invocarComDiagnostico('backup:cancelar', operacaoId),
  },

  atualizacao: {
    estado: () => invokeSeguro<RespostaAtualizacao>('atualizacao:estado'),
    verificar: () => invokeSeguro<RespostaAtualizacao>('atualizacao:verificar'),
    baixar: () => invokeSeguro<RespostaAtualizacao>('atualizacao:baixar'),
    adiar: () => invokeSeguro<RespostaAtualizacao>('atualizacao:adiar'),
    instalarAgora: () => invokeSeguro<RespostaAtualizacao>('atualizacao:instalar-agora'),
    agendar: () => invokeSeguro<RespostaAtualizacao>('atualizacao:agendar'),
    mostrarPacote: () => invokeSeguro<{ success: boolean }>('atualizacao:mostrar-pacote'),
    copiarDetalhes: (falha: FalhaAtualizacao) => invokeSeguro<{ success: boolean }>('atualizacao:copiar-detalhes', falha),
    onProgresso: (callback: (progresso: ProgressoAtualizacao) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, progresso: unknown) => {
        if (progressoAtualizacaoValidoNoPreload(progresso)) callback(progresso);
      };
      ipcRenderer.on('atualizacao:progresso', listener);
      return () => ipcRenderer.removeListener('atualizacao:progresso', listener);
    },
    onEstado: (callback: (estado: EstadoAtualizacaoResposta) => void) => {
      const listener = (_evento: Electron.IpcRendererEvent, estado: unknown) => {
        if (estadoAtualizacaoValidoNoPreload(estado)) callback(estado);
      };
      ipcRenderer.on('atualizacao:estado-alterado', listener);
      return () => ipcRenderer.removeListener('atualizacao:estado-alterado', listener);
    },
    onSolicitarReinicio: (callback: () => AutorizacaoReinicioAtualizacao) => {
      const listener = (_event: Electron.IpcRendererEvent, id: unknown) => {
        if (typeof id !== 'string') return;
        let resposta: AutorizacaoReinicioAtualizacao = { autorizado: false, impedimentos: [] };
        try {
          resposta = callback();
        } catch {
          resposta = { autorizado: false, impedimentos: [] };
        }
        void invokeSeguro('atualizacao:responder-reinicio', id, autorizacaoReinicioValida(resposta) ? resposta : { autorizado: false, impedimentos: [] });
      };
      ipcRenderer.on('atualizacao:solicitar-reinicio', listener);
      return () => ipcRenderer.removeListener('atualizacao:solicitar-reinicio', listener);
    },
  },

  log: {
    listar: (filters?: Record<string, unknown>) => invocarComDiagnostico('log:listar', filters),
    limpar: () => invocarComDiagnostico('log:limpar'),
    listarAuditoria: (filters?: Record<string, unknown>) => invocarComDiagnostico('log:listar-auditoria', filters),
    limparAuditoria: (userId?: string) => invocarComDiagnostico('log:limpar-auditoria', userId),
    contar: () => invocarComDiagnostico('log:contar'),
    timelineRep: (repId: string) => invocarComDiagnostico('log:timeline-rep', repId),
  },

  desempenho: {
    estado: () => invocarComDiagnostico('desempenho:estado'),
    configurarPerfil: (perfil: 'importante' | 'critico') => invocarComDiagnostico('desempenho:configurar-perfil', perfil),
    iniciarDetalhada: () => invocarComDiagnostico('desempenho:iniciar-detalhada'),
    pararDetalhada: () => invocarComDiagnostico('desempenho:parar-detalhada'),
    marcarProblema: () => invocarComDiagnostico('desempenho:marcar-problema'),
    listar: () => invocarComDiagnostico('desempenho:listar'),
    exportarCsv: () => invocarComDiagnostico('desempenho:exportar-csv'),
    registrar: (entrada: EventoDesempenhoEntrada) => enviarComDiagnostico('desempenho:registrar', entrada),
    onPerfilAlterado: callback => {
      const listener = (_evento: Electron.IpcRendererEvent, estado: EstadoCapturaDesempenho) => callback(estado);
      ipcRenderer.on('desempenho:perfil-alterado', listener);
      return () => ipcRenderer.removeListener('desempenho:perfil-alterado', listener);
    },
  },

  capturaLogs: {
    estado: () => invocarComDiagnostico('captura-logs:estado'),
    iniciar: (sondas: SondaCapturaLogs[]) => invocarComDiagnostico('captura-logs:iniciar', sondas),
    parar: () => invocarComDiagnostico('captura-logs:parar'),
    marcarProblema: () => invocarComDiagnostico('captura-logs:marcar-problema'),
    listar: () => invocarComDiagnostico('captura-logs:listar'),
    exportar: (id: string) => invocarComDiagnostico('captura-logs:exportar', id),
    excluir: (id: string) => invocarComDiagnostico('captura-logs:excluir', id),
    limpar: () => invocarComDiagnostico('captura-logs:limpar'),
    onEstadoAlterado: callback => {
      const listener = (_evento: Electron.IpcRendererEvent, estado: EstadoCapturaLogs) => callback(estado);
      ipcRenderer.on('captura-logs:estado-alterado', listener);
      return () => ipcRenderer.removeListener('captura-logs:estado-alterado', listener);
    },
  },

  diagnosticoInterno: {
    atualizarContextoRenderer: (contexto: Record<string, unknown>) => {
      enviarComDiagnostico('diagnostico:atualizar-contexto-renderer', contexto);
    },
    registrarErroFatalRenderer: (erro: Record<string, unknown>) => {
      enviarComDiagnostico('diagnostico:erro-fatal-renderer', erro);
    },
    capturaProblemaAtiva: () => capturaProblemaDiagnosticoAtiva,
    registrarEventoEditorLaudo: (evento: EventoEditorLaudo) => {
      if (evento.evento === 'editor_pronto' && capturaProblemaDiagnosticoAtiva) {
        editorProntoParaSondasDiagnostico = true;
        ativarSondasIframesDiagnostico();
      } else if (evento.evento === 'sessao_encerrada' || evento.evento === 'editor_iniciando') {
        editorProntoParaSondasDiagnostico = false;
        observadorIframesDiagnostico?.disconnect();
      }
      if (capturaProblemaDiagnosticoAtiva) enviarComDiagnostico('diagnostico:registrar-evento', { tipo: 'editor_laudo', ...evento });
    },
  },

  ilustracoes: {
    reconciliarImagens: (laudoId: string) => invocarComDiagnostico('ilustracoes:reconciliar-imagens', laudoId),
    listarImagens: (laudoId: string) => invocarComDiagnostico('ilustracoes:listar-imagens', laudoId),
    obterImagem: (laudoId: string, imagemId: string) => invocarComDiagnostico('ilustracoes:obter-imagem', laudoId, imagemId),
    obterImagemEstagio: (laudoId: string, imagemId: string) => invocarComDiagnostico('ilustracoes:obter-imagem-estagio', laudoId, imagemId),
    obterImagemImpressao: (laudoId: string, imagemId: string, larguraMaxima: number) => invocarComDiagnostico('ilustracoes:obter-imagem-impressao', laudoId, imagemId, larguraMaxima),
    obterMiniaturas: (laudoId: string, ids: string[]) => invocarComDiagnostico('ilustracoes:obter-miniaturas', laudoId, ids),
    salvarImagem: (laudoId: string, imagem: SalvarImagemLaudoEntrada) => invocarComDiagnostico('ilustracoes:salvar-imagem', laudoId, imagem),
    estagiarImagem: (laudoId: string, imagem: SalvarImagemLaudoEntrada) => invocarComDiagnostico('ilustracoes:estagiar-imagem', laudoId, imagem),
    listarEstagio: (laudoId: string) => invocarComDiagnostico('ilustracoes:listar-estagio', laudoId),
    prepararInsercao: (laudoId: string, imagemId: string, larguraCss: number, alturaCss: number, densidade: number) =>
      invocarComDiagnostico('ilustracoes:preparar-insercao', laudoId, imagemId, larguraCss, alturaCss, densidade),
    descartarEstagio: (laudoId: string, imagemId?: string) => invocarComDiagnostico('ilustracoes:descartar-estagio', laudoId, imagemId),
    encerrarSessao: (laudoId: string) => invocarComDiagnostico('ilustracoes:encerrar-sessao', laudoId),
    excluirImagem: (laudoId: string, imagemId: string) => invocarComDiagnostico('ilustracoes:excluir-imagem', laudoId, imagemId),
    arquivarImagem: (laudoId: string, imagemId: string) => invocarComDiagnostico('ilustracoes:arquivar-imagem', laudoId, imagemId),
    disponibilizarImagem: (laudoId: string, imagemId: string) => invocarComDiagnostico('ilustracoes:disponibilizar-imagem', laudoId, imagemId),
    atualizarLegenda: (laudoId: string, imagemId: string, legenda: string) => invocarComDiagnostico('ilustracoes:atualizar-legenda', laudoId, imagemId, legenda),
    atualizarOrdem: (laudoId: string, ordem: AtualizarOrdemImagemLaudoEntrada[]) => invocarComDiagnostico('ilustracoes:atualizar-ordem', laudoId, ordem),
    openPanel: (laudoId: string, tituloLaudo?: string) => {
      if (typeof laudoId !== 'string' || !laudoId.trim()) throw new Error('Laudo inválido');
      enviarComDiagnostico('ilustracoes:open-panel', laudoId, tituloLaudo);
    },
    closePanel: () => enviarComDiagnostico('ilustracoes:close-panel'),
    syncToPanel: (data) => enviarComDiagnostico('ilustracoes:sync-to-panel', data),
    sendAction: (action, ...args) => enviarComDiagnostico('ilustracoes:panel-action', action, ...args),
    onPanelAction: (cb) => {
      const handler = (_event: Electron.IpcRendererEvent, action: string, ...args: unknown[]) => cb(action, ...args);
      ipcRenderer.on('ilustracoes:panel-action', handler);
      return () => { ipcRenderer.removeListener('ilustracoes:panel-action', handler); };
    },
    onStateSync: (cb) => {
      const handler = (_event: Electron.IpcRendererEvent, data: unknown) => cb(data);
      ipcRenderer.on('ilustracoes:state-sync', handler);
      return () => { ipcRenderer.removeListener('ilustracoes:state-sync', handler); };
    },
    onPanelClosed: (cb) => {
      const handler = () => cb();
      ipcRenderer.on('ilustracoes:panel-closed', handler);
      return () => { ipcRenderer.removeListener('ilustracoes:panel-closed', handler); };
    },
  },
} satisfies IpcAPI);

// Adicionar declaração de tipo para TypeScript no renderer
declare global {
  interface Window {
    ipcAPI: IpcAPI;
  }
}
