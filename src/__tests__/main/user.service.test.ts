import { expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ gravar: vi.fn(), erro: vi.fn() }));
vi.mock('../../main/database/sqlite.js', () => ({
  executeNonQuery: mocks.gravar, executeQuery: async () => [{ id: 'usuario-1', nome: 'Perito', senha_hash: 'hash-anterior' }],
}));
vi.mock('../../main/utils/logger.js', () => ({ getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: mocks.erro }) }));

it('quando a gravação falha, registra só os nomes dos campos, sem o hash da senha', async () => {
  mocks.gravar.mockRejectedValue(new Error('Banco indisponível'));
  const { userService } = await import('../../main/services/user.service');
  await expect(userService.updateProfile('usuario-1', { nome: 'Outro nome', senha_hash: 'hash-novo' })).rejects.toThrow('Banco indisponível');
  expect(mocks.erro).toHaveBeenCalledWith('Erro ao atualizar usuário', expect.objectContaining({ id: 'usuario-1', campos: ['nome', 'senha_hash'] }));
  expect(JSON.stringify(mocks.erro.mock.calls)).not.toMatch(/hash-novo|Outro nome/);
});
