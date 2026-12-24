import { classificarFalhaListaRepsGdl, contextualizarTransporteGdl } from './gdl-minhas-reps-erro.service.js';
import { atividadeGdlService } from './gdl-atividade.service.js';
import { gdlCertificadoService } from './gdl-certificado.service.js';
import { conexaoGdlService, type ObservacaoConexaoGdl } from './gdl-conexao.service.js';
import { notificarContextoGdlAlterado, observarContextoGdl, obterVersaoContextoGdl } from './gdl-agendamento-eventos.service.js';
import { definirAmbienteConsultaGdl, destinoApiGdlPermitido, registrarRespostaGdl } from './gdl-diagnostico.service.js';
import fs from 'fs';
import path from 'path';
import { createHash, randomUUID } from 'crypto';
import { Buffer } from 'node:buffer';
import { inflateRaw } from 'node:zlib';
import { promisify } from 'node:util';
import { open, stat } from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { app, session } from 'electron';
import type { Session } from 'electron';
import { descartarSessoesWebGdl, listarPaginaMinhasRepsGdl, lerDetalhesRepAutorizadaGdl, loginWebGdlRecusado } from './gdl-pagina.service.js';
import type { PaginaMinhasRepsGdl } from '../../shared/types/gdl-minhas-reps.types.js';
import { MENSAGEM_CREDENCIAIS_ILEGIVEIS } from '../../shared/gdl/conexao.js';
import { descartarCredenciaisIlegiveis } from '../utils/segredo-cifrado.js';
import { CHAVE_HOMOLOGACAO_GDL_HABILITADA, resolverAmbienteGdl } from '../../shared/gdl/ambiente.js';
import type { AmbienteGdl } from '../../shared/gdl/ambiente.js';
import { getLogger } from '../utils/logger.js';
import { configuracaoService } from './configuracao.service.js';
import { processarImagem } from './processador-imagens.service.js';
import { abrirCacheFotosGdl, type CacheFotosGdl } from './gdl-fotos-cache.service.js';
import { otimizarFotoGdl, VERSAO_OTIMIZACAO_FOTO_GDL } from './imagem-laudo.service.js';
import { interpretarGdlListaRepsInvestigacaoJson, interpretarGdlRepJson } from './gdl.schema.js';
import { consultarReferenciasMesmoCasoGdl } from './gdl-reps-mesmo-caso.service.js';
import type { RepsMesmoCasoGdl } from '../../shared/gdl/reps-mesmo-caso.js';
import type { GdlRepValidada } from './gdl.schema.js';
import type {
  ArquivoRepGdl,
  DuplicataImagemRepGdl,
  ListaImagensRepGdl,
  ImagemRepGdlAdicionadaAoLaudo,
  ImagemRepGdlCapturada,
  MiniaturaArquivoRepGdl,
  ProgressoListaFotosGdl,
  ResultadoCapturaImagensLaudoGdl,
  ResultadoCapturaImagensRepGdl,
} from '../../shared/types/gdl-arquivos.types.js';

const log = getLogger('gdl');

// Fixos: as credenciais só podem seguir para os servidores oficiais.
const ENDERECO_API_GDL: Record<AmbienteGdl, string> = {
  producao: 'https://www.gdl.sesp.parana/SAC/GDL_IC_NET/api',
  homologacao: 'https://iishml01.pr.gov.br/SAC/GDL_IC_NET/api',
};
const ORIGENS_GDL = new Set(Object.values(ENDERECO_API_GDL).map(endereco => new URL(endereco).origin));

interface GdlCredenciais {
  baseUrl: string;
  login: string;
  senha: string;
  cpfUsuario?: string;
}

interface GdlCredenciaisEntrada {
  login: string;
  senha: string;
  cpfUsuario?: string;
}

interface GdlTesteResultado {
  falha?: import('../../shared/types/gdl-minhas-reps.types.js').FalhaListaRepsGdl;
  sucesso: boolean;
  latencia: number;
  statusCode: number;
  autenticado: boolean;
  ambiente: string;
  endpointTestado: string;
  erro?: string;
  rede?: GdlTesteEtapa;
}

interface GdlTesteEtapa {
  sucesso: boolean;
  latencia: number;
  statusCode: number;
  endpointTestado: string;
  erro?: string;
}

interface FiltroConsultaInvestigacao {
  numeroCaso?: number;
  numeroOrigem: string;
  anoOrigem?: number;
}

export interface GdlConsultaResultado {
  falha?: import('../../shared/types/gdl-minhas-reps.types.js').FalhaListaRepsGdl;
  repsMesmoCaso?: RepsMesmoCasoGdl;
  sucesso: boolean;
  dados: GdlRepValidada | null;
  ambiente?: AmbienteGdl;
  naturezaExame?: string;
  erroNaturezaExame?: string;
  statusRep?: string;
  erro?: string;
}

export interface GdlValidacaoSessao {
  ambiente: string;
  validado: boolean;
  numeroRep?: string;
  anoRep?: string;
  dataHora?: string;
}

const GDL_ESTADO_DIR = path.join(app.getPath('userData'), 'gdl');
const GDL_ESTADO_FILE = path.join(GDL_ESTADO_DIR, 'validacao-sessao.json');
const GDL_DOWNLOADS_DIR = path.join(GDL_ESTADO_DIR, 'downloads-temporarios');
const TIMEOUT_INATIVIDADE_DOWNLOAD_GDL_MS = 30000;
const LIMITE_BYTES_ZIP_GDL = 1024 * 1024 * 1024;
const LIMITE_BYTES_FOTO_GDL = 50 * 1024 * 1024;
const LIMITE_RAZAO_DESCOMPRESSAO_GDL = 100;
const LIMITE_ENTRADAS_ZIP_GDL = 1000;
const TEMPO_SESSAO_FOTOS_GDL_MS = 15 * 60 * 1000;
const EXTENSOES_IMAGEM_GDL = new Set(['jpg', 'jpeg', 'png', 'gif', 'bmp']);
const sessoesComCertificadoConfigurado = new WeakSet<Session>();

let sessaoApiRenovada: Session | undefined;
let sessaoFotos: Session | undefined;

function obterSessaoRedeGdl(sessaoRede: Session = sessaoApiRenovada ?? session.defaultSession) {
  if (sessoesComCertificadoConfigurado.has(sessaoRede)) return sessaoRede;

  sessaoRede.setCertificateVerifyProc((requisicao, callback) => callback(gdlCertificadoService.verificar(requisicao)));
  sessoesComCertificadoConfigurado.add(sessaoRede);
  return sessaoRede;
}

// O download segue redirecionamentos, e o cabeçalho com o CPF iria junto. Fora dos servidores do GDL, barra antes do envio.
function obterSessaoFotosGdl(): Session {
  if (!sessaoFotos) {
    sessaoFotos = obterSessaoRedeGdl(session.fromPartition(`gdl-fotos-${randomUUID()}`, { cache: false }));
    // Não usar onBeforeRequest: derrubaria o bloqueio do teste de carga (um ouvinte por evento).
    sessaoFotos.webRequest.onBeforeSendHeaders((detalhes, responder) => responder({ cancel: !ORIGENS_GDL.has(new URL(detalhes.url).origin) }));
  }
  return sessaoFotos;
}

export function confirmarCertificadoGdl(impressaoDigital: string): void {
  if (!gdlCertificadoService.confirmar(impressaoDigital)) {
    throw new Error('O certificado apresentado pelo GDL mudou novamente. Confira os dados atualizados antes de confirmar.');
  }
  // O Electron guarda a recusa anterior na sessão, mesmo após encerrar as conexões. Só uma sessão nova verifica de novo.
  sessaoApiRenovada = session.fromPartition(`gdl-api-${randomUUID()}`, { cache: false });
  sessaoFotos = undefined;
  descartarSessoesWebGdl();
  notificarContextoGdlAlterado();
}

export async function acessoGdlPausadoPorCertificado(): Promise<boolean> {
  return gdlCertificadoService.obterPendente() !== null && await obterAmbienteEfetivo() === 'producao';
}

interface ArquivoRepInterno extends ArquivoRepGdl {
  indiceEntradaZip: number
}

interface EntradaZipFoto {
  nome: string
  tamanho: number
  tamanhoCompactado: number
  metodoCompactacao: number
  deslocamentoCabecalhoLocal: number
  criptografada: boolean
}

const validacaoSessaoGdl: Record<AmbienteGdl, GdlValidacaoSessao> = {
  homologacao: {
    ambiente: 'Homologação',
    validado: false,
  },
  producao: {
    ambiente: 'Produção',
    validado: false,
  },
};

function criarEstadoPadrao(): Record<AmbienteGdl, GdlValidacaoSessao> {
  return {
    homologacao: {
      ambiente: 'Homologação',
      validado: false,
    },
    producao: {
      ambiente: 'Produção',
      validado: false,
    },
  };
}

function persistirValidacaoSessao(): void {
  try {
    fs.mkdirSync(GDL_ESTADO_DIR, { recursive: true });
    fs.writeFileSync(GDL_ESTADO_FILE, JSON.stringify(validacaoSessaoGdl, null, 2), 'utf-8');
  } catch (error) {
    log.warn('Falha ao persistir validação de sessão GDL', { error });
  }
}

function carregarValidacaoSessaoPersistida(): void {
  try {
    if (!fs.existsSync(GDL_ESTADO_FILE)) {
      return;
    }

    const conteudo = fs.readFileSync(GDL_ESTADO_FILE, 'utf-8');
    const parsed = JSON.parse(conteudo) as Partial<Record<AmbienteGdl, GdlValidacaoSessao>>;

    validacaoSessaoGdl.homologacao = {
      ...criarEstadoPadrao().homologacao,
      ...(parsed.homologacao || {}),
      ambiente: 'Homologação',
    };
    validacaoSessaoGdl.producao = {
      ...criarEstadoPadrao().producao,
      ...(parsed.producao || {}),
      ambiente: 'Produção',
    };
  } catch (error) {
    log.warn('Falha ao carregar validação persistida de sessão GDL', { error });
  }
}

function normalizarAmbiente(ambiente?: string): AmbienteGdl {
  return ambiente === 'homologacao' ? 'homologacao' : 'producao';
}

