import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import type { RespostaAberturaCroqui, RespostaArquivoCroqui, RespostaCapturaCroqui } from '../../../shared/types/croqui.types.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { croquiCapturaService, urlDoMapa } from '../../services/croqui-captura.service.js';
import { croquiService, ErroCroqui } from '../../services/croqui.service.js';
import { getLogger } from '../../utils/logger.js';

const log = getLogger('exportacao');
const FILTRO_PROJETO = [{ name: 'Projeto de croqui do laWdo', extensions: ['lawcroqui'] }];

/** O renderer nunca envia caminhos: o destino fica associado ao documento aberto em cada janela. */
const projetos = new Map<number, { documentoId: string; caminho: string }>();

function falha(erro: unknown, acao: string): RespostaArquivoCroqui {
  if (erro instanceof ErroCroqui) return { success: false, error: erro.message };
  const codigo = erro instanceof Error && 'code' in erro ? String(erro.code) : '';
  log.error(`Falha ao ${acao} croqui.`, { codigo });
  const motivo = codigo === 'ENOSPC' ? 'Não há espaço em disco.'
    : codigo === 'EACCES' || codigo === 'EPERM' || codigo === 'EBUSY' ? 'O arquivo está em uso ou sem permissão de acesso.'
      : codigo === 'ENOENT' ? 'O arquivo ou a pasta não foi encontrado.' : 'Tente novamente.';
  return { success: false, error: `Não foi possível ${acao} o croqui. ${motivo}` };
}

async function executar<T extends RespostaArquivoCroqui>(
  evento: IpcMainInvokeEvent,
  acao: string,
  operacao: (janela: BrowserWindow) => Promise<T>,
): Promise<T | RespostaArquivoCroqui> {
  try {
    authSessaoService.exigir(evento.sender.id);
  } catch {
    return { success: false, error: 'Faça login novamente para continuar.' };
  }
  try {
    const janela = BrowserWindow.fromWebContents(evento.sender);
    if (!janela) throw new ErroCroqui('A janela do croqui não está disponível.');
    return await operacao(janela);
  } catch (erro: unknown) {
    return falha(erro, acao);
  }
}

async function escolherDestino(janela: BrowserWindow, titulo: string, nome: string, filtros: Electron.FileFilter[]): Promise<string | null> {
  const destino = await dialog.showSaveDialog(janela, { title: titulo, defaultPath: nome, filters: filtros });
  return destino.canceled || !destino.filePath ? null : destino.filePath;
}

export function registerCroquiHandlers(): void {
  ipcMain.handle('croqui:abrirMapa', (evento, provedor: unknown, latitude: unknown, longitude: unknown) => executar(evento, 'abrir o mapa do', async () => {
    const url = urlDoMapa(provedor, latitude, longitude);
    try {
      await shell.openExternal(url);
    } catch {
      // O endereço contém as coordenadas e não vai para o log.
      throw new ErroCroqui('Não foi possível abrir o navegador padrão. Abra o mapa manualmente e importe a imagem.');
    }
    return { success: true };
  }));

  ipcMain.handle('croqui:capturarTela', evento => executar<RespostaCapturaCroqui>(evento, 'capturar a tela para o', async janela => (
    { success: true, telas: await croquiCapturaService.capturar(janela) }
  )));

  ipcMain.handle('croqui:abrir', evento => executar<RespostaAberturaCroqui>(evento, 'abrir', async janela => {
    const selecao = await dialog.showOpenDialog(janela, { title: 'Abrir croqui', properties: ['openFile'], filters: FILTRO_PROJETO });
    const caminho = selecao.filePaths[0];
    if (selecao.canceled || !caminho) return { success: false, canceled: true };
    const documento = await croquiService.ler(caminho);
    projetos.set(evento.sender.id, { documentoId: documento.id, caminho });
    return { success: true, documento, nomeArquivo: path.basename(caminho) };
  }));

  ipcMain.handle('croqui:salvar', (evento, dados: unknown, salvarComo: unknown) => executar(evento, 'salvar', async janela => {
    const documento = croquiService.validar(dados);
    const atual = projetos.get(evento.sender.id);
    const caminho = salvarComo !== true && atual?.documentoId === documento.id
      ? atual.caminho
      : await escolherDestino(janela, 'Salvar croqui', atual?.documentoId === documento.id ? atual.caminho : 'croqui.lawcroqui', FILTRO_PROJETO);
    if (!caminho) return { success: false, canceled: true };
    await croquiService.salvar(caminho, documento);
    projetos.set(evento.sender.id, { documentoId: documento.id, caminho });
    return { success: true, nomeArquivo: path.basename(caminho) };
  }));

  ipcMain.handle('croqui:exportarPng', (evento, dados: unknown, enquadramento: unknown) => executar(evento, 'exportar', async janela => {
    const { imagem } = croquiService.prepararFigura(dados, enquadramento, true);
    const caminho = await escolherDestino(janela, 'Exportar figura', 'croqui.png', [{ name: 'Imagem PNG', extensions: ['png'] }]);
    if (!caminho) return { success: false, canceled: true };
    await croquiService.exportarPng(caminho, imagem);
    return { success: true, nomeArquivo: path.basename(caminho) };
  }));

  ipcMain.handle('croqui:exportarPdf', (evento, dados: unknown, enquadramento: unknown) => executar(evento, 'exportar', async janela => {
    const { imagem, orientacao } = croquiService.prepararFigura(dados, enquadramento);
    const caminho = await escolherDestino(janela, 'Exportar PDF A4', 'croqui.pdf', [{ name: 'PDF', extensions: ['pdf'] }]);
    if (!caminho) return { success: false, canceled: true };
    await croquiService.exportarPdf(caminho, imagem, orientacao);
    return { success: true, nomeArquivo: path.basename(caminho) };
  }));
}
