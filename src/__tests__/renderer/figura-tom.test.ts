import { afterEach, describe, expect, it, vi } from 'vitest';
import { aplicarTomPixels, criarCurvaTom, desenharTomFigura, desenharTomFiguraEmEtapas, raioNitidez, tomNeutro } from '@/features/figuras/edicao/tom';
import type { TomFigura } from '@shared/types/imagem-laudo.types';

function aplicar(pixels: number[], tom: TomFigura): number[] {
  const dados = Uint8ClampedArray.from(pixels);
  aplicarTomPixels(dados, dados.length / 4, 1, tom, 1);
  return Array.from(dados);
}

/** Pixels variados e reproduzíveis, para que uma emenda errada apareça. */
function criarRuido(largura: number, altura: number): Uint8ClampedArray {
  const dados = new Uint8ClampedArray(largura * altura * 4);
  let semente = 7;
  for (let i = 0; i < dados.length; i += 1) {
    semente = (semente * 1103515245 + 12345) % 2147483648;
    dados[i] = semente >>> 16;
  }
  return dados;
}

/** Canvas em memória com as três operações usadas pelo processamento em faixas. */
function simularCanvas(): { memoria: Map<HTMLCanvasElement, Uint8ClampedArray>; leituras: ReturnType<typeof vi.fn> } {
  const memoria = new Map<HTMLCanvasElement, Uint8ClampedArray>();
  const leituras = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return contextoDe(this);
  } as unknown as typeof HTMLCanvasElement.prototype.getContext);
  const contextoDe = (canvas: HTMLCanvasElement) => {
    if (memoria.get(canvas)?.length !== canvas.width * canvas.height * 4) memoria.set(canvas, new Uint8ClampedArray(canvas.width * canvas.height * 4));
    return {
      drawImage: (fonte: HTMLCanvasElement, _x: number, topo: number, largura: number, altura: number) => {
        memoria.set(canvas, memoria.get(fonte)!.slice(topo * largura * 4, (topo + altura) * largura * 4));
      },
      getImageData: (_x: number, _y: number, largura: number, altura: number) => { leituras(altura); return { data: memoria.get(canvas)!.slice(), width: largura, height: altura }; },
      putImageData: (imagem: { data: Uint8ClampedArray; width: number }, _x: number, y: number, _sujoX: number, sujoY: number, _larguraSuja: number, alturaSuja: number) => {
        const linha = imagem.width * 4;
        memoria.get(canvas)!.set(imagem.data.subarray(sujoY * linha, (sujoY + alturaSuja) * linha), (y + sujoY) * linha);
      },
    } as unknown as CanvasRenderingContext2D;
  };
  return { memoria, leituras };
}

describe('luz e cor da figura', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('reconhece ajustes sem efeito e não altera os pixels com eles', () => {
    const pixels = [0, 128, 255, 40, 13, 77, 201, 255];
    for (const tom of [{}, { brilho: 0, nitidez: 0, cinza: false }]) {
      expect(tomNeutro(tom)).toBe(true);
      expect(aplicar(pixels, tom)).toEqual(pixels);
    }
    expect(tomNeutro(undefined)).toBe(true);
    expect(tomNeutro({ inverter: true })).toBe(false);
  });

  it('clareia, escurece e muda o contraste no sentido escolhido', () => {
    const cinzas = [60, 60, 60, 255, 128, 128, 128, 255, 200, 200, 200, 255];
    const [escuro, , claro] = [0, 4, 8].map(i => cinzas[i]);
    expect(aplicar(cinzas, { brilho: 40 })[4]).toBeGreaterThan(128);
    expect(aplicar(cinzas, { brilho: -40 })[4]).toBeLessThan(128);
    const contrastado = aplicar(cinzas, { contraste: 50 });
    expect(contrastado[0]).toBeLessThan(escuro);
    expect(contrastado[8]).toBeGreaterThan(claro);
    const suave = aplicar(cinzas, { contraste: -50 });
    expect(suave[8] - suave[0]).toBeLessThan(claro - escuro);
  });

  it('sombras agem nos tons escuros e realces nos claros', () => {
    const mudanca = (tom: TomFigura, indice: number) => Math.abs(criarCurvaTom(tom)[indice] - indice);
    expect(mudanca({ sombras: 60 }, 50)).toBeGreaterThan(mudanca({ sombras: 60 }, 205));
    expect(mudanca({ realces: -60 }, 205)).toBeGreaterThan(mudanca({ realces: -60 }, 50));
  });

  it('mantém a ordem dos tons mesmo nos extremos, sem inverter claro e escuro', () => {
    for (const sinal of [-100, 100]) {
      for (const tom of [{ brilho: sinal }, { contraste: sinal }, { sombras: sinal }, { realces: sinal }, { brilho: sinal, contraste: 100, sombras: sinal, realces: -sinal }]) {
        const curva = Array.from(criarCurvaTom(tom));
        expect(curva.every((valor, indice) => indice === 0 || valor >= curva[indice - 1])).toBe(true);
      }
    }
  });

  it('converte para cinza e inverte sem mexer na transparência', () => {
    const colorido = [200, 30, 90, 0, 10, 220, 60, 128];
    const cinza = aplicar(colorido, { cinza: true });
    expect(new Set(cinza.slice(0, 3)).size).toBe(1);
    expect(aplicar(colorido, { inverter: true })).toEqual([55, 225, 165, 0, 245, 35, 195, 128]);
    for (const tom of [{ cinza: true }, { brilho: 80, saturacao: 100, nitidez: 100 }]) {
      const saida = aplicar(colorido, tom);
      expect([saida[3], saida[7]]).toEqual([0, 128]);
    }
  });

  it('processa em faixas sem deixar emendas, na prévia e na resolução total', async () => {
    const { memoria, leituras } = simularCanvas();
    const [largura, altura] = [500, 2500];
    const fonte = document.createElement('canvas');
    fonte.width = largura;
    fonte.height = altura;
    const original = criarRuido(largura, altura);
    memoria.set(fonte, original);
    const tom = { nitidez: 100, brilho: 15, saturacao: -20 };
    const inteira = original.slice();
    aplicarTomPixels(inteira, largura, altura, tom, raioNitidez(altura));

    const maiorDiferenca = (canvas: HTMLCanvasElement) => memoria.get(canvas)!.reduce((maior, valor, i) => Math.max(maior, Math.abs(valor - inteira[i])), 0);
    const previa = document.createElement('canvas');
    desenharTomFigura(fonte, tom, previa);
    expect(leituras.mock.calls.length).toBeGreaterThan(1);
    // Um nível de 255 é o arredondamento da média móvel; uma emenda passaria muito disso.
    expect(maiorDiferenca(previa)).toBeLessThanOrEqual(1);
    const total = document.createElement('canvas');
    await desenharTomFiguraEmEtapas(fonte, tom, total);
    expect(maiorDiferenca(total)).toBeLessThanOrEqual(1);
  });
});
