/** Pergunta oferecida no campo vazio: a proposta pela IA na última resposta ou uma local, por seção. */
import type { ChatMessage } from './tipos-conversa';

const PERGUNTAS_DOCUMENTO = [
  'Há informações conflitantes entre as seções do laudo?',
  'A conclusão está sustentada pelos exames descritos?',
  'Que informações parecem faltar no laudo?',
];

const PERGUNTAS_SECAO: Array<[RegExp, string[]]> = [
  [/preambulo|introducao/, ['Os dados de identificação estão completos neste trecho?']],
  [/historico/, ['O histórico apresenta datas, locais e fatos sem contradição?']],
  [/objetivo|finalidade/, ['O objetivo da perícia está claro e bem delimitado?']],
  [/conclus/, ['A conclusão está redigida sem ambiguidades?']],
  [/quesito|resposta/, ['Todos os quesitos desta seção têm resposta?']],
  [/exame|material|veiculo|arma|cartucho|estojo|local|vestigio|constata/, ['Quais medidas e constatações estão descritas nesta seção?']],
];

const PERGUNTAS_GERAIS = [
  'Há lacunas ou informações contraditórias nesta seção?',
  'O que pode ficar mais claro nesta seção?',
];

const normalizar = (texto: string) => (
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
);

export function sugerirPergunta(contexto: { rotulo: string; documento: boolean }, mensagens: ChatMessage[]): string | null {
  const jaFeitas = new Set(mensagens.filter(item => item.role === 'user').map(item => normalizar(item.content)));
  const ultimaResposta = mensagens.filter(item => item.role === 'assistant' && item.estadoConsulta).at(-1);
  const daIa = ultimaResposta?.contexto?.rotulo === contexto.rotulo ? ultimaResposta.proximaPergunta : undefined;
  // O rótulo traz o caminho da seção; só o título dela define o assunto.
  const titulo = normalizar(contexto.rotulo.split(' › ').at(-1) ?? '');
  const locais = contexto.documento
    ? PERGUNTAS_DOCUMENTO
    : [...(PERGUNTAS_SECAO.find(([padrao]) => padrao.test(titulo))?.[1] ?? []), ...PERGUNTAS_GERAIS];
  return [daIa, ...locais].find(pergunta => pergunta && !jaFeitas.has(normalizar(pergunta))) ?? null;
}
