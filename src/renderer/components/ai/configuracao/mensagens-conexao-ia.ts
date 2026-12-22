export interface MensagemTesteConexaoIa {
  titulo: string;
  mensagem: string;
}

export const obterMensagemErroConexaoIa = (erro: string | undefined, provedor: string): MensagemTesteConexaoIa => {
  const codigo = (erro || '').split(':')[0];
  const mensagens: Record<string, MensagemTesteConexaoIa> = {
    CONFIGURACAO_AUSENTE: {
      titulo: 'Configuração incompleta',
      mensagem: 'Selecione o provedor e o modelo e informe uma chave de API antes de testar.',
    },
    ENTRADA_INVALIDA: {
      titulo: 'Dados inválidos',
      mensagem: 'Os dados do teste não puderam ser validados. Confira o provedor, o modelo e a chave de API.',
    },
    NAO_AUTORIZADO: {
      titulo: 'Chave recusada',
      mensagem: `O ${provedor} recusou a autenticação. Verifique se a chave está completa, ativa, pertence a esse provedor e tem acesso ao modelo selecionado.`,
    },
    MODELO_INDISPONIVEL: {
      titulo: 'Modelo não disponível',
      mensagem: `O ${provedor} não disponibilizou o modelo selecionado para esta chave. Escolha outro modelo ou confira as permissões da sua conta.`,
    },
    SALDO_INSUFICIENTE: {
      titulo: 'Créditos insuficientes',
      mensagem: `A conta do ${provedor} não possui créditos ou faturamento disponível para concluir o teste. Confira o plano e a cobrança no provedor.`,
    },
    LIMITE_REQUISICOES: {
      titulo: 'Limite de uso atingido',
      mensagem: `O ${provedor} bloqueou temporariamente novas solicitações por limite de uso ou frequência. Aguarde e tente novamente ou confira a cota da conta.`,
    },
    DNS_INDISPONIVEL: {
      titulo: 'Endereço do provedor não encontrado',
      mensagem: `O computador não conseguiu localizar o servidor do ${provedor}. Verifique a internet e as configurações de DNS, VPN ou proxy.`,
    },
    REDE_INDISPONIVEL: {
      titulo: 'Rede indisponível',
      mensagem: `O computador está sem rota até o ${provedor}. Confira a conexão com a internet, a VPN e as regras da rede local.`,
    },
    CONEXAO_RECUSADA: {
      titulo: 'Conexão recusada',
      mensagem: `A conexão com o ${provedor} foi recusada. Um firewall, proxy, antivírus ou bloqueio da rede pode estar impedindo o acesso.`,
    },
    CONEXAO_INTERROMPIDA: {
      titulo: 'Conexão interrompida',
      mensagem: `A comunicação com o ${provedor} foi encerrada antes da resposta. Verifique a estabilidade da internet, VPN, proxy ou firewall e tente novamente.`,
    },
    CERTIFICADO_TLS_INVALIDO: {
      titulo: 'Conexão segura bloqueada',
      mensagem: `Não foi possível validar o certificado de segurança do ${provedor}. Confira a data do computador e se proxy, antivírus ou rede corporativa inspeciona conexões HTTPS.`,
    },
    PROXY_AUTENTICACAO: {
      titulo: 'Proxy exige autenticação',
      mensagem: `O proxy da rede não autorizou o acesso ao ${provedor}. Informe as credenciais em Configurações > Proxy da rede ou procure o suporte de TI.`,
    },
    SEM_CONEXAO: {
      titulo: 'Não foi possível acessar o provedor',
      mensagem: `O laWdo não conseguiu iniciar a comunicação com o ${provedor}. Verifique a internet e possíveis bloqueios de proxy, VPN, firewall ou antivírus.`,
    },
    TIMEOUT: {
      titulo: 'Tempo de resposta esgotado',
      mensagem: `O ${provedor} não respondeu dentro do prazo. A conexão pode estar lenta ou instável, ou o serviço pode estar sobrecarregado. Tente novamente.`,
    },
    SOLICITACAO_RECUSADA: {
      titulo: 'Solicitação recusada',
      mensagem: `O ${provedor} considerou a solicitação de teste inválida. Confira a chave e o modelo; se o problema persistir, tente outro modelo.`,
    },
    RESPOSTA_INVALIDA: {
      titulo: 'Resposta inválida',
      mensagem: `O ${provedor} respondeu, mas o conteúdo não pôde ser reconhecido. Tente novamente; se persistir, escolha outro modelo.`,
    },
    PROVEDOR_INDISPONIVEL: {
      titulo: 'Serviço do provedor indisponível',
      mensagem: `O ${provedor} respondeu com uma falha temporária. Aguarde alguns instantes e tente novamente.`,
    },
    OPERACAO_EM_ANDAMENTO: {
      titulo: 'Teste já em andamento',
      mensagem: 'Já existe um teste de conexão em execução. Aguarde a conclusão ou cancele-o antes de tentar novamente.',
    },
  };
  return mensagens[codigo] || {
    titulo: 'Falha não identificada',
    mensagem: `Não foi possível validar a conexão com o ${provedor}. Tente novamente e, se o problema persistir, consulte os logs do aplicativo.`,
  };
};
