import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorFiguraDialog } from '../../renderer/components/laudo/EditorFiguraDialog';
import { dimensoesQuadro, fotoParaResultado } from '../../renderer/features/figuras/edicao/geometria';
import type { AjustesFigura } from '../../shared/types/imagem-laudo.types';

const NEUTROS: AjustesFigura = { angulo: 0, espelharHorizontal: false, espelharVertical: false, corte: { x: 0, y: 0, largura: 100, altura: 100 } };

const simularCodificacao = () => vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
  .mockImplementation((retorno, tipo) => retorno(new Blob([new Uint8Array(3)], { type: tipo })));

describe('recorte visual de figura', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('seleciona por arraste na prévia reduzida e aplica o corte à imagem original', async () => {
    class ImagemSimulada {
      width = 600;
      height = 400;
      src = '';
      async decode() { return undefined; }
    }
    vi.stubGlobal('Image', ImagemSimulada);
    const contexto = {
      setTransform: vi.fn(), fillStyle: '', fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    simularCodificacao();
    const aplicar = vi.fn<(dataUri: string, ajustes: AjustesFigura) => void>();
    render(<EditorFiguraDialog aberto origem="data:image/jpeg;base64,AAAA" onAbertoChange={vi.fn()} onAplicar={aplicar} />);

    const selecao = await screen.findByLabelText('Área de recorte da figura');
    vi.spyOn(selecao, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 100, y: 60, width: 300, height: 200 }));
    Object.defineProperty(selecao, 'setPointerCapture', { value: vi.fn() });
    Object.defineProperty(selecao, 'releasePointerCapture', { value: vi.fn() });
    fireEvent.pointerDown(selecao, { button: 0, pointerId: 1, clientX: 130, clientY: 80 });
    fireEvent.pointerMove(selecao, { pointerId: 1, clientX: 280, clientY: 180 });
    fireEvent.pointerUp(selecao, { pointerId: 1, clientX: 280, clientY: 180 });

    expect(screen.getByRole('button', { name: 'Remover recorte' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Aplicar ajustes' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar ajustes' }));
    await waitFor(() => expect(aplicar).toHaveBeenCalledWith('data:image/jpeg;base64,AAAA', expect.objectContaining({
      corte: { x: 10, y: 10, largura: 50, altura: 50 },
    })));
    expect(contexto.drawImage).toHaveBeenLastCalledWith(expect.anything(), 60, 40, 300, 200, 0, 0, 300, 200);
  });

  it('reabre com o giro salvo e permite restaurar a orientação original', async () => {
    class ImagemSimulada {
      width = 600;
      height = 400;
      src = '';
      async decode() { return undefined; }
    }
    vi.stubGlobal('Image', ImagemSimulada);
    const contexto = {
      setTransform: vi.fn(), fillStyle: '', fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    simularCodificacao();
    const aplicar = vi.fn<(dataUri: string, ajustes: AjustesFigura) => void>();
    const ajustes: AjustesFigura = { angulo: 90, espelharHorizontal: true, espelharVertical: false,
      corte: { x: 10, y: 5, largura: 70, altura: 85 } };
    render(<EditorFiguraDialog aberto origem="data:image/jpeg;base64,AAAA" ajustesIniciais={ajustes}
      onAbertoChange={vi.fn()} onAplicar={aplicar} />);

    expect(await screen.findByRole('spinbutton', { name: 'Ângulo (graus)' })).toHaveValue(90);
    expect(screen.getByRole('button', { name: 'Remover recorte' })).toBeTruthy();
    await waitFor(() => expect(contexto.rotate).toHaveBeenCalledWith(Math.PI / 2));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Aplicar ajustes' })).toBeEnabled());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Aplicar ajustes' })); });
    await waitFor(() => expect(aplicar).toHaveBeenCalledWith('data:image/jpeg;base64,AAAA', ajustes));

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Restaurar imagem' })); });
    expect(screen.getByRole('spinbutton', { name: 'Ângulo (graus)' })).toHaveValue(0);
    expect(screen.queryByRole('button', { name: 'Remover recorte' })).toBeNull();
  });

  it('normaliza a rotação e permite criar, mover, formatar e excluir textos sem decodificar novamente', async () => {
    const decodificar = vi.fn(async () => undefined);
    class ImagemSimulada { width = 600; height = 400; src = ''; decode = decodificar; }
    vi.stubGlobal('Image', ImagemSimulada);
    const contexto = { setTransform: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(),
      measureText: vi.fn((texto: string) => ({ width: texto.length * 7 })), strokeText: vi.fn(), fillText: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    simularCodificacao();
    const aplicar = vi.fn<(dataUri: string, ajustes: AjustesFigura) => void>();
    const fechar = vi.fn();
    const iniciais: AjustesFigura = { angulo: -270, espelharHorizontal: false, espelharVertical: false, corte: { x: 0, y: 0, largura: 100, altura: 100 } };
    render(<EditorFiguraDialog aberto origem="foto" ajustesIniciais={iniciais} onAplicar={aplicar} onAbertoChange={fechar} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Aplicar ajustes' })).toBeEnabled());
    expect(screen.getByRole('spinbutton', { name: 'Ângulo (graus)' })).toHaveValue(90);
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '0');
    fireEvent.click(screen.getByRole('button', { name: '90° à direita' }));
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '-12.5' } });
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '-12.5');
    fireEvent.click(screen.getByRole('button', { name: 'Horizontal' }));
    expect(screen.getByRole('button', { name: 'Horizontal' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Texto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar texto' }));
    expect(screen.getByRole('textbox', { name: /Conteúdo do texto/ })).toHaveFocus();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Amostra\n01' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Vermelho' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Grande' }));
    const anotacao = await screen.findByRole('button', { name: 'Mover texto 1' });
    const superficie = screen.getByLabelText('Textos sobre a figura');
    vi.spyOn(superficie, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 300, height: 200 }));
    Object.defineProperty(superficie, 'setPointerCapture', { value: vi.fn() });
    Object.defineProperty(superficie, 'releasePointerCapture', { value: vi.fn() });
    const alvo = anotacao.querySelector('[data-anotacao]')!;
    fireEvent.pointerDown(alvo, { button: 0, pointerId: 1, clientX: 150, clientY: 100 });
    fireEvent.pointerUp(alvo, { pointerId: 1, clientX: 180, clientY: 120 });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar ajustes' }));
    await waitFor(() => expect(aplicar).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      angulo: 12.5, espelharHorizontal: true,
      textos: [expect.objectContaining({ conteudo: 'Amostra\n01', referencia: 'imagem', tamanho: 'grande', cor: 'vermelho' })],
    })));
    // O texto acompanha o arraste de 30 × 20 px na área visível, que tem 200 px de altura.
    const salvos = aplicar.mock.calls[0]![1];
    const foto = { largura: 600, altura: 400 };
    const quadro = dimensoesQuadro(foto, salvos.angulo);
    const posicao = fotoParaResultado(salvos.textos![0]!, salvos, foto);
    expect(posicao.x).toBeCloseTo(50 + 30 / (200 * quadro.largura / quadro.altura) * 100, 0);
    expect(posicao.y).toBeCloseTo(60, 0);
    expect(decodificar).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir texto' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(fechar).toHaveBeenCalledWith(false);
    expect(aplicar).toHaveBeenCalledTimes(1);
  });

  it('reabre textos salvos e restaura a imagem sem manter anotações', async () => {
    class ImagemSimulada { width = 600; height = 400; src = ''; async decode() { return undefined; } }
    vi.stubGlobal('Image', ImagemSimulada);
    const contexto = { setTransform: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(),
      measureText: vi.fn(() => ({ width: 30 })), strokeText: vi.fn(), fillText: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexto as unknown as CanvasRenderingContext2D);
    simularCodificacao();
    const aplicar = vi.fn();
    render(<EditorFiguraDialog aberto origem="foto" onAplicar={aplicar} onAbertoChange={vi.fn()} ajustesIniciais={{
      angulo: 0, espelharHorizontal: false, espelharVertical: false, corte: { x: 0, y: 0, largura: 100, altura: 100 },
      textos: [{ id: 'salvo', conteudo: 'Rótulo salvo', x: 50, y: 50, tamanho: 'medio', cor: 'branco' }],
    }} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Texto (1)' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Texto (1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Texto 1' }));
    expect(screen.getByRole('textbox')).toHaveValue('Rótulo salvo');
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar imagem' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Aplicar ajustes' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar ajustes' }));
    await waitFor(() => expect(aplicar).toHaveBeenCalledWith(expect.any(String), expect.not.objectContaining({ textos: expect.anything() })));
  });
});

