import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  definirVerificacao: vi.fn(),
  definirPedido: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { commandLine: { appendSwitch: vi.fn() }, on: vi.fn() },
  shell: { openExternal: vi.fn() },
  session: {
    defaultSession: {
      setPermissionCheckHandler: mocks.definirVerificacao,
      setPermissionRequestHandler: mocks.definirPedido,
      webRequest: { onHeadersReceived: vi.fn() },
    },
  },
}));

vi.mock('../../main/utils/logger.js', () => ({
  getLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import { setupSecurity } from '../../main/security/index';
import { permitirMicrofone, type PedidoPermissao } from '../../main/security/permissoes';

const APLICACAO = 'file:///C:/lawdo/out/renderer/index.html';
const regra = { enderecoAplicacao: APLICACAO, janelaAutenticada: (id: number) => id === 7 };
const pedido: PedidoPermissao = {
  permissao: 'media',
  conteudoId: 7,
  midias: ['audio'],
  quadroPrincipal: true,
  endereco: `${APLICACAO}#/laudos`,
};

describe('permissão do microfone', () => {
  it.each([
    ['janela principal', `${APLICACAO}#/laudos`],
    ['painel destacado', `${APLICACAO}#/painel-ia?sessionId=sessao-1`],
  ])('libera a captura de áudio na %s autenticada', (_janela, endereco) => {
    expect(permitirMicrofone({ ...pedido, endereco }, regra)).toBe(true);
  });

  it.each<[string, Partial<PedidoPermissao>]>([
    ['outra permissão', { permissao: 'geolocation' }],
    ['câmera', { midias: ['video'] }],
    ['áudio junto de vídeo', { midias: ['audio', 'video'] }],
    ['mídia não informada', { midias: [] }],
    ['quadro interno', { quadroPrincipal: false }],
    ['endereço ausente', { endereco: undefined }],
    ['outro documento local', { endereco: 'file:///C:/outro/pagina.html' }],
    ['site externo', { endereco: 'https://exemplo.com/' }],
    ['origem sem janela', { conteudoId: null }],
    ['janela sem sessão', { conteudoId: 8 }],
  ])('nega %s', (_caso, alteracao) => {
    expect(permitirMicrofone({ ...pedido, ...alteracao }, regra)).toBe(false);
  });

  it('nega tudo quando não há regra', () => {
    expect(permitirMicrofone(pedido)).toBe(false);
  });
});

describe('handlers de permissão da sessão', () => {
  beforeEach(() => vi.clearAllMocks());

  const registrar = (comRegra: boolean) => {
    setupSecurity(comRegra ? regra : undefined);
    return {
      verificar: mocks.definirVerificacao.mock.calls[0][0],
      solicitar: mocks.definirPedido.mock.calls[0][0],
    };
  };
  const detalhes = { isMainFrame: true, requestingUrl: `${APLICACAO}#/laudos` };

  const decidir = (solicitar: (...args: unknown[]) => void, extra: Record<string, unknown>) => {
    const responder = vi.fn();
    solicitar({ id: 7 }, 'media', responder, { ...detalhes, ...extra });
    return responder.mock.calls[0][0];
  };

  it('aplica a mesma regra à verificação e ao pedido', () => {
    const { verificar, solicitar } = registrar(true);

    expect(verificar({ id: 7 }, 'media', 'file:///', { ...detalhes, mediaType: 'audio' })).toBe(true);
    expect(verificar({ id: 7 }, 'media', 'file:///', { ...detalhes, mediaType: 'video' })).toBe(false);
    expect(verificar(null, 'media', 'file:///', { ...detalhes, mediaType: 'audio' })).toBe(false);
    expect(decidir(solicitar, { mediaTypes: ['audio'] })).toBe(true);
    expect(decidir(solicitar, { mediaTypes: ['audio', 'video'] })).toBe(false);
    expect(decidir(solicitar, {})).toBe(false);
  });

  it('sem regra, continua negando toda permissão', () => {
    const { verificar, solicitar } = registrar(false);

    expect(verificar({ id: 7 }, 'media', 'file:///', { ...detalhes, mediaType: 'audio' })).toBe(false);
    expect(decidir(solicitar, { mediaTypes: ['audio'] })).toBe(false);
  });
});
