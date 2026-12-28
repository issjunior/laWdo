import type { AjustesFigura, CorAnotacao, MarcacaoFigura, PontoFigura, TamanhoAnotacao, TextoFigura } from '@shared/types/imagem-laudo.types';
import { corteInteiro, dimensoesQuadro, fotoParaResultado, limitar, normalizarAnguloFigura, normalizarCorte, resultadoParaFoto, type DimensoesFigura } from './geometria';
import { desenharTomFiguraEmEtapas, tomNeutro, type FonteFigura } from './tom';

export const CORES_FIGURA: Record<CorAnotacao, string> = { branco: '#ffffff', preto: '#000000', vermelho: '#dc2626', amarelo: '#facc15', azul: '#2563eb' };
const TAMANHOS_TEXTO: Record<TamanhoAnotacao, number> = { pequeno: 0.035, medio: 0.05, grande: 0.075 };
const ESPESSURAS: Record<TamanhoAnotacao, number> = { pequeno: 0.004, medio: 0.008, grande: 0.014 };
const RAIOS_NUMERO: Record<TamanhoAnotacao, number> = { pequeno: 0.025, medio: 0.036, grande: 0.052 };
const PONTA_SETA = 4.5;

export async function carregarImagemFigura(origem: string): Promise<HTMLImageElement> {
  const imagem = new Image();
  imagem.src = origem;
  await imagem.decode();
  return imagem;
}

export interface AreaTextoFigura {
  id: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
}

function linhasTexto(contexto: CanvasRenderingContext2D, conteudo: string, largura: number): string[] {
  return conteudo.split('\n').flatMap(paragrafo => {
    const linhas: string[] = [];
    let linha = '';
    for (const caractere of paragrafo) {
      if (linha && contexto.measureText(linha + caractere).width > largura) {
        linhas.push(linha);
        linha = '';
      }
      linha += caractere;
    }
    return [...linhas, linha];
  });
}

/** Textos com posição em percentual do canvas recebido. */
function desenharTextos(canvas: HTMLCanvasElement, textos: TextoFigura[]): AreaTextoFigura[] {
  const contexto = canvas.getContext('2d');
  if (!contexto) throw new Error('Não foi possível editar a figura.');
  return textos.map(texto => {
    let fonte = Math.max(1, canvas.height * TAMANHOS_TEXTO[texto.tamanho]);
    contexto.font = `${fonte}px Arial, sans-serif`;
    let linhas = linhasTexto(contexto, texto.conteudo, canvas.width * 0.9);
    if (linhas.length * fonte * 1.2 > canvas.height * 0.9) {
      fonte *= canvas.height * 0.9 / (linhas.length * fonte * 1.2);
      contexto.font = `${fonte}px Arial, sans-serif`;
      linhas = linhasTexto(contexto, texto.conteudo, canvas.width * 0.9);
    }
    const margem = fonte * 0.15;
    const largura = Math.min(canvas.width, Math.max(fonte, ...linhas.map(linha => contexto.measureText(linha).width)) + margem * 2);
    const altura = Math.min(canvas.height, linhas.length * fonte * 1.2 + margem * 2);
    const x = limitar(canvas.width * texto.x / 100 - largura / 2, 0, canvas.width - largura);
    const y = limitar(canvas.height * texto.y / 100 - altura / 2, 0, canvas.height - altura);
    contexto.fillStyle = CORES_FIGURA[texto.cor];
    contexto.strokeStyle = texto.cor === 'preto' ? '#ffffff' : '#000000';
    contexto.lineWidth = Math.max(0.5, fonte * 0.09);
    contexto.lineJoin = 'round';
    contexto.textBaseline = 'top';
    contexto.textAlign = 'left';
    linhas.forEach((linha, indice) => {
      const topo = y + margem + indice * fonte * 1.2;
      contexto.strokeText(linha, x + margem, topo);
      contexto.fillText(linha, x + margem, topo);
    });
    return { id: texto.id, x, y, largura, altura };
  });
}

export function raioNumero(tamanho: TamanhoAnotacao, largura: number, altura: number): number {
  return Math.min(largura, altura) * RAIOS_NUMERO[tamanho];
}

export function espessuraMarcacao(tamanho: TamanhoAnotacao, largura: number, altura: number): number {
  return Math.max(1, Math.min(largura, altura) * ESPESSURAS[tamanho]);
}