async function obterAmbienteEfetivo(ambiente?: string): Promise<AmbienteGdl> {
  const [configurado, habilitada] = await Promise.all([
    ambiente === undefined ? configuracaoService.obter('gdl_ambiente') : Promise.resolve(ambiente),
    configuracaoService.obter(CHAVE_HOMOLOGACAO_GDL_HABILITADA),
  ]);
  return resolverAmbienteGdl(configurado, habilitada);
}

function getAmbienteLabel(ambiente: AmbienteGdl): string {
  return ambiente === 'producao' ? 'Produção' : 'Homologação';
}

interface SessaoFotosGdl {
  laudoId: string
  numero: string
  ano: string
  caminhoZip: string
  arquivos: ArquivoRepInterno[]
  entradasZip: EntradaZipFoto[]
  miniaturas: Map<string, string>
  cacheFotos: CacheFotosGdl
  expiraEm: number
}

const sessoesFotosGdl = new Map<string, SessaoFotosGdl>()

function limparValidacaoSessaoInterna(ambiente: AmbienteGdl, atualizarConexao = true): GdlValidacaoSessao {
  validacaoSessaoGdl[ambiente] = {
    ambiente: getAmbienteLabel(ambiente),
    validado: false,
  };
  persistirValidacaoSessao();
  if (atualizarConexao) conexaoGdlService.limparAutenticacao(ambiente);
  return validacaoSessaoGdl[ambiente];
}

function registrarValidacaoSessao(ambiente: AmbienteGdl, numeroRep: string, anoRep: string): GdlValidacaoSessao {
  validacaoSessaoGdl[ambiente] = {
    ambiente: getAmbienteLabel(ambiente),
    validado: true,
    numeroRep,
    anoRep,
    dataHora: new Date().toISOString(),
  };
  persistirValidacaoSessao();
  return validacaoSessaoGdl[ambiente];
}

export function obterValidacaoSessao(ambiente?: string): GdlValidacaoSessao {
  const amb = normalizarAmbiente(ambiente);
  return { ...validacaoSessaoGdl[amb] };
}

export function limparValidacaoSessao(ambiente?: string): GdlValidacaoSessao {
  const amb = normalizarAmbiente(ambiente);
  return { ...limparValidacaoSessaoInterna(amb) };
}

carregarValidacaoSessaoPersistida();

function normalizarCredenciaisGdl(credenciais: GdlCredenciaisEntrada): GdlCredenciaisEntrada {
  const cpfUsuario = credenciais.cpfUsuario?.replace(/\D/g, '') || undefined;
  return {
    login: credenciais.login.trim(),
    senha: credenciais.senha.trim(),
    ...(cpfUsuario ? { cpfUsuario } : {}),
  };
}

async function lerCredenciaisSalvas(ambiente: AmbienteGdl): Promise<{ credenciais: GdlCredenciais; ilegiveis: boolean }> {
  const { ilegiveis, ...lidas } = descartarCredenciaisIlegiveis({
    login: await configuracaoService.obter(`gdl_login_${ambiente}`),
    senha: await configuracaoService.obter(`gdl_senha_${ambiente}`),
    cpfUsuario: await configuracaoService.obter(`gdl_cpf_usuario_${ambiente}`),
  });

  return { credenciais: { baseUrl: ENDERECO_API_GDL[ambiente], ...normalizarCredenciaisGdl(lidas) }, ilegiveis };
}

async function carregarCredenciais(ambiente: AmbienteGdl): Promise<GdlCredenciais> {
  const { credenciais, ilegiveis } = await lerCredenciaisSalvas(ambiente);
  if (ilegiveis) throw new Error(MENSAGEM_CREDENCIAIS_ILEGIVEIS);
  return credenciais;
}

/** Com credenciais ilegíveis ou já recusadas pelo GDL, a consulta só volta por ação do usuário. */
export async function credenciaisGdlExigemUsuario(): Promise<boolean> {
  const { credenciais, ilegiveis } = await lerCredenciaisSalvas(await obterAmbienteEfetivo());
  return ilegiveis || loginWebGdlRecusado(credenciais);
}

function buildAuthHeader(login: string, senha: string): string {
  const token = Buffer.from(`${login}:${senha}`).toString('base64');
  return `Basic ${token}`;
}

async function requisitarGdl(
  url: string,
  method: string,
  headers: Record<string, string>,
  body?: string,
  timeout: number = 15000,
  observarConexao = true,
): Promise<{ statusCode: number; data: string; redirecionado: boolean; paginaAutenticacao: boolean; observacaoConexao: ObservacaoConexaoGdl | null }> {
  if (!destinoApiGdlPermitido(url, method)) throw new Error('Operação GDL não permitida: somente consultas de leitura.');
  await atividadeGdlService.antesDaRequisicao();
  const observacaoConexao = observarConexao ? await conexaoGdlService.capturarRequisicao(url, headers.Authorization).catch(() => null) : null;
  let respostaRecebida = false;
  let statusHttpRecebido: number | undefined;
  const inicio = performance.now();
  const sessaoRede = obterSessaoRedeGdl();
  const controller = new AbortController();
  const temporizador = setTimeout(() => controller.abort(), timeout);
  try {
    const resposta = await sessaoRede.fetch(url, {
      method,
      headers,
      redirect: 'manual',
      cache: 'no-store',
      ...(body ? { body } : {}),
      signal: controller.signal,
    });
    respostaRecebida = true;
    statusHttpRecebido = resposta.status;
    conexaoGdlService.registrarRede(observacaoConexao, resposta.status < 500 && resposta.status !== 408);
    const data = await resposta.text();
    await registrarRespostaGdl({ etapa: 'resposta_original', operacao: new URL(url).pathname.split('/api/')[1],
      metodo: method, duracaoMs: performance.now() - inicio, statusHttp: resposta.status,
      redirecionamentoBloqueado: resposta.status >= 300 && resposta.status < 400 }, data);
    if (resposta.status >= 300 && resposta.status < 400) throw new Error('Redirecionamento da API GDL bloqueado para preservar a consulta de leitura.');
    return {
      observacaoConexao,
      statusCode: resposta.status,
      data,
      redirecionado: resposta.redirected,
      paginaAutenticacao: /\/(?:Account\/|Login(?:\.aspx)?(?:\/|$))/i.test(new URL(resposta.url || url).pathname),
    };
  } catch (error) {
    if (!respostaRecebida) conexaoGdlService.registrarRede(observacaoConexao, false);
    await registrarRespostaGdl({ etapa: 'falha_transporte', operacao: new URL(url).pathname.split('/api/')[1], metodo: method, duracaoMs: performance.now() - inicio, timeout: controller.signal.aborted });
    throw contextualizarTransporteGdl(gdlCertificadoService.explicarFalha(error, url), respostaRecebida, controller.signal.aborted, statusHttpRecebido);
  } finally {
    clearTimeout(temporizador);
  }
}

function extrairExtensao(nomeArquivo: string): string {
  const partes = nomeArquivo.toLowerCase().split('.');
  return partes.length > 1 ? partes.at(-1) || '' : '';
}

