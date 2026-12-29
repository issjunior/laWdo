import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MargensPage } from '@/pages/MargensPage';

const configuracaoOriginal = window.ipcAPI.configuracao;
const obter = vi.fn();
const salvar = vi.fn();

beforeEach(() => {
  obter.mockReset().mockResolvedValue({ success: true, data: null });
  salvar.mockReset().mockResolvedValue({ success: true });
  Object.assign(window.ipcAPI, { configuracao: { ...configuracaoOriginal, obter, salvar } });
});
afterEach(() => { Object.assign(window.ipcAPI, { configuracao: configuracaoOriginal }); });

describe('selo das margens salvas', () => {
  it('mostra Padrão quando a configuração salva tem os valores padrão', async () => {
    obter.mockResolvedValue({ success: true, data: JSON.stringify({ top: 3.5, right: 2, bottom: 1.5, left: 3 }) });
    render(<MargensPage />);
    expect(await screen.findByText('Padrão')).toBeInTheDocument();
    expect(screen.queryByText('Personalizado')).not.toBeInTheDocument();
  });

  it('acompanha os valores salvos ao personalizar e ao voltar ao padrão', async () => {
    obter.mockResolvedValue({ success: true, data: JSON.stringify({ top: 4, right: 2, bottom: 1.5, left: 3 }) });
    render(<MargensPage />);
    expect(await screen.findByText('Personalizado')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Restaurar padrão' }));
    expect(screen.getByText('Personalizado')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar margens' }));
    expect(await screen.findByText('Padrão')).toBeInTheDocument();
  });
});

describe('mensagens de Margens do PDF', () => {
  it('confirma junto dos botões e retira a confirmação ao mudar um valor', async () => {
    render(<MargensPage />);
    const botao = await screen.findByRole('button', { name: 'Salvar margens' });
    fireEvent.click(botao);
    const confirmacao = await screen.findByRole('status');
    expect(confirmacao).toHaveTextContent('Margens salvas com sucesso.');
    expect(confirmacao.parentElement).toBe(botao.parentElement);

    fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '4' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('mostra a falha ao salvar junto dos botões e a retira na nova tentativa', async () => {
    salvar.mockResolvedValueOnce({ success: false, error: 'Banco indisponível.' });
    render(<MargensPage />);
    const botao = await screen.findByRole('button', { name: 'Salvar margens' });
    fireEvent.click(botao);
    const falha = (await screen.findByText('Banco indisponível.')).closest('[role="alert"]');
    expect(falha?.parentElement).toBe(botao.parentElement);

    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.click(botao);
    expect(await screen.findByRole('status')).toHaveTextContent('Margens salvas com sucesso.');
    expect(screen.queryByText('Banco indisponível.')).not.toBeInTheDocument();
  });

  it('mantém a falha de carregamento separada da falha ao salvar', async () => {
    obter.mockRejectedValue(new Error('Leitura recusada.'));
    render(<MargensPage />);
    const falha = (await screen.findByText('Não foi possível carregar as margens: Leitura recusada.')).closest('[role="alert"]');
    expect(falha?.parentElement).not.toBe(screen.getByRole('button', { name: 'Salvar margens' }).parentElement);
  });
});
