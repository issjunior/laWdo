import { net, session } from 'electron';
import type { AuthInfo, Session } from 'electron';
import { Readable } from 'node:stream';
import type { DesafioProxyRede, MotivoFalhaProxyRede } from '../../shared/types/rede.types.js';

// Acesso externo pela pilha do Chromium, que respeita o proxy e os certificados do sistema.
// O fetch do Node ignora ambos.
const PARTICAO_REDE_EXTERNA = 'rede-externa';

type OpcoesFetch = NonNullable<Parameters<Session['fetch']>[1]>;

export interface CredenciaisProxy {
  usuario: string;
  senha: string;
}

// Injetado pelo serviço de proxy para manter o transporte sem dependência de banco ou log.
export interface ProvedorProxy {
  obterCredenciais(): Promise<CredenciaisProxy | null>;
  aoRegistrarDesafio(desafio: DesafioProxyRede): void;
  aoRecusarCredenciais(): void;
  aoFalharAutenticacao(motivo: MotivoFalhaProxyRede, desafio?: DesafioProxyRede): void;
}

export type CodigoErroRedeExterna =
  | 'DNS_INDISPONIVEL'
  | 'REDE_INDISPONIVEL'
  | 'CONEXAO_RECUSADA'
  | 'CONEXAO_INTERROMPIDA'
  | 'TIMEOUT'
  | 'CERTIFICADO_TLS_INVALIDO'
  | 'PROXY_AUTENTICACAO'
  | 'SEM_CONEXAO';

export interface FalhaRedeExterna {
  codigo: CodigoErroRedeExterna;
  transitorio: boolean;
  codigoChromium?: string;
}

export class ErroAutenticacaoProxy extends Error {
  constructor(readonly motivo: MotivoFalhaProxyRede, readonly desafio?: DesafioProxyRede) {
    super(motivo === 'credenciais_recusadas'
      ? `Proxy recusou as credenciais informadas (${desafio?.esquema ?? 'esquema desconhecido'}).`
      : `Proxy exige autenticação (${desafio?.esquema ?? 'esquema desconhecido'}) sem credenciais informadas.`);
    this.name = 'ErroAutenticacaoProxy';
  }
}

const REGRAS_ERRO: ReadonlyArray<readonly [RegExp, CodigoErroRedeExterna]> = [
  [/^ERR_(NAME_NOT_RESOLVED|NAME_RESOLUTION_FAILED)$/, 'DNS_INDISPONIVEL'],
  [/^ERR_(INTERNET_DISCONNECTED|ADDRESS_UNREACHABLE|NETWORK_CHANGED)$/, 'REDE_INDISPONIVEL'],
  [/^ERR_(PROXY_AUTH_\w+|UNEXPECTED_PROXY_AUTH)$/, 'PROXY_AUTENTICACAO'],
  [/^ERR_(CERT_\w+|SSL_\w+|PROXY_CERTIFICATE_INVALID|INSECURE_RESPONSE)$/, 'CERTIFICADO_TLS_INVALIDO'],
  [/^ERR_(CONNECTION_REFUSED|TUNNEL_CONNECTION_FAILED|PROXY_CONNECTION_FAILED|MANDATORY_PROXY_CONFIGURATION_FAILED|PAC_\w+|BLOCKED_BY_\w+)$/, 'CONEXAO_RECUSADA'],
  [/^ERR_(CONNECTION_RESET|CONNECTION_CLOSED|EMPTY_RESPONSE|HTTP2_\w+)$/, 'CONEXAO_INTERROMPIDA'],
  [/^ERR_(CONNECTION_TIMED_OUT|TIMED_OUT)$/, 'TIMEOUT'],
];

const CODIGOS_TRANSITORIOS: ReadonlySet<CodigoErroRedeExterna> = new Set([
  'CONEXAO_INTERROMPIDA',
  'TIMEOUT',
  'REDE_INDISPONIVEL',
  'SEM_CONEXAO',
]);

const provedorSemConfiguracao: ProvedorProxy = {
  obterCredenciais: async () => null,
  aoRegistrarDesafio: () => undefined,
  aoRecusarCredenciais: () => undefined,
  aoFalharAutenticacao: () => undefined,
};

let provedorProxy: ProvedorProxy = provedorSemConfiguracao;
const estadoDesafio: { credenciaisRecusadas: boolean; desafio?: DesafioProxyRede } = { credenciaisRecusadas: false };
let sessaoRedeExterna: Session | undefined;
const sessoesComDesafio = new Set<Session>();
let filaDesafioProxy: Promise<unknown> = Promise.resolve();

