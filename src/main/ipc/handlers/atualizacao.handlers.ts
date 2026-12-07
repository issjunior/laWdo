import { app, BrowserWindow, clipboard, ipcMain, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { EMAIL_CONTATO_LAWDO } from '../../../shared/contato.js';
import { atualizacaoService, normalizarFalhaAtualizacao } from '../../services/atualizacao.service.js';
import type { AcaoAtualizacao, AutorizacaoReinicioAtualizacao, EtapaFalhaAtualizacao } from '../../../shared/atualizacao/atualizacao.types.js';

function respostaErro(erro: unknown, etapa: EtapaFalhaAtualizacao = 'operacao', acaoSugerida?: AcaoAtualizacao) {
  return { success: false, data: atualizacaoService.obterEstado(), falha: normalizarFalhaAtualizacao(erro, etapa, acaoSugerida) };
}

const autorizacoesPendentes = new Map<string, { webContentsId: number; resolver: (resposta: AutorizacaoReinicioAtualizacao) => void }>();

function solicitarAutorizacaoReinicio(webContents: WebContents): Promise<void> {
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const temporizador = setTimeout(() => {
      autorizacoesPendentes.delete(id);
      reject(new Error('A confirmação de fechamento seguro expirou.'));
    }, 15_000);
    autorizacoesPendentes.set(id, {
      webContentsId: webContents.id,
      resolver: resposta => {
        clearTimeout(temporizador);
        autorizacoesPendentes.delete(id);
        if (resposta.autorizado) resolve();
        else reject(new Error(resposta.impedimentos.join(' ') || 'Existem alterações não salvas. Salve ou descarte-as antes de atualizar.'));
      },
    });
    webContents.send('atualizacao:solicitar-reinicio', id);
  });
}

// O texto é montado aqui para o renderer não escrever conteúdo livre na área de transferência.
function montarDetalhesFalha(entrada: unknown): string | null {
  if (typeof entrada !== 'object' || entrada === null) return null;
  const { codigo, etapa, ocorridoEm, detalheTecnico } = entrada as Record<string, unknown>;
  if (typeof codigo !== 'string' || !/^[A-Z_]{1,40}$/.test(codigo)) return null;
  if (typeof etapa !== 'string' || !/^[a-z_]{1,40}$/.test(etapa)) return null;
  if (typeof ocorridoEm !== 'string' || Number.isNaN(Date.parse(ocorridoEm))) return null;
  if (typeof detalheTecnico !== 'string' || detalheTecnico.length > 500) return null;
  return [
    `Código: ${codigo}`,
    `Etapa: ${etapa}`,
    `Ocorrido em: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(ocorridoEm))}`,
    `Versão do laWdo: v${app.getVersion()}`,
    `Detalhe técnico: ${detalheTecnico}`,
    'Anexe os logs locais pelo canal autorizado, sem incluir dados de REPs, laudos, credenciais ou chaves.',
    `Desenvolvedor: ${EMAIL_CONTATO_LAWDO}`,
    'Projeto: https://github.com/issjunior/laWdo',
  ].join('\n');
}

export function registerAtualizacaoHandlers(): void {
  atualizacaoService.onProgresso(progresso => {
    for (const janela of BrowserWindow.getAllWindows()) {
      if (!janela.isDestroyed()) janela.webContents.send('atualizacao:progresso', progresso);
    }
  });
  atualizacaoService.onEstado(estado => {
    for (const janela of BrowserWindow.getAllWindows()) {
      if (!janela.isDestroyed()) janela.webContents.send('atualizacao:estado-alterado', estado);
    }
  });
  ipcMain.handle('atualizacao:estado', () => ({ success: true, data: atualizacaoService.obterEstado() }));
  ipcMain.handle('atualizacao:verificar', async () => {
    try { const data = await atualizacaoService.verificar(true); return data.falha ? { success: false, data, falha: data.falha } : { success: true, data }; } catch (erro) { return respostaErro(erro, 'verificacao', 'verificar'); }
  });
  ipcMain.handle('atualizacao:baixar', async () => {
    try { const data = await atualizacaoService.baixar(); return data.falha ? { success: false, data, falha: data.falha } : { success: true, data }; } catch (erro) { return respostaErro(erro, 'download', 'baixar'); }
  });
  ipcMain.handle('atualizacao:adiar', () => {
    try { return { success: true, data: atualizacaoService.adiar() }; } catch (erro) { return respostaErro(erro); }
  });
  ipcMain.handle('atualizacao:instalar-agora', async evento => {
    try {
      const data = await atualizacaoService.instalarAgora(() => solicitarAutorizacaoReinicio(evento.sender));
      return data.falha ? { success: false, data, falha: data.falha } : { success: true, data };
    } catch (erro) { return respostaErro(erro, 'instalacao', 'instalar'); }
  });
  ipcMain.handle('atualizacao:agendar', () => {
    try { return { success: true, data: atualizacaoService.agendarParaProximaInicializacao() }; } catch (erro) { return respostaErro(erro); }
  });
  ipcMain.handle('atualizacao:mostrar-pacote', () => {
    try { return { success: atualizacaoService.mostrarPacoteBaixado() }; } catch (erro) { return respostaErro(erro, 'instalacao', 'instalar'); }
  });
  ipcMain.handle('atualizacao:copiar-detalhes', async (_evento, falha: unknown) => {
    const detalhes = montarDetalhesFalha(falha);
    if (!detalhes) return { success: false };
    try {
      await clipboard.writeText(detalhes);
      return { success: true };
    } catch { return { success: false }; }
  });
  ipcMain.handle('atualizacao:responder-reinicio', (evento, id: unknown, resposta: unknown) => {
    if (typeof id !== 'string' || typeof resposta !== 'object' || resposta === null || Array.isArray(resposta)) return { success: false };
    const valor = resposta as Record<string, unknown>;
    if (typeof valor.autorizado !== 'boolean' || !Array.isArray(valor.impedimentos) || valor.impedimentos.some(item => typeof item !== 'string')) return { success: false };
    const pendencia = autorizacoesPendentes.get(id);
    if (!pendencia || pendencia.webContentsId !== evento.sender.id) return { success: false };
    pendencia.resolver({ autorizado: valor.autorizado, impedimentos: valor.impedimentos });
    return { success: true };
  });
}
