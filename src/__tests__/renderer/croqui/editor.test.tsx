import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITE_OBJETOS_CROQUI } from '@shared/croqui/documento';
import type { DocumentoCroqui } from '@shared/types/croqui.types';
import { EditorCroqui, type ControleEditorCroqui } from '@/components/croqui/EditorCroqui';
import { LimiteCroqui } from '@/components/croqui/LimiteCroqui';
import { criarDocumento, criarElemento } from '@/components/croqui/objetos';
import { usarIdentificadoresDistintos } from './identificadores';

const desenho = vi.hoisted(() => ({ falha: false }));

/** Como o react-konva, o palco mantém uma raiz React própria: erros dali não chegam sozinhos aos limites da página. */
vi.mock('@/components/croqui/konva', () => {
  function Stage({ children }: { children: ReactNode }) {
    const caixa = useRef<HTMLDivElement>(null);
    const raiz = useRef<ReturnType<typeof createRoot> | null>(null);
    useLayoutEffect(() => {
      raiz.current ??= createRoot(caixa.current!, { onUncaughtError: () => undefined });
      raiz.current.render(children);
    });
    return <div ref={caixa} data-testid="folha" />;
  }
  const Grupo = ({ children }: { children?: ReactNode }) => <>{children}</>;
  const Vazio = () => null;
  return {
    Stage, Layer: Grupo, Group: Grupo, Circle: Vazio, Ellipse: Vazio, Image: Vazio, Line: Vazio, Rect: Vazio, Shape: Vazio, Text: Vazio, Transformer: Vazio,
  };
});
vi.mock('@/components/croqui/ObjetoCena', async original => ({
  ...await original<typeof import('@/components/croqui/ObjetoCena')>(),
  ObjetoCena: () => {
    if (desenho.falha) throw new Error('desenho simulado');
    return <span>objeto desenhado</span>;
  },
}));
vi.mock('@/components/croqui/Miniatura', () => ({ Miniatura: () => null }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function montar(documento: DocumentoCroqui) {
  const onMudanca = vi.fn<(novo: DocumentoCroqui) => void>();
  const controle: Ref<ControleEditorCroqui> = createRef();
  render(
    <LimiteCroqui titulo="O desenho encontrou um problema" descricao="Continua disponível." acoes={tentar => <button type="button" onClick={tentar}>Tentar novamente</button>}>
      <EditorCroqui ref={controle} documentoInicial={documento} onMudanca={onMudanca} onSalvar={vi.fn()} cabecalho={null} />
    </LimiteCroqui>,
  );
  return onMudanca;
}
const comCones = (quantidade: number): DocumentoCroqui => {
  const cone = criarElemento('cone', { x: 10, y: 10 }, criarDocumento());
  return { ...criarDocumento(), objetos: Array.from({ length: quantidade }, (_, i) => ({ ...cone, id: `cone-${i}` })) };
};
const inserir = (termo: string) => {
  const busca = screen.getByLabelText('Buscar objeto');
  fireEvent.change(busca, { target: { value: termo } });
  fireEvent.keyDown(busca, { key: 'Enter' });
};

beforeEach(() => {
  usarIdentificadoresDistintos();
  desenho.falha = false;
  vi.mocked(toast.error).mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

describe('inserção pelo painel', () => {
  it('insere o primeiro resultado da busca com Enter', async () => {
    const onMudanca = montar(criarDocumento());
    await act(async () => inserir('quebra-molas'));
    expect(onMudanca.mock.lastCall?.[0].objetos).toEqual([expect.objectContaining({ tipo: 'lombada' })]);
  });

  it('avisa e não insere além do limite que o contrato aceita', async () => {
    const onMudanca = montar(comCones(LIMITE_OBJETOS_CROQUI));
    await act(async () => inserir('cone'));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('limite de objetos'));
    expect(onMudanca).not.toHaveBeenCalled();
  });
});

describe('falha dentro da folha', () => {
  it('mostra a mensagem em vez da folha vazia e volta a desenhar na nova tentativa', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    desenho.falha = true;
    await act(async () => { montar(comCones(1)); });
    expect(screen.getByText('O desenho encontrou um problema')).toBeInTheDocument();
    expect(screen.queryByTestId('folha')).not.toBeInTheDocument();

    desenho.falha = false;
    await act(async () => { fireEvent.click(screen.getByText('Tentar novamente')); });
    expect(screen.getByText('objeto desenhado')).toBeInTheDocument();
    registro.mockRestore();
  });
});
