import { deveMascararConteudoIa, interpretarPrivacidadeIa, type LimiteUsoIa } from '@shared/types/ia.types';
import { MENSAGEM_PROXY_AUTENTICACAO } from '@shared/types/rede.types';

export const obterMensagemErroIa = (erro: unknown): string => {
  const valor = typeof erro === 'string'
    ? erro
    : erro instanceof Error ? erro.message : '';
  const codigo = valor.split(':')[0];
  const mensagens: Record<string, string> = {
    CONFIGURACAO_AUSENTE: 'Configure o provedor, o modelo e a chave de API em Modelos de IA antes de tentar novamente.',
    NAO_AUTORIZADO: 'A chave de API foi recusada pelo provedor. Revise a configuração em Modelos de IA.',
    MODELO_INDISPONIVEL: 'O modelo selecionado não está disponível para a chave de API configurada.',
    ENTRADA_INVALIDA: 'O provedor recusou esta solicitação. Tente reduzir o escopo ou selecionar outro modelo.',
    LIMITE_EXCEDIDO: 'O conteúdo selecionado excede o limite do modelo. Reduza o escopo e tente novamente.',
    SEM_CONEXAO: 'Não foi possível conectar ao provedor de IA. Verifique sua conexão e tente novamente.',
    DNS_INDISPONIVEL: 'O endereço do provedor de IA não foi encontrado. Verifique a internet, o DNS, a VPN ou o proxy e tente novamente.',
    REDE_INDISPONIVEL: 'O computador está sem rota até o provedor de IA. Verifique a conexão e tente novamente.',
    CONEXAO_RECUSADA: 'A conexão com o provedor de IA foi recusada ou bloqueada. Verifique o proxy, o firewall ou um bloqueio da rede.',
    CONEXAO_INTERROMPIDA: 'A comunicação com o provedor de IA foi interrompida antes da resposta. Tente novamente.',
    CERTIFICADO_TLS_INVALIDO: 'Não foi possível validar o certificado de segurança do provedor de IA. Confira a data do computador e a inspeção HTTPS da rede.',
    PROXY_AUTENTICACAO: MENSAGEM_PROXY_AUTENTICACAO,
    LIMITE_REQUISICOES: 'O provedor respondeu HTTP 429. Verifique o aviso para os detalhes informados.',
    TIMEOUT: 'A IA demorou mais que o esperado para responder. Tente novamente ou reduza o escopo.',
    PROVEDOR_INDISPONIVEL: 'O provedor de IA está temporariamente indisponível. Tente novamente em alguns instantes.',
    RESPOSTA_INVALIDA: 'A IA respondeu em um formato inesperado mesmo após uma tentativa de correção. Tente novamente; se persistir, selecione outro modelo.',
    FORMATO_IMAGEM_NAO_SUPORTADO: 'O formato da imagem não é suportado pelo modelo selecionado.',
    IMAGEM_MUITO_GRANDE: 'A imagem selecionada excede o limite aceito pelo provedor de IA.',
    IMAGEM_PROTEGIDA: 'A geração de legenda exige o modo Conteúdo integral em Modelos de IA.',
    IMAGEM_NAO_VINCULADA: 'A imagem ainda não foi vinculada ao armazenamento do laudo. Atualize as figuras e tente novamente.',
    IMAGEM_DE_OUTRO_LAUDO: 'A imagem selecionada pertence a outro laudo.',
    RESPOSTA_VAZIA: 'A IA não retornou uma legenda para a imagem selecionada.',
    FIGURA_ILEGIVEL: 'Não foi possível ler uma das figuras. Nada foi enviado.',
    FIGURAS_CONTEXTO_GRANDE: 'O texto deste contexto precisa ser dividido em partes e não comporta figuras. Escolha um contexto menor ou envie sem as figuras.',
    REQUISICAO_GRANDE: 'A solicitação excede o tamanho aceito pelo provedor. Reduza a quantidade de figuras, a qualidade da imagem ou o contexto.',
    CANCELADO: 'A operação foi cancelada. O conteúdo do laudo não foi alterado.',
    OPERACAO_EM_ANDAMENTO: 'Já existe uma operação de IA em andamento. Aguarde sua conclusão ou cancele-a antes de iniciar outra.',
    SESSAO_AUSENTE: 'Sua sessão não está mais ativa. Faça login novamente para usar a IA.',
    PRIVACIDADE_INDISPONIVEL: 'Não foi possível confirmar a opção de privacidade, e nada foi enviado. Tente novamente.',
    PRIVACIDADE_INVALIDA: 'A preferência de privacidade salva está corrompida, e nada foi enviado. Salve-a novamente em Modelos de IA.',
    PROTECAO_NAO_APLICADA: 'A proteção do conteúdo não pôde ser aplicada, e nada foi enviado. Tente novamente.',
    CONFIRMACAO_NECESSARIA: 'Revise e confirme o plano antes de iniciar o processamento.',
    PLANO_ALTERADO: 'O texto ou as configurações mudaram após o planejamento. Gere a solicitação novamente.',
    RETOMADA_INDISPONIVEL: 'Os resultados intermediários não estão mais disponíveis. Inicie novamente o processamento.',
    RETOMADA_INVALIDA: 'O texto ou as configurações mudaram. Por segurança, o processamento deve ser iniciado novamente.',
    ERRO_INTERNO: 'Ocorreu uma falha interna ao processar a solicitação. Tente novamente.',
  };
  return mensagens[codigo] || 'Não foi possível concluir a solicitação de IA. Tente novamente.';
};

export const obterAvisoLimiteIa = (limite: LimiteUsoIa | undefined): { mensagem: string; tentarNovamenteEm?: number } => {
  const provedor = limite?.provedor === 'gemini' ? 'O Gemini' : limite?.provedor === 'groq' ? 'O Groq' : 'O provedor';
  const descricoes: Record<LimiteUsoIa['categoria'], string> = {
    requisicoes: 'informou que o limite de requisições foi atingido.',
    tokens: 'informou que o limite de tokens foi atingido.',
    diario: 'informou que a cota diária foi atingida.',
    gasto: 'informou que o limite de uso financeiro foi atingido.',
    desconhecido: 'respondeu HTTP 429, sem detalhes suficientes para identificar a causa.',
  };
  return {
    mensagem: `${provedor} ${descricoes[limite?.categoria ?? 'desconhecido']}`,
    ...(limite?.tentarNovamenteEm !== undefined ? { tentarNovamenteEm: limite.tentarNovamenteEm } : {}),
  };
};

export const obterMascaramentoIa = async (): Promise<boolean> => {
  const resposta = await window.ipcAPI.configuracao.obter('privacidade_ia');
  const valor = resposta.success && typeof resposta.data === 'string' ? resposta.data : null;
  return deveMascararConteudoIa(interpretarPrivacidadeIa(valor));
};

export const obterMensagemFalhaPrivacidadeIa = (erro: unknown): string => obterMensagemErroIa(
  erro instanceof Error && erro.message === 'PRIVACIDADE_INVALIDA' ? erro : 'PRIVACIDADE_INDISPONIVEL',
);
