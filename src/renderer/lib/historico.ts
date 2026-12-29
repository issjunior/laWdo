const LIMITE_HISTORICO = 100;

export interface Historico<T> {
  passado: T[];
  presente: T;
  futuro: T[];
  /** Edições seguidas com a mesma chave (digitação em um campo, arraste) formam uma única operação. */
  chave: string | null;
}

export function iniciarHistorico<T>(presente: T): Historico<T> {
  return { passado: [], presente, futuro: [], chave: null };
}

export function registrar<T>(historico: Historico<T>, valor: T, chave: string | null = null): Historico<T> {
  if (valor === historico.presente) return historico;
  if (chave && chave === historico.chave) return { ...historico, presente: valor, futuro: [] };
  return { passado: [...historico.passado, historico.presente].slice(-LIMITE_HISTORICO), presente: valor, futuro: [], chave };
}

export function desfazer<T>(historico: Historico<T>): Historico<T> {
  const anterior = historico.passado.at(-1);
  if (anterior === undefined) return historico;
  return { passado: historico.passado.slice(0, -1), presente: anterior, futuro: [historico.presente, ...historico.futuro], chave: null };
}

export function refazer<T>(historico: Historico<T>): Historico<T> {
  const [proximo, ...futuro] = historico.futuro;
  if (proximo === undefined) return historico;
  return { passado: [...historico.passado, historico.presente], presente: proximo, futuro, chave: null };
}
