import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  ipcOn: vi.fn(),
  ipcHandle: vi.fn(),
  criarBrowserWindow: vi.fn(),
  fromWebContents: vi.fn(),
  fromId: vi.fn(),
  clipboardWriteText: vi.fn(),
  executar: vi.fn(),
  consultar: vi.fn(),
  planejar: vi.fn(),
  descartarRetomada: vi.fn(),
  descreverImagem: vi.fn(),
  transcreverAudio: vi.fn(),
  cancelar: vi.fn(),
  obterContexto: vi.fn(),
  testarConexao: vi.fn(),
  obterPerfil: vi.fn(),
  salvarPerfil: vi.fn(),
  configuracaoObter: vi.fn(),
  configuracaoSalvar: vi.fn(),
  exigirSessao: vi.fn(),
  vincularJanelaFilha: vi.fn(),
  encerrarSessao: vi.fn(),
  carregarConversa: vi.fn(),
  gravarConversa: vi.fn(),
  registrarErro: vi.fn(),
}));

vi.mock('electron', () => {
  class BrowserWindow {
    static fromWebContents = mocks.fromWebContents;
    static fromId = mocks.fromId;

    constructor(opcoes: unknown) {
      return mocks.criarBrowserWindow(opcoes);
    }
  }

  class ClipboardItem {
    constructor(_items: unknown) {}
  }

  return {
    ipcMain: { on: mocks.ipcOn, handle: mocks.ipcHandle },
    clipboard: { writeText: mocks.clipboardWriteText },
    BrowserWindow,
    ClipboardItem,
    screen: {
      getDisplayMatching: vi.fn(() => ({ workAreaSize: { width: 1600, height: 900 } })),
      getPrimaryDisplay: vi.fn(() => ({ workAreaSize: { width: 1600, height: 900 } })),
    },
  };
});

vi.mock('../../main/services/ia-consulta-figuras.service.js', () => ({
  ErroFigurasIlegiveis: class ErroFigurasIlegiveis extends Error {},
}));

vi.mock('../../main/services/configuracao.service.js', () => ({
  configuracaoService: { obter: mocks.configuracaoObter, salvar: mocks.configuracaoSalvar },
}));

vi.mock('../../main/services/safe-storage.service.js', () => ({
  safeStorageService: { isSecurelyAvailable: () => true },
}));

vi.mock('../../main/services/auth-sessao.service.js', () => ({
  authSessaoService: {
    exigir: mocks.exigirSessao,
    vincularJanelaFilha: mocks.vincularJanelaFilha,
    encerrar: mocks.encerrarSessao,
  },
}));

vi.mock('../../main/services/ia-execucao.service.js', () => ({
  ErroExecucaoIa: class ErroExecucaoIa extends Error {},
  iaExecucaoService: {
    executar: mocks.executar,
    consultar: mocks.consultar,
    planejar: mocks.planejar,
    descartarRetomada: mocks.descartarRetomada,
    descreverImagem: mocks.descreverImagem,
    transcreverAudio: mocks.transcreverAudio,
    cancelar: mocks.cancelar,
    obterContexto: mocks.obterContexto,
    testarConexao: mocks.testarConexao,
    obterPerfil: mocks.obterPerfil,
    salvarPerfil: mocks.salvarPerfil,
  },
}));

vi.mock('../../main/services/conversa-ia.service.js', () => ({
  conversaIaService: { carregar: mocks.carregarConversa, gravar: mocks.gravarConversa },
  ERRO_CONVERSA_ENCERRADA: 'CONVERSA_ENCERRADA',
  ERRO_CONVERSA_GRANDE: 'CONVERSA_GRANDE',
}));

vi.mock('../../main/utils/logger.js', () => ({
  logDebug: vi.fn(),
  logError: mocks.registrarErro,
}));

import { registerIAHandlers } from '../../main/ipc/handlers/ia.handlers';
import { ErroExecucaoIa } from '../../main/services/ia-execucao.service';
import { LIMITE_BYTES_AUDIO_DITADO } from '../../shared/types/ia-ditado.types';

