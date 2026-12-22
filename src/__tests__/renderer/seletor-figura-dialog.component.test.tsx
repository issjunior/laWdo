import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SeletorFiguraDialog } from '@/components/laudo/SeletorFiguraDialog';

const figuraOriginal = {
  id: 'figura-original',
  url: 'data:image/png;base64,AA==',
  thumbnailUrl: 'data:image/png;base64,AA==',
  legenda: 'Vista geral do objeto',
  numero_figura: 1,
  sequencia: 1,
  created_at: '',
  dummy: true,
};

const imagemDisponivel = {
  id: 'imagem-nova',
  url: 'data:image/png;base64,BB==',
  thumbnailUrl: 'data:image/png;base64,BB==',
  legenda: 'Nome sugerido pelo arquivo',
  numero_figura: 1,
  sequencia: 1,
  created_at: '',
  nomeArquivo: 'foto-rep.png',
};

describe('SeletorFiguraDialog', () => {
  it.each([{ imagens: [] }, { imagens: [imagemDisponivel] }])('oferece buscas no GDL e local na substituição com $imagens.length imagens', ({ imagens }) => {
    const aoBuscar = vi.fn();
    const aoCarregarArquivo = vi.fn().mockResolvedValue(undefined);
    const aoConfirmar = vi.fn();
    render(<SeletorFiguraDialog laudoId="laudo-teste" aberto figuraAlvo={figuraOriginal}
      imagens={imagens} imagemSelecionadaId={null} onAbertoChange={vi.fn()}
      onSelecionar={vi.fn()} onConfirmar={aoConfirmar} onBuscarGdl={aoBuscar} onCarregarArquivo={aoCarregarArquivo} />);
    fireEvent.click(screen.getByRole('button', { name: 'Buscar no GDL' }));
    expect(aoBuscar).toHaveBeenCalledTimes(1);
    expect(aoConfirmar).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Buscar localmente' })).toBeInTheDocument();
    const arquivo = new File(['imagem'], 'figura-local.png', { type: 'image/png' });
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [arquivo] } });
    expect(aoCarregarArquivo).toHaveBeenCalledWith(arquivo);
  });

  it('oferece prévia e legenda da imagem na inserção, sem confirmar ao cancelar', () => {
    const onConfirmar = vi.fn();
    const onAbertoChange = vi.fn();
    render(
      <SeletorFiguraDialog
        modo="inserir"
        laudoId="laudo-teste"
        aberto
        figuraAlvo={null}
        imagens={[imagemDisponivel]}
        imagemSelecionadaId="imagem-nova"
        onAbertoChange={onAbertoChange}
        onSelecionar={vi.fn()}
        onConfirmar={onConfirmar}
        onBuscarGdl={vi.fn()}
      />,
    );
    expect(screen.getByText('Prévia da figura')).toBeInTheDocument();
    expect(screen.getByLabelText('Legenda da nova figura')).toHaveValue('Nome sugerido pelo arquivo');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onAbertoChange).toHaveBeenCalledWith(false);
    expect(onConfirmar).not.toHaveBeenCalled();
  });
  it('replica e permite editar a legenda da figura original antes de confirmar', () => {
    const onConfirmar = vi.fn();
    render(
      <SeletorFiguraDialog
        laudoId="laudo-teste"
        aberto
        figuraAlvo={figuraOriginal}
        imagens={[imagemDisponivel]}
        imagemSelecionadaId="imagem-nova"
        onAbertoChange={vi.fn()}
        onSelecionar={vi.fn()}
        onConfirmar={onConfirmar}
        onBuscarGdl={vi.fn()}
      />,
    );

    const legenda = screen.getByLabelText('Legenda da nova figura');
    expect(screen.getByText('Substituir Figuras')).toBeInTheDocument();
    expect(screen.getByLabelText('Figura original será substituída pela nova figura')).toBeInTheDocument();
    expect(legenda).toHaveValue('Vista geral do objeto');
    fireEvent.change(legenda, { target: { value: 'Vista frontal do objeto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Substituir figura' }));

    expect(onConfirmar).toHaveBeenCalledWith('Vista frontal do objeto', undefined);
  });

  it('exclui a figura original pelo mesmo diálogo de substituição', async () => {
    const onExcluirFigura = vi.fn().mockResolvedValue(true);
    const onAbertoChange = vi.fn();
    vi.stubGlobal('confirm', vi.fn(() => true));
    try {
      render(
        <SeletorFiguraDialog
          laudoId="laudo-teste"
          aberto
          figuraAlvo={figuraOriginal}
          imagens={[imagemDisponivel]}
          imagemSelecionadaId="imagem-nova"
          onAbertoChange={onAbertoChange}
          onSelecionar={vi.fn()}
          onConfirmar={vi.fn()}
          onBuscarGdl={vi.fn()}
          onExcluirFigura={onExcluirFigura}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Excluir figura' }));

      await waitFor(() => expect(onExcluirFigura).toHaveBeenCalledOnce());
      expect(onAbertoChange).toHaveBeenCalledWith(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('gera uma legenda da nova figura por IA', async () => {
    const gerar = vi.fn().mockResolvedValue({ tipo: 'texto', texto: 'Vista lateral da arma apreendida' });
    const aplicar = vi.fn();
    render(
      <SeletorFiguraDialog
        laudoId="laudo-teste"
        aberto
        figuraAlvo={figuraOriginal}
        imagens={[imagemDisponivel]}
        imagemSelecionadaId="imagem-nova"
        onAbertoChange={vi.fn()}
        onSelecionar={vi.fn()}
        onConfirmar={vi.fn()}
        onBuscarGdl={vi.fn()}
        legendaIa={{ gerar, aplicar, cancelar: vi.fn() }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Descrição com IA' }));

    await waitFor(() => expect(screen.getByLabelText('Legenda da nova figura')).toHaveValue('Vista lateral da arma apreendida'));
    expect(gerar).toHaveBeenCalledWith('imagem-nova', undefined);
    expect(aplicar).not.toHaveBeenCalled();
  });
});
