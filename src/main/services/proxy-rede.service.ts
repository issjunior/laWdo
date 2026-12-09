import { BrowserWindow } from 'electron';
import { configuracaoService } from './configuracao.service.js';
import { safeStorageService } from './safe-storage.service.js';
import { definirProvedorProxy, esquecerAutenticacaoProxy, obterEstadoDesafioProxy, redefinirDesafioProxy } from '../utils/rede-externa.js';
import type { CredenciaisProxy } from '../utils/rede-externa.js';
import { getLogger } from '../utils/logger.js';
import { CANAL_PROXY_AUTENTICACAO_NECESSARIA } from '../../shared/types/rede.types.js';
import type { AvisoProxyRede, EstadoProxyRede } from '../../shared/types/rede.types.js';

const CHAVE_USUARIO = 'proxy_usuario';
const CHAVE_SENHA = 'proxy_senha';
const log = getLogger('rede');
const INTERVALO_AVISO_MS = 60_000;
// Requisições simultâneas falham juntas; um aviso por motivo a cada intervalo é suficiente.
const ultimoAviso = new Map<AvisoProxyRede['motivo'], number>();

function notificarAutenticacaoNecessaria(aviso: AvisoProxyRede): void {
  const agora = Date.now();
  if (agora - (ultimoAviso.get(aviso.motivo) ?? 0) < INTERVALO_AVISO_MS) return;
  ultimoAviso.set(aviso.motivo, agora);
  for (const janela of BrowserWindow.getAllWindows()) {
    if (!janela.webContents.isDestroyed()) janela.webContents.send(CANAL_PROXY_AUTENTICACAO_NECESSARIA, aviso);
  }
}

async function reiniciarEstadoProxy(): Promise<void> {
  redefinirDesafioProxy();
  ultimoAviso.clear();
  try {
    await esquecerAutenticacaoProxy();
  } catch (erro) {
    log.warn('Não foi possível descartar a autenticação do proxy em memória', { mensagem: erro instanceof Error ? erro.message : 'Erro inesperado' });
  }
}

class ProxyRedeService {
  async obterEstado(): Promise<EstadoProxyRede> {
    const credenciais = await this.obterCredenciais();
    const { credenciaisRecusadas, desafio } = obterEstadoDesafioProxy();
    return {
      credenciaisConfiguradas: credenciais !== null,
      credenciaisRecusadas,
      usuario: credenciais?.usuario,
      protegida: safeStorageService.isSecurelyAvailable(),
      ultimoDesafio: desafio,
    };
  }

  async obterCredenciais(): Promise<CredenciaisProxy | null> {
    const [usuario, senha] = await Promise.all([configuracaoService.obter(CHAVE_USUARIO), configuracaoService.obter(CHAVE_SENHA)]);
    if (!usuario || !senha) return null;
    return { usuario, senha };
  }

  // Senha vazia mantém a guardada, desde que o usuário seja o mesmo.
  async salvarCredenciais(usuario: string, senhaInformada: string): Promise<void> {
    let senha = senhaInformada;
    if (!senha) {
      const salvas = await this.obterCredenciais();
      if (salvas?.usuario !== usuario) throw new Error('Informe a senha do proxy.');
      senha = salvas.senha;
    }
    await configuracaoService.salvar(CHAVE_USUARIO, usuario, 'senha', 'Usuário do proxy da rede');
    await configuracaoService.salvar(CHAVE_SENHA, senha, 'senha', 'Senha do proxy da rede');
    await reiniciarEstadoProxy();
    log.info('Credenciais do proxy salvas');
  }

  async removerCredenciais(): Promise<void> {
    await configuracaoService.excluirCredenciaisProxy();
    await reiniciarEstadoProxy();
    log.info('Credenciais do proxy removidas');
  }
}

export const proxyRedeService = new ProxyRedeService();

definirProvedorProxy({
  obterCredenciais: () => proxyRedeService.obterCredenciais(),
  aoRegistrarDesafio: desafio => log.info('Proxy solicitou autenticação', { esquema: desafio.esquema, host: desafio.host, porta: desafio.porta }),
  aoRecusarCredenciais: () => log.warn('Proxy recusou as credenciais informadas'),
  aoFalharAutenticacao: (motivo, desafio) => notificarAutenticacaoNecessaria({ motivo, esquema: desafio?.esquema, host: desafio?.host, porta: desafio?.porta }),
});
