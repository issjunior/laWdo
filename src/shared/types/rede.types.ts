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
  ultimoDesafio?: DesafioProxyRede;
}

export interface EntradaCredenciaisProxyRede {
  usuario: string;
  senha: string;
}