function lerInteiroZip64(bytes: Buffer, cursor: number): number {
  if (cursor + 8 > bytes.length) throw new Error('Metadados ZIP64 incompletos na Lista de Fotos.');
  const valor = bytes.readBigUInt64LE(cursor);
  if (valor > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('A Lista de Fotos excede a capacidade de processamento do aplicativo.');
  return Number(valor);
}

function resolverValoresZip64(
  extra: Buffer,
  tamanhoOriginal: number,
  tamanhoCompactadoOriginal: number,
  deslocamentoOriginal: number,
): { tamanho: number; tamanhoCompactado: number; deslocamentoCabecalhoLocal: number } {
  let tamanho = tamanhoOriginal;
  let tamanhoCompactado = tamanhoCompactadoOriginal;
  let deslocamentoCabecalhoLocal = deslocamentoOriginal;
  let cursor = 0;
  while (cursor + 4 <= extra.length) {
    const identificador = extra.readUInt16LE(cursor);
    const comprimento = extra.readUInt16LE(cursor + 2);
    const inicioDados = cursor + 4;
    const fimDados = inicioDados + comprimento;
    if (fimDados > extra.length) break;
    if (identificador === 0x0001) {
      let posicao = inicioDados;
      if (tamanho === 0xffffffff) { tamanho = lerInteiroZip64(extra, posicao); posicao += 8; }
      if (tamanhoCompactado === 0xffffffff) { tamanhoCompactado = lerInteiroZip64(extra, posicao); posicao += 8; }
      if (deslocamentoCabecalhoLocal === 0xffffffff) deslocamentoCabecalhoLocal = lerInteiroZip64(extra, posicao);
      break;
    }
    cursor = fimDados;
  }
  if (tamanho === 0xffffffff || tamanhoCompactado === 0xffffffff || deslocamentoCabecalhoLocal === 0xffffffff) {
    throw new Error('Metadados ZIP64 ausentes na Lista de Fotos.');
  }
  return { tamanho, tamanhoCompactado, deslocamentoCabecalhoLocal };
}

function paraArquivoPublico(arquivo: ArquivoRepInterno): ArquivoRepGdl {
  return {
    idSelecao: arquivo.idSelecao,
    origem: arquivo.origem,
    nomeArquivo: arquivo.nomeArquivo,
    tamanho: arquivo.tamanho,
    dataUpload: arquivo.dataUpload,
    provavelImagem: arquivo.provavelImagem,
    status: arquivo.status,
  };
}

async function gerarThumbnailImagem(bytes: Buffer): Promise<string | undefined> {
  const mimeOriginal = detectarMimeImagem(bytes)
  if (!mimeOriginal) return undefined
  const resultado = await processarImagem({ bytes, mimeOriginal, finalidade: 'miniatura', maiorLado: 320, qualidade: 72, formato: 'jpeg' })
  return `data:${resultado.mimeType};base64,${Buffer.from(resultado.bytes).toString('base64')}`
}

export function listarFotosDoArquivoZip(bytesZip: Buffer, codRep: number): ArquivoRepInterno[] {
  if (bytesZip.length < 4 || bytesZip[0] !== 0x50 || bytesZip[1] !== 0x4b) {
    throw new Error('O GDL não retornou um arquivo ZIP válido para a Lista de Fotos.');
  }
  return criarArquivosDaListaFotos(lerEntradasZip(bytesZip), codRep)
}

function criarArquivosDaListaFotos(entradas: EntradaZipFoto[], codRep: number): ArquivoRepInterno[] {
  return entradas.map((entrada, indice) => {
    const nomeArquivo = path.basename(entrada.nome.replace(/\\/g, '/')) || `Foto ${indice + 1}`;
    const tamanho = entrada.tamanho;
    const provavelImagem = EXTENSOES_IMAGEM_GDL.has(extrairExtensao(nomeArquivo));
    const status = entrada.criptografada || ![0, 8].includes(entrada.metodoCompactacao)
      ? 'Compactação não compatível para captura'
      : entrada.tamanho > LIMITE_BYTES_FOTO_GDL
        ? 'Foto acima do limite de 50 MB para captura'
        : entrada.tamanhoCompactado > 0 && entrada.tamanho / entrada.tamanhoCompactado > LIMITE_RAZAO_DESCOMPRESSAO_GDL
          ? 'Taxa de descompressão não compatível para captura'
      : !provavelImagem ? 'Formato não compatível para captura' : null;
    return {
      idSelecao: createHash('sha256').update(`${codRep}:${indice}:${entrada.nome}:${tamanho}`).digest('hex'),
      origem: 'lista_fotos',
      nomeArquivo,
      tamanho,
      dataUpload: null,
      provavelImagem,
      status,
      indiceEntradaZip: indice,
    };
  });
}

async function lerDoArquivo(caminho: string, posicao: number, tamanho: number): Promise<Buffer> {
  const descritor = await open(caminho, 'r')
  try {
    const tamanhoArquivo = (await descritor.stat()).size
    if (!Number.isSafeInteger(posicao) || !Number.isSafeInteger(tamanho) || posicao < 0 || tamanho < 0
      || tamanho > LIMITE_BYTES_ZIP_GDL || posicao > tamanhoArquivo - tamanho) throw new Error('O índice do arquivo da Lista de Fotos está incompleto ou fora dos limites.')
    const bytes = Buffer.allocUnsafe(tamanho)
    let lidos = 0
    while (lidos < tamanho) {
      const leitura = await descritor.read(bytes, lidos, tamanho - lidos, posicao + lidos)
      if (!leitura.bytesRead) throw new Error('O conteúdo do arquivo ZIP está incompleto.')
      lidos += leitura.bytesRead
    }
    return bytes
  } finally {
    await descritor.close()
  }
}

async function lerEntradasZipDoArquivo(caminho: string): Promise<EntradaZipFoto[]> {
  const tamanhoArquivo = (await stat(caminho)).size
  if (tamanhoArquivo > LIMITE_BYTES_ZIP_GDL || tamanhoArquivo < 4 || !(await lerDoArquivo(caminho, 0, 4)).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    throw new Error('O GDL não retornou um arquivo ZIP válido para a Lista de Fotos.')
  }
  const inicioCauda = Math.max(0, tamanhoArquivo - 65557)
  const cauda = await lerDoArquivo(caminho, inicioCauda, tamanhoArquivo - inicioCauda)
  let deslocamentoEocd = -1
  for (let indice = cauda.length - 22; indice >= 0; indice -= 1) {
    if (cauda.readUInt32LE(indice) === 0x06054b50) {
      deslocamentoEocd = indice
      break
    }
  }
  if (deslocamentoEocd < 0 || deslocamentoEocd + 22 > cauda.length) {
    throw new Error('Não foi possível abrir o arquivo da Lista de Fotos retornado pelo GDL.')
  }
  const quantidade = cauda.readUInt16LE(deslocamentoEocd + 10)
  if (quantidade > LIMITE_ENTRADAS_ZIP_GDL) {
    throw new Error(`A Lista de Fotos ultrapassa o limite de ${LIMITE_ENTRADAS_ZIP_GDL} entradas.`)
  }
  const tamanhoDiretorio = cauda.readUInt32LE(deslocamentoEocd + 12)
  const deslocamentoDiretorio = cauda.readUInt32LE(deslocamentoEocd + 16)
  if (tamanhoDiretorio === 0xffffffff || deslocamentoDiretorio === 0xffffffff) throw new Error('Índice ZIP64 não compatível para a Lista de Fotos.')
  if (tamanhoDiretorio > quantidade * (46 + 3 * 65535) || deslocamentoDiretorio + tamanhoDiretorio > inicioCauda + deslocamentoEocd) {
    throw new Error('O índice do arquivo ZIP está fora dos limites.')
  }
  const diretorio = await lerDoArquivo(caminho, deslocamentoDiretorio, tamanhoDiretorio)
  if (diretorio.length !== tamanhoDiretorio) throw new Error('O índice do arquivo da Lista de Fotos está incompleto.')
  let cursor = 0
  const entradas: EntradaZipFoto[] = []
  for (let indice = 0; indice < quantidade; indice += 1) {
    if (cursor + 46 > diretorio.length || diretorio.readUInt32LE(cursor) !== 0x02014b50) throw new Error('O índice do arquivo da Lista de Fotos está corrompido.')
    const flags = diretorio.readUInt16LE(cursor + 8)
    const metodoCompactacao = diretorio.readUInt16LE(cursor + 10)
    const tamanhoCompactadoOriginal = diretorio.readUInt32LE(cursor + 20)
    const tamanhoOriginal = diretorio.readUInt32LE(cursor + 24)
    const tamanhoNome = diretorio.readUInt16LE(cursor + 28)
    const tamanhoExtra = diretorio.readUInt16LE(cursor + 30)
    const tamanhoComentario = diretorio.readUInt16LE(cursor + 32)
    const deslocamentoOriginal = diretorio.readUInt32LE(cursor + 42)
    const fimNome = cursor + 46 + tamanhoNome
    const fimExtra = fimNome + tamanhoExtra
    const proximo = fimExtra + tamanhoComentario
    if (proximo > diretorio.length) throw new Error('O índice do arquivo da Lista de Fotos está incompleto.')
    const nome = diretorio.subarray(cursor + 46, fimNome).toString('utf8')
    const valores = resolverValoresZip64(diretorio.subarray(fimNome, fimExtra), tamanhoOriginal, tamanhoCompactadoOriginal, deslocamentoOriginal)
    if (!nome.endsWith('/') && !nome.endsWith('\\')) entradas.push({ nome, ...valores, metodoCompactacao, criptografada: (flags & 1) !== 0 })
    cursor = proximo
  }
  return entradas
}

function lerEntradasZip(bytesZip: Buffer): EntradaZipFoto[] {
  let deslocamentoEocd = -1;
  for (let indice = bytesZip.length - 22; indice >= Math.max(0, bytesZip.length - 65557); indice -= 1) {
    if (bytesZip.readUInt32LE(indice) === 0x06054b50) {
      deslocamentoEocd = indice;
      break;
    }
  }
  if (deslocamentoEocd < 0 || deslocamentoEocd + 22 > bytesZip.length) {
    throw new Error('Não foi possível abrir o arquivo da Lista de Fotos retornado pelo GDL.');
  }
  const quantidade = bytesZip.readUInt16LE(deslocamentoEocd + 10);
  if (quantidade > LIMITE_ENTRADAS_ZIP_GDL) {
    throw new Error(`A Lista de Fotos ultrapassa o limite de ${LIMITE_ENTRADAS_ZIP_GDL} entradas.`);
  }
  let cursor = bytesZip.readUInt32LE(deslocamentoEocd + 16);
  const entradas: EntradaZipFoto[] = [];
  for (let indice = 0; indice < quantidade; indice += 1) {
    if (cursor + 46 > bytesZip.length || bytesZip.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('O índice do arquivo da Lista de Fotos está corrompido.');
    }
    const flags = bytesZip.readUInt16LE(cursor + 8);
    const metodoCompactacao = bytesZip.readUInt16LE(cursor + 10);
    const tamanhoCompactadoOriginal = bytesZip.readUInt32LE(cursor + 20);
    const tamanhoOriginal = bytesZip.readUInt32LE(cursor + 24);
    const tamanhoNome = bytesZip.readUInt16LE(cursor + 28);
    const tamanhoExtra = bytesZip.readUInt16LE(cursor + 30);
    const tamanhoComentario = bytesZip.readUInt16LE(cursor + 32);
    const deslocamentoOriginal = bytesZip.readUInt32LE(cursor + 42);
    const fimNome = cursor + 46 + tamanhoNome;
    const fimExtra = fimNome + tamanhoExtra;
    const proximo = fimNome + tamanhoExtra + tamanhoComentario;
    if (proximo > bytesZip.length) throw new Error('O índice do arquivo da Lista de Fotos está incompleto.');
    const nome = bytesZip.subarray(cursor + 46, fimNome).toString('utf8');
    const { tamanho, tamanhoCompactado, deslocamentoCabecalhoLocal } = resolverValoresZip64(
      bytesZip.subarray(fimNome, fimExtra),
      tamanhoOriginal,
      tamanhoCompactadoOriginal,
      deslocamentoOriginal,
    );
    if (!nome.endsWith('/') && !nome.endsWith('\\')) {
      entradas.push({ nome, tamanho, tamanhoCompactado, metodoCompactacao, deslocamentoCabecalhoLocal, criptografada: (flags & 1) !== 0 });
    }
    cursor = proximo;
  }
  return entradas;
}

function detectarMimeImagem(bytes: Buffer): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.length >= 6 && (bytes.subarray(0, 6).toString('ascii') === 'GIF87a' || bytes.subarray(0, 6).toString('ascii') === 'GIF89a')) return 'image/gif';
  if (bytes.length >= 2 && bytes.subarray(0, 2).toString('ascii') === 'BM') return 'image/bmp';
  return null;
}

type InformarProgressoDownloadGdl = (progresso: Omit<ProgressoListaFotosGdl, 'laudoId'>) => void;

