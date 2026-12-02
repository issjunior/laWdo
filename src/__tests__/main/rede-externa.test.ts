import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fromPartition: vi.fn(),
  fetch: vi.fn(),
  onBeforeRequest: vi.fn(),
  onBeforeSendHeaders: vi.fn(),
}));

vi.mock('electron', () => ({ session: { fromPartition: mocks.fromPartition } }));

import { buscarRedeExterna, classificarErroRedeExterna, respostaPareceBloqueio } from '../../main/utils/rede-externa';

const sinal = () => AbortSignal.timeout(1_000);

describe('buscarRedeExterna', () => {
  beforeEach(() => {
    mocks.fetch.mockReset();
    mocks.fetch.mockResolvedValue(new Response('ok'));
    mocks.fromPartition.mockReturnValue({
      fetch: mocks.fetch,
      webRequest: { onBeforeRequest: mocks.onBeforeRequest, onBeforeSendHeaders: mocks.onBeforeSendHeaders },
    });
  });

  it('recusa endereço sem HTTPS antes de criar a sessão', async () => {
    await expect(buscarRedeExterna('http://example.invalid', { signal: sinal() })).rejects.toThrow('somente por HTTPS');
    expect(mocks.fromPartition).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('usa uma única sessão em memória, sem cache, que bloqueia destino HTTP', async () => {
    const signal = sinal();

    await buscarRedeExterna('https://example.invalid/um', { signal });
    await buscarRedeExterna('https://example.invalid/dois', { signal });

    expect(mocks.fromPartition).toHaveBeenCalledExactlyOnceWith('rede-externa', { cache: false });
    expect(mocks.fetch).toHaveBeenLastCalledWith('https://example.invalid/dois', { signal, bypassCustomProtocolHandlers: true });
    expect(mocks.onBeforeRequest).not.toHaveBeenCalled();
    expect(mocks.onBeforeSendHeaders).toHaveBeenCalledExactlyOnceWith({ urls: ['http://*/*'] }, expect.any(Function));
    const responder = vi.fn();
    mocks.onBeforeSendHeaders.mock.calls[0][1]({}, responder);
    expect(responder).toHaveBeenCalledWith({ cancel: true });
  });
});

describe('classificarErroRedeExterna', () => {
  it.each([
    ['ERR_NAME_NOT_RESOLVED', 'DNS_INDISPONIVEL', false],
    ['ERR_NAME_RESOLUTION_FAILED', 'DNS_INDISPONIVEL', false],
    ['ERR_INTERNET_DISCONNECTED', 'REDE_INDISPONIVEL', true],
    ['ERR_ADDRESS_UNREACHABLE', 'REDE_INDISPONIVEL', true],
    ['ERR_NETWORK_CHANGED', 'REDE_INDISPONIVEL', true],
    ['ERR_CONNECTION_REFUSED', 'CONEXAO_RECUSADA', false],
    ['ERR_TUNNEL_CONNECTION_FAILED', 'CONEXAO_RECUSADA', false],
    ['ERR_PROXY_CONNECTION_FAILED', 'CONEXAO_RECUSADA', false],
    ['ERR_MANDATORY_PROXY_CONFIGURATION_FAILED', 'CONEXAO_RECUSADA', false],
    ['ERR_PAC_SCRIPT_FAILED', 'CONEXAO_RECUSADA', false],
    ['ERR_BLOCKED_BY_ADMINISTRATOR', 'CONEXAO_RECUSADA', false],
    ['ERR_CONNECTION_RESET', 'CONEXAO_INTERROMPIDA', true],
    ['ERR_CONNECTION_CLOSED', 'CONEXAO_INTERROMPIDA', true],
    ['ERR_EMPTY_RESPONSE', 'CONEXAO_INTERROMPIDA', true],
    ['ERR_HTTP2_PROTOCOL_ERROR', 'CONEXAO_INTERROMPIDA', true],
    ['ERR_CONNECTION_TIMED_OUT', 'TIMEOUT', true],
    ['ERR_TIMED_OUT', 'TIMEOUT', true],
    ['ERR_CERT_AUTHORITY_INVALID', 'CERTIFICADO_TLS_INVALIDO', false],
    ['ERR_SSL_PROTOCOL_ERROR', 'CERTIFICADO_TLS_INVALIDO', false],
    ['ERR_PROXY_CERTIFICATE_INVALID', 'CERTIFICADO_TLS_INVALIDO', false],
    ['ERR_INSECURE_RESPONSE', 'CERTIFICADO_TLS_INVALIDO', false],
    ['ERR_PROXY_AUTH_UNSUPPORTED', 'PROXY_AUTENTICACAO', false],
    ['ERR_UNEXPECTED_PROXY_AUTH', 'PROXY_AUTENTICACAO', false],
    ['ERR_FAILED', 'SEM_CONEXAO', true],
  ])('classifica %s como %s', (codigoChromium, codigo, transitorio) => {
    expect(classificarErroRedeExterna(new Error(`net::${codigoChromium}`))).toEqual({ codigo, transitorio, codigoChromium });
  });

  it('reconhece o redirecionamento recusado, que não traz código net::', () => {
    expect(classificarErroRedeExterna(new Error("Attempted to redirect, but redirect policy was 'error'")))
      .toEqual({ codigo: 'CONEXAO_RECUSADA', transitorio: false });
  });

  it('trata valor desconhecido como falta de conexão', () => {
    expect(classificarErroRedeExterna('falha')).toEqual({ codigo: 'SEM_CONEXAO', transitorio: true });
  });
});

describe('respostaPareceBloqueio', () => {
  it.each([
    ['text/html; charset=utf-8', true],
    ['Text/HTML', true],
    ['application/json', false],
  ])('avalia o tipo %s', (tipo, esperado) => {
    expect(respostaPareceBloqueio(new Response('', { headers: { 'Content-Type': tipo } }))).toBe(esperado);
  });
});
