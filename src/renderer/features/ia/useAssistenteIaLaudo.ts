/**
 * Controlador da sessão do assistente no laudo aberto: contexto, conversa, operações em andamento
 * e sincronia com a janela destacada. Todo acesso ao documento passa pelo adaptador do editor.
 * A conversa é uma só por laudo e vive apenas em memória.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { toast } from 'sonner';
import type { Editor } from 'tinymce';
import type { ChatMessage } from '@/components/ai/tipos-conversa';
import { useModelosIaSessao } from '@/hooks/useModelosIaSessao';
import { localizarEvidenciasConsultaIa, serializarBlocosContextoIa } from '@/lib/ia-consulta-contexto';
import { prepararHtmlContextoIa, resolverTextoContextoIa } from '@/lib/ia-contexto';
import { protegerFragmentosIa, restaurarFragmentosIa } from '@/lib/ia-fragmentos';
import { tabelaMarkdownParaHtmlSeguro } from '@/lib/ia-resposta-formatada';
import { chaveSecao } from '@/lib/identidade-secao';
import type { SecaoEstruturalLaudo } from '@/lib/estrutura-laudo';
import { lerConteudoAtualEditorLaudo } from '@/lib/sincronizacao-editor-laudo';
import { calcularOrcamentoEntradaIa, listarModelosIa, obterModeloIa, obterModeloPadraoIa, opcoesModelosIa } from '@shared/catalogos/modelos-ia.catalogo';
import { consultaIaExigeDivisao, formatarNumerosFiguras } from '@shared/ia-figuras-consulta';
import type { MapaPlaceholdersResolvidos } from '@shared/placeholders/tipos';
import {
  CONFIGURACAO_IMAGEM_IA_PADRAO,
  configuracaoImagemIaValida,
  respostaConsultaIaValida,
  type AcaoIa,
  type AtualizacaoPainelIa,
  type BlocoContextoIa,
  type CamposEstadoPainelIa,
  type ComandoPainelIa,
  type ContextoMensagemIa,
  type EstadoOperacaoPainelIa,
  type FragmentoIa,
  type MensagemPainelIa,
  type ProgressoConsultaIa,
  type ProgressoIa,
  type QualidadeImagemIa,
  type RetomadaIa,
  type SelecaoPainelIa,
  type SolicitacaoIa,
} from '@shared/types/ia.types';
import {
  criarAdaptadorEditorLaudo,
  ESCOPO_DOCUMENTO,
  type AlvoEdicaoIa,
  type EscopoSecaoIa,
  type ImpedimentoSelecaoIa,
  type ModoAdaptadorEditor,
} from './adaptador-editor-laudo';
import {
  comSubsecoes,
  diferencaMensagens,
  marcarValidadeMensagens,
  memoriaPertinente,
  ordenarEmArvore,
  ROTULO_DOCUMENTO,
  rotuloSecao,
} from './conversa-ia';
import {
  assinaturaFigura,
  avaliarFiguras,
  blocoDaFigura,
  inventariarFiguras,
  type FiguraInventariada,
  type PreferenciaFiguras,
} from './figuras-consulta';
import { useConversaPersistida } from './useConversaPersistida';
import {
  assinaturaEstruturalIa,
  calcularFingerprintIa,
  converterTextoEmHtmlSeguro,
  extrairFragmentosIa,
  reconstruirHtmlIa,
} from './conteudo-ia';
import { contarPalavras } from '@shared/types/ia-figuras.types';
import {
  obterAvisoLimiteIa,
  obterMascaramentoIa,
  obterMensagemErroIa,
  obterMensagemFalhaPrivacidadeIa,
} from './mensagens-ia';
import type { DestinoDescricaoIa, ResultadoFiguraIa } from '@shared/types/ia-figuras.types';

interface AlvoIaCapturado extends Omit<AlvoEdicaoIa, 'tipo' | 'textoSelecionado'> {
  id: string;
  tipo: 'selecao';
  texto: string;
  fingerprint?: string;
}

interface ExecucaoIaPreparada {
  solicitacao: SolicitacaoIa;
  alvo: AlvoIaCapturado;
  descricao: string;
  contexto: ContextoMensagemIa;
  protecao: ReturnType<typeof protegerFragmentosIa> | null;
}

interface RetomadaIaPendente {
  retomada: RetomadaIa;
  execucao: ExecucaoIaPreparada;
}

export interface FallbackModeloIaPendente {
  pergunta: string;
  codigo: 'MODELO_REMOVIDO' | 'MODELO_INCOMPATIVEL' | 'CONFIGURACAO_AUSENTE';
  modeloRecomendado: string | null;
  /** Contexto escolhido para a pergunta recusada. */
  escopo?: string;
  /** Presente quando o pedido recusado era a descrição de uma figura. */
  figura?: FiguraIndicada;
}

/** O que é preciso para repetir uma pergunta que falhou, sem duplicá-la na conversa. */
interface ConsultaReenviavel {
  pergunta: string;
  escopo: string;
  modelo: string | null;
  preferencia: PreferenciaFiguras | null;
  semFiguras: string[];
  ilegiveis: string[];
}

interface OpcoesConsulta {
  /** Pergunta já presente na conversa, num reenvio. */
  mensagemId?: string;
  semFiguras?: string[];
  preferencia?: PreferenciaFiguras | null;
}

/** Reescrita aguardando comparação e confirmação do perito. */
export interface RespostaIaPendente {
  htmlOriginal: string;
  htmlProposto: string;
  alvoId: string;
  fragmentosOriginais: FragmentoIa[];
  fragmentosPropostos: FragmentoIa[];
}

interface FiguraIndicada {
  imagemId: string;
  ocorrenciaId: string | null;
  rotulo: string;
}

export interface EntradaAssistenteIaLaudo {
  laudoId: string | undefined;
  secoes: SecaoEstruturalLaudo[];
  secoesAtuaisRef: RefObject<SecaoEstruturalLaudo[]>;
  modoEditor: ModoAdaptadorEditor;
  htmlDocumentoUnico: string;
  mapaPlaceholders: MapaPlaceholdersResolvidos;
  painelRecolhido: boolean;
  obterEditor: (editorId: string) => Editor | null;
  dividirDocumento: (html: string, base: SecaoEstruturalLaudo[]) => SecaoEstruturalLaudo[];
  atualizarDocumentoUnico: (html: string) => void;
  atualizarConteudoSecao: (indice: number, conteudo: string) => void;
  revelarSecoes: (indices: number[]) => void;
  registrarAlteracao: () => void;
  reconciliarImagens: () => Promise<void>;
  /** Abre espaço para o painel lateral do assistente. */
  aoExibirPainel: () => void;
}

const MENSAGEM_SEM_SELECAO = 'Selecione no laudo o trecho que deseja reescrever.';
const MENSAGENS_IMPEDIMENTO: Record<ImpedimentoSelecaoIa, string> = {
  figura: 'A seleção inclui uma figura ou imagem. Selecione somente o texto.',
  secoes: 'A seleção passa por título ou mais de uma seção. Selecione o texto de uma seção por vez.',
  celulas: 'A seleção atravessa células de tabela. Selecione o texto dentro de uma célula.',
  protegida: 'A seleção corta um campo automático ou uma área não editável. Ajuste a seleção e tente novamente.',
};
const ESPERA_SELECAO_MS = 200;
const ESPERA_VALIDADE_MS = 500;
const MENSAGEM_ESCOLHA_CONTEXTO = 'Escolha o contexto da pergunta antes de enviar.';
const MENSAGEM_CONTEXTO_INDISPONIVEL = 'A seção escolhida não está mais disponível. Escolha outro contexto.';
const MENSAGEM_POSICAO_INSERCAO = 'Posicione o cursor no texto do laudo, fora de figuras e sem trecho selecionado, antes de inserir a resposta.';

const ERROS_REENVIAVEIS = ['SEM_CONEXAO', 'DNS_INDISPONIVEL', 'REDE_INDISPONIVEL', 'CONEXAO_INTERROMPIDA', 'LIMITE_REQUISICOES', 'TIMEOUT', 'PROVEDOR_INDISPONIVEL'];

const MENSAGEM_POSICAO_DESCRICAO = 'Clique no ponto do texto, fora de figuras e sem trecho selecionado, antes de inserir a descrição.';
const MENSAGEM_FIGURA_AUSENTE = 'A figura mudou ou não está mais no laudo. Copie a descrição ou insira-a no cursor.';

const obterQualidadeImagemIa = async (): Promise<QualidadeImagemIa> => {
  try {
    const resposta = await window.ipcAPI.configuracao.obter('qualidade_imagem_ia');
    const salva: unknown = resposta.success && typeof resposta.data === 'string' ? JSON.parse(resposta.data) : null;
    return configuracaoImagemIaValida(salva) ? salva.qualidade : CONFIGURACAO_IMAGEM_IA_PADRAO.qualidade;
  } catch {
    return CONFIGURACAO_IMAGEM_IA_PADRAO.qualidade;
  }
};

const inventariar = (
  escopos: EscopoSecaoIa[],
  chaves: ReadonlySet<string>,
  mapa: Parameters<typeof resolverTextoContextoIa>[1],
) => inventariarFiguras(escopos, chaves, html => resolverTextoContextoIa(html, mapa));