async function baixarArquivoGdl(
  url: string,
  headers: Record<string, string>,
  informarProgresso?: InformarProgressoDownloadGdl,
): Promise<{ statusCode: number; contentType: string; caminhoTemporario?: string; hashZip?: string }> {
  await atividadeGdlService.antesDaRequisicao();
  const observacaoConexao = await conexaoGdlService.capturarRequisicao(url, headers.Authorization).catch(() => null);
  let respostaRecebida = false;
  let statusHttpRecebido: number | undefined;
  const sessaoRede = obterSessaoFotosGdl();
  const controller = new AbortController();
  let temporizador: NodeJS.Timeout | undefined;
  const reiniciarTimeoutInatividade = () => {
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => controller.abort(), TIMEOUT_INATIVIDADE_DOWNLOAD_GDL_MS);
  };
  reiniciarTimeoutInatividade();
  try {
    const resposta = await sessaoRede.fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: controller.signal,
    });
    respostaRecebida = true;
    statusHttpRecebido = resposta.status;
    conexaoGdlService.registrarRede(observacaoConexao, resposta.status < 500 && resposta.status !== 408);
    if (!resposta.ok || !resposta.body) return { statusCode: resposta.status, contentType: resposta.headers.get('content-type') || '' };
    const contentLengthCabecalho = resposta.headers.get('content-length');
    const contentLength = contentLengthCabecalho === null ? Number.NaN : Number(contentLengthCabecalho);
    if (Number.isFinite(contentLength) && contentLength > LIMITE_BYTES_ZIP_GDL) {
      throw new Error('A Lista de Fotos ultrapassa o limite de 1 GB permitido para importação.')
    }
    fs.mkdirSync(GDL_DOWNLOADS_DIR, { recursive: true })
    const caminhoTemporario = path.join(GDL_DOWNLOADS_DIR, `lista-fotos-${Date.now()}-${process.pid}-${Math.random().toString(16).slice(2)}.zip`)
    let bytesRecebidos = 0
    const hashZip = createHash('sha256')
    let ultimaAtualizacaoProgressoEm = 0
    let ultimoPercentualInformado: number | null = null
    const totalBytes = Number.isFinite(contentLength) && contentLength >= 0 ? contentLength : null
    informarProgresso?.({
      fase: 'baixando',
      descricao: 'Baixando a Lista de Fotos do GDL…',
      percentual: totalBytes && totalBytes > 0 ? 0 : null,
      bytesRecebidos,
      totalBytes,
    })
    const limite = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytesRecebidos += chunk.length
        hashZip.update(chunk)
        reiniciarTimeoutInatividade()
        if (bytesRecebidos > LIMITE_BYTES_ZIP_GDL) {
          callback(new Error('A Lista de Fotos ultrapassa o limite de 1 GB permitido para importação.'))
          return
        }
        const agora = Date.now()
        const percentual = totalBytes && totalBytes > 0 ? Math.min(100, Math.round((bytesRecebidos / totalBytes) * 100)) : null
        if (percentual === 100 || percentual !== ultimoPercentualInformado || agora - ultimaAtualizacaoProgressoEm >= 250) {
          informarProgresso?.({
            fase: 'baixando',
            descricao: 'Baixando a Lista de Fotos do GDL…',
            percentual,
            bytesRecebidos,
            totalBytes,
          })
          ultimaAtualizacaoProgressoEm = agora
          ultimoPercentualInformado = percentual
        }
        callback(null, chunk)
      },
    })
    try {
      await pipeline(
        Readable.fromWeb(resposta.body as unknown as import('node:stream/web').ReadableStream),
        limite,
        fs.createWriteStream(caminhoTemporario, { flags: 'wx' }),
      )
      return { statusCode: resposta.status, contentType: resposta.headers.get('content-type') || '', caminhoTemporario, hashZip: hashZip.digest('hex') }
    } catch (error) {
      if (fs.existsSync(caminhoTemporario)) fs.unlinkSync(caminhoTemporario)
      throw error
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('ERR_BLOCKED_BY_CLIENT')) {
      log.warn('Redirecionamento da Lista de Fotos para fora do GDL bloqueado.');
      throw new Error('O GDL indicou outro servidor para a Lista de Fotos, e o laWdo bloqueou o download para proteger seus dados. Tente novamente; se persistir, avise a TI da instituição.', { cause: error });
    }
    if (!respostaRecebida) conexaoGdlService.registrarRede(observacaoConexao, false);
    throw contextualizarTransporteGdl(gdlCertificadoService.explicarFalha(error, url), respostaRecebida, controller.signal.aborted, statusHttpRecebido);
  } finally {
    if (temporizador) clearTimeout(temporizador);
  }
}

async function extrairEntradaZipDoArquivo(caminho: string, entrada: EntradaZipFoto): Promise<Buffer> {
  if (entrada.criptografada || ![0, 8].includes(entrada.metodoCompactacao)) throw new Error('Compactação da foto incompatível.')
  if (!Number.isSafeInteger(entrada.tamanho) || entrada.tamanho < 0 || !Number.isSafeInteger(entrada.tamanhoCompactado)
    || entrada.tamanhoCompactado < 0 || entrada.tamanhoCompactado > LIMITE_BYTES_FOTO_GDL + 1024 * 1024) throw new Error('Tamanho da foto inválido.')
  if (entrada.tamanho > LIMITE_BYTES_FOTO_GDL) throw new Error('A foto ultrapassa o limite de 50 MB para captura.')
  if (entrada.tamanhoCompactado > 0 && entrada.tamanho / entrada.tamanhoCompactado > LIMITE_RAZAO_DESCOMPRESSAO_GDL) {
    throw new Error('A taxa de descompressão da foto não é segura para captura.')
  }
  const cabecalho = await lerDoArquivo(caminho, entrada.deslocamentoCabecalhoLocal, 30)
  if (cabecalho.length !== 30 || cabecalho.readUInt32LE(0) !== 0x04034b50) throw new Error('O conteúdo da foto está corrompido no arquivo retornado pelo GDL.')
  const inicioDados = entrada.deslocamentoCabecalhoLocal + 30 + cabecalho.readUInt16LE(26) + cabecalho.readUInt16LE(28)
  const compactado = await lerDoArquivo(caminho, inicioDados, entrada.tamanhoCompactado)
  if (compactado.length !== entrada.tamanhoCompactado) throw new Error('O conteúdo da foto está incompleto no arquivo retornado pelo GDL.')
  const dados = entrada.metodoCompactacao === 0 ? compactado : await promisify(inflateRaw)(compactado, { maxOutputLength: Math.max(1, entrada.tamanho) })
  if (dados.length !== entrada.tamanho) throw new Error('O tamanho da foto diverge do índice retornado pelo GDL.')
  return dados
}

export function extrairFiltrosParaConsultaInvestigacao(rep: GdlRepValidada): FiltroConsultaInvestigacao[] {
  const origens = rep.origens.flatMap(origem => {
    const numeroOriginal = origem.numero.trim();
    const anoSeparado = origem.ano.trim() ? Number(origem.ano) : Number.NaN;
    const origemComAno = numeroOriginal.match(/^(.*)\/(\d{4})$/);
    const numeroOrigem = (origemComAno?.[1] || numeroOriginal).trim();
    const anoOrigem = Number.isInteger(anoSeparado)
      ? anoSeparado
      : Number(origemComAno?.[2]);

    if (numeroOrigem && Number.isInteger(anoOrigem)) {
      return [{ numeroOrigem, anoOrigem }];
    }
    return [];
  });

  const origensUnicas = origens.filter((origem, indice) => (
    origens.findIndex(outra => (
      outra.numeroOrigem === origem.numeroOrigem && outra.anoOrigem === origem.anoOrigem
    )) === indice
  ));
  if (origensUnicas.length > 0) return origensUnicas;

  const numeroCasoBruto = rep.numeroCaso;
  const numeroCaso = typeof numeroCasoBruto === 'number'
    ? numeroCasoBruto
    : typeof numeroCasoBruto === 'string' ? Number(numeroCasoBruto) : Number.NaN;
  return Number.isInteger(numeroCaso) && numeroCaso > 0
    ? [{ numeroCaso, numeroOrigem: '' }]
    : [];
}

interface DadosInvestigacaoComplementares {
  statusRep?: string;
  envolvidos: unknown[];
  naturezaExame?: string;
  motivoNatureza: string;
}

export function extrairCodigoNaturezaExame(naturezaExame: string): string | null {
  const correspondencia = naturezaExame.trim().toUpperCase().match(/^([A-Z])\s*-?\s*(\d{3})\b/);
  return correspondencia ? `${correspondencia[1]}-${correspondencia[2]}` : null;
}

