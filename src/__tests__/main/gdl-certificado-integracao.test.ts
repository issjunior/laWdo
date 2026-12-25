import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

interface DependenciasAgendador { habilitada: () => Promise<boolean> }

const mocks = vi.hoisted(() => ({
  diretorio: '', configuracoes: {} as Record<string, string>, buscarPadrao: vi.fn(), buscarNova: vi.fn(), criarSessao: vi.fn(),
  agendador: { atual: undefined as DependenciasAgendador | undefined },
}));
vi.mock('../../main/services/processador-imagens.service.js', async () => import('../apoio/processador-imagens-simulado'));
vi.mock('electron', () => ({
  app: { getPath: () => mocks.diretorio },
  nativeImage: { createFromBuffer: vi.fn() },
  session: {
    defaultSession: { fetch: mocks.buscarPadrao, setCertificateVerifyProc: vi.fn() },
    fromPartition: (...argumentos: unknown[]) => {
      mocks.criarSessao(...argumentos);
      return { fetch: mocks.buscarNova, setCertificateVerifyProc: vi.fn(), clearStorageData: vi.fn(), webRequest: { onBeforeRequest: vi.fn() } };
    },
  },
}));
vi.mock('../../main/services/configuracao.service.js', () => ({ configuracaoService: { obter: async (chave: string) => mocks.configuracoes[chave] ?? null } }));
vi.mock('../../main/services/gdl-listagem-preferencia.service.js', () => ({ obterListagemRepsGdlHabilitada: async () => true }));
vi.mock('../../main/services/gdl-minhas-reps-cache.service.js', () => ({ atualizarMinhasRepsEmCache: vi.fn(), obterMinhasRepsEmCache: vi.fn() }));
vi.mock('../../main/services/gdl-agendador.service.js', () => ({ AgendadorGdlService: class {
  constructor(dependencias: DependenciasAgendador) { mocks.agendador.atual = dependencias; }
} }));
vi.mock('../../main/utils/logger.js', () => ({ getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }), logError: vi.fn() }));

const pem = fs.readFileSync(path.resolve('src/__tests__/fixtures/gdl/certificado-producao-simulado.pem'), 'utf8');
const digital = (letra: string) => `sha256/${letra.repeat(43)}=`;

async function preparar() {
  const { gdlCertificadoService } = await import('../../main/services/gdl-certificado.service');
  const gdl = await import('../../main/services/gdl.service');
  const { conexaoGdlService } = await import('../../main/services/gdl-conexao.service');
  await import('../../main/services/gdl-atualizacao-automatica.service');
  const apresentar = (letra: string) => gdlCertificadoService.verificar({
    hostname: 'www.gdl.sesp.parana', errorCode: -202, verificationResult: 'net::ERR_CERT_AUTHORITY_INVALID',
    certificate: { data: pem, issuerName: 'Autoridade interna', fingerprint: digital(letra), validExpiry: Date.now() / 1000 + 86_400 },
  });
  return { gdl, conexaoGdlService, apresentar };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  if (mocks.diretorio) fs.rmSync(mocks.diretorio, { recursive: true, force: true });
  mocks.diretorio = fs.mkdtempSync(path.join(os.tmpdir(), 'lawdo-certificado-integracao-'));
  mocks.configuracoes = { gdl_ambiente: 'producao' };
  mocks.buscarPadrao.mockRejectedValue(new Error('net::ERR_CERT_AUTHORITY_INVALID'));
  mocks.buscarNova.mockResolvedValue(new Response('{}', { status: 200 }));
});
afterAll(() => { fs.rmSync(mocks.diretorio, { recursive: true, force: true }); });

it('pausa o acesso, publica o certificado pendente e retoma em uma sessão nova após confirmar', async () => {
  const { gdl, conexaoGdlService, apresentar } = await preparar();
  const publicados: unknown[] = [];
  conexaoGdlService.observar(estado => publicados.push(estado.certificadoPendente?.atual.impressaoDigital));
  await conexaoGdlService.obterEstado();
  apresentar('A');
  apresentar('B');
  expect(publicados.at(-1)).toBe(digital('B'));

  const pausado = await gdl.testarConexao('producao');
  expect(pausado).toMatchObject({ sucesso: false, falha: { codigo: 'certificado_alterado' } });
  expect(pausado.erro).toContain('suas credenciais não foram enviadas');
  expect('falha' in pausado && pausado.falha?.tentarNovamenteEmSegundos).toBeUndefined();
  expect(await mocks.agendador.atual?.habilitada()).toBe(false);

  expect(() => gdl.confirmarCertificadoGdl(digital('C'))).toThrow('mudou novamente');
  expect(mocks.criarSessao).not.toHaveBeenCalled();

  gdl.confirmarCertificadoGdl(digital('B'));
  expect(mocks.criarSessao).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^gdl-api-/), { cache: false });
  expect((await conexaoGdlService.obterEstado()).certificadoPendente).toBeUndefined();
  expect(await mocks.agendador.atual?.habilitada()).toBe(true);

  mocks.buscarPadrao.mockClear();
  expect(await gdl.testarConexao('producao')).toMatchObject({ sucesso: true });
  expect(mocks.buscarNova).toHaveBeenCalledTimes(1);
  expect(mocks.buscarPadrao).not.toHaveBeenCalled();
});

it('certificado pendente de Produção não pausa Homologação', async () => {
  Object.assign(mocks.configuracoes, { gdl_ambiente: 'homologacao', gdl_homologacao_habilitada: 'true' });
  const { gdl, conexaoGdlService, apresentar } = await preparar();
  apresentar('A');
  apresentar('B');
  expect(await gdl.acessoGdlPausadoPorCertificado()).toBe(false);
  expect(await mocks.agendador.atual?.habilitada()).toBe(true);
  expect(await conexaoGdlService.obterEstado()).toMatchObject({ ambiente: 'homologacao' });
  expect((await conexaoGdlService.obterEstado()).certificadoPendente).toBeUndefined();
});
