import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { esquemaEstadoConexaoGdl, type EstadoConexaoGdl } from '../../shared/gdl/conexao';

type Remetente = { id: number; isDestroyed: () => boolean; send: ReturnType<typeof vi.fn>; once: ReturnType<typeof vi.fn> };
type Tratador = (evento: { sender: Remetente }, ...argumentos: unknown[]) => Promise<unknown>;
const handlers = new Map<string, Tratador>();
const exigir = vi.fn();
const obter = vi.fn();
const verificar = vi.fn();
const observar = vi.fn();
const excluirCredenciais = vi.fn();
const obterEstadoCredenciais = vi.fn();
const salvarCredenciais = vi.fn();
const obterCredenciais = vi.fn();
let notificar: () => void;
let estado: EstadoConexaoGdl;
beforeAll(async () => {
  const fonte = await readFile('src/main/ipc/handlers/gdl.handlers.ts', 'utf8');
  const codigo = ts.transpileModule(fonte, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exportacoes: Record<string, unknown> = {};
  runInNewContext(codigo, { exports: exportacoes, Error, require: (modulo: string) => {
    if (modulo === 'electron') return { ipcMain: { handle: (canal: string, handler: Tratador) => handlers.set(canal, handler) } };
    if (modulo.endsWith('/auth-sessao.service.js')) return { authSessaoService: { exigir } };
    if (modulo.endsWith('/gdl-conexao.service.js')) return { conexaoGdlService: { obterEstado: obter, verificar, observar } };
    if (modulo.endsWith('/configuracao.service.js')) return { configuracaoService: { excluirCredenciaisGdl: excluirCredenciais, obterEstadoCredenciaisGdl: obterEstadoCredenciais, obterCredenciaisGdl: obterCredenciais, salvarCredenciaisGdl: salvarCredenciais } };
    if (modulo.endsWith('/security/index.js')) return { sanitizeInput: (valor: string) => valor.trim() };
    if (modulo.endsWith('/conexao.js')) return { esquemaEstadoConexaoGdl };
    return {};
  } });
  if (typeof exportacoes.registerGdlHandlers !== 'function') throw new Error('Registro de handlers indisponível');
  exportacoes.registerGdlHandlers();
});
beforeEach(() => {
  estado = { ambiente: 'producao', revisao: 0, versaoEstado: 0, rede: 'desconhecida', redeVerificadaEm: null,
    credenciais: 'pendentes', credenciaisValidadasEm: null, web: 'desconhecida', verificando: false };
  excluirCredenciais.mockReset().mockResolvedValue(undefined);
  obterEstadoCredenciais.mockReset().mockResolvedValue({ configuradas: false, cpfValido: false });
  salvarCredenciais.mockReset().mockResolvedValue(undefined);
  obterCredenciais.mockReset().mockResolvedValue(null);
  exigir.mockReset().mockReturnValue('usuario-a');
  obter.mockReset().mockImplementation(async () => estado);
  verificar.mockReset().mockImplementation(async () => estado);
  observar.mockImplementation((ouvinte: (estado: EstadoConexaoGdl) => void) => { notificar = () => ouvinte(estado); return () => undefined; });
});
let proximoId = 0;
const remetente = (): Remetente => ({ id: ++proximoId, isDestroyed: () => false, send: vi.fn(), once: vi.fn() });

it('exige autenticação antes de ler ou iniciar rede e valida a resposta do main', async () => {
  const evento = { sender: remetente() };
  expect(await handlers.get('gdl:obter-estado-conexao')?.(evento)).toEqual({ success: true, data: estado });
  expect(verificar).not.toHaveBeenCalled();
  expect(await handlers.get('gdl:verificar-conexao')?.(evento)).toEqual({ success: true, data: estado });
  expect(verificar).toHaveBeenCalledTimes(1);
  obter.mockResolvedValueOnce({ ...estado, rede: 'inválida', senha: 'não deve sair' });
  expect(await handlers.get('gdl:obter-estado-conexao')?.(evento)).toMatchObject({ success: false });
  exigir.mockImplementationOnce(() => { throw new Error('Sessão ausente'); });
  expect(await handlers.get('gdl:verificar-conexao')?.(evento)).toMatchObject({ success: false });
  expect(verificar).toHaveBeenCalledTimes(1);
});

it('descarta resposta quando o usuário muda durante a operação', async () => {
  exigir.mockReturnValueOnce('usuario-a').mockReturnValueOnce('usuario-b');
  expect(await handlers.get('gdl:verificar-conexao')?.({ sender: remetente() })).toMatchObject({ success: false });
});

it('envia o snapshot tipado da mudança e deixa de enviar para sessão encerrada', async () => {
  const janela = remetente();
  await handlers.get('gdl:obter-estado-conexao')?.({ sender: janela });
  notificar();
  expect(janela.send).toHaveBeenCalledWith('gdl:estado-conexao-alterado', estado);
  janela.send.mockClear();
  exigir.mockImplementation(() => { throw new Error('Sessão encerrada'); });
  notificar();
  expect(janela.send).not.toHaveBeenCalled();
});

it('exige sessão e ambiente válido para excluir as credenciais locais', async () => {
  const evento = { sender: remetente() };
  expect(await handlers.get('gdl:excluir-credenciais')?.(evento, 'producao')).toEqual({ success: true });
  expect(excluirCredenciais).toHaveBeenCalledWith('producao');
  excluirCredenciais.mockClear();
  expect(await handlers.get('gdl:excluir-credenciais')?.(evento, '../outro')).toMatchObject({ success: false });
  exigir.mockImplementationOnce(() => { throw new Error('Sessão ausente'); });
  expect(await handlers.get('gdl:excluir-credenciais')?.(evento, 'homologacao')).toMatchObject({ success: false });
  expect(excluirCredenciais).not.toHaveBeenCalled();
});

it('expõe somente o estado das credenciais e exige sessão ativa', async () => {
  const evento = { sender: remetente() };
  obterEstadoCredenciais.mockResolvedValueOnce({ configuradas: true, cpfValido: true, senha: 'segredo' });

  expect(await handlers.get('gdl:obter-estado-credenciais')?.(evento, 'producao')).toEqual({
    success: true, data: { configuradas: true, cpfValido: true },
  });
  exigir.mockImplementationOnce(() => { throw new Error('Sessão ausente'); });
  expect(await handlers.get('gdl:obter-estado-credenciais')?.(evento, 'homologacao')).toMatchObject({ success: false });
  expect(obterEstadoCredenciais).toHaveBeenCalledTimes(1);
});

it('devolve as credenciais salvas somente com sessão ativa e ambiente válido', async () => {
  const evento = { sender: remetente() };
  obterCredenciais.mockResolvedValueOnce({ login: 'perito', senha: 'segredo', cpfUsuario: '52998224725' });

  expect(await handlers.get('gdl:obter-credenciais')?.(evento, 'producao')).toEqual({
    success: true, data: { login: 'perito', senha: 'segredo', cpfUsuario: '52998224725' },
  });
  expect(await handlers.get('gdl:obter-credenciais')?.(evento, 'outro')).toEqual({ success: false, error: 'Ambiente GDL inválido.' });
  exigir.mockImplementationOnce(() => { throw new Error('Sessão ausente'); });
  expect(await handlers.get('gdl:obter-credenciais')?.(evento, 'producao')).toMatchObject({ success: false });
  obterCredenciais.mockRejectedValueOnce(new Error('falha interna'));
  expect(await handlers.get('gdl:obter-credenciais')?.(evento, 'homologacao')).toEqual({
    success: false, error: 'Não foi possível ler as credenciais salvas. Informe-as novamente e salve.',
  });
  expect(obterCredenciais).toHaveBeenCalledTimes(2);
});

it('salva credenciais GDL apenas com entrada válida e sessão ativa', async () => {
  const evento = { sender: remetente() };
  await expect(handlers.get('gdl:salvar-credenciais')?.(evento, 'producao', {
    login: ' usuario ', senha: ' senha ', cpfUsuario: '529.982.247-25',
  })).resolves.toEqual({ success: true });
  expect(salvarCredenciais).toHaveBeenCalledWith('producao', { login: 'usuario', senha: 'senha', cpfUsuario: '52998224725' });

  salvarCredenciais.mockClear();
  expect(await handlers.get('gdl:salvar-credenciais')?.(evento, 'producao', { login: 'usuario', senha: 'senha', cpfUsuario: '11111111111' })).toMatchObject({ success: false });
  expect(salvarCredenciais).not.toHaveBeenCalled();
});
