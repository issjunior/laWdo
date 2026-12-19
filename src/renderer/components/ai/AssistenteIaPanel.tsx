import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { tabelaMarkdownParaHtmlSeguro, tabelaMarkdownParaTexto } from '@/lib/ia-resposta-formatada';
import { Bot, Loader2, ExternalLink, PanelRightOpen, Trash2, X } from 'lucide-react';
import type { AcaoIa, BlocoContextoIa, FigurasPerguntaIa, ProgressoConsultaIa, ProgressoIa, RetomadaIa, SelecaoPainelIa } from '@shared/types/ia.types';
import type { DestinoDescricaoIa } from '@shared/types/ia-figuras.types';
import { BotaoConfigurarProxy } from '@/components/rede/BotaoConfigurarProxy';
import { MENSAGEM_PROXY_AUTENTICACAO } from '@shared/types/rede.types';
import type { OpcaoModeloIa } from '@shared/catalogos/modelos-ia.catalogo';
import { CompositorIa } from './CompositorIa';
import type { AcoesFigurasPergunta } from './FigurasPergunta';
import { HistoricoIa } from './HistoricoIa';
import type { AcoesMensagemIa } from './MensagemIa';
import { sugerirPergunta } from './sugestoes-pergunta';
import type { ChatMessage } from './tipos-conversa';

interface AssistenteIaPanelProps extends AcoesFigurasPergunta {
  /** Figuras do contexto escolhido; `null` quando não há nenhuma. */
  figurasPergunta?: FigurasPerguntaIa | null;
  secaoTitulo: string;
  editorId: string;
  messages: ChatMessage[];
  onSendMessage: (pergunta: string) => void;
  /** Pergunta ainda não enviada, lida só quando o painel é montado. */
  rascunho?: string;
  onRascunho?: (texto: string) => void;
  memoriaConsiderada?: number;
  onLimparConversa?: () => void;
  falhaConversa?: string | null;
  onRepetirConversa?: () => void;
  onApplyResponse: (mensagem: ChatMessage) => void;
  modoAplicacao?: 'inserir' | 'substituir';
  loading?: boolean;
  progresso?: ProgressoIa | null;
  progressoConsulta?: ProgressoConsultaIa | null;
  error?: string | null;
  avisoLimite?: { mensagem: string; tentarNovamenteEm?: number } | null;
  opcoesEscopo?: Array<{ id: number; titulo: string }>;
  escopoSelecionado?: number | null;
  onSelecionarEscopo?: (id: number) => void;
  onExecutarAcao?: (acao: AcaoIa, complemento?: string) => void;
  /** Trecho selecionado no editor; é o que a reescrita altera. */
  selecao?: SelecaoPainelIa | null;
  onDestacar?: () => void;
  onReencaixar?: () => void;
  onFechar?: () => void;
  onCancelarOperacao?: () => void;
  onRetomarOperacao?: () => void;
  retomada?: RetomadaIa | null;
  onDescreverImagens?: () => void;
  onInserirDescricao?: (mensagemId: string, destino: DestinoDescricaoIa, texto: string) => void;
  onLiberarInsercao?: (mensagemId: string) => void;
  onReenviarMensagem?: (mensagemId: string, semIlegiveis?: boolean) => void;
  /** Figura indicada no editor, como "Figura 3". Não substitui o contexto das perguntas. */
  rotuloFigura?: string | null;
  onRemoverFigura?: () => void;
  onNavegarEvidencia?: (evidencia: BlocoContextoIa) => void;
  opcoesModelo?: OpcaoModeloIa[];
  modeloSelecionado?: string;
  onSelecionarModelo?: (modelo: string) => void;
  onPerguntarDocumentoCompleto?: (pergunta: string) => void;
}

type ContextoIaResposta = {
  success: boolean;
  data?: { configurado: boolean; provedor?: 'groq' | 'gemini'; modelo?: string };
};

const copiarResposta = (texto: string) => {
  const html = tabelaMarkdownParaHtmlSeguro(texto);
  if (html) void window.ipcAPI.ia.copiarResposta(tabelaMarkdownParaTexto(texto), html);
  else void window.ipcAPI.ia.copiarResposta(texto);
};

const formatTime = (ts: number) => new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const FASES_CONSULTA: Record<ProgressoConsultaIa['fase'], string> = {
  preparando: 'Preparando...',
  analisando: 'Pensando...',
  consolidando: 'Consolidando a resposta...',
  verificando: 'Verificando a resposta...',
};

type AndamentoIaProps = Pick<AssistenteIaPanelProps,
  'loading' | 'progresso' | 'error' | 'avisoLimite' | 'retomada' | 'onRetomarOperacao' | 'falhaConversa' | 'onRepetirConversa'>;

