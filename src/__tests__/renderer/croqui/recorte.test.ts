import { afterEach, describe, expect, it, vi } from 'vitest';
import { FOLHAS_CROQUI } from '@shared/croqui/documento';
import { areaDoRecorte, comporFigura, limitesOpacos } from '@/components/croqui/exportacao';

const folha = FOLHAS_CROQUI.paisagem;
const semCredito = { largura: 0, altura: 0 };

afterEach(() => vi.restoreAllMocks());

describe('recorte da figura', () => {
  it('delimita somente os pixels desenhados', () => {
    const dados = new Uint8ClampedArray(10 * 8 * 4);
    const pintar = (x: number, y: number, alfa = 255) => { dados[(y * 10 + x) * 4 + 3] = alfa; };
    expect(limitesOpacos(dados, 10, 8)).toBeNull();

    pintar(2, 1);
    pintar(6, 5);
    pintar(9, 7, 4);
    expect(limitesOpacos(dados, 10, 8)).toEqual({ x: 2, y: 1, largura: 5, altura: 5 });
  });

  it('acrescenta a margem sem sair da folha', () => {
    expect(areaDoRecorte({ x: 500, y: 300, largura: 600, altura: 400 }, folha, 35, semCredito))
      .toEqual({ x: 465, y: 265, largura: 670, altura: 470 });
    expect(areaDoRecorte({ x: 0, y: 0, largura: folha.larguraPx, altura: folha.alturaPx }, folha, 35, semCredito))
      .toEqual({ x: 0, y: 0, largura: folha.larguraPx, altura: folha.alturaPx });
  });

  it('alarga o recorte estreito e reserva o quadro da atribuição', () => {
    const estreito = areaDoRecorte({ x: 900, y: 0, largura: 20, altura: folha.alturaPx }, folha, 35, semCredito);
    expect(estreito.largura).toBeGreaterThanOrEqual(Math.floor(estreito.altura * FOLHAS_CROQUI.retrato.larguraPx / FOLHAS_CROQUI.retrato.alturaPx));
    const comCredito = areaDoRecorte({ x: 900, y: 600, largura: 40, altura: 40 }, folha, 35, { largura: 700, altura: 60 });
    expect(comCredito.largura).toBe(700);
  });

  it('avisa em vez de gerar a figura de um croqui vazio', async () => {
    const contexto = {
      drawImage: vi.fn(),
      getImageData: (_x: number, _y: number, largura: number, altura: number) => ({ data: new Uint8ClampedArray(largura * altura * 4) }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);

    await expect(comporFigura({ camadas: [], credito: null, orientacao: 'paisagem', recortar: true }))
      .rejects.toThrow('O croqui está vazio');
  });
});