describe('luz e cor, histórico e saída do editor', () => {
  beforeEach(() => {
    vi.stubGlobal('Image', class { width = 60; height = 40; src = ''; async decode() { return undefined; } });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      setTransform: vi.fn(), fillRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), drawImage: vi.fn(), putImageData: vi.fn(),
      getImageData: (_x: number, _y: number, largura: number, altura: number) => ({ data: new Uint8ClampedArray(largura * altura * 4) }),
    } as unknown as CanvasRenderingContext2D);
    simularCodificacao();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const abrir = async (ajustesIniciais?: AjustesFigura, onAplicar = vi.fn<(dataUri: string, ajustes: AjustesFigura) => Promise<void>>(async () => undefined)) => {
    const fechar = vi.fn();
    render(<EditorFiguraDialog aberto origem="data:image/jpeg;base64,AAAA" ajustesIniciais={ajustesIniciais} onAbertoChange={fechar} onAplicar={onAplicar} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Aplicar ajustes' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Luz e cor' }));
    return { fechar, onAplicar };
  };
  const campo = (nome: string) => screen.getByRole('spinbutton', { name: `${nome}: valor` });
  const digitar = (nome: string, ...valores: string[]) => {
    fireEvent.focus(campo(nome));
    valores.forEach(value => fireEvent.change(campo(nome), { target: { value } }));
    fireEvent.blur(campo(nome));
  };
  const opcaoNota = () => screen.queryByRole('switch', { name: 'Informar o tratamento abaixo da legenda' });
  const aplicar = () => fireEvent.click(screen.getByRole('button', { name: 'Aplicar ajustes' }));

  it('aplica o ajuste e oferece a nota, ligada por padrão, só quando há tratamento', async () => {
    const { fechar, onAplicar } = await abrir();
    expect(opcaoNota()).toBeNull();
    digitar('Brilho', '30');
    expect(opcaoNota()).toBeChecked();
    aplicar();
    await waitFor(() => expect(fechar).toHaveBeenCalledWith(false));
    expect(onAplicar).toHaveBeenCalledWith('data:image/jpeg;base64,AAAA', { ...NEUTROS, tom: { brilho: 30 } });
  });

  it('desliga a nota, inclusive na figura já tratada que não tem registro dos ajustes', async () => {
    const { onAplicar } = await abrir({ ...NEUTROS, tratamentosAnteriores: ['cinza'] });
    expect(opcaoNota()).toBeChecked();
    fireEvent.click(opcaoNota()!);
    aplicar();
    await waitFor(() => expect(onAplicar).toHaveBeenCalledWith(expect.any(String), { ...NEUTROS, tratamentosAnteriores: ['cinza'], informarTratamento: false }));
  });

  it('desfaz e refaz uma digitação como um só passo e ignora valor fora da faixa', async () => {
    await abrir();
    digitar('Contraste', '2', '25', '250');
    expect(campo('Contraste')).toHaveValue(25);
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(campo('Contraste')).toHaveValue(0);
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Refazer' }), { key: 'y', ctrlKey: true });
    expect(campo('Contraste')).toHaveValue(25);
  });

  it('pede confirmação para descartar alterações e fecha direto quando não há', async () => {
    const { fechar, onAplicar } = await abrir();
    digitar('Brilho', '30');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar editando' }));
    expect(fechar).not.toHaveBeenCalled();
    expect(campo('Brilho')).toHaveValue(30);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(fechar).toHaveBeenCalledWith(false);
    expect(onAplicar).not.toHaveBeenCalled();

    cleanup();
    const semMudanca = await abrir();
    digitar('Brilho', '30', '0');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(semMudanca.fechar).toHaveBeenCalledWith(false);
  });

  it('mantém o editor aberto com os ajustes quando a gravação falha e permite tentar de novo', async () => {
    const onAplicar = vi.fn<(dataUri: string, ajustes: AjustesFigura) => Promise<void>>().mockRejectedValueOnce(new Error('Sem espaço em disco.')).mockResolvedValue(undefined);
    const { fechar } = await abrir(undefined, onAplicar);
    digitar('Brilho', '30');
    aplicar();
    expect(await screen.findByText('Sem espaço em disco.')).toBeInTheDocument();
    expect(fechar).not.toHaveBeenCalled();
    expect(campo('Brilho')).toHaveValue(30);
    aplicar();
    await waitFor(() => expect(fechar).toHaveBeenCalledWith(false));
    expect(onAplicar).toHaveBeenCalledTimes(2);
  });
});
