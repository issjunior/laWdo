import { obterFormasPerito, type FormaTratamentoLaudo } from '../utils/perito-tratamento.js';

export interface DadosPerito {
  nome?: string | null;
  cargo?: string | null;
  forma_tratamento?: FormaTratamentoLaudo;
  lotacao?: string | null;
  matricula?: string | null;
  especialidade?: string | null;
}

/** Chaves do perito, para o mapa de placeholders e para o retrato gravado no laudo. */
export function montarBlocoPerito(perito: DadosPerito | null | undefined): Record<string, string> {
  return {
    perito_nome: perito?.nome || '',
    perito_especialidade: perito?.especialidade || '',
    ...obterFormasPerito(perito?.cargo, perito?.forma_tratamento),
    perito_lotacao: perito?.lotacao || '',
    perito_matricula: perito?.matricula || '',
  };
}
