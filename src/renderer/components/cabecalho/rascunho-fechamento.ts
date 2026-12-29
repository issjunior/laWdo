import { converterPlaceholdersTextuais, removerFormatacaoPlaceholders } from '@/lib/utils';
import { esquemaFechamentoLaudo, type FechamentoLaudo } from '@shared/configuracoes/apresentacao-laudo';

/** Fechamento em edição: o espaçamento fica como texto até ser validado. */
export interface RascunhoFechamento {
  habilitado: boolean;
  conteudo: string;
  espacamento: string;
}

export function criarRascunhoFechamento(fechamento: FechamentoLaudo, chaves: string[]): RascunhoFechamento {
  return {
    habilitado: fechamento.habilitado,
    conteudo: converterPlaceholdersTextuais(fechamento.conteudo, chaves),
    espacamento: String(fechamento.espacamentoAntesPt),
  };
}

export function lerRascunhoFechamento({ habilitado, conteudo, espacamento }: RascunhoFechamento): FechamentoLaudo {
  const fechamento = esquemaFechamentoLaudo.safeParse({
    habilitado, conteudo, espacamentoAntesPt: espacamento.trim() ? Number(espacamento) : NaN,
  });
  if (!fechamento.success) throw new Error('Informe um espaçamento entre 0 e 300 pontos.');
  return fechamento.data;
}

/** Versão a gravar, sem a formatação visual dos placeholders no editor. */
export function prepararFechamentoParaSalvar(rascunho: RascunhoFechamento): FechamentoLaudo {
  const fechamento = lerRascunhoFechamento(rascunho);
  return { ...fechamento, conteudo: removerFormatacaoPlaceholders(fechamento.conteudo) };
}
