import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PerfilPage } from '@/pages/PerfilPage';
import { CHAVE_USUARIO_SESSAO } from '@/lib/usuario-sessao';

vi.mock('@/components/avatar/AvatarUploadDialog', () => ({ AvatarUploadDialog: () => null }));

const userOriginal = window.ipcAPI.user;
const updateProfile = vi.fn();
const preencher = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const salvar = () => screen.getByRole('button', { name: 'Atualizar Perfil' });

beforeEach(() => {
  const sessao = JSON.stringify({
    id: 'usuario-1', username: 'perito', name: 'Perito Teste', nome: 'Perito Teste', email: 'perito@teste.local',
    cargo: 'Técnico de Perícia Oficial', forma_tratamento: 'feminino', lotacao: 'Curitiba',
  });
  vi.mocked(window.sessionStorage.getItem).mockImplementation(chave => chave === CHAVE_USUARIO_SESSAO ? sessao : null);
  updateProfile.mockReset().mockResolvedValue({ success: true });
  Object.assign(window.ipcAPI, { user: { ...userOriginal, updateProfile } });
  render(<PerfilPage />);
});
afterEach(() => {
  cleanup();
  vi.mocked(window.sessionStorage.getItem).mockReset();
  Object.assign(window.ipcAPI, { user: userOriginal });
});

describe('PerfilPage', () => {
  it('abre com o cargo e a forma de tratamento salvos', async () => {
    fireEvent.click(salvar());
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ cargo: 'Técnico de Perícia Oficial', forma_tratamento: 'feminino' })));
  });

  it('Restaurar repõe todos os dados salvos, inclusive a forma de tratamento', async () => {
    preencher('Nome Completo *', 'Nome alterado');
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));
    expect(screen.getByLabelText('Nome Completo *')).toHaveValue('Perito Teste');
    fireEvent.click(salvar());
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({
      nome: 'Perito Teste', email: 'perito@teste.local', cargo: 'Técnico de Perícia Oficial', forma_tratamento: 'feminino', lotacao: 'Curitiba',
    }));
  });

  it('exige a senha atual e mostra a recusa e a espera junto do campo', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Alterar Senha' }));
    preencher('Digite a nova senha', 'nova-senha');
    preencher('Confirme a nova senha', 'nova-senha');
    fireEvent.click(salvar());
    expect(await screen.findByText('Informe a senha atual')).toBeInTheDocument();
    expect(updateProfile).not.toHaveBeenCalled();

    updateProfile.mockResolvedValueOnce({ success: false, error: 'Senha atual incorreta.', esperaMs: 60_000 });
    preencher('Digite a senha atual', 'errada');
    fireEvent.click(salvar());
    expect(await screen.findByText('Senha atual incorreta.')).toBeInTheDocument();
    expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ senha: 'nova-senha', senhaAtual: 'errada' }));
    expect(screen.getByText(/^Nova tentativa em /)).toBeInTheDocument();
    await waitFor(() => expect(salvar()).toBeDisabled());

    // Sem trocar a senha, os outros dados continuam podendo ser salvos.
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar alteração de senha' }));
    expect(salvar()).toBeEnabled();
  });

  it('mostra a falha e a confirmação na linha do botão de salvar', async () => {
    updateProfile.mockResolvedValueOnce({ success: false, error: 'Banco indisponível.' });
    fireEvent.click(salvar());
    const falha = await screen.findByRole('alert');
    expect(falha).toHaveTextContent('Banco indisponível.');
    expect(falha.parentElement).toBe(salvar().parentElement);

    await waitFor(() => expect(salvar()).toBeEnabled());
    fireEvent.click(salvar());
    const confirmacao = await screen.findByRole('status');
    expect(confirmacao).toHaveTextContent('Perfil atualizado com sucesso.');
    expect(confirmacao.parentElement).toBe(salvar().parentElement);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
