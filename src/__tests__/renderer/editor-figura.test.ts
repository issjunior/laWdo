import { afterEach, describe, expect, it, vi } from 'vitest';
import { deslocarPontos, moverPonto, proximoNumero } from '../../renderer/features/figuras/edicao/anotacoes';
import {
  calcularCorteFigura, corteSemCantos, criarAjustesIniciais, espelharFigura, fotoParaResultado, girarFigura, normalizarAnguloFigura, pontoPercentualFigura, resultadoParaFoto,
} from '../../renderer/features/figuras/edicao/geometria';
import { ancorarTextosNaFoto, enxugarAjustes, gerarFiguraEditada, nomeArquivoFiguraEditada, renderizarFigura } from '../../renderer/features/figuras/edicao/renderizacao';
import { ajustesFiguraValidos, type AjustesFigura, type MarcacaoFigura } from '../../shared/types/imagem-laudo.types';

function criarImagem(width: number, height: number): HTMLImageElement {
  const imagem = new Image();
  imagem.width = width;
  imagem.height = height;
  return imagem;
}

const simularCodificacao = () => vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
  .mockImplementation((retorno, tipo) => retorno(new Blob([new Uint8Array(3)], { type: tipo })));

describe('edição de figura', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([[-270, 90], [450, 90], [720, 0], [-450, -90], [180, 180], [-180, -180], [10.25, 10.3]])('normaliza %s graus para %s', (entrada, esperado) => {
    expect(normalizarAnguloFigura(entrada)).toBe(esperado);
  });

  it('aceita ajustes antigos e rejeita textos inválidos sem confiar no JSON', () => {
    const base = { angulo: 0, espelharHorizontal: false, espelharVertical: false, corte: { x: 0, y: 0, largura: 100, altura: 100 } };
    const texto = { id: 'texto', conteudo: 'Detalhe\nIdentificado', x: 50, y: 50, tamanho: 'medio', cor: 'branco' };
    expect(ajustesFiguraValidos(base)).toBe(true);
    expect(ajustesFiguraValidos({ ...base, textos: [texto] })).toBe(true);
    for (const alteracoes of [{ x: NaN }, { y: 101 }, { conteudo: 'a'.repeat(501) }, { cor: 'verde' }, { tamanho: 'enorme' }, { id: '' }]) {
      expect(ajustesFiguraValidos({ ...base, textos: [{ ...texto, ...alteracoes }] })).toBe(false);
    }
    expect(ajustesFiguraValidos({ ...base, textos: [texto, texto] })).toBe(false);
    expect(ajustesFiguraValidos({ ...base, textos: Array.from({ length: 21 }, (_, indice) => ({ ...texto, id: String(indice) })) })).toBe(false);
  });

  it('limita o canvas de prévia sem reduzir a saída original', () => {
    const contexto = { setTransform: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() };
    const simular = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    const imagem = new Image();
    imagem.width = 4000;
    imagem.height = 2000;
    const ajustes = { angulo: 0, espelharHorizontal: false, espelharVertical: false, corte: { x: 0, y: 0, largura: 100, altura: 100 } };
    expect(renderizarFigura(imagem, ajustes, 1280).width).toBe(1280);
    expect(renderizarFigura(imagem, ajustes).width).toBe(4000);
    simular.mockRestore();
  });

  it('compõe texto multilinha depois do giro, espelhamento e recorte', async () => {
    const contexto = { setTransform: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(),
      measureText: vi.fn((texto: string) => ({ width: texto.length * 8 })), strokeText: vi.fn(), fillText: vi.fn() };
    const simular = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    const codificar = simularCodificacao();
    await gerarFiguraEditada(criarImagem(1000, 800), 'origem', { angulo: 90, espelharHorizontal: true, espelharVertical: false,
      corte: { x: 10, y: 10, largura: 70, altura: 70 }, textos: [{ id: 'a', conteudo: 'Amostra\n01', x: 50, y: 50, tamanho: 'medio', cor: 'preto' }] });
    expect(contexto.fillText.mock.calls.map(chamada => chamada[0])).toEqual(['Amostra', '01']);
    expect(contexto.fillText.mock.invocationCallOrder[0]).toBeGreaterThan(contexto.drawImage.mock.invocationCallOrder.at(-1)!);
    expect(contexto.strokeText).toHaveBeenCalledTimes(2);
    simular.mockRestore();
    codificar.mockRestore();
  });

  it.each([
    ['jpeg', 'jpeg', 'jpg'], ['webp', 'jpeg', 'jpg'],
    ['png', 'png', 'png'], ['gif', 'png', 'png'], ['bmp', 'png', 'png'],
  ])('salva a edição de uma base %s em %s, com a extensão correspondente', async (base, formato, extensao) => {
    const contexto = { setTransform: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() };
    const simular = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    const codificar = simularCodificacao();
    const resultado = await gerarFiguraEditada(criarImagem(100, 50), `data:image/${base};base64,AAAA`, {
      angulo: 0, espelharHorizontal: false, espelharVertical: false, corte: { x: 0, y: 0, largura: 100, altura: 100 },
    });
    expect(resultado).toBe(`data:image/${formato};base64,AAAA`);
    expect(nomeArquivoFiguraEditada('figura-editada-1', resultado)).toBe(`figura-editada-1.${extensao}`);
    if (formato === 'jpeg') expect(codificar).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92);
    simular.mockRestore();
    codificar.mockRestore();
  });

  it('converte o ponteiro sobre uma prévia reduzida para porcentagens da imagem', () => {
    expect(pontoPercentualFigura(250, 160, { left: 100, top: 60, width: 300, height: 200 }))
      .toEqual({ x: 50, y: 50 });
    expect(pontoPercentualFigura(500, 10, { left: 100, top: 60, width: 300, height: 200 }))
      .toEqual({ x: 100, y: 0 });
  });

  it('cria o recorte por arraste em qualquer direção', () => {
    expect(calcularCorteFigura({
      tipo: 'criar', inicio: { x: 80, y: 70 },
      corteInicial: { x: 0, y: 0, largura: 100, altura: 100 },
    }, { x: 20, y: 10 })).toEqual({ x: 20, y: 10, largura: 60, altura: 60 });
  });

  it('move a seleção sem ultrapassar a imagem', () => {
    expect(calcularCorteFigura({
      tipo: 'mover', inicio: { x: 20, y: 20 },
      corteInicial: { x: 30, y: 40, largura: 40, altura: 30 },
    }, { x: 100, y: 100 })).toEqual({ x: 60, y: 70, largura: 40, altura: 30 });
  });

  it('redimensiona o retângulo mantendo o canto oposto fixo', () => {
    expect(calcularCorteFigura({
      tipo: 'redimensionar', inicio: { x: 20, y: 20 }, alca: 'superior-esquerdo',
      corteInicial: { x: 20, y: 20, largura: 50, altura: 40 },
    }, { x: 10, y: 30 })).toEqual({ x: 10, y: 30, largura: 60, altura: 30 });
  });

  it('gira e recorta a partir da imagem-base preservando fundo branco', async () => {
    const contexto = {
      setTransform: vi.fn(), fillStyle: '', fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(),
    };
    const obterContexto = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    const gerarDataUri = simularCodificacao();
    const resultado = await gerarFiguraEditada(criarImagem(100, 50), 'data:image/jpeg;base64,AAAA', {
      angulo: 90, espelharHorizontal: true, espelharVertical: false,
      corte: { x: 10, y: 20, largura: 50, altura: 60 },
    });
    expect(resultado).toBe('data:image/jpeg;base64,AAAA');
    expect(contexto.fillStyle).toBe('#ffffff');
    expect(contexto.scale).toHaveBeenCalledWith(-1, 1);
    expect(contexto.drawImage).toHaveBeenCalledWith(expect.anything(), 5, 20, 25, 60, 0, 0, 25, 60);
    obterContexto.mockRestore();
    gerarDataUri.mockRestore();
  });
});

