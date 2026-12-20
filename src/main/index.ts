import { CANAIS_COM_INTERACAO_USUARIO } from '../shared/diagnostico/canais.js';
import { iniciarAtualizacaoAutomaticaGdl, encerrarAtualizacaoAutomaticaGdl } from './services/gdl-atualizacao-automatica.service.js';
import { normalizarFalhaDiagnosticoGdl, normalizarFalhaDiagnosticoImagem } from './services/diagnostico-eventos.service.js';
import { conectarDiagnosticoGpu, diagnosticoGpu, encerrarDiagnosticoGpu, preparacaoGpu } from './diagnostico-gpu.js';
import { schemaConsultarGpuEntrada } from '../shared/diagnostico/contratos.js';
import { configurarObservadorGdl } from './services/gdl-diagnostico.service.js';
import { app, BrowserWindow, clipboard, dialog, shell, globalShortcut, ipcMain } from 'electron';
import path from 'path';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import squirrelStartup from 'electron-squirrel-startup';
import { setupSecurity } from './security/index.js';
import { CURRENT_SCHEMA_VERSION, getSchemaVersion, setupDatabase } from './database/index.js';
import { closeDatabase, executeQuery } from './database/sqlite.js';
import { getLogger, logDebug, setupLogging } from './utils/logger.js';
import { registerIpcHandlers } from './ipc/index.js';
import { prepararCorretor, registrarContextoCorretor } from './services/corretor.service.js';
import { atualizacaoService } from './services/atualizacao.service.js';
import { carregarEstadoJanelaPrincipal, observarEstadoJanelaPrincipal } from './utils/estado-janela-principal.js';
import { DiagnosticoSessaoService } from './services/diagnostico-sessao.service.js';
import { DiagnosticoPipeService } from './services/diagnostico-pipe.service.js';
import { DiagnosticoInterfaceService } from './services/diagnostico-interface.service.js';
import { DiagnosticoCapturaService } from './services/diagnostico-captura.service.js';
import { DiagnosticoSourceMapService } from './services/diagnostico-source-map.service.js';
import { prepararAvisoConsoleDiagnostico } from './services/diagnostico-console.service.js';
import { iaExecucaoService } from './services/ia-execucao.service.js';
import { googleDriveService } from './services/google-drive.service.js';
import { authSessaoService } from './services/auth-sessao.service.js';
import { concluirRestauracaoPendente, reverterRestauracaoPendente } from './services/backup.service.js';
import { conversaIaService, descartarConversaSemFalhar } from './services/conversa-ia.service.js';
import { formatarRelatoRecuperacao, recuperacaoAtualizacaoService } from './services/recuperacao-atualizacao.service.js';
import { desempenhoService } from './services/desempenho.service.js';
import { capturaLogsService } from './services/captura-logs.service.js';
import { EncerramentoAplicativoService } from './services/encerramento-aplicativo.service.js';
import { definirAtivadorInstancia } from './utils/instancia-unica.js';
import { carregarConteudoJanela } from './utils/carregamento-janela.js';
import { schemaCapturarTelaEntrada, schemaCriarSnapshotEntrada, schemaExecutarAcaoEntrada, schemaInspecionarInterfaceEntrada, schemaObterEventosEntrada, schemaIniciarCapturaEntrada, schemaStatusCapturaEntrada, schemaFinalizarCapturaEntrada, schemaConsultarCapturaEntrada } from '../shared/diagnostico/contratos.js';
import { schemaEventoEditorLaudo } from '../shared/diagnostico/contratos.js';
import { navegacaoAplicacaoPermitida } from './security/navegacao.js';
import { criarAtalhoDesktopLinux } from './services/atalho-linux.service.js';
import { criarAtalhoMesaMacOS } from './services/atalho-macos.service.js';
import { limparCachesGoogleDriveOrfaos, limparPacotesGoogleDriveAtivos } from './ipc/handlers/google-drive.handlers.js';
import * as electron from 'electron';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const log = getLogger('sistema');
const modoSmokeSchema = process.env.LAWDO_SMOKE_SCHEMA === '1';
const caminhoRelatorioSmoke = process.env.LAWDO_SMOKE_SAIDA;
const caminhoIcone = app.isPackaged
  ? path.join(process.resourcesPath, 'assets/icon.ico')
  : path.join(__dirname, '../../src/renderer/assets/icon.ico');

electron.crashReporter?.start({ productName: 'laWdo', uploadToServer: false });

// Configurações de segurança
if (squirrelStartup) {
  app.quit();
}

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (squirrelStartup) {
  app.quit();
}

// Variável global para a janela principal
let mainWindow: BrowserWindow | null = null;
let sessaoDiagnostico: DiagnosticoSessaoService | null = null;
let pipeDiagnostico: DiagnosticoPipeService | null = null;
let capturaDiagnostico: DiagnosticoCapturaService | null = null;
let sourceMapsDiagnostico: DiagnosticoSourceMapService | null = null;
let temporizadorVerificacaoAtualizacao: NodeJS.Timeout | null = null;
let verificacaoAtualizacaoEmAndamento: Promise<void> | null = null;
let temporizadorAtrasoEventLoopDiagnostico: NodeJS.Timeout | null = null;
let atrasoEventLoopDiagnostico: number | null = null;
let ativacaoPendente = false;

definirAtivadorInstancia(() => {
  ativacaoPendente = true;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  ativacaoPendente = false;
});

function iniciarMedicaoAtrasoEventLoop(): void {
  let esperado = performance.now() + 1_000;
  temporizadorAtrasoEventLoopDiagnostico = setInterval(() => {
    const agora = performance.now();
    atrasoEventLoopDiagnostico = Math.max(0, Number((agora - esperado).toFixed(2)));
    esperado = agora + 1_000;
  }, 1_000);
}

function registrarEventoDiagnostico(
  categoria: 'janela' | 'console' | 'erro',
  nivel: 'debug' | 'info' | 'warn' | 'error',
  dados: Record<string, unknown>,
  janela?: BrowserWindow,
): void {
  void sessaoDiagnostico?.servicoEventos?.registrar({
    origem: 'main',
    categoria,
    nivel,
    janelaId: janela?.id,
    rota: janela?.webContents.getURL(),
    dados,
  });
}

function extrairFramesStackDiagnostico(stack: unknown): string[] {
  if (typeof stack !== 'string') return [];
  return stack.split('\n')
    .filter(linha => /^\s*at\s+/.test(linha))
    .map(linha => linha.trim().slice(0, 500))
    .slice(0, 20);
}

function obterJanelaDiagnostico(janelaId?: number): BrowserWindow | null {
  if (janelaId) return BrowserWindow.fromId(janelaId) ?? null;
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find(janela => !janela.isDestroyed()) ?? null;
}

