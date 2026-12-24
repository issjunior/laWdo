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
const resolverSenha = vi.fn();
const confirmarCertificado = vi.fn();
const auditarCertificado = vi.fn();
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
    if (modulo.endsWith('/configuracao.service.js')) return { configuracaoService: { excluirCredenciaisGdl: excluirCredenciais, obterEstadoCredenciaisGdl: obterEstadoCredenciais, resolverSenhaGdl: resolverSenha, salvarCredenciaisGdl: salvarCredenciais } };
    if (modulo.endsWith('/gdl.service.js')) return { confirmarCertificadoGdl: confirmarCertificado };
    if (modulo.endsWith('/audit-log.service.js')) return { auditCertificadoGdl: auditarCertificado };
    if (modulo.endsWith('/safe-storage.service.js')) return { safeStorageService: { isSecurelyAvailable: () => true } };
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
  resolverSenha.mockReset().mockImplementation(async (_ambiente: string, _login: string, senha: string) => senha);
  exigir.mockReset().mockReturnValue('usuario-a');
  confirmarCertificado.mockReset();
  auditarCertificado.mockReset();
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

it('confirma o certificado somente com sessão e impressão digital válida, e audita a decisão', async () => {
  const confirmar = (valor: unknown) => handlers.get('gdl:confirmar-certificado')?.({ sender: remetente() }, valor);
  const digital = `sha256/${'B'.repeat(43)}=`;
  for (const invalido of [undefined, 42, '', 'sha256/curta', `${digital}\n`, { toString: () => digital }]) {
    expect(await confirmar(invalido)).toMatchObject({ success: false });
  }
  exigir.mockImplementationOnce(() => { throw new Error('Sessão ausente'); });
  expect(await confirmar(digital)).toEqual({ success: false, error: 'Sessão ausente' });
  expect(confirmarCertificado).not.toHaveBeenCalled();

  confirmarCertificado.mockImplementationOnce(() => { throw new Error('O certificado mudou novamente'); });
  expect(await confirmar(digital)).toEqual({ success: false, error: 'O certificado mudou novamente' });
  expect(auditarCertificado).not.toHaveBeenCalled();

  expect(await confirmar(digital)).toEqual({ success: true });
  expect(confirmarCertificado).toHaveBeenLastCalledWith(digital);
  expect(auditarCertificado).toHaveBeenCalledExactlyOnceWith('usuario-a', digital);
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
  obterEstadoCredenciais.mockResolvedValueOnce({ configuradas: true, cpfValido: true, login: 'perito', cpfUsuario: '52998224725', senha: 'segredo' });

  expect(await handlers.get('gdl:obter-estado-credenciais')?.(evento, 'producao')).toEqual({
    success: true, data: { configuradas: true, cpfValido: true, login: 'perito', cpfUsuario: '52998224725', protegida: true, ilegiveis: false },
  });
  obterEstadoCredenciais.mockResolvedValueOnce({ configuradas: false, cpfValido: false, login: '', cpfUsuario: '', ilegiveis: true });
  expect(await handlers.get('gdl:obter-estado-credenciais')?.(evento, 'producao')).toMatchObject({ success: true, data: { ilegiveis: true, login: '' } });
  exigir.mockImplementationOnce(() => { throw new Error('Sessão ausente'); });
  expect(await handlers.get('gdl:obter-estado-credenciais')?.(evento, 'homologacao')).toMatchObject({ success: false });
  expect(obterEstadoCredenciais).toHaveBeenCalledTimes(2);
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
