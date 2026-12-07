import { ipcMain } from 'electron';
import { logError } from '../../utils/logger.js';
import { atualizacaoService } from '../../services/atualizacao.service.js';
import { authSessaoService } from '../../services/auth-sessao.service.js';
import { proxyRedeService } from '../../services/proxy-rede.service.js';
import type { EntradaCredenciaisProxyRede } from '../../../shared/types/rede.types.js';

const TAMANHO_MAXIMO_USUARIO = 256;
const TAMANHO_MAXIMO_SENHA = 1024;

function normalizarCredenciaisProxy(entrada: unknown): EntradaCredenciaisProxyRede | null {
  if (typeof entrada !== 'object' || entrada === null) return null;
  const { usuario, senha } = entrada as Record<string, unknown>;
  if (typeof usuario !== 'string' || typeof senha !== 'string') return null;
  const usuarioNormalizado = usuario.trim();
  if (!usuarioNormalizado || usuarioNormalizado.length > TAMANHO_MAXIMO_USUARIO) return null;
  if (!senha || senha.length > TAMANHO_MAXIMO_SENHA) return null;
  return { usuario: usuarioNormalizado, senha };
}

// Em segundo plano: a resposta ao formulário não espera o servidor de atualizações.
function reverificarAtualizacao(): void {
  void atualizacaoService.reverificarAposMudancaDeRede()
    .catch(error => logError('Erro ao reverificar atualizações após mudança no proxy', { error }));
}

export const registerRedeHandlers = (): void => {
  ipcMain.handle('rede:estado-proxy', async event => {
    try {
      authSessaoService.exigir(event.sender.id);
      return { success: true, data: await proxyRedeService.obterEstado() };
    } catch (error) {
      logError('Erro ao obter estado do proxy', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('rede:salvar-credenciais-proxy', async (event, entrada: unknown) => {
    try {
      authSessaoService.exigir(event.sender.id);
      const credenciais = normalizarCredenciaisProxy(entrada);
      if (!credenciais) return { success: false, error: 'Informe usuário e senha do proxy.' };
      await proxyRedeService.salvarCredenciais(credenciais.usuario, credenciais.senha);
      reverificarAtualizacao();
      return { success: true, data: await proxyRedeService.obterEstado() };
    } catch (error) {
      logError('Erro ao salvar credenciais do proxy', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });

  ipcMain.handle('rede:remover-credenciais-proxy', async event => {
    try {
      authSessaoService.exigir(event.sender.id);
      await proxyRedeService.removerCredenciais();
      reverificarAtualizacao();
      return { success: true, data: await proxyRedeService.obterEstado() };
    } catch (error) {
      logError('Erro ao remover credenciais do proxy', { error });
      return { success: false, error: error instanceof Error ? error.message : 'Erro desconhecido' };
    }
  });
};