async function capturarTelaDiagnostico(janela: BrowserWindow, regiao?: { x: number; y: number; largura: number; altura: number }): Promise<{
  imagemBase64: string;
  janelaId: number;
  capturadaEm: string;
  largura: number;
  altura: number;
  escala: number;
  regiao: { x: number; y: number; largura: number; altura: number };
}> {
  if (janela.isDestroyed() || !janela.isVisible()) throw new Error('JANELA_INDISPONIVEL');
  const limites = janela.getContentBounds();
  const recorte = regiao ?? { x: 0, y: 0, largura: limites.width, altura: limites.height };
  if (recorte.x + recorte.largura > limites.width || recorte.y + recorte.altura > limites.height) throw new Error('ENTRADA_INVALIDA');
  const imagem = await Promise.race([
    janela.webContents.capturePage({ x: recorte.x, y: recorte.y, width: recorte.largura, height: recorte.altura }),
    new Promise<never>((_, rejeitar) => setTimeout(() => rejeitar(new Error('TIMEOUT')), 5_000)),
  ]);
  if (imagem.isEmpty()) throw new Error('CAPTURA_PARCIAL');
  const tamanho = imagem.getSize();
  return {
    imagemBase64: imagem.toPNG().toString('base64'),
    janelaId: janela.id,
    capturadaEm: new Date().toISOString(),
    largura: tamanho.width,
    altura: tamanho.height,
    escala: janela.webContents.getZoomFactor(),
    regiao: recorte,
  };
}

