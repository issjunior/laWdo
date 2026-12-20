import { BrowserWindow, ClipboardItem, clipboard, ipcMain } from 'electron';
import { logError } from '../../utils/logger.js';
import { configuracaoService } from '../../services/configuracao.service.js';
import { safeStorageService } from '../../services/safe-storage.service.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { ErroExecucaoIa, iaExecucaoService } from '../../services/ia-execucao.service.js';
import { ErroFigurasIlegiveis } from '../../services/ia-consulta-figuras.service.js';
import { conversaIaService, ERRO_CONVERSA_ENCERRADA, ERRO_CONVERSA_GRANDE } from '../../services/conversa-ia.service.js';
import { esquemaMensagensConversaIa } from '../../../shared/types/conversa-ia.types.js';
import { solicitacaoTranscricaoIaValida } from '../../../shared/types/ia-ditado.types.js';
import { carregarDimensoesJanela, observarDimensoesJanela } from '../../utils/dimensoes-janela.js';
import {
  atualizacaoPainelIaValida,
  comandoPainelIaValido,
  perfilRespostaIaValido,
  solicitacaoConsultaIaValida,
  solicitacaoIaValida,
  solicitacaoTesteConexaoIaValida,
} from '../../../shared/types/ia.types.js';
import type {
  SolicitacaoDescricaoImagemIa,
} from '../../../shared/types/ia.types.js';

function solicitacaoDescricaoImagemValida(valor: unknown): valor is SolicitacaoDescricaoImagemIa {
  if (!valor || typeof valor !== 'object') return false;
  const registro = valor as Record<string, unknown>;
  const identificadores = ['operationId', 'laudoId', 'imagemId'];
  const permitidas = [...identificadores, 'modo', 'modelo'];
  return Object.keys(registro).every(chave => permitidas.includes(chave))
    && identificadores.every(chave => typeof registro[chave] === 'string' && Boolean(registro[chave]))
    && (registro.modo === undefined || registro.modo === 'descricao' || registro.modo === 'legenda')
    && (registro.modelo === undefined
      || (typeof registro.modelo === 'string' && Boolean(registro.modelo.trim()) && registro.modelo.length <= 200));
}

/**
 * Registra handlers IPC para integração com IA (Groq / Gemini)
 */
interface IaHandlerOptions {
  preloadPath: string;
  rendererHtmlPath: string;
  isDev: boolean;
}

let janelaPainelIa: BrowserWindow | null = null;
let sessaoPainelIa: { id: string; proprietarioId: number } | null = null;
let criandoJanelaPainelIa = false;

// Só usuário autenticado envia conteúdo ao provedor de IA.
function exigirSessaoIa(event: Electron.IpcMainInvokeEvent): void {
  try {
    authSessaoService.exigir(event.sender.id);
  } catch {
    throw new Error('SESSAO_AUSENTE');
  }
}