function tracarForma(contexto: CanvasRenderingContext2D, tipo: MarcacaoFigura['tipo'], pontos: PontoFigura[], espessura: number): void {
  contexto.beginPath();
  if (tipo === 'retangulo') {
    pontos.forEach((ponto, indice) => { if (indice === 0) contexto.moveTo(ponto.x, ponto.y); else contexto.lineTo(ponto.x, ponto.y); });
    contexto.closePath();
  } else if (tipo === 'circulo') {
    const [a, b, c, d] = pontos;
    contexto.ellipse((a.x + c.x) / 2, (a.y + c.y) / 2, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(d.x - a.x, d.y - a.y) / 2,
      Math.atan2(b.y - a.y, b.x - a.x), 0, Math.PI * 2);
  } else {
    const [inicio, ponta] = pontos;
    const direcao = Math.atan2(ponta.y - inicio.y, ponta.x - inicio.x);
    const comprimento = Math.min(espessura * PONTA_SETA, Math.hypot(ponta.x - inicio.x, ponta.y - inicio.y) * 0.6);
    contexto.moveTo(inicio.x, inicio.y);
    contexto.lineTo(ponta.x, ponta.y);
    for (const lado of [-1, 1]) {
      contexto.moveTo(ponta.x, ponta.y);
      contexto.lineTo(ponta.x - comprimento * Math.cos(direcao + lado * 0.5), ponta.y - comprimento * Math.sin(direcao + lado * 0.5));
    }
  }
}

/** Marcações com pontos já em pixels do canvas. O contorno contrastante as mantém visíveis sobre qualquer fundo. */
function desenharMarcacoes(canvas: HTMLCanvasElement, marcacoes: MarcacaoFigura[]): void {
  const contexto = canvas.getContext('2d');
  if (!contexto) throw new Error('Não foi possível editar a figura.');
  for (const { tipo, pontos, cor, tamanho, numero } of marcacoes) {
    const contraste = cor === 'preto' ? '#ffffff' : '#000000';
    contexto.lineJoin = 'round';
    contexto.lineCap = 'round';
    if (tipo === 'numero') {
      const raio = raioNumero(tamanho, canvas.width, canvas.height);
      const algarismos = String(numero ?? '');
      contexto.beginPath();
      contexto.arc(pontos[0].x, pontos[0].y, raio, 0, Math.PI * 2);
      contexto.fillStyle = CORES_FIGURA[cor];
      contexto.fill();
      const claro = cor === 'branco' || cor === 'amarelo';
      contexto.strokeStyle = claro ? '#000000' : '#ffffff';
      contexto.lineWidth = raio * 0.14;
      contexto.stroke();
      contexto.fillStyle = claro ? '#000000' : '#ffffff';
      contexto.font = `bold ${raio * (algarismos.length > 2 ? 0.85 : 1.15)}px Arial, sans-serif`;
      contexto.textAlign = 'center';
      contexto.textBaseline = 'middle';
      contexto.fillText(algarismos, pontos[0].x, pontos[0].y + raio * 0.06);
      continue;
    }
    const espessura = espessuraMarcacao(tamanho, canvas.width, canvas.height);
    tracarForma(contexto, tipo, pontos, espessura);
    contexto.strokeStyle = contraste;
    contexto.lineWidth = espessura * 1.6;
    contexto.stroke();
    contexto.strokeStyle = CORES_FIGURA[cor];
    contexto.lineWidth = espessura;
    contexto.stroke();
  }
}

/** Converte para percentual do resultado o que está guardado em percentual da foto. */
export function posicionarTexto(texto: TextoFigura, ajustes: AjustesFigura, foto: DimensoesFigura): TextoFigura {
  return texto.referencia === 'imagem' ? { ...texto, ...fotoParaResultado(texto, ajustes, foto) } : texto;
}

export function desenharAnotacoesFigura(canvas: HTMLCanvasElement, ajustes: AjustesFigura, foto: DimensoesFigura): AreaTextoFigura[] {
  const { marcacoes = [], textos = [] } = ajustes;
  if (marcacoes.length > 0) {
    desenharMarcacoes(canvas, marcacoes.map(marcacao => ({ ...marcacao, pontos: marcacao.pontos.map(ponto => {
      const { x, y } = fotoParaResultado(ponto, ajustes, foto);
      return { x: x / 100 * canvas.width, y: y / 100 * canvas.height };
    }) })));
  }
  return textos.length > 0 ? desenharTextos(canvas, textos.map(texto => posicionarTexto(texto, ajustes, foto))) : [];
}

