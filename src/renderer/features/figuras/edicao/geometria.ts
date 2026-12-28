import type { AjustesFigura, PontoFigura, TratamentoFigura } from '@shared/types/imagem-laudo.types';

export type CorteFigura = AjustesFigura['corte'];
/** Giro e espelhamento: a orientação da foto dentro do quadro que a contém inteira. */
export type OrientacaoFigura = Pick<AjustesFigura, 'angulo' | 'espelharHorizontal' | 'espelharVertical'>;
export interface DimensoesFigura { largura: number; altura: number }

export const LADOS_CORTE = [
  'superior-esquerdo', 'superior', 'superior-direito', 'direito', 'inferior-direito', 'inferior', 'inferior-esquerdo', 'esquerdo',
] as const;
export type AlcaCorte = typeof LADOS_CORTE[number];
export interface OperacaoCorte {
  tipo: 'criar' | 'mover' | 'redimensionar';
  inicio: PontoFigura;
  corteInicial: CorteFigura;
  alca?: AlcaCorte;
  /** Largura sobre altura, ambas em percentual do quadro. */
  proporcao?: number;
}

export const CORTE_INTEIRO: CorteFigura = { x: 0, y: 0, largura: 100, altura: 100 };
/** Figura como está. `tratamentosAnteriores` são os que ela já tinha, sem registro dos ajustes. */
export const criarAjustesIniciais = (tratamentosAnteriores?: TratamentoFigura[]): AjustesFigura => ({
  angulo: 0, espelharHorizontal: false, espelharVertical: false, corte: CORTE_INTEIRO, ...(tratamentosAnteriores?.length ? { tratamentosAnteriores } : {}),
});

export const limitar = (valor: number, minimo: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor));

export function corteInteiro(corte: CorteFigura): boolean {
  return corte.x === 0 && corte.y === 0 && corte.largura === 100 && corte.altura === 100;
}

export function normalizarAnguloFigura(angulo: number): number {
  if (!Number.isFinite(angulo)) return 0;
  const reduzido = angulo % 360;
  return Number((reduzido > 180 ? reduzido - 360 : reduzido < -180 ? reduzido + 360 : reduzido).toFixed(1));
}

/** Menor quadro que contém a foto girada. */
export function dimensoesQuadro(foto: DimensoesFigura, angulo: number): DimensoesFigura {
  const radianos = normalizarAnguloFigura(angulo) * Math.PI / 180;
  const cosseno = Math.abs(Math.cos(radianos));
  const seno = Math.abs(Math.sin(radianos));
  return {
    largura: Math.max(1, Math.ceil(foto.largura * cosseno + foto.altura * seno - 1e-8)),
    altura: Math.max(1, Math.ceil(foto.largura * seno + foto.altura * cosseno - 1e-8)),
  };
}

function fotoParaQuadro(ponto: PontoFigura, orientacao: OrientacaoFigura, foto: DimensoesFigura): PontoFigura {
  const quadro = dimensoesQuadro(foto, orientacao.angulo);
  const radianos = normalizarAnguloFigura(orientacao.angulo) * Math.PI / 180;
  const x = (ponto.x / 100 - 0.5) * foto.largura * (orientacao.espelharHorizontal ? -1 : 1);
  const y = (ponto.y / 100 - 0.5) * foto.altura * (orientacao.espelharVertical ? -1 : 1);
  return {
    x: ((x * Math.cos(radianos) - y * Math.sin(radianos)) / quadro.largura + 0.5) * 100,
    y: ((x * Math.sin(radianos) + y * Math.cos(radianos)) / quadro.altura + 0.5) * 100,
  };
}

function quadroParaFoto(ponto: PontoFigura, orientacao: OrientacaoFigura, foto: DimensoesFigura): PontoFigura {
  const quadro = dimensoesQuadro(foto, orientacao.angulo);
  const radianos = normalizarAnguloFigura(orientacao.angulo) * Math.PI / 180;
  const x = (ponto.x / 100 - 0.5) * quadro.largura;
  const y = (ponto.y / 100 - 0.5) * quadro.altura;
  return {
    x: ((x * Math.cos(radianos) + y * Math.sin(radianos)) * (orientacao.espelharHorizontal ? -1 : 1) / foto.largura + 0.5) * 100,
    y: ((y * Math.cos(radianos) - x * Math.sin(radianos)) * (orientacao.espelharVertical ? -1 : 1) / foto.altura + 0.5) * 100,
  };
}

export function fotoParaResultado(ponto: PontoFigura, ajustes: OrientacaoFigura & { corte: CorteFigura }, foto: DimensoesFigura): PontoFigura {
  const { corte } = ajustes;
  const noQuadro = fotoParaQuadro(ponto, ajustes, foto);
  return { x: (noQuadro.x - corte.x) / corte.largura * 100, y: (noQuadro.y - corte.y) / corte.altura * 100 };
}

