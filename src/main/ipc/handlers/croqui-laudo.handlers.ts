import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { RespostaCroquiLaudo } from '../../../shared/types/croqui.types.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { croquiLaudoService } from '../../services/croqui-laudo.service.js';
import { ErroCroqui } from '../../services/croqui.service.js';
import { getLogger } from '../../utils/logger.js';

const log = getLogger('laudo');

async function executar<T>(evento: IpcMainInvokeEvent, acao: string, operacao: () => Promise<T>): Promise<RespostaCroquiLaudo<T>> {
  try {
    authSessaoService.exigir(evento.sender.id);
  } catch {
    return { success: false, error: 'Faça login novamente para continuar.' };
  }
  try {
    return { success: true, data: await operacao() };
  } catch (erro: unknown) {
    if (erro instanceof ErroCroqui) return { success: false, error: erro.message };
    // O conteúdo do croqui é dado pericial e não vai para o log.
    log.error(`Falha ao ${acao} croqui do laudo.`, { codigo: erro instanceof Error && 'code' in erro ? String(erro.code) : '' });
    return { success: false, error: `Não foi possível ${acao} o croqui. Tente novamente.` };
  }
}

export function registerCroquiLaudoHandlers(): void {
  ipcMain.handle('croqui-laudo:listar', (evento, laudoId: unknown) =>
    executar(evento, 'listar', () => croquiLaudoService.listar(laudoId)));
  ipcMain.handle('croqui-laudo:obter', (evento, laudoId: unknown, croquiId: unknown) =>
    executar(evento, 'abrir', () => croquiLaudoService.obter(laudoId, croquiId)));
  ipcMain.handle('croqui-laudo:criar', (evento, laudoId: unknown, nome: unknown, documento: unknown) =>
    executar(evento, 'criar', () => croquiLaudoService.criar(laudoId, nome, documento)));
  ipcMain.handle('croqui-laudo:salvar', (evento, laudoId: unknown, croquiId: unknown, revisao: unknown, nome: unknown, documento: unknown) =>
    executar(evento, 'salvar', () => croquiLaudoService.salvar(laudoId, croquiId, revisao, nome, documento)));
  ipcMain.handle('croqui-laudo:excluir', (evento, laudoId: unknown, croquiId: unknown) =>
    executar(evento, 'excluir', () => croquiLaudoService.excluir(laudoId, croquiId)));
  ipcMain.handle('croqui-laudo:registrarFigura', (evento, laudoId: unknown, croquiId: unknown, imagemId: unknown, revisao: unknown) =>
    executar(evento, 'vincular', () => croquiLaudoService.registrarFigura(laudoId, croquiId, imagemId, revisao)));
}
