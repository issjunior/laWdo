import type { AcaoIa, AcaoPainelIa, MensagemPainelIa } from '@shared/types/ia.types';

export interface ChatMessage extends MensagemPainelIa {
  alvo?: { id: string; conteudo: string; tipo: 'selecao' };
  conteudoProposto?: string;
  permiteReenvio?: boolean;
  /** Ocorrência descrita, para inserir o texto abaixo dela. */
  figura?: { imagemId: string; ocorrenciaId: string | null };
  /** A resposta foi obtida com os dados protegidos. */
  protegido?: boolean;
}

export const rotulosAcaoIa: Record<AcaoPainelIa, string> = {
  ortografia: 'Ortografia',
  tecnico_pericial: 'Técnico-pericial',
  reescrever: 'Reescrever seleção',
  clareza: 'Clareza',
  resumir: 'Resumir',
  expandir: 'Expandir',
  inserir: 'Inserir',
  descrever_imagem: 'Descrever imagem',
};

export const ATALHOS_REESCRITA: AcaoIa[] = ['ortografia', 'tecnico_pericial', 'clareza', 'resumir', 'expandir'];