async function iniciarDiagnosticoAssistido(): Promise<void> {
  const sessao = new DiagnosticoSessaoService({
    obterCaminhoWorkspace: () => app.getAppPath(),
    empacotado: () => app.isPackaged,
    ambiente: process.env,
    plataforma: process.platform,
    pid: process.pid,
    preparacao: preparacaoGpu,
  });
  const ativa = await sessao.iniciar();
  if (!ativa) return;
  if (sessao.servicoEventos) await conectarDiagnosticoGpu(sessao.servicoEventos, () => ({
    janelas: BrowserWindow.getAllWindows().filter(janela => !janela.isDestroyed()).slice(0, 10).map(janela => ({
      janelaId: janela.id, rota: janela.webContents.getURL().split('#')[1]?.split('?')[0] ?? '',
      focada: janela.isFocused(), visivel: janela.isVisible(), dimensoes: janela.getContentBounds(), zoom: janela.webContents.getZoomFactor(),
    })),
  }));
  iniciarMedicaoAtrasoEventLoop();
  const interfaceServico = new DiagnosticoInterfaceService();
  sourceMapsDiagnostico = new DiagnosticoSourceMapService(path.join(app.getAppPath(), 'out'));
  let marcadoresDiagnostico: Record<string, string> = {};
  try {
    const manifesto: unknown = JSON.parse(await readFile(path.join(app.getAppPath(), 'out', 'diagnostico-marcadores.json'), 'utf8'));
    if (manifesto && typeof manifesto === 'object' && 'marcadores' in manifesto && typeof (manifesto as { marcadores?: unknown }).marcadores === 'object') {
      marcadoresDiagnostico = (manifesto as { marcadores: Record<string, string> }).marcadores;
    }
  } catch {
    marcadoresDiagnostico = {};
  }
  const coletarEstadoCaptura = async (janelaId: number | undefined, finalidade: 'problema' | 'desempenho') => {
    const janela = obterJanelaDiagnostico(janelaId);
    if (!janela) throw new Error('JANELA_NAO_ENCONTRADA');
    const erros: Array<{ componente: string; codigo: string; mensagem: string }> = [];
    let tela: Buffer | undefined;
    let interfaceSnapshot: unknown;
    if (finalidade === 'problema') {
      try { tela = Buffer.from((await capturarTelaDiagnostico(janela)).imagemBase64, 'base64'); } catch (erro) { erros.push({ componente: 'tela', codigo: erro instanceof Error ? erro.message : 'ERRO_INTERNO', mensagem: 'A tela não foi capturada.' }); }
      try { interfaceSnapshot = await interfaceServico.inspecionar(janela, 500, 12); } catch (erro) { erros.push({ componente: 'interface', codigo: erro instanceof Error ? erro.message : 'ERRO_INTERNO', mensagem: 'A interface não foi inspecionada.' }); }
    }
    return { janelaId: janela.id, rota: janela.webContents.getURL(), tela, interface: interfaceSnapshot, contexto: { zoom: janela.webContents.getZoomFactor(), largura: janela.getContentBounds().width, altura: janela.getContentBounds().height, versaoAplicativo: app.getVersion(), empacotado: app.isPackaged, sourceMapsDisponiveis: Boolean(sourceMapsDiagnostico) }, erros };
  };
  capturaDiagnostico = new DiagnosticoCapturaService({
    diretorioSessao: () => sessao.diretorioSessao,
    sessionId: () => sessao.ativa?.sessionId ?? null,
    eventos: () => sessao.servicoEventos,
    capturarLinhaBase: coletarEstadoCaptura,
    capturarEstadoFinal: async (janelaId, finalidade) => {
      const estado = await coletarEstadoCaptura(janelaId, finalidade);
      return { tela: estado.tela, interface: estado.interface, contexto: estado.contexto, erros: estado.erros };
    },
    obterMetricas: () => app.getAppMetrics().map(metrica => ({ pid: metrica.pid, tipo: metrica.type, cpu: metrica.cpu.percentCPUUsage, memoriaKb: metrica.memory?.workingSetSize ?? null })),
    obterGpu: () => diagnosticoGpu?.snapshot() ?? { ativo: false, lacunas: ['COLETA_GPU_INDISPONIVEL'] },
    obterAtrasoEventLoop: () => atrasoEventLoopDiagnostico,
    obterPendenciasPersistencia: () => sessao.servicoEventos?.pendenciasPersistencia ?? 0,
    obterMarcadores: () => marcadoresDiagnostico,
    alterarSonda: (ativa, finalidade) => {
      const janela = obterJanelaDiagnostico();
      janela?.webContents.send('diagnostico:alterar-captura', { ativa, finalidade });
    },
  });
  configurarObservadorGdl({
    obterCaptura: remetenteId => {
      const janela = BrowserWindow.getAllWindows().find(item => item.webContents.id === remetenteId);
      return janela ? capturaDiagnostico?.obterCapturaGdl(janela.id) ?? null : null;
    },
    registrar: async (contexto, dados) => {
      const atual = capturaDiagnostico?.obterCapturaGdl(contexto.janelaId);
      if (atual?.capturaId !== contexto.capturaId) return;
      await sessao.servicoEventos?.registrar({ origem: 'main', categoria: 'ipc', nivel: 'info',
        janelaId: contexto.janelaId, correlacaoId: contexto.correlacaoId,
        dados: { evento: 'consulta_gdl', capturaId: contexto.capturaId, numeroRep: contexto.numero, anoRep: contexto.ano, ...dados } });
    },
  });
  const pipe = new DiagnosticoPipeService(
    () => sessao.ativa,
    async ({ requestId, operacao, payload }) => {
      if (operacao === 'diagnostico_status') {
        return {
          requestId,
          ok: true,
          dados: {
            conectado: true,
            modoDiagnostico: true,
            sessionId: ativa.sessionId,
            iniciadoEm: ativa.iniciadoEm,
            pid: ativa.pid,
            ultimoCursor: sessao.servicoEventos?.ultimoCursor ?? 0,
            gpu: diagnosticoGpu?.resumo() ?? { ativo: false },
            janelas: BrowserWindow.getAllWindows().map(janela => ({
              janelaId: janela.id,
              titulo: janela.getTitle(),
              focada: janela.isFocused(),
              visivel: janela.isVisible(),
              destruida: janela.isDestroyed(),
            })),
            orientacao: 'Use capturar_tela ou inspecionar_interface para observar a janela.',
          },
        };
      }
      if (operacao === 'consultar_gpu') {
        const entrada = schemaConsultarGpuEntrada.safeParse(payload);
        if (!entrada.success || (entrada.data.componente !== 'resumo' && !entrada.data.incidenteId)) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'Informe um incidente válido para consultar o componente gráfico.' } };
        if (!diagnosticoGpu) return { requestId, ok: false, erro: { codigo: 'SESSAO_INDISPONIVEL', mensagem: 'A coleta gráfica não está disponível.' } };
        try { return { requestId, ok: true, dados: diagnosticoGpu.consultar(entrada.data) }; }
        catch { return { requestId, ok: false, erro: { codigo: 'INCIDENTE_GPU_NAO_ENCONTRADO', mensagem: 'O incidente não existe ou expirou pela retenção.' } }; }
      }
      if (operacao === 'obter_eventos') {
        const entrada = schemaObterEventosEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'Os filtros de eventos são inválidos.' } };
        const resultado = sessao.servicoEventos?.consultar(entrada.data);
        return {
          requestId,
          ok: true,
          dados: {
            eventos: resultado?.eventos ?? [],
            cursorAnterior: entrada.data.depoisDe,
            proximoCursor: resultado?.proximoCursor ?? entrada.data.depoisDe,
            ultimoCursorSessao: sessao.servicoEventos?.ultimoCursor ?? 0,
            truncado: resultado?.truncado ?? false,
          },
        };
      }
      if (operacao === 'iniciar_captura') {
        const entrada = schemaIniciarCapturaEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'Os parâmetros da captura são inválidos.' } };
        try { return { requestId, ok: true, dados: await capturaDiagnostico!.iniciar(entrada.data) }; } catch (erro) {
          const codigo = erro instanceof Error && ['CAPTURA_EM_ANDAMENTO', 'SESSAO_INDISPONIVEL', 'JANELA_NAO_ENCONTRADA'].includes(erro.message) ? erro.message : 'ERRO_INTERNO';
          return { requestId, ok: false, erro: { codigo, mensagem: 'Não foi possível iniciar a captura.' } };
        }
      }
      if (operacao === 'status_captura') {
        const entrada = schemaStatusCapturaEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'A consulta da captura é inválida.' } };
        try { return { requestId, ok: true, dados: capturaDiagnostico!.status(entrada.data.capturaId) }; } catch (erro) {
          return { requestId, ok: false, erro: { codigo: erro instanceof Error && erro.message === 'CAPTURA_NAO_ENCONTRADA' ? erro.message : 'ERRO_INTERNO', mensagem: 'A captura não está disponível.' } };
        }
      }
      if (operacao === 'finalizar_captura') {
        const entrada = schemaFinalizarCapturaEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'A finalização da captura é inválida.' } };
        try { return { requestId, ok: true, dados: await capturaDiagnostico!.finalizar(entrada.data) }; } catch (erro) {
          return { requestId, ok: false, erro: { codigo: erro instanceof Error && erro.message === 'CAPTURA_NAO_ENCONTRADA' ? erro.message : 'ERRO_INTERNO', mensagem: 'Não foi possível finalizar a captura.' } };
        }
      }
      if (operacao === 'consultar_captura') {
        const entrada = schemaConsultarCapturaEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'A consulta da captura é inválida.' } };
        try { return { requestId, ok: true, dados: await capturaDiagnostico!.consultar(entrada.data) }; } catch (erro) {
          return { requestId, ok: false, erro: { codigo: erro instanceof Error && ['CAPTURA_NAO_ENCONTRADA', 'ACAO_NAO_SUPORTADA'].includes(erro.message) ? erro.message : 'ERRO_INTERNO', mensagem: 'Não foi possível ler o componente da captura.' } };
        }
      }
      if (operacao === 'capturar_tela') {
        const entrada = schemaCapturarTelaEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'A entrada da captura é inválida.' } };
        const janela = obterJanelaDiagnostico(entrada.data.janelaId);
        if (!janela) return { requestId, ok: false, erro: { codigo: 'JANELA_NAO_ENCONTRADA', mensagem: 'A janela solicitada não existe.' } };
        try {
          const captura = await capturarTelaDiagnostico(janela, entrada.data.regiao);
          await sessao.servicoEventos?.registrar({
            origem: 'agente', categoria: 'acao', nivel: 'info', janelaId: janela.id,
            dados: { operacao: 'capturar_tela', regiao: entrada.data.regiao ?? null },
          });
          return { requestId, ok: true, dados: captura };
        } catch (erro) {
          const codigo = erro instanceof Error && ['JANELA_INDISPONIVEL', 'ENTRADA_INVALIDA', 'TIMEOUT', 'CAPTURA_PARCIAL'].includes(erro.message)
            ? erro.message
            : 'ERRO_INTERNO';
          return { requestId, ok: false, erro: { codigo, mensagem: 'Não foi possível capturar a janela solicitada.' } };
        }
      }
      if (operacao === 'inspecionar_interface') {
        const entrada = schemaInspecionarInterfaceEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'Os parâmetros de inspeção são inválidos.' } };
        const janela = obterJanelaDiagnostico(entrada.data.janelaId);
        if (!janela) return { requestId, ok: false, erro: { codigo: 'JANELA_NAO_ENCONTRADA', mensagem: 'A janela solicitada não existe.' } };
        try {
          const snapshot = await interfaceServico.inspecionar(janela, entrada.data.limiteElementos, entrada.data.profundidadeMaxima);
          await sessao.servicoEventos?.registrar({
            origem: 'agente', categoria: 'acao', nivel: 'info', janelaId: janela.id,
            dados: { operacao: 'inspecionar_interface', revisao: snapshot.revisao, elementos: snapshot.elementos.length },
          });
          return { requestId, ok: true, dados: snapshot };
        } catch (erro) {
          const codigo = erro instanceof Error && erro.message === 'JANELA_INDISPONIVEL' ? 'JANELA_INDISPONIVEL' : 'ERRO_INTERNO';
          return { requestId, ok: false, erro: { codigo, mensagem: 'Não foi possível inspecionar a janela solicitada.' } };
        }
      }
      if (operacao === 'executar_acao') {
        const entrada = schemaExecutarAcaoEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'A ação solicitada é inválida.' } };
        const janela = obterJanelaDiagnostico(entrada.data.janelaId);
        if (!janela) return { requestId, ok: false, erro: { codigo: 'JANELA_NAO_ENCONTRADA', mensagem: 'A janela solicitada não existe.' } };
        try {
          const resultado = await interfaceServico.executarAcao(janela, entrada.data);
          const correlacaoId = crypto.randomUUID();
          await sessao.servicoEventos?.registrar({
            origem: 'agente', categoria: 'acao', nivel: 'info', janelaId: janela.id, correlacaoId,
            dados: { operacao: 'executar_acao', tipo: entrada.data.acao.tipo, elementoId: entrada.data.elementoId },
          });
          return {
            requestId,
            ok: true,
            dados: {
              executada: true, correlacaoId, janelaId: janela.id, elementoId: entrada.data.elementoId,
              tipo: entrada.data.acao.tipo, iniciadaEm: new Date().toISOString(), duracaoMs: resultado.duracaoMs,
              rotaAntes: resultado.rotaAntes, rotaDepois: resultado.rotaDepois, revisaoInvalidada: true,
            },
          };
        } catch (erro) {
          const codigo = erro instanceof Error && ['JANELA_INDISPONIVEL', 'SNAPSHOT_EXPIRADO', 'ELEMENTO_NAO_ENCONTRADO', 'ACAO_NAO_SUPORTADA'].includes(erro.message)
            ? erro.message
            : 'ERRO_INTERNO';
          return { requestId, ok: false, erro: { codigo, mensagem: 'Não foi possível executar a ação solicitada.' } };
        }
      }
      if (operacao === 'criar_snapshot') {
        const entrada = schemaCriarSnapshotEntrada.safeParse(payload);
        if (!entrada.success) return { requestId, ok: false, erro: { codigo: 'ENTRADA_INVALIDA', mensagem: 'Os parâmetros do snapshot são inválidos.' } };
        const janela = obterJanelaDiagnostico(entrada.data.janelaId);
        const diretorioSessao = sessao.diretorioSessao;
        if (!janela) return { requestId, ok: false, erro: { codigo: 'JANELA_NAO_ENCONTRADA', mensagem: 'A janela solicitada não existe.' } };
        if (!diretorioSessao) return { requestId, ok: false, erro: { codigo: 'SESSAO_INDISPONIVEL', mensagem: 'A sessão não possui diretório persistente.' } };
        const snapshotId = randomUUID();
        const diretorioFinal = path.join(diretorioSessao, 'snapshots', snapshotId);
        const diretorioTemporario = `${diretorioFinal}.tmp`;
        const errosCaptura: Array<{ componente: string; codigo: string; mensagem: string }> = [];
        try {
          await mkdir(diretorioTemporario, { recursive: true });
          const eventos = sessao.servicoEventos?.consultar({
            depoisDe: Math.max(0, (sessao.servicoEventos?.ultimoCursor ?? 0) - entrada.data.quantidadeEventos),
            limite: entrada.data.quantidadeEventos,
          }).eventos ?? [];
          await writeFile(path.join(diretorioTemporario, 'eventos.json'), JSON.stringify(eventos, null, 2), 'utf8');
          await writeFile(path.join(diretorioTemporario, 'gpu.json'), JSON.stringify(diagnosticoGpu?.snapshot() ?? { ativo: false }), 'utf8');
          await writeFile(path.join(diretorioTemporario, 'metadados.json'), JSON.stringify({ snapshotId, sessionId: ativa.sessionId, criadoEm: new Date().toISOString(), janelaId: janela.id }, null, 2), 'utf8');
          let tela = false;
          let interfaceEstrutural = false;
          try {
            const captura = await capturarTelaDiagnostico(janela, entrada.data.regiao ?? undefined);
            await writeFile(path.join(diretorioTemporario, 'tela.png'), Buffer.from(captura.imagemBase64, 'base64'));
            tela = true;
          } catch (erro) {
            errosCaptura.push({ componente: 'tela', codigo: erro instanceof Error ? erro.message : 'ERRO_INTERNO', mensagem: 'A captura da tela não foi concluída.' });
          }
          try {
            const interfaceSnapshot = await interfaceServico.inspecionar(janela, 500, 12);
            await writeFile(path.join(diretorioTemporario, 'interface.json'), JSON.stringify(interfaceSnapshot, null, 2), 'utf8');
            interfaceEstrutural = true;
          } catch (erro) {
            errosCaptura.push({ componente: 'interface', codigo: erro instanceof Error ? erro.message : 'ERRO_INTERNO', mensagem: 'A inspeção estrutural não foi concluída.' });
          }
          await rename(diretorioTemporario, diretorioFinal);
          return {
            requestId, ok: true,
            dados: {
              snapshotId, sessionId: ativa.sessionId, criadoEm: new Date().toISOString(), janelaId: janela.id,
              cursorInicial: eventos.at(0)?.sequencia ?? 0, cursorFinal: eventos.at(-1)?.sequencia ?? 0,
              caminho: diretorioFinal,
              componentes: { metadados: true, eventos: true, tela, interface: interfaceEstrutural, gpu: Boolean(diagnosticoGpu) }, errosCaptura,
            },
          };
        } catch {
          await rm(diretorioTemporario, { recursive: true, force: true }).catch(() => undefined);
          return { requestId, ok: false, erro: { codigo: 'ERRO_INTERNO', mensagem: 'Não foi possível materializar o snapshot.' } };
        }
      }
      return { requestId, ok: false, erro: { codigo: 'ACAO_NAO_SUPORTADA', mensagem: 'Operação diagnóstica ainda não disponível.' } };
    },
  );
  await pipe.iniciar(ativa.pipe);
  ipcMain.on('diagnostico:registrar-evento', (evento, dados: unknown) => {
    if (!dados || typeof dados !== 'object') return;
    const entrada = dados as Record<string, unknown>;
    if (entrada.tipo === 'editor_laudo') {
      if (capturaDiagnostico?.finalidadeAtiva() !== 'problema') return;
      const { tipo: _tipo, ...dadosEditor } = entrada;
      void _tipo;
      const validado = schemaEventoEditorLaudo.safeParse(dadosEditor);
      if (!validado.success) return;
      void sessaoDiagnostico?.servicoEventos?.registrar({
        origem: 'renderer', categoria: 'acao', nivel: 'info',
        janelaId: BrowserWindow.fromWebContents(evento.sender)?.id,
        rota: evento.sender.getURL(),
        dados: { tipo: 'editor_laudo', ...validado.data },
      });
      return;
    }
    const fase = typeof entrada.fase === 'string' ? entrada.fase : 'desconhecida';
    const canal = typeof entrada.canal === 'string' ? entrada.canal : 'desconhecido';
    const correlacaoId = typeof entrada.correlacaoId === 'string' ? entrada.correlacaoId : undefined;
    const duracaoMs = typeof entrada.duracaoMs === 'number' ? entrada.duracaoMs : undefined;
    const resultadoFuncional = entrada.resultadoFuncional === 'sucesso' || entrada.resultadoFuncional === 'falha' || entrada.resultadoFuncional === 'indeterminado' || entrada.resultadoFuncional === 'cancelado' || entrada.resultadoFuncional === 'indisponivel'
      ? entrada.resultadoFuncional : undefined;
    const falha = canal.startsWith('gdl:') && (resultadoFuncional === 'falha' || resultadoFuncional === 'indisponivel') ? normalizarFalhaDiagnosticoGdl(entrada.falha) : undefined;
    const falhaImagem = canal === 'ilustracoes:obter-imagem-impressao' && resultadoFuncional === 'falha'
      ? normalizarFalhaDiagnosticoImagem(entrada.falhaImagem) : undefined;
    const diagnosticoGoogleDrive = canal.startsWith('google-drive:') && resultadoFuncional === 'falha' && entrada.diagnosticoGoogleDrive && typeof entrada.diagnosticoGoogleDrive === 'object'
      && typeof (entrada.diagnosticoGoogleDrive as Record<string, unknown>).etapa === 'string' && typeof (entrada.diagnosticoGoogleDrive as Record<string, unknown>).codigo === 'string'
      ? { etapa: (entrada.diagnosticoGoogleDrive as Record<string, string>).etapa, codigo: (entrada.diagnosticoGoogleDrive as Record<string, string>).codigo } : undefined;
    const tipoFalha = entrada.tipoFalha === 'transporte' ? 'transporte' : undefined;
    const categoria = entrada.categoria === 'acao' ? 'acao' : 'ipc';
    const nivel = entrada.nivel === 'debug' || entrada.nivel === 'warn' || entrada.nivel === 'error' ? entrada.nivel : 'info';
    void sessao.servicoEventos?.registrar({
      origem: 'preload',
      categoria,
      nivel: fase === 'erro' || resultadoFuncional === 'falha' ? 'error' : nivel,
      janelaId: BrowserWindow.fromWebContents(evento.sender)?.id,
      rota: evento.sender.getURL(),
      correlacaoId,
      dados: categoria === 'acao'
        ? entrada
        : { fase, canal, duracaoMs, resultadoFuncional, tipoFalha, interacaoUsuario: CANAIS_COM_INTERACAO_USUARIO.some(item => item === canal), ...(falha ? { falha } : {}), ...(falhaImagem ? { falhaImagem } : {}), ...(diagnosticoGoogleDrive ? { diagnosticoGoogleDrive } : {}), erro: typeof entrada.erro === 'string' ? entrada.erro : undefined },
    });
  });
  ipcMain.on('diagnostico:erro-fatal-renderer', (evento, erro: unknown) => {
    if (!erro || typeof erro !== 'object') return;
    const dadosErro = erro as Record<string, unknown>;
    const origem = typeof dadosErro.source === 'string' ? dadosErro.source : null;
    const linha = typeof dadosErro.lineno === 'number' ? dadosErro.lineno : null;
    const coluna = typeof dadosErro.colno === 'number' ? dadosErro.colno : null;
    void sourceMapsDiagnostico?.resolver(origem, linha, coluna).then(localizacaoOriginal => sessao.servicoEventos?.registrar({
      origem: 'renderer', categoria: 'erro', nivel: 'error', janelaId: BrowserWindow.fromWebContents(evento.sender)?.id, rota: evento.sender.getURL(),
      dados: { tipo: dadosErro.tipo === 'unhandledrejection' ? 'unhandledrejection' : 'error', origem, linha, coluna, frames: extrairFramesStackDiagnostico(dadosErro.stack), localizacaoOriginal },
    }));
  });
  sessaoDiagnostico = sessao;
  iaExecucaoService.configurarRegistradorDiagnostico(dados => {
    registrarEventoDiagnostico('erro', 'warn', dados, mainWindow ?? undefined);
  });
  googleDriveService.configurarRegistradorDiagnostico(dados => {
    registrarEventoDiagnostico('erro', 'error', { integracao: 'google_drive', ...dados }, mainWindow ?? undefined);
  });
  pipeDiagnostico = pipe;
  log.info(`Modo diagnóstico pronto (${ativa.sessionId.slice(0, 8)}).`);
}