/** Gira, espelha e recorta. `destino` permite reaproveitar o canvas da prévia. */
export function renderizarFigura(imagem: FonteFigura, ajustes: AjustesFigura, limite?: number, destino = document.createElement('canvas')): HTMLCanvasElement {
  const radianos = normalizarAnguloFigura(ajustes.angulo) * Math.PI / 180;
  const quadro = dimensoesQuadro({ largura: imagem.width, altura: imagem.height }, ajustes.angulo);
  const escala = limite ? Math.min(1, limite / Math.max(quadro.largura, quadro.altura)) : 1;
  const largura = Math.max(1, Math.round(quadro.largura * escala));
  const altura = Math.max(1, Math.round(quadro.altura * escala));
  const semCorte = corteInteiro(ajustes.corte);
  const orientada = semCorte ? destino : document.createElement('canvas');
  orientada.width = largura;
  orientada.height = altura;
  const contexto = orientada.getContext('2d');
  if (!contexto) throw new Error('Não foi possível editar a figura.');
  contexto.fillStyle = '#ffffff';
  contexto.fillRect(0, 0, largura, altura);
  contexto.translate(largura / 2, altura / 2);
  contexto.rotate(radianos);
  contexto.scale(ajustes.espelharHorizontal ? -escala : escala, ajustes.espelharVertical ? -escala : escala);
  contexto.drawImage(imagem, -imagem.width / 2, -imagem.height / 2);
  if (semCorte) {
    contexto.setTransform(1, 0, 0, 1, 0, 0);
    return destino;
  }
  const { x, y } = ajustes.corte;
  const origemX = limitar(Math.round(largura * x / 100), 0, largura - 1);
  const origemY = limitar(Math.round(altura * y / 100), 0, altura - 1);
  const larguraCorte = limitar(Math.round(largura * ajustes.corte.largura / 100), 1, largura - origemX);
  const alturaCorte = limitar(Math.round(altura * ajustes.corte.altura / 100), 1, altura - origemY);
  destino.width = larguraCorte;
  destino.height = alturaCorte;
  const contextoFinal = destino.getContext('2d');
  if (!contextoFinal) throw new Error('Não foi possível editar a figura.');
  contextoFinal.drawImage(orientada, origemX, origemY, larguraCorte, alturaCorte, 0, 0, larguraCorte, alturaCorte);
  liberarCanvas(orientada);
  return destino;
}

export function liberarCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

const QUALIDADE_JPEG_FIGURA_EDITADA = 0.92;

/** Fotografias saem em JPEG, muito menor que PNG; croquis e capturas em PNG conservam traços e letras nítidos. */
async function codificarFiguraEditada(canvas: HTMLCanvasElement, origem: string): Promise<string> {
  const foto = /^data:image\/(?:jpeg|webp);/i.test(origem);
  const arquivo = await new Promise<Blob | null>(resolve => {
    canvas.toBlob(resolve, foto ? 'image/jpeg' : 'image/png', foto ? QUALIDADE_JPEG_FIGURA_EDITADA : undefined);
  });
  if (!arquivo) throw new Error('Não foi possível gerar a figura editada. Tente novamente.');
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => { resolve(String(leitor.result)); };
    leitor.onerror = () => { reject(new Error('Não foi possível gerar a figura editada. Tente novamente.')); };
    leitor.readAsDataURL(arquivo);
  });
}

export function nomeArquivoFiguraEditada(nome: string, dataUri: string): string {
  return `${nome}.${/^data:image\/jpeg;/i.test(dataUri) ? 'jpg' : 'png'}`;
}

/** Resultado em resolução total: foto, luz e cor, giro e espelhamento, recorte, marcações e textos. */
export async function gerarFiguraEditada(imagem: HTMLImageElement, origem: string, ajustes: AjustesFigura): Promise<string> {
  let comTom: HTMLCanvasElement | null = null;
  let resultado: HTMLCanvasElement | null = null;
  try {
    if (ajustes.tom && !tomNeutro(ajustes.tom)) {
      comTom = document.createElement('canvas');
      await desenharTomFiguraEmEtapas(imagem, ajustes.tom, comTom);
    }
    resultado = renderizarFigura(comTom ?? imagem, ajustes);
    liberarCanvas(comTom);
    desenharAnotacoesFigura(resultado, ajustes, { largura: imagem.width, altura: imagem.height });
    return await codificarFiguraEditada(resultado, origem);
  } finally {
    liberarCanvas(comTom);
    liberarCanvas(resultado);
  }
}

/** Leva textos do formato antigo para a referência da foto, sem mudá-los de lugar. */
export function ancorarTextosNaFoto(ajustes: AjustesFigura, foto: DimensoesFigura): AjustesFigura {
  if (!ajustes.textos?.some(texto => texto.referencia !== 'imagem')) return ajustes;
  return {
    ...ajustes,
    textos: ajustes.textos.map(texto => texto.referencia === 'imagem' ? texto : { ...texto, ...resultadoParaFoto(texto, ajustes, foto), referencia: 'imagem' }),
  };
}

/** Remove campos neutros, para que ajustes sem efeito não sejam gravados. */
export function enxugarAjustes({ tom, marcacoes, textos, informarTratamento, ...ajustes }: AjustesFigura): AjustesFigura {
  const comTom = !tomNeutro(tom);
  return {
    ...ajustes,
    corte: normalizarCorte(ajustes.corte),
    ...(textos?.length ? { textos } : {}),
    ...(marcacoes?.length ? { marcacoes } : {}),
    ...(tom && comTom ? { tom: Object.fromEntries(Object.entries(tom).filter(([, valor]) => Boolean(valor))) } : {}),
    ...((comTom || ajustes.tratamentosAnteriores?.length) && informarTratamento === false ? { informarTratamento } : {}),
  };
}
