import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fromPartition: vi.fn(),
  fetch: vi.fn(),
  onBeforeRequest: vi.fn(),
  onBeforeSendHeaders: vi.fn(),
  request: vi.fn(),
  obterCredenciais: vi.fn(),
  registrarDesafio: vi.fn(),
  marcarRecusadas: vi.fn(),
  falharAutenticacao: vi.fn(),
}));

vi.mock('electron', () => ({ session: { fromPartition: mocks.fromPartition }, net: { request: mocks.request } }));
import { buscarRedeExterna, classificarErroRedeExterna, definirProvedorProxy, redefinirDesafioProxy, respostaPareceBloqueio } from '../../main/utils/rede-externa';

interface RoteiroRequisicao {
  desafio: boolean;
  status: number;
  corpo?: string;
  respostasLogin: unknown[][];
}

// Simula o ClientRequest: envia o desafio do proxy, registra a resposta do callback de login e devolve o roteiro.
class RequisicaoFalsa extends EventEmitter {
  constructor(private readonly roteiro: RoteiroRequisicao) {
    super();
  }

  setHeader(): void {
    return undefined;
  }

  abort(): void {
    return undefined;
  }

  end(): void {
    setImmediate(() => {
      if (this.roteiro.desafio) {
        this.emit('login', { isProxy: true, scheme: 'ntlm', host: 'proxy.local', port: 8080, realm: 'corp' }, (usuario?: string, senha?: string) => {
          this.roteiro.respostasLogin.push([usuario, senha]);
        });
      }
      this.emit('response', Object.assign(Readable.from([Buffer.from(this.roteiro.corpo ?? '')]), { statusCode: this.roteiro.status, statusMessage: 'OK', headers: {} }));
    });
  }
}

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

describe('desafio de proxy (HTTP 407)', () => {
  const url = 'https://example.invalid/indice';
  const sinal = () => AbortSignal.timeout(1_000);

  beforeEach(() => {
    mocks.fetch.mockReset();
    mocks.request.mockReset();
    mocks.obterCredenciais.mockReset();
    mocks.registrarDesafio.mockReset();
    mocks.marcarRecusadas.mockReset();
    mocks.falharAutenticacao.mockReset();
    redefinirDesafioProxy();
    definirProvedorProxy({ obterCredenciais: mocks.obterCredenciais, aoRegistrarDesafio: mocks.registrarDesafio, aoRecusarCredenciais: mocks.marcarRecusadas, aoFalharAutenticacao: mocks.falharAutenticacao });
    mocks.fromPartition.mockReturnValue({
      fetch: mocks.fetch,
      webRequest: { onBeforeRequest: mocks.onBeforeRequest, onBeforeSendHeaders: mocks.onBeforeSendHeaders },
    });
  });

  it('repete a requisição com as credenciais guardadas e devolve a resposta do proxy', async () => {
    mocks.fetch.mockImplementationOnce(async () => new Response(null, { status: 407 }));
    mocks.obterCredenciais.mockResolvedValue({ usuario: 'DOM\\ana', senha: 'segredo' });
    const roteiro: RoteiroRequisicao = { desafio: true, status: 200, corpo: '{"ok":true}', respostasLogin: [] };
    mocks.request.mockImplementation(() => new RequisicaoFalsa(roteiro));

    const resposta = await buscarRedeExterna(url, { method: 'POST', body: '{"a":1}', signal: sinal() });

    expect(resposta.status).toBe(200);
    expect(await resposta.text()).toBe('{"ok":true}');
    expect(roteiro.respostasLogin).toEqual([['DOM\\ana', 'segredo']]);
    expect(mocks.registrarDesafio).toHaveBeenCalledWith(expect.objectContaining({ esquema: 'ntlm', host: 'proxy.local', porta: 8080 }));
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });

  it('sem credenciais, cancela o desafio e informa que faltam credenciais', async () => {
    mocks.fetch.mockImplementationOnce(async () => new Response(null, { status: 407 }));
    mocks.obterCredenciais.mockResolvedValue(null);
    const roteiro: RoteiroRequisicao = { desafio: true, status: 407, respostasLogin: [] };
    mocks.request.mockImplementation(() => new RequisicaoFalsa(roteiro));

    await expect(buscarRedeExterna(url, { signal: sinal() })).rejects.toMatchObject({ name: 'ErroAutenticacaoProxy', motivo: 'sem_credenciais' });
    expect(roteiro.respostasLogin).toEqual([[undefined, undefined]]);
    expect(mocks.marcarRecusadas).not.toHaveBeenCalled();
    expect(mocks.falharAutenticacao).toHaveBeenCalledWith('sem_credenciais', expect.objectContaining({ host: 'proxy.local' }));
  });

  it('credenciais recusadas geram uma única tentativa e não se repetem nesta execução', async () => {
    mocks.fetch.mockImplementation(async () => new Response(null, { status: 407 }));
    mocks.obterCredenciais.mockResolvedValue({ usuario: 'ana', senha: 'errada' });
    const roteiro: RoteiroRequisicao = { desafio: true, status: 407, respostasLogin: [] };
    mocks.request.mockImplementation(() => new RequisicaoFalsa(roteiro));

    await expect(buscarRedeExterna(url, { signal: sinal() })).rejects.toMatchObject({ motivo: 'credenciais_recusadas' });
    await expect(buscarRedeExterna(url, { signal: sinal() })).rejects.toMatchObject({ motivo: 'credenciais_recusadas' });

    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(roteiro.respostasLogin).toEqual([['ana', 'errada']]);
    expect(mocks.marcarRecusadas).toHaveBeenCalledTimes(1);
    expect(mocks.falharAutenticacao.mock.calls.map(([motivo]) => motivo)).toEqual(['credenciais_recusadas', 'credenciais_recusadas']);
  });

  it('um lote simultâneo com credenciais erradas faz uma única tentativa com a senha', async () => {
    mocks.fetch.mockImplementation(async () => new Response(null, { status: 407 }));
    mocks.obterCredenciais.mockResolvedValue({ usuario: 'ana', senha: 'errada' });
    const roteiro: RoteiroRequisicao = { desafio: true, status: 407, respostasLogin: [] };
    mocks.request.mockImplementation(() => new RequisicaoFalsa(roteiro));

    const resultados = await Promise.allSettled([
      buscarRedeExterna(url, { signal: sinal() }),
      buscarRedeExterna(url, { signal: sinal() }),
    ]);

    expect(resultados.map(resultado => resultado.status)).toEqual(['rejected', 'rejected']);
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});
