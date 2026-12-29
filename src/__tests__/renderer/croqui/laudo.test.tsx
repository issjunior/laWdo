import { act, render, renderHook, screen } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { forwardRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Editor } from 'tinymce';
import type { DocumentoCroqui, FiguraCroquiLaudo } from '@shared/types/croqui.types';
import { inserirFiguraNaSelecao, prepararImagemParaEditor } from '@/features/figuras/editor';
import { CroquiLaudoDialog } from '@/components/croqui/CroquiLaudoDialog';
import { avaliarPendenciasCroqui, useCroquiLaudo } from '@/hooks/useCroquiLaudo';
import { usarIdentificadoresDistintos } from './identificadores';

const documento: DocumentoCroqui = { formato: 'lawdo-croqui', versao: 1, id: 'doc', enquadramento: 'paisagem', objetos: [] };

/** O Konva não desenha em jsdom; o editor é substituído por um botão que altera o documento. */
vi.mock('@/components/croqui/EditorCroqui', () => ({
  EditorCroqui: forwardRef(function EditorSimulado({ cabecalho, onMudanca }: {
    cabecalho: React.ReactNode; onMudanca: (documento: DocumentoCroqui) => void;
  }, _ref) {
    return <>{cabecalho}<button type="button" onClick={() => onMudanca({ ...documento, enquadramento: 'retrato' })}>desenhar</button></>;
  }),
}));
vi.mock('@/contexts/AlteracoesPendentesContext', () => ({ useRegistrarAlteracoesPendentes: vi.fn() }));
vi.mock('@/features/figuras/editor', () => ({ prepararImagemParaEditor: vi.fn(), inserirFiguraNaSelecao: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const api = { listar: vi.fn(), obter: vi.fn(), criar: vi.fn(), salvar: vi.fn(), excluir: vi.fn(), registrarFigura: vi.fn() };
const resumo = (revisao = 1, figuras: FiguraCroquiLaudo[] = []) => (
  { id: 'c1', nome: 'Croqui 1', revisao, atualizadoEm: '2026-12-22 10:00:00', figuras }
);
const figura = (imagemId: string, original = '') => (
  `<figure class="laudo-figure" data-image-id="${imagemId}" data-figure-id="o-${imagemId}"${original && ` data-image-original-id="${original}"`}><img></figure>`
);

beforeEach(() => {
  usarIdentificadoresDistintos();
  Object.assign(window.ipcAPI, { croquiLaudo: api });
  Object.values(api).forEach(funcao => funcao.mockReset());
  vi.mocked(prepararImagemParaEditor).mockReset().mockResolvedValue('data:previa');
  vi.mocked(inserirFiguraNaSelecao).mockReset().mockReturnValue(true);
});

describe('pendências na conclusão', () => {
  const croquis = [
    { ...resumo(1, [{ imagemId: 'a', revisao: 1 }]), id: 'aplicado', nome: 'Aplicado' },
    { ...resumo(2, [{ imagemId: 'b', revisao: 1 }]), id: 'alterado', nome: 'Alterado' },
    { ...resumo(1, []), id: 'novo', nome: 'Nunca inserido' },
    { ...resumo(1, [{ imagemId: 'fora', revisao: 1 }]), id: 'removido', nome: 'Removido do texto' },
  ];

  it('conta figuras fora do laudo e com alterações, reconhecendo a imagem derivada', async () => {
    api.listar.mockResolvedValue({ success: true, data: croquis });
    const conteudo = figura('a-recortada', 'a') + figura('b');
    expect(await avaliarPendenciasCroqui('laudo', conteudo)).toEqual([
      { id: 'alterado', nome: 'Alterado', situacao: 'nao-aplicado' },
      { id: 'novo', nome: 'Nunca inserido', situacao: 'nao-inserido' },
      { id: 'removido', nome: 'Removido do texto', situacao: 'nao-inserido' },
    ]);
  });

  it('bloqueia quando não consegue listar os croquis', async () => {
    api.listar.mockResolvedValue({ success: false, error: 'Banco indisponível' });
    await expect(avaliarPendenciasCroqui('laudo', '')).rejects.toThrow('Banco indisponível');
  });
});

describe('inserção e atualização da figura', () => {
  function montar(html: string) {
    const corpo = document.createElement('div');
    corpo.innerHTML = `${html}<div data-laudo-secao-content="true"><p>texto</p></div>`;
    const paragrafo = corpo.querySelector('p')!;
    const intervalo = document.createRange();
    intervalo.setStart(paragrafo.firstChild!, 2);
    const editor = {
      removed: false, destroyed: false, getBody: () => corpo,
      selection: { getBookmark: () => ({}), moveToBookmark: vi.fn(), getRng: () => intervalo, getNode: () => paragrafo },
    } as unknown as Editor;
    const dependencias = {
      laudoId: 'laudo', editorUnico: true, sessaoEditor: 1, sessaoAtual: vi.fn(() => true),
      obterFontes: () => [{ editor, html: corpo.innerHTML }], obterEditorDoCursor: () => editor,
      executarOperacaoFigura: <T,>(operacao: () => Promise<T>) => operacao(),
      substituirFigura: vi.fn(() => true), concluirInsercao: vi.fn(),
    };
    const hook = renderHook(() => useCroquiLaudo(dependencias));
    act(() => hook.result.current.abrir());
    const aplicar = (figuras: FiguraCroquiLaudo[] = [], vincular = vi.fn(async () => true)) => (
      hook.result.current.aplicarFigura({ bytes: new Uint8Array([1]), nome: 'Croqui 1', figuras, vincular })
    );
    return { dependencias, aplicar, hook };
  }

  it('insere no cursor com a legenda de ilustração sem escala', async () => {
    const { aplicar, dependencias } = montar('');
    expect(await aplicar()).toEqual({ ok: true, atualizou: false });
    expect(vi.mocked(inserirFiguraNaSelecao).mock.calls[0][2]).toMatchObject({ legenda: 'Croqui 1 (ilustração sem escala)' });
    expect(dependencias.concluirInsercao).toHaveBeenCalledTimes(1);
  });

  it('atualiza somente a figura do próprio croqui, na mesma posição', async () => {
    const { aplicar, dependencias, hook } = montar(figura('a') + figura('b'));
    expect(hook.result.current.situarFigura([{ imagemId: 'b', revisao: 1 }])).toEqual({ revisao: 1, anotada: false });
    expect(await aplicar([{ imagemId: 'b', revisao: 1 }])).toEqual({ ok: true, atualizou: true });
    expect(dependencias.substituirFigura).toHaveBeenCalledTimes(1);
    expect(dependencias.substituirFigura).toHaveBeenCalledWith('b', expect.objectContaining({ ocorrenciaId: 'o-b' }), 'data:previa');
    expect(inserirFiguraNaSelecao).not.toHaveBeenCalled();
  });

  it('libera a altura fixada à mão para o novo recorte não distorcer a figura', async () => {
    const redimensionada = figura('a').replace('<img>', '<img width="320" height="240" style="height: 240px">');
    const { aplicar, dependencias } = montar(redimensionada);
    const editor = dependencias.obterEditorDoCursor();
    Object.assign(editor, {
      dom: {
        setStyle: (no: HTMLElement, nome: string, valor: string) => no.style.setProperty(nome, valor),
        setAttrib: (no: HTMLElement, nome: string) => no.removeAttribute(nome),
      },
    });

    expect(await aplicar([{ imagemId: 'a', revisao: 1 }])).toEqual({ ok: true, atualizou: true });
    const imagem = editor.getBody().querySelector('img')!;
    expect(imagem.hasAttribute('height')).toBe(false);
    expect(imagem.style.height).toBe('auto');
    expect(imagem.getAttribute('width')).toBe('320');
  });

  it('não altera o laudo se a sessão mudar durante a preparação', async () => {
    const { aplicar, dependencias } = montar('');
    vi.mocked(prepararImagemParaEditor).mockImplementation(async () => {
      dependencias.sessaoAtual.mockReturnValue(false);
      return 'data:previa';
    });
    expect(await aplicar()).toMatchObject({ ok: false, motivo: expect.stringContaining('mudou') });
    expect(inserirFiguraNaSelecao).not.toHaveBeenCalled();
  });

  it('não prepara a imagem sem conseguir vinculá-la ao croqui', async () => {
    const { aplicar } = montar('');
    expect(await aplicar([], vi.fn(async () => false))).toMatchObject({ ok: false });
    expect(prepararImagemParaEditor).not.toHaveBeenCalled();
  });
});

describe('falhas ao abrir', () => {
  const montar = () => render(<CroquiLaudoDialog laudoId="laudo" onFechar={vi.fn()} situarFigura={() => null} aplicarFigura={vi.fn()} />);
  const tentar = () => act(async () => { fireEvent.click(screen.getByText('Tentar novamente')); });

  it('mostra a falha da lista, sem ficar carregando, e tenta de novo', async () => {
    api.listar.mockResolvedValueOnce({ success: false, error: 'Banco indisponível' }).mockResolvedValue({ success: true, data: [] });
    montar();
    expect(await screen.findByText('Tentar novamente')).toBeInTheDocument();
    expect(screen.getByText(/Banco indisponível/)).toBeInTheDocument();
    expect(screen.queryByText(/Carregando croquis/)).not.toBeInTheDocument();
    await tentar();
    expect(screen.getByText('Criar croqui')).toBeInTheDocument();
  });

  it('não confunde o croqui que não abre com um laudo sem croquis', async () => {
    api.listar.mockResolvedValue({ success: true, data: [resumo()] });
    api.obter.mockResolvedValueOnce({ success: false, error: 'O rascunho está danificado.' })
      .mockResolvedValue({ success: true, data: { ...resumo(), documento } });
    montar();
    expect(await screen.findByText(/O rascunho está danificado/)).toBeInTheDocument();
    expect(screen.queryByText('Criar croqui')).not.toBeInTheDocument();
    await tentar();
    expect(screen.getByText('desenhar')).toBeInTheDocument();
  });
});

describe('rascunho automático', () => {
  async function abrir() {
    api.listar.mockResolvedValue({ success: true, data: [resumo()] });
    api.obter.mockResolvedValue({ success: true, data: { ...resumo(), documento } });
    const onFechar = vi.fn();
    render(<CroquiLaudoDialog laudoId="laudo" onFechar={onFechar} situarFigura={() => null} aplicarFigura={vi.fn()} />);
    await screen.findByText('desenhar');
    vi.useFakeTimers();
    return { onFechar, desenhar: () => fireEvent.click(screen.getByText('desenhar')) };
  }
  const esperar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  it('agrupa as alterações e grava uma vez com a revisão atual', async () => {
    api.salvar.mockResolvedValue({ success: true, data: resumo(2) });
    const { desenhar } = await abrir();
    desenhar();
    await esperar(1000);
    desenhar();
    await esperar(1000);
    expect(api.salvar).not.toHaveBeenCalled();
    await esperar(600);
    expect(api.salvar).toHaveBeenCalledTimes(1);
    expect(api.salvar).toHaveBeenCalledWith('laudo', 'c1', 1, 'Croqui 1', expect.objectContaining({ enquadramento: 'retrato' }));
    expect(screen.getByRole('status')).toHaveTextContent('Rascunho salvo');
    vi.useRealTimers();
  });

  it('mantém a edição aberta na falha e permite tentar de novo', async () => {
    api.salvar.mockResolvedValueOnce({ success: false, error: 'Disco cheio' }).mockResolvedValue({ success: true, data: resumo(2) });
    const { desenhar } = await abrir();
    desenhar();
    await esperar(1600);
    expect(screen.getByRole('status')).toHaveTextContent('Rascunho não salvo: Disco cheio');
    await act(async () => { fireEvent.click(screen.getByText('Tentar novamente')); });
    expect(screen.getByRole('status')).toHaveTextContent('Rascunho salvo');
    expect(api.salvar).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('salva como cópia o que está na tela quando o original mudou em outro lugar', async () => {
    api.salvar.mockResolvedValue({ success: false, error: 'O rascunho foi alterado em outro lugar.' });
    const { desenhar } = await abrir();
    desenhar();
    await esperar(1600);
    const copia = { ...resumo(), id: 'c2', nome: 'Cópia de Croqui 1' };
    api.criar.mockResolvedValue({ success: true, data: copia });
    api.obter.mockResolvedValue({ success: true, data: { ...copia, documento: { ...documento, enquadramento: 'retrato' } } });
    api.listar.mockResolvedValue({ success: true, data: [resumo(), copia] });
    await act(async () => { fireEvent.click(screen.getByText('Salvar como cópia')); });

    const [laudoId, nome, gravado] = api.criar.mock.calls[0];
    expect([laudoId, nome, gravado.enquadramento]).toEqual(['laudo', 'Cópia de Croqui 1', 'retrato']);
    expect(gravado.id).not.toBe(documento.id);
    expect(screen.getByLabelText('Nome do croqui')).toHaveValue('Cópia de Croqui 1');
    expect(screen.queryByText('Salvar como cópia')).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('não fecha sem confirmar quando o rascunho não pode ser gravado', async () => {
    api.salvar.mockResolvedValue({ success: false, error: 'Disco cheio' });
    const { desenhar, onFechar } = await abrir();
    desenhar();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Close' })); });
    expect(screen.getByText('Fechar sem salvar o rascunho?')).toBeInTheDocument();
    expect(onFechar).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