export const registerIAHandlers = (opcoes: IaHandlerOptions): void => {
  ipcMain.handle('ia:obter-estado-credenciais', async event => {
    try {
      authSessaoService.exigir(event.sender.id);
      const [groq, gemini] = await Promise.all([
        configuracaoService.obter('api_key_groq'),
        configuracaoService.obter('api_key_gemini'),
      ]);
      return {
        success: true,
        data: { groqConfigurada: Boolean(groq), geminiConfigurada: Boolean(gemini), protegida: safeStorageService.isSecurelyAvailable() },
      };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível consultar o estado das chaves de IA.' };
    }
  });

  ipcMain.handle('ia:salvar-credenciais', async (event, entrada: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) throw new Error('Credenciais de IA inválidas.');
      const credenciais = entrada as Record<string, unknown>;
      if ((credenciais.groq !== undefined && typeof credenciais.groq !== 'string') || (credenciais.gemini !== undefined && typeof credenciais.gemini !== 'string')) {
        throw new Error('Credenciais de IA inválidas.');
      }
      const alteracoes = [
        ...(typeof credenciais.groq === 'string' ? [configuracaoService.salvar('api_key_groq', credenciais.groq.trim(), 'api_key', 'Chave de API Groq')] : []),
        ...(typeof credenciais.gemini === 'string' ? [configuracaoService.salvar('api_key_gemini', credenciais.gemini.trim(), 'api_key', 'Chave de API Gemini')] : []),
      ];
      await Promise.all(alteracoes);
      return { success: true };
    } catch (erro: unknown) {
      return { success: false, error: erro instanceof Error ? erro.message : 'Não foi possível salvar as chaves de IA.' };
    }
  });

  // O conteúdo da conversa nunca entra no log nem na mensagem de erro.
  const falhaConversa = (erro: unknown, padrao: string) => {
    const codigo = erro instanceof Error ? erro.message : '';
    const esperado = codigo === ERRO_CONVERSA_ENCERRADA || codigo === ERRO_CONVERSA_GRANDE;
    if (!esperado) logError('Falha na conversa do assistente de IA', { erro: erro instanceof Error ? erro.name : 'Erro inesperado' });
    return { success: false, error: esperado ? codigo : padrao };
  };

  ipcMain.handle('ia:carregar-conversa', async (event, laudoId: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (typeof laudoId !== 'string') throw new Error('Laudo inválido.');
      return { success: true, data: await conversaIaService.carregar(laudoId) };
    } catch (erro: unknown) {
      return falhaConversa(erro, 'Não foi possível carregar a conversa salva deste laudo.');
    }
  });

  ipcMain.handle('ia:gravar-conversa', async (event, laudoId: unknown, geracao: unknown, mensagens: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (typeof laudoId !== 'string' || !Number.isInteger(geracao)) throw new Error('Conversa inválida.');
      await conversaIaService.gravar(laudoId, geracao as number, esquemaMensagensConversaIa.parse(mensagens));
      return { success: true };
    } catch (erro: unknown) {
      return falhaConversa(erro, 'Não foi possível salvar a conversa neste computador.');
    }
  });

  const operacoesPorRenderer = new Map<number, Set<string>>();
  const retomadasPorRenderer = new Map<number, Set<string>>();
  const renderersMonitorados = new Set<number>();

  const removerOperacao = (rendererId: number, operationId: string) => {
    const operacoes = operacoesPorRenderer.get(rendererId);
    operacoes?.delete(operationId);
    if (!operacoes?.size) operacoesPorRenderer.delete(rendererId);
  };

  const registrarOperacao = (event: Electron.IpcMainInvokeEvent, operationId: string): boolean => {
    const rendererId = event.sender.id;
    const operacoes = operacoesPorRenderer.get(rendererId) ?? new Set<string>();
    if (operacoes.size > 0) return false;
    operacoes.add(operationId);
    operacoesPorRenderer.set(rendererId, operacoes);

    if (!renderersMonitorados.has(rendererId)) {
      renderersMonitorados.add(rendererId);
      event.sender.once('destroyed', () => {
        operacoesPorRenderer.get(rendererId)?.forEach(id => iaExecucaoService.cancelar(id));
        retomadasPorRenderer.get(rendererId)?.forEach(id => iaExecucaoService.descartarRetomada(id));
        operacoesPorRenderer.delete(rendererId);
        retomadasPorRenderer.delete(rendererId);
        renderersMonitorados.delete(rendererId);
      });
    }
    return true;
  };

  const fecharJanelaPainelIa = (notificarProprietario: boolean) => {
    const sessao = sessaoPainelIa;
    if (janelaPainelIa && !janelaPainelIa.isDestroyed()) janelaPainelIa.close();
    janelaPainelIa = null;
    sessaoPainelIa = null;
    if (notificarProprietario && sessao) {
      const proprietario = BrowserWindow.fromId(sessao.proprietarioId);
      if (proprietario && !proprietario.isDestroyed()) proprietario.webContents.send('ia:painel-fechado', sessao.id);
    }
  };

  ipcMain.on('ia:painel-abrir', async (event, sessionId: unknown) => {
    if (typeof sessionId !== 'string' || !sessionId.trim()) return;
    const proprietario = BrowserWindow.fromWebContents(event.sender);
    if (!proprietario) return;
    try {
      authSessaoService.exigir(event.sender.id);
    } catch {
      return;
    }
    if (janelaPainelIa && !janelaPainelIa.isDestroyed()) {
      if (sessaoPainelIa?.proprietarioId === proprietario.id && sessaoPainelIa.id === sessionId) janelaPainelIa.focus();
      return;
    }
    if (criandoJanelaPainelIa) return;

    criandoJanelaPainelIa = true;
    try {
      const dimensoes = await carregarDimensoesJanela({
        chave: 'janela_painel_ia_dimensoes',
        descricao: 'Dimensões da janela destacada do Assistente IA',
        larguraPadrao: 460,
        alturaPadrao: 720,
        larguraMinima: 360,
        alturaMinima: 480,
        janelaReferencia: proprietario,
      });
      if (proprietario.isDestroyed()) return;

      sessaoPainelIa = { id: sessionId, proprietarioId: proprietario.id };
      janelaPainelIa = new BrowserWindow({
        parent: proprietario,
        width: dimensoes.largura,
        height: dimensoes.altura,
        minWidth: 360,
        minHeight: 480,
        title: 'Assistente IA',
        show: false,
        webPreferences: { preload: opcoes.preloadPath, nodeIntegration: false, contextIsolation: true, sandbox: true },
      });
      const conteudoPainelId = janelaPainelIa.webContents.id;
      authSessaoService.vincularJanelaFilha(proprietario.webContents.id, conteudoPainelId);
      janelaPainelIa.webContents.once('destroyed', () => authSessaoService.encerrar(conteudoPainelId));
      observarDimensoesJanela(janelaPainelIa, {
        chave: 'janela_painel_ia_dimensoes',
        descricao: 'Dimensões da janela destacada do Assistente IA',
        larguraMinima: 360,
        alturaMinima: 480,
      });
      const destino = opcoes.isDev
        ? `http://localhost:3000#/painel-ia?sessionId=${encodeURIComponent(sessionId)}`
        : `file://${opcoes.rendererHtmlPath}#/painel-ia?sessionId=${encodeURIComponent(sessionId)}`;
      void janelaPainelIa.loadURL(destino);
      janelaPainelIa.once('ready-to-show', () => janelaPainelIa?.show());
      janelaPainelIa.on('closed', () => fecharJanelaPainelIa(true));
      proprietario.once('closed', () => fecharJanelaPainelIa(false));
    } catch (error) {
      sessaoPainelIa = null;
      janelaPainelIa = null;
      logError('Erro ao abrir janela do Assistente IA', error);
    } finally {
      criandoJanelaPainelIa = false;
    }
  });

  ipcMain.on('ia:painel-pronto', event => {
    if (!janelaPainelIa || event.sender.id !== janelaPainelIa.webContents.id || !sessaoPainelIa) return;
    const proprietario = BrowserWindow.fromId(sessaoPainelIa.proprietarioId);
    if (proprietario && !proprietario.isDestroyed()) proprietario.webContents.send('ia:painel-pronto', sessaoPainelIa.id);
  });

  ipcMain.on('ia:painel-publicar', (event, sessionId: unknown, atualizacao: unknown) => {
    const proprietario = BrowserWindow.fromWebContents(event.sender);
    if (!sessaoPainelIa || !janelaPainelIa || proprietario?.id !== sessaoPainelIa.proprietarioId || sessionId !== sessaoPainelIa.id || !atualizacaoPainelIaValida(atualizacao)) return;
    janelaPainelIa.webContents.send('ia:painel-estado', atualizacao);
  });

  ipcMain.on('ia:painel-comando', (event, comando: unknown) => {
    if (!sessaoPainelIa || !janelaPainelIa || event.sender.id !== janelaPainelIa.webContents.id || !comandoPainelIaValido(comando)) return;
    const proprietario = BrowserWindow.fromId(sessaoPainelIa.proprietarioId);
    if (proprietario && !proprietario.isDestroyed()) proprietario.webContents.send('ia:painel-comando', comando);
  });

  ipcMain.on('ia:painel-reencaixar', event => {
    if (!sessaoPainelIa || !janelaPainelIa || event.sender.id !== janelaPainelIa.webContents.id) return;
    const proprietario = BrowserWindow.fromId(sessaoPainelIa.proprietarioId);
    if (proprietario && !proprietario.isDestroyed()) proprietario.webContents.send('ia:painel-reencaixar', sessaoPainelIa.id);
    fecharJanelaPainelIa(false);
  });

  ipcMain.on('ia:painel-fechar', event => {
    const proprietario = BrowserWindow.fromWebContents(event.sender);
    if (!sessaoPainelIa || proprietario?.id !== sessaoPainelIa.proprietarioId) return;
    fecharJanelaPainelIa(false);
  });

  ipcMain.handle('ia:copiar-resposta', async (event, texto: unknown, html: unknown) => {
    if (typeof texto !== 'string' || !texto.trim() || texto.length > 100_000
      || (html !== undefined && (typeof html !== 'string' || html.length > 100_000))
      || !BrowserWindow.fromWebContents(event.sender)) {
      return { success: false, error: 'Texto inválido para cópia.' };
    }
    if (typeof html === 'string' && html.trim()) {
      await clipboard.write([new ClipboardItem({ 'text/plain': texto, 'text/html': html })]);
    } else {
      await clipboard.writeText(texto);
    }
    return { success: true };
  });

  ipcMain.handle('ia:obter-contexto', async () => {
    try {
      return { success: true, data: await iaExecucaoService.obterContexto() };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'Erro ao obter contexto da IA' };
    }
  });

  ipcMain.handle('ia:obter-perfil', async () => {
    try {
      return { success: true, data: await iaExecucaoService.obterPerfil() };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'Erro ao obter preferências da IA' };
    }
  });

  ipcMain.handle('ia:salvar-perfil', async (_event, perfil: unknown) => {
    try {
      if (!perfilRespostaIaValido(perfil)) return { success: false, error: 'ENTRADA_INVALIDA' };
      await iaExecucaoService.salvarPerfil(perfil);
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'Erro ao salvar preferências da IA' };
    }
  });

  ipcMain.handle('ia:planejar', async (event, solicitacao: unknown) => {
    try {
      exigirSessaoIa(event);
      if (!solicitacaoIaValida(solicitacao)) return { success: false, error: 'ENTRADA_INVALIDA' };
      return { success: true, data: await iaExecucaoService.planejar(solicitacao) };
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'ERRO_INTERNO' };
    }
  });

  ipcMain.handle('ia:executar', async (event, solicitacao: unknown) => {
    try {
      exigirSessaoIa(event);
      if (!solicitacaoIaValida(solicitacao)) return { success: false, error: 'ENTRADA_INVALIDA' };
      const rendererId = event.sender.id;
      if (solicitacao.retomadaId && !retomadasPorRenderer.get(rendererId)?.has(solicitacao.retomadaId)) {
        return { success: false, error: 'RETOMADA_INDISPONIVEL' };
      }
      if (!registrarOperacao(event, solicitacao.operationId)) return { success: false, error: 'OPERACAO_EM_ANDAMENTO' };
      try {
        const resposta = {
          success: true,
          data: await iaExecucaoService.executar(solicitacao, progresso => {
            if (!event.sender.isDestroyed()) event.sender.send('ia:progresso', progresso);
          }),
        };
        if (solicitacao.retomadaId) retomadasPorRenderer.get(rendererId)?.delete(solicitacao.retomadaId);
        return resposta;
      } finally {
        removerOperacao(event.sender.id, solicitacao.operationId);
      }
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'ERRO_INTERNO';
      logError('Erro ao executar IA', { codigo: mensagem.split(':')[0] });
      if (error instanceof ErroExecucaoIa && error.retomada) {
        const retomadas = retomadasPorRenderer.get(event.sender.id) ?? new Set<string>();
        retomadas.add(error.retomada.retomadaId);
        retomadasPorRenderer.set(event.sender.id, retomadas);
        return { success: false, error: mensagem, retomada: error.retomada };
      }
      return {
        success: false,
        error: mensagem,
        ...(error instanceof ErroExecucaoIa && error.limiteRequisicoes ? { limiteRequisicoes: error.limiteRequisicoes } : {}),
      };
    }
  });

  ipcMain.handle('ia:consultar', async (event, solicitacao: unknown) => {
    try {
      exigirSessaoIa(event);
      if (!solicitacaoConsultaIaValida(solicitacao)) return { success: false, error: 'ENTRADA_INVALIDA' };
      if (!registrarOperacao(event, solicitacao.operationId)) return { success: false, error: 'OPERACAO_EM_ANDAMENTO' };
      try {
        return {
          success: true,
          data: await iaExecucaoService.consultar(solicitacao, fase => {
            if (!event.sender.isDestroyed()) event.sender.send('ia:consulta-progresso', { operationId: solicitacao.operationId, fase });
          }),
        };
      } finally {
        removerOperacao(event.sender.id, solicitacao.operationId);
      }
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'ERRO_INTERNO';
      logError('Erro ao consultar IA', { codigo: mensagem.split(':')[0] });
      return {
        success: false,
        error: mensagem,
        ...(error instanceof ErroExecucaoIa && error.limiteRequisicoes ? { limiteRequisicoes: error.limiteRequisicoes } : {}),
        ...(error instanceof ErroFigurasIlegiveis ? { figurasIlegiveis: error.blocos } : {}),
      };
    }
  });

  ipcMain.handle('ia:descrever-imagem', async (event, solicitacao: unknown) => {
    try {
      exigirSessaoIa(event);
      if (!solicitacaoDescricaoImagemValida(solicitacao)) return { success: false, error: 'ENTRADA_INVALIDA' };
      if (!registrarOperacao(event, solicitacao.operationId)) return { success: false, error: 'OPERACAO_EM_ANDAMENTO' };
      try {
        return { success: true, data: await iaExecucaoService.descreverImagem(solicitacao) };
      } finally {
        removerOperacao(event.sender.id, solicitacao.operationId);
      }
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'ERRO_INTERNO';
      logError('Erro ao descrever imagem com IA', { codigo: mensagem.split(':')[0] });
      return { success: false, error: mensagem };
    }
  });

  ipcMain.handle('ia:transcrever-audio', async (event, solicitacao: unknown) => {
    try {
      exigirSessaoIa(event);
      if (!solicitacaoTranscricaoIaValida(solicitacao)) return { success: false, error: 'ENTRADA_INVALIDA' };
      if (!registrarOperacao(event, solicitacao.operationId)) return { success: false, error: 'OPERACAO_EM_ANDAMENTO' };
      try {
        return { success: true, data: await iaExecucaoService.transcreverAudio(solicitacao) };
      } finally {
        removerOperacao(event.sender.id, solicitacao.operationId);
      }
    } catch (error: unknown) {
      const mensagem = error instanceof Error ? error.message : 'ERRO_INTERNO';
      logError('Erro ao transcrever ditado', { codigo: mensagem.split(':')[0] });
      return {
        success: false,
        error: mensagem,
        ...(error instanceof ErroExecucaoIa && error.limiteRequisicoes ? { limiteRequisicoes: error.limiteRequisicoes } : {}),
      };
    }
  });

  ipcMain.handle('ia:cancelar', async (event, operationId: unknown) => {
    if (typeof operationId !== 'string' || !operationId) return { success: false, error: 'ENTRADA_INVALIDA' };
    if (operacoesPorRenderer.get(event.sender.id)?.has(operationId)) iaExecucaoService.cancelar(operationId);
    return { success: true };
  });

  ipcMain.handle('ia:descartar-retomada', async (event, retomadaId: unknown) => {
    if (typeof retomadaId !== 'string' || !retomadaId) return { success: false, error: 'ENTRADA_INVALIDA' };
    const retomadas = retomadasPorRenderer.get(event.sender.id);
    if (!retomadas?.has(retomadaId)) return { success: false, error: 'RETOMADA_INDISPONIVEL' };
    iaExecucaoService.descartarRetomada(retomadaId);
    retomadas.delete(retomadaId);
    return { success: true };
  });

  ipcMain.handle('ia:testar-conexao', async (event, solicitacao: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      if (!solicitacaoTesteConexaoIaValida(solicitacao)) return { success: false, error: 'ENTRADA_INVALIDA' };
      if (!registrarOperacao(event, solicitacao.operationId)) return { success: false, error: 'OPERACAO_EM_ANDAMENTO' };
      try {
        return { success: true, data: await iaExecucaoService.testarConexao(solicitacao) };
      } finally {
        removerOperacao(event.sender.id, solicitacao.operationId);
      }
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? error.message : 'ERRO_INTERNO' };
    }
  });
};