describe('handlers IPC do painel de IA', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.configuracaoObter.mockResolvedValue(null);
    mocks.configuracaoSalvar.mockResolvedValue(undefined);
    mocks.exigirSessao.mockReturnValue('usuario-1');
  });

  it('autoriza a sessão, valida snapshots e restringe operações ao renderer proprietário', async () => {
    const eventosJanela = new Map<string, () => void>();
    const eventosProprietario = new Map<string, () => void>();
    const webContentsProprietario = {
      id: 101,
      send: vi.fn(),
      once: vi.fn((canal: string, callback: () => void) => eventosProprietario.set(canal, callback)),
    };
    const proprietario = {
      id: 10,
      webContents: webContentsProprietario,
      isDestroyed: vi.fn(() => false),
      getBounds: vi.fn(() => ({ x: 0, y: 0, width: 1200, height: 800 })),
      once: vi.fn(),
    };
    const webContentsPainel = { id: 202, send: vi.fn(), once: vi.fn() };
    const janelaPainel = {
      webContents: webContentsPainel,
      loadURL: vi.fn(),
      show: vi.fn(),
      focus: vi.fn(),
      close: vi.fn(),
      isDestroyed: vi.fn(() => false),
      getSize: vi.fn(() => [460, 720]),
      once: vi.fn((canal: string, callback: () => void) => eventosJanela.set(canal, callback)),
      on: vi.fn((canal: string, callback: () => void) => eventosJanela.set(canal, callback)),
    };
    mocks.criarBrowserWindow.mockReturnValue(janelaPainel);
    mocks.fromWebContents.mockImplementation(remetente => remetente === webContentsProprietario ? proprietario : null);
    mocks.fromId.mockImplementation(id => id === proprietario.id ? proprietario : null);

    registerIAHandlers({ preloadPath: 'preload.js', rendererHtmlPath: 'index.html', isDev: false });
    const on = new Map(mocks.ipcOn.mock.calls.map(([canal, callback]) => [canal, callback]));
    const handle = new Map(mocks.ipcHandle.mock.calls.map(([canal, callback]) => [canal, callback]));

    await on.get('ia:painel-abrir')?.({ sender: webContentsProprietario }, 'sessao-1');
    expect(mocks.criarBrowserWindow).toHaveBeenCalledTimes(1);
    expect(mocks.criarBrowserWindow).toHaveBeenCalledWith(expect.objectContaining({ width: 460, height: 720 }));
    expect(janelaPainel.loadURL).toHaveBeenCalledWith('file://index.html#/painel-ia?sessionId=sessao-1');

    const estado = {
      revisao: 1,
      titulo: 'Documento completo',
      carregando: false,
      erro: null,
      editorDisponivel: true,
      rotuloFigura: null,
      modoAplicacao: 'substituir',
      progresso: null,
      planoPendente: null,
      retomada: null,
      mensagens: [],
      escopos: [{ id: -1, titulo: 'Documento completo' }],
    };
    on.get('ia:painel-publicar')?.({ sender: webContentsProprietario }, 'sessao-1', {
      tipo: 'snapshot',
      estado: { ...estado, revisao: 0 },
    });
    expect(webContentsPainel.send).not.toHaveBeenCalled();
    const snapshot = { tipo: 'snapshot', estado };
    on.get('ia:painel-publicar')?.({ sender: webContentsProprietario }, 'sessao-1', snapshot);
    expect(webContentsPainel.send).toHaveBeenCalledWith('ia:painel-estado', snapshot);
    const delta = { tipo: 'delta', revisao: 2, alteracoes: { carregando: true } };
    on.get('ia:painel-publicar')?.({ sender: webContentsProprietario }, 'sessao-1', delta);
    expect(webContentsPainel.send).toHaveBeenCalledWith('ia:painel-estado', delta);

    on.get('ia:painel-pronto')?.({ sender: webContentsPainel });
    expect(webContentsProprietario.send).toHaveBeenCalledWith('ia:painel-pronto', 'sessao-1');
    on.get('ia:painel-comando')?.({ sender: webContentsPainel }, { tipo: 'aplicar_resposta', indiceMensagem: 0 });
    expect(webContentsProprietario.send).not.toHaveBeenCalledWith('ia:painel-comando', expect.anything());
    const comando = { tipo: 'aplicar_resposta', mensagemId: 'mensagem-1' };
    on.get('ia:painel-comando')?.({ sender: webContentsPainel }, comando);
    expect(webContentsProprietario.send).toHaveBeenCalledWith('ia:painel-comando', comando);

    let concluirExecucao: ((valor: unknown) => void) | undefined;
    mocks.executar.mockReturnValue(new Promise(resolve => { concluirExecucao = resolve; }));
    const solicitacao = {
      operationId: 'operacao-1',
      acao: 'clareza',
      escopo: 'secao',
      fragmentos: [{ id: 'fragmento-1', texto: 'Texto original.' }],
    };
    mocks.planejar.mockResolvedValue({
      planoId: 'plano-1',
      acao: 'clareza',
      escopo: 'secao',
      provedor: 'gemini',
      modelo: 'gemini-2.5-flash',
      totalLotes: 1,
      chamadasBase: 1,
      limiteMaximoChamadas: 8,
      requerConfirmacao: false,
    });
    await expect(handle.get('ia:planejar')?.({ sender: webContentsProprietario }, solicitacao))
      .resolves.toEqual({
        success: true,
        data: expect.objectContaining({ planoId: 'plano-1', totalLotes: 1 }),
      });
    const eventoProprietario = { sender: webContentsProprietario };
    const execucao = handle.get('ia:executar')?.(eventoProprietario, solicitacao);
    await Promise.resolve();
    await expect(handle.get('ia:executar')?.(eventoProprietario, { ...solicitacao, operationId: 'operacao-2' }))
      .resolves.toEqual({ success: false, error: 'OPERACAO_EM_ANDAMENTO' });

    await expect(handle.get('ia:cancelar')?.({ sender: { id: 999 } }, 'operacao-1'))
      .resolves.toEqual({ success: true });
    expect(mocks.cancelar).not.toHaveBeenCalled();
    await handle.get('ia:cancelar')?.(eventoProprietario, 'operacao-1');
    expect(mocks.cancelar).toHaveBeenCalledWith('operacao-1');

    concluirExecucao?.({ operationId: 'operacao-1', fragmentos: solicitacao.fragmentos });
    await expect(execucao).resolves.toEqual({
      success: true,
      data: { operationId: 'operacao-1', fragmentos: solicitacao.fragmentos },
    });

    await expect(handle.get('ia:copiar-resposta')?.(eventoProprietario, 'Resposta conferida.'))
      .resolves.toEqual({ success: true });
    expect(mocks.clipboardWriteText).toHaveBeenCalledWith('Resposta conferida.');
    await expect(handle.get('ia:copiar-resposta')?.(eventoProprietario, ''))
      .resolves.toEqual({ success: false, error: 'Texto inválido para cópia.' });

    await expect(handle.get('ia:planejar')?.(eventoProprietario, { operationId: '' }))
      .resolves.toEqual({ success: false, error: 'ENTRADA_INVALIDA' });
    await expect(handle.get('ia:descrever-imagem')?.(eventoProprietario, { operationId: '' }))
      .resolves.toEqual({ success: false, error: 'ENTRADA_INVALIDA' });
    await expect(handle.get('ia:cancelar')?.(eventoProprietario, ''))
      .resolves.toEqual({ success: false, error: 'ENTRADA_INVALIDA' });
    await expect(handle.get('ia:descartar-retomada')?.(eventoProprietario, 'retomada-ausente'))
      .resolves.toEqual({ success: false, error: 'RETOMADA_INDISPONIVEL' });

    mocks.testarConexao.mockRejectedValueOnce(new Error('CONFIGURACAO_AUSENTE'));
    await expect(handle.get('ia:testar-conexao')?.(eventoProprietario, null))
      .resolves.toEqual({ success: false, error: 'ENTRADA_INVALIDA' });
    const testeConexao = { operationId: 'teste-conexao-1', provedor: 'gemini', apiKey: 'chave-teste', modelo: 'gemini-2.5-flash' };
    await expect(handle.get('ia:testar-conexao')?.(eventoProprietario, testeConexao))
      .resolves.toEqual({ success: false, error: 'CONFIGURACAO_AUSENTE' });
    mocks.testarConexao.mockResolvedValueOnce({ configurado: true, provedor: 'gemini' });
    await expect(handle.get('ia:testar-conexao')?.(eventoProprietario, testeConexao))
      .resolves.toEqual({ success: true, data: { configurado: true, provedor: 'gemini' } });
    expect(mocks.testarConexao).toHaveBeenLastCalledWith(testeConexao);
    mocks.obterContexto.mockRejectedValueOnce(new Error('Configuração indisponível'));
    await expect(handle.get('ia:obter-contexto')?.(eventoProprietario))
      .resolves.toEqual({ success: false, error: 'Configuração indisponível' });

    mocks.obterPerfil.mockResolvedValueOnce({ versao: 1, tom: 'formal' });
    await expect(handle.get('ia:obter-perfil')?.(eventoProprietario))
      .resolves.toEqual({ success: true, data: { versao: 1, tom: 'formal' } });
    await expect(handle.get('ia:salvar-perfil')?.(eventoProprietario, { tom: 'inválido' }))
      .resolves.toEqual({ success: false, error: 'ENTRADA_INVALIDA' });
    const perfil = { versao: 1, tom: 'formal', detalhamento: 'equilibrado', instrucoesPersonalizadas: '', temperatura: 0.2 };
    await expect(handle.get('ia:salvar-perfil')?.(eventoProprietario, perfil))
      .resolves.toEqual({ success: true });
    expect(mocks.salvarPerfil).toHaveBeenCalledWith(perfil);

    const descricao = { operationId: 'descricao-1', laudoId: 'laudo-1', imagemId: 'imagem-1' };
    mocks.descreverImagem.mockResolvedValueOnce({ operationId: 'descricao-1', descricao: 'Objeto metálico.' });
    await expect(handle.get('ia:descrever-imagem')?.(eventoProprietario, descricao))
      .resolves.toEqual({ success: true, data: { operationId: 'descricao-1', descricao: 'Objeto metálico.' } });

  });

  const fragmentos = [{ id: 'fragmento-1', texto: 'Texto original.' }];
  const transformacao = { operationId: 'operacao-1', acao: 'clareza', escopo: 'secao', fragmentos };

  it.each([
    ['ia:planejar', mocks.planejar, transformacao],
    ['ia:executar', mocks.executar, transformacao],
    ['ia:consultar', mocks.consultar, {
      operationId: 'consulta-1', pergunta: 'Qual arma?', escopo: 'secao', fingerprint: 'abc', memoria: [],
      blocos: [{ id: 'secao-1:1', tipo: 'paragrafo', ordem: 0, secaoId: 'secao-1', secaoTitulo: 'Exames', titulo: 'Armas', ancora: 'armas', texto: 'Uma arma.' }],
    }],
    ['ia:descrever-imagem', mocks.descreverImagem, { operationId: 'descricao-1', laudoId: 'laudo-1', imagemId: 'imagem-1' }],
    ['ia:transcrever-audio', mocks.transcreverAudio, { operationId: 'ditado-1', modelo: 'gemini-3.5-flash-lite', audio: new Uint8Array([1]) }],
  ] as const)('%s só chega ao serviço com sessão ativa', async (canal, servico, solicitacao) => {
    registerIAHandlers({ preloadPath: 'preload.js', rendererHtmlPath: 'index.html', isDev: false });
    const handler = mocks.ipcHandle.mock.calls.find(([nome]) => nome === canal)?.[1];
    const evento = { sender: { id: 101, once: vi.fn(), send: vi.fn(), isDestroyed: () => false } };
    mocks.exigirSessao.mockImplementationOnce(() => { throw new Error('Sessão expirada'); });

    await expect(handler?.(evento, solicitacao)).resolves.toEqual({ success: false, error: 'SESSAO_AUSENTE' });
    expect(servico).not.toHaveBeenCalled();

    await expect(handler?.(evento, solicitacao)).resolves.toMatchObject({ success: true });
    expect(servico).toHaveBeenCalledTimes(1);
  });

  it('protege o ditado: entrada, operação repetida, cancelamento e limite do provedor', async () => {
    registerIAHandlers({ preloadPath: 'preload.js', rendererHtmlPath: 'index.html', isDev: false });
    const handle = new Map(mocks.ipcHandle.mock.calls.map(([canal, callback]) => [canal, callback]));
    const transcrever = handle.get('ia:transcrever-audio');
    const evento = { sender: { id: 404, once: vi.fn(), send: vi.fn(), isDestroyed: () => false } };
    const pedido = { operationId: 'ditado-1', modelo: 'gemini-3.5-flash-lite', audio: new Uint8Array([1]) };

    for (const invalido of [
      null,
      { ...pedido, audio: [1] },
      { ...pedido, audio: new Uint8Array(LIMITE_BYTES_AUDIO_DITADO + 1) },
      { ...pedido, caminho: 'C:/audio.wav' },
    ]) {
      await expect(transcrever(evento, invalido)).resolves.toEqual({ success: false, error: 'ENTRADA_INVALIDA' });
    }
    expect(mocks.transcreverAudio).not.toHaveBeenCalled();

    let concluir: ((valor: unknown) => void) | undefined;
    mocks.transcreverAudio.mockReturnValueOnce(new Promise(resolve => { concluir = resolve; }));
    const emAndamento = transcrever(evento, pedido);
    await expect(transcrever(evento, pedido)).resolves.toEqual({ success: false, error: 'OPERACAO_EM_ANDAMENTO' });
    await handle.get('ia:cancelar')?.(evento, 'ditado-1');
    expect(mocks.cancelar).toHaveBeenCalledWith('ditado-1');
    concluir?.({ operationId: 'ditado-1', transcricao: 'texto', modelo: pedido.modelo });
    await expect(emAndamento).resolves.toMatchObject({ success: true });

    const limite = { categoria: 'desconhecida' };
    mocks.transcreverAudio.mockRejectedValueOnce(Object.assign(new ErroExecucaoIa('LIMITE_REQUISICOES'), {
      message: 'LIMITE_REQUISICOES',
      limiteRequisicoes: limite,
    }));
    await expect(transcrever(evento, pedido))
      .resolves.toEqual({ success: false, error: 'LIMITE_REQUISICOES', limiteRequisicoes: limite });
    expect(mocks.registrarErro).toHaveBeenLastCalledWith('Erro ao transcrever ditado', { codigo: 'LIMITE_REQUISICOES' });
  });

  it('não registra os canais antigos, que não passavam pelas proteções', () => {
    registerIAHandlers({ preloadPath: 'preload.js', rendererHtmlPath: 'index.html', isDev: false });
    const canais = [...mocks.ipcHandle.mock.calls, ...mocks.ipcOn.mock.calls].map(([canal]) => canal);

    expect(canais).toContain('ia:consultar');
    for (const antigo of ['ia:revisarOrtografia', 'ia:adequarEscrita', 'ia:perguntar']) expect(canais).not.toContain(antigo);
  });

  it('recusa a conversa sem sessão ou com dados inválidos antes de chegar ao arquivo', async () => {
    registerIAHandlers({ preloadPath: 'preload.js', rendererHtmlPath: 'index.html', isDev: false });
    const handle = new Map(mocks.ipcHandle.mock.calls.map(([canal, callback]) => [canal, callback]));
    const carregar = handle.get('ia:carregar-conversa');
    const gravar = handle.get('ia:gravar-conversa');
    const evento = { sender: { id: 303 } };
    const valida = { id: 'm1', role: 'user', content: 'Pergunta', timestamp: 1 };

    for (const [laudoId, geracao, mensagens] of [
      [1, 0, [valida]],
      ['laudo', '0', [valida]],
      ['laudo', 0.5, [valida]],
      ['laudo', 0, 'conversa'],
      ['laudo', 0, [{ ...valida, miniatura: 'data:image/png;base64,AAAA' }]],
      ['laudo', 0, [{ ...valida, role: 'system' }]],
    ]) {
      expect(await gravar(evento, laudoId, geracao, mensagens)).toEqual({ success: false, error: 'Não foi possível salvar a conversa neste computador.' });
    }
    expect(await carregar(evento, 7)).toEqual({ success: false, error: 'Não foi possível carregar a conversa salva deste laudo.' });

    mocks.exigirSessao.mockImplementation(() => { throw new Error('SESSAO_AUSENTE'); });
    expect((await carregar(evento, 'laudo')).success).toBe(false);
    expect((await gravar(evento, 'laudo', 0, [valida])).success).toBe(false);
    mocks.exigirSessao.mockReturnValue('usuario-1');

    expect(mocks.carregarConversa).not.toHaveBeenCalled();
    expect(mocks.gravarConversa).not.toHaveBeenCalled();
  });

  it('devolve os códigos previstos e não leva o conteúdo da conversa ao log nem ao erro', async () => {
    registerIAHandlers({ preloadPath: 'preload.js', rendererHtmlPath: 'index.html', isDev: false });
    const handle = new Map(mocks.ipcHandle.mock.calls.map(([canal, callback]) => [canal, callback]));
    const gravar = handle.get('ia:gravar-conversa');
    const evento = { sender: { id: 303 } };
    const mensagens = [{ id: 'm1', role: 'user', content: 'Dado pericial reservado', timestamp: 1 }];

    mocks.gravarConversa.mockResolvedValueOnce(undefined);
    expect(await gravar(evento, 'laudo', 2, mensagens)).toEqual({ success: true });
    expect(mocks.gravarConversa).toHaveBeenCalledWith('laudo', 2, mensagens);

    for (const codigo of ['CONVERSA_ENCERRADA', 'CONVERSA_GRANDE']) {
      mocks.gravarConversa.mockRejectedValueOnce(new Error(codigo));
      expect(await gravar(evento, 'laudo', 2, mensagens)).toEqual({ success: false, error: codigo });
    }
    expect(mocks.registrarErro).not.toHaveBeenCalled();

    mocks.gravarConversa.mockRejectedValueOnce(new Error('Falha em C:/dados com Dado pericial reservado'));
    const resposta = await gravar(evento, 'laudo', 2, mensagens);
    expect(resposta).toEqual({ success: false, error: 'Não foi possível salvar a conversa neste computador.' });
    expect(mocks.registrarErro).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mocks.registrarErro.mock.calls)).not.toContain('reservado');
  });
});
