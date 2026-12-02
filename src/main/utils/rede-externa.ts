import { session } from 'electron';
import type { Session } from 'electron';

// Acesso externo pela pilha do Chromium, que respeita o proxy e os certificados do sistema.
// O fetch do Node ignora ambos.
const PARTICAO_REDE_EXTERNA = 'rede-externa';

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

let sessaoRedeExterna: Session | undefined;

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
  return obterSessao().fetch(url, { ...init, bypassCustomProtocolHandlers: true });
}

// Não trata cancelamento nem tempo esgotado: o chamador consulta antes o próprio signal.
export function classificarErroRedeExterna(erro: unknown): FalhaRedeExterna {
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