export function resultadoParaFoto(ponto: PontoFigura, ajustes: OrientacaoFigura & { corte: CorteFigura }, foto: DimensoesFigura): PontoFigura {
  const { corte } = ajustes;
  return quadroParaFoto({ x: corte.x + ponto.x * corte.largura / 100, y: corte.y + ponto.y * corte.altura / 100 }, ajustes, foto);
}

/** Posição do ponteiro em percentual da imagem exibida; `proporcao` desconta as faixas vazias de uma imagem contida na área. */
export function pontoPercentualFigura(x: number, y: number, limites: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, proporcao?: number): PontoFigura {
  if (limites.width <= 0 || limites.height <= 0) return { x: 0, y: 0 };
  const largura = proporcao ? Math.min(limites.width, limites.height * proporcao) : limites.width;
  const altura = proporcao ? Math.min(limites.height, limites.width / proporcao) : limites.height;
  return {
    x: limitar((x - limites.left - (limites.width - largura) / 2) / largura * 100, 0, 100),
    y: limitar((y - limites.top - (limites.height - altura) / 2) / altura * 100, 0, 100),
  };
}

function retanguloDaAncora(ancora: PontoFigura, ponto: PontoFigura, proporcao?: number): CorteFigura {
  let largura = Math.abs(ponto.x - ancora.x);
  let altura = Math.abs(ponto.y - ancora.y);
  const paraEsquerda = ponto.x < ancora.x;
  const paraCima = ponto.y < ancora.y;
  if (proporcao) {
    const larguraDisponivel = paraEsquerda ? ancora.x : 100 - ancora.x;
    const alturaDisponivel = paraCima ? ancora.y : 100 - ancora.y;
    largura = Math.min(Math.max(largura, altura * proporcao), larguraDisponivel, alturaDisponivel * proporcao);
    altura = largura / proporcao;
  }
  return { x: paraEsquerda ? ancora.x - largura : ancora.x, y: paraCima ? ancora.y - altura : ancora.y, largura, altura };
}

export function calcularCorteFigura(operacao: OperacaoCorte, ponto: PontoFigura): CorteFigura {
  const { corteInicial, inicio, proporcao } = operacao;
  if (operacao.tipo === 'criar') return retanguloDaAncora(inicio, ponto, proporcao);
  if (operacao.tipo === 'mover') {
    return {
      ...corteInicial,
      x: limitar(corteInicial.x + ponto.x - inicio.x, 0, 100 - corteInicial.largura),
      y: limitar(corteInicial.y + ponto.y - inicio.y, 0, 100 - corteInicial.altura),
    };
  }
  const alca = operacao.alca ?? 'inferior-direito';
  const direita = corteInicial.x + corteInicial.largura;
  const inferior = corteInicial.y + corteInicial.altura;
  if (alca === 'esquerdo' || alca === 'direito') {
    const ancora = alca === 'esquerdo' ? direita : corteInicial.x;
    const largura = Math.abs(ponto.x - ancora);
    const x = Math.min(ancora, ponto.x);
    if (!proporcao) return { ...corteInicial, x, largura };
    const final = Math.min(largura, 100 * proporcao);
    const altura = final / proporcao;
    const centro = corteInicial.y + corteInicial.altura / 2;
    return { x: ponto.x < ancora ? ancora - final : ancora, y: limitar(centro - altura / 2, 0, 100 - altura), largura: final, altura };
  }
  if (alca === 'superior' || alca === 'inferior') {
    const ancora = alca === 'superior' ? inferior : corteInicial.y;
    const altura = Math.abs(ponto.y - ancora);
    const y = Math.min(ancora, ponto.y);
    if (!proporcao) return { ...corteInicial, y, altura };
    const final = Math.min(altura, 100 / proporcao);
    const largura = final * proporcao;
    const centro = corteInicial.x + corteInicial.largura / 2;
    return { x: limitar(centro - largura / 2, 0, 100 - largura), y: ponto.y < ancora ? ancora - final : ancora, largura, altura: final };
  }
  return retanguloDaAncora({
    x: alca.endsWith('esquerdo') ? direita : corteInicial.x,
    y: alca.startsWith('superior') ? inferior : corteInicial.y,
  }, ponto, proporcao);
}

export function posicaoAlca(corte: CorteFigura, alca: AlcaCorte): PontoFigura {
  return {
    x: alca.endsWith('esquerdo') ? corte.x : alca.endsWith('direito') ? corte.x + corte.largura : corte.x + corte.largura / 2,
    y: alca.startsWith('superior') ? corte.y : alca.startsWith('inferior') ? corte.y + corte.altura : corte.y + corte.altura / 2,
  };
}