async function encerrarDiagnosticoAssistido(): Promise<void> {
  iaExecucaoService.configurarRegistradorDiagnostico();
  googleDriveService.configurarRegistradorDiagnostico();
  await capturaDiagnostico?.interromper('Aplicativo encerrado durante a captura.').catch(() => undefined);
  if (temporizadorAtrasoEventLoopDiagnostico) clearInterval(temporizadorAtrasoEventLoopDiagnostico);
  temporizadorAtrasoEventLoopDiagnostico = null;
  atrasoEventLoopDiagnostico = null;
  await encerrarDiagnosticoGpu();
  await pipeDiagnostico?.encerrar().catch(() => undefined);
  await sessaoDiagnostico?.encerrar().catch(() => undefined);
  pipeDiagnostico = null;
  sessaoDiagnostico = null;
}

const createWindow = async (): Promise<void> => {
  logDebug('Inicialização da janela principal iniciada');
  const estado = await carregarEstadoJanelaPrincipal();
  // Criar a janela do navegador
  mainWindow = new BrowserWindow({
    x: estado.x,
    y: estado.y,
    width: estado.largura,
    height: estado.altura,
    minWidth: 1024,
    minHeight: 768,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: true,
    },
    icon: caminhoIcone,
    title: 'laWdo',
    show: true,
    backgroundColor: '#1a2540',
    ...(process.platform === 'win32' || process.platform === 'linux'
      ? {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: {
            color: '#1a2540',
            symbolColor: '#e4edf8',
            height: 44,
          },
        }
      : {}),
  });
  mainWindow.removeMenu();
  await prepararCorretor(mainWindow.webContents.session);
  registrarContextoCorretor(mainWindow.webContents);
  if (estado.maximizada) mainWindow.maximize();
  if (ativacaoPendente) {
    mainWindow.focus();
    ativacaoPendente = false;
  }
  observarEstadoJanelaPrincipal(mainWindow);
  registrarEventoDiagnostico('janela', 'info', { evento: 'aberta' }, mainWindow);

  mainWindow.on('focus', () => registrarEventoDiagnostico('janela', 'info', { evento: 'foco' }, mainWindow ?? undefined));
  mainWindow.on('blur', () => registrarEventoDiagnostico('janela', 'info', { evento: 'perdeu_foco' }, mainWindow ?? undefined));
  mainWindow.webContents.on('did-finish-load', () => {
    logDebug('HTML da janela principal carregado');
    registrarEventoDiagnostico('janela', 'info', { evento: 'carregada' }, mainWindow ?? undefined);
  });
  mainWindow.webContents.on('did-fail-load', (_evento, codigoErro, descricaoErro, urlValidada) => {
    log.error('Falha no carregamento da janela principal', { codigoErro, descricaoErro, url: urlValidada });
    registrarEventoDiagnostico('erro', 'error', {
      evento: 'falha_carregamento', codigoErro, descricaoErro, url: urlValidada,
    }, mainWindow ?? undefined);
  });
  mainWindow.webContents.on('console-message', ({ level, message, lineNumber, sourceId, frame }) => {
    const nivel = level === 'error' ? 'error' : level === 'warning' ? 'warn' : level === 'debug' ? 'debug' : 'info';
    void prepararAvisoConsoleDiagnostico({
      mensagem: message,
      origem: sourceId,
      linha: lineNumber,
      principal: frame?.parent === null,
      agregada: capturaDiagnostico?.finalidadeAtiva() === 'desempenho',
    }, sourceMapsDiagnostico).then(dados => {
      registrarEventoDiagnostico('console', nivel, dados, mainWindow ?? undefined);
    });
  });

  mainWindow.once('ready-to-show', () => {
    logDebug('Primeira renderização da janela principal concluída');
  });

  // Carregar a aplicação React
  const janela = mainWindow;
  let protecaoSaidaAtiva = false;
  let fechamentoPendente = false;
  let fechamentoAutorizado = false;
  const aoAlterarProtecao = (evento: Electron.IpcMainEvent, ativo: unknown) => {
    if (evento.sender !== janela.webContents || typeof ativo !== 'boolean') return;
    protecaoSaidaAtiva = ativo;
  };
  const aoConfirmarFechamento = (evento: Electron.IpcMainInvokeEvent) => {
    if (evento.sender !== janela.webContents || !fechamentoPendente) return;
    fechamentoPendente = false;
    fechamentoAutorizado = true;
    janela.close();
  };
  ipcMain.on('janela:proteger-fechamento', aoAlterarProtecao);
  ipcMain.handle('janela:confirmar-fechamento', aoConfirmarFechamento);
  ipcMain.handle('janela:cancelar-fechamento', evento => {
    if (evento.sender !== janela.webContents) return;
    fechamentoPendente = false;
    atualizacaoService.cancelarInstalacaoPendente();
  });
  janela.on('close', evento => {
    if (!protecaoSaidaAtiva || fechamentoAutorizado || janela.webContents.isDestroyed()) return;
    evento.preventDefault();
    if (fechamentoPendente) return;
    fechamentoPendente = true;
    janela.webContents.send('janela:solicitar-fechamento');
  });
  const { endereco, enderecoNavegacao } = obterEnderecoAplicacao();
  logDebug('Carregamento do conteúdo da janela principal iniciado', { modo: process.env.NODE_ENV === 'development' ? 'servidor' : 'arquivo' });
  if (process.env.NODE_ENV === 'development') {
    janela.webContents.openDevTools();
  }
  janela.webContents.on('before-input-event', (evento, entrada) => {
    if (entrada.type !== 'keyDown' || entrada.key !== 'F12') return;
    evento.preventDefault();
    toggleDevTools();
  });
  const conteudoId = janela.webContents.id;
  janela.webContents.on('did-start-navigation', detalhes => authSessaoService.aoIniciarNavegacao(conteudoId, detalhes));
  janela.webContents.on('destroyed', () => authSessaoService.encerrar(conteudoId));
  janela.webContents.on('will-navigate', (evento, destino) => {
    if (navegacaoAplicacaoPermitida(destino, enderecoNavegacao)) return;
    evento.preventDefault();
    log.warn('Navegação externa bloqueada na janela principal', { destino });
  });

  // Lidar com fechamento da janela
  janela.on('closed', () => {
    ipcMain.removeListener('janela:proteger-fechamento', aoAlterarProtecao);
    ipcMain.removeHandler('janela:confirmar-fechamento');
    ipcMain.removeHandler('janela:cancelar-fechamento');
    registrarEventoDiagnostico('janela', 'info', { evento: 'fechada' });
    void capturaDiagnostico?.interromper('Janela encerrada durante a captura.');
    if (mainWindow === janela) mainWindow = null;
  });
  janela.webContents.on('render-process-gone', (_evento, detalhes) => {
    registrarEventoDiagnostico('erro', 'error', { evento: 'renderer_encerrado', motivo: detalhes.reason, codigo: detalhes.exitCode }, mainWindow ?? undefined);
    void capturaDiagnostico?.interromper(`Renderer encerrado: ${detalhes.reason}.`);
    void desempenhoService.registrar({ origem: 'processo', categoria: 'renderer', evento: 'renderer_encerrado', metadados: { falhou: true } });
  });
  janela.webContents.on('unresponsive', () => {
    registrarEventoDiagnostico('janela', 'warn', { evento: 'renderer_sem_resposta' }, mainWindow ?? undefined);
    void desempenhoService.registrar({ origem: 'processo', categoria: 'renderer', evento: 'renderer_sem_resposta' });
  });
  janela.webContents.on('responsive', () => {
    registrarEventoDiagnostico('janela', 'info', { evento: 'renderer_responsivo' }, mainWindow ?? undefined);
    void desempenhoService.registrar({ origem: 'processo', categoria: 'renderer', evento: 'renderer_responsivo' });
  });

  try {
    await carregarConteudoJanela(() => process.env.NODE_ENV === 'development'
      ? janela.loadURL(endereco)
      : janela.loadFile(endereco));
    logDebug('Carregamento do conteúdo da janela principal concluído');
  } catch (erro) {
    const detalhe = erro instanceof Error ? erro.message : 'Erro inesperado';
    throw new Error(`CARREGAMENTO_JANELA_FALHOU: ${detalhe}`);
  }
};

