import { app, shell } from 'electron';
import { spawn } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { chavePublicaRelease } from '../../shared/atualizacao/chave-publica-release.js';
import type {
  ArtefatoAtualizacao,
  AcaoAtualizacao,
  AtualizacaoDisponivel,
  CodigoFalhaAtualizacao,
  EstadoAtualizacao,
  EstadoAtualizacaoResposta,
  EtapaFalhaAtualizacao,
  FalhaAtualizacao,
  ManifestoAtualizacao,
  PlataformaAtualizacao,
  ProgressoAtualizacao,
} from '../../shared/atualizacao/atualizacao.types.js';
import { getLogger } from '../utils/logger.js';
import { buscarRedeExterna, ErroAutenticacaoProxy, respostaPareceBloqueio } from '../utils/rede-externa.js';
import { recuperacaoAtualizacaoService } from './recuperacao-atualizacao.service.js';

const log = getLogger('atualizacao');
const URL_FEED = 'https://issjunior.github.io/laWdo/stable';
const UM_DIA_EM_MS = 24 * 60 * 60 * 1000;
const HASH_SHA256 = /^[a-f0-9]{64}$/;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const TIMEOUT_VERIFICACAO_MS = 20_000;
const TEMPO_LIMITE_INATIVIDADE_DOWNLOAD_MS = 90_000;
const TAMANHO_BLOCO_HASH = 1024 * 1024;
// Tempo para a interface exibir a última etapa antes de o aplicativo fechar.
const ESPERA_AVISO_FECHAMENTO_MS = 1_200;

class ErroRespostaHttpAtualizacao extends Error {
  constructor(readonly status: number) {
    super(`Resposta HTTP ${status} durante a atualização.`);
    this.name = 'ErroRespostaHttpAtualizacao';
  }
}

// Falha sem resposta utilizável: erro de transporte ou página de bloqueio.
class ErroRedeAtualizacao extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroRedeAtualizacao';
  }
}

function detalheTecnico(erro: unknown): string {
  if (!(erro instanceof Error)) return 'Erro sem detalhes técnicos disponíveis.';
  const causa = erro.cause;
  const codigoCausa = causa && typeof causa === 'object' && 'code' in causa && typeof causa.code === 'string' ? ` (${causa.code})` : '';
  return `${erro.name}: ${erro.message}${codigoCausa}`.replace(/https?:\/\/\S+/gi, '[endereço]').slice(0, 500);
}

function mensagemFalha(codigo: CodigoFalhaAtualizacao): string {
  return {
    REDE_INDISPONIVEL: 'O laWdo não conseguiu acessar o servidor de atualizações. A conexão pode estar indisponível ou o endereço pode estar bloqueado pela rede.',
    PROXY_AUTENTICACAO: 'A rede exige autenticação no proxy. Informe as credenciais ou procure o suporte de TI.',
    TEMPO_ESGOTADO: 'O servidor de atualizações não respondeu no tempo esperado. Tente novamente mais tarde.',
    SERVICO_INDISPONIVEL: 'O serviço de atualizações está indisponível no momento. Tente novamente mais tarde.',
    RECURSO_INDISPONIVEL: 'O arquivo de atualização não está disponível no servidor.',
    RESPOSTA_INVALIDA: 'O servidor enviou uma resposta de atualização inválida.',
    ASSINATURA_INVALIDA: 'Não foi possível confirmar a autenticidade da atualização recebida.',
    PACOTE_INCOMPATIVEL: 'Não há pacote de atualização compatível com este dispositivo.',
    DOWNLOAD_INTERROMPIDO: 'Não foi possível concluir o download da atualização.',
    INTEGRIDADE_INVALIDA: 'O pacote baixado não passou na verificação de integridade.',
    ARMAZENAMENTO_INDISPONIVEL: 'Não foi possível gravar os arquivos necessários para a atualização.',
    BACKUP_FALHOU: 'Não foi possível criar o backup obrigatório antes da atualização.',
    ALTERACOES_PENDENTES: 'Existem alterações não salvas. Salve ou descarte-as antes de atualizar.',
    CONFIRMACAO_EXPIRADA: 'A confirmação de fechamento seguro expirou. Tente novamente.',
    INSTALADOR_FALHOU: 'Não foi possível iniciar o instalador da atualização.',
    OPERACAO_INDISPONIVEL: 'Esta operação de atualização não está disponível agora.',
    ERRO_INESPERADO: 'Ocorreu um erro inesperado durante a atualização.',
  }[codigo];
}

