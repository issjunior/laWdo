export interface DesafioProxyRede {
  esquema: string;
  host: string;
  porta: number;
  realm: string;
  registradoEm: string;
}

export interface EstadoProxyRede {
  credenciaisConfiguradas: boolean;
  credenciaisRecusadas: boolean;
  usuario?: string;
  protegida: boolean;
  ultimoDesafio?: DesafioProxyRede;
}

export interface EntradaCredenciaisProxyRede {
  usuario: string;
  senha: string;
}

export const ROTA_PROXY_REDE = '/proxy-rede';
export const CANAL_PROXY_AUTENTICACAO_NECESSARIA = 'rede:proxy-autenticacao-necessaria';
export const MENSAGEM_PROXY_AUTENTICACAO = 'O proxy da rede exige autenticação. Informe as credenciais em Configurações > Proxy da rede ou procure o suporte de TI.';

export type MotivoFalhaProxyRede = 'sem_credenciais' | 'credenciais_recusadas';

export interface AvisoProxyRede {
  motivo: MotivoFalhaProxyRede;
  esquema?: string;
  host?: string;
  porta?: number;
}
