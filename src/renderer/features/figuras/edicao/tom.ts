import { AJUSTES_TOM_FIGURA, type TomFigura } from '@shared/types/imagem-laudo.types';

const PIXELS_POR_FAIXA = 500_000;

export function tomNeutro(tom?: TomFigura): boolean {
  return !tom || (!tom.cinza && !tom.inverter && AJUSTES_TOM_FIGURA.every(ajuste => !tom[ajuste]));
}

/** Tabela de 256 posições com sombras, realces, brilho, contraste e inversão. As pontas não são ultrapassadas. */
export function criarCurvaTom(tom: TomFigura): Uint8ClampedArray {
  const { brilho = 0, contraste = 0, sombras = 0, realces = 0 } = tom;
  const curva = new Uint8ClampedArray(256);
  // Ganho concentrado nos tons escuros; os limites mantêm a curva crescente, sem trocar a ordem dos tons.
  const elevar = (valor: number, forca: number) => valor + (forca > 0 ? 3 : 0.9) * forca * valor * (1 - valor) ** 3;
  const gama = 2 ** (-brilho / 100);
  const inclinacao = 2 ** (contraste / 60);
  for (let indice = 0; indice < 256; indice += 1) {
    let valor = elevar(indice / 255, sombras / 100);
    valor = 1 - elevar(1 - valor, -realces / 100);
    valor = Math.min(1, Math.max(0, valor)) ** gama;
    if (contraste > 0) valor = valor < 0.5 ? 0.5 * (2 * valor) ** inclinacao : 1 - 0.5 * (2 - 2 * valor) ** inclinacao;
    else valor = 0.5 + (valor - 0.5) * (1 + contraste * 0.008);
    curva[indice] = Math.round((tom.inverter ? 1 - valor : valor) * 255);
  }
  return curva;
}

/** O raio acompanha o tamanho da imagem, para a prévia reduzida corresponder ao resultado. */
export function raioNitidez(maiorLado: number): number {
  return Math.max(1, Math.round(maiorLado * 0.0012));
}

function luminancia(dados: Uint8ClampedArray, pixels: number): Float32Array {
  const valores = new Float32Array(pixels);
  for (let i = 0, p = 0; i < pixels; i += 1, p += 4) valores[i] = 0.2126 * dados[p] + 0.7152 * dados[p + 1] + 0.0722 * dados[p + 2];
  return valores;
}

/** Média móvel em uma direção; as bordas repetem o último valor. */
function suavizar(entrada: Float32Array, linhas: number, colunas: number, passoLinha: number, passoColuna: number, raio: number): Float32Array {
  const saida = new Float32Array(entrada.length);
  const janela = raio * 2 + 1;
  for (let linha = 0; linha < linhas; linha += 1) {
    const inicio = linha * passoLinha;
    const ultimo = inicio + (colunas - 1) * passoColuna;
    let soma = entrada[inicio] * (raio + 1);
    for (let i = 1; i <= raio; i += 1) soma += entrada[Math.min(ultimo, inicio + i * passoColuna)];
    for (let coluna = 0; coluna < colunas; coluna += 1) {
      saida[inicio + coluna * passoColuna] = soma / janela;
      soma += entrada[Math.min(ultimo, inicio + (coluna + raio + 1) * passoColuna)] - entrada[Math.max(inicio, inicio + (coluna - raio) * passoColuna)];
    }
  }
  return saida;
}

/** Altera os pixels RGBA no próprio vetor, sem tocar na transparência. */
export function aplicarTomPixels(dados: Uint8ClampedArray, largura: number, altura: number, tom: TomFigura, raio: number, curva = criarCurvaTom(tom)): void {
  const pixels = largura * altura;
  const saturacao = tom.cinza ? 0 : 1 + (tom.saturacao ?? 0) / 100;
  const nitidez = (tom.nitidez ?? 0) / 100 * 1.5;
  let original: Float32Array | null = null;
  let suave: Float32Array | null = null;
  if (nitidez > 0) {
    original = luminancia(dados, pixels);
    suave = suavizar(suavizar(original, altura, largura, largura, 1, raio), largura, altura, 1, largura, raio);
  }
  for (let i = 0, p = 0; i < pixels; i += 1, p += 4) {
    if (original && suave) {
      const realce = nitidez * (original[i] - suave[i]);
      dados[p] += realce;
      dados[p + 1] += realce;
      dados[p + 2] += realce;
    }
    const vermelho = curva[dados[p]];
    const verde = curva[dados[p + 1]];
    const azul = curva[dados[p + 2]];
    if (saturacao === 1) {
      dados[p] = vermelho;
      dados[p + 1] = verde;
      dados[p + 2] = azul;
    } else {
      const cinza = 0.2126 * vermelho + 0.7152 * verde + 0.0722 * azul;
      dados[p] = cinza + (vermelho - cinza) * saturacao;
      dados[p + 1] = cinza + (verde - cinza) * saturacao;
      dados[p + 2] = cinza + (azul - cinza) * saturacao;
    }
  }
}

export type FonteFigura = HTMLImageElement | HTMLCanvasElement;

function contexto2d(canvas: HTMLCanvasElement, leitura = false): CanvasRenderingContext2D {
  const contexto = canvas.getContext('2d', leitura ? { willReadFrequently: true } : undefined);
  if (!contexto) throw new Error('Não foi possível editar a figura.');
  return contexto;
}

/** Processa em faixas: só uma parte da foto fica descompactada em memória além do resultado. */
function* faixasTom(fonte: FonteFigura, tom: TomFigura, destino: HTMLCanvasElement): Generator<void> {
  const { width: largura, height: altura } = fonte;
  destino.width = largura;
  destino.height = altura;
  const saida = contexto2d(destino);
  const curva = criarCurvaTom(tom);
  const raio = raioNitidez(Math.max(largura, altura));
  const margem = tom.nitidez ? raio : 0;
  const linhas = Math.max(1, Math.floor(PIXELS_POR_FAIXA / largura));
  const faixa = document.createElement('canvas');
  try {
    for (let topo = 0; topo < altura; topo += linhas) {
      const base = Math.min(altura, topo + linhas);
      const inicio = Math.max(0, topo - margem);
      const fim = Math.min(altura, base + margem);
      faixa.width = largura;
      faixa.height = fim - inicio;
      const contexto = contexto2d(faixa, true);
      contexto.drawImage(fonte, 0, inicio, largura, fim - inicio, 0, 0, largura, fim - inicio);
      const imagem = contexto.getImageData(0, 0, largura, fim - inicio);
      aplicarTomPixels(imagem.data, largura, fim - inicio, tom, raio, curva);
      saida.putImageData(imagem, 0, inicio, 0, topo - inicio, largura, base - topo);
      yield;
    }
  } finally {
    faixa.width = 0;
    faixa.height = 0;
  }
}

/** Uso na prévia, em imagem já reduzida. */
export function desenharTomFigura(fonte: FonteFigura, tom: TomFigura, destino: HTMLCanvasElement): void {
  const faixas = faixasTom(fonte, tom, destino);
  while (!faixas.next().done);
}

/** Uso na resolução total: devolve o controle à interface entre as faixas. */
export async function desenharTomFiguraEmEtapas(fonte: FonteFigura, tom: TomFigura, destino: HTMLCanvasElement): Promise<void> {
  const faixas = faixasTom(fonte, tom, destino);
  while (!faixas.next().done) await new Promise(resolve => { setTimeout(resolve); });
}