export function definirProvedorProxy(provedor: ProvedorProxy): void {
  provedorProxy = provedor;
}

export function obterEstadoDesafioProxy(): { credenciaisRecusadas: boolean; desafio?: DesafioProxyRede } {
  return { ...estadoDesafio };
}

export function redefinirDesafioProxy(): void {
  estadoDesafio.credenciaisRecusadas = false;
}

// O Chromium guarda a autenticação do proxy e mantém conexões já autenticadas até o app fechar.
// Sem isto, credenciais removidas ou trocadas continuam valendo.
export async function esquecerAutenticacaoProxy(): Promise<void> {
  await Promise.all([...sessoesComDesafio].map(async sessao => {
    await sessao.clearAuthCache();
    await sessao.closeAllConnections();
  }));
}

function obterSessao(): Session {
  if (!sessaoRedeExterna) {
    sessaoRedeExterna = session.fromPartition(PARTICAO_REDE_EXTERNA, { cache: false });
    // O ses.fetch devolve url vazia, então um redirecionamento para HTTP só pode ser barrado antes do envio.
    // Não usar onBeforeRequest: o Electron aceita um ouvinte por evento e isso derrubaria o bloqueio do teste de carga.
    sessaoRedeExterna.webRequest.onBeforeSendHeaders({ urls: ['http://*/*'] }, (_detalhes, responder) => responder({ cancel: true }));
  }
  return sessaoRedeExterna;
}

export async function buscarRedeExterna(url: string, init: RequestInit & { signal: AbortSignal }): Promise<Response> {
  if (new URL(url).protocol !== 'https:') throw new Error('Acesso externo permitido somente por HTTPS.');
  return buscarComDesafioProxy(obterSessao(), url, { ...init, bypassCustomProtocolHandlers: true });
}

// Um 407 é repetido uma vez com as credenciais do proxy guardadas. As repetições são enfileiradas
// para que um lote de requisições simultâneas não gere várias tentativas com senha errada.
export async function buscarComDesafioProxy(sessao: Session, url: string, init: OpcoesFetch): Promise<Response> {
  sessoesComDesafio.add(sessao);
  const resposta = await sessao.fetch(url, init);
  if (resposta.status !== 407) return resposta;
  await resposta.body?.cancel().catch(() => undefined);
  return enfileirarDesafioProxy(() => repetirComCredenciaisProxy(sessao, url, init));
}

function enfileirarDesafioProxy<T>(tarefa: () => Promise<T>): Promise<T> {
  const resultado = filaDesafioProxy.then(tarefa);
  filaDesafioProxy = resultado.catch(() => undefined);
  return resultado;
}

async function repetirComCredenciaisProxy(sessao: Session, url: string, init: OpcoesFetch): Promise<Response> {
  if (estadoDesafio.credenciaisRecusadas) throw falharAutenticacao('credenciais_recusadas');
  const credenciais = await provedorProxy.obterCredenciais();
  const corpo = await prepararCorpoRepetivel(init.body);
  const cabecalhos = new Headers(init.headers);
  if (corpo?.tipo && !cabecalhos.has('content-type')) cabecalhos.set('content-type', corpo.tipo);
  return requisitarComDesafioProxy(sessao, url, init, { credenciais, cabecalhos, corpo: corpo?.bytes });
}

function falharAutenticacao(motivo: MotivoFalhaProxyRede): ErroAutenticacaoProxy {
  provedorProxy.aoFalharAutenticacao(motivo, estadoDesafio.desafio);
  return new ErroAutenticacaoProxy(motivo, estadoDesafio.desafio);
}

interface CorpoRepetivel {
  bytes: Buffer;
  tipo: string | null;
}

async function prepararCorpoRepetivel(corpo: OpcoesFetch['body']): Promise<CorpoRepetivel | undefined> {
  if (corpo === undefined || corpo === null) return undefined;
  if (corpo instanceof ReadableStream) throw new Error('Corpo em stream não pode ser repetido após desafio de proxy.');
  const resposta = new Response(corpo);
  return { bytes: Buffer.from(await resposta.arrayBuffer()), tipo: resposta.headers.get('content-type') };
}

interface PedidoRepetido {
  credenciais: CredenciaisProxy | null;
  cabecalhos: Headers;
  corpo?: Buffer;
}