/** Lotes, falhas e retomada ficam fora da rolagem, sempre à vista. */
function AndamentoIa({ loading, progresso, error, avisoLimite, retomada, onRetomarOperacao, falhaConversa, onRepetirConversa }: AndamentoIaProps) {
  const emLotes = loading && progresso && progresso.totalLotes > 1;
  const podeRetomar = retomada && !loading && onRetomarOperacao;
  if (!emLotes && !avisoLimite && !error && !podeRetomar && !falhaConversa) return null;

  return (
    <div className="max-h-[35%] shrink-0 space-y-2 overflow-y-auto border-t px-4 py-2">
      {emLotes && (
        <div className="flex items-start">
          <div className="min-w-56 rounded-xl rounded-bl-sm bg-muted px-4 py-3" aria-live="polite">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 size={14} className="animate-spin" />
              {progresso?.fase === 'processando'
                ? `Processando lote ${progresso.loteAtual} de ${progresso.totalLotes}`
                : 'Preparando a solicitação...'}
            </div>
            {progresso && progresso.totalLotes > 1 && (
              <div className="mt-2 space-y-1">
                <progress
                  className="h-1.5 w-full accent-primary"
                  max={progresso.totalLotes}
                  value={progresso.chamadasConcluidas}
                  aria-label={`${progresso.chamadasConcluidas} de ${progresso.totalLotes} lotes concluídos`}
                />
                <p className="text-[10px] text-muted-foreground">
                  {progresso.chamadasConcluidas} concluído(s)
                  {progresso.tentativa > 1 ? ` · tentativa corretiva ${progresso.tentativa}` : ''}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {avisoLimite && (
        <Alert variant="destructive" className="border-amber-500/60 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <AlertDescription>
            <p className="font-medium">Solicitação recusada pelo provedor.</p>
            <p>{avisoLimite.mensagem}</p>
            {avisoLimite.tentarNovamenteEm && <p className="mt-1 font-medium">Nova tentativa recomendada após: {formatTime(avisoLimite.tentarNovamenteEm)}.</p>}
          </AlertDescription>
        </Alert>
      )}

      {error && !avisoLimite && (
        <Alert variant="destructive" className="text-xs">
          <AlertDescription>{error}</AlertDescription>
          {error.startsWith(MENSAGEM_PROXY_AUTENTICACAO) && !window.location.hash.startsWith('#/painel-ia') && (
            <BotaoConfigurarProxy className="mt-2" />
          )}
        </Alert>
      )}

      {falhaConversa && (
        <Alert variant="destructive" className="text-xs">
          <AlertDescription>
            <p>{falhaConversa}</p>
            {onRepetirConversa && (
              <Button type="button" variant="outline" size="sm" className="mt-2 h-7" onClick={onRepetirConversa}>
                Tentar novamente
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {podeRetomar && (
        <Button type="button" variant="outline" className="w-full" onClick={onRetomarOperacao}>
          Continuar do lote {retomada.lotesConcluidos + 1} de {retomada.totalLotes}
        </Button>
      )}
    </div>
  );
}

export const AssistenteIaPanel: React.FC<AssistenteIaPanelProps> = (props) => {
  const {
    secaoTitulo,
    editorId,
    messages,
    onSendMessage,
    onLimparConversa,
    falhaConversa,
    onRepetirConversa,
    modoAplicacao = 'inserir',
    loading = false,
    progresso = null,
    progressoConsulta = null,
    error = null,
    avisoLimite = null,
    opcoesEscopo = [],
    escopoSelecionado = null,
    onSelecionarEscopo,
    onExecutarAcao,
    selecao = null,
    onDestacar,
    onReencaixar,
    onFechar,
    onCancelarOperacao,
    onRetomarOperacao,
    retomada = null,
    onDescreverImagens,
    rotuloFigura = null,
    onRemoverFigura,
    opcoesModelo = [],
    modeloSelecionado,
    onSelecionarModelo,
    rascunho = '',
    onRascunho,
    memoriaConsiderada = 0,
    figurasPergunta = null,
    onDefinirFiguras,
    onDefinirQualidadeFiguras,
  } = props;

  // As ações das mensagens não mudam de identidade: elas leem as propriedades mais recentes.
  const propsRef = useRef(props);
  propsRef.current = props;
  const podeReenviar = Boolean(props.onReenviarMensagem);
  const podeNavegar = Boolean(props.onNavegarEvidencia);
  const podeAmpliar = Boolean(props.onPerguntarDocumentoCompleto);
  const podeInserir = Boolean(props.onInserirDescricao);
  const podeLiberar = Boolean(props.onLiberarInsercao);
  const acoes = useMemo<AcoesMensagemIa>(() => ({
    copiar: copiarResposta,
    aplicar: mensagem => propsRef.current.onApplyResponse(mensagem),
    reenviar: podeReenviar
      ? (...pedido: [mensagemId: string, semIlegiveis?: boolean]) => propsRef.current.onReenviarMensagem?.(...pedido)
      : undefined,
    navegar: podeNavegar ? (evidencia: BlocoContextoIa) => propsRef.current.onNavegarEvidencia?.(evidencia) : undefined,
    perguntarLaudoInteiro: podeAmpliar ? pergunta => propsRef.current.onPerguntarDocumentoCompleto?.(pergunta) : undefined,
    inserirDescricao: podeInserir
      ? (mensagemId: string, destino: DestinoDescricaoIa, texto: string) => propsRef.current.onInserirDescricao?.(mensagemId, destino, texto)
      : undefined,
    liberarInsercao: podeLiberar ? mensagemId => propsRef.current.onLiberarInsercao?.(mensagemId) : undefined,
  }), [podeReenviar, podeNavegar, podeAmpliar, podeInserir, podeLiberar]);

  const [indisponivel, setIndisponivel] = useState(false);

  useEffect(() => {
    const grupoIa = window.ipcAPI.ia as { obterContexto?: () => Promise<ContextoIaResposta> } | undefined;
    const obterContexto = grupoIa?.obterContexto;
    if (typeof obterContexto !== 'function') return;

    obterContexto().then((res: ContextoIaResposta) => {
      const configurado = res.success && res.data?.configurado && res.data.provedor && res.data.modelo;
      setIndisponivel(!configurado);
    }).catch(() => setIndisponivel(true));
  }, []);

  const documento = escopoSelecionado === -1;
  const sugestao = useMemo(
    () => (editorId ? sugerirPergunta({ rotulo: secaoTitulo, documento }, messages) : null),
    [editorId, secaoTitulo, documento, messages],
  );
  const emLotes = progresso !== null && progresso.totalLotes > 1;
  const andamento = loading && !emLotes ? FASES_CONSULTA[progressoConsulta?.fase ?? 'analisando'] : null;

  return (
    <div data-diagnostico-id="painel-ia.dock" className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-muted/20">
        <header className="shrink-0 border-b bg-background px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-base font-semibold">
              <Bot className="size-4 shrink-0 text-primary" />
              <span className="truncate">Assistente IA</span>
              {indisponivel && <Badge variant="destructive" className="shrink-0 text-[10px]">Indisponível</Badge>}
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size={onReencaixar ? 'sm' : 'icon'}
                className={onReencaixar ? 'h-8 gap-1 px-2' : 'size-8'}
                onClick={onReencaixar || onDestacar}
                aria-label={onReencaixar ? 'Reencaixar Assistente IA' : 'Destacar Assistente IA'}
              >
                {onReencaixar ? <PanelRightOpen className="size-4" /> : <ExternalLink className="size-4" />}
                {onReencaixar && <span className="hidden sm:inline">Reencaixar</span>}
              </Button>
              {messages.length > 0 && onLimparConversa && (
                <Button type="button" variant="ghost" size="icon" className="size-8" onClick={onLimparConversa} disabled={loading} aria-label="Limpar conversa" title="Limpar conversa">
                  <Trash2 className="size-4" />
                </Button>
              )}
              {onFechar && (
                <Button type="button" variant="ghost" size="icon" className="size-8" onClick={onFechar}>
                  <span className="sr-only">Fechar</span>
                  <X className="size-4" />
                </Button>
              )}
            </div>
          </div>
        </header>

      <HistoricoIa
        mensagens={messages}
        acoes={acoes}
        modoAplicacao={modoAplicacao}
        loading={loading}
        semFigura={!rotuloFigura}
        andamento={andamento}
      />

      <AndamentoIa
        loading={loading}
        progresso={progresso}
        error={error}
        avisoLimite={avisoLimite}
        retomada={retomada}
        onRetomarOperacao={onRetomarOperacao}
        falhaConversa={falhaConversa}
        onRepetirConversa={onRepetirConversa}
      />

      <CompositorIa
        loading={loading}
        podeEnviar={Boolean(editorId)}
        onSendMessage={onSendMessage}
        onParar={onCancelarOperacao}
        sugestao={sugestao}
        rascunho={rascunho}
        onRascunho={onRascunho}
        memoriaConsiderada={memoriaConsiderada}
        secaoTitulo={secaoTitulo}
        opcoesEscopo={opcoesEscopo}
        escopoSelecionado={escopoSelecionado}
        onSelecionarEscopo={onSelecionarEscopo}
        selecao={selecao}
        onExecutarAcao={onExecutarAcao}
        rotuloFigura={rotuloFigura}
        onDescreverImagens={onDescreverImagens}
        onRemoverFigura={onRemoverFigura}
        opcoesModelo={opcoesModelo}
        modeloSelecionado={modeloSelecionado}
        onSelecionarModelo={onSelecionarModelo}
        figurasPergunta={figurasPergunta}
        onDefinirFiguras={onDefinirFiguras}
        onDefinirQualidadeFiguras={onDefinirQualidadeFiguras}
      />
    </div>
  );
};