async function consultarDadosNaInvestigacao(
  baseUrl: string,
  credenciais: GdlCredenciais,
  rep: GdlRepValidada,
): Promise<DadosInvestigacaoComplementares> {
  const cpfUsuario = credenciais.cpfUsuario?.replace(/\D/g, '') || '';
  if (!/^\d{11}$/.test(cpfUsuario)) {
    log.warn('Consulta de envolvidos ignorada: CPF do usuário ausente ou inválido', { codRep: rep.codRep });
    return { envolvidos: [], motivoNatureza: 'CPF do usuário ausente ou inválido' };
  }

  const filtros = extrairFiltrosParaConsultaInvestigacao(rep);
  if (filtros.length === 0) {
    log.debug('Consulta de envolvidos ignorada: REP sem origem consultável', { codRep: rep.codRep });
    return { envolvidos: [], motivoNatureza: 'REP sem origem consultável' };
  }

  const headers: Record<string, string> = {
    'Authorization': buildAuthHeader(credenciais.login, credenciais.senha),
    'Content-Type': 'application/json',
  };
  headers.cpfUsuario = cpfUsuario;

  const url = `${baseUrl}/repsInvestigacaoPolicial/listarReps`;
  const envolvidos: unknown[] = [];
  const naturezasExame = new Set<string>();
  const statusEncontrados = new Set<string>();
  let statusIncompleto = false;
  let houveRespostaValida = false;
  let houveRepCorrespondente = false;
  let houveFalha = false;

  for (const filtro of filtros) {
    const paginas = new Set<string>();
    let finalizada = false;
    for (let pagina = 1; pagina <= 100; pagina++) {
      const corpo = JSON.stringify({ ...(filtro.numeroCaso ? { numeroCaso: filtro.numeroCaso } : {
        numeroOrigem: filtro.numeroOrigem, anoOrigem: filtro.anoOrigem,
      }), numPagina: pagina, tamPagina: 10 });
      try {
        const { statusCode, data, observacaoConexao } = await requisitarGdl(url, 'POST', headers, corpo, 15000);
        if (statusCode !== 200) { houveFalha = true; finalizada = true; break; }
        const resposta = interpretarGdlListaRepsInvestigacaoJson(data);
        conexaoGdlService.registrarAutenticacao(observacaoConexao, true);
        await registrarRespostaGdl({ etapa: 'resposta_normalizada' }, undefined, resposta);
        const assinatura = JSON.stringify(resposta.dadosREPs);
        if (paginas.has(assinatura) && resposta.dadosREPs.length) { houveFalha = true; finalizada = true; break; }
        paginas.add(assinatura);
        houveRespostaValida = true;
        const correspondentes = resposta.dadosREPs.filter(item => repInvestigacaoCorresponde(item, rep));
        if (correspondentes.length) houveRepCorrespondente = true;
        envolvidos.push(...correspondentes.flatMap(item => item.envolvidos === undefined ? [] : [item.envolvidos]));
        for (const item of correspondentes) {
          if (item.naturezaExame.trim()) naturezasExame.add(item.naturezaExame.trim());
          if (item.statusRep.trim()) statusEncontrados.add(item.statusRep.trim()); else statusIncompleto = true;
        }
        if (correspondentes.length || !resposta.dadosREPs.length || resposta.dadosREPs.length < 10
          || (resposta.quantRegistros !== undefined && pagina * 10 >= resposta.quantRegistros)) { finalizada = true; break; }
      } catch { houveFalha = true; finalizada = true; break; }
    }
    if (!finalizada) houveFalha = true;
  }

  if (naturezasExame.size > 1) {
    log.warn('A consulta auxiliar retornou mais de uma natureza de exame para a REP', {
      codRep: rep.codRep,
      quantidadeNaturezas: naturezasExame.size,
    });
  }
  return {
    envolvidos,
    statusRep: !houveFalha && !statusIncompleto && houveRepCorrespondente && statusEncontrados.size === 1 ? statusEncontrados.values().next().value : undefined,
    naturezaExame: naturezasExame.size === 1 ? naturezasExame.values().next().value : undefined,
    motivoNatureza: naturezasExame.size > 1 ? 'naturezas divergentes na consulta auxiliar' : naturezasExame.size > 0 ? '' : houveFalha
      ? 'uma ou mais consultas falharam'
      : !houveRespostaValida ? 'sem resposta válida'
        : !houveRepCorrespondente ? 'REP não encontrada no resultado'
          : 'REP retornada sem natureza de exame',
  };
}

async function testarConexaoInterna(ambiente: string): Promise<GdlTesteResultado> {
  const inicio = Date.now();
  const amb = await obterAmbienteEfetivo(ambiente);
  definirAmbienteConsultaGdl(amb);
  const ambienteLabel = getAmbienteLabel(amb);
  let endpointRede = '';
  try {
    endpointRede = `${ENDERECO_API_GDL[amb]}/unidadesMedida`;

    const headersRede: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const inicioRede = Date.now();
    const testeRede = await requisitarGdl(endpointRede, 'GET', headersRede, undefined, 5000);
    const rede: GdlTesteEtapa = {
      sucesso: testeRede.statusCode >= 200 && testeRede.statusCode < 500,
      latencia: Date.now() - inicioRede,
      statusCode: testeRede.statusCode,
      endpointTestado: endpointRede,
      erro: testeRede.statusCode >= 500 ? `Servidor GDL respondeu HTTP ${testeRede.statusCode}.` : undefined,
    };

    if (!rede.sucesso) {
      log.warn('Teste de rede GDL falhou', { statusCode: rede.statusCode, latencia: rede.latencia, ambiente: ambienteLabel });
      return {
        sucesso: false,
        latencia: Date.now() - inicio,
        statusCode: rede.statusCode,
        autenticado: false,
        ambiente: ambienteLabel,
        endpointTestado: endpointRede,
        erro: rede.erro || 'Falha no teste de rede com o GDL.',
        falha: { ...classificarFalhaListaRepsGdl(Object.assign(new Error(rede.erro), { statusHttp: rede.statusCode })), referencia: randomUUID() },
        rede,
      };
    }
    const latencia = Date.now() - inicio;
    log.debug('Teste de rede GDL bem-sucedido', {
      latencia,
      statusCode: rede.statusCode,
      ambiente: ambienteLabel,
    });
    return {
      sucesso: true,
      latencia,
      statusCode: rede.statusCode,
      autenticado: false,
      ambiente: ambienteLabel,
      endpointTestado: endpointRede,
      rede,
    };
  } catch (err) {
    const latencia = Date.now() - inicio;
    const mensagem = err instanceof Error ? err.message : String(err);
    const classificacao = classificarFalhaListaRepsGdl(err);
    log[classificacao.condicaoEsperada ? 'info' : 'error'](`Falha no teste de conexão GDL em ambiente ${ambienteLabel}`, { erro: mensagem, latencia, endpoint: endpointRede });
    return {
      sucesso: false,
      latencia,
      statusCode: 0,
      autenticado: false,
      ambiente: ambienteLabel,
      endpointTestado: endpointRede,
      erro: classificacao.condicaoEsperada ? classificacao.detalhes : mensagem,
      falha: { ...classificacao, referencia: randomUUID() },
      rede: {
        sucesso: false,
        latencia,
        statusCode: 0,
        endpointTestado: endpointRede,
        erro: classificacao.condicaoEsperada ? classificacao.detalhes : mensagem,
      },
    };
  }
}

export const testarConexao: typeof testarConexaoInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => testarConexaoInterna(...argumentos));

async function listarMinhasRepsInterna(pagina: number): Promise<PaginaMinhasRepsGdl> {
  const ambiente = await obterAmbienteEfetivo();
  const credenciais = await carregarCredenciais(ambiente);
  if (!credenciais.login || !credenciais.senha) throw new Error('Credenciais não configuradas.');
  return listarPaginaMinhasRepsGdl(credenciais, pagina, obterSessaoRedeGdl);
}

export const listarMinhasReps: typeof listarMinhasRepsInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('web', () => listarMinhasRepsInterna(...argumentos)));

export async function obterIdentidadeMinhasReps(): Promise<string> {
  const ambiente = await obterAmbienteEfetivo();
  const credenciais = await carregarCredenciais(ambiente);
  if (!credenciais.login || !credenciais.senha) throw new Error('Credenciais não configuradas.');
  return createHash('sha256').update(JSON.stringify({ ambiente, credenciais })).digest('hex');
}

async function consultarRepInterna(numero: string, ano: string): Promise<GdlConsultaResultado> {
  const versaoContexto = obterVersaoContextoGdl();
  let ambiente: AmbienteGdl = 'producao';
  try {
    ambiente = await obterAmbienteEfetivo();
    definirAmbienteConsultaGdl(ambiente);
    const creds = await carregarCredenciais(ambiente);
    if (!creds.login || !creds.senha) {
      limparValidacaoSessaoInterna(ambiente);
      return { sucesso: false, dados: null, erro: 'Credenciais não configuradas.' };
    }

    const headers: Record<string, string> = {
      'Authorization': buildAuthHeader(creds.login, creds.senha),
      'Content-Type': 'application/json',
    };
    if (creds.cpfUsuario) {
      headers['cpfUsuario'] = creds.cpfUsuario.replace(/\D/g, '');
    }

    const url = `${creds.baseUrl}/rep/obter?numero=${encodeURIComponent(numero)}&ano=${encodeURIComponent(ano)}`;
    log.debug('Consultando REP no GDL', { numero, ano });

    const { statusCode, data, observacaoConexao } = await requisitarGdl(url, 'GET', headers, undefined, 15000);

    if (statusCode === 200) {
      const parsed = interpretarGdlRepJson(data);
      conexaoGdlService.registrarAutenticacao(observacaoConexao, true);
      await registrarRespostaGdl({ etapa: 'resposta_normalizada', ambiente }, undefined, parsed);
      const repComComplementos = parsed;
      const dadosComplementares = await consultarDadosNaInvestigacao(creds.baseUrl, creds, parsed);
      const naturezaExame = dadosComplementares.naturezaExame?.trim() || undefined;
      let repsMesmoCaso: RepsMesmoCasoGdl | undefined;
      if (naturezaExame && extrairCodigoNaturezaExame(naturezaExame) === 'B-601') {
        try { repsMesmoCaso = await consultarReferenciasColeta(parsed, creds, ambiente); }
        catch (erro) { conexaoGdlService.registrarFalhaRecuperacao(erro); const falha = classificarFalhaListaRepsGdl(erro); log[falha.condicaoEsperada ? 'info' : 'warn']('Não foi possível consultar as REPs do mesmo caso. A importação B-601 foi preservada.', { codigo: falha.codigo, condicaoEsperada: falha.condicaoEsperada }); }
      }
      const erroNaturezaExame = naturezaExame ? undefined
        : `Natureza de exame não identificada pela API: ${dadosComplementares.motivoNatureza}. Selecione o tipo localmente.`;
      const dadosComEnvolvidos = dadosComplementares.envolvidos.length > 0
        ? { ...repComComplementos, envolvidos: [...repComComplementos.envolvidos, ...dadosComplementares.envolvidos] }
        : repComComplementos;
      if (versaoContexto === obterVersaoContextoGdl()) registrarValidacaoSessao(ambiente, numero, ano);
      log.debug('REP consultada no GDL com sucesso', {
        numero,
        ano,
        codRep: dadosComEnvolvidos.codRep,
        envolvidosEncontrados: dadosComplementares.envolvidos.length,
        naturezaExameEncontrada: Boolean(naturezaExame),
        origemNaturezaExame: naturezaExame
          ? 'consulta_auxiliar'
          : 'nenhuma',
      });
      return {
        sucesso: true,
        dados: dadosComEnvolvidos,
        ambiente,
        naturezaExame,
        repsMesmoCaso,
        statusRep: dadosComplementares.statusRep,
        erroNaturezaExame,
      };
    }

    if (statusCode === 404) {
      log.debug('REP não encontrada no GDL', { numero, ano });
      return { sucesso: false, dados: null, erro: `REP ${numero}/${ano} não encontrada no GDL.` };
    }

    if (statusCode === 401 || statusCode === 403) {
      const credenciaisConfirmadas = await credenciaisConfirmadasPorRepValidada(
        ambiente,
        creds,
        headers,
        numero,
        ano,
      );
      if (credenciaisConfirmadas) {
        log.debug('REP não encontrada no GDL após confirmação das credenciais', { statusCode, numero, ano, ambiente });
        return { sucesso: false, dados: null, erro: `REP ${numero}/${ano} não encontrada no GDL.` };
      }

      if (versaoContexto === obterVersaoContextoGdl()) {
        limparValidacaoSessaoInterna(ambiente, false);
        if (statusCode === 401) conexaoGdlService.registrarAutenticacao(observacaoConexao, false);
      }
      log.error('Autenticação GDL rejeitada', { statusCode, numero, ano, ambiente });
      return { sucesso: false, dados: null, erro: 'Autenticação rejeitada pelo GDL. Verifique login e senha.' };
    }

    log.error('Erro ao consultar REP no GDL', { statusCode, numero, ano, ambiente });
    return { sucesso: false, dados: null, erro: `Erro do servidor GDL (HTTP ${statusCode}).` };
  } catch (err) {
    const mensagem = err instanceof Error ? err.message : String(err);
    const ambLabel = getAmbienteLabel(ambiente);
    const classificacao = classificarFalhaListaRepsGdl(err);
    log[classificacao.condicaoEsperada ? 'info' : 'error'](`Falha ao consultar REP ${numero}/${ano} no GDL (${ambLabel})`, { erro: mensagem, numero, ano });
    const falha = classificarFalhaListaRepsGdl(err);
    return { sucesso: false, dados: null, erro: falha.condicaoEsperada ? falha.detalhes : mensagem, falha: { ...falha, referencia: randomUUID() } };
  }
}

