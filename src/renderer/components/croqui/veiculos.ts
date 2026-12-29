import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type {
  ElementoCroqui, ObjetoCroqui, PosicaoVeiculoCroqui, TipoElementoCroqui, VistaVeiculoCroqui,
} from '@shared/types/croqui.types';

export const VISTAS: Record<VistaVeiculoCroqui, string> = {
  cima: 'De cima', 'tombado-direita': 'Tombado à direita', 'tombado-esquerda': 'Tombado à esquerda',
};
export const POSICOES: Record<PosicaoVeiculoCroqui, string> = { anterior: 'Anterior', impacto: 'Impacto', repouso: 'Repouso' };

/** Altura do perfil lateral, como fração do comprimento. */
const ALTURA_LATERAL: Partial<Record<TipoElementoCroqui, number>> = {
  automovel: 0.34, caminhonete: 0.37, van: 0.44, motocicleta: 0.56, bicicleta: 0.58, patinete: 0.9,
  onibus: 0.27, caminhao: 0.34, carreta: 0.22, viatura: 0.34, ambulancia: 0.44,
};

/** Só oferece o tombamento a quem tem desenho de lado. */
export const temVistaLateral = (tipo: TipoElementoCroqui) => tipo in ALTURA_LATERAL;

export const ehVeiculo = (elemento: ElementoCroqui) => ELEMENTOS_CROQUI[elemento.tipo].grupo === 'veiculo';

/** A largura desenhada passa a ser a altura do perfil, e volta na vista de cima. */
export function trocarVista(elemento: ElementoCroqui, vista: VistaVeiculoCroqui): ElementoCroqui {
  const definicao = ELEMENTOS_CROQUI[elemento.tipo];
  const deLado = (valor: VistaVeiculoCroqui) => valor !== 'cima';
  const atual = elemento.vista ?? 'cima';
  const proporcao = deLado(vista) ? ALTURA_LATERAL[elemento.tipo] ?? 0.4 : definicao.largura / definicao.comprimento;
  const largura = deLado(atual) === deLado(vista)
    ? elemento.largura
    : Math.min(10_000, Math.max(10, elemento.comprimento * proporcao));
  const resultado: ElementoCroqui = { ...elemento, largura, vista };
  if (vista === 'cima') delete resultado.vista;
  return resultado;
}

/** Desenhos anteriores ao repouso ficam transparentes. */
export const ehPosicaoIntermediaria = (elemento: ElementoCroqui) => elemento.posicao === 'anterior' || elemento.posicao === 'impacto';

/** Texto escrito sobre o objeto, como "V1 (impacto)". */
export function identificacaoDesenhada(objeto: ObjetoCroqui): string {
  if (!('rotulo' in objeto) || !objeto.rotulo) return '';
  return 'posicao' in objeto && objeto.posicao ? `${objeto.rotulo} (${POSICOES[objeto.posicao].toLowerCase()})` : objeto.rotulo;
}

/** O desenho que representa o veículo na legenda: o sem posição, depois o de repouso, depois o primeiro. */
export function representanteDoGrupo(objetos: ObjetoCroqui[], grupo: string): ElementoCroqui | undefined {
  const desenhos = objetos.filter((objeto): objeto is ElementoCroqui => 'grupo' in objeto && objeto.grupo === grupo);
  return desenhos.find(item => !item.posicao) ?? desenhos.find(item => item.posicao === 'repouso') ?? desenhos[0];
}

/** Posições que o veículo já tem desenhadas. */
export function posicoesExistentes(objetos: ObjetoCroqui[], elemento: ElementoCroqui): Set<PosicaoVeiculoCroqui> {
  const desenhos = elemento.grupo ? objetos.filter(item => 'grupo' in item && item.grupo === elemento.grupo) : [elemento];
  return new Set(desenhos.flatMap(item => 'posicao' in item && item.posicao ? [item.posicao] : []));
}