// A instalação agendada roda antes da janela principal; sem este aviso o aplicativo parece não abrir.
async function criarJanelaAtualizacaoAgendada(): Promise<BrowserWindow> {
  const janela = new BrowserWindow({
    width: 480,
    height: 440,
    frame: false,
    resizable: false,
    maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    icon: caminhoIcone,
    title: 'laWdo',
    backgroundColor: '#1a2540',
  });
  janela.webContents.on('will-navigate', evento => evento.preventDefault());
  const cancelarProgresso = atualizacaoService.onProgresso(progresso => {
    if (!janela.isDestroyed()) janela.webContents.send('atualizacao:progresso', progresso);
  });
  janela.on('closed', cancelarProgresso);
  try {
    if (process.env.NODE_ENV === 'development') await janela.loadURL('http://localhost:3000/#/atualizacao-agendada');
    else await janela.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: '/atualizacao-agendada' });
  } catch (erro) {
    log.warn('Não foi possível carregar o aviso da atualização agendada.', { erro: erro instanceof Error ? erro.message : 'Erro inesperado' });
  }
  return janela;
}

function obterEnderecoAplicacao(): { endereco: string; enderecoNavegacao: string } {
  if (process.env.NODE_ENV === 'development') {
    return { endereco: 'http://localhost:3000', enderecoNavegacao: 'http://localhost:3000' };
  }
  const endereco = path.join(__dirname, '../renderer/index.html');
  return { endereco, enderecoNavegacao: pathToFileURL(endereco).href };
}

