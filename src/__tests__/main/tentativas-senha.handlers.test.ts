import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(), diretorio: { atual: '' }, authenticate: vi.fn(), findById: vi.fn(), create: vi.fn(), updateProfile: vi.fn(), update: vi.fn(),
  dialogo: vi.fn(), iniciar: vi.fn(), logError: vi.fn(),
}));
vi.mock('electron', () => ({
  app: { getPath: () => mocks.diretorio.atual, getVersion: () => '0.0.0' },
  BrowserWindow: { fromWebContents: () => ({ isDestroyed: () => false }) },
  dialog: { showSaveDialog: mocks.dialogo },
  ipcMain: { handle: (canal: string, tratador: unknown) => mocks.handlers.set(canal, tratador), on: vi.fn() },
}));
vi.mock('../../main/services/auth-sessao.service.js', () => ({ authSessaoService: { exigir: () => 'usuario-1', encerrar: vi.fn(), iniciar: mocks.iniciar } }));
vi.mock('../../main/services/google-drive.service.js', () => ({ googleDriveService: { desconectar: vi.fn(), retomarFila: vi.fn() } }));
vi.mock('../../main/services/user.service.js', () => ({ userService: {
  authenticate: mocks.authenticate, findById: mocks.findById, create: mocks.create, updateProfile: mocks.updateProfile, update: mocks.update, temUsuarios: async () => false,
} }));
vi.mock('../../main/database/sqlite.js', () => ({ withTransaction: async (operacao: () => unknown) => operacao() }));
vi.mock('../../main/security/index.js', () => ({ sanitizeInput: (valor: string) => valor }));
vi.mock('../../main/services/audit-log.service.js', () => ({ auditLogin: vi.fn(), auditBackup: vi.fn(), auditExport: vi.fn() }));
vi.mock('../../main/utils/logger.js', () => ({
  getLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }), logDebug: vi.fn(), logError: mocks.logError,
}));

const SENHA = 'senha-de-teste';
let hash: string;
type Resposta = { success: boolean; valid?: boolean; error?: string; esperaMs?: number; canceled?: boolean };
const chamar = (canal: string, ...argumentos: unknown[]): Promise<Resposta> => {
  const tratador = mocks.handlers.get(canal);
  if (typeof tratador !== 'function') throw new Error(`Handler ${canal} não registrado.`);
  return tratador({ sender: { id: 1 } }, ...argumentos) as Promise<Resposta>;
};
const login = (senha: string) => chamar('login', 'perito', senha);
const confirmar = (senha: string) => chamar('user:verifyPassword', senha);
const criarBackup = (senha: string) => chamar('backup:criar', 'completo', senha);

beforeAll(async () => { hash = await bcrypt.hash(SENHA, 4); });
beforeEach(async () => {
  vi.clearAllMocks();
  if (mocks.diretorio.atual) fs.rmSync(mocks.diretorio.atual, { recursive: true, force: true });
  mocks.diretorio.atual = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-tentativas-ipc-'));
  mocks.handlers.clear();
  vi.resetModules();
  mocks.findById.mockImplementation(async () => ({ id: 'usuario-1', senha_hash: hash }));
  mocks.authenticate.mockImplementation(async (_usuario: string, senha: string) => senha === SENHA ? { id: 'usuario-1', username: 'perito', nome: 'Perito' } : null);
  mocks.updateProfile.mockImplementation(async (id: string, dados: object) => ({ id, ...dados }));
  mocks.dialogo.mockResolvedValue({ canceled: true });
  const { registrarHandlersAutenticacao } = await import('../../main/ipc/index');
  const { registerUserHandlers, registerVerifyPasswordHandler } = await import('../../main/ipc/handlers/user.handlers');
  const { registerBackupHandlers } = await import('../../main/ipc/handlers/backup.handlers');
  registrarHandlersAutenticacao();
  registerUserHandlers();
  registerVerifyPasswordHandler();
  registerBackupHandlers();
}, 30_000);
afterAll(() => { fs.rmSync(mocks.diretorio.atual, { recursive: true, force: true }); });

