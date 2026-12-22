import type { DocumentoCroqui } from '@shared/types/croqui.types';

const LIMITE_HISTORICO = 100;

export interface HistoricoCroqui {
  passado: DocumentoCroqui[];
  presente: DocumentoCroqui;
  futuro: DocumentoCroqui[];
  /** Edições seguidas com a mesma chave (digitação em um campo) formam uma única operação. */
  chave: string | null;
}

export function iniciarHistorico(presente: DocumentoCroqui): HistoricoCroqui {
  return { passado: [], presente, futuro: [], chave: null };
}

export function registrar(historico: HistoricoCroqui, documento: DocumentoCroqui, chave: string | null = null): HistoricoCroqui {
  if (documento === historico.presente) return historico;
  if (chave && chave === historico.chave) return { ...historico, presente: documento, futuro: [] };
  return { passado: [...historico.passado, historico.presente].slice(-LIMITE_HISTORICO), presente: documento, futuro: [], chave };
}

export function desfazer(historico: HistoricoCroqui): HistoricoCroqui {
  const anterior = historico.passado.at(-1);
  if (!anterior) return historico;
  return { passado: historico.passado.slice(0, -1), presente: anterior, futuro: [historico.presente, ...historico.futuro], chave: null };
}

export function refazer(historico: HistoricoCroqui): HistoricoCroqui {
  const [proximo, ...futuro] = historico.futuro;
  if (!proximo) return historico;
  return { passado: [...historico.passado, historico.presente], presente: proximo, futuro, chave: null };
}
