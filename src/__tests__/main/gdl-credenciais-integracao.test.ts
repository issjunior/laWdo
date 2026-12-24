import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MENSAGEM_CREDENCIAIS_ILEGIVEIS } from '../../shared/gdl/conexao';

interface DependenciasAgendador { habilitada: () => Promise<boolean> }

const mocks = vi.hoisted(() => ({
  configuracoes: {} as Record<string, string>, buscar: vi.fn(), statusLogin: 200,
  agendador: { atual: undefined as DependenciasAgendador | undefined },
}));
vi.mock('../../main/services/processador-imagens.service.js', async () => import('../apoio/processador-imagens-simulado'));
vi.mock('electron', async () => {
  const { default: os } = await import('node:os');
  const { default: path } = await import('node:path');
  const rede = () => ({ fetch: mocks.buscar, setCertificateVerifyProc: vi.fn(), clearStorageData: vi.fn(), webRequest: { onBeforeRequest: vi.fn() } });
  return { app: { getPath: () => path.join(os.tmpdir(), 'lawdo-gdl-credenciais-test') }, nativeImage: { createFromBuffer: vi.fn() },
    session: { defaultSession: rede(), fromPartition: rede } };
});
vi.mock('../../main/services/configuracao.service.js', () => ({ configuracaoService: { obter: async (chave: string) => mocks.configuracoes[chave] ?? null } }));
vi.mock('../../main/services/gdl-listagem-preferencia.service.js', () => ({ obterListagemRepsGdlHabilitada: async () => true }));
vi.mock('../../main/services/gdl-minhas-reps-cache.service.js', () => ({ atualizarMinhasRepsEmCache: vi.fn(), obterMinhasRepsEmCache: vi.fn() }));
vi.mock('../../main/services/gdl-agendador.service.js', () => ({ AgendadorGdlService: class {
  constructor(dependencias: DependenciasAgendador) { mocks.agendador.atual = dependencias; }
} }));
vi.mock('../../main/utils/logger.js', () => ({ getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }), logError: vi.fn() }));

const ILEGIVEL = Buffer.concat([Buffer.from('v10'), Buffer.alloc(28, 7)]).toString('base64');
const formulario = '<form method="post" action="./Login.aspx"><input type="hidden" name="__VIEWSTATE" value="v"><input type="hidden" name="__EVENTVALIDATION" value="e"><input name="ctl00$Content$txtUser"><input name="ctl00$Content$txtPass" type="password" id="Content_txtPass"><input type="submit" name="ctl00$Content$btnLogin" value="Entrar"></form>';

async function preparar() {
  const gdl = await import('../../main/services/gdl.service');
  const { conexaoGdlService } = await import('../../main/services/gdl-conexao.service');
  const { classificarFalhaListaRepsGdl } = await import('../../main/services/gdl-minhas-reps-erro.service');
  await import('../../main/services/gdl-atualizacao-automatica.service');
  const falhar = async (consulta: Promise<unknown>) => classificarFalhaListaRepsGdl(await consulta.then(() => { throw new Error('A consulta deveria falhar.'); }, (erro: unknown) => erro));
  return { gdl, conexaoGdlService, falhar };
}
const enviosDeLogin = () => mocks.buscar.mock.calls.filter(([, opcoes]) => (opcoes as RequestInit | undefined)?.method === 'POST').length;

beforeEach(() => {
  vi.resetModules();
  mocks.statusLogin = 200;
  mocks.configuracoes = { gdl_ambiente: 'producao',
    gdl_login_producao: 'perito.ficticio', gdl_senha_producao: 'senha-ficticia', gdl_cpf_usuario_producao: '52998224725' };
  mocks.buscar.mockReset().mockImplementation(async (_url: string, opcoes?: RequestInit) =>
    new Response(formulario, { status: opcoes?.method === 'POST' ? mocks.statusLogin : 200, headers: { 'Content-Type': 'text/html' } }));
});

describe('credenciais ilegíveis', () => {
  it.each(['gdl_login_producao', 'gdl_senha_producao'])('%s ilegível não gera nenhuma requisição', async chave => {
    mocks.configuracoes[chave] = ILEGIVEL;
    const { gdl, conexaoGdlService, falhar } = await preparar();

    expect(await gdl.consultarRep('190', '2026')).toMatchObject({ sucesso: false, erro: MENSAGEM_CREDENCIAIS_ILEGIVEIS });
    expect(await falhar(gdl.listarMinhasReps(1))).toMatchObject({ codigo: 'credenciais_ilegiveis', etapa: 'configuracao', tentarNovamenteEmSegundos: undefined });
    expect(await falhar(gdl.consultarDetalhesRepAutorizada(1, '190', '2026', async () => undefined, new AbortController().signal)))
      .toMatchObject({ codigo: 'credenciais_ilegiveis' });

    expect(mocks.buscar).not.toHaveBeenCalled();
    expect(await conexaoGdlService.obterEstado()).toMatchObject({ credenciais: 'ilegiveis' });
    expect(await mocks.agendador.atual?.habilitada()).toBe(false);
  });

  it('salvar novas credenciais reativa a atualização automática', async () => {
    mocks.configuracoes.gdl_senha_producao = ILEGIVEL;
    await preparar();
    expect(await mocks.agendador.atual?.habilitada()).toBe(false);
    mocks.configuracoes.gdl_senha_producao = 'senha-nova';
    expect(await mocks.agendador.atual?.habilitada()).toBe(true);
  });

  it('CPF ilegível não segue no cabeçalho e não impede a consulta', async () => {
    mocks.configuracoes.gdl_cpf_usuario_producao = ILEGIVEL;
    mocks.buscar.mockResolvedValue(new Response('', { status: 404 }));
    const { gdl } = await preparar();
    await gdl.consultarRep('190', '2026');
    const cabecalhos = new Headers((mocks.buscar.mock.calls[0]?.[1] as RequestInit).headers);
    expect(cabecalhos.has('authorization')).toBe(true);
    expect(cabecalhos.has('cpfUsuario')).toBe(false);
  });
});

describe('login recusado pelo GDL', () => {
  it.each([200, 401, 403])('com HTTP %i suspende a repetição automática até haver novas credenciais', async status => {
    mocks.statusLogin = status;
    const { gdl, falhar } = await preparar();
    expect(await mocks.agendador.atual?.habilitada()).toBe(true);

    expect(await falhar(gdl.listarMinhasReps(1))).toMatchObject({ codigo: 'autenticacao' });
    const repetida = await falhar(gdl.listarMinhasReps(1));
    expect(repetida).toMatchObject({ codigo: 'autenticacao' });
    expect(repetida.tentarNovamenteEmSegundos).toBeUndefined();
    expect(repetida.bloqueioTemporario).toBeUndefined();
    expect(enviosDeLogin()).toBe(1);
    expect(await mocks.agendador.atual?.habilitada()).toBe(false);

    mocks.configuracoes.gdl_senha_producao = 'senha-corrigida';
    expect(await mocks.agendador.atual?.habilitada()).toBe(true);
  });

  it('indisponibilidade do servidor não é tratada como recusa', async () => {
    mocks.statusLogin = 503;
    const { gdl, falhar } = await preparar();
    await falhar(gdl.listarMinhasReps(1));
    expect(await falhar(gdl.listarMinhasReps(1))).toMatchObject({ codigo: 'servidor', tentarNovamenteEmSegundos: expect.any(Number) });
    expect(await mocks.agendador.atual?.habilitada()).toBe(true);
  });
});
