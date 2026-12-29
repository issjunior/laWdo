import { NUMERO_MAXIMO_MARCACAO, type AjustesFigura, type MarcacaoFigura, type PontoFigura, type TipoMarcacaoFigura } from '@shared/types/imagem-laudo.types';
import { fotoParaResultado, limitar, resultadoParaFoto, type DimensoesFigura } from './geometria';

/** O próximo número segue o maior existente: números já citados no texto do laudo não são reaproveitados. */
export function proximoNumero(marcacoes: readonly MarcacaoFigura[]): number {
  return Math.min(NUMERO_MAXIMO_MARCACAO, Math.max(0, ...marcacoes.map(marcacao => marcacao.numero ?? 0)) + 1);
}

/** Pontos da marcação desenhada por um arraste, na mesma unidade recebida. */
export function pontosDoArraste(tipo: TipoMarcacaoFigura, inicio: PontoFigura, fim: PontoFigura): PontoFigura[] {
  if (tipo === 'numero') return [fim];
  if (tipo === 'seta') return [inicio, fim];
  return [inicio, { x: fim.x, y: inicio.y }, fim, { x: inicio.x, y: fim.y }];
}

/** Move uma ponta da seta ou um canto da forma, mantendo o canto oposto e o alinhamento da forma já girada. */
export function moverPonto(pontos: readonly PontoFigura[], indice: number, destino: PontoFigura): PontoFigura[] {
  if (pontos.length !== 4) return pontos.map((ponto, posicao) => posicao === indice ? destino : ponto);
  const oposto = (indice + 2) % 4;
  // Vizinhos do canto fixo ao longo da largura (0-1 e 3-2) e da altura (0-3 e 1-2).
  const naLargura = [1, 0, 3, 2][oposto];
  const naAltura = [3, 2, 1, 0][oposto];
  const origem = pontos[oposto];
  const eixo = (de: PontoFigura, ate: PontoFigura): PontoFigura => {
    const comprimento = Math.hypot(ate.x - de.x, ate.y - de.y) || 1;
    return { x: (ate.x - de.x) / comprimento, y: (ate.y - de.y) / comprimento };
  };
  const u = eixo(pontos[0], pontos[1]);
  const v = eixo(pontos[0], pontos[3]);
  const desvio = { x: destino.x - origem.x, y: destino.y - origem.y };
  const largura = desvio.x * u.x + desvio.y * u.y;
  const altura = desvio.x * v.x + desvio.y * v.y;
  const novos = [...pontos];
  novos[indice] = { x: origem.x + largura * u.x + altura * v.x, y: origem.y + largura * u.y + altura * v.y };
  novos[naLargura] = { x: origem.x + largura * u.x, y: origem.y + largura * u.y };
  novos[naAltura] = { x: origem.x + altura * v.x, y: origem.y + altura * v.y };
  return novos;
}

/** Desloca por percentuais do resultado, sem deixar a marcação sair por inteiro da área visível. */
export function deslocarPontos(pontos: readonly PontoFigura[], desvio: PontoFigura, ajustes: AjustesFigura, foto: DimensoesFigura): PontoFigura[] {
  const visiveis = pontos.map(ponto => fotoParaResultado(ponto, ajustes, foto));
  const centro = {
    x: (Math.min(...visiveis.map(ponto => ponto.x)) + Math.max(...visiveis.map(ponto => ponto.x))) / 2,
    y: (Math.min(...visiveis.map(ponto => ponto.y)) + Math.max(...visiveis.map(ponto => ponto.y))) / 2,
  };
  const x = limitar(centro.x + desvio.x, 0, 100) - centro.x;
  const y = limitar(centro.y + desvio.y, 0, 100) - centro.y;
  return visiveis.map(ponto => resultadoParaFoto({ x: ponto.x + x, y: ponto.y + y }, ajustes, foto));
}
