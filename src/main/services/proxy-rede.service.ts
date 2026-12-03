import { configuracaoService } from './configuracao.service.js';
import { definirProvedorProxy, obterEstadoDesafioProxy, redefinirDesafioProxy } from '../utils/rede-externa.js';
import type { CredenciaisProxy } from '../utils/rede-externa.js';
import { getLogger } from '../utils/logger.js';
import type { EstadoProxyRede } from '../../shared/types/rede.types.js';

const CHAVE_USUARIO = 'proxy_usuario';
const CHAVE_SENHA = 'proxy_senha';
const log = getLogger('rede');

class ProxyRedeService {
  async obterEstado(): Promise<EstadoProxyRede> {
    const credenciais = await this.obterCredenciais();
    const { credenciaisRecusadas, desafio } = obterEstadoDesafioProxy();
    return { credenciaisConfiguradas: credenciais !== null, credenciaisRecusadas, ultimoDesafio: desafio };
  }

  async obterCredenciais(): Promise<CredenciaisProxy | null> {
    const [usuario, senha] = await Promise.all([configuracaoService.obter(CHAVE_USUARIO), configuracaoService.obter(CHAVE_SENHA)]);
    if (!usuario || !senha) return null;
    return { usuario, senha };
  }

  async salvarCredenciais(usuario: string, senha: string): Promise<void> {
    await configuracaoService.salvar(CHAVE_USUARIO, usuario, 'senha', 'Usuário do proxy da rede');
    await configuracaoService.salvar(CHAVE_SENHA, senha, 'senha', 'Senha do proxy da rede');
    redefinirDesafioProxy();
    log.info('Credenciais do proxy salvas');
  }

  async removerCredenciais(): Promise<void> {
    await configuracaoService.excluirCredenciaisProxy();
    redefinirDesafioProxy();
    log.info('Credenciais do proxy removidas');
  }
}

export const proxyRedeService = new ProxyRedeService();

definirProvedorProxy({
  obterCredenciais: () => proxyRedeService.obterCredenciais(),
  aoRegistrarDesafio: desafio => log.info('Proxy solicitou autenticação', { esquema: desafio.esquema, host: desafio.host, porta: desafio.porta }),
  aoRecusarCredenciais: () => log.warn('Proxy recusou as credenciais informadas'),
});