const secoesConsultadas = (escopos: EscopoSecaoIa[], contexto: string) => (
  contexto === ESCOPO_DOCUMENTO ? ordenarEmArvore(escopos) : comSubsecoes(escopos, contexto)
);

const modeloComVisao = (provedor: 'groq' | 'gemini' | null) => (
  provedor ? listarModelosIa(provedor).find(modelo => modelo.suportaVisao) ?? null : null
);

const MENSAGENS_DESCRICAO: Record<string, string> = {
  CONFIGURACAO_AUSENTE: 'Configure um provedor e um modelo de IA antes de descrever a imagem.',
  MODELO_INCOMPATIVEL: 'O modelo selecionado não oferece suporte à análise de imagens.',
  FORMATO_IMAGEM_NAO_SUPORTADO: 'O formato desta imagem não é suportado pelo modelo selecionado.',
  IMAGEM_MUITO_GRANDE: 'A imagem selecionada excede o limite aceito pelo provedor de IA.',
  IMAGEM_PROTEGIDA: 'A descrição de imagens exige o modo Conteúdo integral. Ajuste essa opção em Modelos de IA antes de continuar.',
  IMAGEM_NAO_VINCULADA: 'Esta imagem ainda não foi vinculada ao armazenamento do laudo. Atualize as figuras e tente novamente.',
  IMAGEM_DE_OUTRO_LAUDO: 'A imagem selecionada pertence a outro laudo. Selecione a figura correta e tente novamente.',
  RESPOSTA_VAZIA: 'A IA não retornou uma descrição para a imagem selecionada.',
  RESPOSTA_INVALIDA: 'A resposta do provedor não pôde ser interpretada como uma descrição.',
};

const DESCRICOES_ACAO: Record<AcaoIa, string> = {
  ortografia: 'Revisar ortografia',
  tecnico_pericial: 'Adequar linguagem técnico-pericial',
  reescrever: 'Reescrever seleção',
  clareza: 'Melhorar clareza',
  resumir: 'Resumir conteúdo',
  expandir: 'Expandir conteúdo',
  inserir: 'Inserir conteúdo',
};

const mensagemErro = (erro: unknown, fallback: string): string => (
  erro instanceof Error && erro.message ? erro.message : fallback
);

const htmlDaResposta = (texto: string): string => (
  tabelaMarkdownParaHtmlSeguro(texto) || converterTextoEmHtmlSeguro(texto)
);

const nosDasSecoes = (secoes: SecaoEstruturalLaudo[]) => secoes.map((secao, indice) => ({
  chave: chaveSecao(secoes, indice),
  chavePai: secao.parentId || null,
  titulo: secao.titulo,
  indice,
}));

/** O que a janela destacada recebe: alvos, HTML proposto e afins ficam no editor. */
const projetarMensagem = (mensagem: ChatMessage): MensagemPainelIa => ({
  id: mensagem.id,
  role: mensagem.role,
  content: mensagem.content,
  timestamp: mensagem.timestamp,
  aplicacao: mensagem.aplicacao,
  acao: mensagem.acao,
  estadoConsulta: mensagem.estadoConsulta,
  modeloConsulta: mensagem.modeloConsulta,
  perguntaConsulta: mensagem.perguntaConsulta,
  recomendacao: mensagem.recomendacao,
  miniaturaDataUri: mensagem.miniaturaDataUri,
  limiteExcedido: mensagem.limiteExcedido,
  inseridaEm: mensagem.inseridaEm,
  proximaPergunta: mensagem.proximaPergunta,
  evidencias: mensagem.evidencias,
  evidenciasDesatualizadas: mensagem.evidenciasDesatualizadas,
  figurasConsulta: mensagem.figurasConsulta,
  figurasIlegiveis: mensagem.figurasIlegiveis,
  permiteReenvio: mensagem.permiteReenvio,
  contexto: mensagem.contexto,
  contextoIndisponivel: mensagem.contextoIndisponivel,
  permiteAplicacao: mensagem.role === 'assistant' && mensagem.acao !== 'descrever_imagem' && mensagem.permiteAplicacao !== false,
  proposalId: mensagem.proposalId,
});