function janelaAutenticada(conteudoId: number): boolean {
  try {
    authSessaoService.exigir(conteudoId);
    return true;
  } catch {
    return false;
  }
}

// Função para alternar DevTools
const toggleDevTools = () => {
  if (mainWindow) {
    if (mainWindow.webContents.isDevToolsOpened()) {
      mainWindow.webContents.closeDevTools();
    } else {
      mainWindow.webContents.openDevTools();
    }
  }
};

// Este método será chamado quando o Electron terminar de inicializar
app.whenReady().then(async () => {
  try {
    // Inicializar sistemas
    logDebug('Inicialização do aplicativo iniciada', { versao: app.getVersion() });
    setupSecurity({ enderecoAplicacao: obterEnderecoAplicacao().enderecoNavegacao, janelaAutenticada });
    logDebug('Verificando atualização agendada');
    const janelaAtualizacao = atualizacaoService.possuiPendencia() ? await criarJanelaAtualizacaoAgendada() : null;
    if (await atualizacaoService.processarPendenciaInicializacao()) return;
    // Ocultada, e não fechada: sem nenhuma janela o aplicativo seria encerrado.
    janelaAtualizacao?.hide();
    const recuperacaoInterrompida = await recuperacaoAtualizacaoService.restaurarSeInterrompida();
    if (recuperacaoInterrompida) {
      log.error('Atualização interrompida: dados locais restaurados.', recuperacaoInterrompida);
      const diagnostico = formatarRelatoRecuperacao(recuperacaoInterrompida);
      clipboard.writeText(diagnostico);
      const escolha = await dialog.showMessageBox({
        type: 'error',
        buttons: ['Abrir versão atual', 'Fechar laWdo'],
        defaultId: 1,
        cancelId: 1,
        title: 'Dados restaurados após falha de atualização',
        message: 'O laWdo detectou que a atualização anterior não concluiu a abertura e restaurou seus dados locais.',
        detail: `${diagnostico}\n\nO diagnóstico foi copiado. Você pode tentar abrir a versão atual ou fechá-la e reinstalar a versão anterior.`,
      });
      if (escolha.response === 1) {
        app.quit();
        return;
      }
    }
    recuperacaoAtualizacaoService.iniciarVersaoDestino();
    logDebug('Preparando banco de dados');
    try {
      await setupDatabase();
      await concluirRestauracaoPendente();
    } catch (erroInicializacao) {
      if (!await reverterRestauracaoPendente()) throw erroInicializacao;
      log.error('Restauração revertida após falha na inicialização.', erroInicializacao);
      await setupDatabase();
    }
    await descartarConversaSemFalhar(() => conversaIaService.limparOrfas());
    if (modoSmokeSchema) {
      const [versao] = await executeQuery<{ version: number }>('SELECT MAX(version) AS version FROM schema_version');
      const colunasLaudos = await executeQuery<{ name: string }>('PRAGMA table_info(laudos)');
      const colunasLogs = await executeQuery<{ name: string }>('PRAGMA table_info(logs_auditoria)');
      const templateB602 = await executeQuery<{ id: string }>(
        "SELECT id FROM templates WHERE chave_integrada = 'laudo-padrao-b602' LIMIT 1",
      );
      const resultado = {
        sucesso: versao?.version === CURRENT_SCHEMA_VERSION
          && colunasLaudos.some(coluna => coluna.name === 'tipo_criacao')
          && colunasLogs.some(coluna => coluna.name === 'modulo')
          && templateB602.length === 1,
        versaoSchema: versao?.version ?? 0,
      };
      if (caminhoRelatorioSmoke) {
        await mkdir(path.dirname(caminhoRelatorioSmoke), { recursive: true });
        await writeFile(caminhoRelatorioSmoke, JSON.stringify(resultado), 'utf8');
      }
      if (!resultado.sucesso) throw new Error('SMOKE_SCHEMA_FALHOU');
      await closeDatabase();
      app.exit(0);
      return;
    }
    setupLogging();
    try {
      await limparCachesGoogleDriveOrfaos();
    } catch (erro) {
      log.warn('Não foi possível concluir a limpeza de caches temporários do Google Drive na abertura.', { erro });
    }
    logDebug('Preparando serviços de desempenho e logs');
    await desempenhoService.inicializar();
    await capturaLogsService.inicializar();
    await iniciarDiagnosticoAssistido();

    // Registrar handlers IPC
    const preloadPath = path.join(__dirname, '../preload/index.js');
    const rendererHtmlPath = path.join(__dirname, '../renderer/index.html');
    const isDev = process.env.NODE_ENV === 'development';
    registerIpcHandlers({ preloadPath, rendererHtmlPath, isDev });

    const { limparImagensTemporariasSemReferencia } = await import('./services/imagem-laudo.service.js');
    try {
      await limparImagensTemporariasSemReferencia();
    } catch (erro) {
      log.warn('Não foi possível concluir a limpeza de imagens temporárias na abertura.', { erro });
    }

    iniciarAtualizacaoAutomaticaGdl();

    // Criar janela
    await createWindow();
    janelaAtualizacao?.destroy();
    recuperacaoAtualizacaoService.confirmarSaude(await getSchemaVersion());

    void criarAtalhoDesktopLinux();
    void criarAtalhoMesaMacOS();

    if (process.env.LAWDO_SMOKE_JANELA !== '1') {
      const atrasoVerificacaoAtualizacao = 5_000 + Math.floor(Math.random() * 25_000);
      temporizadorVerificacaoAtualizacao = setTimeout(() => {
        temporizadorVerificacaoAtualizacao = null;
        verificacaoAtualizacaoEmAndamento = atualizacaoService.verificar().then(() => undefined).catch(() => undefined);
      }, atrasoVerificacaoAtualizacao);
    }

    // Registrar atalhos de teclado para DevTools
    // Ctrl+Shift+I - Alternar DevTools (padrão Chrome/Electron)
    // Ctrl+Shift+D - Alternar DevTools (alternativo)
    const shortcuts = [
      'CommandOrControl+Shift+I',
      'CommandOrControl+Shift+D'
    ];

    shortcuts.forEach(shortcut => {
      const ret = globalShortcut.register(shortcut, toggleDevTools);
      if (!ret) {
        console.warn(`❌ Não foi possível registrar atalho: ${shortcut}`);
      } else {
        log.debug(`Atalho registrado: ${shortcut}`);
      }
    });

    log.debug('Aplicação Electron inicializada com sucesso');
  } catch (error) {
    const mensagemTecnica = error instanceof Error ? error.message : 'Erro inesperado';
    let relatoRecuperacao: ReturnType<typeof formatarRelatoRecuperacao> | undefined;
    try {
      await closeDatabase();
      const recuperacao = await recuperacaoAtualizacaoService.restaurarSeInterrompida();
      if (recuperacao) {
        log.error('Dados restaurados após falha de atualização.', recuperacao);
        relatoRecuperacao = formatarRelatoRecuperacao(recuperacao);
        clipboard.writeText(relatoRecuperacao);
      }
    } catch (erroRecuperacao) {
      log.error('Não foi possível restaurar dados após falha de atualização.', {
        erro: erroRecuperacao instanceof Error ? erroRecuperacao.message : 'Erro inesperado',
      });
    }
    if (modoSmokeSchema) {
      if (caminhoRelatorioSmoke) {
        await mkdir(path.dirname(caminhoRelatorioSmoke), { recursive: true });
        await writeFile(caminhoRelatorioSmoke, JSON.stringify({ sucesso: false, erro: mensagemTecnica }), 'utf8');
      }
      app.exit(1);
      return;
    }
    const falhaJanela = mensagemTecnica.startsWith('CARREGAMENTO_JANELA_FALHOU');
    const codigoRecuperacao = falhaJanela
      ? 'CARREGAMENTO_JANELA_FALHOU'
      : mensagemTecnica.startsWith('SCHEMA_FUTURO_INCOMPATIVEL')
      ? 'SCHEMA_FUTURO_INCOMPATIVEL'
      : mensagemTecnica.startsWith('SCHEMA_INCOMPATIVEL')
        ? 'SCHEMA_INCOMPATIVEL'
        : 'PREPARACAO_DADOS_FALHOU';
    const diretorioRecuperacao = path.join(app.getPath('userData'), 'recuperacao');
    const caminhoDiagnostico = path.join(diretorioRecuperacao, `inicializacao_${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    try {
      await mkdir(diretorioRecuperacao, { recursive: true });
      await writeFile(caminhoDiagnostico, JSON.stringify({
        codigo: codigoRecuperacao,
        criadoEm: new Date().toISOString(),
        versaoAplicativo: app.getVersion(),
        erro: mensagemTecnica,
      }, null, 2), 'utf8');
    } catch (erroDiagnostico) {
      log.warn('Não foi possível gravar o diagnóstico de recuperação.', {
        erro: erroDiagnostico instanceof Error ? erroDiagnostico.message : 'Erro inesperado',
      });
    }
    log.error('Erro ao inicializar aplicação', { mensagem: mensagemTecnica });
    const resposta = await dialog.showMessageBox({
      type: 'error',
      buttons: ['Tentar novamente', 'Abrir pasta de recuperação', 'Fechar'],
      defaultId: 2,
      cancelId: 2,
      title: falhaJanela ? 'Não foi possível abrir o laWdo' : 'Não foi possível preparar os dados locais',
      message: falhaJanela ? 'A janela do aplicativo não conseguiu carregar.' : 'Seus dados foram preservados e nenhuma consulta ao GDL foi realizada.',
      detail: relatoRecuperacao
        ? `${relatoRecuperacao}\n\nO diagnóstico foi copiado. Reinicie o aplicativo. Se a falha persistir, envie-o ao suporte; não substitua o banco manualmente.`
        : `Código de suporte: ${codigoRecuperacao}. Reinicie o aplicativo. Se a falha persistir, envie o diagnóstico criado ao suporte; não substitua o banco manualmente.`,
    });
    if (resposta.response === 0) {
      app.relaunch();
      app.exit(0);
      return;
    }
    if (resposta.response === 1) await shell.openPath(diretorioRecuperacao);
    app.quit();
  }
});

// Sair quando todas as janelas forem fechadas
app.on('window-all-closed', () => {
  // Desregistrar todos os atalhos de teclado
  globalShortcut.unregisterAll();
  log.debug('Atalhos de teclado desregistrados');

  if (process.platform !== 'darwin') {
    app.quit();
  }
});

const encerramentoAplicativo = new EncerramentoAplicativoService({
  grupos: [
    [
      { nome: 'verificação agendada de atualização', executar: async () => {
        if (temporizadorVerificacaoAtualizacao) clearTimeout(temporizadorVerificacaoAtualizacao);
        temporizadorVerificacaoAtualizacao = null;
        await verificacaoAtualizacaoEmAndamento;
      } },
      { nome: 'atualização automática GDL', executar: encerrarAtualizacaoAutomaticaGdl },
      { nome: 'processador de imagens', executar: () => import('./services/processador-imagens.service.js').then(modulo => modulo.encerrarProcessadorImagens()) },
      { nome: 'cache temporário Google Drive', executar: limparPacotesGoogleDriveAtivos },
    ],
    [{ nome: 'diagnóstico assistido', executar: encerrarDiagnosticoAssistido }],
    [{ nome: 'desempenho', executar: () => desempenhoService.encerrar() }],
    [{ nome: 'captura de logs', executar: () => capturaLogsService.encerrar() }],
  ],
  fecharBanco: closeDatabase,
  registrarFalha: (etapa, erro) => log.error('Erro no encerramento do aplicativo', {
    etapa, erro: erro instanceof Error ? erro.message : 'Erro inesperado',
  }),
  registrarEtapa: (etapa, estado) => {
    if (process.env.LAWDO_MODO_DIAGNOSTICO === '1' && !app.isPackaged) {
      log.warn('Etapa de encerramento', { etapa, estado });
    } else {
      log.info('Etapa de encerramento', { etapa, estado });
    }
  },
  registrarEspera: etapa => log.warn('Encerramento aguardando etapa', { etapa }),
  sair: () => {
    if (process.env.LAWDO_MODO_DIAGNOSTICO === '1' && !app.isPackaged) log.warn('Solicitando saída final do Electron');
    app.quit();
    if (process.env.LAWDO_MODO_DIAGNOSTICO === '1' && !app.isPackaged) log.warn('Solicitação de saída final retornou');
  },
});

app.on('will-quit', evento => encerramentoAplicativo.solicitar(evento));
app.on('quit', () => {
  if (process.env.LAWDO_MODO_DIAGNOSTICO === '1' && !app.isPackaged) log.warn('Electron iniciou saída final');
});

app.on('activate', () => {
  // No macOS, recriar uma janela no app quando
  // o ícone do dock for clicado e não houver janelas abertas
  if (BrowserWindow.getAllWindows().length === 0) {
    void createWindow();
  }
});

