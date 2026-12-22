import { obterAvisoLimiteIa, obterMensagemErroIa } from '@/features/ia/mensagens-ia';
import type { LimiteUsoIa } from '@shared/types/ia.types';

const MENSAGENS: Readonly<Record<string, string>> = {
  MICROFONE_NEGADO: 'O acesso ao microfone foi negado. No Windows, abra Configurações > Privacidade e segurança > Microfone e permita o acesso aos aplicativos de área de trabalho.',
  MICROFONE_AUSENTE: 'Nenhum microfone foi encontrado. Conecte um microfone e tente novamente.',
  MICROFONE_OCUPADO: 'Não foi possível usar o microfone. Feche o programa que o esteja usando e tente novamente.',
  GRAVACAO_INDISPONIVEL: 'Não foi possível iniciar a gravação neste computador.',
  SEM_FALA: 'Nenhuma fala foi detectada, e nada foi enviado. Confira o microfone e grave novamente.',
  AUDIO_INVALIDO: 'Não foi possível preparar o áudio gravado. Grave novamente.',
  RESPOSTA_VAZIA: 'O provedor não identificou fala na gravação. Tente novamente ou grave de novo.',
  RESPOSTA_INVALIDA: 'O provedor não devolveu a transcrição no formato esperado. Tente novamente.',
  ENTRADA_INVALIDA: 'O provedor recusou o áudio. Tente novamente ou escolha outro modelo.',
  REQUISICAO_GRANDE: 'O áudio excede o tamanho aceito pelo provedor. Grave um trecho menor.',
  MODELO_INCOMPATIVEL: 'O modelo escolhido não aceita áudio.',
  TIMEOUT: 'A transcrição demorou mais que o esperado. Tente novamente.',
};

export function obterMensagemDitado(erro: unknown, limite?: LimiteUsoIa): string {
  const codigo = (erro instanceof Error ? erro.message : '').split(':')[0];
  if (codigo === 'LIMITE_REQUISICOES') {
    const aviso = obterAvisoLimiteIa(limite);
    if (!aviso.tentarNovamenteEm) return aviso.mensagem;
    const horario = new Date(aviso.tentarNovamenteEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `${aviso.mensagem} Tente novamente após ${horario}.`;
  }
  return MENSAGENS[codigo] ?? obterMensagemErroIa(erro);
}
