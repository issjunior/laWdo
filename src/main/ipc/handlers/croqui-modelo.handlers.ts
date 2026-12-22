import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { RespostaModeloCroqui } from '../../../shared/types/croqui.types.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { croquiModeloService } from '../../services/croqui-modelo.service.js';
import { ErroCroqui } from '../../services/croqui.service.js';
import { getLogger } from '../../utils/logger.js';

const log = getLogger('exportacao');
const FILTRO_MODELO = [{ name: 'Modelo de croqui do laWdo', extensions: ['lawmodelo'] }];

interface Contexto {
  usuarioId: string;
  janela: BrowserWindow;
  /** A sessão pode mudar enquanto um diálogo do sistema está aberto. */
  conferirSessao: () => void;
}

async function executar<T>(evento: IpcMainInvokeEvent, acao: string, operacao: (contexto: Contexto) => Promise<RespostaModeloCroqui<T>>): Promise<RespostaModeloCroqui<T>> {
  let usuarioId: string;
  try {
    usuarioId = authSessaoService.exigir(evento.sender.id);
  } catch {
    return { success: false, error: 'Faça login novamente para continuar.' };
  }
  try {
    const janela = BrowserWindow.fromWebContents(evento.sender);
    if (!janela) throw new ErroCroqui('A janela do croqui não está disponível.');
    const conferirSessao = () => {
      if (authSessaoService.exigir(evento.sender.id) !== usuarioId) throw new ErroCroqui('A sessão foi alterada.');
    };
    return await operacao({ usuarioId, janela, conferirSessao });
  } catch (erro: unknown) {
    if (erro instanceof ErroCroqui) return { success: false, error: erro.message };
    log.error(`Falha ao ${acao} modelo de croqui.`, { codigo: erro instanceof Error && 'code' in erro ? String(erro.code) : '' });
    return { success: false, error: `Não foi possível ${acao} o modelo. Tente novamente.` };
  }
}

export function registerCroquiModeloHandlers(): void {
  ipcMain.handle('croqui-modelo:listar', evento => executar(evento, 'listar', async ({ usuarioId }) => (
    { success: true, data: await croquiModeloService.listar(usuarioId) })));
  ipcMain.handle('croqui-modelo:obter', (evento, modeloId: unknown) => executar(evento, 'abrir', async ({ usuarioId }) => (
    { success: true, data: await croquiModeloService.obter(usuarioId, modeloId) })));
  ipcMain.handle('croqui-modelo:salvar', (evento, nome: unknown, documento: unknown, miniatura: unknown) => executar(evento, 'salvar', async ({ usuarioId }) => (
    { success: true, data: await croquiModeloService.salvar(usuarioId, nome, documento, miniatura) })));
  ipcMain.handle('croqui-modelo:excluir', (evento, modeloId: unknown) => executar(evento, 'excluir', async ({ usuarioId }) => (
    { success: true, data: await croquiModeloService.excluir(usuarioId, modeloId) })));

  ipcMain.handle('croqui-modelo:exportarArquivo', (evento, modeloId: unknown) => executar(evento, 'exportar', async ({ usuarioId, janela, conferirSessao }) => {
    const { nome } = await croquiModeloService.obter(usuarioId, modeloId);
    const sugestao = nome.replace(/[<>:"/\\|?*]/g, '').replace(/\p{Cc}/gu, '').trim() || 'modelo';
    const destino = await dialog.showSaveDialog(janela, { title: 'Exportar modelo de croqui', defaultPath: `${sugestao}.lawmodelo`, filters: FILTRO_MODELO });
    if (destino.canceled || !destino.filePath) return { success: false, canceled: true };
    conferirSessao();
    await croquiModeloService.exportar(usuarioId, modeloId, destino.filePath);
    return { success: true, data: null };
  }));

  ipcMain.handle('croqui-modelo:abrirArquivo', evento => executar(evento, 'importar', async ({ janela, conferirSessao }) => {
    const origem = await dialog.showOpenDialog(janela, { title: 'Importar modelo de croqui', properties: ['openFile'], filters: FILTRO_MODELO });
    if (origem.canceled || !origem.filePaths.length) return { success: false, canceled: true };
    conferirSessao();
    return { success: true, data: await croquiModeloService.lerArquivo(origem.filePaths[0]) };
  }));
}
