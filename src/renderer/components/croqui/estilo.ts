import type { EstiloLinhaCroqui, PontaCroqui, TracoCroqui } from '@shared/types/croqui.types';

export const TRACOS: Record<TracoCroqui, string> = {
  cheio: 'Cheio', tracejado: 'Tracejado', pontilhado: 'Pontilhado', 'traco-ponto': 'Traço e ponto',
};
export const PONTAS: Record<PontaCroqui, string> = { nenhuma: 'Nenhuma', seta: 'Seta', bola: 'Bola', traco: 'Traço' };
export const CORES_LINHA: Record<string, string> = {
  '#111827': 'Preto', '#dc2626': 'Vermelho', '#2563eb': 'Azul', '#16a34a': 'Verde', '#f97316': 'Laranja', '#f8fafc': 'Branco',
};

/** Aparência dos objetos salvos sem estilo próprio. */
const PADROES: Record<'cota' | 'seta', Required<EstiloLinhaCroqui>> = {
  cota: { traco: 'cheio', inicio: 'seta', fim: 'seta', espessura: 4, cor: '#111827' },
  seta: { traco: 'cheio', inicio: 'nenhuma', fim: 'seta', espessura: 5, cor: '#111827' },
};

export const estiloResolvido = (tipo: 'cota' | 'seta', estilo?: EstiloLinhaCroqui): Required<EstiloLinhaCroqui> => (
  { ...PADROES[tipo], ...estilo }
);

/** A ferramenta Linha nasce cheia e sem pontas. */
export const ESTILO_LINHA_NOVA: EstiloLinhaCroqui = { fim: 'nenhuma' };

/** Modelos prontos da ferramenta Medições. */
export const MODELOS_MEDICAO: { rotulo: string; estilo?: EstiloLinhaCroqui }[] = [
  { rotulo: 'Setas nas duas pontas' },
  { rotulo: 'Seta em um lado', estilo: { inicio: 'nenhuma' } },
  { rotulo: 'Traços nas pontas', estilo: { inicio: 'traco', fim: 'traco' } },
  { rotulo: 'Tracejada', estilo: { traco: 'tracejado' } },
  { rotulo: 'Sem pontas', estilo: { inicio: 'nenhuma', fim: 'nenhuma' } },
];

export function tracejado(traco: TracoCroqui, espessura: number): number[] | undefined {
  if (traco === 'tracejado') return [espessura * 5, espessura * 3];
  if (traco === 'pontilhado') return [1, espessura * 2.5];
  if (traco === 'traco-ponto') return [espessura * 6, espessura * 3, 1, espessura * 3];
  return undefined;
}
