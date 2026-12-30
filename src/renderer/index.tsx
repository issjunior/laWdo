import type { ApiCredenciaisGdl } from '../preload/types';
import type { ApiBkpLaudo } from '../shared/types/laudo-bkp.types';
import React from 'react';
import type { EstadoConexaoGdl } from '@shared/gdl/conexao';
import ReactDOM, { type Root } from 'react-dom/client';
import App from './App.js';
import './styles/globals.css';
import type {
  AtualizarOrdemImagemLaudoEntrada,
  ImagemLaudoPersistida,
  ImagemLaudoResumo,
  ImagemEstagiadaLaudo,
  ImagemPreparadaEditor,
  FalhaImagemImpressao,
  MiniaturaImagemLaudo,
  ResultadoReconciliacaoImagensLaudo,
  SalvarImagemLaudoEntrada,
} from '@shared/types/imagem-laudo.types';
import type { AutorizacaoReinicioAtualizacao, RespostaAtualizacao } from '@shared/atualizacao/atualizacao.types';
import type { AtualizacaoPainelIa, ComandoPainelIa, LimiteUsoIa, PlanoExecucaoIaResumo, ProgressoConsultaIa, ProgressoIa, RespostaExecucaoIaIpc, SolicitacaoIa } from '@shared/types/ia.types';
import type { ProgressoAtualizacao } from '@shared/atualizacao/atualizacao.types';
import type {
  AmostraDesempenho,
  EstadoCapturaDesempenho,
  EventoDesempenhoEntrada,
} from '@shared/desempenho/contratos';
import type { EstadoCapturaLogs, ResumoCapturaLogs, SondaCapturaLogs } from '@shared/captura-logs/contratos';
import type { MiniaturaArquivoRepGdl, ProgressoListaFotosGdl } from '@shared/types/gdl-arquivos.types';
import type { RespostaImportacaoTemplate } from '@shared/types/importacao-template.types';
import type { RespostaSalvarTemplateCompleto, SalvarTemplateCompletoInput } from '@shared/types/template.types';

// Mantem a fronteira IPC legada solta ate a tipagem por canal ser tratada em tranche propria.
type IpcDadoLegado = ReturnType<typeof JSON.parse>;

interface AppInfoLegado {
  version: string;
  name: string;
  platform: string;
  osVersion: string;
  arch: string;
  memory: string;
  dbVersion: number;
}

interface IpcRespostaLegada {
  success: boolean;
  data?: IpcDadoLegado;
  user?: IpcDadoLegado;
  error: string;
  falhaPdf?: unknown;
  limiteRequisicoes?: LimiteUsoIa;
  figurasIlegiveis?: string[];
  message?: string;
  total?: number;
  temProxima?: boolean;
  proximoCursor?: string;
  count?: number;
  path?: string;
  valid?: boolean;
  senhaRecusada?: boolean;
  esperaMs?: number;
}

type IpcMetodoLegado = (...args: unknown[]) => Promise<IpcRespostaLegada>;

interface IpcGrupoLegado {
  [metodo: string]: IpcMetodoLegado;
}

interface IpcIlustracoesLegado {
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
  syncToPanel: (data: Record<string, unknown>) => void;
  sendAction: (action: string, ...args: unknown[]) => void;
  onPanelAction: (cb: (action: string, ...args: unknown[]) => void) => () => void;
  onStateSync: <T>(cb: (data: T) => void) => () => void;
  onPanelClosed: (cb: () => void) => () => void;
}

interface IpcDesempenhoRenderer {
  estado: () => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
  configurarPerfil: (perfil: 'importante' | 'critico') => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
  iniciarDetalhada: () => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
  pararDetalhada: () => Promise<{ success: boolean; data?: EstadoCapturaDesempenho; error?: string }>;
  marcarProblema: () => Promise<{ success: boolean; error?: string }>;
  listar: () => Promise<{ success: boolean; data?: AmostraDesempenho[]; error?: string }>;
  exportarCsv: () => Promise<{ success: boolean; canceled?: boolean; error?: string }>;
  registrar: (entrada: EventoDesempenhoEntrada) => void;
  onPerfilAlterado: (callback: (estado: EstadoCapturaDesempenho) => void) => () => void;
}