/** Maior área com a proporção pedida, centralizada no recorte atual. */
export function ajustarCorteProporcao(corte: CorteFigura, proporcao: number): CorteFigura {
  const largura = Math.min(corte.largura, corte.altura * proporcao);
  const altura = largura / proporcao;
  return { x: corte.x + (corte.largura - largura) / 2, y: corte.y + (corte.altura - altura) / 2, largura, altura };
}

/** Evita que resíduos de ponto flutuante levem o recorte para fora da imagem. */
export function normalizarCorte(corte: CorteFigura): CorteFigura {
  const arredondar = (valor: number) => Math.round(valor * 1e6) / 1e6;
  const x = limitar(arredondar(corte.x), 0, 99.999);
  const y = limitar(arredondar(corte.y), 0, 99.999);
  const lado = (valor: number, inicio: number) => {
    const final = limitar(arredondar(valor), 0.001, 100 - inicio);
    return inicio + final > 100 ? final - 1e-6 : final;
  };
  return { x, y, largura: lado(corte.largura, x), altura: lado(corte.altura, y) };
}

/** Gira a foto mantendo o recorte sobre a mesma parte dela, sem ultrapassar o novo quadro. */
export function girarFigura<T extends OrientacaoFigura & { corte: CorteFigura }>(ajustes: T, angulo: number, foto: DimensoesFigura): T {
  const novo = normalizarAnguloFigura(angulo);
  if (corteInteiro(ajustes.corte)) return { ...ajustes, angulo: novo };
  const { corte } = ajustes;
  const antes = dimensoesQuadro(foto, ajustes.angulo);
  const depois = dimensoesQuadro(foto, novo);
  const deitar = Math.abs(Math.round((novo - ajustes.angulo) / 90)) % 2 === 1;
  let largura = corte.largura / 100 * antes.largura;
  let altura = corte.altura / 100 * antes.altura;
  if (deitar) [largura, altura] = [altura, largura];
  const reducao = Math.min(1, depois.largura / largura, depois.altura / altura);
  largura = largura * reducao / depois.largura * 100;
  altura = altura * reducao / depois.altura * 100;
  const naFoto = quadroParaFoto({ x: corte.x + corte.largura / 2, y: corte.y + corte.altura / 2 }, ajustes, foto);
  const centro = fotoParaQuadro(naFoto, { ...ajustes, angulo: novo }, foto);
  return {
    ...ajustes,
    angulo: novo,
    corte: normalizarCorte({ x: limitar(centro.x - largura / 2, 0, 100 - largura), y: limitar(centro.y - altura / 2, 0, 100 - altura), largura, altura }),
  };
}

/** Espelha o que está visível, e não a foto antes do giro; o recorte continua sobre a mesma parte. */
export function espelharFigura<T extends OrientacaoFigura & { corte: CorteFigura }>(ajustes: T, eixo: 'horizontal' | 'vertical'): T {
  const { corte } = ajustes;
  const angulo = normalizarAnguloFigura(-ajustes.angulo);
  return eixo === 'horizontal'
    ? { ...ajustes, angulo, espelharHorizontal: !ajustes.espelharHorizontal, corte: normalizarCorte({ ...corte, x: 100 - corte.x - corte.largura }) }
    : { ...ajustes, angulo, espelharVertical: !ajustes.espelharVertical, corte: normalizarCorte({ ...corte, y: 100 - corte.y - corte.altura }) };
}

/** Maior área centralizada sem os cantos em branco deixados pelo giro. */
export function corteSemCantos(foto: DimensoesFigura, angulo: number): CorteFigura {
  const radianos = normalizarAnguloFigura(angulo) * Math.PI / 180;
  const seno = Math.abs(Math.sin(radianos));
  const cosseno = Math.abs(Math.cos(radianos));
  if (seno < 1e-9 || cosseno < 1e-9) return CORTE_INTEIRO;
  const deitada = foto.largura >= foto.altura;
  const maior = Math.max(foto.largura, foto.altura);
  const menor = Math.min(foto.largura, foto.altura);
  let largura: number;
  let altura: number;
  if (menor <= 2 * seno * cosseno * maior || Math.abs(seno - cosseno) < 1e-9) {
    const metade = menor / 2;
    [largura, altura] = deitada ? [metade / seno, metade / cosseno] : [metade / cosseno, metade / seno];
  } else {
    const divisor = cosseno * cosseno - seno * seno;
    largura = (foto.largura * cosseno - foto.altura * seno) / divisor;
    altura = (foto.altura * cosseno - foto.largura * seno) / divisor;
  }
  const quadro = dimensoesQuadro(foto, angulo);
  // Um pixel a menos de cada lado evita a borda suavizada do giro.
  const percentualLargura = Math.max(1, largura - 2) / quadro.largura * 100;
  const percentualAltura = Math.max(1, altura - 2) / quadro.altura * 100;
  return normalizarCorte({ x: (100 - percentualLargura) / 2, y: (100 - percentualAltura) / 2, largura: percentualLargura, altura: percentualAltura });
}