export function useAssistenteIaLaudo(entrada: EntradaAssistenteIaLaudo) {
  const { laudoId, secoes, modoEditor, painelRecolhido } = entrada;
  const entradaRef = useRef(entrada);
  entradaRef.current = entrada;

  const [aberto, setAberto] = useState(false);
  const [destacado, setDestacado] = useState(false);
  const [escopo, setEscopo] = useState<string | null>(null);
  const [figura, setFigura] = useState<FiguraIndicada | null>(null);
  const [selecao, setSelecao] = useState<SelecaoPainelIa | null>(null);
  const [mensagens, setMensagens] = useState<ChatMessage[]>([]);
  const [protegido, setProtegido] = useState(false);
  const [qualidadeImagem, setQualidadeImagem] = useState<QualidadeImagemIa>(CONFIGURACAO_IMAGEM_IA_PADRAO.qualidade);
  const [preferenciaFiguras, setPreferenciaFiguras] = useState<PreferenciaFiguras | null>(null);
  const [contextoFiguras, setContextoFiguras] = useState<{ escopo: string; figuras: FiguraInventariada[]; textos: string[] } | null>(null);
  const consultasReenviaveisRef = useRef(new Map<string, ConsultaReenviavel>());
  const [carregando, setCarregando] = useState(false);
  const [estadoOperacao, setEstadoOperacao] = useState<EstadoOperacaoPainelIa>('ocioso');
  const [operacaoId, setOperacaoId] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<ProgressoIa | null>(null);
  const [progressoConsulta, setProgressoConsulta] = useState<ProgressoConsultaIa | null>(null);
  const [retomada, setRetomada] = useState<RetomadaIaPendente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [avisoLimite, setAvisoLimite] = useState<{ mensagem: string; tentarNovamenteEm?: number } | null>(null);
  const [fallbackModelo, setFallbackModelo] = useState<FallbackModeloIaPendente | null>(null);
  const [modoAcao, setModoAcao] = useState<AcaoIa | null>(null);
  const [respostaPendente, setRespostaPendente] = useState<RespostaIaPendente | null>(null);
  const { modeloIaSessao, setModeloIaSessao, provedorIaSessao } = useModelosIaSessao(laudoId);

  const editorAtivoRef = useRef<string | null>(null);
  const alvosRef = useRef(new Map<string, AlvoIaCapturado>());
  const execucoesReenviaveisRef = useRef(new Map<string, ExecucaoIaPreparada>());
  // Pergunta digitada e não enviada: sobrevive a recolher, destacar e reencaixar o painel.
  const rascunhoRef = useRef('');
  // Trava síncrona: um segundo envio pode chegar antes de a tela refletir o primeiro.
  const consultaEmCursoRef = useRef(false);
  const operacaoRef = useRef<string | null>(null);
  // A legenda não ocupa o painel do assistente, mas precisa ser cancelável.
  const operacaoLegendaRef = useRef<string | null>(null);
  const modeloSessaoRef = useRef({ modelo: modeloIaSessao, provedor: provedorIaSessao });
  modeloSessaoRef.current = { modelo: modeloIaSessao, provedor: provedorIaSessao };
  // Modelo com visão aceito pelo perito: vale só para figuras, sem trocar o das respostas de texto.
  const modeloFiguraRef = useRef<string | null>(null);
  useEffect(() => { modeloFiguraRef.current = null; }, [laudoId, modeloIaSessao]);
  const laudoIdRef = useRef(laudoId);
  laudoIdRef.current = laudoId;
  const assistenteVisivelRef = useRef(false);
  assistenteVisivelRef.current = destacado || (aberto && !painelRecolhido);
  const assistenteVisivel = assistenteVisivelRef.current;
  const semEscopoRef = useRef(true);
  semEscopoRef.current = escopo === null;
  const ocupado = () => consultaEmCursoRef.current || Boolean(operacaoRef.current);

  const adaptador = useMemo(() => criarAdaptadorEditorLaudo<Editor>(modoEditor, {
    obterEditor: editorId => entradaRef.current.obterEditor(editorId),
    obterEditorAtivo: () => editorAtivoRef.current,
    obterSecoes: () => entradaRef.current.secoesAtuaisRef.current ?? [],
    obterHtmlDocumento: () => entradaRef.current.htmlDocumentoUnico,
    lerHtml: lerConteudoAtualEditorLaudo,
    dividirDocumento: (html, base) => entradaRef.current.dividirDocumento(html, base as SecaoEstruturalLaudo[]),
    atualizarDocumento: html => entradaRef.current.atualizarDocumentoUnico(html),
    atualizarSecao: (indice, conteudo) => entradaRef.current.atualizarConteudoSecao(indice, conteudo),
    revelarSecoes: indices => entradaRef.current.revelarSecoes(indices),
    editorPronto: editor => Boolean(editor.getContainer()?.querySelector('iframe[data-diagnostico-pronto]')),
  }), [modoEditor]);
  const adaptadorRef = useRef(adaptador);
  adaptadorRef.current = adaptador;

  const indiceEscopo = (() => {
    if (escopo === null) return null;
    if (escopo === ESCOPO_DOCUMENTO) return -1;
    const indice = secoes.findIndex((_, i) => chaveSecao(secoes, i) === escopo);
    return indice < 0 ? null : indice;
  })();
  const nos = nosDasSecoes(secoes);
  const tituloEscopo = indiceEscopo === null
    ? (escopo === null ? '' : 'Seção indisponível')
    : indiceEscopo === -1 ? ROTULO_DOCUMENTO : rotuloSecao(nos, nos[indiceEscopo].chave);
  const rotulosRepetidos = new Map<string, number>();
  const opcoesEscopo = [
    { id: -1, titulo: ROTULO_DOCUMENTO },
    ...ordenarEmArvore(nos).map(no => {
      const rotulo = rotuloSecao(nos, no.chave);
      const vez = (rotulosRepetidos.get(rotulo) ?? 0) + 1;
      rotulosRepetidos.set(rotulo, vez);
      return { id: no.indice, titulo: vez > 1 ? `${rotulo} (${vez})` : rotulo };
    }),
  ];
  const memoriaConsiderada = escopo === null ? 0 : memoriaPertinente(mensagens, escopo, nos, protegido).length;
  // Calculado no clique e nas mudanças de conteúdo: relê o editor, caro demais para cada renderização.
  const rotuloFigura = figura?.rotulo ?? null;

  const acrescentarMensagem = (mensagem: ChatMessage) => {
    setMensagens(atual => [...atual, mensagem]);
  };

  const atualizarMensagem = (mensagemId: string, alteracao: Partial<ChatMessage>) => {
    setMensagens(atual => atual.map(mensagem => (
      mensagem.id === mensagemId ? { ...mensagem, ...alteracao } : mensagem
    )));
  };

  // Conversa, alvos e rascunho pertencem a um laudo e nunca passam para outro.
  useEffect(() => {
    setMensagens([]);
    setEscopo(null);
    setFigura(null);
    setSelecao(null);
    setErro(null);
    setAvisoLimite(null);
    setRetomada(null);
    setRespostaPendente(null);
    setFallbackModelo(null);
    alvosRef.current.clear();
    execucoesReenviaveisRef.current.clear();
    consultasReenviaveisRef.current.clear();
    setPreferenciaFiguras(null);
    setContextoFiguras(null);
    rascunhoRef.current = '';
    editorAtivoRef.current = null;
  }, [laudoId]);

  // Declarado depois da limpeza acima, para a conversa salva entrar numa lista já zerada.
  const conversa = useConversaPersistida(laudoId, mensagens, setMensagens);

  useEffect(() => {
    if (!assistenteVisivel) return;
    let ativo = true;
    // Só servem ao que a tela mostra; o envio relê as preferências.
    void obterMascaramentoIa().then(valor => { if (ativo) setProtegido(valor); }).catch(() => undefined);
    void obterQualidadeImagemIa().then(valor => { if (ativo) setQualidadeImagem(valor); });
    return () => { ativo = false; };
  }, [assistenteVisivel, laudoId]);

  const temContexto = mensagens.some(mensagem => mensagem.contexto);
  useEffect(() => {
    if (!assistenteVisivel || !temContexto) return;
    const espera = window.setTimeout(() => {
      const escopos = adaptador.listarEscopos();
      const textos = new Map<string, Set<string>>();
      const textosDaSecao = (chave: string, comProtecao: boolean): Set<string> => {
        const indice = `${comProtecao}:${chave}`;
        let conjunto = textos.get(indice);
        if (!conjunto) {
          const secao = escopos.find(item => item.chave === chave);
          conjunto = new Set(secao && serializarBlocosContextoIa(
            prepararHtmlContextoIa(secao.conteudo, entradaRef.current.mapaPlaceholders, comProtecao), chave, secao.titulo,
          ).map(bloco => bloco.texto));
          for (const figura of inventariar(escopos, new Set([chave]), entradaRef.current.mapaPlaceholders)) {
            conjunto.add(assinaturaFigura(figura.chave, figura.imagemId, figura.legenda));
          }
          textos.set(indice, conjunto);
        }
        return conjunto;
      };
      const chaves = new Set(escopos.map(item => item.chave));
      setMensagens(atual => marcarValidadeMensagens(atual, chaves, textosDaSecao));
    }, ESPERA_VALIDADE_MS);
    return () => window.clearTimeout(espera);
  }, [adaptador, assistenteVisivel, temContexto, mensagens.length, secoes, entrada.htmlDocumentoUnico, entrada.mapaPlaceholders]);

  // Figuras do contexto, relidas quando ele ou o laudo mudam: o perito vê o que vai antes de enviar.
  useEffect(() => {
    if (!assistenteVisivel || escopo === null) return;
    const espera = window.setTimeout(() => {
      const escopos = adaptador.listarEscopos();
      const consultados = secoesConsultadas(escopos, escopo);
      const figuras = inventariar(escopos, new Set(consultados.map(item => item.chave)), entradaRef.current.mapaPlaceholders);
      const textos = figuras.length ? consultados.flatMap(item => serializarBlocosContextoIa(
        prepararHtmlContextoIa(item.conteudo, entradaRef.current.mapaPlaceholders, protegido), item.chave, item.titulo,
      ).map(bloco => bloco.texto)).concat(figuras.map(item => item.legenda)) : [];
      setContextoFiguras({ escopo, figuras, textos });
    }, ESPERA_VALIDADE_MS);
    return () => window.clearTimeout(espera);
  }, [adaptador, assistenteVisivel, escopo, protegido, secoes, entrada.htmlDocumentoUnico, entrada.mapaPlaceholders]);

  const modeloAtual = provedorIaSessao ? obterModeloIa(provedorIaSessao, modeloIaSessao) : null;
  const preferenciaVigente = (contexto: string, modelo: string | null) => (
    preferenciaFiguras?.escopo === contexto && preferenciaFiguras.modelo === modelo ? preferenciaFiguras : null
  );
  const figurasPergunta = !modeloAtual || escopo === null || contextoFiguras?.escopo !== escopo ? null : avaliarFiguras({
    figuras: contextoFiguras.figuras,
    modelo: modeloAtual,
    modeloCompativel: modeloComVisao(provedorIaSessao),
    protegido,
    contextoExigeDivisao: consultaIaExigeDivisao(contextoFiguras.textos, '', [], calcularOrcamentoEntradaIa(modeloAtual)),
    qualidadeSalva: qualidadeImagem,
    preferencia: preferenciaVigente(escopo, modeloIaSessao),
  });

  const alterarPreferenciaFiguras = (alteracao: Partial<PreferenciaFiguras>) => {
    if (escopo === null) return;
    const base = preferenciaVigente(escopo, modeloIaSessao)
      ?? { escopo, modelo: modeloIaSessao, incluir: null, chaves: null, manterOriginal: false };
    setPreferenciaFiguras({ ...base, ...alteracao });
  };
  const definirFiguras = (incluir: boolean, chaves?: string[]) => alterarPreferenciaFiguras({ incluir, ...(chaves ? { chaves } : {}) });
  const definirQualidadeFiguras = (manterOriginal: boolean) => alterarPreferenciaFiguras({ manterOriginal });

  useEffect(() => {
    setFigura(atual => {
      if (!atual) return atual;
      const rotulo = adaptador.rotuloFigura(atual.imagemId, atual.ocorrenciaId);
      if (!rotulo) return null;
      return rotulo === atual.rotulo ? atual : { ...atual, rotulo };
    });
  }, [adaptador, entrada.htmlDocumentoUnico, secoes]);

  useEffect(() => {
    operacaoRef.current = operacaoId;
  }, [operacaoId]);

  useEffect(() => {
    const remover = window.ipcAPI.ia.onProgresso(atual => {
      if (atual.operationId === operacaoRef.current) setProgresso(atual);
    });
    const removerConsulta = window.ipcAPI.ia.onProgressoConsulta(atual => {
      if (atual.operationId === operacaoRef.current) {
        setProgressoConsulta(atual);
        setEstadoOperacao(atual.fase);
      }
    });
    return () => { remover(); removerConsulta(); };
  }, []);

  /** Na primeira abertura, o contexto é a seção do cursor; depois, a escolha é preservada. */
  const exibir = () => {
    const secaoDoCursor = adaptador.escopoDoCursor();
    setEscopo(atual => atual ?? secaoDoCursor);
    entradaRef.current.aoExibirPainel();
    setAberto(true);
    setErro(null);
  };

  const selecionarEscopo = (indice: number) => {
    if (indice !== -1 && !secoes[indice]) return;
    setEscopo(indice === -1 ? ESCOPO_DOCUMENTO : chaveSecao(secoes, indice));
    exibir();
  };

  // Só lê o editor: acompanhar a seleção não pode gerar pendência de salvamento.
  const esperaSelecaoRef = useRef<number | null>(null);
  const atualizarSelecao = useCallback(() => {
    const resumo = adaptadorRef.current.resumirSelecao();
    const proxima = resumo && {
      palavras: contarPalavras(resumo.texto),
      impedimento: resumo.impedimento && MENSAGENS_IMPEDIMENTO[resumo.impedimento],
    };
    setSelecao(atual => (
      atual?.palavras === proxima?.palavras && atual?.impedimento === proxima?.impedimento ? atual : proxima
    ));
  }, []);
  const agendarSelecao = useCallback(() => {
    if (esperaSelecaoRef.current !== null) window.clearTimeout(esperaSelecaoRef.current);
    esperaSelecaoRef.current = window.setTimeout(() => {
      esperaSelecaoRef.current = null;
      if (!assistenteVisivelRef.current) return;
      atualizarSelecao();
      // Com o painel já aberto ao entrar no laudo, o contexto vem da primeira posição do cursor.
      if (!semEscopoRef.current) return;
      const secaoDoCursor = adaptadorRef.current.escopoDoCursor();
      if (secaoDoCursor) setEscopo(atual => atual ?? secaoDoCursor);
    }, ESPERA_SELECAO_MS);
  }, [atualizarSelecao]);
  useEffect(() => () => {
    if (esperaSelecaoRef.current !== null) window.clearTimeout(esperaSelecaoRef.current);
  }, []);
  useEffect(() => {
    if (destacado || (aberto && !painelRecolhido)) atualizarSelecao();
  }, [aberto, destacado, painelRecolhido, laudoId, atualizarSelecao]);

  const registrarEditor = (editor: Editor, aoClicarFigura: (imagemId: string, ocorrenciaId: string | null) => void) => {
    editor.on('focus', () => {
      editorAtivoRef.current = editor.id;
      agendarSelecao();
    });
    editor.on('SelectionChange', agendarSelecao);
    editor.on('remove', agendarSelecao);
    editor.on('click', evento => {
      const alvo = evento.target as HTMLElement;
      const elemento = alvo.closest<HTMLElement>('.laudo-figure[data-image-id]');
      const imagemId = elemento?.getAttribute('data-image-id');
      if (!imagemId) return;
      const ocorrenciaId = elemento?.getAttribute('data-figure-id') || null;
      // A indicação só nasce com o assistente à vista; fechado, o clique segue para Ilustrações.
      if (assistenteVisivelRef.current) {
        const rotulo = adaptadorRef.current.rotuloFigura(imagemId, ocorrenciaId) ?? 'Figura selecionada';
        setFigura({ imagemId, ocorrenciaId, rotulo });
      }
      aoClicarFigura(imagemId, ocorrenciaId);
    });
  };

  const removerFiguraIndicada = useCallback((imagemId?: string) => {
    setFigura(atual => (imagemId === undefined || atual?.imagemId === imagemId ? null : atual));
  }, []);

  const execucaoPermaneceAtual = async ({ alvo }: ExecucaoIaPreparada): Promise<boolean> => {
    const conteudo = adaptador.lerConteudo(alvo);
    return conteudo !== null && Boolean(alvo.fingerprint)
      && await calcularFingerprintIa(alvo.tipo, conteudo) === alvo.fingerprint;
  };

  const executarPreparacao = async (
    execucao: ExecucaoIaPreparada,
    planoId: string,
    retomadaAtual?: RetomadaIa,
    mensagemExistenteId?: string,
  ) => {
    if (!(await execucaoPermaneceAtual(execucao))) {
      setRetomada(null);
      setErro('O texto foi alterado desde o planejamento. Gere uma nova solicitação para evitar aplicar uma resposta ao trecho errado.');
      return;
    }

    const laudoNoInicio = laudoIdRef.current;
    const operationId = crypto.randomUUID();
    const { alvo, descricao, contexto, protecao } = execucao;
    const html = alvo.conteudo;
    let mensagemId = mensagemExistenteId;
    try {
      setModoAcao(execucao.solicitacao.acao);
      setCarregando(true);
      setOperacaoId(operationId);
      operacaoRef.current = operationId;
      setProgresso(null);
      setErro(null);
      alvosRef.current.set(alvo.id, alvo);

      if (!retomadaAtual && !mensagemExistenteId) {
        const pedido: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'user',
          content: descricao,
          timestamp: Date.now(),
          acao: execucao.solicitacao.acao,
          contexto,
        };
        mensagemId = pedido.id;
        acrescentarMensagem(pedido);
        execucoesReenviaveisRef.current.set(pedido.id, execucao);
      }

      const r = await window.ipcAPI.ia.executar({
        ...execucao.solicitacao,
        operationId,
        planoId,
        retomadaId: retomadaAtual?.retomadaId,
      });
      if (laudoIdRef.current !== laudoNoInicio) return;
      if (!r.success || !r.data) {
        setRetomada(r.retomada ? { retomada: r.retomada, execucao } : null);
        setErro(r.retomada
          ? `${obterMensagemErroIa(r.error)} Os lotes concluídos foram preservados e podem ser retomados.`
          : obterMensagemErroIa(r.error));
        const codigo = (r.error || '').split(':')[0];
        if (codigo === 'LIMITE_REQUISICOES') setAvisoLimite(obterAvisoLimiteIa(r.limiteRequisicoes));
        if (!r.retomada && mensagemId && ERROS_REENVIAVEIS.includes(codigo)) {
          atualizarMensagem(mensagemId, { permiteReenvio: true });
        }
        return;
      }
      setRetomada(null);
      setAvisoLimite(null);
      if (r.data.operationId !== operationId) {
        setErro('A resposta recebida não corresponde à solicitação atual. Tente novamente.');
        return;
      }
      const fragmentosRestaurados = protecao
        ? restaurarFragmentosIa(r.data.fragmentos, protecao)
        : r.data.fragmentos;
      if (!fragmentosRestaurados) {
        setErro('A resposta alterou dados protegidos do laudo e foi descartada com segurança. Tente novamente; se persistir, selecione outro modelo.');
        return;
      }
      const htmlProposto = reconstruirHtmlIa(html, fragmentosRestaurados);
      if (!htmlProposto || assinaturaEstruturalIa(htmlProposto) !== assinaturaEstruturalIa(html)) {
        setErro('A resposta não preservou a estrutura do trecho selecionado e foi descartada. Gere novamente antes de aplicar qualquer alteração.');
        return;
      }
      acrescentarMensagem({
        id: crypto.randomUUID(),
        role: 'assistant',
        contexto,
        content: resolverTextoContextoIa(htmlProposto, entradaRef.current.mapaPlaceholders),
        timestamp: Date.now(),
        aplicacao: 'substituir',
        acao: execucao.solicitacao.acao,
        alvo: { id: alvo.id, conteudo: html, tipo: alvo.tipo },
        conteudoProposto: htmlProposto,
        proposalId: r.data.operationId,
      });
    } catch (e: unknown) {
      setErro(obterMensagemErroIa(e));
    } finally {
      setCarregando(false);
      setOperacaoId(atual => atual === operationId ? null : atual);
      operacaoRef.current = null;
      setProgresso(null);
    }
  };

  /** Só o texto selecionado é reescrito: seção e documento nunca servem de alternativa. */
  const capturarAlvoReescrita = (): { alvo: AlvoIaCapturado } | { motivo: string } => {
    const impedimento = adaptador.resumirSelecao()?.impedimento;
    if (impedimento) return { motivo: MENSAGENS_IMPEDIMENTO[impedimento] };
    const captura = adaptador.capturarSelecao();
    if (!captura) return { motivo: MENSAGEM_SEM_SELECAO };
    const { textoSelecionado, ...alvo } = captura;
    return { alvo: { ...alvo, id: crypto.randomUUID(), texto: textoSelecionado } };
  };

  const executarAcao = async (acao: AcaoIa, complemento?: string, captura = capturarAlvoReescrita()) => {
    if (carregando || ocupado() || operacaoLegendaRef.current) {
      setErro(obterMensagemErroIa('OPERACAO_EM_ANDAMENTO'));
      return;
    }
    if (retomada) {
      await window.ipcAPI.ia.descartarRetomada(retomada.retomada.retomadaId);
      setRetomada(null);
    }
    if ('motivo' in captura) {
      setErro(captura.motivo);
      return;
    }
    const { alvo } = captura;
    const fragmentosOriginais = extrairFragmentosIa(alvo.conteudo);
    if (!fragmentosOriginais.length) {
      setErro('A seleção não possui texto editável para reescrever.');
      return;
    }
    let mascarar: boolean;
    try {
      mascarar = await obterMascaramentoIa();
    } catch (e: unknown) {
      setErro(obterMensagemFalhaPrivacidadeIa(e));
      return;
    }
    const protecao = mascarar ? protegerFragmentosIa(fragmentosOriginais) : null;
    const instrucao = complemento?.trim() || undefined;
    try {
      setErro(null);
      alvo.fingerprint = await calcularFingerprintIa(alvo.tipo, alvo.conteudo);
      const solicitacao: SolicitacaoIa = {
        operationId: crypto.randomUUID(),
        acao,
        escopo: alvo.tipo,
        modelo: modeloIaSessao || undefined,
        instrucao,
        contextoResolvido: alvo.texto,
        fragmentos: protecao?.fragmentos || fragmentosOriginais,
      };
      const execucao: ExecucaoIaPreparada = {
        solicitacao,
        alvo,
        descricao: instrucao ? `${DESCRICOES_ACAO[acao]}: ${instrucao}` : DESCRICOES_ACAO[acao],
        contexto: { chave: alvo.chave, rotulo: rotuloSecao(nos, alvo.chave) },
        protecao,
      };
      const planejamento = await window.ipcAPI.ia.planejar(solicitacao);
      if (!planejamento.success || !planejamento.data) {
        setErro(obterMensagemErroIa(planejamento.error));
        return;
      }
      await executarPreparacao(execucao, planejamento.data.planoId);
    } catch (e: unknown) {
      setErro(obterMensagemErroIa(e));
    }
  };

  /** Item do menu do editor: o trecho é capturado no clique direito, antes de o foco sair. */
  const prepararReescritaDoMenu = (): (() => void) | null => {
    if (!adaptador.resumirSelecao()) return null;
    const captura = capturarAlvoReescrita();
    return () => {
      if (!focarJanela()) exibir();
      void executarAcao('reescrever', undefined, captura);
    };
  };

  const retomarOperacao = async () => {
    if (!retomada || carregando) return;
    await executarPreparacao(retomada.execucao, retomada.retomada.planoId, retomada.retomada);
  };

  const descreverFigura = async (alvo: FiguraIndicada | null = figura, modelo?: string) => {
    const laudoNoInicio = laudoIdRef.current;
    if (!alvo || !laudoNoInicio) {
      setErro('Clique em uma imagem do laudo antes de solicitar sua descrição.');
      return;
    }
    // Recusa antes de tocar no estado da operação que já está em andamento.
    if (carregando || ocupado() || operacaoLegendaRef.current) {
      setErro(obterMensagemErroIa('OPERACAO_EM_ANDAMENTO'));
      return;
    }
    try {
      await entradaRef.current.reconciliarImagens();
    } catch (e: unknown) {
      setErro(mensagemErro(e, 'Não foi possível vincular a imagem selecionada ao laudo.'));
      return;
    }

    const operationId = crypto.randomUUID();
    if (modelo) modeloFiguraRef.current = modelo;
    const escolhido = modeloFiguraRef.current ?? modeloIaSessao;
    const pedido: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: `Descrever ${alvo.rotulo}`,
      timestamp: Date.now(),
      acao: 'descrever_imagem',
    };

    try {
      setModoAcao(null);
      setCarregando(true);
      setOperacaoId(operationId);
      setErro(null);
      acrescentarMensagem(pedido);

      const resposta = await window.ipcAPI.ia.descreverImagem({
        operationId,
        laudoId: laudoNoInicio,
        imagemId: alvo.imagemId,
        ...(escolhido ? { modelo: escolhido } : {}),
      });
      if (laudoIdRef.current !== laudoNoInicio) return;
      const descricao = resposta.data?.descricao.trim();
      if (!resposta.success || !descricao) {
        if (resposta.error === 'MODELO_INCOMPATIVEL') {
          setFallbackModelo({ pergunta: '', codigo: 'MODELO_INCOMPATIVEL', modeloRecomendado: modeloComVisao(provedorIaSessao)?.id ?? null, figura: alvo });
        }
        setErro(MENSAGENS_DESCRICAO[resposta.error || ''] || obterMensagemErroIa(resposta.error));
        return;
      }
      if (resposta.data?.operationId !== operationId) {
        setErro('A resposta recebida não corresponde à solicitação atual.');
        return;
      }
      atualizarMensagem(pedido.id, { miniaturaDataUri: resposta.data.miniaturaDataUri });
      acrescentarMensagem({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: descricao,
        timestamp: Date.now(),
        acao: 'descrever_imagem',
        figura: { imagemId: alvo.imagemId, ocorrenciaId: alvo.ocorrenciaId },
        ...(resposta.data.excedeuLimite ? { limiteExcedido: resposta.data.limitePalavras } : {}),
      });
    } catch (e: unknown) {
      setErro(mensagemErro(e, 'Erro ao descrever a imagem selecionada'));
    } finally {
      setCarregando(false);
      setOperacaoId(atual => atual === operationId ? null : atual);
    }
  };

  /** Pedido feito em Ilustrações: indica a figura, mostra o assistente e descreve. */
  const descreverFiguraDoLaudo = (imagemId: string, ocorrenciaId?: string) => {
    const ocorrencia = ocorrenciaId ?? null;
    const alvo: FiguraIndicada = {
      imagemId,
      ocorrenciaId: ocorrencia,
      rotulo: adaptador.rotuloFigura(imagemId, ocorrencia) ?? 'figura selecionada',
    };
    setFigura(alvo);
    if (!focarJanela()) exibir();
    void descreverFigura(alvo);
  };

  // A trava é síncrona: um segundo clique pode chegar antes de a tela refletir a inserção.
  const insercoesRef = useRef(new Set<string>());
  const inserirDescricao = async (mensagemId: string, destino: DestinoDescricaoIa, texto: string) => {
    const descrita = mensagens.find(item => item.id === mensagemId);
    const origem = descrita?.figura;
    // `inseridaEm` cobre a conversa recuperada do arquivo, em que a trava em memória está vazia.
    if (!texto.trim() || descrita?.inseridaEm || insercoesRef.current.has(mensagemId)) return;
    insercoesRef.current.add(mensagemId);
    let inserida = false;
    try {
      const html = converterTextoEmHtmlSeguro(texto.trim());
      if (destino === 'cursor') {
        const posicao = adaptador.capturarSelecao() ? null : adaptador.capturarPosicao();
        if (!posicao || !(await adaptador.inserir(posicao, html))) {
          setErro(MENSAGEM_POSICAO_DESCRICAO);
          return;
        }
      } else if (!origem || !(await adaptador.inserirAposFigura(origem.imagemId, origem.ocorrenciaId, html))) {
        setErro(MENSAGEM_FIGURA_AUSENTE);
        return;
      }
      inserida = true;
      setErro(null);
      atualizarMensagem(mensagemId, { inseridaEm: destino });
      entradaRef.current.registrarAlteracao();
      toast.success('Descrição inserida no laudo.');
    } finally {
      if (!inserida) insercoesRef.current.delete(mensagemId);
    }
  };

  /** A posição é a do cursor no clique; com trecho selecionado, inserir apagaria a seleção. */
  const inserirResposta = async (mensagem: ChatMessage) => {
    if (!mensagem.content.trim() || mensagem.inseridaEm || insercoesRef.current.has(mensagem.id)) return;
    insercoesRef.current.add(mensagem.id);
    let inserida = false;
    try {
      const posicao = adaptador.capturarSelecao() ? null : adaptador.capturarPosicao();
      if (!posicao || !(await adaptador.inserir(posicao, htmlDaResposta(mensagem.content)))) {
        setErro(MENSAGEM_POSICAO_INSERCAO);
        return;
      }
      inserida = true;
      setErro(null);
      atualizarMensagem(mensagem.id, { inseridaEm: 'cursor' });
      entradaRef.current.registrarAlteracao();
      toast.success('Resposta inserida no laudo.');
    } finally {
      if (!inserida) insercoesRef.current.delete(mensagem.id);
    }
  };

  const liberarInsercao = (mensagemId: string) => {
    insercoesRef.current.delete(mensagemId);
    atualizarMensagem(mensagemId, { inseridaEm: undefined });
  };

  const cancelarOperacao = async () => {
    if (!operacaoId) return;
    const resposta = await window.ipcAPI.ia.cancelar(operacaoId);
    if (!resposta.success) {
      setErro(resposta.error || 'Não foi possível cancelar a operação atual.');
      return;
    }
    setErro(null);
  };

  const aplicarRespostaPendente = async (resposta: RespostaIaPendente) => {
    const alvo = alvosRef.current.get(resposta.alvoId);
    setRespostaPendente(null);
    if (!alvo) {
      setErro('O alvo original desta resposta não está mais disponível. Gere uma nova resposta antes de aplicar.');
      return;
    }
    const conteudo = adaptador.lerConteudo(alvo);
    if (conteudo === null || !alvo.fingerprint || await calcularFingerprintIa(alvo.tipo, conteudo) !== alvo.fingerprint) {
      setErro('O conteúdo-alvo foi alterado desde a geração da resposta. Gere uma nova resposta antes de aplicar.');
      return;
    }
    if (!(await adaptador.substituir(alvo, resposta.fragmentosOriginais, resposta.fragmentosPropostos))) {
      setErro('Não foi possível aplicar a resposta ao trecho original. Gere uma nova resposta.');
      return;
    }
    entradaRef.current.registrarAlteracao();
    alvosRef.current.delete(resposta.alvoId);
  };

  const prepararAplicacao = (mensagem: ChatMessage) => {
    if (!mensagem.alvo) {
      void inserirResposta(mensagem);
      return;
    }

    const alvo = alvosRef.current.get(mensagem.alvo.id);
    if (!alvo) {
      setErro('O alvo original desta resposta não está mais disponível. Gere uma nova resposta.');
      return;
    }
    const proposto = mensagem.conteudoProposto || converterTextoEmHtmlSeguro(mensagem.content);
    setRespostaPendente({
      htmlOriginal: alvo.conteudo,
      htmlProposto: proposto,
      alvoId: alvo.id,
      fragmentosOriginais: extrairFragmentosIa(alvo.conteudo),
      fragmentosPropostos: extrairFragmentosIa(proposto),
    });
  };

  const alterarFragmentoProposto = (id: string, texto: string) => {
    setRespostaPendente(atual => {
      const alvo = atual ? alvosRef.current.get(atual.alvoId) : undefined;
      if (!atual || !alvo) return atual;
      const fragmentosPropostos = atual.fragmentosPropostos.map(fragmento => (
        fragmento.id === id ? { ...fragmento, texto } : fragmento
      ));
      const htmlProposto = reconstruirHtmlIa(alvo.conteudo, fragmentosPropostos);
      if (!htmlProposto || assinaturaEstruturalIa(htmlProposto) !== assinaturaEstruturalIa(alvo.conteudo)) {
        setErro('A edição não preservou a estrutura da proposta e foi descartada.');
        return atual;
      }
      return { ...atual, fragmentosPropostos, htmlProposto };
    });
  };

  const navegarParaEvidencia = async (evidencia: BlocoContextoIa) => {
    let protegido: boolean;
    try {
      protegido = await obterMascaramentoIa();
    } catch (e: unknown) {
      setErro(obterMensagemFalhaPrivacidadeIa(e));
      return;
    }
    const encontrada = await adaptador.navegar(
      evidencia,
      html => prepararHtmlContextoIa(html, entradaRef.current.mapaPlaceholders, protegido),
    );
    if (!encontrada) toast.info('A seção desta evidência não está mais disponível no laudo.');
  };

  const consultar = async (pergunta: string, modeloForcado?: string, escopoForcado?: string, opcoes: OpcoesConsulta = {}) => {
    if (carregando || ocupado()) return;
    const contexto = escopoForcado ?? escopo;
    if (contexto === null) {
      setErro(MENSAGEM_ESCOLHA_CONTEXTO);
      return;
    }
    const escopos = adaptador.listarEscopos();
    const consultados = secoesConsultadas(escopos, contexto);
    if (!consultados.length) {
      setErro(MENSAGEM_CONTEXTO_INDISPONIVEL);
      return;
    }
    consultaEmCursoRef.current = true;
    try {
      await enviarConsulta(pergunta, contexto, escopos, consultados, modeloForcado, opcoes);
    } finally {
      consultaEmCursoRef.current = false;
    }
  };

  const enviarConsulta = async (
    pergunta: string,
    contexto: string,
    escopos: ReturnType<typeof adaptador.listarEscopos>,
    consultados: ReturnType<typeof adaptador.listarEscopos>,
    modeloForcado: string | undefined,
    opcoes: OpcoesConsulta,
  ) => {
    const laudoNoInicio = laudoIdRef.current;
    const modeloSelecionado = modeloForcado || modeloIaSessao;
    const operationId = crypto.randomUUID();
    const tipoEscopo = contexto === ESCOPO_DOCUMENTO ? 'laudo_completo' : 'secao';
    const contextoMensagem: ContextoMensagemIa = { chave: contexto, rotulo: rotuloSecao(escopos, contexto) };
    // O identificador enviado é posicional; a identidade estável fica só na conversa.
    const fontes = consultados.map(item => ({
      html: item.conteudo, id: `secao-${item.indice}`, chave: item.chave, titulo: rotuloSecao(escopos, item.chave),
    }));
    let comProtecao: boolean;
    try {
      comProtecao = await obterMascaramentoIa();
    } catch (e: unknown) {
      setErro(obterMensagemFalhaPrivacidadeIa(e));
      return;
    }
    setProtegido(comProtecao);
    const blocos = fontes.flatMap((fonte, indice) => serializarBlocosContextoIa(
      prepararHtmlContextoIa(fonte.html, entradaRef.current.mapaPlaceholders, comProtecao),
      fonte.id,
      fonte.titulo,
      indice * 10_000,
    ));
    if (!blocos.length) {
      setErro('O escopo selecionado não possui conteúdo consultável.');
      return;
    }
    const estabilizar = (bloco: BlocoContextoIa): BlocoContextoIa => {
      const fonte = fontes.find(item => item.id === bloco.secaoId);
      if (!fonte) return bloco;
      const prefixo = `${bloco.secaoId}-`;
      return {
        ...bloco,
        secaoId: fonte.chave,
        ancora: bloco.ancora.startsWith(prefixo) ? `${fonte.chave}-${bloco.ancora.slice(prefixo.length)}` : bloco.ancora,
      };
    };
    const fingerprint = await calcularFingerprintIa(tipoEscopo, fontes.map(fonte => fonte.html).join(''));
    if (laudoIdRef.current !== laudoNoInicio) return;
    const memoria = memoriaPertinente(mensagens, contexto, escopos, comProtecao);

    const figuras = inventariar(escopos, new Set(consultados.map(item => item.chave)), entradaRef.current.mapaPlaceholders);
    const modelo = provedorIaSessao ? obterModeloIa(provedorIaSessao, modeloSelecionado) : null;
    const preferencia = opcoes.preferencia !== undefined ? opcoes.preferencia : preferenciaVigente(contexto, modeloIaSessao);
    const qualidadeSalva = figuras.length ? await obterQualidadeImagemIa() : qualidadeImagem;
    const avaliacao = modelo && avaliarFiguras({
      figuras,
      modelo,
      modeloCompativel: null,
      protegido: comProtecao,
      contextoExigeDivisao: consultaIaExigeDivisao(
        blocos.map(bloco => bloco.texto).concat(figuras.map(item => item.legenda)), pergunta, memoria, calcularOrcamentoEntradaIa(modelo),
      ),
      qualidadeSalva,
      preferencia,
    });
    const semFiguras = new Set(opcoes.semFiguras);
    const escolhidas = new Set(avaliacao?.incluidas.filter(chave => !semFiguras.has(chave)));
    const enviadas = figuras.filter(item => escolhidas.has(item.chave));
    const blocosFiguras = enviadas.map((item, indice) => blocoDaFigura(
      item, fontes.find(fonte => fonte.chave === item.secaoChave)!, blocos.length + indice,
    ));
    const blocosPedido = [...blocos, ...blocosFiguras];
    if (enviadas.length) {
      try {
        await entradaRef.current.reconciliarImagens();
      } catch (e: unknown) {
        setErro(mensagemErro(e, 'Não foi possível vincular as figuras ao laudo.'));
        return;
      }
      if (laudoIdRef.current !== laudoNoInicio) return;
    }

    setCarregando(true);
    setEstadoOperacao('preparando');
    setProgressoConsulta({ operationId, fase: 'preparando' });
    setOperacaoId(operationId);
    setErro(null);
    const perguntaId = opcoes.mensagemId ?? crypto.randomUUID();
    if (!opcoes.mensagemId) {
      acrescentarMensagem({
        id: perguntaId, role: 'user', content: pergunta, timestamp: Date.now(),
        permiteAplicacao: false, contexto: contextoMensagem,
      });
    }
    const reenvio: ConsultaReenviavel = {
      pergunta, escopo: contexto, modelo: modeloSelecionado, preferencia,
      semFiguras: [...semFiguras], ilegiveis: [],
    };
    consultasReenviaveisRef.current.set(perguntaId, reenvio);
    try {
      const resposta = await window.ipcAPI.ia.consultar({
        operationId, pergunta, escopo: tipoEscopo, modelo: modeloSelecionado || undefined, fingerprint,
        blocos: blocosPedido, memoria, conteudoProtegido: comProtecao,
        ...(figuras.length && laudoNoInicio ? {
          figuras: {
            laudoId: laudoNoInicio,
            itens: blocosFiguras.map(bloco => ({ blocoId: bloco.id, imagemId: bloco.imagemId! })),
            ...(preferencia?.manterOriginal ? { manterOriginal: true } : {}),
          },
        } : {}),
      });
      if (laudoIdRef.current !== laudoNoInicio) return;
      const dadosResposta: unknown = resposta.data;
      if (!resposta.success) {
        if (resposta.error === 'LIMITE_REQUISICOES') {
          setAvisoLimite(obterAvisoLimiteIa(resposta.limiteRequisicoes));
        }
        const ilegiveis = new Set(resposta.figurasIlegiveis);
        const semLeitura = blocosFiguras.flatMap((bloco, indice) => ilegiveis.has(bloco.id) ? [enviadas[indice]] : []);
        if (semLeitura.length) {
          const numeros = semLeitura.map(item => item.numero);
          reenvio.ilegiveis = semLeitura.map(item => item.chave);
          atualizarMensagem(perguntaId, { figurasIlegiveis: numeros, permiteReenvio: true });
          setErro(`Não foi possível ler ${numeros.length === 1 ? 'a Figura' : 'as Figuras'} ${formatarNumerosFiguras(numeros)}. Nada foi enviado.`);
          setEstadoOperacao('erro');
          return;
        }
        throw new Error(resposta.error || 'RESPOSTA_INVALIDA');
      }
      if (!respostaConsultaIaValida(dadosResposta, blocosPedido) || dadosResposta.operationId !== operationId) throw new Error('RESPOSTA_INVALIDA');
      const evidencias = localizarEvidenciasConsultaIa(blocosPedido, dadosResposta.evidencias.map(evidencia => evidencia.blocoId));
      if (!evidencias) throw new Error('RESPOSTA_INVALIDA');
      acrescentarMensagem({
        id: crypto.randomUUID(),
        role: 'assistant',
        content: dadosResposta.resposta,
        timestamp: Date.now(),
        acao: 'inserir',
        aplicacao: 'inserir',
        permiteAplicacao: dadosResposta.estado !== 'conversa',
        evidencias: evidencias.map(estabilizar),
        estadoConsulta: dadosResposta.estado,
        modeloConsulta: dadosResposta.modelo,
        perguntaConsulta: pergunta,
        recomendacao: dadosResposta.recomendacao,
        proximaPergunta: dadosResposta.proximaPergunta,
        contexto: contextoMensagem,
        protegido: comProtecao,
        // Nenhuma figura fica de fora sem que a resposta diga.
        ...(figuras.length && dadosResposta.estado !== 'conversa' ? {
          figurasConsulta: {
            enviadas: enviadas.map(item => item.numero),
            fora: figuras.filter(item => !escolhidas.has(item.chave)).map(item => item.numero),
            ...(enviadas.length ? { qualidade: avaliacao!.qualidade } : {}),
          },
        } : {}),
      });
      setAvisoLimite(null);
      setEstadoOperacao(dadosResposta.estado === 'insuficiente' || dadosResposta.estado === 'conflitante' ? dadosResposta.estado : 'concluido');
    } catch (e: unknown) {
      const codigo = e instanceof Error ? e.message.split(':')[0] : '';
      if (ERROS_REENVIAVEIS.includes(codigo)) atualizarMensagem(perguntaId, { permiteReenvio: true });
      const recusaDeImagem = enviadas.length > 0 && (codigo === 'MODELO_INCOMPATIVEL' || codigo === 'IMAGEM_PROTEGIDA');
      if (!recusaDeImagem && (codigo === 'MODELO_INCOMPATIVEL' || codigo === 'CONFIGURACAO_AUSENTE')) {
        const recomendado = provedorIaSessao
          ? listarModelosIa(provedorIaSessao).find(modelo => modelo.id !== modeloIaSessao)?.id
            || obterModeloPadraoIa(provedorIaSessao).id
          : null;
        setFallbackModelo({ pergunta, escopo: contexto, codigo, modeloRecomendado: recomendado === modeloIaSessao ? null : recomendado });
      }
      setErro(!recusaDeImagem ? obterMensagemErroIa(e)
        : codigo === 'IMAGEM_PROTEGIDA'
          ? 'O Modo protegido não envia imagens. A pergunta pode seguir só com texto e legendas.'
          : 'O modelo escolhido não analisa imagens. Troque o modelo ou envie sem as figuras.');
      setEstadoOperacao(codigo === 'CANCELADO' ? 'cancelado' : 'erro');
    } finally {
      setCarregando(false);
      setProgressoConsulta(atual => atual?.operationId === operationId ? null : atual);
      setOperacaoId(atual => atual === operationId ? null : atual);
    }
  };

  /** A ampliação define o contexto antes de formar o pedido: a resposta fica identificada por ele. */
  const perguntarDocumentoCompleto = (pergunta: string) => {
    setEscopo(ESCOPO_DOCUMENTO);
    void consultar(pergunta, undefined, ESCOPO_DOCUMENTO);
  };

  const reenviarMensagem = async (mensagemId: string, semIlegiveis = false) => {
    if (carregando) return;
    const consulta = consultasReenviaveisRef.current.get(mensagemId);
    if (consulta) {
      atualizarMensagem(mensagemId, { permiteReenvio: false, figurasIlegiveis: undefined });
      await consultar(consulta.pergunta, consulta.modelo ?? undefined, consulta.escopo, {
        mensagemId,
        preferencia: consulta.preferencia,
        semFiguras: semIlegiveis ? [...consulta.semFiguras, ...consulta.ilegiveis] : consulta.semFiguras,
      });
      return;
    }
    const execucao = execucoesReenviaveisRef.current.get(mensagemId);
    if (!execucao) return;
    atualizarMensagem(mensagemId, { permiteReenvio: false });
    const planejamento = await window.ipcAPI.ia.planejar(execucao.solicitacao);
    if (!planejamento.success || !planejamento.data) {
      setErro(obterMensagemErroIa(planejamento.error));
      return;
    }
    await executarPreparacao(execucao, planejamento.data.planoId, undefined, mensagemId);
  };

  const gerarLegendaImagem = useCallback(async (imagemId: string, modelo?: string): Promise<ResultadoFiguraIa> => {
    const laudoAtual = laudoIdRef.current;
    if (!laudoAtual) return { tipo: 'erro', mensagem: 'Abra um laudo antes de gerar a legenda.' };
    if (operacaoRef.current || operacaoLegendaRef.current) return { tipo: 'ocupada' };
    const operationId = crypto.randomUUID();
    if (modelo) modeloFiguraRef.current = modelo;
    const escolhido = modeloFiguraRef.current ?? modeloSessaoRef.current.modelo;
    operacaoLegendaRef.current = operationId;
    try {
      const resposta = await window.ipcAPI.ia.descreverImagem({
        operationId,
        laudoId: laudoAtual,
        imagemId,
        modo: 'legenda',
        ...(escolhido ? { modelo: escolhido } : {}),
      });
      if (laudoIdRef.current !== laudoAtual) return { tipo: 'erro', mensagem: 'O laudo mudou durante a geração da legenda.' };
      const texto = resposta.data?.descricao.trim().replace(/\s+/g, ' ');
      if (!resposta.success || !texto) {
        const codigo = resposta.error || 'RESPOSTA_VAZIA';
        if (codigo === 'OPERACAO_EM_ANDAMENTO') return { tipo: 'ocupada' };
        if (codigo === 'MODELO_INCOMPATIVEL') {
          const compativel = modeloComVisao(modeloSessaoRef.current.provedor);
          return {
            tipo: 'modelo_incompativel',
            modelo: compativel ? { id: compativel.id, rotulo: compativel.rotulo } : null,
            mensagem: MENSAGENS_DESCRICAO.MODELO_INCOMPATIVEL,
          };
        }
        return { tipo: 'erro', mensagem: obterMensagemErroIa(codigo) };
      }
      return resposta.data?.excedeuLimite
        ? { tipo: 'excesso', texto, limite: resposta.data.limitePalavras }
        : { tipo: 'texto', texto };
    } catch (e: unknown) {
      return { tipo: 'erro', mensagem: obterMensagemErroIa(e) };
    } finally {
      if (operacaoLegendaRef.current === operationId) operacaoLegendaRef.current = null;
    }
  }, []);

  const cancelarOperacaoEmAndamento = useCallback(async () => {
    const atual = operacaoRef.current ?? operacaoLegendaRef.current;
    if (atual) await window.ipcAPI.ia.cancelar(atual);
  }, []);

  const fechar = useCallback(() => setAberto(false), []);

  const limparConversa = () => {
    consultasReenviaveisRef.current.clear();
    setMensagens([]);
    setErro(null);
  };

  // Janela destacada: recebe o estado por revisões e devolve apenas comandos.
  const sessaoPainelRef = useRef<string | null>(null);
  const revisaoPainelRef = useRef(0);
  const ultimoEstadoPainelRef = useRef<Omit<CamposEstadoPainelIa, 'mensagens'> | null>(null);
  const mensagensPublicadasRef = useRef(new Map<string, ChatMessage>());
  const painelProntoRef = useRef(false);

  const executarComando = (comando: ComandoPainelIa) => {
    if (comando.tipo === 'executar_acao') void executarAcao(comando.acao, comando.complemento);
    else if (comando.tipo === 'enviar_pedido_livre') void consultar(comando.mensagem);
    else if (comando.tipo === 'perguntar_documento_completo') perguntarDocumentoCompleto(comando.pergunta);
    else if (comando.tipo === 'reenviar_mensagem') void reenviarMensagem(comando.mensagemId, comando.semIlegiveis);
    else if (comando.tipo === 'definir_figuras') definirFiguras(comando.incluir, comando.chaves);
    else if (comando.tipo === 'definir_qualidade_figuras') definirQualidadeFiguras(comando.manterOriginal);
    else if (comando.tipo === 'cancelar_operacao') void cancelarOperacao();
    else if (comando.tipo === 'retomar_operacao') void retomarOperacao();
    else if (comando.tipo === 'limpar_conversa') limparConversa();
    else if (comando.tipo === 'repetir_conversa') conversa.tentarNovamente();
    else if (comando.tipo === 'descrever_imagem') void descreverFigura();
    else if (comando.tipo === 'inserir_descricao') void inserirDescricao(comando.mensagemId, comando.destino, comando.texto);
    else if (comando.tipo === 'liberar_insercao') liberarInsercao(comando.mensagemId);
    else if (comando.tipo === 'remover_figura') removerFiguraIndicada();
    else if (comando.tipo === 'atualizar_rascunho') rascunhoRef.current = comando.texto;
    else if (comando.tipo === 'selecionar_escopo') {
      if (comando.indice === -1 || secoes[comando.indice]) {
        setEscopo(comando.indice === -1 ? ESCOPO_DOCUMENTO : chaveSecao(secoes, comando.indice));
        setErro(null);
      }
    } else if (comando.tipo === 'selecionar_modelo') {
      if (provedorIaSessao && listarModelosIa(provedorIaSessao).some(item => item.id === comando.modelo)) setModeloIaSessao(comando.modelo);
    } else if (comando.tipo === 'aplicar_resposta') {
      const mensagem = mensagens.find(item => item.id === comando.mensagemId);
      if (mensagem) prepararAplicacao(mensagem);
    } else if (comando.tipo === 'navegar_evidencia') void navegarParaEvidencia(comando.evidencia);
  };
  const executarComandoRef = useRef(executarComando);
  executarComandoRef.current = executarComando;

  useEffect(() => () => {
    const atual = operacaoRef.current;
    if (atual) void window.ipcAPI.ia.cancelar(atual);
    const legendaAtual = operacaoLegendaRef.current;
    if (legendaAtual) void window.ipcAPI.ia.cancelar(legendaAtual);
    window.ipcAPI.ia.painelFechar();
    sessaoPainelRef.current = null;
    painelProntoRef.current = false;
    ultimoEstadoPainelRef.current = null;
  }, [laudoId]);

  const estadoPainel: Omit<CamposEstadoPainelIa, 'mensagens'> = {
    titulo: tituloEscopo || 'Escolha o contexto da pergunta',
    carregando,
    estadoOperacao,
    erro,
    avisoLimite,
    editorDisponivel: indiceEscopo !== null,
    rotuloFigura,
    selecao,
    modoAplicacao: modoAcao ? 'substituir' : 'inserir',
    progresso,
    progressoConsulta,
    planoPendente: null,
    escopoSelecionado: indiceEscopo,
    ...(modeloIaSessao ? { modeloSelecionado: modeloIaSessao } : {}),
    ...(provedorIaSessao ? { provedorIa: provedorIaSessao } : {}),
    retomada: retomada?.retomada || null,
    escopos: opcoesEscopo,
    memoriaConsiderada,
    falhaConversa: conversa.falha,
    figurasPergunta,
  };
  const estadoPainelRef = useRef({ campos: estadoPainel, mensagens });
  estadoPainelRef.current = { campos: estadoPainel, mensagens };

  const publicarEstado = (sessionId: string, forcarSnapshot = false) => {
    if (sessionId !== sessaoPainelRef.current) return;
    const { campos, mensagens: atuais } = estadoPainelRef.current;
    const anterior = ultimoEstadoPainelRef.current;
    let atualizacao: AtualizacaoPainelIa;
    if (forcarSnapshot || !anterior) {
      revisaoPainelRef.current += 1;
      atualizacao = {
        tipo: 'snapshot',
        estado: { revisao: revisaoPainelRef.current, ...campos, mensagens: atuais.map(projetarMensagem), rascunho: rascunhoRef.current },
      };
    } else {
      const alteracoes = Object.fromEntries(
        (Object.keys(campos) as Array<keyof typeof campos>)
          .filter(campo => JSON.stringify(campos[campo]) !== JSON.stringify(anterior[campo]))
          .map(campo => [campo, campos[campo]]),
      ) as Partial<CamposEstadoPainelIa>;
      const { alteradas, removidas } = diferencaMensagens(mensagensPublicadasRef.current, atuais);
      const conversaMudou = alteradas.length > 0 || removidas.length > 0;
      if (!conversaMudou && Object.keys(alteracoes).length === 0) return;
      revisaoPainelRef.current += 1;
      atualizacao = {
        tipo: 'delta',
        revisao: revisaoPainelRef.current,
        alteracoes,
        ...(conversaMudou ? { mensagens: { alteradas: alteradas.map(projetarMensagem), removidas } } : {}),
      };
    }
    ultimoEstadoPainelRef.current = campos;
    mensagensPublicadasRef.current = new Map(atuais.map(mensagem => [mensagem.id, mensagem]));
    window.ipcAPI.ia.painelPublicar(sessionId, atualizacao);
  };
  const publicarEstadoRef = useRef(publicarEstado);
  publicarEstadoRef.current = publicarEstado;

  useEffect(() => {
    const removerPronto = window.ipcAPI.ia.onPainelPronto(sessionId => {
      painelProntoRef.current = true;
      publicarEstadoRef.current(sessionId, true);
    });
    const removerComando = window.ipcAPI.ia.onPainelComando((comando: ComandoPainelIa) => {
      if (!painelProntoRef.current) return;
      if (comando.tipo === 'solicitar_ressincronizacao') {
        if (sessaoPainelRef.current) publicarEstadoRef.current(sessaoPainelRef.current, true);
        return;
      }
      executarComandoRef.current(comando);
    });
    const removerReencaixar = window.ipcAPI.ia.onPainelReencaixar(sessionId => {
      if (sessionId !== sessaoPainelRef.current) return;
      painelProntoRef.current = false;
      setDestacado(false);
      entradaRef.current.aoExibirPainel();
      setAberto(true);
    });
    const removerFechado = window.ipcAPI.ia.onPainelFechado(sessionId => {
      if (sessionId === sessaoPainelRef.current) {
        painelProntoRef.current = false;
        setDestacado(false);
      }
    });
    return () => { removerPronto(); removerComando(); removerReencaixar(); removerFechado(); };
  }, []);

  useEffect(() => {
    if (sessaoPainelRef.current && painelProntoRef.current) publicarEstadoRef.current(sessaoPainelRef.current);
  });

  const destacar = () => {
    const sessionId = crypto.randomUUID();
    sessaoPainelRef.current = sessionId;
    revisaoPainelRef.current = 0;
    ultimoEstadoPainelRef.current = null;
    painelProntoRef.current = false;
    setAberto(false);
    setDestacado(true);
    window.ipcAPI.ia.painelAbrir(sessionId);
  };

  /** Traz a janela destacada para a frente. Retorna `false` quando o painel está encaixado. */
  const focarJanela = (): boolean => {
    if (!destacado || !sessaoPainelRef.current) return false;
    window.ipcAPI.ia.painelAbrir(sessaoPainelRef.current);
    return true;
  };

  return {
    aberto,
    destacado,
    abrir: exibir,
    fechar,
    focarJanela,
    registrarEditor,
    prepararReescritaDoMenu,
    removerFiguraIndicada,
    gerarLegendaImagem,
    cancelarOperacaoEmAndamento,
    descreverFiguraDoLaudo,
    propsPainel: {
      secaoTitulo: tituloEscopo,
      editorId: indiceEscopo === null ? '' : String(escopo),
      messages: mensagens,
      rascunho: rascunhoRef.current,
      onRascunho: (texto: string) => { rascunhoRef.current = texto; },
      memoriaConsiderada,
      onSendMessage: (pergunta: string) => void consultar(pergunta),
      onLimparConversa: limparConversa,
      falhaConversa: conversa.falha,
      onRepetirConversa: conversa.tentarNovamente,
      onExecutarAcao: (acao: AcaoIa, complemento?: string) => void executarAcao(acao, complemento),
      selecao,
      onDestacar: destacar,
      onCancelarOperacao: () => void cancelarOperacao(),
      onRetomarOperacao: () => void retomarOperacao(),
      retomada: retomada?.retomada || null,
      rotuloFigura,
      onDescreverImagens: () => void descreverFigura(),
      onInserirDescricao: (mensagemId: string, destino: DestinoDescricaoIa, texto: string) => void inserirDescricao(mensagemId, destino, texto),
      onLiberarInsercao: liberarInsercao,
      onRemoverFigura: () => removerFiguraIndicada(),
      onReenviarMensagem: (mensagemId: string, semIlegiveis?: boolean) => void reenviarMensagem(mensagemId, semIlegiveis),
      figurasPergunta,
      onDefinirFiguras: definirFiguras,
      onDefinirQualidadeFiguras: definirQualidadeFiguras,
      onNavegarEvidencia: (evidencia: BlocoContextoIa) => void navegarParaEvidencia(evidencia),
      modeloSelecionado: modeloIaSessao || undefined,
      opcoesModelo: provedorIaSessao
        ? opcoesModelosIa(provedorIaSessao)
        : [],
      onSelecionarModelo: setModeloIaSessao,
      onApplyResponse: prepararAplicacao,
      modoAplicacao: estadoPainel.modoAplicacao,
      loading: carregando,
      progresso,
      progressoConsulta,
      escopoSelecionado: indiceEscopo,
      error: erro,
      avisoLimite,
      opcoesEscopo,
      onSelecionarEscopo: selecionarEscopo,
      onPerguntarDocumentoCompleto: perguntarDocumentoCompleto,
    },
    dialogos: {
      respostaPendente,
      alterarFragmentoProposto,
      descartarResposta: () => setRespostaPendente(null),
      confirmarResposta: () => { if (respostaPendente) void aplicarRespostaPendente(respostaPendente); },
      fallbackModelo,
      descartarFallback: () => setFallbackModelo(null),
      reenviarComModeloRecomendado: () => {
        if (!fallbackModelo?.modeloRecomendado) return;
        setFallbackModelo(null);
        if (fallbackModelo.figura) {
          void descreverFigura(fallbackModelo.figura, fallbackModelo.modeloRecomendado);
          return;
        }
        setModeloIaSessao(fallbackModelo.modeloRecomendado);
        void consultar(fallbackModelo.pergunta, fallbackModelo.modeloRecomendado, fallbackModelo.escopo);
      },
    },
  };
}