interface IpcCapturaLogsRenderer {
  estado: () => Promise<{ success: boolean; data?: EstadoCapturaLogs; error?: string }>;
  iniciar: (sondas: SondaCapturaLogs[]) => Promise<{ success: boolean; data?: EstadoCapturaLogs; error?: string }>;
  parar: () => Promise<{ success: boolean; data?: EstadoCapturaLogs; error?: string }>;
  marcarProblema: () => Promise<{ success: boolean; error?: string }>;
  listar: () => Promise<{ success: boolean; data?: ResumoCapturaLogs[]; error?: string }>;
  exportar: (id: string) => Promise<{ success: boolean; canceled?: boolean; error?: string }>;
  excluir: (id: string) => Promise<{ success: boolean; error?: string }>;
  limpar: () => Promise<{ success: boolean; error?: string }>;
  onEstadoAlterado: (callback: (estado: EstadoCapturaLogs) => void) => () => void;
}

interface IpcAPIRendererLegada {
  corretor: import('../shared/types/corretor.types.js').ApiCorretor;
  projetil: import('../shared/types/projetil.types.js').ProjetilIpcRenderer;
  croqui: import('../shared/types/croqui.types.js').ApiCroqui;
  croquiLaudo: import('../shared/types/croqui.types.js').ApiCroquiLaudo;
  croquiModelo: import('../shared/types/croqui.types.js').ApiCroquiModelo;
  ping: () => Promise<string>;
  getAppInfo: () => Promise<AppInfoLegado>;
  copiarEmailContato: () => Promise<{ success: boolean }>;
  logInfo: (module: string, message: string) => void | Promise<void>;
  logError: (module: string, message: string, error?: unknown) => void | Promise<void>;
  logWarning: (module: string, message: string) => void | Promise<void>;
  restartApp?: () => Promise<void>;
  closeApp: () => Promise<void>;
  protegerFechamento: (ativo: boolean) => void;
  onSolicitarFechamento: (callback: () => void) => () => void;
  confirmarFechamento: () => Promise<void>;
  cancelarFechamento: () => Promise<void>;
  openDevTools?: () => void;
  login: (username: string, password: string) => Promise<IpcRespostaLegada>;
  logout: () => Promise<{ success: boolean }>;
  verifyPassword: (password: string) => Promise<IpcRespostaLegada>;
  user: IpcGrupoLegado;
  solicitante: IpcGrupoLegado;
  tipoExame: IpcGrupoLegado;
  rep: IpcGrupoLegado;
  dashboard: IpcGrupoLegado;
  configuracao: IpcGrupoLegado;
  rede: {
    estadoProxy: () => Promise<{ success: boolean; data?: unknown; error?: string }>;
    salvarCredenciaisProxy: (usuario: string, senha: string) => Promise<{ success: boolean; data?: unknown; error?: string }>;
    removerCredenciaisProxy: () => Promise<{ success: boolean; data?: unknown; error?: string }>;
    onAutenticacaoNecessaria: (callback: (aviso: import('../shared/types/rede.types.js').AvisoProxyRede) => void) => () => void;
  };
    googleDrive: Pick<import('../shared/types/google-drive.types.js').ApiGoogleDrive, 'estadoRapido' | 'estado' | 'resumoCache' | 'resumo' | 'conectar' | 'cancelarConexao' | 'desconectar' | 'abrirPasta' | 'abrirPastaCopia' | 'definirEnvioAutomatico' | 'listarCopias' | 'listarLaudosConcluidos' | 'enviarLaudo' | 'verificar' | 'cancelarVerificacao' | 'onProgressoVerificacao' | 'prepararVisualizacao' | 'analisarRestauracao' | 'confirmarRestauracao' | 'cancelarRestauracao' | 'moverParaLixeira'>;
  gdl: IpcGrupoLegado & ApiCredenciaisGdl & {
    prepararBlocoCondicional: (laudoId: string, origem: string, consultaConfirmada: string | null) => Promise<{ success: boolean; data?: import('@shared/types/atualizacao-rep-gdl.types').PreviaBlocoGdl; error?: string }>;
    aplicarBlocoCondicional: (operacaoId: string) => Promise<{ success: boolean; error?: string }>;
    consultarRepsMesmoCaso: (laudoId: string) => Promise<{ success: boolean; data?: import('@shared/gdl/reps-mesmo-caso').RepsMesmoCasoGdl; error?: string }>;
    obterMiniaturasImagensLaudo: (laudoId: string, sessaoId: string, idsSelecao: string[]) => Promise<{ success: boolean; data?: MiniaturaArquivoRepGdl[]; error?: string }>;
    obterAvisosReiteracao: () => Promise<{ success: boolean; data?: import('../shared/gdl/reiteracao').AvisoReiteracaoGdl[]; error?: string }>;
    onAvisosAlterados: (callback: (reiniciar: boolean) => void) => () => void;
    obterEstadoConexao: () => Promise<{ success: boolean; data?: EstadoConexaoGdl; error?: string }>;
    verificarConexao: () => Promise<{ success: boolean; data?: EstadoConexaoGdl; error?: string }>;
    onEstadoConexaoAlterado: (callback: (estado: EstadoConexaoGdl) => void) => () => void;
    confirmarCertificado: (impressaoDigital: string) => Promise<{ success: boolean; error?: string }>;
    onProgressoImagensLaudo: (callback: (progresso: ProgressoListaFotosGdl) => void) => () => void;
  };
  categoria: IpcGrupoLegado;
  placeholder: IpcGrupoLegado;
  template: IpcGrupoLegado & {
    importarArquivo: () => Promise<RespostaImportacaoTemplate>;
    salvarCompleto: (dados: SalvarTemplateCompletoInput) => Promise<RespostaSalvarTemplateCompleto>;
  };
  laudo: IpcGrupoLegado & ApiBkpLaudo;
  wizard: IpcGrupoLegado;
  categoriaPeca: IpcGrupoLegado;
  peca: IpcGrupoLegado;
  regraWizard: IpcGrupoLegado;
  ia: IpcGrupoLegado & {
    painelAbrir: (sessionId: string) => void;
    carregarConversa: (laudoId: string) => Promise<import('../shared/types/conversa-ia.types.js').RespostaConversaIa<import('../shared/types/conversa-ia.types.js').ConversaIaCarregada>>;
    gravarConversa: (laudoId: string, geracao: number, mensagens: import('../shared/types/conversa-ia.types.js').MensagemConversaIa[]) => Promise<import('../shared/types/conversa-ia.types.js').RespostaConversaIa>;
    copiarResposta: (texto: string, html?: string) => Promise<IpcRespostaLegada>;
    planejar: (solicitacao: SolicitacaoIa) => Promise<{ success: boolean; data?: PlanoExecucaoIaResumo; error?: string }>;
    executar: (solicitacao: SolicitacaoIa) => Promise<RespostaExecucaoIaIpc>;
    onProgresso: (callback: (progresso: ProgressoIa) => void) => () => void;
    onProgressoConsulta: (callback: (progresso: ProgressoConsultaIa) => void) => () => void;
    painelFechar: () => void;
    painelPronto: () => void;
    painelPublicar: (sessionId: string, atualizacao: AtualizacaoPainelIa) => void;
    painelEnviarComando: (comando: ComandoPainelIa) => void;
    painelReencaixar: () => void;
    onPainelPronto: (callback: (sessionId: string) => void) => () => void;
    onPainelEstado: (callback: (atualizacao: unknown) => void) => () => void;
    onPainelComando: (callback: (comando: ComandoPainelIa) => void) => () => void;
    onPainelReencaixar: (callback: (sessionId: string) => void) => () => void;
    onPainelFechado: (callback: (sessionId: string) => void) => () => void;
  };
  notebooklm: {
    abrir: () => Promise<{ success: boolean; reutilizada?: boolean; error?: string }>;
  };
  backup: {
    criar: (tipo: 'completo' | 'configuracao', senha: string) => Promise<{ success: boolean; path?: string; error?: string; canceled?: boolean; esperaMs?: number }>;
    selecionar: (tipo: 'completo' | 'configuracao') => Promise<{ success: boolean; selecaoId?: string; nomeArquivo?: string; error?: string; canceled?: boolean }>;
    analisar: (selecaoId: string, senha: string) => Promise<{ success: boolean; operacaoId?: string; previa?: Record<string, unknown>; error?: string; canceled?: boolean }>;
    confirmar: (operacaoId: string, senha: string) => Promise<{ success: boolean; reinicio?: boolean; error?: string }>;
    cancelar: (operacaoId: string) => Promise<{ success: boolean; error?: string }>;
  };
  atualizacao?: {
    estado: () => Promise<RespostaAtualizacao>;
    verificar: () => Promise<RespostaAtualizacao>;
    baixar: () => Promise<RespostaAtualizacao>;
    adiar: () => Promise<RespostaAtualizacao>;
    instalarAgora: () => Promise<RespostaAtualizacao>;
    agendar: () => Promise<RespostaAtualizacao>;
    mostrarPacote: () => Promise<{ success: boolean }>;
    copiarDetalhes: (falha: import('../shared/atualizacao/atualizacao.types.js').FalhaAtualizacao) => Promise<{ success: boolean }>;
    onProgresso: (callback: (progresso: ProgressoAtualizacao) => void) => () => void;
    onEstado: (callback: (estado: import('../shared/atualizacao/atualizacao.types.js').EstadoAtualizacaoResposta) => void) => () => void;
    onSolicitarReinicio: (callback: () => AutorizacaoReinicioAtualizacao) => () => void;
  };
  log: IpcGrupoLegado;
  desempenho: IpcDesempenhoRenderer;
  capturaLogs: IpcCapturaLogsRenderer;
  diagnosticoInterno: {
    atualizarContextoRenderer: (contexto: Record<string, unknown>) => void;
    registrarErroFatalRenderer: (erro: Record<string, unknown>) => void;
    capturaProblemaAtiva: () => boolean;
    registrarEventoEditorLaudo: (evento: import('../shared/diagnostico/contratos.js').EventoEditorLaudo) => void;
  };
  ilustracoes: IpcIlustracoesLegado;
}