export const consultarRep: typeof consultarRepInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('api', () => consultarRepInterna(...argumentos)));

async function credenciaisConfirmadasPorRepValidada(
  ambiente: AmbienteGdl,
  credenciais: GdlCredenciais,
  headers: Record<string, string>,
  numeroConsultado: string,
  anoConsultado: string,
): Promise<boolean> {
  const validacao = obterValidacaoSessao(ambiente);
  if (!validacao.validado || !validacao.numeroRep || !validacao.anoRep) return false;

  const referenciaIgualAConsulta = validacao.numeroRep.replace(/\D/g, '') === numeroConsultado.replace(/\D/g, '')
    && validacao.anoRep === anoConsultado;
  if (referenciaIgualAConsulta) return false;

  try {
    const url = `${credenciais.baseUrl}/rep/obter?numero=${encodeURIComponent(validacao.numeroRep.replace(/\D/g, ''))}&ano=${encodeURIComponent(validacao.anoRep)}`;
    const resposta = await requisitarGdl(url, 'GET', headers, undefined, 15000);
    if (resposta.statusCode === 200) conexaoGdlService.registrarAutenticacao(resposta.observacaoConexao, true);
    return resposta.statusCode === 200;
  } catch (erro) {
    log.warn('Não foi possível confirmar as credenciais GDL pela REP validada', {
      ambiente,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
    return false;
  }
}

async function consultarIdentificacaoDaRep(numero: string, ano: string): Promise<{
  rep: GdlRepValidada;
  credenciais: GdlCredenciais;
  ambiente: AmbienteGdl;
}> {
  const ambiente = await obterAmbienteEfetivo();
  const credenciais = await carregarCredenciais(ambiente);
  if (!credenciais.login || !credenciais.senha) {
    throw new Error('Credenciais do GDL não configuradas.');
  }

  const headers: Record<string, string> = {
    Authorization: buildAuthHeader(credenciais.login, credenciais.senha),
    'Content-Type': 'application/json',
  };
  if (credenciais.cpfUsuario) headers.cpfUsuario = credenciais.cpfUsuario.replace(/\D/g, '');

  const url = `${credenciais.baseUrl}/rep/obter?numero=${encodeURIComponent(numero)}&ano=${encodeURIComponent(ano)}`;
  const resposta = await requisitarGdl(url, 'GET', headers, undefined, 15000);
  if (resposta.statusCode === 404) throw new Error(`REP ${numero}/${ano} não encontrada no GDL.`);
  if (resposta.statusCode === 401 || resposta.statusCode === 403) throw new Error('Autenticação rejeitada pelo GDL. Verifique login e senha.');
  if (resposta.statusCode !== 200) throw new Error(`Erro do servidor GDL (HTTP ${resposta.statusCode}).`);
  const rep = interpretarGdlRepJson(resposta.data);
  conexaoGdlService.registrarAutenticacao(resposta.observacaoConexao, true);
  return { rep, credenciais, ambiente };
}

async function consultarReferenciasColeta(rep: GdlRepValidada, credenciais: GdlCredenciais, ambiente: AmbienteGdl): Promise<RepsMesmoCasoGdl> {
  const cpfUsuario = credenciais.cpfUsuario?.replace(/\D/g, '') || '';
  if (!/^\d{11}$/.test(cpfUsuario)) throw new Error('Configure o CPF do usuário GDL para consultar as REPs do caso.');
  const headers = { Authorization: buildAuthHeader(credenciais.login, credenciais.senha), 'Content-Type': 'application/json', cpfUsuario };
  const filtros = extrairFiltrosParaConsultaInvestigacao(rep).map(filtro => filtro.numeroCaso
    ? { numeroCaso: filtro.numeroCaso } : { numeroOrigem: filtro.numeroOrigem, anoOrigem: filtro.anoOrigem });
  return consultarReferenciasMesmoCasoGdl(rep, ambiente, filtros, async (filtro, pagina) => {
    const resposta = await requisitarGdl(`${credenciais.baseUrl}/repsInvestigacaoPolicial/listarReps`, 'POST', headers,
      JSON.stringify({ ...filtro, numPagina: pagina, tamPagina: 10 }), 15000);
    if (resposta.statusCode !== 200) throw new Error(`Não foi possível consultar as REPs do caso (HTTP ${resposta.statusCode}).`);
    return interpretarGdlListaRepsInvestigacaoJson(resposta.data);
  });
}

export const consultarRepsMesmoCaso: typeof consultarRepsMesmoCasoInterna = (...argumentos) =>
  conexaoGdlService.executarOperacao('api', () => consultarRepsMesmoCasoInterna(...argumentos));

async function consultarRepsMesmoCasoInterna(numero: string, ano: string): Promise<RepsMesmoCasoGdl> {
  return atividadeGdlService.consultar(async () => {
    const { rep, credenciais, ambiente } = await consultarIdentificacaoDaRep(numero, ano);
    if (String(rep.numero) !== numero || String(rep.ano) !== ano) throw new Error('A identificação retornada pelo GDL diverge da REP do laudo.');
    return consultarReferenciasColeta(rep, credenciais, ambiente);
  });
}

function repInvestigacaoCorresponde(repInvestigacao: { numeroRep: string; numeroCaso: string }, rep: GdlRepValidada): boolean {
  const numeroRepEsperado = `${rep.numero}${rep.ano}`
  const numeroRepRetornado = repInvestigacao.numeroRep.replace(/\D/g, '')
  if (numeroRepRetornado === numeroRepEsperado) return true

  return false
}

function montarUrlListaFotos(baseUrlApi: string, codRep: number, numero: string, ano: string): string {
  const urlApi = new URL(baseUrlApi);
  const caminhoRaiz = urlApi.pathname.replace(/\/api\/?$/i, '').replace(/\/$/, '');
  return `${urlApi.origin}${caminhoRaiz}/Rep/Controls/PictureHandler.ashx?repId=${encodeURIComponent(String(codRep))}&repNumberYear=${encodeURIComponent(`${numero}_${ano}`)}`;
}

async function baixarListaFotosRep(numero: string, ano: string, informarProgresso?: InformarProgressoDownloadGdl): Promise<{
  arquivos: ArquivoRepInterno[];
  caminhoZip: string;
  ambiente: AmbienteGdl;
  hashZip: string;
}> {
  informarProgresso?.({
    fase: 'consultando',
    descricao: 'Localizando a Lista de Fotos da REP no GDL…',
    percentual: null,
    bytesRecebidos: 0,
    totalBytes: null,
  })
  const { rep, credenciais, ambiente } = await consultarIdentificacaoDaRep(numero, ano);
  const url = montarUrlListaFotos(credenciais.baseUrl, rep.codRep, numero, ano);
  const resposta = await baixarArquivoGdl(url, {
    Authorization: buildAuthHeader(credenciais.login, credenciais.senha),
    ...(credenciais.cpfUsuario ? { cpfUsuario: credenciais.cpfUsuario.replace(/\D/g, '') } : {}),
  }, informarProgresso);
  if (resposta.statusCode === 404) throw new Error(`A Lista de Fotos da REP ${numero}/${ano} não foi encontrada no GDL.`);
  if (resposta.statusCode === 401 || resposta.statusCode === 403) throw new Error('Acesso à Lista de Fotos rejeitado pelo GDL.');
  if (resposta.statusCode !== 200) throw new Error(`Erro ao obter a Lista de Fotos do GDL (HTTP ${resposta.statusCode}).`);
  if (!resposta.caminhoTemporario || !resposta.hashZip) throw new Error('O GDL não retornou o arquivo da Lista de Fotos.')
  informarProgresso?.({
    fase: 'preparando',
    descricao: 'Preparando a lista de fotos…',
    percentual: null,
    bytesRecebidos: 0,
    totalBytes: null,
  })
  try {
    return {
      arquivos: criarArquivosDaListaFotos(await lerEntradasZipDoArquivo(resposta.caminhoTemporario), rep.codRep),
      caminhoZip: resposta.caminhoTemporario,
      ambiente,
      hashZip: resposta.hashZip,
    }
  } catch (error) {
    fs.unlinkSync(resposta.caminhoTemporario)
    throw error
  }
}

async function listarImagensRepGdlInterna(numero: string, ano: string): Promise<ArquivoRepGdl[]> {
  const { arquivos, caminhoZip } = await baixarListaFotosRep(numero, ano);
  try {
    const entradasZip = await lerEntradasZipDoArquivo(caminhoZip);
    const resultados: ArquivoRepGdl[] = [];
    for (const [indice, arquivo] of arquivos.entries()) {
      const publico = paraArquivoPublico(arquivo);
      if (indice >= 30 || !arquivo.provavelImagem || arquivo.status) { resultados.push(publico); continue; }
      try {
        const entrada = entradasZip[arquivo.indiceEntradaZip];
        if (!entrada) { resultados.push(publico); continue; }
        const bytes = await extrairEntradaZipDoArquivo(caminhoZip, entrada);
        if (!detectarMimeImagem(bytes)) { resultados.push(publico); continue; }
        resultados.push({ ...publico, thumbnailDataUri: await gerarThumbnailImagem(bytes) });
      } catch {
        resultados.push(publico);
      }
    }
    return resultados;
  } finally {
    if (fs.existsSync(caminhoZip)) fs.unlinkSync(caminhoZip)
  }
}

export const listarImagensRepGdl: typeof listarImagensRepGdlInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('api', () => listarImagensRepGdlInterna(...argumentos)));

function limparSessoesFotosExpiradas(): void {
  const agora = Date.now()
  for (const [sessaoId, sessao] of sessoesFotosGdl) {
    if (sessao.expiraEm > agora) continue
    if (fs.existsSync(sessao.caminhoZip)) fs.unlinkSync(sessao.caminhoZip)
    sessoesFotosGdl.delete(sessaoId)
  }
}

async function abrirSessaoImagensRepGdlInterna(
  laudoId: string,
  numero: string,
  ano: string,
  informarProgresso?: InformarProgressoDownloadGdl,
  hashesExistentes: ReadonlySet<string> = new Set(),
): Promise<ListaImagensRepGdl> {
  limparSessoesFotosExpiradas()
  const { arquivos, caminhoZip, ambiente, hashZip } = await baixarListaFotosRep(numero, ano, informarProgresso)
  try {
    const entradasZip = await lerEntradasZipDoArquivo(caminhoZip)
    const cacheFotos = abrirCacheFotosGdl(ambiente, numero, ano, hashZip, VERSAO_OTIMIZACAO_FOTO_GDL)
    const elegiveis = arquivos.filter(arquivo => arquivo.provavelImagem && !arquivo.status)
    const idsJaIncluidos = new Set<string>()
    let verificacaoIncompleta = false
    let calculados = 0

    if (hashesExistentes.size > 0) {
      for (let indice = 0; indice < elegiveis.length; indice += 1) {
        const arquivo = elegiveis[indice]
        try {
          let bytesExtraidos: Buffer | undefined
          let hash = cacheFotos.hashes.get(arquivo.idSelecao)
          if (!hash) {
            const entrada = entradasZip[arquivo.indiceEntradaZip]
            if (!entrada) throw new Error('Entrada não encontrada no ZIP.')
            const bytes = await extrairEntradaZipDoArquivo(caminhoZip, entrada)
            bytesExtraidos = bytes
            if (!detectarMimeImagem(bytes)) throw new Error('Formato de foto incompatível.')
            hash = createHash('sha256').update(bytes).digest('hex')
            cacheFotos.hashes.set(arquivo.idSelecao, hash)
            calculados += 1
          }
          if (hashesExistentes.has(hash)) idsJaIncluidos.add(arquivo.idSelecao)
          else {
            const entrada = entradasZip[arquivo.indiceEntradaZip]
            if (!entrada) throw new Error('Entrada não encontrada no ZIP.')
            const chaveLegada = createHash('sha256').update(`legado:${arquivo.idSelecao}`).digest('hex')
            let hashLegado = cacheFotos.hashes.get(chaveLegada)
            if (!hashLegado) {
              const bytes = bytesExtraidos ?? await extrairEntradaZipDoArquivo(caminhoZip, entrada)
              hashLegado = createHash('sha256').update(otimizarFotoGdl(bytes).bytes).digest('hex')
              cacheFotos.hashes.set(chaveLegada, hashLegado)
              calculados += 1
            }
            if (hashesExistentes.has(hashLegado)) {
              idsJaIncluidos.add(arquivo.idSelecao)
              cacheFotos.hashes.set(arquivo.idSelecao, hashLegado)
              calculados += 1
            }
          }
        } catch (error) {
          verificacaoIncompleta = true
          log.warn('Não foi possível verificar duplicata da foto do GDL', { laudoId, idSelecao: arquivo.idSelecao, error })
        }
        if ((indice + 1) % 5 === 0 || indice + 1 === elegiveis.length) {
          informarProgresso?.({
            fase: 'preparando',
            descricao: `Verificando fotos já incluídas (${indice + 1}/${elegiveis.length})…`,
            percentual: elegiveis.length ? Math.round(((indice + 1) / elegiveis.length) * 100) : 100,
            bytesRecebidos: 0,
            totalBytes: null,
          })
        }
        if ((indice + 1) % 30 === 0 || indice + 1 === elegiveis.length) {
          if (calculados > 0) cacheFotos.salvar()
          calculados = 0
        }
        await new Promise<void>(resolve => setImmediate(resolve))
      }
    }
    const sessaoId = randomUUID()
    sessoesFotosGdl.set(sessaoId, {
      laudoId,
      numero,
      ano,
      caminhoZip,
      arquivos,
      entradasZip,
      miniaturas: new Map(),
      cacheFotos,
      expiraEm: Date.now() + TEMPO_SESSAO_FOTOS_GDL_MS,
    })
    return {
      sessaoId,
      ambiente,
      numeroRep: numero,
      anoRep: ano,
      arquivos: arquivos.filter(arquivo => !idsJaIncluidos.has(arquivo.idSelecao)).map(paraArquivoPublico),
      fotosJaIncluidas: idsJaIncluidos.size,
      avisoVerificacao: verificacaoIncompleta ? 'Algumas fotos não puderam ser verificadas. A captura ainda impedirá imagens repetidas.' : undefined,
    }
  } catch (error) {
    if (fs.existsSync(caminhoZip)) fs.unlinkSync(caminhoZip)
    throw error
  }
}

export const abrirSessaoImagensRepGdl: typeof abrirSessaoImagensRepGdlInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('api', () => abrirSessaoImagensRepGdlInterna(...argumentos)));