export function normalizarFalhaAtualizacao(erro: unknown, etapa: EtapaFalhaAtualizacao, acaoSugerida?: AcaoAtualizacao, sinal?: AbortSignal): FalhaAtualizacao {
  const mensagem = erro instanceof Error ? erro.message : '';
  const mensagemNormalizada = mensagem.toLowerCase();
  const motivoAborto: unknown = sinal?.aborted ? sinal.reason : undefined;
  const esgotouTempo = [erro, motivoAborto].some(item => item !== null && typeof item === 'object' && 'name' in item && item.name === 'TimeoutError');
  let codigo: CodigoFalhaAtualizacao = 'ERRO_INESPERADO';
  if (erro instanceof ErroAutenticacaoProxy || (erro instanceof ErroRespostaHttpAtualizacao && erro.status === 407)) codigo = 'PROXY_AUTENTICACAO';
  else if (erro instanceof ErroRespostaHttpAtualizacao) codigo = erro.status === 404 ? 'RECURSO_INDISPONIVEL' : 'SERVICO_INDISPONIVEL';
  else if (esgotouTempo) codigo = 'TEMPO_ESGOTADO';
  else if (erro instanceof ErroRedeAtualizacao || (etapa !== 'download' && mensagem.includes('net::ERR_'))) codigo = 'REDE_INDISPONIVEL';
  else if (mensagemNormalizada.includes('índice de atualização indisponível')) codigo = 'SERVICO_INDISPONIVEL';
  else if (mensagemNormalizada.includes('assinatura')) codigo = 'ASSINATURA_INVALIDA';
  else if (mensagemNormalizada.includes('artefato compatível')) codigo = 'PACOTE_INCOMPATIVEL';
  else if (mensagemNormalizada.includes('não corresponde ao manifesto')) codigo = 'INTEGRIDADE_INVALIDA';
  else if (mensagemNormalizada.includes('manifesto') || mensagemNormalizada.includes('json')) codigo = 'RESPOSTA_INVALIDA';
  else if (mensagemNormalizada.includes('backup')) codigo = 'BACKUP_FALHOU';
  else if (mensagemNormalizada.includes('alterações não salvas')) codigo = 'ALTERACOES_PENDENTES';
  else if (mensagemNormalizada.includes('confirmação de fechamento')) codigo = 'CONFIRMACAO_EXPIRADA';
  else if (mensagemNormalizada.includes('instalador') || mensagemNormalizada.includes('appimage')) codigo = 'INSTALADOR_FALHOU';
  else if (['eacces', 'enospc', 'eperm', 'write'].some(termo => mensagemNormalizada.includes(termo))) codigo = 'ARMAZENAMENTO_INDISPONIVEL';
  else if (mensagemNormalizada.includes('download') || etapa === 'download') codigo = 'DOWNLOAD_INTERROMPIDO';
  else if (mensagemNormalizada.includes('não há ') || mensagemNormalizada.includes('operação de atualização')) codigo = 'OPERACAO_INDISPONIVEL';
  return { codigo, etapa, mensagem: mensagemFalha(codigo), detalheTecnico: detalheTecnico(erro), ocorridoEm: new Date().toISOString(), acaoSugerida };
}

function calcularHash(caminho: string): string {
  const hash = createHash('sha256');
  const bloco = Buffer.alloc(TAMANHO_BLOCO_HASH);
  const descritor = fs.openSync(caminho, 'r');
  try {
    let lidos = fs.readSync(descritor, bloco, 0, bloco.length, null);
    while (lidos > 0) {
      hash.update(bloco.subarray(0, lidos));
      lidos = fs.readSync(descritor, bloco, 0, bloco.length, null);
    }
  } finally {
    fs.closeSync(descritor);
  }
  return hash.digest('hex');
}

async function calcularHashAsync(caminho: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const bloco of fs.createReadStream(caminho, { highWaterMark: TAMANHO_BLOCO_HASH })) hash.update(bloco as Buffer);
  return hash.digest('hex');
}

async function consultarIndice(url: string, sinal: AbortSignal): Promise<Response> {
  const resposta = await buscarRedeExterna(url, { signal: sinal });
  if (resposta.status === 407) throw new ErroRespostaHttpAtualizacao(407);
  // O 404 do GitHub Pages também é HTML e continua sendo recurso indisponível.
  if (resposta.status !== 404 && respostaPareceBloqueio(resposta)) throw new ErroRedeAtualizacao('Endereço bloqueado pela rede.');
  if (!resposta.ok) throw new ErroRespostaHttpAtualizacao(resposta.status);
  return resposta;
}

interface RegistroManifestoAssinado {
  manifesto: ManifestoAtualizacao;
  assinatura: string;
}

type PendenciaInstalacao = RegistroManifestoAssinado;

interface RegistroUltimaVerificacao {
  verificadoEm: string;
}

type RegistroPacotePronto = RegistroManifestoAssinado;

function compararVersoes(primeira: string, segunda: string): number {
  const primeiraPartes = primeira.match(SEMVER);
  const segundaPartes = segunda.match(SEMVER);
  if (!primeiraPartes || !segundaPartes) throw new Error('Versão SemVer inválida.');

  for (let indice = 1; indice <= 3; indice += 1) {
    const diferenca = Number(primeiraPartes[indice]) - Number(segundaPartes[indice]);
    if (diferenca !== 0) return diferenca;
  }

  const prePrimeira = primeiraPartes[4];
  const preSegunda = segundaPartes[4];
  if (!prePrimeira && !preSegunda) return 0;
  if (!prePrimeira) return 1;
  if (!preSegunda) return -1;
  return prePrimeira.localeCompare(preSegunda, 'en');
}

function serializarCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(serializarCanonico).join(',')}]`;
  if (typeof valor === 'object' && valor !== null) {
    const objeto = valor as Record<string, unknown>;
    return `{${Object.keys(objeto).sort().map(chave => `${JSON.stringify(chave)}:${serializarCanonico(objeto[chave])}`).join(',')}}`;
  }
  if (typeof valor === 'undefined' || typeof valor === 'function' || typeof valor === 'symbol') {
    throw new Error('Manifesto contém valor não serializável.');
  }
  return JSON.stringify(valor);
}

function textoObrigatorio(valor: unknown, campo: string): string {
  if (typeof valor !== 'string' || valor.trim() === '') throw new Error(`${campo} inválido.`);
  return valor.trim();
}

function plataformaAtual(): PlataformaAtualizacao {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'linux') return 'linux';
  if (process.platform === 'darwin') return 'macos';
  throw new Error('Sistema operacional sem suporte a atualização.');
}

function normalizarManifesto(valor: unknown): ManifestoAtualizacao {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) throw new Error('Manifesto inválido.');
  const manifesto = valor as Record<string, unknown>;
  const versao = textoObrigatorio(manifesto.versao, 'versao');
  if (!SEMVER.test(versao)) throw new Error('Versão do manifesto inválida.');
  const artefatosBrutos = manifesto.artefatos;
  if (!Array.isArray(artefatosBrutos) || artefatosBrutos.length === 0) throw new Error('Manifesto sem artefatos.');
  const artefatos = artefatosBrutos.map((valorArtefato): ArtefatoAtualizacao => {
    if (typeof valorArtefato !== 'object' || valorArtefato === null || Array.isArray(valorArtefato)) throw new Error('Artefato inválido.');
    const artefato = valorArtefato as Record<string, unknown>;
    const plataforma = textoObrigatorio(artefato.plataforma, 'plataforma');
    const arquitetura = textoObrigatorio(artefato.arquitetura, 'arquitetura');
    const formato = textoObrigatorio(artefato.formato, 'formato');
    const canal = textoObrigatorio(artefato.canal, 'canal');
    const hashSha256 = textoObrigatorio(artefato.hashSha256, 'hashSha256').toLowerCase();
    const url = textoObrigatorio(artefato.url, 'url');
    if (!['windows', 'linux', 'macos'].includes(plataforma) || !['x64', 'arm64'].includes(arquitetura)
      || !['nsis', 'AppImage', 'deb', 'dmg', 'zip'].includes(formato) || !['stable', 'experimental'].includes(canal)
      || !HASH_SHA256.test(hashSha256) || !Number.isSafeInteger(artefato.tamanho) || (artefato.tamanho as number) < 0
      || new URL(url).protocol !== 'https:') throw new Error('Artefato do manifesto inválido.');
    const nome = textoObrigatorio(artefato.nome, 'nome');
    if (path.basename(nome) !== nome) throw new Error('Nome do artefato inválido.');
    return { plataforma: plataforma as ArtefatoAtualizacao['plataforma'], arquitetura: arquitetura as ArtefatoAtualizacao['arquitetura'], formato: formato as ArtefatoAtualizacao['formato'], canal: canal as ArtefatoAtualizacao['canal'], nome, tamanho: artefato.tamanho as number, hashSha256, url };
  });
  const canais = manifesto.canais;
  if (!Array.isArray(canais) || !canais.every(canal => canal === 'stable' || canal === 'experimental')) throw new Error('Canais do manifesto inválidos.');
  if (typeof manifesto.requerBackupCompletoImagens !== 'boolean' || !Number.isSafeInteger(manifesto.versaoSchema) || (manifesto.versaoSchema as number) < 0) throw new Error('Metadados do manifesto inválidos.');
  const dataPublicacao = textoObrigatorio(manifesto.dataPublicacao, 'dataPublicacao');
  if (Number.isNaN(Date.parse(dataPublicacao))) throw new Error('Data de publicação inválida.');
  return { versaoManifesto: 1, versao, commit: textoObrigatorio(manifesto.commit, 'commit').toLowerCase(), dataPublicacao: new Date(dataPublicacao).toISOString(), canais: [...canais] as ManifestoAtualizacao['canais'], versaoSchema: manifesto.versaoSchema as number, requerBackupCompletoImagens: manifesto.requerBackupCompletoImagens, notas: textoObrigatorio(manifesto.notas, 'notas'), artefatos };
}

function validarManifestoAssinado(valorManifesto: unknown, valorAssinatura: unknown): RegistroManifestoAssinado {
  const manifesto = normalizarManifesto(valorManifesto);
  const assinatura = textoObrigatorio(valorAssinatura, 'assinatura');
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(assinatura)) {
    throw new Error('Assinatura do manifesto inválida.');
  }
  const bytesAssinatura = Buffer.from(assinatura, 'base64');
  if (bytesAssinatura.length !== 64 || !verify(null, Buffer.from(serializarCanonico(manifesto), 'utf8'), createPublicKey(chavePublicaRelease), bytesAssinatura)) {
    throw new Error('Assinatura do manifesto inválida.');
  }
  return { manifesto, assinatura };
}

export class AtualizacaoService {
  private estado: EstadoAtualizacao = 'ociosa';
  private atualizacaoDisponivel?: AtualizacaoDisponivel;
  private caminhoDownload?: string;
  private falha?: FalhaAtualizacao;
  private progresso?: number;
  private progressoDetalhado?: ProgressoAtualizacao;
  private verificadoEm?: string;
  private manifestoAssinado?: RegistroManifestoAssinado;
  private readonly ouvintesProgresso = new Set<(progresso: ProgressoAtualizacao) => void>();
  private readonly ouvintesEstado = new Set<(estado: EstadoAtualizacaoResposta) => void>();
  private instalacaoAoSair?: () => void;

  constructor() {
    this.verificadoEm = this.carregarUltimaVerificacao();
    this.restaurarPacotePronto();
  }

  private get diretorioAtualizacoes(): string {
    return path.join(app.getPath('userData'), 'atualizacoes');
  }

  private get caminhoPendencia(): string {
    return path.join(app.getPath('userData'), 'atualizacao-pendente.json');
  }

  private get caminhoUltimaVerificacao(): string {
    return path.join(app.getPath('userData'), 'atualizacao-ultima-verificacao.json');
  }

  private get caminhoPacotePronto(): string {
    return path.join(app.getPath('userData'), 'atualizacao-pacote-pronto.json');
  }

  obterEstado(): EstadoAtualizacaoResposta {
    return { estado: this.estado, versaoInstalada: app.getVersion(), atualizacaoDisponivel: this.atualizacaoDisponivel, caminhoDownload: this.caminhoDownload, progresso: this.progresso, progressoDetalhado: this.progressoDetalhado, falha: this.falha, verificadoEm: this.verificadoEm };
  }

  onProgresso(ouvinte: (progresso: ProgressoAtualizacao) => void): () => void {
    this.ouvintesProgresso.add(ouvinte);
    return () => this.ouvintesProgresso.delete(ouvinte);
  }

  onEstado(ouvinte: (estado: EstadoAtualizacaoResposta) => void): () => void {
    this.ouvintesEstado.add(ouvinte);
    return () => this.ouvintesEstado.delete(ouvinte);
  }

  possuiPendencia(): boolean {
    return fs.existsSync(this.caminhoPendencia);
  }

  async verificar(manual = false): Promise<EstadoAtualizacaoResposta> {
    if (this.estado === 'verificando' || this.estado === 'baixando' || this.estado === 'instalando') throw new Error('Há uma operação de atualização em andamento.');
    if (!manual && this.verificadoEm && Date.now() - Date.parse(this.verificadoEm) < UM_DIA_EM_MS) return this.obterEstado();
    const estadoAnterior = this.estado;
    this.definirEstado('verificando');
    this.definirProgresso(5, 'verificando', 'Consultando atualizações disponíveis.');
    const sinal = AbortSignal.timeout(TIMEOUT_VERIFICACAO_MS);
    try {
      const plataforma = plataformaAtual();
      const arquitetura = process.arch === 'arm64' ? 'arm64' : 'x64';
      const indiceUrl = `${URL_FEED}/${plataforma}-${arquitetura}.json`;
      const [manifestoResposta, assinaturaResposta] = await Promise.all([consultarIndice(indiceUrl, sinal), consultarIndice(`${indiceUrl}.sig`, sinal)]);
      this.definirProgresso(45, 'validando', 'Validando a atualização encontrada.');
      const manifestoBruto = await manifestoResposta.json() as unknown;
      const assinatura = (await assinaturaResposta.text()).trim();
      const manifestoAssinado = validarManifestoAssinado(manifestoBruto, assinatura);
      const { manifesto } = manifestoAssinado;
      const artefato = manifesto.artefatos.find(item => item.plataforma === plataforma && item.arquitetura === arquitetura);
      if (!artefato) throw new Error('Índice não possui artefato compatível com este dispositivo.');
      this.registrarUltimaVerificacao();
      if (compararVersoes(manifesto.versao, app.getVersion()) <= 0) {
        this.atualizacaoDisponivel = undefined;
        this.caminhoDownload = undefined;
        this.manifestoAssinado = undefined;
        this.removerPacotePronto();
        this.definirEstado('ociosa');
        return this.obterEstado();
      }
      const pacotePronto = this.caminhoDownload && this.atualizacaoDisponivel?.artefato.hashSha256 === artefato.hashSha256 && this.atualizacaoDisponivel.versao === manifesto.versao && fs.existsSync(this.caminhoDownload);
      this.atualizacaoDisponivel = { versao: manifesto.versao, dataPublicacao: manifesto.dataPublicacao, notas: manifesto.notas, versaoSchema: manifesto.versaoSchema, requerBackupCompletoImagens: manifesto.requerBackupCompletoImagens, artefato };
      this.manifestoAssinado = manifestoAssinado;
      if (pacotePronto) {
        this.definirEstado(estadoAnterior === 'aguardando_reinicio' ? 'aguardando_reinicio' : 'baixada');
      } else {
        this.caminhoDownload = undefined;
        this.removerPacotePronto();
        this.definirEstado('disponivel');
      }
      this.definirProgresso(100, 'validando', 'Atualização pronta para baixar.');
    } catch (erro) {
      this.definirFalha(erro, 'verificacao', 'verificar', sinal);
    }
    return this.obterEstado();
  }

  // O resultado anterior deixa de valer quando as credenciais do proxy mudam.
  async reverificarAposMudancaDeRede(): Promise<void> {
    this.descartarRegistroUltimaVerificacao();
    const falhouAoVerificar = this.estado === 'falhou' && this.falha?.etapa === 'verificacao';
    if (this.estado === 'ociosa' || falhouAoVerificar) await this.verificar(true);
  }

  async baixar(): Promise<EstadoAtualizacaoResposta> {
    if ((this.estado !== 'disponivel' && !(this.estado === 'falhou' && this.falha?.acaoSugerida === 'baixar')) || !this.atualizacaoDisponivel) throw new Error('Não há atualização disponível para download.');
    this.definirEstado('baixando');
    this.definirProgresso(0, 'baixando', 'Iniciando download do pacote.');
    const artefato = this.atualizacaoDisponivel.artefato;
    const destino = path.join(this.diretorioAtualizacoes, artefato.nome);
    const temporario = `${destino}.parcial`;
    const inatividade = new AbortController();
    let temporizadorInatividade: NodeJS.Timeout | undefined;
    const reiniciarInatividade = () => {
      clearTimeout(temporizadorInatividade);
      temporizadorInatividade = setTimeout(() => inatividade.abort(new DOMException('Download sem receber dados.', 'TimeoutError')), TEMPO_LIMITE_INATIVIDADE_DOWNLOAD_MS);
    };
    try {
      reiniciarInatividade();
      const resposta = await buscarRedeExterna(artefato.url, { signal: inatividade.signal }).catch((erro: unknown) => {
        if (erro instanceof ErroAutenticacaoProxy) throw erro;
        throw new ErroRedeAtualizacao(erro instanceof Error ? erro.message : 'Falha de rede.');
      });
      if (!resposta.ok) throw new ErroRespostaHttpAtualizacao(resposta.status);
      if (!resposta.body) throw new Error('Não foi possível baixar o instalador.');
      fs.mkdirSync(this.diretorioAtualizacoes, { recursive: true });
      const hash = createHash('sha256');
      let recebido = 0;
      let ultimoPercentual = 0;
      const medidor = new Transform({
        transform: (bytes: Buffer, _codificacao, concluir) => {
          recebido += bytes.length;
          if (recebido > artefato.tamanho) {
            concluir(new Error('Arquivo baixado não corresponde ao manifesto.'));
            return;
          }
          reiniciarInatividade();
          hash.update(bytes);
          const percentual = Math.round((recebido / artefato.tamanho) * 95);
          if (percentual !== ultimoPercentual) {
            ultimoPercentual = percentual;
            this.definirProgresso(percentual, 'baixando', 'Baixando o pacote de atualização.');
          }
          concluir(null, bytes);
        },
      });
      const corpo = resposta.body as unknown as Parameters<typeof Readable.fromWeb>[0];
      // O pipeline fecha o arquivo em caso de falha, o que permite removê-lo no Windows.
      await pipeline(Readable.fromWeb(corpo), medidor, fs.createWriteStream(temporario, { flags: 'w' }), { signal: inatividade.signal });
      clearTimeout(temporizadorInatividade);
      this.definirProgresso(96, 'validando', 'Validando a integridade do pacote.');
      if (recebido !== artefato.tamanho || hash.digest('hex') !== artefato.hashSha256) {
        throw new Error('Arquivo baixado não corresponde ao manifesto.');
      }
      fs.renameSync(temporario, destino);
      this.caminhoDownload = destino;
      this.salvarPacotePronto();
      this.definirProgresso(100, 'validando', 'Pacote baixado e validado.');
      this.definirEstado('baixada');
    } catch (erro) {
      this.definirFalha(erro, 'download', 'baixar', inatividade.signal);
      inatividade.abort();
      this.removerArquivoParcial(temporario);
    } finally {
      clearTimeout(temporizadorInatividade);
    }
    return this.obterEstado();
  }

  private removerArquivoParcial(caminho: string): void {
    try {
      fs.rmSync(caminho, { force: true });
    } catch (erro) {
      log.warn('Não foi possível remover o download parcial.', { mensagem: erro instanceof Error ? erro.message : 'Erro inesperado.' });
    }
  }

  adiar(): EstadoAtualizacaoResposta {
    if (this.estado === 'baixando' || this.estado === 'instalando') throw new Error('Não é possível adiar uma operação em andamento.');
    if (this.atualizacaoDisponivel && this.estado !== 'baixada') this.definirEstado('disponivel');
    return this.obterEstado();
  }

  async instalarAgora(solicitarAutorizacao: () => Promise<void>): Promise<EstadoAtualizacaoResposta> {
    if ((this.estado !== 'baixada' && !(this.estado === 'falhou' && this.falha?.acaoSugerida === 'instalar')) || !this.atualizacaoDisponivel || !this.caminhoDownload) {
      throw new Error('Não há pacote validado pronto para instalação.');
    }
    this.definirEstado('instalando');
    try {
      this.definirProgresso(10, 'confirmando', 'Verificando se é seguro fechar o laWdo.');
      await solicitarAutorizacao();
      await this.criarBackupObrigatorio(this.atualizacaoDisponivel.versao);
      this.definirProgresso(88, 'conferindo_pacote', 'Conferindo a integridade do instalador.');
      await this.executarInstalador(this.atualizacaoDisponivel.artefato, this.caminhoDownload);
      this.definirEstado('concluida');
    } catch (erro) {
      this.definirFalha(erro, 'instalacao', 'instalar');
    }
    return this.obterEstado();
  }

  agendarParaProximaInicializacao(): EstadoAtualizacaoResposta {
    if (this.estado !== 'baixada' || !this.atualizacaoDisponivel || !this.caminhoDownload) {
      throw new Error('Não há pacote validado pronto para agendamento.');
    }
    if (!this.suportaInstalacaoAutomatica(this.atualizacaoDisponivel.artefato)) {
      throw new Error('Este formato requer instalação manual e não pode ser agendado.');
    }
    this.validarArquivoLocal(this.atualizacaoDisponivel.artefato, this.caminhoDownload);
    const pendencia = this.obterManifestoAssinado();
    fs.mkdirSync(path.dirname(this.caminhoPendencia), { recursive: true });
    const temporario = `${this.caminhoPendencia}.parcial`;
    fs.writeFileSync(temporario, JSON.stringify(pendencia), 'utf8');
    fs.renameSync(temporario, this.caminhoPendencia);
    this.definirEstado('aguardando_reinicio');
    this.definirProgresso(100, 'agendando', 'Atualização agendada para o próximo reinício.');
    return this.obterEstado();
  }

  async processarPendenciaInicializacao(): Promise<boolean> {
    if (!fs.existsSync(this.caminhoPendencia)) return false;
    try {
      const bruto = JSON.parse(fs.readFileSync(this.caminhoPendencia, 'utf8')) as unknown;
      const pendencia = this.normalizarPendencia(bruto);
      const plataforma = plataformaAtual();
      const arquitetura = process.arch === 'arm64' ? 'arm64' : 'x64';
      const artefato = pendencia.manifesto.artefatos.find(item => item.plataforma === plataforma && item.arquitetura === arquitetura && item.canal === 'stable');
      if (!artefato || compararVersoes(pendencia.manifesto.versao, app.getVersion()) <= 0) throw new Error('A pendência não corresponde a uma atualização compatível.');
      if (!this.suportaInstalacaoAutomatica(artefato)) throw new Error('A pendência possui formato sem instalação automática.');
      const caminhoDownload = path.join(this.diretorioAtualizacoes, artefato.nome);
      this.definirProgresso(10, 'conferindo_pacote', 'Conferindo a atualização agendada.');
      await this.validarArquivoLocalAsync(artefato, caminhoDownload);
      await this.criarBackupObrigatorio(pendencia.manifesto.versao);
      this.definirProgresso(88, 'conferindo_pacote', 'Conferindo a integridade do instalador.');
      await this.executarInstalador(artefato, caminhoDownload);
      fs.rmSync(this.caminhoPendencia, { force: true });
      return true;
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : 'Erro inesperado ao processar atualização agendada.';
      log.error('Falha ao processar atualização agendada.', { mensagem });
      // O Header apresenta a falha depois da abertura normal.
      this.definirFalha(erro, 'instalacao', this.caminhoDownload ? 'instalar' : 'verificar');
      return false;
    }
  }

  private async criarBackupObrigatorio(versaoDestino: string): Promise<void> {
    const descricao = 'Criando uma cópia de segurança dos seus dados.';
    this.definirProgresso(35, 'backup', descricao);
    try {
      await recuperacaoAtualizacaoService.preparar(versaoDestino, (atual, total) => {
        this.definirProgresso(total === 0 ? 85 : 35 + (atual / total) * 50, 'backup', descricao, { atual, total });
      });
    } catch (erro) {
      throw new Error(`Falha no backup pré-atualização: ${erro instanceof Error ? erro.message : 'Erro inesperado'}`, { cause: erro });
    }
  }

  private suportaInstalacaoAutomatica(artefato: ArtefatoAtualizacao): boolean {
    return (artefato.plataforma === 'windows' && artefato.formato === 'nsis')
      || (artefato.plataforma === 'linux' && artefato.formato === 'AppImage');
  }

  private validarArquivoLocal(artefato: ArtefatoAtualizacao, caminhoArquivo: string): void {
    const arquivoResolvido = this.resolverCaminhoPacote(artefato, caminhoArquivo);
    if (calcularHash(arquivoResolvido) !== artefato.hashSha256) throw new Error('Pacote agendado não corresponde ao manifesto validado.');
  }

  private async validarArquivoLocalAsync(artefato: ArtefatoAtualizacao, caminhoArquivo: string): Promise<void> {
    const arquivoResolvido = this.resolverCaminhoPacote(artefato, caminhoArquivo);
    if (await calcularHashAsync(arquivoResolvido) !== artefato.hashSha256) throw new Error('Pacote agendado não corresponde ao manifesto validado.');
  }

  private resolverCaminhoPacote(artefato: ArtefatoAtualizacao, caminhoArquivo: string): string {
    const diretorioResolvido = path.resolve(this.diretorioAtualizacoes);
    const arquivoResolvido = path.resolve(caminhoArquivo);
    if (!arquivoResolvido.startsWith(`${diretorioResolvido}${path.sep}`) || path.basename(arquivoResolvido) !== artefato.nome) {
      throw new Error('Caminho do pacote local inválido.');
    }
    if (!fs.existsSync(arquivoResolvido)) throw new Error('Pacote agendado não foi encontrado.');
    const estatisticas = fs.statSync(arquivoResolvido);
    if (!estatisticas.isFile() || estatisticas.size !== artefato.tamanho) throw new Error('Pacote agendado não corresponde ao manifesto validado.');
    return arquivoResolvido;
  }

  private normalizarPendencia(valor: unknown): PendenciaInstalacao {
    if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) throw new Error('Registro de atualização agendada inválido.');
    const pendencia = valor as Record<string, unknown>;
    return validarManifestoAssinado(pendencia.manifesto, pendencia.assinatura);
  }

  private async executarInstalador(artefato: ArtefatoAtualizacao, caminhoArquivo: string): Promise<void> {
    await this.validarArquivoLocalAsync(artefato, caminhoArquivo);
    if (artefato.plataforma === 'windows' && artefato.formato === 'nsis') {
      // --force-run reabre o laWdo ao fim da instalação silenciosa.
      await this.fecharEInstalar(() => {
        spawn(caminhoArquivo, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
      });
      return;
    }
    if (artefato.plataforma === 'linux' && artefato.formato === 'AppImage') {
      const appImageAtual = process.env.APPIMAGE;
      if (!appImageAtual || !path.isAbsolute(appImageAtual)) throw new Error('A instalação automática do AppImage exige que o aplicativo esteja em execução como AppImage.');
      const script = path.join(this.diretorioAtualizacoes, `aplicar-atualizacao-${Date.now()}.sh`);
      fs.writeFileSync(script, '#!/bin/sh\nsleep 1\ncp "$1" "$2" && chmod +x "$2" && "$2" >/dev/null 2>&1 &\nrm -f "$0"\n', { encoding: 'utf8', mode: 0o700 });
      await this.fecharEInstalar(() => {
        spawn('/bin/sh', [script, caminhoArquivo, appImageAtual], { detached: true, stdio: 'ignore' }).unref();
      });
      return;
    }
    this.definirProgresso(95, 'abrindo_instalador', 'Abrindo o instalador para instalação manual.');
    const erro = await shell.openPath(caminhoArquivo);
    if (erro) throw new Error(`Não foi possível abrir o instalador para instalação manual: ${erro}`);
  }

  // O instalador só parte depois do encerramento: iniciado antes, ele mata o aplicativo ainda gravando o banco.
  private async fecharEInstalar(iniciarInstalador: () => void): Promise<void> {
    this.definirProgresso(100, 'reiniciando', 'Fechando o laWdo. A nova versão abrirá automaticamente.');
    await new Promise(resolver => setTimeout(resolver, ESPERA_AVISO_FECHAMENTO_MS));
    this.instalacaoAoSair = () => {
      try {
        iniciarInstalador();
      } catch (erro) {
        log.error('Não foi possível iniciar o instalador da atualização.', { mensagem: detalheTecnico(erro) });
      }
    };
    app.once('quit', this.instalacaoAoSair);
    app.quit();
  }

  /** O usuário manteve o aplicativo aberto: o instalador não pode partir em um fechamento posterior. */
  cancelarInstalacaoPendente(): void {
    if (!this.instalacaoAoSair) return;
    app.removeListener('quit', this.instalacaoAoSair);
    this.instalacaoAoSair = undefined;
    this.definirEstado('baixada');
  }

  mostrarPacoteBaixado(): boolean {
    if (!this.atualizacaoDisponivel || !this.caminhoDownload) return false;
    this.validarArquivoLocal(this.atualizacaoDisponivel.artefato, this.caminhoDownload);
    shell.showItemInFolder(this.caminhoDownload);
    return true;
  }

  private salvarPacotePronto(): void {
    if (!this.atualizacaoDisponivel || !this.caminhoDownload) return;
    this.validarArquivoLocal(this.atualizacaoDisponivel.artefato, this.caminhoDownload);
    const registro = this.obterManifestoAssinado();
    const temporario = `${this.caminhoPacotePronto}.parcial`;
    fs.writeFileSync(temporario, JSON.stringify(registro satisfies RegistroPacotePronto), 'utf8');
    fs.renameSync(temporario, this.caminhoPacotePronto);
  }

  private removerPacotePronto(): void {
    fs.rmSync(this.caminhoPacotePronto, { force: true });
  }

  private restaurarPacotePronto(): void {
    try {
      if (!fs.existsSync(this.caminhoPacotePronto)) return;
      const bruto = JSON.parse(fs.readFileSync(this.caminhoPacotePronto, 'utf8')) as unknown;
      if (typeof bruto !== 'object' || bruto === null || Array.isArray(bruto)) throw new Error('Registro de pacote pronto inválido.');
      const registro = bruto as Record<string, unknown>;
      const manifestoAssinado = validarManifestoAssinado(registro.manifesto, registro.assinatura);
      const { manifesto } = manifestoAssinado;
      const plataforma = plataformaAtual();
      const arquitetura = process.arch === 'arm64' ? 'arm64' : 'x64';
      const artefato = manifesto.artefatos.find(item => item.plataforma === plataforma && item.arquitetura === arquitetura && item.canal === 'stable');
      if (!artefato || compararVersoes(manifesto.versao, app.getVersion()) <= 0) throw new Error('Pacote pronto incompatível com a versão instalada.');
      const caminhoDownload = path.join(this.diretorioAtualizacoes, artefato.nome);
      this.validarArquivoLocal(artefato, caminhoDownload);
      this.atualizacaoDisponivel = { versao: manifesto.versao, dataPublicacao: manifesto.dataPublicacao, notas: manifesto.notas, versaoSchema: manifesto.versaoSchema, requerBackupCompletoImagens: manifesto.requerBackupCompletoImagens, artefato };
      this.manifestoAssinado = manifestoAssinado;
      this.caminhoDownload = caminhoDownload;
      this.estado = 'baixada';
      this.progresso = 100;
      this.progressoDetalhado = { percentual: 100, etapa: 'validando', descricao: 'Pacote validado e pronto para instalar.' };
    } catch (erro) {
      log.warn('Pacote de atualização persistido foi descartado.', { mensagem: detalheTecnico(erro) });
      this.removerPacotePronto();
    }
  }

  private obterManifestoAssinado(): RegistroManifestoAssinado {
    if (!this.manifestoAssinado) throw new Error('A autenticidade do manifesto da atualização não está disponível. Verifique a atualização novamente.');
    return this.manifestoAssinado;
  }

  private definirEstado(estado: EstadoAtualizacao): void {
    this.estado = estado;
    this.falha = undefined;
    // Uma nova operação não pode exibir o progresso da anterior.
    if (estado === 'verificando' || estado === 'baixando' || estado === 'instalando') {
      this.progresso = undefined;
      this.progressoDetalhado = undefined;
    }
    this.notificarEstado();
  }

  private notificarEstado(): void {
    const estado = this.obterEstado();
    for (const ouvinte of this.ouvintesEstado) ouvinte(estado);
  }

  private definirProgresso(percentual: number, etapa: ProgressoAtualizacao['etapa'], descricao: string, contagem?: { atual: number; total: number }): void {
    const progresso: ProgressoAtualizacao = { percentual: Math.max(0, Math.min(100, Math.round(percentual))), etapa, descricao, ...contagem };
    this.progresso = progresso.percentual;
    this.progressoDetalhado = progresso;
    for (const ouvinte of this.ouvintesProgresso) ouvinte(progresso);
  }

  private carregarUltimaVerificacao(): string | undefined {
    try {
      if (!fs.existsSync(this.caminhoUltimaVerificacao)) return undefined;
      const conteudo = JSON.parse(fs.readFileSync(this.caminhoUltimaVerificacao, 'utf8')) as unknown;
      if (typeof conteudo !== 'object' || conteudo === null || Array.isArray(conteudo)) return undefined;
      const { verificadoEm } = conteudo as Partial<RegistroUltimaVerificacao>;
      if (typeof verificadoEm !== 'string' || Number.isNaN(Date.parse(verificadoEm))) return undefined;
      return new Date(verificadoEm).toISOString();
    } catch (erro) {
      log.warn('Não foi possível carregar a data da última verificação de atualização.', {
        mensagem: erro instanceof Error ? erro.message : 'Erro inesperado.',
      });
      return undefined;
    }
  }

  private registrarUltimaVerificacao(): void {
    this.verificadoEm = new Date().toISOString();
    try {
      fs.writeFileSync(this.caminhoUltimaVerificacao, JSON.stringify({ verificadoEm: this.verificadoEm }), 'utf8');
    } catch (erro) {
      log.warn('Não foi possível salvar a data da última verificação de atualização.', {
        mensagem: erro instanceof Error ? erro.message : 'Erro inesperado.',
      });
    }
  }

  // Sem o registro, a próxima abertura verifica de novo em vez de aguardar 24 horas.
  private descartarRegistroUltimaVerificacao(): void {
    try {
      fs.rmSync(this.caminhoUltimaVerificacao, { force: true });
    } catch (erro) {
      log.warn('Não foi possível descartar a data da última verificação de atualização.', {
        mensagem: erro instanceof Error ? erro.message : 'Erro inesperado.',
      });
    }
  }

  private definirFalha(erro: unknown, etapa: EtapaFalhaAtualizacao, acaoSugerida?: AcaoAtualizacao, sinal?: AbortSignal): void {
    const falha = normalizarFalhaAtualizacao(erro, etapa, acaoSugerida, sinal);
    this.estado = 'falhou';
    this.falha = falha;
    if (etapa === 'verificacao') this.descartarRegistroUltimaVerificacao();
    this.notificarEstado();
    log.warn('Falha na atualização.', { codigo: falha.codigo, etapa, detalheTecnico: falha.detalheTecnico });
  }
}

export const atualizacaoService = new AtualizacaoService();