// Tipos globais para TypeScript
interface ElementoRaizLaWdo extends HTMLElement {
  raizReactLaWdo?: Root;
}

declare global {
  interface Window {
    ipcAPI: IpcAPIRendererLegada;
  }
}

const hasIpcApi = () =>
  typeof window !== 'undefined' &&
  typeof window.ipcAPI !== 'undefined' &&
  typeof window.ipcAPI?.ping === 'function';

// Componente de carregamento inicial
const LoadingScreen = () => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      color: 'white',
      textAlign: 'center',
      padding: '20px',
    }}
  >
    <div
      style={{
        width: '60px',
        height: '60px',
        border: '4px solid rgba(255,255,255,0.3)',
        borderTop: '4px solid white',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite',
        marginBottom: '20px',
      }}
    />
    <h1 style={{ fontSize: '24px', marginBottom: '10px' }}>laWdo</h1>
    <p style={{ fontSize: '16px', opacity: 0.8 }}>
      {hasIpcApi() ? 'Inicializando aplicacao...' : 'Aguardando conexao...'}
    </p>
    <style>{`
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
    `}</style>
  </div>
);

// Funcao para inicializar a aplicacao
const initApp = async () => {
  const rootElement = document.getElementById('root') as ElementoRaizLaWdo | null;

  if (!rootElement) {
    console.error('Elemento root nao encontrado');
    return;
  }

  rootElement.raizReactLaWdo?.unmount();
  rootElement.replaceChildren();
  const root = ReactDOM.createRoot(rootElement);
  rootElement.raizReactLaWdo = root;

  // Mostrar tela de carregamento inicial
  root.render(<LoadingScreen />);

  try {
    // Verificar se estamos no Electron
    if (!hasIpcApi()) {
      console.warn(
        'Nao esta no contexto do Electron. Algumas funcionalidades podem nao funcionar.'
      );

      // Mock para desenvolvimento
      window.ipcAPI = {
        ping: async () => 'pong (mock)',
        getAppInfo: async () => ({
          version: '0.1.0-dev',
          name: 'laWdo',
          platform: 'dev',
          osVersion: 'dev',
          arch: 'dev',
          memory: 'dev',
          dbVersion: 0,
        }),
        copiarEmailContato: async () => ({ success: false }),
        logInfo: async () => undefined,
        logError: (_module: string, msg: string, err?: unknown) => console.error(`[ERROR] ${msg}`, err),
        logWarning: (_module: string, msg: string) => console.warn(`[WARN] ${msg}`),
        verifyPassword: async () => ({ success: true, valid: true }),
        login: async () => ({ success: true, user: { id: 1, name: 'Usuario Mock', username: 'mock', email: 'mock@pcp.pr.gov.br', cargo: 'Perito Oficial Criminal', lotacao: 'Curitiba', foto_url: null } }),
        logout: async () => ({ success: true }),
        closeApp: async () => undefined,
        protegerFechamento: () => undefined,
        onSolicitarFechamento: () => () => undefined,
        confirmarFechamento: async () => undefined,
        cancelarFechamento: async () => undefined,
        dashboard: {
          resumo: async () => ({ success: true, data: null }),
          consultarLaudos: async () => ({ success: true, data: null }),
          cronologiaLaudo: async () => ({ success: true, data: null }),
          producaoLaudos: async () => ({ success: true, data: null }),
        },
        user: {
          findAll: async () => ({ success: true, data: [] }),
          findById: async () => ({ success: false, error: 'Mock mode' }),
          create: async () => ({ success: false, error: 'Mock mode' }),
          update: async () => ({ success: false, error: 'Mock mode' }),
          delete: async () => ({ success: false, error: 'Mock mode' }),
          findByEmail: async () => ({ success: false, error: 'Mock mode' }),
          findActivePeritos: async () => ({
            success: false,
            error: 'A ponte segura com o aplicativo não está disponível.',
          }),
          temUsuarios: async () => ({ success: true, data: false }),
          updateProfile: async () => ({ success: false, error: 'Mock mode' }),
          uploadAvatar: async () => ({ success: true, data: { foto_url: '' } }),
          getAvatar: async () => ({ success: false, error: 'Mock mode' }),
        },
        solicitante: {
          findAll: async () => ({ success: true, data: [] }),
          findAllSemFiltroStatus: async () => ({ success: true, data: [] }),
          findById: async () => ({ success: false, error: 'Mock mode' }),
          create: async () => ({ success: false, error: 'Mock mode' }),
          update: async () => ({ success: false, error: 'Mock mode' }),
          delete: async () => ({ success: false, error: 'Mock mode' }),
          hardDelete: async () => ({ success: false, error: 'Mock mode' }),
          toggleStatus: async () => ({ success: false, error: 'Mock mode' }),
          findByTipo: async () => ({ success: true, data: [] }),
          findTipos: async () => ({ success: true, data: [] }),
          findAtivos: async () => ({ success: true, data: [] }),
        },
        log: {
          listar: async () => ({ success: true, data: [] }),
          limpar: async () => ({ success: true }),
          listarAuditoria: async () => ({ success: true, data: [], temProxima: false }),
          limparAuditoria: async () => ({ success: true, count: 0 }),
          contar: async () => ({ success: true, data: { sistema: 0, auditoria: 0 } }),
        },
        desempenho: {
          estado: async () => ({ success: true, data: { perfil: 'importante', sessao: null, eventosDescartados: 0 } }),
          configurarPerfil: async (perfil: 'importante' | 'critico') => ({ success: true, data: { perfil, sessao: null, eventosDescartados: 0 } }),
          iniciarDetalhada: async () => ({ success: true, data: { perfil: 'detalhado', sessao: null, eventosDescartados: 0 } }),
          pararDetalhada: async () => ({ success: true, data: { perfil: 'importante', sessao: null, eventosDescartados: 0 } }),
          marcarProblema: async () => ({ success: true }),
          listar: async () => ({ success: true, data: [] }),
          exportarCsv: async () => ({ success: true, canceled: true }),
          registrar: () => undefined,
          onPerfilAlterado: () => () => undefined,
        },
        capturaLogs: {
          estado: async () => ({ success: true, data: { ativa: null } }),
          iniciar: async () => ({ success: true, data: { ativa: null } }),
          parar: async () => ({ success: true, data: { ativa: null } }),
          marcarProblema: async () => ({ success: true }),
          listar: async () => ({ success: true, data: [] }),
          exportar: async () => ({ success: true, canceled: true }),
          excluir: async () => ({ success: true }),
          limpar: async () => ({ success: true }),
          onEstadoAlterado: () => () => undefined,
        },
        laudo: {
          exportarBkp: async () => ({ success: false, error: 'BKP disponível no aplicativo desktop.' }),
          selecionarBkp: async () => ({ success: false, error: 'BKP disponível no aplicativo desktop.' }),
          analisarBkp: async () => ({ success: false, error: 'BKP disponível no aplicativo desktop.' }),
          importarBkp: async () => ({ success: false, error: 'BKP disponível no aplicativo desktop.' }),
          cancelarBkp: async () => ({ success: true }),
          contextoWizard: async () => ({ success: true, data: null }),
          calcularPecasWizard: async () => ({ success: true, data: [] }),
          findAll: async () => ({ success: true, data: [] }),
          findByRepId: async () => ({ success: false, error: 'Mock mode' }),
          updateConteudo: async () => ({ success: false, error: 'Mock mode' }),
          atualizarApresentacao: async () => ({ success: false, error: 'Mock mode' }),
          create: async () => ({ success: false, error: 'Mock mode' }),
          delete: async () => ({ success: false, error: 'Mock mode' }),
          updateStatus: async () => ({ success: false, error: 'Mock mode' }),
        },
      } as unknown as IpcAPIRendererLegada;
    }

    // Testar conexao com main process
    if (hasIpcApi()) {
      try {
        await window.ipcAPI.ping();
      } catch (error) {
        console.error('Erro ao conectar com main process:', error);
      }
    }

    // Renderizar aplicacao principal
    if (rootElement.raizReactLaWdo !== root) return;
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } catch (error) {
    if (rootElement.raizReactLaWdo !== root) return;
    console.error('Erro ao inicializar aplicacao:', error);

    // Mostrar tela de erro
    root.render(
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          background: '#f8f9fa',
          color: '#dc3545',
          textAlign: 'center',
          padding: '40px',
        }}
      >
        <h1 style={{ fontSize: '24px', marginBottom: '20px' }}>Erro ao Inicializar</h1>
        <p style={{ fontSize: '16px', marginBottom: '20px', maxWidth: '600px' }}>
          Ocorreu um erro ao inicializar a aplicacao. Por favor, reinicie o aplicativo.
        </p>
        <pre
          style={{
            background: '#f1f3f5',
            padding: '15px',
            borderRadius: '8px',
            maxWidth: '600px',
            overflow: 'auto',
            textAlign: 'left',
            fontSize: '14px',
          }}
        >
          {error instanceof Error ? error.message : String(error)}
        </pre>
        {hasIpcApi() && (
          <button
            onClick={() => window.ipcAPI?.restartApp?.()}
            style={{
              marginTop: '20px',
              padding: '10px 20px',
              background: '#dc3545',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '16px',
            }}
          >
            Reiniciar Aplicativo
          </button>
        )}
      </div>
    );
  }
};

// A instrumentação de diagnóstico pode reavaliar o bundle do renderer.
// initApp desmonta qualquer raiz anterior antes de criar a próxima.
void initApp();

// Hot Module Replacement (HMR)
if (import.meta.hot) {
  import.meta.hot.accept();
}