export function fecharSessaoImagensRepGdl(laudoId: string, sessaoId: string): void {
  const sessao = sessoesFotosGdl.get(sessaoId)
  if (!sessao || sessao.laudoId !== laudoId) return
  if (fs.existsSync(sessao.caminhoZip)) fs.unlinkSync(sessao.caminhoZip)
  sessoesFotosGdl.delete(sessaoId)
}

function obterSessaoImagensRepGdl(laudoId: string, sessaoId: string): SessaoFotosGdl {
  limparSessoesFotosExpiradas()
  const sessao = sessoesFotosGdl.get(sessaoId)
  if (!sessao || sessao.laudoId !== laudoId) throw new Error('A sessão temporária da Lista de Fotos expirou. Consulte novamente.')
  sessao.expiraEm = Date.now() + TEMPO_SESSAO_FOTOS_GDL_MS
  return sessao
}

export async function obterMiniaturasDaSessaoImagensRepGdl(
  laudoId: string,
  sessaoId: string,
  idsSelecao: string[],
): Promise<MiniaturaArquivoRepGdl[]> {
  const sessao = obterSessaoImagensRepGdl(laudoId, sessaoId)
  const idsUnicos = [...new Set(idsSelecao)].slice(0, 30)
  const arquivosPorId = new Map(sessao.arquivos.map(arquivo => [arquivo.idSelecao, arquivo]))
  const miniaturas: MiniaturaArquivoRepGdl[] = []
  const tamanhoLote = 3

  for (let inicio = 0; inicio < idsUnicos.length; inicio += tamanhoLote) {
    const lote = idsUnicos.slice(inicio, inicio + tamanhoLote)
    for (const idSelecao of lote) {
      const miniaturaEmCache = sessao.miniaturas.get(idSelecao)
      if (miniaturaEmCache) {
        miniaturas.push({ idSelecao, thumbnailDataUri: miniaturaEmCache })
        continue
      }

      const arquivo = arquivosPorId.get(idSelecao)
      if (!arquivo?.provavelImagem || arquivo.status) continue
      try {
        const entrada = sessao.entradasZip[arquivo.indiceEntradaZip]
        if (!entrada) continue
        const bytes = await extrairEntradaZipDoArquivo(sessao.caminhoZip, entrada)
        if (!detectarMimeImagem(bytes)) continue
        const thumbnailDataUri = await gerarThumbnailImagem(bytes)
        if (!thumbnailDataUri) continue
        sessao.miniaturas.set(idSelecao, thumbnailDataUri)
        miniaturas.push({ idSelecao, thumbnailDataUri })
      } catch {
        continue
      }
    }
    if (inicio + tamanhoLote < idsUnicos.length) {
      await new Promise<void>(resolve => setImmediate(resolve))
    }
  }

  return miniaturas
}

async function capturarImagensRepGdlInterna(
  numero: string,
  ano: string,
  idsSelecao: string[],
): Promise<ResultadoCapturaImagensRepGdl> {
  const idsUnicos = [...new Set(idsSelecao)];
  if (idsUnicos.length === 0) return { imagens: [], falhas: [] };

  const { arquivos, caminhoZip } = await baixarListaFotosRep(numero, ano);
  try {
    const porId = new Map(arquivos.map(arquivo => [arquivo.idSelecao, arquivo]));
    const entradasZip = await lerEntradasZipDoArquivo(caminhoZip);
    const imagens: ImagemRepGdlCapturada[] = [];
    const falhas: ResultadoCapturaImagensRepGdl['falhas'] = [];
    const hashesCapturados = new Set<string>();

    for (const idSelecao of idsUnicos) {
    const arquivo = porId.get(idSelecao);
    if (!arquivo || !arquivo.provavelImagem || arquivo.status) {
      falhas.push({ idSelecao, erro: 'Foto indisponível para captura na Lista de Fotos.' });
      continue;
    }
    try {
      const entrada = entradasZip[arquivo.indiceEntradaZip];
      if (!entrada) throw new Error('A foto não foi encontrada no arquivo retornado pelo GDL.');
      const bytes = await extrairEntradaZipDoArquivo(caminhoZip, entrada);
      if (bytes.length === 0) throw new Error('O GDL retornou um arquivo vazio.');

      const mimeType = detectarMimeImagem(bytes);
      if (!mimeType) throw new Error('O conteúdo baixado não é uma imagem compatível.');

      const sha256 = createHash('sha256').update(bytes).digest('hex');
      if (hashesCapturados.has(sha256)) {
        falhas.push({ idSelecao, erro: 'Imagem duplicada nesta captura.' });
        continue;
      }
      hashesCapturados.add(sha256);
      imagens.push({
        idSelecao,
        nomeArquivo: arquivo.nomeArquivo,
        mimeType,
        tamanho: bytes.length,
        dataUri: `data:${mimeType};base64,${bytes.toString('base64')}`,
        sha256,
      });
    } catch (erro) {
      falhas.push({ idSelecao, erro: erro instanceof Error ? erro.message : 'Erro inesperado ao capturar arquivo.' });
    }
    }
    return { imagens, falhas };
  } finally {
    if (fs.existsSync(caminhoZip)) fs.unlinkSync(caminhoZip)
  }
}