describe('posição das anotações sobre a foto', () => {
  const foto = { largura: 600, altura: 400 };
  const vestigio = { x: 40, y: 55 };
  const recortada: AjustesFigura = { ...criarAjustesIniciais(), corte: { x: 20, y: 30, largura: 45, altura: 40 } };
  const esperarPonto = (recebido: { x: number; y: number }, esperado: { x: number; y: number }, casas = 3) => {
    expect(recebido.x).toBeCloseTo(esperado.x, casas);
    expect(recebido.y).toBeCloseTo(esperado.y, casas);
  };

  it.each([0, 90, -90, 180, 12.5, -37])('converte entre foto e resultado nos dois sentidos com giro de %s°', angulo => {
    for (const [espelharHorizontal, espelharVertical] of [[false, false], [true, false], [true, true]]) {
      const ajustes = { ...recortada, angulo, espelharHorizontal, espelharVertical };
      esperarPonto(resultadoParaFoto(fotoParaResultado(vestigio, ajustes, foto), ajustes, foto), vestigio);
    }
  });

  it.each([0, 90, 30])('espelha o que está visível e mantém a área recortada com giro de %s°', angulo => {
    const ajustes = { ...recortada, angulo };
    const antes = fotoParaResultado(vestigio, ajustes, foto);
    esperarPonto(fotoParaResultado(vestigio, espelharFigura(ajustes, 'horizontal'), foto), { x: 100 - antes.x, y: antes.y });
    esperarPonto(fotoParaResultado(vestigio, espelharFigura(ajustes, 'vertical'), foto), { x: antes.x, y: 100 - antes.y });
    esperarPonto(fotoParaResultado(vestigio, espelharFigura(espelharFigura(ajustes, 'horizontal'), 'horizontal'), foto), antes);
  });

  it('gira mantendo o recorte sobre a mesma parte da foto', () => {
    const centro = resultadoParaFoto({ x: 50, y: 50 }, recortada, foto);
    for (const angulo of [90, 180, -90, 8]) {
      esperarPonto(resultadoParaFoto({ x: 50, y: 50 }, girarFigura(recortada, angulo, foto), foto), centro, 2);
    }
    expect(girarFigura(criarAjustesIniciais(), 45, foto).corte).toEqual({ x: 0, y: 0, largura: 100, altura: 100 });
  });

  it.each([[600, 400], [400, 600], [900, 200]])('remove os cantos brancos de uma foto %s × %s', (largura, altura) => {
    for (const angulo of [3, -20, 45, 80, 135]) {
      const ajustes = { ...criarAjustesIniciais(), angulo, corte: corteSemCantos({ largura, altura }, angulo) };
      for (const canto of [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]) {
        const naFoto = resultadoParaFoto(canto, ajustes, { largura, altura });
        expect(Math.min(naFoto.x, naFoto.y)).toBeGreaterThanOrEqual(0);
        expect(Math.max(naFoto.x, naFoto.y)).toBeLessThanOrEqual(100);
      }
    }
    expect(corteSemCantos({ largura, altura }, 90)).toEqual({ x: 0, y: 0, largura: 100, altura: 100 });
  });

  it('desenha o marcador no ponto em que o canvas põe o vestígio', async () => {
    let matriz = new MatrizAfim();
    let daFoto: MatrizAfim | null = null;
    let origemCorte = { x: 0, y: 0 };
    const arcos: Array<{ x: number; y: number }> = [];
    const contexto = {
      fillRect: vi.fn(), beginPath: vi.fn(), fill: vi.fn(), stroke: vi.fn(), fillText: vi.fn(),
      translate: (x: number, y: number) => { matriz = matriz.compor(1, 0, 0, 1, x, y); },
      rotate: (r: number) => { matriz = matriz.compor(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0); },
      scale: (x: number, y: number) => { matriz = matriz.compor(x, 0, 0, y, 0, 0); },
      drawImage: (_fonte: unknown, x: number, y: number, ...resto: number[]) => {
        if (resto.length === 0) daFoto = matriz.compor(1, 0, 0, 1, x, y);
        else origemCorte = { x, y };
      },
      arc: (x: number, y: number) => { arcos.push({ x, y }); },
    };
    const simular = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    const codificar = simularCodificacao();
    const marcador: MarcacaoFigura = { id: 'n', tipo: 'numero', pontos: [vestigio], cor: 'vermelho', tamanho: 'medio', numero: 1 };
    await gerarFiguraEditada(criarImagem(600, 400), 'data:image/png;base64,AAAA', { ...recortada, angulo: 25, espelharHorizontal: true, marcacoes: [marcador] });
    const esperado = daFoto!.aplicar(vestigio.x / 100 * 600, vestigio.y / 100 * 400);
    expect(arcos).toHaveLength(1);
    // O recorte é arredondado para pixels inteiros.
    expect(Math.abs(arcos[0].x - (esperado.x - origemCorte.x))).toBeLessThan(1.5);
    expect(Math.abs(arcos[0].y - (esperado.y - origemCorte.y))).toBeLessThan(1.5);
    simular.mockRestore();
    codificar.mockRestore();
  });

  it('inverte as cores antes do giro, para os cantos continuarem brancos', async () => {
    const preenchimentos: string[] = [];
    const contexto = {
      fillStyle: '', setTransform: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(), putImageData: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, largura: number, altura: number) => ({ data: new Uint8ClampedArray(largura * altura * 4) })),
      fillRect: vi.fn(() => { preenchimentos.push(contexto.fillStyle); }),
    };
    const simular = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    const codificar = simularCodificacao();
    await gerarFiguraEditada(criarImagem(60, 40), 'data:image/png;base64,AAAA', { ...criarAjustesIniciais(), angulo: 10, tom: { inverter: true } });
    expect(preenchimentos).toEqual(['#ffffff']);
    expect(contexto.getImageData).toHaveBeenCalled();
    expect(Math.max(...contexto.putImageData.mock.invocationCallOrder)).toBeLessThan(contexto.fillRect.mock.invocationCallOrder[0]);
    simular.mockRestore();
    codificar.mockRestore();
  });

  it('leva textos do formato antigo para a foto sem mudá-los de lugar', () => {
    const antigo = { id: 'a', conteudo: 'A', x: 25, y: 70, tamanho: 'medio' as const, cor: 'branco' as const };
    const ajustes = { ...recortada, angulo: 90, textos: [antigo] };
    const [texto] = ancorarTextosNaFoto(ajustes, foto).textos!;
    expect(texto.referencia).toBe('imagem');
    esperarPonto(fotoParaResultado(texto, ajustes, foto), antigo);
    const ancorados = { ...ajustes, textos: [texto] };
    expect(ancorarTextosNaFoto(ancorados, foto)).toBe(ancorados);
  });

  it('redimensiona a forma pelo canto oposto e não deixa a marcação sair da figura', () => {
    const cantos = [{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 20 }, { x: 10, y: 20 }];
    const maior = moverPonto(cantos, 2, { x: 50, y: 40 });
    [{ x: 10, y: 10 }, { x: 50, y: 10 }, { x: 50, y: 40 }, { x: 10, y: 40 }].forEach((canto, indice) => { esperarPonto(maior[indice], canto); });
    const [deslocado] = deslocarPontos([vestigio], { x: 500, y: 0 }, recortada, foto);
    esperarPonto(fotoParaResultado(deslocado, recortada, foto), { x: 100, y: fotoParaResultado(vestigio, recortada, foto).y });
  });

  it('segue do maior número, sem reaproveitar o de um marcador excluído', () => {
    const marcador = (numero: number): MarcacaoFigura => ({ id: String(numero), tipo: 'numero', pontos: [vestigio], cor: 'azul', tamanho: 'medio', numero });
    expect(proximoNumero([])).toBe(1);
    expect(proximoNumero([marcador(1), marcador(4)])).toBe(5);
  });

  it('grava só ajustes com efeito e conserva a nota desligada enquanto houver tratamento', () => {
    expect(enxugarAjustes({ ...criarAjustesIniciais(), tom: { brilho: 0, cinza: false }, marcacoes: [], textos: [], informarTratamento: false })).toEqual(criarAjustesIniciais());
    expect(enxugarAjustes({ ...criarAjustesIniciais(), tom: { brilho: 10, contraste: 0 } }).tom).toEqual({ brilho: 10 });
    // Figura de laudo reaberto: já tratada, mas sem registro dos ajustes.
    expect(enxugarAjustes({ ...criarAjustesIniciais(['cinza']), informarTratamento: false })).toMatchObject({ tratamentosAnteriores: ['cinza'], informarTratamento: false });
  });
});

/** Transformação afim acumulada, na mesma ordem do canvas. */
class MatrizAfim {
  constructor(private readonly m: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0]) {}
  compor(a: number, b: number, c: number, d: number, e: number, f: number): MatrizAfim {
    const [ma, mb, mc, md, me, mf] = this.m;
    return new MatrizAfim([ma * a + mc * b, mb * a + md * b, ma * c + mc * d, mb * c + md * d, ma * e + mc * f + me, mb * e + md * f + mf]);
  }
  aplicar(x: number, y: number): { x: number; y: number } {
    const [a, b, c, d, e, f] = this.m;
    return { x: a * x + c * y + e, y: b * x + d * y + f };
  }
}
