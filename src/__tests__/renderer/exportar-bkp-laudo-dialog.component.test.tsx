import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportarBkpLaudoDialog } from '@/components/laudo/ExportarBkpLaudoDialog';

const laudoOriginal = window.ipcAPI.laudo;
const exportarBkp = vi.fn();
const SENHA = 'senha-de-teste';

beforeEach(() => {
  exportarBkp.mockReset().mockResolvedValue({ success: true });
  Object.assign(window.ipcAPI, { laudo: { ...laudoOriginal, exportarBkp } });
});

afterEach(() => {
  cleanup();
  Object.assign(window.ipcAPI, { laudo: laudoOriginal });
});

function dialogo(propriedades: Partial<Parameters<typeof ExportarBkpLaudoDialog>[0]> = {}) {
  return <ExportarBkpLaudoDialog aberto laudoId="laudo-1" emAndamento onAbertoChange={() => {}} {...propriedades} />;
}

function preencher(senha = SENHA, confirmacao = senha) {
  fireEvent.change(screen.getByLabelText('Senha do arquivo'), { target: { value: senha } });
  fireEvent.change(screen.getByLabelText('Confirme a senha'), { target: { value: confirmacao } });
}

const botaoExportar = () => screen.getByRole('button', { name: 'Exportar' });

describe('ExportarBkpLaudoDialog', () => {
  it('informa no próprio campo que a senha é do arquivo, o mínimo e que não há recuperação', () => {
    render(dialogo());
    expect(screen.getByLabelText('Senha do arquivo')).toHaveAccessibleDescription(
      'Senha própria deste arquivo, não a de acesso ao laWdo. Mínimo de 8 caracteres; não pode ser recuperada.');
  });

  it('só libera a exportação com senha suficiente e confirmação igual', () => {
    render(dialogo());
    preencher('1234567');
    expect(botaoExportar()).toBeDisabled();
    preencher(SENHA, `${SENHA}x`);
    expect(screen.getByText('As senhas não coincidem.')).toBeInTheDocument();
    expect(botaoExportar()).toBeDisabled();
    preencher('12345678');
    expect(botaoExportar()).toBeEnabled();
  });

  it.each([
    ['em andamento com a caixa marcada', true, false, true],
    ['em andamento com a caixa desmarcada', true, true, false],
    ['concluído, sem a caixa', false, false, false],
  ])('envia a escolha da conversa: %s', async (_caso, emAndamento, desmarcar, esperado) => {
    const aoMudar = vi.fn();
    render(dialogo({ emAndamento, onAbertoChange: aoMudar }));
    expect(screen.queryAllByRole('checkbox')).toHaveLength(emAndamento ? 1 : 0);
    if (desmarcar) fireEvent.click(screen.getByRole('checkbox'));
    preencher();
    fireEvent.click(botaoExportar());
    await waitFor(() => expect(exportarBkp).toHaveBeenCalledWith('laudo-1', SENHA, esperado));
    await waitFor(() => expect(aoMudar).toHaveBeenCalledWith(false));
  });

  it('avisa sobre a falha da conversa somente quando ela acompanha o arquivo', () => {
    render(dialogo({ falhaConversa: 'Não foi possível salvar a conversa neste computador.' }));
    expect(screen.getByText(/pode estar desatualizada/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.queryByText(/pode estar desatualizada/)).not.toBeInTheDocument();
  });

  it('permanece aberto quando o destino é cancelado ou a exportação falha', async () => {
    const aoMudar = vi.fn();
    render(dialogo({ onAbertoChange: aoMudar }));
    preencher();
    exportarBkp.mockResolvedValueOnce({ success: false, canceled: true });
    fireEvent.click(botaoExportar());
    await waitFor(() => expect(botaoExportar()).toBeEnabled());
    exportarBkp.mockResolvedValueOnce({ success: false, error: 'Disco cheio.' });
    fireEvent.click(botaoExportar());
    expect(await screen.findByText('Disco cheio.')).toBeInTheDocument();
    expect(aoMudar).not.toHaveBeenCalled();
  });

  it('não retém a senha depois de fechado', () => {
    const { rerender } = render(dialogo());
    preencher();
    rerender(dialogo({ aberto: false }));
    rerender(dialogo());
    expect(screen.getByLabelText('Senha do arquivo')).toHaveValue('');
    expect(screen.getByLabelText('Confirme a senha')).toHaveValue('');
  });
});