describe('senha da conta nos canais IPC', () => {
  it('login, confirmação de senha e backup compartilham o mesmo contador', async () => {
    expect(await login('errada')).toMatchObject({ success: false, error: 'Usuário ou senha incorretos', esperaMs: 0 });
    expect(await confirmar('errada')).toEqual({ success: true, valid: false, esperaMs: 0 });
    const terceira = await criarBackup('errada');
    expect(terceira).toMatchObject({ success: false, error: 'A senha informada não corresponde à senha de acesso ao laWdo.' });
    expect(terceira.esperaMs).toBeGreaterThan(9_000);
    expect(terceira.esperaMs).toBeLessThanOrEqual(10_000);

    mocks.authenticate.mockClear();
    for (const resposta of [await login(SENHA), await confirmar(SENHA), await criarBackup(SENHA)]) {
      expect(resposta).toMatchObject({ success: false, error: 'Muitas tentativas de senha. Aguarde para tentar novamente.' });
      expect(resposta.esperaMs).toBeGreaterThan(0);
    }
    expect(mocks.authenticate).not.toHaveBeenCalled();
    expect(mocks.iniciar).not.toHaveBeenCalled();
    expect(mocks.dialogo).not.toHaveBeenCalled();
  });

  it('a senha correta em um canal zera a contagem dos demais', async () => {
    await login('errada');
    await login('errada');
    expect(await confirmar(SENHA)).toEqual({ success: true, valid: true });
    expect(await criarBackup('errada')).toMatchObject({ esperaMs: 0 });
    expect(await criarBackup(SENHA)).toEqual({ success: false, canceled: true });
    expect(await login(SENHA)).toMatchObject({ success: true, user: { id: 'usuario-1' } });
  });

  it('só troca a senha do perfil com a senha atual correta', async () => {
    const trocar = (dados: object) => chamar('user:updateProfile', { nome: 'Outro nome', ...dados });
    expect(await trocar({ senha: 'nova-senha' })).toEqual({ success: false, error: 'Informe a senha atual para alterar a senha' });
    expect(await trocar({ senha: 'curta', senhaAtual: SENHA })).toEqual({ success: false, error: 'A nova senha deve ter pelo menos 6 caracteres' });
    // As recusas acima não contam como tentativa: esta é a primeira.
    expect(await trocar({ senha: 'nova-senha', senhaAtual: 'errada' })).toEqual({ success: false, error: 'Senha atual incorreta.', esperaMs: 0 });
    expect(mocks.updateProfile).not.toHaveBeenCalled();

    expect(await trocar({ senha: 'nova-senha', senhaAtual: SENHA })).toMatchObject({ success: true });
    const [id, salvos] = mocks.updateProfile.mock.calls[0] as [string, Record<string, string>];
    expect(id).toBe('usuario-1');
    expect(Object.keys(salvos).sort()).toEqual(['nome', 'senha_hash']);
    expect(await bcrypt.compare('nova-senha', salvos.senha_hash)).toBe(true);
  });

  it('a troca de senha do perfil usa o mesmo limite, sem impedir a gravação dos outros dados', async () => {
    await login('errada');
    await confirmar('errada');
    const terceira = await chamar('user:updateProfile', { senha: 'nova-senha', senhaAtual: 'errada' });
    expect(terceira.esperaMs).toBeGreaterThan(9_000);
    const emEspera = await chamar('user:updateProfile', { senha: 'nova-senha', senhaAtual: SENHA });
    expect(emEspera).toMatchObject({ success: false, error: 'Muitas tentativas de senha. Aguarde para tentar novamente.' });
    expect(await confirmar(SENHA)).toMatchObject({ success: false });
    expect(mocks.updateProfile).not.toHaveBeenCalled();

    expect(await chamar('user:updateProfile', { nome: 'Outro nome' })).toMatchObject({ success: true });
    expect(mocks.updateProfile).toHaveBeenCalledWith('usuario-1', { nome: 'Outro nome' });
  });

  it('não registra os dados recebidos quando a atualização do usuário falha', async () => {
    mocks.update.mockRejectedValue(new Error('Banco indisponível'));
    expect(await chamar('user:update', 'usuario-1', { nome: 'Perito', senha: 'segredo-da-atualizacao' })).toMatchObject({ success: false });
    expect(mocks.logError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mocks.logError.mock.calls)).not.toContain('segredo-da-atualizacao');
  });

  it('não registra a senha quando a criação do usuário falha', async () => {
    mocks.create.mockRejectedValue(new Error('Banco indisponível'));
    expect(await chamar('user:create', { nome: 'Perito', email: 'perito@teste.local', senha: 'segredo-do-cadastro' })).toMatchObject({ success: false });
    expect(mocks.logError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mocks.logError.mock.calls)).not.toContain('segredo-do-cadastro');
  });
});