// Usa o ClientRequest porque ele expõe o evento login do proxy. A repetição não depende do cache de autenticação do ses.fetch.
function requisitarComDesafioProxy(sessao: Session, url: string, init: OpcoesFetch, pedido: PedidoRepetido): Promise<Response> {
  return new Promise<Response>((resolver, rejeitar) => {
    let tentouCredenciais = false;
    const requisicao = net.request({ url, method: init.method ?? 'GET', session: sessao, redirect: init.redirect ?? 'follow' });
    const cancelar = () => {
      requisicao.abort();
      rejeitar(new DOMException('Requisição cancelada.', 'AbortError'));
    };
    if (init.signal?.aborted) {
      cancelar();
      return;
    }
    init.signal?.addEventListener('abort', cancelar, { once: true });

    requisicao.on('login', (autenticacao: AuthInfo, responder) => {
      if (!autenticacao.isProxy) {
        responder();
        return;
      }
      const desafio: DesafioProxyRede = {
        esquema: autenticacao.scheme,
        host: autenticacao.host,
        porta: autenticacao.port,
        realm: autenticacao.realm,
        registradoEm: new Date().toISOString(),
      };
      estadoDesafio.desafio = desafio;
      provedorProxy.aoRegistrarDesafio(desafio);
      if (!pedido.credenciais || tentouCredenciais) {
        responder();
        return;
      }
      tentouCredenciais = true;
      responder(pedido.credenciais.usuario, pedido.credenciais.senha);
    });

    requisicao.on('response', resposta => {
      const status = resposta.statusCode ?? 0;
      if (status === 407) {
        requisicao.abort();
        if (tentouCredenciais) {
          estadoDesafio.credenciaisRecusadas = true;
          provedorProxy.aoRecusarCredenciais();
        }
        rejeitar(falharAutenticacao(tentouCredenciais ? 'credenciais_recusadas' : 'sem_credenciais'));
        return;
      }
      const semCorpo = status === 204 || status === 205 || status === 304;
      // O IncomingMessage implementa Readable (contrapressão preservada); a tipagem do Electron não declara isso.
      const corpo = Readable.toWeb(resposta as unknown as Readable) as unknown as ReadableStream<Uint8Array>;
      resolver(new Response(semCorpo ? null : corpo, {
        status,
        statusText: resposta.statusMessage ?? '',
        headers: cabecalhosDe(resposta.headers),
      }));
    });
    requisicao.on('error', erro => {
      rejeitar(erro);
    });

    pedido.cabecalhos.forEach((valor, nome) => requisicao.setHeader(nome, valor));
    if (pedido.corpo) requisicao.end(pedido.corpo);
    else requisicao.end();
  });
}

function cabecalhosDe(cabecalhos: Record<string, string | string[] | undefined>): Headers {
  const resultado = new Headers();
  for (const [nome, valor] of Object.entries(cabecalhos)) {
    for (const item of [valor].flat()) {
      if (item !== undefined) resultado.append(nome, item);
    }
  }
  return resultado;
}

// Não trata cancelamento nem tempo esgotado: o chamador consulta antes o próprio signal.
export function classificarErroRedeExterna(erro: unknown): FalhaRedeExterna {
  if (erro instanceof ErroAutenticacaoProxy) return { codigo: 'PROXY_AUTENTICACAO', transitorio: false };
  const mensagem = erro instanceof Error ? erro.message : '';
  const codigoChromium = /net::(ERR_[A-Z0-9_]+)/.exec(mensagem)?.[1];
  // Rejeição do Electron para redirect: 'error', que não traz código net::.
  const redirecionamentoRecusado = mensagem.includes("redirect policy was 'error'");
  const codigo: CodigoErroRedeExterna = redirecionamentoRecusado
    ? 'CONEXAO_RECUSADA'
    : REGRAS_ERRO.find(([padrao]) => padrao.test(codigoChromium ?? ''))?.[1] ?? 'SEM_CONEXAO';
  return { codigo, transitorio: CODIGOS_TRANSITORIOS.has(codigo), ...(codigoChromium ? { codigoChromium } : {}) };
}

// Página de proxy, portal cativo ou bloqueio no lugar da resposta esperada.
export function respostaPareceBloqueio(resposta: Response): boolean {
  return resposta.headers.get('content-type')?.toLowerCase().includes('text/html') ?? false;
}