export const capturarImagensRepGdl: typeof capturarImagensRepGdlInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('api', () => capturarImagensRepGdlInterna(...argumentos)));

async function capturarImagensDaSessaoGdlParaLaudoInterna(
  laudoId: string,
  sessaoId: string,
  idsSelecao: string[],
  salvarImagem: (imagem: { idSelecao: string; nomeArquivo: string; mimeType: string; bytes: Buffer; sha256: string }) => Promise<ImagemRepGdlAdicionadaAoLaudo | DuplicataImagemRepGdl>,
  registrarCache = true,
): Promise<ResultadoCapturaImagensLaudoGdl> {
  const idsUnicos = [...new Set(idsSelecao)]
  if (idsUnicos.length === 0) return { imagens: [], falhas: [], duplicadas: [] }
  const sessao = obterSessaoImagensRepGdl(laudoId, sessaoId)
  const porId = new Map(sessao.arquivos.map(arquivo => [arquivo.idSelecao, arquivo]))
  const imagens: ImagemRepGdlAdicionadaAoLaudo[] = []
  const falhas: ResultadoCapturaImagensLaudoGdl['falhas'] = []
  const duplicadas: ResultadoCapturaImagensLaudoGdl['duplicadas'] = []
  const hashesCapturados = new Set<string>()

  for (const idSelecao of idsUnicos) {
    const arquivo = porId.get(idSelecao)
    if (!arquivo || !arquivo.provavelImagem || arquivo.status) {
      falhas.push({ idSelecao, erro: 'Foto indisponível para captura na Lista de Fotos.' })
      continue
    }
    try {
      const entrada = sessao.entradasZip[arquivo.indiceEntradaZip]
      if (!entrada) throw new Error('A foto não foi encontrada no arquivo retornado pelo GDL.')
      const bytes = await extrairEntradaZipDoArquivo(sessao.caminhoZip, entrada)
      if (bytes.length === 0) throw new Error('O GDL retornou um arquivo vazio.')
      const mimeType = detectarMimeImagem(bytes)
      if (!mimeType) throw new Error('O conteúdo baixado não é uma imagem compatível.')
      const sha256 = createHash('sha256').update(bytes).digest('hex')
      if (hashesCapturados.has(sha256)) {
        falhas.push({ idSelecao, erro: 'Imagem duplicada nesta captura.' })
        continue
      }
      hashesCapturados.add(sha256)
      const resultado = await salvarImagem({ idSelecao, nomeArquivo: arquivo.nomeArquivo, mimeType, bytes, sha256 })
      if ('imagemExistenteId' in resultado) duplicadas.push(resultado)
      else {
        imagens.push(resultado)
        if (registrarCache) sessao.cacheFotos.hashes.set(idSelecao, resultado.sha256)
      }
    } catch (erro) {
      falhas.push({ idSelecao, erro: erro instanceof Error ? erro.message : 'Erro inesperado ao capturar arquivo.' })
    }
  }
  if (registrarCache && imagens.length > 0) sessao.cacheFotos.salvar()
  return { imagens, falhas, duplicadas }
}

export const capturarImagensDaSessaoGdlParaLaudo: typeof capturarImagensDaSessaoGdlParaLaudoInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('api', () => capturarImagensDaSessaoGdlParaLaudoInterna(...argumentos)));

async function validarCredenciaisInterna(
  ambiente: string,
  credenciais: GdlCredenciaisEntrada,
  numero: string,
  ano: string,
): Promise<GdlConsultaResultado> {
  const versaoContexto = obterVersaoContextoGdl();
  const amb = await obterAmbienteEfetivo(ambiente);
  definirAmbienteConsultaGdl(amb);
  if (ambiente === 'homologacao' && amb !== 'homologacao') {
    return { sucesso: false, dados: null, erro: 'Habilite o ambiente de Homologação antes de validar essas credenciais.' };
  }
  try {
    const { login, senha, cpfUsuario } = normalizarCredenciaisGdl(credenciais);

    if (!login || !senha) {
      limparValidacaoSessaoInterna(amb);
      return { sucesso: false, dados: null, erro: 'Credenciais não configuradas.' };
    }

    const headers: Record<string, string> = {
      'Authorization': buildAuthHeader(login, senha),
      'Content-Type': 'application/json',
    };
    if (cpfUsuario) {
      headers.cpfUsuario = cpfUsuario;
    }

    const numeroNormalizado = numero.replace(/\D/g, '');
    const url = `${ENDERECO_API_GDL[amb]}/rep/obter?numero=${encodeURIComponent(numeroNormalizado)}&ano=${encodeURIComponent(ano)}`;
    log.debug('Validando credenciais GDL por consulta real', { numero, ano, ambiente: amb });

    const { statusCode, data, observacaoConexao } = await requisitarGdl(url, 'GET', headers, undefined, 15000);

    if (statusCode === 200) {
      const parsed = interpretarGdlRepJson(data);
      conexaoGdlService.registrarAutenticacao(observacaoConexao, true);
      if (versaoContexto === obterVersaoContextoGdl()) registrarValidacaoSessao(amb, numero, ano);
      return { sucesso: true, dados: parsed };
    }

    if (statusCode === 404) {
      return { sucesso: false, dados: null, erro: `REP ${numero}/${ano} não encontrada no GDL.` };
    }

    if (statusCode === 401 || statusCode === 403) {
      if (versaoContexto === obterVersaoContextoGdl()) {
        limparValidacaoSessaoInterna(amb, false);
        if (statusCode === 401) conexaoGdlService.registrarAutenticacao(observacaoConexao, false);
      }
      return { sucesso: false, dados: null, erro: 'Autenticação rejeitada pelo GDL. Verifique login e senha.' };
    }

    return { sucesso: false, dados: null, erro: `Erro do servidor GDL (HTTP ${statusCode}).` };
  } catch (err) {
    const mensagem = err instanceof Error ? err.message : String(err);
    const ambLabel = getAmbienteLabel(amb);
    const classificacao = classificarFalhaListaRepsGdl(err);
    log[classificacao.condicaoEsperada ? 'info' : 'error'](`Falha ao validar credenciais GDL com REP ${numero}/${ano} (${ambLabel})`, { erro: mensagem, numero, ano });
    const falha = classificarFalhaListaRepsGdl(err);
    return { sucesso: false, dados: null, erro: falha.condicaoEsperada ? falha.detalhes : mensagem, falha: { ...falha, referencia: randomUUID() } };
  }
}

export const validarCredenciais: typeof validarCredenciaisInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('api', () => validarCredenciaisInterna(...argumentos)));


async function consultarDetalhesRepAutorizadaInterna(id: number, numero: string, ano: string, validarContexto: () => Promise<void>, sinal: AbortSignal) {
  const credenciais = await carregarCredenciais(await obterAmbienteEfetivo());
  if (!credenciais.login || !credenciais.senha) throw new Error('Credenciais não configuradas.');
  return lerDetalhesRepAutorizadaGdl(credenciais, id, numero, ano, obterSessaoRedeGdl, validarContexto, sinal);
}

export const consultarDetalhesRepAutorizada: typeof consultarDetalhesRepAutorizadaInterna = (...argumentos) =>
  atividadeGdlService.consultar(() => conexaoGdlService.executarOperacao('web', () => consultarDetalhesRepAutorizadaInterna(...argumentos)));

gdlCertificadoService.observar(() => conexaoGdlService.publicarEstado());
conexaoGdlService.configurar({
  obterCertificadoPendente: () => gdlCertificadoService.obterPendente(),
  registrarMudanca: dados => log.info('Estado da conexão com o GDL alterado.', { ...dados }),
  obterContexto: async () => {
    const ambiente = await obterAmbienteEfetivo();
    const { credenciais, ilegiveis } = await lerCredenciaisSalvas(ambiente);
    const validacao = obterValidacaoSessao(ambiente);
    return {
      ambiente, baseUrl: credenciais.baseUrl,
      identidade: createHash('sha256').update(JSON.stringify({ ambiente, credenciais })).digest('hex'),
      autorizacao: buildAuthHeader(credenciais.login, credenciais.senha),
      credenciaisConfiguradas: Boolean(credenciais.login && credenciais.senha), credenciaisIlegiveis: ilegiveis,
      validadoEm: validacao.validado && validacao.dataHora && Number.isFinite(Date.parse(validacao.dataHora))
        ? new Date(validacao.dataHora).toISOString() : null,
    };
  },
  verificar: async contexto => {
    const resposta = await requisitarGdl(`${contexto.baseUrl}/unidadesMedida`, 'GET', { 'Content-Type': 'application/json' }, undefined, 5000, false);
    return resposta.statusCode >= 200 && resposta.statusCode < 500 && resposta.statusCode !== 408;
  },
});

observarContextoGdl(chave => {
  if (chave && !/^gdl_(?:ambiente|homologacao_habilitada|(?:login|senha|cpf_usuario)_(?:producao|homologacao))$/.test(chave)) return;
  const ambiente = chave?.match(/^gdl_(?:login|senha|cpf_usuario)_(producao|homologacao)$/)?.[1];
  if (ambiente === 'producao' || ambiente === 'homologacao') limparValidacaoSessaoInterna(ambiente);
  conexaoGdlService.contextoAlterado();
});
