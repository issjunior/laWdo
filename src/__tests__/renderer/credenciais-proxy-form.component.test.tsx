import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CredenciaisProxyForm } from '@/components/rede/CredenciaisProxyForm';

const { toast } = vi.hoisted(() => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('sonner', () => ({ toast }));

const SEM_CREDENCIAIS = { credenciaisConfiguradas: false, credenciaisRecusadas: false, protegida: true };
const COM_CREDENCIAIS = { credenciaisConfiguradas: true, credenciaisRecusadas: false, usuario: 'ana', protegida: true };
const RECUSADAS = { credenciaisConfiguradas: true, credenciaisRecusadas: true, protegida: true, ultimoDesafio: { esquema: 'ntlm', host: 'proxy.local', porta: 8080, realm: 'corp', registradoEm: '2024-01-01T00:00:00.000Z' } };

const rede = {
  estadoProxy: vi.fn(),
  salvarCredenciaisProxy: vi.fn(),
  removerCredenciaisProxy: vi.fn(),
};

function campo(rotulo: string) {
  return screen.getByLabelText(rotulo) as HTMLInputElement;
}

async function carregarCom(estado: unknown) {
  rede.estadoProxy.mockResolvedValue({ success: true, data: estado });
  render(<CredenciaisProxyForm />);
  await screen.findByText(estado === SEM_CREDENCIAIS ? 'Não configurada' : 'Configurada');
}

describe('CredenciaisProxyForm', () => {
  beforeEach(() => {
    toast.error.mockClear();
    toast.success.mockClear();
    rede.estadoProxy.mockReset();
    rede.salvarCredenciaisProxy.mockReset();
    rede.removerCredenciaisProxy.mockReset();
    Object.assign(window.ipcAPI, { rede });
  });

  it('mostra o estado não configurado e não oferece remoção', async () => {
    await carregarCom(SEM_CREDENCIAIS);

    expect(screen.queryByRole('button', { name: /Remover credenciais/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Salvar credenciais' })).toBeEnabled();
  });

  it('informa credenciais configuradas e permite removê-las', async () => {
    await carregarCom(COM_CREDENCIAIS);

    expect(screen.getByRole('button', { name: /Remover credenciais/ })).toBeEnabled();
    expect(campo('Usuário do proxy').value).toBe('ana');
    expect(campo('Senha do proxy').value).toBe('');
    expect(screen.getByText(/Preenchida e guardada com segurança/)).toBeInTheDocument();
  });

  it('exibe alerta quando o proxy recusou as credenciais e descreve o último desafio', async () => {
    await carregarCom(RECUSADAS);

    expect(screen.getByText('Credenciais recusadas')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('proxy.local:8080, método ntlm. Use o formato DOMINIO\\usuario.');
  });

  it('não envia o formulário sem usuário e senha', async () => {
    await carregarCom(SEM_CREDENCIAIS);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar credenciais' }));

    expect(await screen.findByText('Informe o usuário do proxy')).toBeInTheDocument();
    expect(screen.getByText('Informe a senha do proxy')).toBeInTheDocument();
    expect(rede.salvarCredenciaisProxy).not.toHaveBeenCalled();
  });

  it('salva as credenciais, limpa a senha do campo e confirma com toast', async () => {
    await carregarCom(SEM_CREDENCIAIS);
    rede.salvarCredenciaisProxy.mockResolvedValue({ success: true, data: COM_CREDENCIAIS });

    fireEvent.change(campo('Usuário do proxy'), { target: { value: '  DOM\\ana  ' } });
    fireEvent.change(campo('Senha do proxy'), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar credenciais' }));

    await waitFor(() => expect(rede.salvarCredenciaisProxy).toHaveBeenCalledWith('DOM\\ana', 'segredo'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Configurada')).toBeInTheDocument();
    expect(campo('Senha do proxy').value).toBe('');
  });

  it('mostra o erro devolvido pelo backend sem alterar o estado', async () => {
    await carregarCom(SEM_CREDENCIAIS);
    rede.salvarCredenciaisProxy.mockResolvedValue({ success: false, error: 'Falha ao gravar.' });

    fireEvent.change(campo('Usuário do proxy'), { target: { value: 'ana' } });
    fireEvent.change(campo('Senha do proxy'), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar credenciais' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Falha ao gravar.'));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByText('Não configurada')).toBeInTheDocument();
  });

  it('trata exceção do canal como erro visível', async () => {
    await carregarCom(SEM_CREDENCIAIS);
    rede.salvarCredenciaisProxy.mockRejectedValue(new Error('IPC indisponível'));

    fireEvent.change(campo('Usuário do proxy'), { target: { value: 'ana' } });
    fireEvent.change(campo('Senha do proxy'), { target: { value: 'segredo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar credenciais' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('IPC indisponível'));
  });

  it('alterna a visibilidade da senha', async () => {
    await carregarCom(SEM_CREDENCIAIS);
    const senha = campo('Senha do proxy');
    expect(senha.type).toBe('password');
    fireEvent.change(senha, { target: { value: 'segredo' } });

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(senha.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Ocultar senha' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pede confirmação antes de remover e só então chama o canal', async () => {
    await carregarCom(COM_CREDENCIAIS);
    rede.removerCredenciaisProxy.mockResolvedValue({ success: true, data: SEM_CREDENCIAIS });

    fireEvent.click(screen.getByRole('button', { name: /Remover credenciais/ }));
    expect(await screen.findByText('Remover credenciais do proxy?')).toBeInTheDocument();
    expect(rede.removerCredenciaisProxy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(rede.removerCredenciaisProxy).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Não configurada')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Credenciais do proxy removidas.');
  });

  it('cancelar a confirmação mantém as credenciais', async () => {
    await carregarCom(COM_CREDENCIAIS);

    fireEvent.click(screen.getByRole('button', { name: /Remover credenciais/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByText('Remover credenciais do proxy?')).toBeNull());
    expect(rede.removerCredenciaisProxy).not.toHaveBeenCalled();
  });

  it('exibe erro quando a consulta inicial falha', async () => {
    rede.estadoProxy.mockResolvedValue({ success: false, error: 'Serviço indisponível.' });

    render(<CredenciaisProxyForm />);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Serviço indisponível.'));
    expect(screen.queryByText('Configurada')).toBeNull();
    expect(screen.queryByText('Não configurada')).toBeNull();
  });
});
