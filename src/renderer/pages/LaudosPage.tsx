import { MensagemCurta } from '@/components/ui/mensagem-curta';
import { codigoExameParaFormulario, normalizarCodigoExame } from '@shared/gdl/natureza-exame';
import { ImportarBkpLaudo } from '@/components/laudo/ImportarBkpLaudo';
import { ExportarBkpLaudoDialog } from '@/components/laudo/ExportarBkpLaudoDialog';
import { EnviarCopiaGoogleDriveDialog } from '@/components/google-drive/EnviarCopiaGoogleDriveDialog';
import { permiteEdicaoCampo } from '@/lib/politica-edicao-conteudo';
import { materializarEdicaoPontual } from '@/lib/adaptadores-conteudo-laudo';
import { useConfirmacaoConteudo } from '@/components/editor/ConfirmacaoConteudo';
import { ReiterandoBadge } from '@/components/ui/reiterando-badge';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useRegistrarAlteracoesPendentes, useSolicitarSaida } from '@/contexts/AlteracoesPendentesContext';
import { useConsultaRepsColeta } from '@/hooks/useConsultaRepsColeta';
import { obterPreferenciasAmbienteGdlEstritas } from '@/lib/gdl-ambiente';
import type { RepsMesmoCasoGdl } from '@shared/gdl/reps-mesmo-caso';
import { useAtalhoSalvarLaudo } from '@/hooks/useAtalhoSalvarLaudo';
import { useEsperaSenha } from '@/hooks/useEsperaSenha';
import { avaliarPendenciasCroqui, useCroquiLaudo } from '@/hooks/useCroquiLaudo';
import type { CroquiPendente } from '@/components/croqui/PendenciasCroqui';
import type { ParteApresentacaoLaudo } from '@shared/configuracoes/apresentacao-laudo';
import { permiteCroqui } from '@shared/croqui/catalogo';
import { useBuscaTextoLaudo } from '@/hooks/useBuscaTextoLaudo';
import { BarraBuscaLaudo } from '@/components/laudo/editor/BarraBuscaLaudo';
import { filtrarLaudosPorAba, obterAbaInicialLaudos, type AbaLaudos } from '@/lib/filtros-listas-laudos-reps';
import { aplicarReferenciasColetaB601, atualizarReferenciasEditorColetaB601, sincronizarCacheColetaB601 } from '@/lib/b601-coleta';
import { MENSAGEM_FALHA_CONSULTA_GDL, possuiTabelaColetaB601 } from '@/lib/consulta-reps-coleta';
import { criarCopiaVisualizacaoPlaceholders } from '@/lib/apresentacao-placeholders';
import {
  useGerenciadorAlteracoesLaudo,
  type OrigemAlteracaoLaudo,
} from '@/hooks/useGerenciadorAlteracoesLaudo';
import type { Editor as TinyMceEditorInstance } from 'tinymce';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LimiteCroqui } from '@/components/croqui/LimiteCroqui';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Edit, ChevronDown, Eye, FileText, Trash2, Send, ShieldAlert, Lock, CheckCircle, RotateCcw, Clock, Wand2, Download, CircleAlert, RefreshCw, Loader2, Upload } from 'lucide-react';
import { lerUsuarioSessao } from '@/lib/usuario-sessao';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { DefinicaoColunaTabela } from '@/components/data-table/data-table-features';
import { DataTable } from '@/components/data-table/data-table';
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header';
import {
  criarChaveMontagemEditor,
  TinyMceEditor,
  type BlocoCondicionalSelecionado,
  type CampoReservadoSelecionado,
} from '@/components/editor/TinyMceEditor';
import { AssistenteIaPanel } from '@/components/ai/AssistenteIaPanel';
import { PainelIaErrorBoundary } from '@/components/ai/PainelIaErrorBoundary';
import {
  BarraEditorLaudo,
  CabecalhoEditorLaudo,
  obterClasseBadgeStatusLaudo,
  RodapeEditorLaudo,
} from '@/components/laudo/editor/ControlesEditorLaudo';
import { IndicePlaceholdersDialog } from '@/components/laudo/IndicePlaceholdersDialog';
import { AtalhosLaudoDialog } from '@/components/laudo/AtalhosLaudoDialog';
import { extrairIndicePlaceholders, type ItemIndicePlaceholder } from '@/lib/indice-placeholders';
import { obterContextoCampoLaudo, type ContextoCampoLaudo } from '@/lib/contexto-campo-laudo';
import { removerFormatacaoPlaceholders, cn, converterPlaceholdersTextuais } from '@/lib/utils';
import { obterClasseAbaStatusLocal, obterClasseIndicadorStatusLocal } from '@/lib/status-visual';
import { normalizarHtmlCampo, obterHtmlCampo, preencherCampoReservado, restaurarCampoReservado } from '@/lib/campos-reservados';
import { EditorCampoLaudo } from '@/components/laudo/EditorCampoLaudo';
import { medirOperacaoEditorLaudo } from '@/lib/desempenho-editor-laudo';
import { prepararInicializacaoEditorLaudo, lerConteudoAtualEditorLaudo, sincronizacaoEditorLaudoPendente } from '@/lib/sincronizacao-editor-laudo';
import { normalizarConteudoComparavel } from '@/lib/conteudo-comparavel-laudo';
import { capturaProblemaLaudoAtiva, registrarDiagnosticoEditorLaudo } from '@/lib/diagnostico-editor-laudo';
import type { SolicitacaoIdentificacaoProjetilB601 } from '@/lib/b601-campos-projetil';
import { aplicarAjustePar, atualizarNumeroFigura, centralizarFigurasSozinhasHtml, corrigirMolduraVaziaLocalNecropsia, extrairDescricaoFigura, legendaFiguraAusente, observarEstruturaFiguras, renumerarFigurasNasSecoes, renumerarFigurasNosEditores, restaurarLegendaFigura } from '@/lib/figuras';
import { ajusteVisualParFigurasValido, alturaParFigurasValida, type AjusteVisualParFiguras } from '@shared/figura/enquadramento';
import { ehImagemLaudoPainel as isImagemLaudo } from '@shared/figura/painel';
import type { ResultadoAtualizacaoFiguras, ResultadoExclusaoArquivoImagem, ResultadoInsercaoFiguras, ResultadoOperacaoPainelFiguras } from '@shared/types/imagem-laudo.types';
import type { ControlesFiguraLaudo } from '@/features/figuras/barra-figura';
import type { AcaoReorganizacaoFiguras } from '@/features/figuras/documento';
import type { PedidoFiguraPainel } from '@/features/figuras/tipos';
import { VisualizadorFiguras } from '@/components/laudo/VisualizadorFiguras';
import type { ResultadoFiguraIa } from '@shared/types/ia-figuras.types';
import type { LaudoConteudo, LaudoResumoLista } from '@shared/types/laudo.types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { IlustracoesPanel, type ImagemLaudo } from '@/components/laudo/IlustracoesPanel';
import {
  PainelLateralRedimensionavel,
  type PainelLateralAtivo,
} from '@/components/laudo/PainelLateralRedimensionavel';
import { useSidebar } from '@/components/ui/sidebar';
import { RepTimelineDialog } from '@/components/timeline/RepTimelineDialog';
import { AtualizarRepGdlDialog } from '@/components/rep/AtualizarRepGdlDialog';
import { PlaceholderContextMenu } from '@/components/editor/PlaceholderContextMenu';
import { CorretorOrtograficoDialog } from '@/components/laudo/CorretorOrtograficoDialog';
import { CHAVES_REFERENCIAVEIS, criarConsultaPlaceholder } from '@shared/placeholders/registro';
import { EXAM_MENU_REGISTRY, EXAM_TOGGLES } from '@/components/rep/exam-fields/index';
import type { ExamToggle } from '@/components/rep/exam-fields/index';
import type { MenuSection } from '@/components/rep/exam-fields/types';
import { reindexarFiguras } from '@/lib/figuras';
import { conferirNumeracaoTabelasEditores, renumerarTabelasHtml } from '@/lib/numeracao-tabelas';
import {
  getClasseSecaoEstrutural,
  normalizarTituloSecao,
  parsearSecoesEstruturais,
  reconstruirHtmlEstrutural,
  reindexarHtmlEstrutural,
  type SecaoEstruturalLaudo,
} from '@/lib/estrutura-laudo';
import { getMargens } from '@/lib/margens';
import { descreverPlaceholderPendente } from '@shared/placeholders/pendente';
import {
  aplicarVisualizacaoPlaceholder,
  aplicarVisualizacaoPlaceholders,
  agendarVisualizacaoPlaceholders,
  restaurarVisualizacaoAposSalvar,
  type ModoVisualizacaoPlaceholders,
} from '@/lib/apresentacao-placeholders';
import { buildPdfHeaderConfig, ErroCabecalhoPdf, montarCabecalhoPrimeiraPagina } from '@/lib/pdf-header';
import { criarSessaoPlaceholders, type SessaoPlaceholders } from '@/lib/placeholders/sessao';
import { mensagemFalhaPdf, validarFalhaPdf } from '@/lib/falha-pdf';
import type { FalhaPdf } from '@shared/types/pdf.types';
import {
  construirMapaPlaceholdersResolvidos,
  limparIndicadoresCondicionais,
  type MapaPlaceholdersResolvidos,
  type ExportacaoContext,
} from '@/lib/exportacao-placeholders';
import { IndicadoresSecao } from '@/components/ui/indicadores-secao';
import { criarIndicadoresSecaoHtml } from '@/lib/indicadores-secao';
import { calcularNumeracaoSecoes } from '@shared/utils/numeracao-secoes';
import { ocultarTitulosSecoesNaSaida } from '@/lib/titulos-secoes-laudo';
import { parseHtmlParaEstrutura } from '@/lib/exportacao-parser';
import { useAssistenteIaLaudo } from '@/features/ia/useAssistenteIaLaudo';
import { DialogosAssistenteIa } from '@/features/ia/DialogosAssistenteIa';
import { obterMascaramentoIa } from '@/features/ia/mensagens-ia';
import { escaparHtml } from '@shared/placeholders/escape';
import { chaveSecao } from '@/lib/identidade-secao';
import {
  identificarPendenciasConclusaoLaudo,
  possuiPendenciasConclusaoLaudo,
  type PendenciasConclusaoLaudo,
} from '@/lib/pendencias-conclusao-laudo';
import { toast } from 'sonner';
import { obterNomeArquivoLaudo } from '@shared/utils/nomes-documentos-rep';
import { atualizarOrigemImagemFigura, criarFigurasLaudoHtml, prepararIdentidadesFigurasHtml, type FiguraInserida } from '@/features/figuras/documento';
import { extrairFigurasDoHtml } from '@/features/figuras/extracao';
import { useControleFigurasLaudo } from '@/features/figuras/useControleFigurasLaudo';
import { executarExclusaoGuiadaImagem } from '@/features/figuras/exclusao-guiada-imagem';
import { ErroPreparacaoImagemPdf, resolverImagensImpressaoLaudo } from '@/lib/imagens-impressao-laudo';
import { conteudoHtmlEhVazio, removerIlustracoesVazias } from '@/lib/ilustracoes-secoes';

interface Placeholder {
  id: string;
  chave: string;
  valor: string;
  descricao: string;
  categoria_id: string;
}

function encerrarEdicaoBlocosCondicionais(html: string): string {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  documento.querySelectorAll<HTMLElement>('.cond-bloco[data-cond-bloco]').forEach(bloco => {
    bloco.removeAttribute('data-cond-em-edicao');
    bloco.removeAttribute('contenteditable');
  });
  return documento.body.innerHTML;
}

interface Categoria {
  id: string;
  label: string;
  icone: string;
  cor: string;
}

// ... (seções de interfaces mantidas)

function formatarData(iso: string | undefined): string {
  if (!iso) return '-';
  try {
    const data = new Date(iso.includes('T') ? iso : iso + 'T00:00:00');
    if (isNaN(data.getTime())) return iso;
    return data.toLocaleDateString('pt-BR');
  } catch {
    return iso;
  }
}

type TinymceWindow = Window & {
  tinymce?: {
    get: (id?: string) => TinyMceEditorInstance | null;
    activeEditor?: TinyMceEditorInstance | null;
  };
};

type WindowComIntersectionObserver = Window & {
  IntersectionObserver: typeof IntersectionObserver;
};

// Um editor em montagem já consta no TinyMCE, mas ler o seu conteúdo derruba a página.
const obterEditorTinyMce = (editorId: string): TinyMceEditorInstance | null => {
  const editor = (window as TinymceWindow).tinymce?.get(editorId);
  return editor?.initialized ? editor : null;
};

const lerHtmlAtualEditor = (editorId: string, alternativa: string): string => {
  const editor = obterEditorTinyMce(editorId);
  return editor ? lerConteudoAtualEditorLaudo(editor) : alternativa;
};

const isTinyMceEditor = (editor: TinyMceEditorInstance | null | undefined): editor is TinyMceEditorInstance => (
  editor != null
);

const obterMensagemErro = (erro: unknown, fallback: string): string => (
  erro instanceof Error && erro.message ? erro.message : fallback
);

const isRecord = (valor: unknown): valor is Record<string, unknown> => (
  typeof valor === 'object' && valor !== null
);

const isString = (valor: unknown): valor is string => typeof valor === 'string';

const isBoolean = (valor: unknown): valor is boolean => typeof valor === 'boolean';

const isImagemLaudoArray = (valor: unknown): valor is ImagemLaudo[] => Array.isArray(valor) && valor.every(isImagemLaudo);

const isLaudoConteudo = (valor: unknown): valor is LaudoConteudo => (
  isRecord(valor) && isString(valor.id) && isString(valor.conteudo)
  && (valor.apresentacao_json === undefined || valor.apresentacao_json === null || isString(valor.apresentacao_json))
);

const PendenciasCroqui = React.lazy(() => import('@/components/croqui/PendenciasCroqui').then(modulo => ({ default: modulo.PendenciasCroqui })));
const CroquiLaudoDialog = React.lazy(() => import('@/components/croqui/CroquiLaudoDialog').then(modulo => ({ default: modulo.CroquiLaudoDialog })));
const ApresentacaoLaudoDialog = React.lazy(() => import('@/components/cabecalho/ApresentacaoLaudoDialog').then(modulo => ({ default: modulo.ApresentacaoLaudoDialog })));
const FerramentaProjeteis = React.lazy(() => import('@/components/projeteis/FerramentaProjeteis').then(modulo => ({ default: modulo.FerramentaProjeteis })));

async function buscarConteudoLaudo(id: string): Promise<LaudoConteudo> {
  const resposta = await window.ipcAPI.laudo.findById(id);
  if (!resposta.success || !isLaudoConteudo(resposta.data) || resposta.data.id !== id) {
    throw new Error(resposta.error || 'Não foi possível carregar o conteúdo do laudo.');
  }
  return resposta.data;
}

/** Placeholders de um laudo salvo, sem depender de ele estar aberto no editor. */
async function montarSessaoPlaceholdersDaRep(
  repData: ExportacaoContext['repData'] & { solicitante_id?: string | null; tipo_exame_id?: string | null },
  placeholdersPersonalizados: ExportacaoContext['placeholdersPersonalizados'],
  operacao: string,
): Promise<SessaoPlaceholders> {
  let solicitanteNome = '';
  let tipoExameNome = '';
  let tipoExameCodigo = '';
  if (repData.solicitante_id) {
    try {
      const rSol = await window.ipcAPI.solicitante.findById(repData.solicitante_id);
      if (rSol.success && rSol.data) solicitanteNome = rSol.data.nome || '';
    } catch (erro) {
      window.ipcAPI.logWarning('laudo', `Solicitante indisponível em ${operacao}: ${obterMensagemErro(erro, 'erro inesperado')}`);
    }
  }
  if (repData.tipo_exame_id) {
    try {
      const rTipo = await window.ipcAPI.tipoExame.findById(repData.tipo_exame_id);
      if (rTipo.success && rTipo.data) {
        tipoExameNome = rTipo.data.nome || '';
        tipoExameCodigo = rTipo.data.codigo || '';
      }
    } catch (erro) {
      window.ipcAPI.logWarning('laudo', `Tipo de exame indisponível em ${operacao}: ${obterMensagemErro(erro, 'erro inesperado')}`);
    }
  }

  const margensTabelas = await getMargens();
  const preferenciasGdl = await obterPreferenciasAmbienteGdlEstritas().catch(() => null);
  return criarSessaoPlaceholders({
    larguraUtilTabelasCm: 21 - margensTabelas.left - margensTabelas.right,
    ambienteGdl: preferenciasGdl?.ambiente ?? null,
    repData,
    solicitanteNome,
    tipoExameNome,
    tipoExameCodigo,
    placeholdersPersonalizados,
  });
}

type LaudoItem = LaudoResumoLista;
type LaudoEditando = LaudoResumoLista & Pick<LaudoConteudo, 'apresentacao_json'>;

interface AtualizacaoStatusPendente {
  laudo: LaudoItem;
  novoStatus: string;
  pendencias: PendenciasConclusaoLaudo;
  croquis: CroquiPendente[];
}

type SecaoEditor = SecaoEstruturalLaudo;

async function converterBlobImagemParaDataUri(url: string): Promise<string> {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error('Não foi possível ler a imagem inserida.');
  const arquivo = await resposta.blob();
  return new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => typeof leitor.result === 'string' ? resolve(leitor.result) : reject(new Error('Imagem inválida.'));
    leitor.onerror = () => reject(new Error('Não foi possível ler a imagem inserida.'));
    leitor.readAsDataURL(arquivo);
  });
}

type BookmarkTinyMce = ReturnType<TinyMceEditorInstance['selection']['getBookmark']>;

export const LaudosPage: React.FC = () => {
  const { confirmar: confirmarConteudo, dialogo: dialogoConteudo } = useConfirmacaoConteudo();
  const navigate = useNavigate();
  const location = useLocation();
  const { setTemporariamenteRecolhida } = useSidebar();
  const [laudos, setLaudos] = useState<LaudoItem[]>([]);
  const [laudoParaEnviarDrive, setLaudoParaEnviarDrive] = useState<LaudoItem | null>(null);
  const filtroDashboard = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const laudosFiltradosDashboard = useMemo(() => {
    const status = filtroDashboard.get('status');
    const prioridade = filtroDashboard.get('prioridade');
    if (status) return laudos.filter(laudo => laudo.status === status);
    if (prioridade === 'aguardando-entrega') return laudos.filter(laudo => laudo.status === 'Concluído' && !laudo.data_entrega);
    if (prioridade === 'sem-alteracao') {
      const limite = new Date(); limite.setDate(limite.getDate() - 7);
      return laudos.filter(laudo => laudo.status === 'Em andamento' && Boolean(laudo.updated_at) && new Date(laudo.updated_at ?? '') <= limite);
    }
    return laudos;
  }, [filtroDashboard, laudos]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState<LaudoEditando | null>(null);
  const [abrindoLaudoId, setAbrindoLaudoId] = useState<string | null>(null);
  const [repIdParaAtualizarGdl, setRepIdParaAtualizarGdl] = useState<string | null>(null);
  const [secoes, setSecoes] = useState<SecaoEditor[]>([]);
  const [secoesColapsadas, setSecoesColapsadas] = useState<Record<number, boolean>>({});
  const [secoesMontadas, setSecoesMontadas] = useState<Set<number>>(() => new Set());
  const [editorMode, setEditorMode] = useState<'multi' | 'single'>('single');
  const consultaColetaManualRef = useRef(false);
  const aberturaLaudoRef = useRef(0);
  useEffect(() => () => { aberturaLaudoRef.current += 1; }, []);
  const secoesAtuaisRef = useRef(secoes);
  const editorModeAtualRef = useRef(editorMode);
  const laudoAtualRef = useRef(editando?.id);
  secoesAtuaisRef.current = secoes;
  editorModeAtualRef.current = editorMode;
  laudoAtualRef.current = editando?.id;
  const [singleEditorHtml, setSingleEditorHtml] = useState('');
  const [remocaoGuiadaEmAndamento, setRemocaoGuiadaEmAndamento] = useState(false);
  const remocaoGuiadaEmAndamentoRef = useRef(false);
  const singleHtmlAtualRef = useRef(singleEditorHtml);
  singleHtmlAtualRef.current = singleEditorHtml;
  const [versaoMontagemEditor, setVersaoMontagemEditor] = useState(0);
  const {
    estadoSalvamento,
    inicializando,
    alteracoesPendentes,
    salvando,
    iniciarSessao,
    concluirInicializacao,
    encerrarSessao,
    registrarAlteracao,
    revisaoAlteracoes,
    atualizarConteudo,
    iniciarSalvamento,
    concluirSalvamento,
    falharSalvamento,
    obterSessao,
    sessaoAtual,
    estaSalvando,
    temAlteracaoPendente,
  } = useGerenciadorAlteracoesLaudo(() => ({ montagem: versaoMontagemEditor, modo: editorMode }));
  const sessaoEditor = obterSessao();
  const editoresFigurasAlteradosRef = useRef(new Set<string>());
  const { extrairFigurasDoEditor, obterAlvoFigura, obterImagensProtegidas, obterFigurasDevolvidas, consumirFigurasDevolvidas, inserirFiguraNaSelecao, inserirFigurasDocumentoUnico, inserirFigurasEmEditor, substituirFigura, atualizarLegendaFigura, conferirLegendaFigura, ajustarParFigura: ajustarParNoControle, reorganizarFigura: reorganizarNoControle, removerFiguraDocumentoUnico, removerFiguraSecao, iniciarProcessamentoImagem, haOperacoesPendentes, executarOperacaoFigura } = useControleFigurasLaudo({ editorMode, singleEditorHtml, secoes, secoesAtuaisRef, sessaoEditor, obterSessao, sessaoAtual, obterEditor: obterEditorTinyMce, editoresFigurasAlteradosRef });
  const registrarEventoPagina = useCallback((evento: 'visualizacao_aplicada' | 'tabelas_corrigidas' | 'editor_pronto', dados: { ocultosAtual?: number; previasAtual?: number; atualTamanho?: number } = {}) => {
    registrarDiagnosticoEditorLaudo({ evento, sessao: obterSessao(), montagem: versaoMontagemEditor, modo: editorMode, origem: 'automatica', ...dados });
  }, [editorMode, obterSessao, versaoMontagemEditor]);
  const solicitarSaida = useSolicitarSaida();
  useRegistrarAlteracoesPendentes('editor-laudo', {
    pendente: Boolean(editando) && alteracoesPendentes,
    salvando: Boolean(editando) && salvando,
    verificar: () => Boolean(editando) && (estaSalvando() || (temAlteracaoPendente() && atualizarConteudo(obterConteudoComparavelRef.current(), 'voltar'))),
    salvar: () => handleSalvar(),
    erro: () => error,
  });
  const [error, setError] = useState<string | null>(null);
  const [erroPdf, setErroPdf] = useState<{ mensagem: string; repetir: () => void } | null>(null);
  /** Falha de ação iniciada em uma linha: o alerta fica no topo da lista, que pode estar fora da vista. */
  const informarErroLista = useCallback((mensagem: string) => {
    setError(mensagem);
    toast.error(mensagem);
  }, []);
  const mostrarFalhaPdf = useCallback((valor: unknown, repetir: () => void, mensagemSalvamento?: string) => {
    if (!validarFalhaPdf(valor) && mensagemSalvamento?.trim()) {
      setErroPdf({ mensagem: mensagemSalvamento, repetir });
      return;
    }
    const falha: FalhaPdf = validarFalhaPdf(valor)
      ? valor
      : { codigo: 'FALHA_PDF', etapa: 'impressao', tentarNovamente: true };
    setErroPdf({ mensagem: `${mensagemFalhaPdf(falha)} Código de suporte: ${falha.codigo}.`, repetir });
  }, []);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState('');
  const [nomeArquivoPreview, setNomeArquivoPreview] = useState('laudo.pdf');
  const [carregandoPreview, setCarregandoPreview] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [exportarBkpAberto, setExportarBkpAberto] = useState(false);
  const [libreOfficeDisponivel, setLibreOfficeDisponivel] = useState<boolean | null>(null);
  const [listaPreviewOpen, setListaPreviewOpen] = useState(false);
  const [numeroRepListaPreview, setNumeroRepListaPreview] = useState('');
  const [listaPreviewBlobUrl, setListaPreviewBlobUrl] = useState('');
  const [nomeArquivoListaPreview, setNomeArquivoListaPreview] = useState('laudo.pdf');
  const [listaPreviewLoading, setListaPreviewLoading] = useState(false);
  const [placeholders, setPlaceholders] = useState<Placeholder[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);

  const reconciliacaoImagensRef = useRef<Promise<void> | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [atualizacaoStatusPendente, setAtualizacaoStatusPendente] = useState<AtualizacaoStatusPendente | null>(null);
  const [laudoParaExcluir, setLaudoParaExcluir] = useState<LaudoItem | null>(null);
  const [senhaExclusao, setSenhaExclusao] = useState('');
  const [senhaExclusaoErro, setSenhaExclusaoErro] = useState('');
  const [erroExclusao, setErroExclusao] = useState<string | null>(null);
  const [verificandoSenhaExclusao, setVerificandoSenhaExclusao] = useState(false);
  const { emEspera: emEsperaSenha, textoEspera: textoEsperaSenha, iniciarEspera: iniciarEsperaSenha } = useEsperaSenha();
  const [passoExclusao, setPassoExclusao] = useState<'confirmar' | 'senha'>('confirmar');
  const [iluminacoesPanelOpen, setIlustracoesPanelOpen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [panelPoppedOut, setPanelPoppedOut] = useState(false);
  const [acaoFiguraSolicitada, setAcaoFiguraSolicitada] = useState<PedidoFiguraPainel | null>(null);
  const [figuraAmpliadaId, setFiguraAmpliadaId] = useState<string | null>(null);
  const [insercaoNoCursorSolicitada, setInsercaoNoCursorSolicitada] = useState<number | null>(null);
  const alvoInsercaoFiguraRef = useRef<{ editor: TinyMceEditorInstance; bookmark: BookmarkTinyMce } | null>(null);
  const [dialogoCampoReservadoAberto, setDialogoCampoReservadoAberto] = useState(false);
  const [contextoCampoReservado, setContextoCampoReservado] = useState<ContextoCampoLaudo | null>(null);
  const [valorInicialCampoReservado, setValorInicialCampoReservado] = useState('');
  const rascunhoCampoReservadoRef = useRef('');
  const [erroCampoReservado, setErroCampoReservado] = useState<string | null>(null);
  const campoReservadoSelecionadoRef = useRef<CampoReservadoSelecionado | null>(null);
  const rascunhoRecuoCampoReservadoRef = useRef<string | null>(null);

  const [timelineOpen, setTimelineOpen] = useState(false);
  const [timelineLaudo, setTimelineLaudo] = useState<LaudoItem | null>(null);

  const [exameMenuStructure, setExameMenuStructure] = useState<MenuSection[] | undefined>(undefined);
  const [exameCamposEspecificos, setExameCamposEspecificos] = useState<Record<string, unknown> | undefined>(undefined);
  const [categoriaExameId, setCategoriaExameId] = useState<string>('');
  const [modoVisualizacaoPlaceholders, setModoVisualizacaoPlaceholders] = useState<ModoVisualizacaoPlaceholders>('dados');
  const [mapaPlaceholdersResolvidos, setMapaPlaceholdersResolvidos] = useState<MapaPlaceholdersResolvidos>({});
  const [indicePlaceholdersOpen, setIndicePlaceholdersOpen] = useState(false);
  const [consultaProjeteis, setConsultaProjeteis] = useState<{
    laudoId: string;
    aberto: boolean;
    preenchimento?: { id: number; medidas: SolicitacaoIdentificacaoProjetilB601['medidas'] };
  } | null>(null);
  const botaoProjeteisRef = useRef<HTMLElement | null>(null);
  const restaurarFocoProjeteisRef = useRef<(() => void) | null>(null);
  const sequenciaPreenchimentoProjeteisRef = useRef(0);
  const projeteisAberto = consultaProjeteis?.laudoId === editando?.id && consultaProjeteis?.aberto === true;
  const permiteConsultarProjeteis = normalizarCodigoExame(editando?.tipo_exame_codigo ?? '').startsWith('B');
  const solicitarIdentificacaoProjetil = useCallback((solicitacao: SolicitacaoIdentificacaoProjetilB601) => {
    if (!editando) return;
    restaurarFocoProjeteisRef.current = solicitacao.restaurarFoco;
    sequenciaPreenchimentoProjeteisRef.current += 1;
    setConsultaProjeteis({
      laudoId: editando.id,
      aberto: true,
      preenchimento: { id: sequenciaPreenchimentoProjeteisRef.current, medidas: solicitacao.medidas },
    });
  }, [editando]);
  const [atalhosLaudoAberto, setAtalhosLaudoAberto] = useState(false);
  const [corretorAberto, definirCorretorAberto] = useState(false);
  const [itensIndicePlaceholders, setItensIndicePlaceholders] = useState<ItemIndicePlaceholder[]>([]);
  const avisosFalhaPlaceholdersRef = useRef<Set<string>>(new Set());
  const exameToggles = useMemo<ExamToggle[] | undefined>(() => {
    if (!editando?.tipo_exame_codigo) return undefined;
    const codigo = codigoExameParaFormulario(editando.tipo_exame_codigo);
    const allToggles = EXAM_TOGGLES[codigo];
    if (!allToggles) return undefined;
    if (codigo === 'B-601') return allToggles;

    // Sem dados da REP ainda, mostra todos (evita flicker enquanto carrega)
    if (!exameCamposEspecificos) return allToggles;

    // exameCamposEspecificos já é o objeto b602 (extraído em handleEditar via parsed.b602)
    const b602 = exameCamposEspecificos as Record<string, unknown>;

    /** Retorna true se o toggle está 'on' na REP (explícito ou implícito por array de dados) */
    const isToggleOn = (toggleId: string): boolean => {
      // Remove prefixo 'b602_' do ID para casar com a chave no JSON armazenado
      // Ex: 'b602_armas_toggle' → 'armas_toggle'  /  'b602_cartuchos_toggle' → 'cartuchos_toggle'
      const storedKey = toggleId.replace(/^b602_/, '');

      // Toggle explícito: valor 'on'/'off' armazenado diretamente
      if (b602[storedKey] === 'on') return true;

      // Toggle implícito: array de dados correspondente existe e tem itens
      // Ex: 'cartuchos_toggle' → 'cartuchos' (array com os itens cadastrados)
      const arrayKey = storedKey.replace('_toggle', '');
      const arr = b602[arrayKey];
      return Array.isArray(arr) && arr.length > 0;
    };

    return allToggles
      .filter(toggle => {
        const selfOn = isToggleOn(toggle.id);
        if (toggle.subToggles) {
          const activeSubs = toggle.subToggles.filter(sub => isToggleOn(sub.id));
          return selfOn || activeSubs.length > 0;
        }
        return selfOn;
      })
      .map(toggle => {
        if (toggle.subToggles) {
          const activeSubs = toggle.subToggles.filter(sub => isToggleOn(sub.id));
          return { ...toggle, subToggles: activeSubs.length > 0 ? activeSubs : undefined };
        }
        return toggle;
      });
  }, [editando?.tipo_exame_codigo, exameCamposEspecificos]);

  const [syncEnabled, setSyncEnabled] = useState(true);
  const [figuraAtivaId, setFiguraAtivaId] = useState<string | null>(null);
  const [figuraAtivaOcorrenciaId, setFiguraAtivaOcorrenciaId] = useState<string | null>(null);
  const [legendaIaBloqueada, setLegendaIaBloqueada] = useState(false);

  useEffect(() => {
    let ativo = true;
    void obterMascaramentoIa()
      .then(bloqueada => { if (ativo) setLegendaIaBloqueada(bloqueada); })
      .catch((error: unknown) => console.error('Falha ao consultar a privacidade da IA', error));
    return () => { ativo = false; };
  }, [editando?.id, iluminacoesPanelOpen]);

  const [ilustracoesKey, setIlustracoesKey] = useState(0);
  const [ilustracoesRemounting, setIlustracoesRemounting] = useState(false);
  const remountScheduledRef = useRef(false);
  const scrollRestoreRef = useRef<number | null>(null);

  // --- Filtro por abas ---
  const [tabFiltro, setTabFiltro] = useState<AbaLaudos>(() => obterAbaInicialLaudos(location.search));
  useEffect(() => { setTabFiltro(obterAbaInicialLaudos(location.search)); }, [location.search]);

  const contagem = useMemo(() => ({
    todos: laudosFiltradosDashboard.length,
    em_andamento: laudosFiltradosDashboard.filter(l => l.status === 'Em andamento').length,
    concluidos: laudosFiltradosDashboard.filter(l => l.status === 'Concluído').length,
    entregues: laudosFiltradosDashboard.filter(l => l.status === 'Entregue').length,
  }), [laudosFiltradosDashboard]);

  const laudosFiltrados = useMemo(() => filtrarLaudosPorAba(laudosFiltradosDashboard, tabFiltro), [laudosFiltradosDashboard, tabFiltro]);

  const tituloTab: Record<string, string> = {
    todos: 'Todos os Laudos',
    em_andamento: 'Laudos em Andamento',
    concluidos: 'Laudos Concluídos',
    entregues: 'Laudos Entregues',
  };

  const pillVariant = (value: string) => {
    const isActive = tabFiltro === value;
    const base = 'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 h-auto';
    if (!isActive) return cn(
      base,
      'bg-transparent border border-border/60 text-muted-foreground hover:bg-muted hover:text-foreground',
      // Neutraliza o data-[state=active] do Radix/shadcn que daria bg-background num frame ínfimo
      'data-[state=active]:bg-transparent data-[state=active]:border-border/60 data-[state=active]:text-muted-foreground data-[state=active]:shadow-none'
    );
    const statusPorAba: Record<string, string> = {
      em_andamento: 'Em andamento',
      concluidos: 'Concluído',
      entregues: 'Entregue',
    };
    return cn(base, obterClasseAbaStatusLocal(statusPorAba[value] ?? ''), 'shadow-sm data-[state=active]:shadow-sm');
  };

  const dotClasses = (value: string) => {
    const isActive = tabFiltro === value;
    const size = 'w-2.5 h-2.5 rounded-full shrink-0';
    if (isActive) return cn(size, 'bg-white/90');
    const statusPorAba: Record<string, string> = {
      em_andamento: 'Em andamento',
      concluidos: 'Concluído',
      entregues: 'Entregue',
    };
    return cn(size, obterClasseIndicadorStatusLocal(statusPorAba[value] ?? ''));
  };

  const badgePill = (value: string) => {
    const isActive = tabFiltro === value;
    if (isActive) return 'bg-white/20 text-white text-xs px-1.5 py-0.5 rounded-full font-semibold tabular-nums leading-tight';
    return 'bg-muted text-muted-foreground text-xs px-1.5 py-0.5 rounded-full font-semibold tabular-nums leading-tight';
  };

  const placeholderChaves = useMemo(
    () => Array.from(new Set([
      ...CHAVES_REFERENCIAVEIS,
      ...placeholders.map(p => p.chave),
    ])),
    [placeholders],
  );

  const buildSingleHtmlFromSecoes = useCallback((secoesFonte: SecaoEditor[]) => {
    if (secoesFonte.length === 0) return '';
    const numeracoes = calcularNumeracaoSecoes(secoesFonte);
    const ids = new Set(secoesFonte.flatMap(secao => secao.id ? [secao.id] : []));
    const filhosPorPai = new Map<string, Array<{ secao: SecaoEditor; indice: number }>>();

    secoesFonte.forEach((secao, indice) => {
      if (!secao.parentId || !ids.has(secao.parentId)) return;
      const filhos = filhosPorPai.get(secao.parentId) || [];
      filhos.push({ secao, indice });
      filhosPorPai.set(secao.parentId, filhos);
    });

    const montarSecao = (sec: SecaoEditor, index: number): string => {
        const tituloBase = normalizarTituloSecao(sec.titulo || `Seção ${index + 1}`);
        const titulo = [numeracoes[index], tituloBase].filter(Boolean).join(' ');
        const conteudoOriginal = sec.conteudo?.trim() || '';
        const filhas = sec.id ? filhosPorPai.get(sec.id) || [] : [];
        const aninhada = Boolean(sec.parentId && ids.has(sec.parentId));
        const conteudoEhVazio = conteudoHtmlEhVazio(conteudoOriginal);
        const conteudo = conteudoEhVazio && filhas.length > 0
          ? ''
          : conteudoOriginal || '<p>&nbsp;</p>';
        const subsecoes = filhas.length > 0
          ? `<div data-laudo-subsecoes="true" style="margin:4px 8px 12px;padding:0 4px;">${filhas.map(filha => montarSecao(filha.secao, filha.indice)).join('\n')}</div>`
          : '';
        const estiloSecao = aninhada
          ? 'margin:0 0 10px;border:0;border-radius:6px;overflow:hidden;'
          : 'margin-bottom:16px;border:1px solid rgba(128,128,128,0.2);border-radius:8px;overflow:hidden;';
        const estiloCabecalho = aninhada
          ? 'background:rgba(128,128,128,0.06);padding:7px 10px;border-left:3px solid rgba(128,128,128,0.35);border-bottom:1px solid rgba(128,128,128,0.16);font-weight:600;color:inherit;'
          : 'background:rgba(128,128,128,0.08);padding:8px 12px;border-bottom:1px solid rgba(128,128,128,0.2);font-weight:600;color:inherit;';
        const estiloConteudo = aninhada ? 'padding:8px 4px 4px 10px;' : 'padding:8px 4px;';

        return `
          <section
            data-laudo-secao="true"
            data-secao-index="${index}"
            data-secao-id="${sec.id || ''}"
            data-parent-id="${sec.parentId || ''}"
            data-estrutura-nivel="${sec.nivel}"
            data-ocultar-titulo="${sec.ocultarTitulo ? 'true' : 'false'}"
            data-contar-na-numeracao="${sec.contarNaNumeracao === false ? 'false' : 'true'}"
            data-derivada-rep="${sec.derivadaRep ? 'true' : 'false'}"
            style="${estiloSecao}"
          >
            <div
              contenteditable="false"
              data-laudo-secao-header="true"
              data-titulo-base="${escaparHtml(titulo)}"
              style="${estiloCabecalho}"
            >
              ${escaparHtml(titulo)}${criarIndicadoresSecaoHtml(sec)}
            </div>
            ${conteudo ? `<div data-laudo-secao-content="true" style="${estiloConteudo}">${conteudo}</div>` : ''}
            ${subsecoes}
          </section>
        `;
    };

    return secoesFonte
      .map((secao, indice) => ({ secao, indice }))
      .filter(({ secao }) => !secao.parentId || !ids.has(secao.parentId))
      .map(({ secao, indice }) => montarSecao(secao, indice))
      .join('\n');
  }, []);

  const cacheSecoesEditorUnicoRef = useRef<{ html: string; base: SecaoEditor[]; secoes: SecaoEditor[] } | null>(null);
  const parseSingleHtmlToSecoesSemCache = useCallback((singleHtml: string, secoesBase: SecaoEditor[]) => {
    if (!singleHtml || secoesBase.length === 0) return secoesBase;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(singleHtml, 'text/html');
      const sectionNodes = Array.from(doc.querySelectorAll('section[data-laudo-secao="true"]'));
      if (sectionNodes.length === 0) return secoesBase;

      return sectionNodes.map(node => {
        const idxRaw = node.getAttribute('data-secao-index');
        const idx = idxRaw != null ? Number(idxRaw) : NaN;
        const id = node.getAttribute('data-secao-id') || undefined;
        const base = (id ? secoesBase.find(secao => secao.id === id) : undefined)
          || (Number.isInteger(idx) ? secoesBase[idx] : undefined);
        const contentNode = node.querySelector(':scope > [data-laudo-secao-content="true"]') as HTMLElement | null;
        const cabecalho = node.querySelector<HTMLElement>(':scope > [data-laudo-secao-header="true"]')?.cloneNode(true) as HTMLElement | undefined;
        cabecalho?.querySelector('[data-indicador-titulo-oculto]')?.remove();
        const titulo = cabecalho?.textContent || base?.titulo || 'Seção';
        return {
          id: id || base?.id,
          parentId: node.getAttribute('data-parent-id') || base?.parentId || null,
          nivel: node.getAttribute('data-estrutura-nivel') === '3' ? 3 : 2,
          titulo: normalizarTituloSecao(titulo),
          conteudo: (contentNode?.innerHTML || '').trim() || '<p>&nbsp;</p>',
          derivadaRep: node.getAttribute('data-derivada-rep') === 'true',
          ocultarTitulo: node.getAttribute('data-ocultar-titulo') === 'true' || base?.ocultarTitulo === true,
          contarNaNumeracao: node.hasAttribute('data-contar-na-numeracao')
            ? node.getAttribute('data-contar-na-numeracao') !== 'false'
            : base?.contarNaNumeracao !== false,
        } satisfies SecaoEditor;
      });
    } catch {
      return secoesBase;
    }
  }, []);

  const parseSingleHtmlToSecoes = useCallback((html: string, base: SecaoEditor[]) => {
    const cache = cacheSecoesEditorUnicoRef.current;
    if (cache?.html === html && cache.base === base) return cache.secoes;
    const resultado = medirOperacaoEditorLaudo('dividir_editor_secoes', () => parseSingleHtmlToSecoesSemCache(html, base), {
      bytesEntrada: html.length, quantidade: base.length, modoUnico: true, incremental: false,
    });
    cacheSecoesEditorUnicoRef.current = { html, base, secoes: resultado };
    return resultado;
  }, [parseSingleHtmlToSecoesSemCache]);

  const reindexarSecoesEditadas = useCallback((secoesFonte: SecaoEditor[]) => (
    secoesFonte.map(secao => ({
      ...secao,
      titulo: normalizarTituloSecao(secao.titulo),
    }))
  ), []);

  const atualizarConteudoSecao = useCallback((
    idx: number,
    novoConteudo: string,
    origem: OrigemAlteracaoLaudo = 'usuario',
  ) => {
    registrarAlteracao(origem);
    if (secoesAtuaisRef.current[idx]) {
      secoesAtuaisRef.current = secoesAtuaisRef.current.map((secao, indice) => indice === idx ? { ...secao, conteudo: novoConteudo } : secao);
    }
    setSecoes(prev => {
      if (!prev[idx]) return prev;
      const novas = [...prev];
      novas[idx] = { ...novas[idx], conteudo: novoConteudo };
      return novas;
    });
  }, [registrarAlteracao]);

  const assistente = useAssistenteIaLaudo({
    laudoId: editando?.id,
    secoes,
    secoesAtuaisRef,
    modoEditor: editorMode,
    htmlDocumentoUnico: singleEditorHtml,
    mapaPlaceholders: mapaPlaceholdersResolvidos,
    painelRecolhido: panelCollapsed,
    obterEditor: obterEditorTinyMce,
    dividirDocumento: parseSingleHtmlToSecoes,
    atualizarDocumentoUnico: setSingleEditorHtml,
    atualizarConteudoSecao: (indice, conteudo) => atualizarConteudoSecao(indice, conteudo, 'ia'),
    revelarSecoes: indices => {
      setSecoesColapsadas(atual => ({ ...atual, ...Object.fromEntries(indices.map(indice => [indice, false])) }));
      setSecoesMontadas(atual => new Set([...atual, ...indices]));
    },
    registrarAlteracao: () => registrarAlteracao(),
    reconciliarImagens: () => reconciliarImagensDoEditor(),
    aoExibirPainel: () => {
      if (!panelPoppedOut) setIlustracoesPanelOpen(false);
      setPanelCollapsed(false);
    },
  });

  // Estáveis entre renderizações: entram nas dependências dos efeitos sem reinscrevê-los.
  const { fechar: fecharAssistente, removerFiguraIndicada, gerarLegendaImagem, cancelarOperacaoEmAndamento } = assistente;

  const painelLateralAtivo: PainelLateralAtivo = assistente.aberto
    ? 'ia'
    : iluminacoesPanelOpen ? 'ilustracoes' : null;
  const painelLateralExpandido = painelLateralAtivo !== null && !panelCollapsed;

  useEffect(() => {
    setTemporariamenteRecolhida(painelLateralExpandido);
    return () => setTemporariamenteRecolhida(false);
  }, [painelLateralExpandido, setTemporariamenteRecolhida]);

  const registrarEditorIa = (editor: TinyMceEditorInstance) => {
    assistente.registrarEditor(editor, (imagemId, ocorrenciaId) => {
      setFiguraAtivaId(imagemId);
      setFiguraAtivaOcorrenciaId(ocorrenciaId);
    });
  };

  const obterSecoesAtuaisDoEditor = useCallback((): SecaoEditor[] => {
    if (editorMode === 'single') {
      const editor = obterEditorTinyMce('laudo-single-editor');
      const latestHtml = editor ? lerConteudoAtualEditorLaudo(editor) : singleEditorHtml;
      setSingleEditorHtml(latestHtml);
      return parseSingleHtmlToSecoes(latestHtml, secoes);
    }

    return secoesAtuaisRef.current.map((secao, idx) => {
      const editor = obterEditorTinyMce(`secao-${idx}`);
      const conteudo = editor ? lerConteudoAtualEditorLaudo(editor) : secao.conteudo;
      return { ...secao, conteudo };
    });
  }, [editorMode, parseSingleHtmlToSecoes, secoes, singleEditorHtml]);

  const conferirTabelasEditores = useCallback((exigirEditor = false, capturarConteudo = true): SecaoEditor[] => {
    const editores = editorMode === 'single'
      ? [obterEditorTinyMce('laudo-single-editor')]
      : secoes.map((_, indice) => obterEditorTinyMce(`secao-${indice}`));
    if (exigirEditor && editores.some((editor, indice) => !editor && (
      editorMode === 'single' || !conteudoHtmlEhVazio(secoes[indice]?.conteudo || '')
    ))) {
      throw new Error('O editor ainda não está pronto para conferir a numeração das tabelas.');
    }

    const { alteradoPersistente: houveCorrecaoPersistente, conteudos } = conferirNumeracaoTabelasEditores(editores, capturarConteudo);

    if (houveCorrecaoPersistente) {
      registrarEventoPagina('tabelas_corrigidas');
      registrarAlteracao(inicializando ? 'normalizacao-inicial' : 'usuario');
    }

    if (!conteudos) return secoes;

    if (editorMode === 'single') {
      const conteudo = conteudos[0] ?? singleEditorHtml;
      const secoesAtuais = parseSingleHtmlToSecoes(conteudo, secoes);
      if (houveCorrecaoPersistente) {
        const conteudoCanonico = removerFormatacaoPlaceholders(conteudo);
        setSingleEditorHtml(conteudoCanonico);
        setSecoes(parseSingleHtmlToSecoes(conteudoCanonico, secoes));
      }
      return secoesAtuais;
    }

    const secoesAtuais = secoes.map((secao, indice) => ({
      ...secao,
      conteudo: conteudos[indice] ?? secao.conteudo,
    }));
    if (houveCorrecaoPersistente) setSecoes(secoesAtuais.map(secao => ({
      ...secao,
      conteudo: removerFormatacaoPlaceholders(secao.conteudo),
    })));
    return secoesAtuais;
  }, [editorMode, inicializando, parseSingleHtmlToSecoes, registrarAlteracao, registrarEventoPagina, secoes, singleEditorHtml]);
  const conferirTabelasEditoresRef = useRef(conferirTabelasEditores);
  conferirTabelasEditoresRef.current = conferirTabelasEditores;

  const abrirIndicePlaceholders = useCallback(() => {
    const secoesAtuais = obterSecoesAtuaisDoEditor();
    setItensIndicePlaceholders(extrairIndicePlaceholders(
      secoesAtuais.map(secao => secao.conteudo),
      mapaPlaceholdersResolvidos,
      placeholders,
    ));
    setIndicePlaceholdersOpen(true);
  }, [mapaPlaceholdersResolvidos, obterSecoesAtuaisDoEditor, placeholders]);

  const montarHtmlEstruturalAtual = useCallback((secoesFonte: SecaoEditor[]) => medirOperacaoEditorLaudo(
    'reconstruir_laudo', () => {
      const htmlEstrutural = reconstruirHtmlEstrutural(reindexarSecoesEditadas(secoesFonte));
      return reindexarFiguras(reindexarHtmlEstrutural(htmlEstrutural));
    }, { modoUnico: editorMode === 'single', quantidade: secoesFonte.length, bytesEntrada: secoesFonte.reduce((total, secao) => total + secao.conteudo.length, 0) },
  ), [editorMode, reindexarSecoesEditadas]);

  const cacheComparacaoRef = useRef<{ secoes: SecaoEditor[]; resultado: string } | null>(null);
  const obterConteudoComparavel = useCallback((lerEditores = true) => {
    const secoesAtuais = medirOperacaoEditorLaudo('ler_conteudo_editores', () => editorMode === 'single'
      ? parseSingleHtmlToSecoes(lerEditores
        ? lerHtmlAtualEditor('laudo-single-editor', singleEditorHtml)
        : singleEditorHtml, secoes)
      : lerEditores ? secoes.map((secao, indice) => ({
        ...secao,
        conteudo: lerHtmlAtualEditor(`secao-${indice}`, secao.conteudo),
      })) : secoes, { modoUnico: editorMode === 'single', incremental: !lerEditores, quantidade: editorMode === 'single' ? 1 : secoes.length });
    const cache = cacheComparacaoRef.current;
    if (cache && cache.secoes.length === secoesAtuais.length && secoesAtuais.every((secao, indice) => {
      const anterior = cache.secoes[indice];
      return Object.keys(secao).length === Object.keys(anterior).length
        && (Object.keys(secao) as Array<keyof SecaoEditor>).every(chave => secao[chave] === anterior[chave]);
    })) return cache.resultado;
    const html = montarHtmlEstruturalAtual(removerIlustracoesVazias(secoesAtuais));
    const resultado = medirOperacaoEditorLaudo('normalizar_comparacao_laudo', () => normalizarConteudoComparavel(html), {
      bytesEntrada: html.length, quantidade: secoesAtuais.length, modoUnico: editorMode === 'single',
    });
    cacheComparacaoRef.current = { secoes: secoesAtuais, resultado };
    return resultado;
  }, [editorMode, montarHtmlEstruturalAtual, parseSingleHtmlToSecoes, secoes, singleEditorHtml]);
  const obterConteudoComparavelRef = useRef(obterConteudoComparavel);
  obterConteudoComparavelRef.current = obterConteudoComparavel;

  useEffect(() => {
    if (!editando || inicializando) return;
    const sessao = obterSessao();
    const temporizador = window.setTimeout(() => {
      if (!sessaoAtual(sessao)) return;
      const ids = editorMode === 'single' ? ['laudo-single-editor'] : secoes.map((_, indice) => `secao-${indice}`);
      if (ids.some(id => {
        const editor = obterEditorTinyMce(id);
        return editor && sincronizacaoEditorLaudoPendente(editor);
      })) return;
      const conteudo = obterConteudoComparavelRef.current();
      medirOperacaoEditorLaudo('atualizar_estado_laudo', () => atualizarConteudo(conteudo), { bytesEntrada: conteudo.length, modoUnico: editorMode === 'single' });
    }, 400);
    return () => window.clearTimeout(temporizador);
  }, [editando, inicializando, obterConteudoComparavel, atualizarConteudo, revisaoAlteracoes, obterSessao, sessaoAtual, editorMode, secoes]);

  useEffect(() => {
    cacheSecoesEditorUnicoRef.current = null;
  }, [sessaoEditor]);

  const handleEditorModeChange = useCallback((nextMode: 'multi' | 'single') => {
    if (nextMode === editorMode) return;
    if (haOperacoesPendentes()) {
      toast.info('Aguarde a conclusão das operações de figuras antes de trocar o modo.');
      return;
    }
    const idsEditores = editorMode === 'single' ? ['laudo-single-editor'] : secoes.map((_, indice) => `secao-${indice}`);
    if (idsEditores.some(id => obterEditorTinyMce(id)?.getBody()?.querySelector('[data-imagem-processando="true"]'))) {
      toast.info('Aguarde a preparação das imagens antes de trocar o modo do editor.');
      return;
    }
    const atuais = obterSecoesAtuaisDoEditor().map(secao => ({
      ...secao, conteudo: encerrarEdicaoBlocosCondicionais(secao.conteudo),
    }));
    setSecoes(atuais);
    if (nextMode === 'single') {
      setSingleEditorHtml(encerrarEdicaoBlocosCondicionais(buildSingleHtmlFromSecoes(atuais)));
      setSecoesMontadas(new Set());
    } else {
      setSecoesColapsadas(Object.fromEntries(atuais.map((_, indice) => [indice, true])));
      setSecoesMontadas(new Set());
    }
    setEditorMode(nextMode);
  }, [buildSingleHtmlFromSecoes, editorMode, haOperacoesPendentes, obterSecoesAtuaisDoEditor, secoes]);

  const carregarPlaceholders = useCallback(async () => {
    const rCat = await window.ipcAPI.categoria.findAll();
    if (rCat.success && rCat.data) {
      setCategorias(rCat.data);
    }
    const rPlace = await window.ipcAPI.placeholder.findAll();
    if (rPlace.success && rPlace.data) {
      setPlaceholders(rPlace.data);
    }
  }, []);

  const carregarLaudos = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const r = await window.ipcAPI.laudo.findAll();
      if (r.success && Array.isArray(r.data) && r.data.every(laudo => (
        isRecord(laudo) && isString(laudo.id) && isString(laudo.rep_id)
        && isString(laudo.rep_numero) && isString(laudo.status)
      ))) {
        setLaudos(r.data);
      } else {
        setError(r.error || 'A lista de laudos retornou dados inválidos.');
      }
    } catch (e: unknown) {
      setError(obterMensagemErro(e, 'Erro ao carregar laudos'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregarLaudos();
    carregarPlaceholders();
    window.ipcAPI.laudo.verificarLibreOffice().then((r: { success: boolean; data?: boolean }) => {
      setLibreOfficeDisponivel(r.success && r.data === true);
    });
  }, [carregarLaudos, carregarPlaceholders]);

  useEffect(() => {
    if (!syncEnabled || !editando) {
      setFiguraAtivaId(null);
      setFiguraAtivaOcorrenciaId(null);
      return;
    }

    const ratios = new Map<string, { imagemId: string; ocorrenciaId: string | null; proporcao: number }>();
    const observers: IntersectionObserver[] = [];

    const timeout = setTimeout(() => {
      const editors: TinyMceEditorInstance[] = editorMode === 'single'
        ? [obterEditorTinyMce('laudo-single-editor')].filter(isTinyMceEditor)
        : secoes.map((_, i) => obterEditorTinyMce(`secao-${i}`)).filter(isTinyMceEditor);

      for (const editor of editors) {
        const body = editor.getBody();
        const win = editor.getWin() as WindowComIntersectionObserver;
        if (!body || !win) continue;

        const observer = new win.IntersectionObserver(
          (entries: IntersectionObserverEntry[]) => {
            for (const entry of entries) {
              const figura = entry.target as HTMLElement;
              const imagemId = figura.getAttribute('data-image-id') || '';
              const ocorrenciaId = figura.getAttribute('data-figure-id');
              ratios.set(ocorrenciaId || imagemId, { imagemId, ocorrenciaId, proporcao: entry.intersectionRatio });
            }
            let bestId: string | null = null;
            let bestOcorrenciaId: string | null = null;
            let bestRatio = 0;
            ratios.forEach(atual => {
              if (atual.proporcao > bestRatio) { bestRatio = atual.proporcao; bestId = atual.imagemId; bestOcorrenciaId = atual.ocorrenciaId; }
            });
            setFiguraAtivaId(bestId);
            setFiguraAtivaOcorrenciaId(bestOcorrenciaId);
          },
          { threshold: [0, 0.25, 0.5, 0.75, 1] }
        );

        Array.from(body.querySelectorAll('.laudo-figure') as NodeListOf<Element>).forEach((f) => observer.observe(f));
        observers.push(observer);
      }
    }, 300);

    return () => {
      clearTimeout(timeout);
      observers.forEach(o => o.disconnect());
    };
  }, [syncEnabled, editando, editorMode, secoes, singleEditorHtml]);

  useEffect(() => {
    avisosFalhaPlaceholdersRef.current.clear();
  }, [editando?.id]);

  /**
   * Verifica e cria a seção "ILUSTRAÇÕES" no modo multi-seção.
   * Retorna o índice da seção de ilustrações.
   */
  const garantirSecaoIlustracoes = useCallback((): { idx: number; secoes: SecaoEditor[]; criada: boolean } => {
    const secoesAtuais = secoesAtuaisRef.current;
    const idxExistente = secoesAtuais.findIndex(s => s.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES');
    if (idxExistente >= 0) {
      setSecoesColapsadas(prev => prev[idxExistente] === false ? prev : { ...prev, [idxExistente]: false });
      setSecoesMontadas(prev => prev.has(idxExistente) ? prev : new Set(prev).add(idxExistente));
      return { idx: idxExistente, secoes: secoesAtuais, criada: false };
    }

    const novaSecao: SecaoEditor = {
      nivel: 2,
      titulo: 'ILUSTRAÇÕES',
      conteudo: '<p>&nbsp;</p>',
    };

    const titulosUpper = secoesAtuais.map(s => s.titulo.trim().toUpperCase());
    let idx: number;
    const novas: SecaoEditor[] = [...secoesAtuais];

    const idxConsideracoes = titulosUpper.indexOf('CONSIDERAÇÕES FINAIS');
    if (idxConsideracoes >= 0) {
      novas.splice(idxConsideracoes, 0, novaSecao);
      idx = idxConsideracoes;
    } else {
      const idxEncerramento = titulosUpper.indexOf('ENCERRAMENTO');
      if (idxEncerramento >= 0) {
        novas.splice(idxEncerramento, 0, novaSecao);
        idx = idxEncerramento;
      } else {
        const idxConclusao = titulosUpper.indexOf('CONCLUSÃO');
        if (idxConclusao >= 0) {
          novas.splice(idxConclusao, 0, novaSecao);
          idx = idxConclusao;
        } else {
          idx = novas.length;
          novas.push(novaSecao);
        }
      }
    }

    secoesAtuaisRef.current = novas;
    setSecoes(novas);
    setSecoesColapsadas(prev => ({ ...Object.fromEntries(Object.entries(prev).map(([chave, valor]) => [Number(chave) >= idx ? Number(chave) + 1 : Number(chave), valor])), [idx]: false }));
    setSecoesMontadas(prev => new Set([...Array.from(prev, indice => indice >= idx ? indice + 1 : indice), idx]));
    return { idx, secoes: novas, criada: true };
  }, []);

  const [revisaoFiguras, setRevisaoFiguras] = useState(0);

  const sincronizarNumeracaoFigurasEditores = () => {
    if (editorMode === 'single') {
      const editor = obterEditorTinyMce('laudo-single-editor');
      if (editor && medirOperacaoEditorLaudo('numerar_figuras_editores', () => renumerarFigurasNosEditores([editor]), {
        quantidade: 1, incremental: false, modoUnico: true,
      })) setSingleEditorHtml(editor.getContent());
    } else {
      const secoesAnalisadas = secoesAtuaisRef.current;
      const fontes = secoesAnalisadas.map((secao, indice) => ({ editor: obterEditorTinyMce(`secao-${indice}`), html: secao.conteudo }));
      const conteudos = medirOperacaoEditorLaudo('numerar_figuras_editores', () => renumerarFigurasNasSecoes(fontes), {
        quantidade: fontes.length, incremental: false, modoUnico: false,
      });
      if (!conteudos.some(conteudo => conteudo !== null)) return;
      setSecoes(atuais => atuais.map((secao, indice) => {
        const anterior = secoesAnalisadas[indice];
        const conteudo = conteudos[indice];
        if (!anterior || anterior.id !== secao.id || conteudo === null || conteudo === undefined) return secao;
        if (!fontes[indice].editor && secao.conteudo !== anterior.conteudo) return secao;
        return { ...secao, conteudo };
      }));
    }
  };

  const sincronizarFigurasRef = useRef(sincronizarNumeracaoFigurasEditores);
  sincronizarFigurasRef.current = sincronizarNumeracaoFigurasEditores;
  const temporizadorFigurasRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const observarFigurasEditor = useCallback((editor: TinyMceEditorInstance) => {
    editoresFigurasAlteradosRef.current.add(editor.id);
    setRevisaoFiguras(revisao => revisao + 1);
    observarEstruturaFiguras(editor, () => {
      editoresFigurasAlteradosRef.current.add(editor.id);
      if (temporizadorFigurasRef.current !== null) clearTimeout(temporizadorFigurasRef.current);
      temporizadorFigurasRef.current = setTimeout(() => {
        temporizadorFigurasRef.current = null;
        sincronizarFigurasRef.current();
        setRevisaoFiguras(revisao => revisao + 1);
      }, 100);
    });
  }, []);
  useEffect(() => () => {
    if (temporizadorFigurasRef.current !== null) clearTimeout(temporizadorFigurasRef.current);
    temporizadorFigurasRef.current = null;
  }, [sessaoEditor, editorMode]);

  useEffect(() => {
    if (editorMode !== 'single' || inicializando || !editando) return;
    const temporizador = setTimeout(() => {
      const anterior = secoes.find(secao => secao.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES');
      if (!anterior?.conteudo.includes('laudo-figure')) return;
      const editor = obterEditorTinyMce('laudo-single-editor');
      if (!editor) return;
      const atual = parseSingleHtmlToSecoes(singleEditorHtml, secoes)
        .find(secao => secao.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES');
      if (!atual || !conteudoHtmlEhVazio(atual.conteudo)) return;
      const elemento = Array.from(editor.getBody().querySelectorAll<HTMLElement>('section[data-laudo-secao="true"]'))
        .find(secao => secao.querySelector('[data-laudo-secao-header="true"]')?.textContent?.includes('ILUSTRAÇÕES'));
      if (!elemento || elemento.querySelector('[data-laudo-subsecoes="true"]')) return;
      editor.undoManager.transact(() => elemento.remove());
      const html = editor.getContent();
      setSingleEditorHtml(html);
      setSecoes(parseSingleHtmlToSecoes(html, secoes));
    }, 400);
    return () => clearTimeout(temporizador);
  }, [editando, editorMode, inicializando, parseSingleHtmlToSecoes, secoes, singleEditorHtml]);

  const reconciliarImagensDoEditor = useCallback(async (sincronizarEstado = true): Promise<void> => {
    if (!editando?.id) return;
    const reconciliar = async () => {
      const editorIds = editorMode === 'single'
        ? ['laudo-single-editor']
        : secoes.map((_, indice) => `secao-${indice}`);
      const figuras = editorIds.flatMap(editorId => {
        const editor = obterEditorTinyMce(editorId);
        return Array.from(editor?.getBody()?.querySelectorAll<HTMLElement>('.laudo-figure[data-image-id]') || [])
          .map(figura => ({ editorId, figura }));
      });

      for (const [indice, { figura }] of figuras.entries()) {
        if (figura.getAttribute('data-imagem-previa') === 'true') continue;
        const imagemId = figura.getAttribute('data-image-id');
        const imagem = figura.querySelector('img');
        let dataUri = imagem?.getAttribute('src') || '';
        if (dataUri.startsWith('blob:')) {
          dataUri = await converterBlobImagemParaDataUri(dataUri);
          if (imagem) atualizarOrigemImagemFigura(imagem, dataUri);
        }
        if (!imagemId || !/^data:image\/(?:jpeg|png|gif|bmp|webp);base64,/i.test(dataUri)) continue;

        const legenda = figura.querySelector('figcaption')?.textContent
          ?.replace(/^Fig(?:ura|\.)\s*(?:\d+|XX)[:\s]*/i, '')
          .trim() || '';
        const resposta = await window.ipcAPI.ilustracoes.salvarImagem(editando.id, {
          id: imagemId,
          nomeArquivo: `imagem-editor-${indice + 1}`,
          dataUri,
          legenda,
          origem: 'local',
          sequencia: indice + 1,
        });
        if (!resposta.success) throw new Error(resposta.error || 'Não foi possível vincular a imagem ao laudo.');
        const arquivamento = await window.ipcAPI.ilustracoes.arquivarImagem(editando.id, imagemId);
        if (!arquivamento.success) throw new Error(arquivamento.error || 'Não foi possível atualizar a imagem vinculada.');
      }
    };

    if (!reconciliacaoImagensRef.current) {
      reconciliacaoImagensRef.current = reconciliar().finally(() => {
        reconciliacaoImagensRef.current = null;
      });
    }

    await reconciliacaoImagensRef.current;
    if (!sincronizarEstado) return;

    if (editorMode === 'single') {
      const editor = obterEditorTinyMce('laudo-single-editor');
      if (!editor) return;
      const html = editor.getContent();
      setSingleEditorHtml(html);
      setSecoes(parseSingleHtmlToSecoes(html, secoes));
      return;
    }

    setSecoes(prev => prev.map((secao, indice) => {
      const editor = obterEditorTinyMce(`secao-${indice}`);
      return editor ? { ...secao, conteudo: editor.getContent() } : secao;
    }));
  }, [editando?.id, editorMode, parseSingleHtmlToSecoes, secoes]);

  const temporizadorLocalizacaoFiguraRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animacaoLocalizacaoFiguraRef = useRef<Animation | null>(null);
  useEffect(() => () => {
    if (temporizadorLocalizacaoFiguraRef.current !== null) clearTimeout(temporizadorLocalizacaoFiguraRef.current);
    temporizadorLocalizacaoFiguraRef.current = null;
    animacaoLocalizacaoFiguraRef.current?.cancel();
    animacaoLocalizacaoFiguraRef.current = null;
  }, [sessaoEditor, editorMode]);
  const handleScrollToFigure = useCallback((imageId: string, ocorrenciaId?: string) => {
    if (temporizadorLocalizacaoFiguraRef.current !== null) clearTimeout(temporizadorLocalizacaoFiguraRef.current);
    temporizadorLocalizacaoFiguraRef.current = null;
    animacaoLocalizacaoFiguraRef.current?.cancel();
    animacaoLocalizacaoFiguraRef.current = null;
    const localizarNoEditor = (editor: TinyMceEditorInstance | null): boolean => {
      const figura = Array.from(editor?.getBody()?.querySelectorAll<HTMLElement>('.laudo-figure[data-image-id]') || [])
        .find(item => item.getAttribute('data-image-id') === imageId && (!ocorrenciaId || item.getAttribute('data-figure-id') === ocorrenciaId));
      const imagem = figura?.querySelector<HTMLImageElement>('img');
      if (!editor || !figura || !imagem) return false;
      editor.focus();
      editor.selection.select(imagem);
      editor.nodeChanged();
      setFiguraAtivaId(imageId);
      setFiguraAtivaOcorrenciaId(figura.getAttribute('data-figure-id'));
      figura.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const moldura = imagem.parentElement?.hasAttribute('data-conteiner-quadro-figura')
        ? imagem.parentElement : imagem;
      animacaoLocalizacaoFiguraRef.current = moldura.animate(
        [{ outline: '4px solid #1a55e0', outlineOffset: '-4px' }],
        { duration: 1, fill: 'forwards' },
      );
      return true;
    };
    const editorIds = editorMode === 'single' ? ['laudo-single-editor'] : secoesAtuaisRef.current.map((_, indice) => `secao-${indice}`);
    if (editorIds.some(id => localizarNoEditor(obterEditorTinyMce(id)))) return;
    if (editorMode !== 'multi' || !ocorrenciaId) return;
    const alvo = obterAlvoFigura(-1, ocorrenciaId);
    if (!alvo || alvo.indiceSecao === null || alvo.figura.getAttribute('data-image-id') !== imageId) return;
    const indice = alvo.indiceSecao;
    const sessao = obterSessao();
    setSecoesColapsadas(atuais => ({ ...atuais, [indice]: false }));
    setSecoesMontadas(atuais => new Set(atuais).add(indice));
    let tentativas = 0;
    const aguardarEditor = () => {
      temporizadorLocalizacaoFiguraRef.current = null;
      if (!sessaoAtual(sessao) || editorModeAtualRef.current !== 'multi') return;
      if (localizarNoEditor(obterEditorTinyMce(`secao-${indice}`))) return;
      if (++tentativas < 50) temporizadorLocalizacaoFiguraRef.current = setTimeout(aguardarEditor, 100);
      else toast.error('Não foi possível localizar a figura no editor.');
    };
    temporizadorLocalizacaoFiguraRef.current = setTimeout(aguardarEditor, 100);
  }, [editorMode, obterAlvoFigura, obterSessao, sessaoAtual]);

  const obterEditorIlustracoes = useCallback((): {
    editorId: string;
    idx: number;
    editor: TinyMceEditorInstance | null;
    secoesAtuais: SecaoEditor[];
  } => {
    if (editorMode === 'single') {
      const editor = obterEditorTinyMce('laudo-single-editor');
      return { editorId: 'laudo-single-editor', idx: -1, editor, secoesAtuais: secoes };
    }
    const { idx, secoes: secoesAtuais, criada } = garantirSecaoIlustracoes();
    const secaoRenderizada = secoes[idx];
    const secaoAtual = secoesAtuais[idx];
    const editor = criada || !secaoRenderizada || secaoRenderizada.id !== secaoAtual.id || secaoRenderizada.titulo !== secaoAtual.titulo
      ? null : obterEditorTinyMce(`secao-${idx}`);
    return { editorId: `secao-${idx}`, idx, editor, secoesAtuais };
  }, [editorMode, secoes, garantirSecaoIlustracoes]);

  const aplicarFigurasNoEditor = useCallback((
    operacao: string,
    imagens: FiguraInserida[],
  ): { metodo: 'execCommand' | 'remount'; idsAplicados: string[]; falhas: ResultadoInsercaoFiguras['falhas'] } => {
    const { editorId, idx, editor, secoesAtuais } = obterEditorIlustracoes();

    if (editor && editor.initialized && editor.getBody()) {
      return { metodo: 'execCommand', ...inserirFigurasEmEditor(editor, imagens) };
    }

    const secaoIlus = secoesAtuais[idx];
    const isNewOrEmpty = !secaoIlus || secaoIlus.conteudo === '<p>&nbsp;</p>';
    const baseContent = isNewOrEmpty
      ? ''
      : (secaoIlus?.conteudo || '');

    atualizarConteudoSecao(idx, baseContent + criarFigurasLaudoHtml(imagens));

    if (editor?.getBody()) {
      scrollRestoreRef.current = editor.getBody().parentElement?.scrollTop || 0;
    }

    setIlustracoesRemounting(true);

    if (!remountScheduledRef.current) {
      remountScheduledRef.current = true;
      queueMicrotask(() => {
        setIlustracoesKey(k => k + 1);
        remountScheduledRef.current = false;
      });
    }

    const status = editor ? 'loaded-without-body' : 'not-loaded';
    console.warn(`[ilustracoes] ${operacao}: remount ${editorId} (editor: ${status}) ${imagens.length} figs`);
    return { metodo: 'remount', idsAplicados: imagens.map(imagem => imagem.id), falhas: [] };
  }, [obterEditorIlustracoes, atualizarConteudoSecao, inserirFigurasEmEditor]);

  const handleIlustracoesEditorInit = useCallback((editor: TinyMceEditorInstance) => {
    if (scrollRestoreRef.current !== null && editor.getBody()) {
      const scrollContainer = editor.getBody().parentElement;
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollRestoreRef.current;
      }
      scrollRestoreRef.current = null;
    }
    setIlustracoesRemounting(false);
  }, []);

  const panelCallbacksRef = useRef<{
    onInsertImage: (url: string, id: string, legenda: string) => Promise<boolean> | boolean;
    onDeleteImage: (imageId: string, indice?: number, ocorrenciaId?: string) => Promise<boolean>;
    onExcluirArquivo: (imageId: string) => Promise<ResultadoExclusaoArquivoImagem | undefined>;
    onUpdateLegenda: (id: string, legenda: string, ocorrenciaId?: string) => Promise<void> | void;
    onReorder: (imagens: ImagemLaudo[]) => void;
    onRefreshHtml: (restaurarLegendas?: boolean) => Promise<ResultadoAtualizacaoFiguras>;
    onInsertAll: (imagens: ImagemLaudo[]) => Promise<ResultadoInsercaoFiguras>;
    onSyncToggle: (enabled: boolean) => void;
    onScrollToFigure: (imageId: string, ocorrenciaId?: string) => void;
    onReplaceImage: (imageId: string, imagem: ImagemLaudo, indice?: number) => Promise<boolean> | boolean;
    onEditImage: (indice: number, imagem: ImagemLaudo, imagemOrigemId: string, imagemAnteriorId: string) => Promise<void> | void;
    onPrevisualizarAlturaPar: (indice: number, alturaPercentual: number, ocorrenciaId?: string) => void;
    onConfirmarAlturaPar: (indice: number, alturaPercentual: number, ocorrenciaId?: string) => Promise<boolean> | boolean;
    onCancelarAlturaPar: (indice: number, ocorrenciaId?: string) => void;
    onDefinirAjusteVisualPar: (indice: number, ajusteVisual: AjusteVisualParFiguras, ocorrenciaId?: string) => Promise<boolean> | boolean;
    onReorganizarFigura: (ocorrenciaId: string, acao: AcaoReorganizacaoFiguras) => Promise<boolean> | boolean;
    onGerarLegenda: (imageId: string, modelo?: string) => Promise<ResultadoFiguraIa>;
    onAplicarLegenda: (imageId: string, esperada: string, nova: string, ocorrenciaId?: string) => Promise<boolean>;
    onDescreverFigura: (imageId: string, ocorrenciaId?: string) => void;
    syncCurrentState: (resultadoAtualizacao?: ResultadoAtualizacaoFiguras, resultadoOperacao?: ResultadoOperacaoPainelFiguras) => void;
  }>({
    onInsertImage: () => false,
    onDeleteImage: async () => false,
    onExcluirArquivo: async () => undefined,
    onUpdateLegenda: () => {},
    onReorder: () => {},
    onRefreshHtml: async () => ({ restauradas: 0, semDescricao: 0, falhasConsulta: 0 }),
    onInsertAll: async () => ({ inseridas: [], falhas: [] }),
    onSyncToggle: () => {},
    onScrollToFigure: () => {},
    onReplaceImage: () => false,
    onEditImage: () => {},
    onPrevisualizarAlturaPar: () => {},
    onConfirmarAlturaPar: () => false,
    onCancelarAlturaPar: () => {},
    onDefinirAjusteVisualPar: () => false,
    onReorganizarFigura: () => false,
    onGerarLegenda: async () => ({ tipo: 'erro', mensagem: 'A geração de legenda não está disponível.' }),
    onAplicarLegenda: async () => false,
    onDescreverFigura: () => {},
    syncCurrentState: () => {},
  });

  const ajustarParFigura = (indice: number, ocorrenciaId: string | undefined, ajuste: Parameters<typeof aplicarAjustePar>[2]): boolean => {
    return registrarAjusteFiguras(ajustarParNoControle(indice, ocorrenciaId, ajuste));
  };

  const registrarAjusteFiguras = (resultado: ReturnType<typeof ajustarParNoControle>): boolean => {
    if (!resultado) return false;
    if (resultado.alterou) {
      if (resultado.indiceSecao === null) {
        setSingleEditorHtml(resultado.html);
        setSecoes(parseSingleHtmlToSecoes(resultado.html, secoesAtuaisRef.current));
      } else atualizarConteudoSecao(resultado.indiceSecao, resultado.html);
      setRevisaoFiguras(revisao => revisao + 1);
      registrarAlteracao('usuario');
    }
    return true;
  };

  const substituirFiguraNoDocumento = (imagemAnteriorId: string, imagem: ImagemLaudo, previa: string, indice?: number, exigirFiguraReal = false, legenda?: string): boolean => {
    const resultado = substituirFigura(imagemAnteriorId, imagem, previa, indice, exigirFiguraReal, legenda);
    if (!resultado) return false;
    consumirFigurasDevolvidas([imagem.id, ...(imagem.imagemOrigemId ? [imagem.imagemOrigemId] : [])]);
    if (resultado.indiceSecao === null) {
      setSingleEditorHtml(resultado.html);
      setSecoes(parseSingleHtmlToSecoes(resultado.html, secoesAtuaisRef.current));
    } else atualizarConteudoSecao(resultado.indiceSecao, resultado.html);
    setRevisaoFiguras(revisao => revisao + 1);
    registrarAlteracao('usuario');
    return true;
  };

  const botaoCroquiRef = useRef<HTMLElement | null>(null);
  const [apresentacaoAberta, setApresentacaoAberta] = useState<ParteApresentacaoLaudo | null>(null);
  const botaoApresentacaoRef = useRef<HTMLElement | null>(null);
  const croqui = useCroquiLaudo({
    laudoId: editando?.id,
    editorUnico: editorMode === 'single',
    sessaoEditor,
    sessaoAtual,
    obterFontes: () => editorModeAtualRef.current === 'single'
      ? [{ editor: obterEditorTinyMce('laudo-single-editor'), html: singleHtmlAtualRef.current }]
      : secoesAtuaisRef.current.map((secao, indice) => ({ editor: obterEditorTinyMce(`secao-${indice}`), html: secao.conteudo })),
    obterEditorDoCursor: () => {
      if (editorMode === 'single') return obterEditorTinyMce('laudo-single-editor');
      const ativo = (window as TinymceWindow).tinymce?.activeEditor;
      return ativo?.id.startsWith('secao-') ? obterEditorTinyMce(ativo.id) : null;
    },
    executarOperacaoFigura,
    substituirFigura: (imagemAnteriorId, nova, previa) => substituirFiguraNoDocumento(imagemAnteriorId, nova, previa, undefined, true),
    concluirInsercao: (editor, imagemId) => {
      consumirFigurasDevolvidas([imagemId]);
      const html = editor.getContent();
      if (editorModeAtualRef.current === 'single') {
        setSingleEditorHtml(html);
        setSecoes(parseSingleHtmlToSecoes(html, secoesAtuaisRef.current));
      } else atualizarConteudoSecao(Number(editor.id.replace('secao-', '')), html);
      setRevisaoFiguras(revisao => revisao + 1);
      registrarAlteracao('usuario');
      queueMicrotask(sincronizarNumeracaoFigurasEditores);
    },
  });

  panelCallbacksRef.current = {
    onExcluirArquivo: async imageId => {
      if (!editando?.id) throw new Error('O laudo não está mais aberto.');
      const sessao = obterSessao();
      const idsEditores = editorMode === 'single' ? ['laudo-single-editor'] : secoesAtuaisRef.current.map((_, indice) => `secao-${indice}`);
      for (const id of idsEditores) editoresFigurasAlteradosRef.current.add(id);
      const ocorrencias = extrairFigurasDoEditor().filter(figura => !figura.dummy && figura.id === imageId);
      if (ocorrencias.length > 0) {
        if (remocaoGuiadaEmAndamentoRef.current) throw new Error('Aguarde a conclusão da remoção em andamento.');
        remocaoGuiadaEmAndamentoRef.current = true;
        setRemocaoGuiadaEmAndamento(true);
        try {
        const checkpoint = obterSecoesAtuaisDoEditor().map(secao => ({ ...secao }));
        const restaurarCheckpoint = () => {
          secoesAtuaisRef.current = checkpoint;
          setSecoes(checkpoint);
          if (editorMode === 'single') {
            const html = buildSingleHtmlFromSecoes(checkpoint);
            const editor = obterEditorTinyMce('laudo-single-editor');
            if (editor) editor.undoManager.transact(() => editor.setContent(html));
            setSingleEditorHtml(html);
          } else {
            checkpoint.forEach((secao, indice) => {
              const editor = obterEditorTinyMce(`secao-${indice}`);
              if (editor) editor.undoManager.transact(() => editor.setContent(secao.conteudo));
            });
          }
          registrarAlteracao('usuario');
        };
        const resultado = await executarExclusaoGuiadaImagem({
          obterOcorrencias: () => extrairFigurasDoEditor()
            .map((figura, indice) => ({ figura, indice }))
            .filter(item => !item.figura.dummy && item.figura.id === imageId)
            .map(item => ({ indice: item.indice, ocorrenciaId: item.figura.ocorrenciaId })),
          removerOcorrencia: ocorrencia => operacoesFigurasRef.current.onDeleteImage(
            imageId,
            ocorrencia.indice,
            ocorrencia.ocorrenciaId,
          ),
          salvar: async () => {
            let persistido = false;
            const semPendencias = await handleSalvar({
              permitirOperacaoFiguraPendente: true,
              aoPersistir: () => { persistido = true; },
            });
            return { persistido, semPendencias };
          },
          restaurarCheckpoint,
        });
        if (resultado.salvoSemPendencias) {
          toast.success('Imagem removida do laudo e salva. Ela permanecerá no painel nesta sessão para permitir recuperação.');
        } else {
          toast.info('A remoção da imagem foi salva. Há outras alterações pendentes no laudo.');
        }
        return { preservarNoPainel: true };
        } finally {
          remocaoGuiadaEmAndamentoRef.current = false;
          setRemocaoGuiadaEmAndamento(false);
        }
      }
      if (obterImagensProtegidas().includes(imageId)) throw new Error('Esta imagem faz parte do histórico de edição do laudo e não pode ser excluída nesta sessão.');
      const exclusao = await window.ipcAPI.ilustracoes.excluirImagem(editando.id, imageId);
      if (!exclusao.success) throw new Error(exclusao.error || 'Não foi possível excluir a imagem.');
      if (!sessaoAtual(sessao)) throw new Error('A sessão do laudo foi encerrada.');
      const descarte = await window.ipcAPI.ilustracoes.descartarEstagio(editando.id, imageId);
      if (!descarte.success) throw new Error(descarte.error || 'Não foi possível descartar a imagem temporária.');
    },
    onInsertImage: async (_url, id, legenda) => {
      if (!editando?.id) return false;
      const sessaoInicial = obterSessao();
      const indiceIlustracoes = secoesAtuaisRef.current.findIndex(secao => secao.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES');
      const editorDestino = editorMode === 'single' ? obterEditorTinyMce('laudo-single-editor') : indiceIlustracoes >= 0 ? obterEditorTinyMce(`secao-${indiceIlustracoes}`) : null;
      const largura = Math.max(1, editorDestino?.getBody()?.clientWidth || 800);
      const preparacao = await window.ipcAPI.ilustracoes.prepararInsercao(editando.id, id, largura, largura * 0.75, window.devicePixelRatio || 1);
      if (!sessaoAtual(sessaoInicial) || laudoAtualRef.current !== editando.id || editorModeAtualRef.current !== editorMode) return false;
      if (!preparacao.success || !preparacao.data) {
        toast.error(preparacao.error || 'Não foi possível preparar a imagem.');
        return false;
      }
      const url = preparacao.data.previaDataUri;
      const tratamentos = preparacao.data.tratamentos ?? obterFigurasDevolvidas().find(figura => figura.id === id)?.tratamentos;
      if (editorMode === 'single') {
        const editor = obterEditorTinyMce('laudo-single-editor');
        if (!editor) {
          console.error('[ilustracoes] insertImage: ERRO single mode - editor not found');
          toast.error('Editor não encontrado. Tente recarregar a página.');
          return false;
        }
        const aplicacao = inserirFigurasDocumentoUnico(editor, [{ url, id, legenda, previa: true, tratamentos }], secoes, parseSingleHtmlToSecoes, buildSingleHtmlFromSecoes);
        if (!aplicacao.idsAplicados.includes(id)) return false;
        consumirFigurasDevolvidas([id]);
        setSingleEditorHtml(aplicacao.html);
        setSecoes(parseSingleHtmlToSecoes(aplicacao.html, aplicacao.secoes));
        toast.success('Imagem inserida na seção ILUSTRAÇÕES');
        return true;
      }
      const r = aplicarFigurasNoEditor('insertImage', [{ url, id, legenda, previa: true, tratamentos }]);
      if (!r.idsAplicados.includes(id)) return false;
      consumirFigurasDevolvidas([id]);
      if (r.metodo === 'execCommand') {
        toast.success('Imagem inserida na seção ILUSTRAÇÕES');
      } else {
        toast.info('Imagem adicionada. O editor está carregando — a figura aparecerá em instantes.');
      }
      return true;
    },
    onDeleteImage: async (imageId, indiceFigura, ocorrenciaId) => {
      if (!editando?.id) return false;
      const figurasAtuais = extrairFigurasDoEditor();
      if (!ocorrenciaId && indiceFigura === undefined && figurasAtuais.filter(figura => figura.id === imageId).length !== 1) return false;
      const alvo = ocorrenciaId ? figurasAtuais.find(figura => figura.ocorrenciaId === ocorrenciaId)
        : indiceFigura !== undefined ? figurasAtuais[indiceFigura] : figurasAtuais.find(figura => figura.id === imageId);
      if (!alvo || alvo.id !== imageId) return false;
      const ocorrenciaAlvo = alvo.ocorrenciaId || ocorrenciaId;
      const sessaoInicial = obterSessao();
      if (!alvo.dummy) {
        const resultado = await window.ipcAPI.ilustracoes.disponibilizarImagem(editando.id, imageId);
        if (!resultado.success) throw new Error(resultado.error || 'Não foi possível disponibilizar a imagem no painel.');
      }
      if (!sessaoAtual(sessaoInicial) || laudoAtualRef.current !== editando.id || editorModeAtualRef.current !== editorMode) return false;
      removerFiguraIndicada(imageId);
      if (editorMode === 'single') {
        const novoHtml = removerFiguraDocumentoUnico(imageId, indiceFigura, ocorrenciaAlvo, secao => {
          if (secao?.querySelector('[data-laudo-secao-header="true"]')?.getAttribute('data-titulo-base')?.replace(/^\s*\d+(?:\.\d+)?\.?\s*/, '').trim().toUpperCase() === 'ILUSTRAÇÕES') {
            const conteudo = secao.querySelector<HTMLElement>('[data-laudo-secao-content="true"]');
            if (conteudo && conteudoHtmlEhVazio(conteudo.innerHTML) && !secao.querySelector('[data-laudo-subsecoes="true"]')) secao.remove();
          }
        });
        if (novoHtml === null) return false;
        setSingleEditorHtml(novoHtml);
        setSecoes(parseSingleHtmlToSecoes(novoHtml, secoesAtuaisRef.current));
        registrarAlteracao('usuario');
        return true;
      }
      let indice = -1;
      let indiceNaSecao = -1;
      let quantidadeAnterior = 0;
      const secoesAtuais = secoesAtuaisRef.current;
      for (let indiceSecao = 0; indiceSecao < secoesAtuais.length; indiceSecao++) {
        const secao = secoesAtuais[indiceSecao];
        const html = obterEditorTinyMce(`secao-${indiceSecao}`)?.getContent() || secao.conteudo;
        const figuras = extrairFigurasDoHtml(html);
        const indiceLocal = ocorrenciaAlvo
          ? figuras.findIndex(figura => figura.ocorrenciaId === ocorrenciaAlvo)
          : indiceFigura === undefined
          ? figuras.findIndex(figura => figura.id === imageId)
          : indiceFigura - quantidadeAnterior;
        if (indiceLocal >= 0 && indiceLocal < figuras.length) {
          if (figuras[indiceLocal].id !== imageId) return false;
          indice = indiceSecao;
          indiceNaSecao = indiceLocal;
          break;
        }
        quantidadeAnterior += figuras.length;
      }
      if (indice < 0 || indiceNaSecao < 0) return false;
      const resultado = removerFiguraSecao(indice, indiceNaSecao, quantidadeAnterior, imageId, ocorrenciaAlvo);
      if (!resultado) return false;
      const secaoAnterior = { ...secoesAtuais[indice], conteudo: resultado.anterior };
      const conteudo = resultado.atual;
      const removerSecao = secaoAnterior.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES'
        && conteudoHtmlEhVazio(conteudo)
        && !secoesAtuais.some(secao => secao.parentId && secao.parentId === secaoAnterior.id);
      const secaoEstavaMontada = secoesMontadas.has(indice);
      const secaoEstavaRecolhida = secoesColapsadas[indice] ?? false;
      const conteudosAtuais = new Map<number, string>();
      if (removerSecao) {
        for (let indiceAtual = 0; indiceAtual < secoesAtuais.length; indiceAtual++) {
          if (indiceAtual === indice) continue;
          const editorAtual = obterEditorTinyMce(`secao-${indiceAtual}`);
          if (editorAtual?.getBody()) conteudosAtuais.set(indiceAtual, editorAtual.getContent());
        }
      }
      const atualizarSecoesAposExclusao = (prev: SecaoEditor[]) => {
        if (!prev[indice] || prev[indice].id !== secaoAnterior.id || prev[indice].titulo !== secaoAnterior.titulo) return prev;
        if (removerSecao) return prev.flatMap((secao, indiceAtual) => {
          if (indiceAtual === indice) return [];
          const anterior = secoesAtuais[indiceAtual];
          const html = conteudosAtuais.get(indiceAtual);
          return [anterior && secao.id === anterior.id && secao.titulo === anterior.titulo && html !== undefined ? { ...secao, conteudo: html } : secao];
        });
        const novas = [...prev];
        novas[indice] = { ...novas[indice], conteudo };
        return novas;
      };
      secoesAtuaisRef.current = atualizarSecoesAposExclusao(secoesAtuaisRef.current);
      setSecoes(atualizarSecoesAposExclusao);
      registrarAlteracao('usuario');
      if (removerSecao) {
        setSecoesColapsadas(atuais => Object.fromEntries(Object.entries(atuais)
          .flatMap(([chave, valor]) => Number(chave) === indice ? [] : [[Number(chave) > indice ? Number(chave) - 1 : Number(chave), valor]])));
        setSecoesMontadas(atuais => new Set(Array.from(atuais).flatMap(indiceAtual => indiceAtual === indice ? [] : [indiceAtual > indice ? indiceAtual - 1 : indiceAtual])));
        toast.success('Seção ILUSTRAÇÕES removida', {
          action: {
            label: 'Desfazer',
            onClick: () => {
              if (!sessaoAtual(sessaoInicial) || laudoAtualRef.current !== editando.id) return;
              if (secoesAtuaisRef.current.some(secao => secao.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES')) {
                toast.error('A seção ILUSTRAÇÕES já foi recriada. A exclusão anterior não pode ser desfeita automaticamente.');
                return;
              }
              const secoesAntesDaRestauracao = secoesAtuaisRef.current;
              const conteudosAntesDaRestauracao = new Map<number, string>();
              for (let indiceAtual = 0; indiceAtual < secoesAntesDaRestauracao.length; indiceAtual++) {
                const editorAtual = obterEditorTinyMce(`secao-${indiceAtual}`);
                if (editorAtual?.getBody()) conteudosAntesDaRestauracao.set(indiceAtual, editorAtual.getContent());
              }
              const restaurarSecao = (atuais: SecaoEditor[]) => {
                const restauradas = atuais.map((secao, indiceAtual) => {
                  const anterior = secoesAntesDaRestauracao[indiceAtual];
                  const html = conteudosAntesDaRestauracao.get(indiceAtual);
                  return anterior && secao.id === anterior.id && secao.titulo === anterior.titulo && html !== undefined ? { ...secao, conteudo: html } : secao;
                });
                restauradas.splice(Math.min(indice, restauradas.length), 0, secaoAnterior);
                return restauradas;
              };
              secoesAtuaisRef.current = restaurarSecao(secoesAtuaisRef.current);
              setSecoes(restaurarSecao);
              setSecoesColapsadas(atuais => ({ ...Object.fromEntries(Object.entries(atuais)
                .map(([chave, valor]) => [Number(chave) >= indice ? Number(chave) + 1 : Number(chave), valor])), [indice]: secaoEstavaRecolhida }));
              setSecoesMontadas(atuais => {
                const restauradas = new Set(Array.from(atuais, indiceAtual => indiceAtual >= indice ? indiceAtual + 1 : indiceAtual));
                if (secaoEstavaMontada) restauradas.add(indice);
                return restauradas;
              });
              if (editando?.id) void window.ipcAPI.ilustracoes.arquivarImagem(editando.id, imageId);
            },
          },
        });
      }
      return true;
    },
    onUpdateLegenda: (id, legenda, ocorrenciaId) => {
      const resultado = atualizarLegendaFigura(id, legenda, ocorrenciaId);
      if (!resultado) throw new Error('A legenda da figura não está mais disponível.');
      if (!resultado.alterou) return;
      if (resultado.indiceSecao === null) {
        setSingleEditorHtml(resultado.html);
        setSecoes(parseSingleHtmlToSecoes(resultado.html, secoesAtuaisRef.current));
      } else atualizarConteudoSecao(resultado.indiceSecao, resultado.html);
      registrarAlteracao();
    },
    onReorder: () => {},
    onRefreshHtml: async (restaurarLegendas = false) => {
      const resultado: ResultadoAtualizacaoFiguras = { restauradas: 0, semDescricao: 0, falhasConsulta: 0 };
      const modoInicial = editorMode;
      const laudoIdInicial = editando?.id;
      const obterRaizes = () => modoInicial === 'single'
        ? [{ editor: obterEditorTinyMce('laudo-single-editor'), indice: 0, secao: null }]
        : secoesAtuaisRef.current.map((secao, indice) => ({ editor: obterEditorTinyMce(`secao-${indice}`), indice, secao }));

      const fontesIniciais = obterRaizes();
      for (const fonte of fontesIniciais) fonte.editor?.execCommand('scanAndWrapImages');
      const identificadores = new Map<string, number>();
      const candidatos = new Set<string>();
      for (const fonte of fontesIniciais) {
        const raiz = fonte.editor?.getBody() || new DOMParser().parseFromString(
          modoInicial === 'single' ? singleHtmlAtualRef.current : fonte.secao?.conteudo || '', 'text/html',
        ).body;
        for (const figura of raiz.querySelectorAll<HTMLElement>('.laudo-figure')) {
          const id = figura.getAttribute('data-image-id');
          if (!id) continue;
          identificadores.set(id, (identificadores.get(id) || 0) + 1);
          if (restaurarLegendas && legendaFiguraAusente(figura) && !figura.hasAttribute('data-dummy')
            && !extrairDescricaoFigura(figura.querySelector('img')?.getAttribute('alt') || '')) candidatos.add(id);
        }
      }

      const descricoesPersistidas = new Map<string, string>();
      if (restaurarLegendas && editando?.id) {
        await Promise.all(Array.from(candidatos).filter(id => identificadores.get(id) === 1).map(async id => {
          try {
            const resposta = await window.ipcAPI.ilustracoes.obterImagem(editando.id, id);
            if (!resposta.success) { resultado.falhasConsulta += 1; return; }
            const descricao = extrairDescricaoFigura(resposta.data?.legenda || '');
            if (descricao) descricoesPersistidas.set(id, descricao);
          } catch {
            resultado.falhasConsulta += 1;
          }
        }));
      }

      if (editorModeAtualRef.current !== modoInicial || laudoAtualRef.current !== laudoIdInicial) return resultado;
      const fontesAtuais = obterRaizes();
      const idsAtuais = new Map<string, number>();
      const raizes = fontesAtuais.map(fonte => ({
        ...fonte,
        raiz: fonte.editor?.getBody() || new DOMParser().parseFromString(
          modoInicial === 'single' ? singleHtmlAtualRef.current : fonte.secao?.conteudo || '', 'text/html',
        ).body,
      }));
      for (const { raiz } of raizes) {
        for (const figura of raiz.querySelectorAll<HTMLElement>('.laudo-figure[data-image-id]')) {
          const id = figura.getAttribute('data-image-id');
          if (id) idsAtuais.set(id, (idsAtuais.get(id) || 0) + 1);
        }
      }

      let numero = 0;
      let alterou = false;
      const novasSecoes = [...secoesAtuaisRef.current];
      for (const { editor, indice, secao, raiz } of raizes) {
        const figuras = Array.from(raiz.querySelectorAll<HTMLElement>('.laudo-figure'));
        const numeroInicial = numero;
        numero += figuras.length;
        const aplicar = () => {
          for (const [indiceFigura, figura] of figuras.entries()) {
            const numeroFigura = numeroInicial + indiceFigura + 1;
            if (restaurarLegendas && legendaFiguraAusente(figura)) {
              const id = figura.getAttribute('data-image-id') || '';
              const descricaoAlt = extrairDescricaoFigura(figura.querySelector('img')?.getAttribute('alt') || '');
              const descricao = descricaoAlt || (idsAtuais.get(id) === 1 ? descricoesPersistidas.get(id) || '' : '');
              if (restaurarLegendaFigura(figura, numeroFigura, descricao)) {
                resultado.restauradas += 1;
                if (!descricao) resultado.semDescricao += 1;
                alterou = true;
              }
            } else if (atualizarNumeroFigura(figura, numeroFigura)) {
              alterou = true;
            }
          }
        };
        if (editor && editor.getBody() === raiz) editor.undoManager.transact(aplicar);
        else aplicar();

        if (modoInicial === 'multi' && secao && novasSecoes[indice]?.id === secao.id) {
          novasSecoes[indice] = { ...novasSecoes[indice], conteudo: editor?.getBody() === raiz ? editor.getContent() : raiz.innerHTML };
        }
      }

      if (modoInicial === 'single') {
        const html = fontesAtuais[0].editor?.getContent() || raizes[0]?.raiz.innerHTML || singleHtmlAtualRef.current;
        setSingleEditorHtml(html);
        setSecoes(parseSingleHtmlToSecoes(html, secoesAtuaisRef.current));
      } else {
        setSecoes(novasSecoes);
      }
      if (alterou) registrarAlteracao();
      void reconciliarImagensDoEditor().catch(error => {
        toast.error(obterMensagemErro(error, 'Não foi possível vincular as imagens do editor ao laudo.'));
      });
      return resultado;
    },
    onInsertAll: async (imagens) => {
      if (!editando?.id) throw new Error('O laudo não está mais aberto.');
      const resultado: ResultadoInsercaoFiguras = { inseridas: [], falhas: [] };
      if (imagens.length === 0) return resultado;
      const sessaoInicial = obterSessao();
      const indiceIlustracoes = secoesAtuaisRef.current.findIndex(secao => secao.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES');
      const editorDestino = editorMode === 'single' ? obterEditorTinyMce('laudo-single-editor') : indiceIlustracoes >= 0 ? obterEditorTinyMce(`secao-${indiceIlustracoes}`) : null;
      const largura = Math.max(1, editorDestino?.getBody()?.clientWidth || 800);
      const preparadas: FiguraInserida[] = [];
      for (const imagem of imagens) {
        let resposta;
        try {
          resposta = await window.ipcAPI.ilustracoes.prepararInsercao(editando.id, imagem.id, largura, largura * 0.75, window.devicePixelRatio || 1);
        } catch (erro: unknown) {
          if (!sessaoAtual(sessaoInicial)) throw new Error('A sessão do laudo foi encerrada.');
          resultado.falhas.push({ imagemId: imagem.id, mensagem: obterMensagemErro(erro, 'Não foi possível preparar a imagem.') });
          continue;
        }
        if (!sessaoAtual(sessaoInicial) || laudoAtualRef.current !== editando.id || editorModeAtualRef.current !== editorMode) throw new Error('A sessão ou o modo de edição do laudo mudou.');
        if (!resposta.success || !resposta.data) {
          resultado.falhas.push({ imagemId: imagem.id, mensagem: resposta.error || 'Não foi possível preparar a imagem.' });
          continue;
        }
        preparadas.push({ url: resposta.data.previaDataUri, id: imagem.id, legenda: imagem.legenda, previa: true, tratamentos: resposta.data.tratamentos ?? imagem.tratamentos });
      }
      if (preparadas.length === 0) return resultado;
      let idsAplicados: string[];
      if (editorMode === 'single') {
        const editor = obterEditorTinyMce('laudo-single-editor');
        if (!editor) {
          resultado.falhas.push(...preparadas.map(imagem => ({ imagemId: imagem.id, mensagem: 'Editor não encontrado.' })));
          return resultado;
        }
        const aplicacao = inserirFigurasDocumentoUnico(editor, preparadas, secoes, parseSingleHtmlToSecoes, buildSingleHtmlFromSecoes);
        idsAplicados = aplicacao.idsAplicados;
        resultado.falhas.push(...preparadas.filter(imagem => !idsAplicados.includes(imagem.id)).map(imagem => ({ imagemId: imagem.id, mensagem: 'O editor não confirmou a inserção.' })));
        if (idsAplicados.length > 0) {
          setSingleEditorHtml(aplicacao.html);
          setSecoes(parseSingleHtmlToSecoes(aplicacao.html, aplicacao.secoes));
        }
      } else {
        const aplicacao = aplicarFigurasNoEditor('insertAll', preparadas);
        idsAplicados = aplicacao.idsAplicados;
        resultado.falhas.push(...aplicacao.falhas);
      }
      if (idsAplicados.length > 0) toast.success(`${idsAplicados.length} imagem(ns) inserida(s) na seção ILUSTRAÇÕES`);
      consumirFigurasDevolvidas(idsAplicados);
      resultado.inseridas = idsAplicados;
      return resultado;
    },
    onSyncToggle: (enabled) => { setSyncEnabled(enabled); },
    onScrollToFigure: (imageId, ocorrenciaId) => { handleScrollToFigure(imageId, ocorrenciaId); },
    onGerarLegenda: (imageId, modelo) => gerarLegendaImagem(imageId, modelo),
    // Comparação e escrita na mesma operação da fila: nada se intromete entre as duas.
    onAplicarLegenda: async (imageId, esperada, nova, ocorrenciaId) => {
      const alvo = conferirLegendaFigura(imageId, esperada, ocorrenciaId);
      if (!alvo) return false;
      await operacoesFigurasRef.current.onUpdateLegenda(imageId, nova, alvo.ocorrenciaId);
      return true;
    },
    onDescreverFigura: (imageId, ocorrenciaId) => { assistente.descreverFiguraDoLaudo(imageId, ocorrenciaId); },
    onReplaceImage: async (imageId, imagem, indice) => {
      if (!editando?.id) return false;
      const sessaoInicial = obterSessao();
      const preparacao = await window.ipcAPI.ilustracoes.prepararInsercao(editando.id, imagem.id, 800, 600, window.devicePixelRatio || 1);
      if (!sessaoAtual(sessaoInicial) || laudoAtualRef.current !== editando.id || editorModeAtualRef.current !== editorMode) return false;
      if (!preparacao.success || !preparacao.data) {
        toast.error(preparacao.error || 'Não foi possível gerar a prévia da figura.');
        return false;
      }
      const substituida = substituirFiguraNoDocumento(imageId, { ...imagem, tratamentos: preparacao.data.tratamentos ?? imagem.tratamentos }, preparacao.data.previaDataUri, indice, false, imagem.legendaSubstituicao);
      if (substituida) removerFiguraIndicada(imageId);
      return substituida;
    },
    onEditImage: async (indice, imagem, imagemOrigemId, imagemAnteriorId) => {
      if (!editando?.id) throw new Error('Laudo não está aberto.');
      const sessaoInicial = obterSessao();
      const preparacao = await window.ipcAPI.ilustracoes.prepararInsercao(editando.id, imagem.id, 800, 600, window.devicePixelRatio || 1);
      if (!sessaoAtual(sessaoInicial) || laudoAtualRef.current !== editando.id || editorModeAtualRef.current !== editorMode) {
        throw new Error('A sessão ou o modo de edição do laudo mudou.');
      }
      if (!preparacao.success || !preparacao.data) throw new Error(preparacao.error || 'Não foi possível preparar a prévia da imagem editada.');
      if (!substituirFiguraNoDocumento(imagemAnteriorId, { ...imagem, imagemOrigemId, tratamentos: preparacao.data.tratamentos }, preparacao.data.previaDataUri, indice, true)) {
        throw new Error('A figura mudou ou não está mais disponível. Abra a edição novamente.');
      }
    },
    onPrevisualizarAlturaPar: (indice, alturaPercentual, ocorrenciaId) => {
      if (haOperacoesPendentes() || !alturaParFigurasValida(alturaPercentual)) return;
      const alvo = obterAlvoFigura(indice, ocorrenciaId);
      alvo?.editor?.execCommand('previsualizarAlturaParFiguras', false, { figureElement: alvo.figura, alturaPercentual });
    },
    onConfirmarAlturaPar: (indice, alturaPercentual, ocorrenciaId) => {
      if (!alturaParFigurasValida(alturaPercentual)) return false;
      return ajustarParFigura(indice, ocorrenciaId, { tipo: 'altura', valor: alturaPercentual });
    },
    onDefinirAjusteVisualPar: (indice, ajusteVisual, ocorrenciaId) => {
      if (!ajusteVisualParFigurasValido(ajusteVisual)) return false;
      return ajustarParFigura(indice, ocorrenciaId, { tipo: 'visual', valor: ajusteVisual });
    },
    onReorganizarFigura: (ocorrenciaId, acao) => registrarAjusteFiguras(reorganizarNoControle(ocorrenciaId, acao)),
    onCancelarAlturaPar: (indice, ocorrenciaId) => {
      const alvo = obterAlvoFigura(indice, ocorrenciaId);
      alvo?.editor?.execCommand('cancelarPrevisualizacaoAlturaParFiguras', false, { figureElement: alvo.figura });
    },
    syncCurrentState: (resultadoAtualizacao, resultadoOperacao) => {
      window.ipcAPI.ilustracoes.syncToPanel({
        sessaoId: sessaoEditor,
        figurasNoEditor: extrairFigurasDoEditor(),
        figurasDevolvidas: obterFigurasDevolvidas(),
        imagensProtegidas: obterImagensProtegidas(),
        syncEnabled,
        figuraAtivaId,
        figuraAtivaOcorrenciaId,
        legendaIaBloqueada,
        tema: document.body.classList.contains('dark') ? 'dark' : 'light',
        resultadoAtualizacao,
        resultadoOperacao,
      });
    },
  };

  const operacoesFigurasRef = useRef(panelCallbacksRef.current);
  operacoesFigurasRef.current = { ...panelCallbacksRef.current };
  const callbacksFiguras = panelCallbacksRef.current;
  callbacksFiguras.onExcluirArquivo = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => {
      if (!sessaoAtual(sessao)) throw new Error('A sessão do laudo foi encerrada.');
      return await operacoesFigurasRef.current.onExcluirArquivo(...args);
    });
  };
  callbacksFiguras.onInsertImage = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => sessaoAtual(sessao) && await operacoesFigurasRef.current.onInsertImage(...args));
  };
  callbacksFiguras.onInsertAll = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => {
      if (!sessaoAtual(sessao)) throw new Error('A sessão do laudo foi encerrada.');
      return await operacoesFigurasRef.current.onInsertAll(...args);
    });
  };
  callbacksFiguras.onDeleteImage = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => sessaoAtual(sessao) && await operacoesFigurasRef.current.onDeleteImage(...args));
  };
  callbacksFiguras.onReplaceImage = (...args) => {
    const sessao = sessaoEditor;
    return executarOperacaoFigura(async () => sessaoAtual(sessao) && await operacoesFigurasRef.current.onReplaceImage(...args));
  };
  callbacksFiguras.onEditImage = (...args) => {
    const sessao = sessaoEditor;
    return executarOperacaoFigura(async () => {
      if (!sessaoAtual(sessao)) throw new Error('A sessão do laudo foi encerrada.');
      await operacoesFigurasRef.current.onEditImage(...args);
    });
  };
  callbacksFiguras.onUpdateLegenda = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => {
      if (!sessaoAtual(sessao)) throw new Error('A sessão do laudo foi encerrada.');
      await operacoesFigurasRef.current.onUpdateLegenda(...args);
    });
  };
  callbacksFiguras.onAplicarLegenda = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => {
      if (!sessaoAtual(sessao)) throw new Error('A sessão do laudo foi encerrada.');
      return await operacoesFigurasRef.current.onAplicarLegenda(...args);
    });
  };
  callbacksFiguras.onRefreshHtml = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => {
      if (!sessaoAtual(sessao)) return { restauradas: 0, semDescricao: 0, falhasConsulta: 0, erro: 'A sessão do laudo foi encerrada.' };
      return await operacoesFigurasRef.current.onRefreshHtml(...args);
    });
  };
  callbacksFiguras.onConfirmarAlturaPar = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => sessaoAtual(sessao) && await operacoesFigurasRef.current.onConfirmarAlturaPar(...args));
  };
  callbacksFiguras.onDefinirAjusteVisualPar = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => sessaoAtual(sessao) && await operacoesFigurasRef.current.onDefinirAjusteVisualPar(...args));
  };

  callbacksFiguras.onReorganizarFigura = (...args) => {
    const sessao = obterSessao();
    return executarOperacaoFigura(async () => sessaoAtual(sessao) && await operacoesFigurasRef.current.onReorganizarFigura(...args));
  };

  const solicitarExclusaoFigura = (imagemId: string, ocorrenciaId: string) => {
    if (!window.confirm('Deseja remover esta figura do laudo?')) return;
    void panelCallbacksRef.current.onDeleteImage(imagemId, undefined, ocorrenciaId).then(removida => {
      if (!removida) toast.error('A figura não está mais disponível no documento.');
    }).catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível remover a figura.')));
  };

  useEffect(() => {
    if (!panelPoppedOut) return;
    const timer = setTimeout(() => {
      window.ipcAPI.ilustracoes.syncToPanel({
        sessaoId: sessaoEditor,
        figurasNoEditor: extrairFigurasDoEditor(),
        figurasDevolvidas: obterFigurasDevolvidas(),
        imagensProtegidas: obterImagensProtegidas(),
        syncEnabled,
        figuraAtivaId,
        figuraAtivaOcorrenciaId,
        legendaIaBloqueada,
        tema: document.body.classList.contains('dark') ? 'dark' : 'light',
      });
    }, 100);
    return () => clearTimeout(timer);
  }, [panelPoppedOut, sessaoEditor, extrairFigurasDoEditor, obterFigurasDevolvidas, obterImagensProtegidas, syncEnabled, figuraAtivaId, figuraAtivaOcorrenciaId, legendaIaBloqueada, revisaoFiguras]);

  useEffect(() => {
    if (!panelPoppedOut) return;
    return window.ipcAPI.ilustracoes.onPanelAction((action: string, ...args: unknown[]) => {
      const cbs = panelCallbacksRef.current;
      switch (action) {
        case 'solicitarOperacao': {
          const [solicitacaoId, laudoId, sessaoId, operacao, ...parametros] = args;
          if (!isString(solicitacaoId) || !isString(laudoId) || typeof sessaoId !== 'number' || !isString(operacao)) break;
          const executar = async (): Promise<ResultadoOperacaoPainelFiguras['valor']> => {
            if (laudoAtualRef.current !== laudoId || !sessaoAtual(sessaoId)) throw new Error('A sessão do laudo foi encerrada.');
            if (operacao === 'insertImage' && isString(parametros[0]) && isString(parametros[1]) && isString(parametros[2])) {
              return await cbs.onInsertImage(parametros[0], parametros[1], parametros[2]);
            }
            if (operacao === 'insertAll' && Array.isArray(parametros[0]) && parametros[0].every(isImagemLaudo)) {
              return await cbs.onInsertAll(parametros[0]);
            }
            if (operacao === 'deleteImage' && isString(parametros[0])) {
              return await cbs.onDeleteImage(parametros[0], typeof parametros[1] === 'number' ? parametros[1] : undefined, isString(parametros[2]) ? parametros[2] : undefined);
            }
            if (operacao === 'deleteFile' && isString(parametros[0])) {
              return await cbs.onExcluirArquivo(parametros[0]);
            }
            if (operacao === 'updateLegenda' && isString(parametros[0]) && isString(parametros[1])) {
              await cbs.onUpdateLegenda(parametros[0], parametros[1], isString(parametros[2]) ? parametros[2] : undefined);
              return true;
            }
            if (operacao === 'replaceImage' && isString(parametros[0]) && isImagemLaudo(parametros[1])) {
              return await cbs.onReplaceImage(parametros[0], parametros[1], typeof parametros[2] === 'number' ? parametros[2] : undefined);
            }
            if (operacao === 'editImage' && typeof parametros[0] === 'number' && isImagemLaudo(parametros[1]) && isString(parametros[2]) && isString(parametros[3])) {
              await cbs.onEditImage(parametros[0], parametros[1], parametros[2], parametros[3]);
              return true;
            }
            if (operacao === 'generateCaption' && isString(parametros[0])) return await cbs.onGerarLegenda(parametros[0], isString(parametros[1]) ? parametros[1] : undefined);
            if (operacao === 'applyCaption' && isString(parametros[0]) && isString(parametros[1]) && isString(parametros[2])) {
              return await cbs.onAplicarLegenda(parametros[0], parametros[1], parametros[2], isString(parametros[3]) ? parametros[3] : undefined);
            }
            if (operacao === 'describeFigure' && isString(parametros[0])) {
              cbs.onDescreverFigura(parametros[0], isString(parametros[1]) ? parametros[1] : undefined);
              return true;
            }
            if (operacao === 'cancelAi') {
              await cancelarOperacaoEmAndamento();
              return true;
            }
            if (operacao === 'refreshHtml' && typeof parametros[0] === 'boolean') return await cbs.onRefreshHtml(parametros[0]);
            if (operacao === 'commitPairHeight' && typeof parametros[0] === 'number' && Number.isInteger(parametros[0]) && alturaParFigurasValida(parametros[1])) {
              return await cbs.onConfirmarAlturaPar(parametros[0], parametros[1], isString(parametros[2]) ? parametros[2] : undefined);
            }
            if (operacao === 'setPairVisualMode' && typeof parametros[0] === 'number' && Number.isInteger(parametros[0]) && ajusteVisualParFigurasValido(parametros[1])) {
              return await cbs.onDefinirAjusteVisualPar(parametros[0], parametros[1], isString(parametros[2]) ? parametros[2] : undefined);
            }
            throw new Error('Operação de figura inválida.');
          };
          void executar().then(valor => {
            panelCallbacksRef.current.syncCurrentState(undefined, { solicitacaoId, sucesso: true, valor });
          }).catch((erro: unknown) => {
            panelCallbacksRef.current.syncCurrentState(undefined, { solicitacaoId, sucesso: false, erro: obterMensagemErro(erro, 'Não foi possível aplicar a operação no editor.') });
          });
          break;
        }
        case 'insertImage':
          if (isString(args[0]) && isString(args[1]) && isString(args[2])) {
            void Promise.resolve(cbs.onInsertImage(args[0], args[1], args[2]))
              .catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível inserir a imagem.')));
          }
          break;
        case 'deleteImage':
          if (isString(args[0])) void cbs.onDeleteImage(args[0], typeof args[1] === 'number' ? args[1] : undefined, isString(args[2]) ? args[2] : undefined);
          break;
        case 'updateLegenda':
          if (isString(args[0]) && isString(args[1])) void Promise.resolve(cbs.onUpdateLegenda(args[0], args[1], isString(args[2]) ? args[2] : undefined)).catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível atualizar a legenda.')));
          break;
        case 'reorder':
          if (isImagemLaudoArray(args[0])) cbs.onReorder(args[0]);
          break;
        case 'refreshHtml':
          void cbs.onRefreshHtml(args[0] === true).then(resultado => {
            if (args[0] === true) cbs.syncCurrentState(resultado);
          }).catch((erro: unknown) => {
            if (args[0] === true) cbs.syncCurrentState({
              restauradas: 0,
              semDescricao: 0,
              falhasConsulta: 0,
              erro: obterMensagemErro(erro, 'Não foi possível atualizar as figuras.'),
            });
          });
          break;
        case 'insertAll':
          if (isImagemLaudoArray(args[0])) cbs.onInsertAll(args[0]);
          break;
        case 'syncToggle':
          if (isBoolean(args[0])) cbs.onSyncToggle(args[0]);
          break;
        case 'previewPairHeight':
          if (typeof args[0] === 'number' && alturaParFigurasValida(args[1])) {
            cbs.onPrevisualizarAlturaPar(args[0], args[1], isString(args[2]) ? args[2] : undefined);
          }
          break;
        case 'commitPairHeight':
          if (typeof args[0] === 'number' && alturaParFigurasValida(args[1])) {
            void Promise.resolve(cbs.onConfirmarAlturaPar(args[0], args[1], isString(args[2]) ? args[2] : undefined)).catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível ajustar as figuras.')));
          }
          break;
        case 'cancelPairHeight':
          if (typeof args[0] === 'number') cbs.onCancelarAlturaPar(args[0], isString(args[1]) ? args[1] : undefined);
          break;
        case 'setPairVisualMode':
          if (typeof args[0] === 'number' && ajusteVisualParFigurasValido(args[1])) {
            void Promise.resolve(cbs.onDefinirAjusteVisualPar(args[0], args[1], isString(args[2]) ? args[2] : undefined)).catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível ajustar as figuras.')));
          }
          break;
        case 'scrollToFigure':
          if (isString(args[0])) cbs.onScrollToFigure(args[0], isString(args[1]) ? args[1] : undefined);
          break;
        case 'replaceImage':
          if (isString(args[0]) && isImagemLaudo(args[1])) {
            void Promise.resolve(cbs.onReplaceImage(args[0], args[1], typeof args[2] === 'number' ? args[2] : undefined))
              .catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível substituir a figura.')));
          }
          break;
        case 'editImage':
          if (typeof args[0] === 'number' && isImagemLaudo(args[1]) && isString(args[2]) && isString(args[3])) {
            void Promise.resolve(cbs.onEditImage(args[0], args[1], args[2], args[3]))
              .catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível aplicar o recorte.')));
          }
          break;
        case 'generateCaption':
          if (isString(args[0])) {
            void cbs.onGerarLegenda(args[0])
              .catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível gerar a legenda.')));
          }
          break;
        case 'ready': cbs.syncCurrentState(); break;
        case 'popIn':
          setPanelPoppedOut(false);
          fecharAssistente();
          setIlustracoesPanelOpen(true);
          setPanelCollapsed(false);
          toast.info('Painel de ilustrações retornou ao editor');
          break;
      }
    });
  }, [cancelarOperacaoEmAndamento, fecharAssistente, panelPoppedOut, sessaoAtual]);

  useEffect(() => {
    if (!panelPoppedOut) return;
    return window.ipcAPI.ilustracoes.onPanelClosed(() => {
      setPanelPoppedOut(false);
      toast.info('Painel de ilustrações fechado');
    });
  }, [panelPoppedOut]);

  const handlePopOut = () => {
    if (!editando?.id) return;
    fecharAssistente();
    setIlustracoesPanelOpen(false);
    setPanelPoppedOut(true);
    window.ipcAPI.ilustracoes.openPanel(editando.id, editando.rep_numero);

    panelCallbacksRef.current.syncCurrentState();
    setTimeout(() => panelCallbacksRef.current.syncCurrentState(), 300);
    setTimeout(() => panelCallbacksRef.current.syncCurrentState(), 700);

    toast.info('Painel de ilustrações movido para janela separada');
  };

  const abrirPainelIlustracoes = () => {
    fecharAssistente();
    if (panelPoppedOut) {
      window.ipcAPI.ilustracoes.closePanel();
      setPanelPoppedOut(false);
    }
    setIlustracoesPanelOpen(true);
    setPanelCollapsed(false);
  };

  // O editor guarda o callback da montagem; a ref mantém o estado atual do painel.
  const assistenteVisivelRef = useRef(false);
  assistenteVisivelRef.current = assistente.aberto && !panelCollapsed;
  const abrirIlustracoesPorFigura = () => {
    if (!assistenteVisivelRef.current) abrirPainelIlustracoes();
  };

  const solicitarAcaoFiguraNoPainel = (pedido: PedidoFiguraPainel) => {
    setAcaoFiguraSolicitada(pedido);
    setFiguraAtivaId(pedido.imagemId);
    setFiguraAtivaOcorrenciaId(pedido.ocorrenciaId ?? null);
    abrirPainelIlustracoes();
  };
  const consumirAcaoFigura = useCallback(() => setAcaoFiguraSolicitada(null), []);

  const controlesFigura: ControlesFiguraLaudo = {
    iaBloqueada: legendaIaBloqueada,
    ampliar: ocorrenciaId => setFiguraAmpliadaId(ocorrenciaId),
    solicitarNoPainel: solicitarAcaoFiguraNoPainel,
    descrever: (imagemId, ocorrenciaId) => panelCallbacksRef.current.onDescreverFigura(imagemId, ocorrenciaId),
    reorganizar: (ocorrenciaId, acao) => {
      void Promise.resolve(panelCallbacksRef.current.onReorganizarFigura(ocorrenciaId, acao)).then(aplicada => {
        if (!aplicada) toast.error('Não foi possível reorganizar: a figura mudou ou não está mais disponível.');
      }).catch((erro: unknown) => toast.error(obterMensagemErro(erro, 'Não foi possível reorganizar as figuras.')));
    },
    remover: solicitarExclusaoFigura,
  };

  const handleToggleIlustracoes = () => {
    fecharAssistente();
    if (panelPoppedOut) {
      window.ipcAPI.ilustracoes.closePanel();
      setPanelPoppedOut(false);
      setIlustracoesPanelOpen(true);
      setPanelCollapsed(false);
    } else {
      const next = !iluminacoesPanelOpen;
      setIlustracoesPanelOpen(next);
      if (next) setPanelCollapsed(false);
    }
  };

  const handlePreview = async () => {
    if (!editando) return;
    try {
      setCarregandoPreview(true);
      setError(null);
      setErroPdf(null);
      setPreviewOpen(false);
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl('');
      const secoesAtuais = editorMode === 'multi' ? obterSecoesAtuaisDoEditor() : conferirTabelasEditores(true);
      
      // 1. Buscar dados da REP para placeholders
      const rRep = await window.ipcAPI.rep.findById(editando.rep_id);
      if (!rRep.success || !rRep.data) {
        setError('Erro ao carregar dados da REP para o preview');
        return;
      }

      // 1a. Buscar dados de relacionamento para placeholders como solicitante_nome, tipo_exame_nome
      const repData = rRep.data;
      let solicitanteNome = '';
      let tipoExameNome = '';
      let tipoExameCodigo = '';

      if (repData.solicitante_id) {
        try {
          const rSol = await window.ipcAPI.solicitante.findById(repData.solicitante_id);
          if (rSol.success && rSol.data) {
            solicitanteNome = rSol.data.nome || '';
          }
        } catch { /* silencioso: placeholder fica vazio */ }
      }

      if (repData.tipo_exame_id) {
        try {
          const rTipo = await window.ipcAPI.tipoExame.findById(repData.tipo_exame_id);
          if (rTipo.success && rTipo.data) {
            tipoExameNome = rTipo.data.nome || '';
            tipoExameCodigo = rTipo.data.codigo || '';
          }
        } catch { /* silencioso: placeholder fica vazio */ }
      }

      const margensTabelas = await getMargens();
      const preferenciasGdl = await obterPreferenciasAmbienteGdlEstritas().catch(() => null);
      const sessaoPlaceholders = criarSessaoPlaceholders({
        larguraUtilTabelasCm: 21 - margensTabelas.left - margensTabelas.right,
        ambienteGdl: preferenciasGdl?.ambiente ?? null,
        repData,
        solicitanteNome,
        tipoExameNome,
        tipoExameCodigo,
        placeholdersPersonalizados: placeholders,
      });

      // Usar a apresentação preservada na criação do laudo.
      const { headerTemplate, cabecalhoPrimeiraPagina, fechamentoHtml } = await buildPdfHeaderConfig({
        numeroRepFallback: repData.numero || '',
        usarCopiaLaudo: true,
        apresentacaoJson: editando.apresentacao_json,
        sessao: sessaoPlaceholders,
        estrito: true,
      });

      // 3. Resolver só o corpo: cabeçalho e fechamento já chegam resolvidos e
      // uma nova passada varreria os valores inseridos.
      const corpoResolvido = sessaoPlaceholders.aplicarEmHtml(ocultarTitulosSecoesNaSaida(montarHtmlEstruturalAtual(secoesAtuais)));
      const htmlResolvido = renumerarTabelasHtml(montarCabecalhoPrimeiraPagina(cabecalhoPrimeiraPagina) + corpoResolvido + fechamentoHtml);

      // 6. Gerar PDF via IPC
      const nomeArquivo = obterNomeArquivoLaudo(repData.numero || editando.rep_numero, 'pdf');
      const htmlImpressao = await resolverImagensImpressaoLaudo(htmlResolvido, editando.id, margensTabelas);
      const result = await window.ipcAPI.template.previewPDF(htmlImpressao, await getMargens(), headerTemplate || undefined, nomeArquivo);
      if (result.success && result.data) {
        const byteChars = atob(result.data);
        const byteNums = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
          byteNums[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        
        if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
        setPreviewBlobUrl(url);
        setNomeArquivoPreview(nomeArquivo);
        setPreviewOpen(true);
      } else {
        mostrarFalhaPdf(result.falhaPdf, () => { void handlePreview(); });
      }
    } catch (e: unknown) {
      mostrarFalhaPdf(e instanceof ErroCabecalhoPdf || e instanceof ErroPreparacaoImagemPdf ? e.falhaPdf : undefined, () => { void handlePreview(); });
    } finally {
      setCarregandoPreview(false);
    }
  };

  const handleListaPreview = useCallback(async (laudo: LaudoItem) => {
    setNumeroRepListaPreview(laudo.rep_numero);
    try {
      setListaPreviewLoading(true);
      setError(null);
      setErroPdf(null);
      setListaPreviewOpen(false);
      if (listaPreviewBlobUrl) URL.revokeObjectURL(listaPreviewBlobUrl);
      setListaPreviewBlobUrl('');

      const [laudoCompleto, rRep] = await Promise.all([
        buscarConteudoLaudo(laudo.id),
        window.ipcAPI.rep.findById(laudo.rep_id),
      ]);
      if (!rRep.success || !rRep.data) {
        informarErroLista('Erro ao carregar dados da REP para o preview');
        return;
      }
      const repData = rRep.data;

      const sessaoPlaceholders = await montarSessaoPlaceholdersDaRep(repData, placeholders, 'preview');

      const { headerTemplate, cabecalhoPrimeiraPagina, fechamentoHtml } = await buildPdfHeaderConfig({
        numeroRepFallback: repData.numero || '',
        usarCopiaLaudo: true,
        apresentacaoJson: laudoCompleto.apresentacao_json,
        sessao: sessaoPlaceholders,
        estrito: true,
      });

      const corpo = reindexarFiguras(ocultarTitulosSecoesNaSaida(reindexarHtmlEstrutural(laudoCompleto.conteudo || '<p>&nbsp;</p>')));
      const corpoResolvido = sessaoPlaceholders.aplicarEmHtml(corpo);
      const html = renumerarTabelasHtml(montarCabecalhoPrimeiraPagina(cabecalhoPrimeiraPagina) + corpoResolvido + fechamentoHtml);

      const margins = await getMargens();
      const nomeArquivo = obterNomeArquivoLaudo(repData.numero || laudo.rep_numero, 'pdf');
      const htmlImpressao = await resolverImagensImpressaoLaudo(html, laudo.id, margins);
      const result = await window.ipcAPI.template.previewPDF(htmlImpressao, margins, headerTemplate || undefined, nomeArquivo);

      if (result.success && result.data) {
        const byteChars = atob(result.data);
        const byteNums = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i);
        const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/pdf' });
        if (listaPreviewBlobUrl) URL.revokeObjectURL(listaPreviewBlobUrl);
        const url = URL.createObjectURL(blob);
        setListaPreviewBlobUrl(url);
        setNomeArquivoListaPreview(nomeArquivo);
        setListaPreviewOpen(true);
      } else {
        mostrarFalhaPdf(result.falhaPdf, () => { void handleListaPreview(laudo); });
        toast.error('Não foi possível gerar o PDF do laudo. Veja os detalhes no topo da lista.');
      }
    } catch (e: unknown) {
      mostrarFalhaPdf(e instanceof ErroCabecalhoPdf || e instanceof ErroPreparacaoImagemPdf ? e.falhaPdf : undefined, () => { void handleListaPreview(laudo); });
      toast.error('Não foi possível gerar o PDF do laudo. Veja os detalhes no topo da lista.');
    } finally {
      setListaPreviewLoading(false);
    }
  }, [listaPreviewBlobUrl, placeholders, mostrarFalhaPdf, informarErroLista]);

  const baixarPdfVisualizado = (url: string, nomeArquivo: string) => {
    if (!url) return;

    const link = document.createElement('a');
    link.href = url;
    link.download = nomeArquivo;
    link.click();
    link.remove();
  };

  const handleExportar = async (formato: 'pdf' | 'docx' | 'odt' | 'bkp') => {
    if (!editando) return;
    let toastId: string | number | undefined;
    try {
      setExportando(true);
      setError(null);
      setErroPdf(null);
      if (formato === 'bkp') {
        if (estadoSalvamento !== 'salvo' && !(await handleSalvar())) return;
        setExportarBkpAberto(true);
        return;
      }

      const labelFormato = formato === 'pdf' ? 'PDF' : formato === 'docx' ? 'Word (.docx)' : 'ODT (.odt)';
      toastId = toast.loading(`Exportando laudo como ${labelFormato}...`);

      const rRep = await window.ipcAPI.rep.findById(editando.rep_id);
      if (!rRep.success || !rRep.data) {
        setError('Erro ao carregar dados da REP para exportação');
        return;
      }
      const repData = rRep.data;

      let solicitanteNome = '';
      let tipoExameNome = '';
      let tipoExameCodigo = '';
      if (repData.solicitante_id) {
        try {
          const rSol = await window.ipcAPI.solicitante.findById(repData.solicitante_id);
          if (rSol.success && rSol.data) solicitanteNome = rSol.data.nome || '';
        } catch (erro) {
          window.ipcAPI.logWarning('laudo', `Solicitante indisponível na exportação: ${obterMensagemErro(erro, 'erro inesperado')}`);
        }
      }
      if (repData.tipo_exame_id) {
        try {
          const rTipo = await window.ipcAPI.tipoExame.findById(repData.tipo_exame_id);
          if (rTipo.success && rTipo.data) {
            tipoExameNome = rTipo.data.nome || '';
            tipoExameCodigo = rTipo.data.codigo || '';
          }
        } catch (erro) {
          window.ipcAPI.logWarning('laudo', `Tipo de exame indisponível na exportação: ${obterMensagemErro(erro, 'erro inesperado')}`);
        }
      }

      const margensTabelas = await getMargens();
      const preferenciasGdl = await obterPreferenciasAmbienteGdlEstritas().catch(() => null);
      const sessaoPlaceholders = criarSessaoPlaceholders({
        larguraUtilTabelasCm: 21 - margensTabelas.left - margensTabelas.right,
        ambienteGdl: preferenciasGdl?.ambiente ?? null,
        repData,
        solicitanteNome,
        tipoExameNome,
        tipoExameCodigo,
        placeholdersPersonalizados: placeholders,
      });

      const { headerTemplate, cabecalhoPrimeiraPagina, fechamentoHtml } = await buildPdfHeaderConfig({
        numeroRepFallback: repData.numero || '',
        usarCopiaLaudo: true,
        apresentacaoJson: editando.apresentacao_json,
        sessao: sessaoPlaceholders,
        estrito: formato === 'pdf',
      });

      const secoesAtuais = editorMode === 'multi' ? obterSecoesAtuaisDoEditor() : conferirTabelasEditores(true);
      const corpoResolvido = sessaoPlaceholders.aplicarEmHtml(ocultarTitulosSecoesNaSaida(montarHtmlEstruturalAtual(secoesAtuais)));
      const htmlResolvido = renumerarTabelasHtml(montarCabecalhoPrimeiraPagina(cabecalhoPrimeiraPagina) + corpoResolvido + fechamentoHtml);

      const htmlImpressao = await resolverImagensImpressaoLaudo(htmlResolvido, editando.id, margensTabelas);
      if (formato === 'pdf') {
        const result = await window.ipcAPI.laudo.exportar({
          laudoId: editando.id,
          formato: 'pdf',
          html: htmlImpressao,
          margens: await getMargens(),
          cabecalhoPaginasHtml: headerTemplate || undefined,
        });
        if (result.success) {
          toast.success('Documento PDF exportado com sucesso', { id: toastId });
        } else if (result.error !== 'Operação cancelada pelo usuário') {
          toast.dismiss(toastId);
          mostrarFalhaPdf(result.falhaPdf, () => { void handleExportar('pdf'); }, result.error);
        } else {
          toast.dismiss(toastId);
        }
      } else if (formato === 'docx') {
        const estrutura = parseHtmlParaEstrutura(htmlImpressao);

        const result = await window.ipcAPI.laudo.exportar({
          laudoId: editando.id,
          formato: 'docx',
          html: htmlImpressao,
          estrutura,
          margens: await getMargens() || undefined,
        });

        if (result.success) {
          toast.success('Documento Word exportado com sucesso', { id: toastId });
        } else if (result.error !== 'Operação cancelada pelo usuário') {
          toast.error(result.error || 'Erro ao exportar DOCX', { id: toastId });
        } else {
          toast.dismiss(toastId);
        }
      } else if (formato === 'odt') {
        const estrutura = parseHtmlParaEstrutura(htmlImpressao);

        const result = await window.ipcAPI.laudo.exportar({
          laudoId: editando.id,
          formato: 'odt',
          html: htmlImpressao,
          estrutura,
          margens: await getMargens() || undefined,
        });

        if (result.success) {
          toast.success('Documento ODT exportado com sucesso', { id: toastId });
        } else if (result.error !== 'Operação cancelada pelo usuário') {
          toast.error(result.error || 'Erro ao exportar ODT', { id: toastId });
        } else {
          toast.dismiss(toastId);
        }
      }
    } catch (e: unknown) {
      if (formato === 'pdf') {
        toast.dismiss(toastId);
        mostrarFalhaPdf(e instanceof ErroCabecalhoPdf || e instanceof ErroPreparacaoImagemPdf ? e.falhaPdf : undefined, () => { void handleExportar('pdf'); });
      } else {
        toast.error('Erro ao exportar: ' + obterMensagemErro(e, 'Erro inesperado'), { id: toastId });
      }
    } finally {
      setExportando(false);
    }
  };

  const montarMapaDaRep = useCallback(async (
    laudo: LaudoItem,
    repData: NonNullable<Awaited<ReturnType<typeof window.ipcAPI.rep.findById>>['data']>,
  ) => {
    let solicitanteNome = '';
    if (repData.solicitante_id) {
      try {
        const rSolicitante = await window.ipcAPI.solicitante.findById(repData.solicitante_id);
        if (rSolicitante.success && rSolicitante.data) solicitanteNome = rSolicitante.data.nome || '';
      } catch {
        // Mantém os demais valores disponíveis quando o relacionamento falha.
      }
    }
    const margensTabelas = await getMargens();
    const preferenciasGdl = await obterPreferenciasAmbienteGdlEstritas().catch(() => null);
    return construirMapaPlaceholdersResolvidos({
      larguraUtilTabelasCm: 21 - margensTabelas.left - margensTabelas.right,
      ambienteGdl: preferenciasGdl?.ambiente ?? null,
      repData,
      solicitanteNome,
      tipoExameNome: laudo.tipo_exame_nome,
      tipoExameCodigo: laudo.tipo_exame_codigo,
      placeholdersPersonalizados: placeholders,
    });
  }, [placeholders]);

  const aplicarCamposEspecificosDaRep = useCallback((laudo: LaudoItem, camposEspecificos: string | null | undefined) => {
    if (!camposEspecificos) {
      setExameCamposEspecificos(undefined);
      return;
    }
    const codigo = codigoExameParaFormulario(laudo.tipo_exame_codigo ?? '');
    const parsed: unknown = JSON.parse(camposEspecificos);
    setExameCamposEspecificos(isRecord(parsed)
      ? (codigo === 'B-601' && isRecord(parsed.b601) ? parsed.b601 : isRecord(parsed.b602) ? parsed.b602 : isRecord(parsed.i801) ? parsed.i801 : parsed)
      : undefined);
  }, []);

  /** Relê a REP sem reabrir o laudo, preservando o rascunho em edição. */
  const recarregarDadosRep = useCallback(async () => {
    if (!editando) return;
    const abertura = aberturaLaudoRef.current;
    try {
      const rRep = await window.ipcAPI.rep.findById(editando.rep_id);
      if (!rRep.success || !rRep.data) throw new Error('REP indisponível');
      const mapa = await montarMapaDaRep(editando, rRep.data);
      if (aberturaLaudoRef.current !== abertura) return;
      setMapaPlaceholdersResolvidos(anterior => anterior.b601_tabela_material_coleta
        ? { ...mapa, b601_tabela_material_coleta: anterior.b601_tabela_material_coleta }
        : mapa);
      aplicarCamposEspecificosDaRep(editando, rRep.data.campos_especificos);
    } catch {
      toast.warning('A REP foi atualizada, mas a tela não pôde ser recarregada. Salve e reabra o laudo.');
    }
  }, [editando, montarMapaDaRep, aplicarCamposEspecificosDaRep]);

  const handleEditar = useCallback(async (laudo: LaudoItem, consultaManual = false) => {
    const abertura = ++aberturaLaudoRef.current;
    consultaColetaManualRef.current = consultaManual;
    if (laudo.tipo_criacao === 'wizard') {
      navigate(`/laudos/${laudo.id}/wizard`);
      return;
    }
    setAbrindoLaudoId(laudo.id);
    let laudoCompleto: LaudoConteudo;
    try {
      laudoCompleto = await buscarConteudoLaudo(laudo.id);
    } catch (erro) {
      if (aberturaLaudoRef.current === abertura) informarErroLista(obterMensagemErro(erro, 'Não foi possível abrir o laudo.'));
      return;
    } finally {
      if (aberturaLaudoRef.current === abertura) setAbrindoLaudoId(null);
    }
    if (aberturaLaudoRef.current !== abertura) return;
    const conteudoOriginal = laudoCompleto.conteudo || '';
    const conteudoCorrigido = corrigirMolduraVaziaLocalNecropsia(conteudoOriginal);
    const conteudoInicial = prepararIdentidadesFigurasHtml(centralizarFigurasSozinhasHtml(conteudoCorrigido === conteudoOriginal ? conteudoOriginal : reindexarFiguras(conteudoCorrigido)));
    const parsedSecoes = removerIlustracoesVazias(parsearSecoesEstruturais(
      reindexarHtmlEstrutural(
        limparIndicadoresCondicionais(converterPlaceholdersTextuais(conteudoInicial, placeholderChaves))
      )
    ).map(secao => ({
      ...secao,
      titulo: normalizarTituloSecao(secao.titulo),
    })));
    const codigo = codigoExameParaFormulario(laudo.tipo_exame_codigo ?? '');
    if (codigo) {
      setCategoriaExameId(`cat-exam-${codigo}`);
      setExameMenuStructure(EXAM_MENU_REGISTRY[codigo]);
    } else {
      setCategoriaExameId('');
      setExameMenuStructure(undefined);
    }

    try {
      const rRep = await window.ipcAPI.rep.findById(laudo.rep_id);
      if (aberturaLaudoRef.current !== abertura) return;
      if (!rRep.success || !rRep.data) throw new Error('REP indisponível');

      const mapa = await montarMapaDaRep(laudo, rRep.data);
      if (aberturaLaudoRef.current !== abertura) return;
      setMapaPlaceholdersResolvidos(mapa);

      aplicarCamposEspecificosDaRep(laudo, rRep.data.campos_especificos);
    } catch {
      if (aberturaLaudoRef.current !== abertura) return;
      setExameCamposEspecificos(undefined);
      setMapaPlaceholdersResolvidos({});
    }

    if (aberturaLaudoRef.current !== abertura) return;
    setModoVisualizacaoPlaceholders('dados');
    const referenciaInicial = normalizarConteudoComparavel(montarHtmlEstruturalAtual(parsedSecoes));
    const htmlInicial = buildSingleHtmlFromSecoes(parsedSecoes);
    iniciarSessao(referenciaInicial, true);
    cacheComparacaoRef.current = { secoes: parsedSecoes, resultado: referenciaInicial };
    setSecoes(parsedSecoes);
    setSingleEditorHtml(htmlInicial);
    setVersaoMontagemEditor(versao => versao + 1);
    setEditorMode('single');
    setSecoesColapsadas({});
    setSecoesMontadas(new Set());
    setError(null);
    setEditando({ ...laudo, apresentacao_json: laudoCompleto.apresentacao_json });
  }, [informarErroLista, navigate, placeholderChaves, buildSingleHtmlFromSecoes, iniciarSessao, montarHtmlEstruturalAtual, montarMapaDaRep, aplicarCamposEspecificosDaRep]);

  useEffect(() => {
    const estadoNavegacao = location.state;
    const laudoId = isRecord(estadoNavegacao) && isString(estadoNavegacao.abrirLaudoId)
      ? estadoNavegacao.abrirLaudoId
      : null;
    if (!laudoId || loading) return;

    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    const laudo = laudos.find(item => item.id === laudoId);
    if (laudo) void handleEditar(laudo);
  }, [handleEditar, laudos, loading, location.pathname, location.search, location.state, navigate]);

  const aplicarModoNoEditor = useCallback((editor: TinyMceEditorInstance) => {
    agendarVisualizacaoPlaceholders(editor, {
      modo: modoVisualizacaoPlaceholders,
      valores: mapaPlaceholdersResolvidos,
      placeholdersPersonalizados: placeholders,
      descreverPendente: descreverPlaceholderPendente,
      aoAplicar: () => {
        const raiz = editor.getBody();
        if (raiz && capturaProblemaLaudoAtiva()) registrarEventoPagina('visualizacao_aplicada', {
          ocultosAtual: raiz.querySelectorAll('[data-placeholder][style*="display: none"]').length,
          previasAtual: raiz.querySelectorAll('[data-placeholder-preview="true"]').length,
        });
        conferirTabelasEditoresRef.current();
      },
      aoFalharDefinitivamente: () => {
        if (avisosFalhaPlaceholdersRef.current.has(editor.id)) return;
        avisosFalhaPlaceholdersRef.current.add(editor.id);
        toast.warning('Alguns campos não puderam ser atualizados visualmente. O conteúdo original foi preservado.');
      },
    });
  }, [mapaPlaceholdersResolvidos, modoVisualizacaoPlaceholders, placeholders, registrarEventoPagina]);

  const prepararConteudoEditor = (editor: TinyMceEditorInstance, sessao: number): Promise<boolean> => (
    prepararInicializacaoEditorLaudo(editor,
      () => sessaoAtual(sessao) && obterEditorTinyMce(editor.id) === editor, () => {
        const resultado = aplicarVisualizacaoPlaceholders(editor, {
          modo: modoVisualizacaoPlaceholders,
          valores: mapaPlaceholdersResolvidos,
          placeholdersPersonalizados: placeholders,
          descreverPendente: descreverPlaceholderPendente,
        });
        if (resultado.estado !== 'aplicado') throw new Error('Não foi possível preparar os campos do laudo.');
        sincronizarCacheColetaB601(editor.getBody(), mapaPlaceholdersResolvidos.b601_tabela_material_coleta?.valor || '', editor.mode.isReadOnly());
        conferirTabelasEditoresRef.current();
      })
  );

  const inserirPlaceholder = useCallback((editorId: string, chave: string) => {
    const editor = obterEditorTinyMce(editorId);
    if (!editor) return;

    const identificadorInsercao = crypto.randomUUID();
    editor.execCommand('insertPlaceholder', false, { chave, identificadorInsercao });
    const ancora = Array.from(editor.getBody()?.querySelectorAll<HTMLElement>('[data-placeholder-inserido-id]') || [])
      .find(elemento => elemento.getAttribute('data-placeholder-inserido-id') === identificadorInsercao);

    if (ancora) {
      const resultado = aplicarVisualizacaoPlaceholder(editor, ancora, {
        modo: modoVisualizacaoPlaceholders,
        valores: mapaPlaceholdersResolvidos,
        placeholdersPersonalizados: placeholders,
        descreverPendente: descreverPlaceholderPendente,
      });
      ancora.removeAttribute('data-placeholder-inserido-id');
      if (resultado.estado === 'aplicado') {
        conferirTabelasEditores();
        return;
      }
    }

    editor.getBody()?.querySelectorAll<HTMLElement>('[data-placeholder-inserido-id]').forEach(elemento => {
      if (elemento.getAttribute('data-placeholder-inserido-id') === identificadorInsercao) {
        elemento.removeAttribute('data-placeholder-inserido-id');
      }
    });

    window.ipcAPI?.desempenho?.registrar({
      origem: 'placeholder', categoria: 'visualizacao', evento: 'fallback',
      operacao: 'fallback_visualizacao_completa',
      metadados: { falhou: Boolean(ancora), tabelaB602: /^b602_tabela_material_(enc|oficio)$/.test(chave), fallback: true },
    });
    aplicarModoNoEditor(editor);
  }, [aplicarModoNoEditor, conferirTabelasEditores, mapaPlaceholdersResolvidos, modoVisualizacaoPlaceholders, placeholders]);

  const assinaturaEstruturalEditores = useMemo(() => {
    if (editorMode === 'single') return 'single';
    return secoes.map((secao, indice) => [indice, secao.id || '', secao.nivel, secao.parentId || ''].join(':')).join('|');
  }, [editorMode, secoes]);

  const idsEditoresEstruturais = useMemo(() => editorMode === 'single'
    ? ['laudo-single-editor']
    : assinaturaEstruturalEditores.split('|').map((_, indice) => `secao-${indice}`),
  [assinaturaEstruturalEditores, editorMode]);

  const laudoEditandoId = editando?.id;
  const fontesBuscaLaudo = useMemo(() => {
    const criarFonte = (html: string, indice: number) => ({
      id: indice < 0 ? 'laudo-single-editor' : `secao-${indice}`,
      indice,
      criarCopia: () => criarCopiaVisualizacaoPlaceholders(html, {
        modo: modoVisualizacaoPlaceholders,
        valores: mapaPlaceholdersResolvidos,
        placeholdersPersonalizados: placeholders,
        descreverPendente: descreverPlaceholderPendente,
      }),
    });
    return editorMode === 'single' ? [criarFonte(singleEditorHtml, -1)]
      : secoes.map((secao, indice) => criarFonte(secao.conteudo, indice));
  }, [editorMode, singleEditorHtml, secoes, modoVisualizacaoPlaceholders, mapaPlaceholdersResolvidos, placeholders]);
  const buscaLaudo = useBuscaTextoLaudo({
    laudoId: laudoEditandoId,
    fontes: fontesBuscaLaudo,
    obterEditor: obterEditorTinyMce,
    expandirSecao: indice => {
      if (indice < 0) return;
      const indices = new Set<number>();
      let atual = indice;
      while (atual >= 0 && !indices.has(atual)) {
        indices.add(atual);
        const pai = secoes[atual]?.parentId;
        atual = pai ? secoes.findIndex(secao => secao.id === pai) : -1;
      }
      setSecoesColapsadas(atuais => [...indices].every(item => atuais[item] === false) ? atuais
        : { ...atuais, ...Object.fromEntries([...indices].map(item => [item, false])) });
    },
  });

  useEffect(() => {
    if (!laudoEditandoId) return;
    idsEditoresEstruturais.forEach(id => {
      const editor = obterEditorTinyMce(id);
      if (editor) aplicarModoNoEditor(editor);
    });
  }, [aplicarModoNoEditor, idsEditoresEstruturais, laudoEditandoId]);

  const atualizarConteudoDoEditor = useCallback((editor: TinyMceEditorInstance) => {
    const conteudo = editor.getContent();
    if (editorMode === 'single') {
      setSingleEditorHtml(conteudo);
      return;
    }
    const indice = secoes.findIndex((_, indiceSecao) => `secao-${indiceSecao}` === editor.id);
    if (indice >= 0) atualizarConteudoSecao(indice, conteudo);
  }, [atualizarConteudoSecao, editorMode, secoes]);

  const solicitarPreenchimentoCampoReservado = useCallback((campo: CampoReservadoSelecionado) => {
    const editor = obterEditorTinyMce(campo.editorId);
    if (!isTinyMceEditor(editor) || !editor.getBody()?.contains(campo.elemento) || !permiteEdicaoCampo(campo.elemento, editor.mode.isReadOnly())) return;
    campoReservadoSelecionadoRef.current = campo;
    const indiceSecao = secoes.findIndex((_, indice) => campo.editorId === `secao-${indice}`);
    setContextoCampoReservado(obterContextoCampoLaudo(campo.elemento, placeholders, secoes[indiceSecao]?.titulo));
    rascunhoRecuoCampoReservadoRef.current = null;
    const valorInicial = obterHtmlCampo(campo.elemento);
    rascunhoCampoReservadoRef.current = valorInicial;
    setValorInicialCampoReservado(valorInicial);
    setErroCampoReservado(null);
    setDialogoCampoReservadoAberto(true);
  }, [placeholders, secoes]);

  const fecharDialogoCampoReservado = useCallback(() => {
    setContextoCampoReservado(null);
    campoReservadoSelecionadoRef.current = null;
    rascunhoRecuoCampoReservadoRef.current = null;
    setDialogoCampoReservadoAberto(false);
    rascunhoCampoReservadoRef.current = '';
    setValorInicialCampoReservado('');
    setErroCampoReservado(null);
  }, []);

  const confirmarPreenchimentoCampoReservado = useCallback(() => {
    const valor = normalizarHtmlCampo(rascunhoCampoReservadoRef.current);
    if (!new DOMParser().parseFromString(valor, 'text/html').body.textContent?.trim()) {
      setErroCampoReservado('Informe um valor para substituir o campo pendente.');
      return;
    }

    const selecionado = campoReservadoSelecionadoRef.current;
    const editor = selecionado ? obterEditorTinyMce(selecionado.editorId) : null;
    if (!selecionado || !isTinyMceEditor(editor) || !editor.getBody()?.contains(selecionado.elemento) || !permiteEdicaoCampo(selecionado.elemento, editor.mode.isReadOnly())) {
      toast.error('O campo selecionado não está mais disponível neste editor.');
      fecharDialogoCampoReservado();
      return;
    }

    try {
      editor.undoManager.transact(() => {
        if (!materializarEdicaoPontual(editor, selecionado.elemento)) throw new Error('Não foi possível personalizar a tabela.');
        preencherCampoReservado(selecionado.elemento, valor);
        const paragrafo = selecionado.elemento.closest('p');
        if (paragrafo && permiteEdicaoCampo(paragrafo, editor.mode.isReadOnly()) && rascunhoRecuoCampoReservadoRef.current !== null) {
          editor.dom.setStyle(paragrafo, 'text-indent', rascunhoRecuoCampoReservadoRef.current);
        }
      });
    } catch (erro: unknown) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível preencher o campo.');
      return;
    }
    editor.dispatch('ConteudoInterativoAlterado');
    atualizarConteudoDoEditor(editor);
    registrarAlteracao();
    fecharDialogoCampoReservado();
  }, [atualizarConteudoDoEditor, fecharDialogoCampoReservado, registrarAlteracao]);

  const restaurarValorDaRep = useCallback(async () => {
    const referenciaInicial = campoReservadoSelecionadoRef.current;
    if (!await confirmarConteudo('Restaurar o valor atual da REP? O preenchimento local deste campo será descartado.')) return;
    const selecionado = campoReservadoSelecionadoRef.current;
    const editor = selecionado ? obterEditorTinyMce(selecionado.editorId) : null;
    if (selecionado !== referenciaInicial || !selecionado || !isTinyMceEditor(editor) || !permiteEdicaoCampo(selecionado.elemento, editor.mode.isReadOnly()) || !editor.getBody()?.contains(selecionado.elemento)) { toast.error('O campo selecionado não está mais disponível.'); return; }
    editor.undoManager.transact(() => {
      if (restaurarCampoReservado(selecionado.elemento)) {
        aplicarVisualizacaoPlaceholder(editor, selecionado.elemento, {
          modo: modoVisualizacaoPlaceholders,
          valores: mapaPlaceholdersResolvidos,
          placeholdersPersonalizados: placeholders,
          descreverPendente: descreverPlaceholderPendente,
        });
      }
    });
    atualizarConteudoDoEditor(editor);
    registrarAlteracao();
    fecharDialogoCampoReservado();
    toast.success('Valor da REP restaurado no rascunho.');
  }, [confirmarConteudo, atualizarConteudoDoEditor, fecharDialogoCampoReservado, registrarAlteracao, modoVisualizacaoPlaceholders, mapaPlaceholdersResolvidos, placeholders]);

  const localizarBlocoNoEditor = useCallback((referencia: BlocoCondicionalSelecionado) => {
    const editor = obterEditorTinyMce(referencia.editorId);
    if (!isTinyMceEditor(editor)) return null;
    const bloco = Array.from(editor.getBody()?.querySelectorAll<HTMLElement>('.cond-bloco[data-cond-instancia]') || [])
      .find(candidato => candidato.getAttribute('data-cond-instancia') === referencia.instanciaId);
    return bloco ? { editor, bloco } : null;
  }, []);

  const excluirBlocoCondicional = useCallback((referencia: BlocoCondicionalSelecionado) => {
    const encontrado = localizarBlocoNoEditor(referencia);
    if (!encontrado) {
      toast.error('O bloco condicional não está mais disponível neste editor.');
      return;
    }
    encontrado.editor.undoManager.transact(() => {
      encontrado.bloco.removeAttribute('data-cond-em-edicao');
      encontrado.bloco.setAttribute('contenteditable', 'false');
      encontrado.bloco.setAttribute('data-cond-suprimido', 'true');
    });
    atualizarConteudoDoEditor(encontrado.editor);
    registrarAlteracao();
  }, [atualizarConteudoDoEditor, localizarBlocoNoEditor, registrarAlteracao]);

  const finalizarVolta = () => {
    if (editando?.id) {
      void window.ipcAPI.ilustracoes.encerrarSessao(editando.id).then(resultado => {
        if (!resultado.success) toast.error(resultado.error || 'Não foi possível limpar as imagens temporárias.');
      });
    }
    medirOperacaoEditorLaudo('descarregar_editor_ao_fechar', () => {
      const ids = editorMode === 'single' ? ['laudo-single-editor'] : secoes.map((_, indice) => `secao-${indice}`);
      for (const id of ids) {
        const editor = obterEditorTinyMce(id);
        if (!editor || editor.removed || editor.destroyed) continue;
        try {
          editor.undoManager.clear();
          editor.getBody()?.replaceChildren();
        } catch (erro) {
          void window.ipcAPI.logWarning('laudo', `Falha ao liberar conteúdo do editor: ${erro instanceof Error ? erro.message : 'Erro inesperado'}`);
        }
      }
    }, { modoUnico: editorMode === 'single', quantidade: editorMode === 'single' ? 1 : secoes.length });
    if (panelPoppedOut) {
      window.ipcAPI.ilustracoes.closePanel();
    }
    aberturaLaudoRef.current += 1;
    setConsultaProjeteis(null);
    croqui.fechar();
    setApresentacaoAberta(null);
    setEditando(null);
    cacheComparacaoRef.current = null;
    setSecoes([]);
    setSingleEditorHtml('');
    encerrarSessao();
    setEditorMode('single');
    setSecoesColapsadas({});
    setSecoesMontadas(new Set());
    setError(null);
    setExameMenuStructure(undefined);
    setExameCamposEspecificos(undefined);
    setMapaPlaceholdersResolvidos({});
    setCategoriaExameId('');
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl('');
    }
  };

  const aplicarReferenciasColeta = (referencias: RepsMesmoCasoGdl) => {
    let alterou = false;
    const atualizarHtml = (html: string) => {
      const raiz = new DOMParser().parseFromString(html, 'text/html').body;
      aplicarReferenciasColetaB601(raiz, referencias);
      return raiz.innerHTML;
    };
    setMapaPlaceholdersResolvidos(mapa => {
      const tabela = mapa.b601_tabela_material_coleta;
      return tabela ? { ...mapa, b601_tabela_material_coleta: { ...tabela, valor: atualizarHtml(tabela.valor) } } : mapa;
    });
    const atualizarEditor = (id: string, html: string) => {
      const editor = obterEditorTinyMce(id);
      if (!editor) {
        const atualizado = atualizarHtml(html);
        if (normalizarConteudoComparavel(atualizado) !== normalizarConteudoComparavel(html)) alterou = true;
        return atualizado;
      }
      const anterior = normalizarConteudoComparavel(editor.getContent());
      const atualizado = atualizarReferenciasEditorColetaB601(editor, referencias);
      if (normalizarConteudoComparavel(atualizado) !== anterior) alterou = true;
      return atualizado;
    };
    if (editorModeAtualRef.current === 'single') {
      const html = atualizarEditor('laudo-single-editor', singleHtmlAtualRef.current);
      setSingleEditorHtml(html);
      setSecoes(parseSingleHtmlToSecoes(html, secoesAtuaisRef.current));
    } else {
      setSecoes(secoesAtuaisRef.current.map((secao, indice) => ({ ...secao, conteudo: atualizarEditor(`secao-${indice}`, secao.conteudo) })));
    }
    if (alterou) registrarAlteracao('usuario');
  };

  useConsultaRepsColeta({
    laudoId: editando?.id,
    sessao: sessaoEditor,
    habilitada: !!editando && !inicializando && (possuiTabelaColetaB601(singleEditorHtml) || secoes.some(secao => possuiTabelaColetaB601(secao.conteudo))),
    aoAplicar: aplicarReferenciasColeta,
    aoFalhar: erro => {
      if (consultaColetaManualRef.current) toast.error(erro instanceof Error ? erro.message : MENSAGEM_FALHA_CONSULTA_GDL);
    },
  });

  const handleVoltar = () => {
    solicitarSaida(finalizarVolta);
  };

  const handleVoltarAoTopo = useCallback(() => {
    document.getElementById('conteudo-principal')?.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }, []);

  const handleIrAoFinal = useCallback(() => {
    document.getElementById('rodape-editor-laudo')?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    });
  }, []);

  const handleSalvar = async (opcoes: {
    permitirOperacaoFiguraPendente?: boolean;
    aoPersistir?: () => void;
  } = {}): Promise<boolean> => {
    if (!opcoes.permitirOperacaoFiguraPendente && haOperacoesPendentes()) {
      toast.info('Aguarde a conclusão das operações de figuras antes de salvar.');
      return false;
    }
    const idsEditores = editorMode === 'single' ? ['laudo-single-editor'] : secoes.map((_, indice) => `secao-${indice}`);
    if (idsEditores.some(id => obterEditorTinyMce(id)?.getBody()?.querySelector('[data-imagem-processando="true"]'))) {
      toast.info('Aguarde a preparação das imagens antes de salvar.');
      return false;
    }
    if (!editando || !iniciarSalvamento()) return false;
    const sessao = obterSessao();
    try {
      setError(null);
      await reconciliarImagensDoEditor(false);
      if (!sessaoAtual(sessao)) return false;
      const secoesAtuais = reindexarSecoesEditadas(removerIlustracoesVazias(obterSecoesAtuaisDoEditor()));

      const htmlReindexado = montarHtmlEstruturalAtual(secoesAtuais);

      // 2. Remover formatação de placeholders e salvar
      const conteudoFinal = removerFormatacaoPlaceholders(htmlReindexado);

      const r = await window.ipcAPI.laudo.updateConteudo(editando.id, conteudoFinal);
      if (r.success) opcoes.aoPersistir?.();
      if (!sessaoAtual(sessao)) return false;
      if (r.success) {
        const conteudoSalvoComparavel = normalizarConteudoComparavel(conteudoFinal);
        const houveEdicaoDuranteSalvamento = obterConteudoComparavelRef.current() !== conteudoSalvoComparavel;
        const secoesNormalizadas = parsearSecoesEstruturais(conteudoFinal).map(secao => ({
          ...secao,
          titulo: normalizarTituloSecao(secao.titulo),
        }));
        const atualizadoEm = isRecord(r.data) && isString(r.data.updated_at) ? r.data.updated_at : undefined;
        if (atualizadoEm) setLaudos(prev => prev.map(laudo => laudo.id === editando.id
          ? { ...laudo, updated_at: atualizadoEm }
          : laudo));

        const editoresParaRestaurar: Array<{ editor: TinyMceEditorInstance; conteudo: string }> = [];
        if (!houveEdicaoDuranteSalvamento && editorMode === 'single') {
          const htmlEditorUnico = buildSingleHtmlFromSecoes(secoesNormalizadas);
          setSecoes(secoesNormalizadas);
          setSingleEditorHtml(htmlEditorUnico);
          const editor = obterEditorTinyMce('laudo-single-editor');
          if (editor) editoresParaRestaurar.push({ editor, conteudo: htmlEditorUnico });
        } else if (!houveEdicaoDuranteSalvamento) {
          setSecoes(secoesNormalizadas);
          secoesNormalizadas.forEach((sec, idx) => {
            const editor = obterEditorTinyMce(`secao-${idx}`);
            if (editor) editoresParaRestaurar.push({ editor, conteudo: sec.conteudo });
          });
        }

        let falhaVisualizacao = false;
        if (!houveEdicaoDuranteSalvamento) {
          try {
            const resultados = restaurarVisualizacaoAposSalvar(editoresParaRestaurar, {
              modo: modoVisualizacaoPlaceholders,
              valores: mapaPlaceholdersResolvidos,
              placeholdersPersonalizados: placeholders,
              descreverPendente: descreverPlaceholderPendente,
            });
            resultados.forEach(({ editor, resultado }) => {
              if (resultado.estado !== 'aplicado') aplicarModoNoEditor(editor);
            });
            conferirTabelasEditoresRef.current(false, false);
          } catch (erro) {
            falhaVisualizacao = true;
            window.ipcAPI.logWarning('laudo', `Falha ao atualizar a visualização após salvar: ${obterMensagemErro(erro, 'Erro inesperado')}`);
            toast.warning('O laudo foi salvo, mas alguns campos não puderam ser atualizados visualmente. O conteúdo original foi preservado.');
          }
        }

        const conteudoAtual = obterConteudoComparavelRef.current();
        concluirSalvamento(conteudoSalvoComparavel, conteudoAtual, sessao);
        const salvoSemPendencia = !atualizarConteudo(conteudoAtual);
        if (!falhaVisualizacao) {
          if (salvoSemPendencia) toast.success('Laudo salvo com sucesso!');
          else toast.info('Laudo salvo. Há alterações pendentes.');
        }
        return salvoSemPendencia;
      } else {
        falharSalvamento(sessao);
        const mensagem = r.error || 'Erro ao salvar laudo';
        setError(mensagem);
        toast.error(mensagem);
        return false;
      }
    } catch (e: unknown) {
      if (!sessaoAtual(sessao)) return false;
      falharSalvamento(sessao);
      const mensagem = obterMensagemErro(e, 'Erro ao salvar laudo');
      setError(mensagem);
      toast.error(mensagem);
      return false;
    }
  };

  const salvarPeloAtalho = () => {
    if (!editando || inicializando || salvando || carregandoPreview || exportando || projeteisAberto || croqui.aberto || apresentacaoAberta !== null) return;
    void handleSalvar();
  };

  useAtalhoSalvarLaudo({
    ativo: Boolean(editando),
    bloqueado: inicializando || salvando || carregandoPreview || exportando || projeteisAberto || croqui.aberto || apresentacaoAberta !== null,
    onSalvar: salvarPeloAtalho,
  });

  const handleReindexarSecoes = useCallback(() => {
    try {
      registrarAlteracao();
      const secoesAtuais = reindexarSecoesEditadas(obterSecoesAtuaisDoEditor());
      setSecoes(secoesAtuais);

      if (editorMode === 'single') {
        const htmlEditor = buildSingleHtmlFromSecoes(secoesAtuais);
        setSingleEditorHtml(htmlEditor);
        const editor = obterEditorTinyMce('laudo-single-editor');
        if (editor) editor.setContent(htmlEditor);
      }

      toast.success('Seções reindexadas com sucesso');
    } catch (e: unknown) {
      setError(obterMensagemErro(e, 'Erro ao reindexar seções'));
    }
  }, [
    buildSingleHtmlFromSecoes,
    editorMode,
    obterSecoesAtuaisDoEditor,
    registrarAlteracao,
    reindexarSecoesEditadas,
  ]);

  const handleAbrirNotebookLm = () => {
    void window.ipcAPI.notebooklm.abrir().then(resultado => {
      if (!resultado.success) toast.error(resultado.error || 'Não foi possível abrir o NotebookLM.');
    }).catch(error => {
      toast.error(obterMensagemErro(error, 'Não foi possível abrir o NotebookLM.'));
    });
  };

  function getCurrentUserId(): string {
    const id = lerUsuarioSessao()?.id;
    return typeof id === 'string' ? id : '';
  }

  const precisaSenhaParaExcluir = (status: string) =>
    status === 'Concluído' || status === 'Entregue';

  const handleAbrirExclusao = useCallback((laudo: LaudoItem) => {
    setLaudoParaExcluir(laudo);
    setErroExclusao(null);
    setSenhaExclusao('');
    setSenhaExclusaoErro('');
    setVerificandoSenhaExclusao(false);
    setPassoExclusao(precisaSenhaParaExcluir(laudo.status) ? 'senha' : 'confirmar');
    setDeleteDialogOpen(true);
  }, []);

  const handleConfirmarExclusao = async () => {
    if (emEsperaSenha) return;
    if (!senhaExclusao) {
      setSenhaExclusaoErro('Digite sua senha para continuar.');
      return;
    }
    setVerificandoSenhaExclusao(true);
    try {
      const userId = getCurrentUserId();
      if (!userId) {
        setSenhaExclusaoErro('Sessão não encontrada. Faça login novamente.');
        return;
      }
      await handleExcluir(senhaExclusao);
    } finally {
      setVerificandoSenhaExclusao(false);
    }
  };

  /** A senha é conferida pelo main junto da exclusão. */
  const handleExcluir = async (senha?: string) => {
    if (!laudoParaExcluir) return;
    try {
      setErroExclusao(null);
      setSenhaExclusaoErro('');
      const r = await (senha === undefined
        ? window.ipcAPI.laudo.delete(laudoParaExcluir.id)
        : window.ipcAPI.laudo.delete(laudoParaExcluir.id, senha));
      if (senha !== undefined) iniciarEsperaSenha(r.esperaMs);
      if (r.success) {
        toast.success(r.message || 'Laudo excluído com sucesso!');
        setDeleteDialogOpen(false);
        setLaudoParaExcluir(null);
        setSenhaExclusao('');
        carregarLaudos();
      } else if (r.senhaRecusada) {
        setPassoExclusao('senha');
        setSenhaExclusaoErro(r.error || 'Senha incorreta.');
      } else {
        setErroExclusao(r.error || 'Erro ao excluir laudo');
      }
    } catch (e: unknown) {
      setErroExclusao(obterMensagemErro(e, 'Erro ao excluir laudo'));
    }
  };

  const atualizarStatus = useCallback(async (laudo: LaudoItem, novoStatus: string) => {
    try {
      setError(null);
      const r = await window.ipcAPI.laudo.updateStatus(laudo.id, novoStatus);
      if (r.success) {
        carregarLaudos();
      } else {
        informarErroLista(r.error || 'Erro ao atualizar status');
      }
    } catch (e: unknown) {
      informarErroLista(obterMensagemErro(e, 'Erro ao atualizar status'));
    }
  }, [carregarLaudos, informarErroLista]);

  const handleUpdateStatus = useCallback(async (laudo: LaudoItem, novoStatus: string) => {
    if (novoStatus === 'Concluído' || novoStatus === 'Entregue') {
      try {
        const [conteudo, rRep] = await Promise.all([
          buscarConteudoLaudo(laudo.id),
          window.ipcAPI.rep.findById(laudo.rep_id),
        ]);
        if (!rRep.success || !rRep.data) throw new Error('Não foi possível carregar a REP para verificar as pendências do laudo. Tente novamente.');
        const sessao = await montarSessaoPlaceholdersDaRep(rRep.data, placeholders, 'verificação de pendências');
        const pendencias = identificarPendenciasConclusaoLaudo(sessao.aplicarEmHtml(conteudo.conteudo));
        const croquis = await avaliarPendenciasCroqui(laudo.id, conteudo.conteudo);
        if (possuiPendenciasConclusaoLaudo(pendencias) || croquis.length) {
          setAtualizacaoStatusPendente({ laudo, novoStatus, pendencias, croquis });
          return;
        }
      } catch (erro) {
        informarErroLista(obterMensagemErro(erro, 'Não foi possível verificar as pendências do laudo.'));
        return;
      }
    }

    await atualizarStatus(laudo, novoStatus);
  }, [atualizarStatus, informarErroLista, placeholders]);

  const confirmarAtualizacaoStatus = useCallback(() => {
    const pendencia = atualizacaoStatusPendente;
    if (!pendencia) return;
    setAtualizacaoStatusPendente(null);
    void atualizarStatus(pendencia.laudo, pendencia.novoStatus);
  }, [atualizacaoStatusPendente, atualizarStatus]);

  const iniciarAtualizacaoRepGdl = async (repId: string) => {
    if (alteracoesPendentes) {
      const salvo = await handleSalvar();
      if (!salvo) return;
    }
    setRepIdParaAtualizarGdl(repId);
  };

  const getProximoStatus = (status: string): { label: string; value: string; icon: typeof CheckCircle } | null => {
    if (status === 'Em andamento') return { label: 'Concluir', value: 'Concluído', icon: CheckCircle };
    if (status === 'Concluído') return { label: 'Entregar', value: 'Entregue', icon: Send };
    return null;
  };

  const laudoColumns = useMemo<DefinicaoColunaTabela<LaudoItem>[]>(() => [
    {
      accessorKey: 'data_requisicao',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Data de recebimento" quebrarTitulo />
      ),
      cell: ({ row }) => <span className="whitespace-nowrap">{formatarData(row.getValue('data_requisicao'))}</span>,
    },
    {
      accessorKey: 'rep_numero',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Nº REP" />
      ),
      cell: ({ row }) => <div className="flex w-fit flex-col items-center whitespace-nowrap font-medium">{row.getValue('rep_numero')}<ReiterandoBadge centralizado numeroRep={row.original.rep_numero} /></div>,
    },
    {
      id: 'solicitacao',
      accessorKey: 'numero_documento',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Solicitação" />
      ),
      cell: ({ row }) => (
        <div className="max-w-36 whitespace-normal break-words">
          <div className="font-medium">{row.original.tipo_solicitacao || '-'}</div>
          <div className="text-muted-foreground">{row.original.numero_documento || '-'}</div>
        </div>
      ),
    },
    {
      accessorKey: 'template_nome',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Template" />
      ),
      cell: ({ row }) => <span className="block max-w-48 whitespace-normal break-words">{row.getValue('template_nome') || 'Não definido'}</span>,
    },
    {
      id: 'exame',
      accessorKey: 'tipo_exame_codigo',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Exame" />
      ),
      cell: ({ row }) => (
        <div className="max-w-48 whitespace-normal break-words">
          <div className="whitespace-nowrap font-medium">{row.original.tipo_exame_codigo || '-'}</div>
          <div className="text-muted-foreground">{row.original.tipo_exame_nome || '-'}</div>
        </div>
      ),
    },
    {
      accessorKey: 'nome_envolvido',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Envolvido" />
      ),
      cell: ({ row }) => (
        <span className="block max-w-36 whitespace-normal break-words">{row.getValue('nome_envolvido') || '-'}</span>
      ),
    },
    {
      accessorKey: 'status',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      cell: ({ row }) => {
        const status = row.getValue('status') as string;
        return (
          <Badge variant="outline" className={obterClasseBadgeStatusLaudo(status)}>
            {status}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'data_inicio',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Início" />
      ),
      cell: ({ row }) => <span className="whitespace-nowrap">{formatarData(row.getValue('data_inicio'))}</span>,
    },
    {
      id: 'actions',
      enableHiding: false,
      header: () => <span className="sr-only">Ações</span>,
      cell: ({ row }) => {
        const laudo = row.original;
        const isReadonly = laudo.status === 'Concluído' || laudo.status === 'Entregue';
        const statusBtn = getProximoStatus(laudo.status);
        return (
          <div className="flex justify-end gap-1 [&_button]:h-7 [&_button]:w-7 [&_button]:shrink-0 [&_button]:px-0">
            {/* Abrir editor */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Editar laudo da REP ${laudo.rep_numero}`}
                  disabled={abrindoLaudoId !== null}
                  onClick={async () => {
                    if (isReadonly) {
                      await handleUpdateStatus(laudo, 'Em andamento');
                      return;
                    }
                    void handleEditar(laudo);
                  }}
                >
                  {abrindoLaudoId === laudo.id ? <Loader2 size={14} className="animate-spin" /> : isReadonly ? <RotateCcw size={14} /> : <Edit size={14} />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{isReadonly ? 'Reabrir para edição' : 'Abrir editor'}</TooltipContent>
            </Tooltip>

            {/* Próximo status (contextual) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => setRepIdParaAtualizarGdl(laudo.rep_id)} aria-label={`Atualizar REP ${laudo.rep_numero} pelo GDL`}>
                  <RefreshCw size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Atualizar REP pelo GDL</TooltipContent>
            </Tooltip>

            {/* Próximo status (contextual) */}
            {statusBtn && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => { void handleUpdateStatus(laudo, statusBtn.value); }}
                  >
                    <statusBtn.icon size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{statusBtn.label}</TooltipContent>
              </Tooltip>
            )}

            {(isReadonly || laudo.status === 'Em andamento') && <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" onClick={() => setLaudoParaEnviarDrive(laudo)} aria-label={`Enviar cópia da REP ${laudo.rep_numero} ao Google Drive`}>
                  <Upload size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Enviar cópia ao Google Drive</TooltipContent>
            </Tooltip>}

            {/* Visualizar PDF */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleListaPreview(laudo)}
                  disabled={listaPreviewLoading}
                >
                  <Eye size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Visualizar PDF</TooltipContent>
            </Tooltip>

            {/* Histórico */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setTimelineLaudo(laudo); setTimelineOpen(true); }}
                >
                  <Clock size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Histórico</TooltipContent>
            </Tooltip>

            {/* Wizard */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate(`/laudos/${laudo.id}/wizard`)}
                >
                  <Wand2 size={14} className="text-violet-500" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Preencher via Wizard</TooltipContent>
            </Tooltip>

            {/* Excluir */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleAbrirExclusao(laudo)}
              aria-label={`Excluir laudo da REP ${laudo.rep_numero}`}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 size={14} />
            </Button>
          </div>
        );
      },
    },
  ], [abrindoLaudoId, handleEditar, handleUpdateStatus, handleListaPreview, listaPreviewLoading, handleAbrirExclusao, navigate]);

  // Modo editor com múltiplas seções
  if (editando) {
    const operacaoEmAndamento = inicializando || salvando || remocaoGuiadaEmAndamento || carregandoPreview || exportando;
    const conteudoPainelLateral = painelLateralAtivo === 'ia' ? (
      <PainelIaErrorBoundary>
      <AssistenteIaPanel
        key={editando.id}
        {...assistente.propsPainel}
        onFechar={fecharAssistente}
      />
      </PainelIaErrorBoundary>
    ) : painelLateralAtivo === 'ilustracoes' ? (
      <IlustracoesPanel
        laudoId={editando.id}
        onInsertImage={panelCallbacksRef.current.onInsertImage}
        onDeleteImage={panelCallbacksRef.current.onDeleteImage}
        onExcluirArquivo={panelCallbacksRef.current.onExcluirArquivo}
        onRefreshHtml={panelCallbacksRef.current.onRefreshHtml}
        onInsertAll={panelCallbacksRef.current.onInsertAll}
        figurasNoEditor={extrairFigurasDoEditor()}
        figurasDevolvidas={obterFigurasDevolvidas()}
        imagensProtegidas={obterImagensProtegidas()}
        onUpdateLegendaInEditor={panelCallbacksRef.current.onUpdateLegenda}
        onReorder={panelCallbacksRef.current.onReorder}
        syncEnabled={syncEnabled}
        figuraAtivaId={figuraAtivaId}
        figuraAtivaOcorrenciaId={figuraAtivaOcorrenciaId}
        onSyncToggle={panelCallbacksRef.current.onSyncToggle}
        onScrollToFigure={panelCallbacksRef.current.onScrollToFigure}
        onPrevisualizarAlturaPar={panelCallbacksRef.current.onPrevisualizarAlturaPar}
        onConfirmarAlturaPar={panelCallbacksRef.current.onConfirmarAlturaPar}
        onCancelarAlturaPar={panelCallbacksRef.current.onCancelarAlturaPar}
        onDefinirAjusteVisualPar={panelCallbacksRef.current.onDefinirAjusteVisualPar}
        onPopOut={handlePopOut}
        onFechar={() => setIlustracoesPanelOpen(false)}
        onReplaceImage={panelCallbacksRef.current.onReplaceImage}
        onEditImage={panelCallbacksRef.current.onEditImage}
        legendaIa={{
          gerar: panelCallbacksRef.current.onGerarLegenda,
          aplicar: panelCallbacksRef.current.onAplicarLegenda,
          cancelar: cancelarOperacaoEmAndamento,
        }}
        onDescreverFigura={panelCallbacksRef.current.onDescreverFigura}
        legendaIaBloqueada={legendaIaBloqueada}
        acaoFiguraSolicitada={acaoFiguraSolicitada}
        onAcaoFiguraSolicitadaConsumida={consumirAcaoFigura}
        insercaoNoCursorSolicitada={insercaoNoCursorSolicitada}
        onInsercaoNoCursorConsumida={() => setInsercaoNoCursorSolicitada(null)}
        onIniciarProcessamentoImagem={() => iniciarProcessamentoImagem(sessaoEditor)}
        onInserirNoCursor={imagem => {
          const sessao = sessaoEditor;
          return executarOperacaoFigura(async () => {
          if (!sessaoAtual(sessao)) return false;
          const alvo = alvoInsercaoFiguraRef.current;
          const editor = alvo ? obterEditorTinyMce(alvo.editor.id) : null;
          if (!alvo || !editor?.getBody() || editor !== alvo.editor) return false;
          const indice = editorMode === 'single' ? -1 : Number(editor.id.replace('secao-', ''));
          if (editorMode !== 'single' && (!Number.isInteger(indice) || !secoes[indice])) return false;
          try {
            editor.focus();
            editor.selection.moveToBookmark(alvo.bookmark);
            const noSelecionado = editor.selection.getNode();
            if (!editor.getBody().contains(noSelecionado)
              || (editorMode === 'single' && !noSelecionado.closest('[data-laudo-secao-content="true"]'))) return false;
            const intervalo = editor.selection.getRng().cloneRange();
            const ancoraInicial = intervalo.startContainer;
            const ancoraFinal = intervalo.endContainer;
            if (!editando?.id) return false;
            const preparacao = await window.ipcAPI.ilustracoes.prepararInsercao(editando.id, imagem.id, Math.max(1, editor.getBody().clientWidth || 800), 600, window.devicePixelRatio || 1);
            if (!preparacao.success || !preparacao.data) throw new Error(preparacao.error || 'Não foi possível preparar a figura.');
            if (!sessaoAtual(sessao) || laudoAtualRef.current !== editando.id || editorModeAtualRef.current !== editorMode
              || alvoInsercaoFiguraRef.current !== alvo || obterEditorTinyMce(editor.id) !== editor || editor.removed || editor.destroyed
              || !editor.getBody().contains(ancoraInicial) || !editor.getBody().contains(ancoraFinal)
              || !editor.getBody().contains(intervalo.startContainer) || !editor.getBody().contains(intervalo.endContainer)) return false;
            if (!inserirFiguraNaSelecao(editor, intervalo, { ...imagem, tratamentos: preparacao.data.tratamentos ?? imagem.tratamentos }, preparacao.data.previaDataUri)) return false;
            consumirFigurasDevolvidas([imagem.id, ...(imagem.imagemOrigemId ? [imagem.imagemOrigemId] : [])]);
            const html = editor.getContent();
            if (editorMode === 'single') {
              setSingleEditorHtml(html);
              setSecoes(parseSingleHtmlToSecoes(html, secoes));
            } else {
              atualizarConteudoSecao(indice, html);
            }
            alvoInsercaoFiguraRef.current = null;
            queueMicrotask(sincronizarNumeracaoFigurasEditores);
            return true;
          } catch {
            return false;
          }
          });
        }}
      />
    ) : null;

    return (
      <TooltipProvider>
        {dialogoConteudo}
        <div className="flex w-full flex-col gap-4 px-4 pb-4 md:px-8 md:pb-6">
        <CabecalhoEditorLaudo
          repNumero={editando.rep_numero}
          estadoSalvamento={estadoSalvamento}
          operacaoEmAndamento={operacaoEmAndamento}
          carregandoPreview={carregandoPreview}
          exportando={exportando}
          libreOfficeDisponivel={libreOfficeDisponivel}
          onVoltar={handleVoltar}
          onIrAoFinal={handleIrAoFinal}
          onVisualizar={handlePreview}
          onExportar={formato => void handleExportar(formato)}
          onSalvar={() => void handleSalvar()}
          onAtualizarRep={() => { void iniciarAtualizacaoRepGdl(editando.rep_id); }}
        />

        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {erroPdf && <Alert variant="destructive">
          <AlertDescription>
            <p>{erroPdf.mensagem}</p>
            <div className="mt-2 flex gap-2">
              <Button type="button" variant="outline" onClick={erroPdf.repetir}>Tentar novamente</Button>
              <Button type="button" variant="ghost" onClick={() => setErroPdf(null)}>Fechar</Button>
            </div>
          </AlertDescription>
        </Alert>}

        <Card className="flex flex-col overflow-visible">
          <CardHeader className="flex-shrink-0 pb-4">
            <div className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
              <CardTitle className="shrink-0 text-lg font-bold leading-tight tracking-tight text-primary">Laudo pericial<ReiterandoBadge numeroRep={editando.rep_numero} /></CardTitle>
              <span aria-hidden="true" className="text-muted-foreground">|</span>
              <CardDescription className="shrink-0 leading-tight">
                {[editando.tipo_exame_codigo, editando.tipo_exame_nome].filter(Boolean).join(' · ') || 'Tipo de exame não definido'}
              </CardDescription>
              <span aria-hidden="true" className="text-muted-foreground">|</span>
              <CardDescription className="min-w-0 truncate leading-tight">
                Template: {editando.template_nome || 'Não definido'} &middot; iniciado em {formatarData(editando.data_inicio)}
                {editando.data_conclusao ? ` · concluído em ${formatarData(editando.data_conclusao)}` : ''}
              </CardDescription>
              <Badge variant="outline" className={obterClasseBadgeStatusLaudo(editando.status)}>
                {editando.status}
              </Badge>
            </div>
            <BarraEditorLaudo
              bloqueado={inicializando}
              modoConteudo={modoVisualizacaoPlaceholders}
              modoOrganizacao={editorMode}
              onModoConteudoChange={setModoVisualizacaoPlaceholders}
              onModoOrganizacaoChange={handleEditorModeChange}
              onAbrirIndicePlaceholders={abrirIndicePlaceholders}
              onEditarApresentacao={editando.status === 'Em andamento' ? parte => {
                botaoApresentacaoRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                setApresentacaoAberta(parte);
              } : undefined}
            />


          </CardHeader>
          <CardContent className="overflow-visible p-0 px-6 pb-6">
            {buscaLaudo.aberta && <BarraBuscaLaudo termo={buscaLaudo.termo} atual={buscaLaudo.atual}
              total={buscaLaudo.total} foco={buscaLaudo.foco} onTermoChange={buscaLaudo.setTermo}
              onNavegar={buscaLaudo.navegar} onFechar={buscaLaudo.fechar} />}
            <PainelLateralRedimensionavel
              tipo={painelLateralAtivo}
              chavePersistencia={painelLateralAtivo === 'ilustracoes'
                ? 'lawdo:laudo:painel-ilustracoes:largura:v1'
                : 'lawdo:laudo:painel-ia:largura:v1'}
              larguraPadrao={painelLateralAtivo === 'ilustracoes' ? 380 : 460}
              larguraMinima={painelLateralAtivo === 'ilustracoes' ? 320 : 360}
              larguraMaxima={painelLateralAtivo === 'ilustracoes' ? 720 : 640}
              recolhido={panelCollapsed}
              iaDestacada={assistente.destacado}
              ilustracoesEmJanela={panelPoppedOut}
              operacaoEmAndamento={operacaoEmAndamento}
              onAlternarPainelIa={() => {
                if (assistente.focarJanela()) return
                if (assistente.aberto) {
                  if (panelCollapsed) setPanelCollapsed(false)
                  else fecharAssistente()
                  return
                }
                assistente.abrir()
              }}
              onAlternarPainelIlustracoes={() => {
                if (iluminacoesPanelOpen && panelCollapsed) {
                  setPanelCollapsed(false)
                  return
                }
                handleToggleIlustracoes()
              }}
              onReindexarSecoes={handleReindexarSecoes}
              onAbrirNotebookLm={handleAbrirNotebookLm}
              onAbrirCroqui={permiteCroqui(normalizarCodigoExame(editando.tipo_exame_codigo ?? '')) && editando.status === 'Em andamento' && !inicializando ? () => {
                botaoCroquiRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                croqui.abrir();
              } : undefined}
              onAbrirProjeteis={permiteConsultarProjeteis ? () => {
                botaoProjeteisRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                restaurarFocoProjeteisRef.current = null;
                setConsultaProjeteis({ laudoId: editando.id, aberto: true });
              } : undefined}
              onAbrirAtalhos={() => setAtalhosLaudoAberto(true)}
              onAbrirCorretor={() => definirCorretorAberto(true)}
              onRecolherAutomaticamente={() => setPanelCollapsed(true)}
              conteudoPainel={conteudoPainelLateral}
            >
              <div data-diagnostico-id="laudos.editor-scroll" className="pr-2 [overflow-anchor:none]">
                {editorMode === 'single' ? (
                  <div className="min-w-0 space-y-3 pb-4">
                    <PlaceholderContextMenu editorId="laudo-single-editor" obterReescrita={assistente.prepararReescritaDoMenu} categorias={categorias} placeholders={placeholders} onInsertPlaceholder={inserirPlaceholder} exameMenuStructure={exameMenuStructure} exameCamposEspecificos={exameCamposEspecificos} categoriaExameId={categoriaExameId}>
                      <TinyMceEditor
                        key={criarChaveMontagemEditor('laudo-single-editor', versaoMontagemEditor)}
                        editorId="laudo-single-editor"
                        diagnosticoLaudo={{ sessao: sessaoEditor, montagem: versaoMontagemEditor, modo: editorMode }}
                        initialValue={singleEditorHtml}
                        somenteLeitura={remocaoGuiadaEmAndamento}
                        agruparAlteracoes
                        onAlteracaoPendente={() => registrarAlteracao('usuario')}
                        onChange={(html: string, origem) => {
                          registrarAlteracao(origem);
                          setSingleEditorHtml(html);
                        }}
                        height={560}
                        alturaAutomatica
                        placeholder="Edite o laudo completo..."
                        laudoId={editando.id}
                        repNumero={editando.rep_numero}
                        onIniciarProcessamentoImagem={() => iniciarProcessamentoImagem(sessaoEditor)}
                        onExecutarOperacaoFigura={operacao => executarOperacaoFigura(async () => {
                          if (sessaoAtual(sessaoEditor)) await operacao();
                        })}
                        onImageInserted={() => {
                          void reconciliarImagensDoEditor().catch(error => {
                            toast.error(obterMensagemErro(error, 'Não foi possível vincular a imagem inserida ao laudo.'));
                          });
                        }}
                        onSolicitarInsercaoFigura={editor => {
                          alvoInsercaoFiguraRef.current = { editor, bookmark: editor.selection.getBookmark(2, true) };
                          setInsercaoNoCursorSolicitada(Date.now());
                          if (panelPoppedOut) { window.ipcAPI.ilustracoes.closePanel(); setPanelPoppedOut(false); }
                          fecharAssistente();
                          setIlustracoesPanelOpen(true);
                          setPanelCollapsed(false);
                        }}
                        onSolicitarExclusaoFigura={solicitarExclusaoFigura}
                        placeholderChaves={placeholderChaves}
                        condToggles={exameToggles}
                        onFalhaInicializacao={() => {
                          if (!sessaoAtual(sessaoEditor)) return;
                          setSecoesColapsadas(Object.fromEntries(secoes.map((_, indice) => [indice, true])));
                          setSecoesMontadas(new Set());
                          setEditorMode('multi');
                          concluirInicializacao(cacheComparacaoRef.current?.resultado || '', sessaoEditor);
                          toast.warning('O documento completo demorou a abrir. Abra uma seção para continuar a edição.');
                        }}
                        onEditorInit={async (editor) => {
                          if (!await prepararConteudoEditor(editor, sessaoEditor)) return;
                          observarFigurasEditor(editor);
                          const htmlAtual = editor.getContent();
                          const secoesAtuais = parseSingleHtmlToSecoes(htmlAtual, secoes);
                          const conteudoComparavel = normalizarConteudoComparavel(montarHtmlEstruturalAtual(removerIlustracoesVazias(secoesAtuais)));
                          cacheComparacaoRef.current = { secoes: secoesAtuais, resultado: conteudoComparavel };
                          setSingleEditorHtml(htmlAtual);
                          concluirInicializacao(conteudoComparavel, sessaoEditor);
                          registrarEventoPagina('editor_pronto', { atualTamanho: htmlAtual.length });
                          registrarEditorIa(editor);
                        }}
                        onTabelaPlaceholderRestaurada={aplicarModoNoEditor}
                        onEstruturaTabelasAlterada={() => { conferirTabelasEditores(); }}
                        onDadosRepAtualizados={() => { void recarregarDadosRep(); }}
                        onSolicitarExclusaoBlocoCondicional={excluirBlocoCondicional}
                        onCampoReservadoDuploClique={solicitarPreenchimentoCampoReservado}
                        onFiguraRealClick={abrirIlustracoesPorFigura}
                        onSolicitarBusca={buscaLaudo.abrir}
                        onSolicitarSalvar={salvarPeloAtalho}
                        onSolicitarIdentificacaoProjetil={solicitarIdentificacaoProjetil}
                        onDummyFigureClick={(imagemId, ocorrenciaId) => {
                          setAcaoFiguraSolicitada({ acao: 'substituir', imagemId, ocorrenciaId });
                          abrirPainelIlustracoes();
                        }}
                        controlesFigura={controlesFigura}
                      />
                    </PlaceholderContextMenu>
                  </div>
                ) : (
                  <div className="min-w-0 space-y-6 pb-4">
                    {(() => {
                      const ids = new Set(secoes.flatMap(secao => secao.id ? [secao.id] : []));
                      const filhosPorPai = new Map<string, Array<{ secao: SecaoEditor; indice: number }>>();

                      secoes.forEach((secao, indice) => {
                        if (!secao.parentId || !ids.has(secao.parentId)) return;
                        const filhos = filhosPorPai.get(secao.parentId) || [];
                        filhos.push({ secao, indice });
                        filhosPorPai.set(secao.parentId, filhos);
                      });

                      const renderizarSecao = (secao: SecaoEditor, idx: number, aninhada = false): React.ReactNode => {
                        const isIlustracoes = secao.titulo.trim().toUpperCase() === 'ILUSTRAÇÕES';
                        const tituloVisual = secao.nivel === 2 ? 'Seção principal' : 'Subseção';
                        const filhas = secao.id ? filhosPorPai.get(secao.id) || [] : [];
                        const exibirEditor = filhas.length === 0 || !conteudoHtmlEhVazio(secao.conteudo);
                        const chave = chaveSecao(secoes, idx);

                        return (
                          <Collapsible
                            key={isIlustracoes ? `ilus-${chave}-${ilustracoesKey}` : chave}
                            open={!secoesColapsadas[idx]}
                            onOpenChange={(open) => {
                              setSecoesColapsadas(prev => ({ ...prev, [idx]: !open }));
                              if (open) setSecoesMontadas(prev => new Set(prev).add(idx));
                            }}
                            className={cn(
                              'min-w-0 max-w-full rounded-lg',
                              getClasseSecaoEstrutural(secao),
                              aninhada && 'rounded-md border-0 bg-transparent shadow-none',
                            )}
                          >
                            <div className={cn(
                              'flex min-w-0 items-center justify-between cursor-default',
                              aninhada
                                ? 'rounded-md border-l-4 border-l-primary/40 bg-muted/50 px-3 py-2'
                                : 'p-4',
                            )}>
                              <CollapsibleTrigger asChild>
                                <div className="flex min-w-0 flex-1 items-center gap-3 cursor-pointer">
                                  <div className={cn(
                                    'bg-primary/10 text-primary',
                                    aninhada ? 'rounded-md p-1.5' : 'rounded-full p-2',
                                  )}>
                                    <Edit size={18} />
                                  </div>
                                  <div className="min-w-0">
                                    <h3 className={cn('font-semibold', aninhada ? 'text-base' : 'text-lg')}>{secao.titulo}</h3>
                                    <p className="text-sm text-muted-foreground">{tituloVisual} · clique para expandir/recolher</p>
                                    <IndicadoresSecao ocultarTitulo={secao.ocultarTitulo} contarNaNumeracao={secao.contarNaNumeracao} />
                                  </div>
                                </div>
                              </CollapsibleTrigger>
                              <ChevronDown className="h-4 w-4 transition-transform duration-200" />
                            </div>
                            <CollapsibleContent className={cn(aninhada ? 'px-2 pb-2 pt-2' : 'border-t p-3')} forceMount>
                              {exibirEditor && secoesMontadas.has(idx) && (
                                <PlaceholderContextMenu editorId={`secao-${idx}`} obterReescrita={assistente.prepararReescritaDoMenu} categorias={categorias} placeholders={placeholders} onInsertPlaceholder={inserirPlaceholder} exameMenuStructure={exameMenuStructure} exameCamposEspecificos={exameCamposEspecificos} categoriaExameId={categoriaExameId}>
                                <div className={isIlustracoes ? 'relative' : ''}>
                                  <TinyMceEditor
                                    key={criarChaveMontagemEditor(`secao-${idx}`, versaoMontagemEditor)}
                                    editorId={`secao-${idx}`}
                                    diagnosticoLaudo={{ sessao: sessaoEditor, montagem: versaoMontagemEditor, modo: editorMode }}
                                    initialValue={secao.conteudo}
                                    somenteLeitura={remocaoGuiadaEmAndamento}
                                    agruparAlteracoes
                                    onAlteracaoPendente={() => registrarAlteracao('usuario')}
                                    onChange={(txt, origem) => {
                                      if (origem === 'usuario' && isIlustracoes && secao.conteudo.includes('laudo-figure')
                                        && conteudoHtmlEhVazio(txt) && filhas.length === 0) {
                                        registrarAlteracao(origem);
                                        setSecoes(atuais => atuais.filter((_, indice) => indice !== idx));
                                        toast.success('Seção ILUSTRAÇÕES removida', {
                                          action: { label: 'Desfazer', onClick: () => setSecoes(atuais => {
                                            const restauradas = [...atuais];
                                            restauradas.splice(Math.min(idx, restauradas.length), 0, secao);
                                            return restauradas;
                                          }) },
                                        });
                                      } else {
                                        atualizarConteudoSecao(idx, txt, origem);
                                      }
                                    }}
                                    height={400}
                                    alturaAutomatica
                                    laudoId={editando.id}
                                    repNumero={editando.rep_numero}
                                    onIniciarProcessamentoImagem={() => iniciarProcessamentoImagem(sessaoEditor)}
                                    onExecutarOperacaoFigura={operacao => executarOperacaoFigura(async () => {
                                      if (sessaoAtual(sessaoEditor)) await operacao();
                                    })}
                                    onImageInserted={() => {
                                      void reconciliarImagensDoEditor().catch(error => {
                                        toast.error(obterMensagemErro(error, 'Não foi possível vincular a imagem inserida ao laudo.'));
                                      });
                                    }}
                                    onSolicitarInsercaoFigura={editor => {
                                      alvoInsercaoFiguraRef.current = { editor, bookmark: editor.selection.getBookmark(2, true) };
                                      setInsercaoNoCursorSolicitada(Date.now());
                                      if (panelPoppedOut) { window.ipcAPI.ilustracoes.closePanel(); setPanelPoppedOut(false); }
                                      fecharAssistente();
                                      setIlustracoesPanelOpen(true);
                                      setPanelCollapsed(false);
                                    }}
                                    onSolicitarExclusaoFigura={solicitarExclusaoFigura}
                                    placeholderChaves={placeholderChaves}
                                    onEditorInit={async (editor) => {
                                      if (!await prepararConteudoEditor(editor, sessaoEditor)) return;
                                      observarFigurasEditor(editor);
                                      registrarEditorIa(editor);
                                      if (isIlustracoes) handleIlustracoesEditorInit(editor);
                                    }}
                                    onTabelaPlaceholderRestaurada={aplicarModoNoEditor}
                                    onEstruturaTabelasAlterada={() => { conferirTabelasEditores(); }}
                                    onDadosRepAtualizados={() => { void recarregarDadosRep(); }}
                                    condToggles={exameToggles}
                                    onSolicitarExclusaoBlocoCondicional={excluirBlocoCondicional}
                                    onCampoReservadoDuploClique={solicitarPreenchimentoCampoReservado}
                                    onFiguraRealClick={abrirIlustracoesPorFigura}
                                    onSolicitarBusca={buscaLaudo.abrir}
                                    onSolicitarSalvar={salvarPeloAtalho}
                                    onSolicitarIdentificacaoProjetil={solicitarIdentificacaoProjetil}
                                    onDummyFigureClick={(imagemId, ocorrenciaId) => {
                                      setAcaoFiguraSolicitada({ acao: 'substituir', imagemId, ocorrenciaId });
                                      abrirPainelIlustracoes();
                                    }}
                                    controlesFigura={controlesFigura}
                                  />

                                  {isIlustracoes && ilustracoesRemounting && (
                                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 rounded">
                                      <div className="flex flex-col items-center gap-3">
                                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                        <span className="text-sm text-muted-foreground">Carregando editor...</span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                                </PlaceholderContextMenu>
                              )}

                              {filhas.length > 0 && (
                                <div className={cn('space-y-3 px-1 pb-1', exibirEditor && 'mt-3')}>
                                  {filhas.map(filha => renderizarSecao(filha.secao, filha.indice, true))}
                                </div>
                              )}
                            </CollapsibleContent>
                          </Collapsible>
                        );
                      };

                      return secoes
                        .map((secao, indice) => ({ secao, indice }))
                        .filter(({ secao }) => !secao.parentId || !ids.has(secao.parentId))
                        .map(({ secao, indice }) => renderizarSecao(secao, indice));
                    })()}
                  </div>
                )}
                <RodapeEditorLaudo
                  estadoSalvamento={estadoSalvamento}
                  operacaoEmAndamento={operacaoEmAndamento}
                  onVoltar={handleVoltar}
                  onVoltarAoTopo={handleVoltarAoTopo}
                  onSalvar={() => void handleSalvar()}
                />
              </div>
            </PainelLateralRedimensionavel>
          </CardContent>
        </Card>

        {figuraAmpliadaId && (() => {
          const figurasReais = extrairFigurasDoEditor().filter(figura => !figura.dummy);
          const indice = figurasReais.findIndex(figura => figura.ocorrenciaId === figuraAmpliadaId);
          return indice >= 0 && (
            <VisualizadorFiguras laudoId={editando.id} figuras={figurasReais} indiceInicial={indice} onFechar={() => setFiguraAmpliadaId(null)} />
          );
        })()}

        {permiteConsultarProjeteis && consultaProjeteis?.laudoId === editando.id && <React.Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 text-sm text-muted-foreground" role="status">Carregando ferramenta de projéteis...</div>}><FerramentaProjeteis key={editando.id} dialogo={{
          aberto: consultaProjeteis.aberto,
          aoAlterarAbertura: aberto => setConsultaProjeteis(atual => atual?.laudoId === editando.id
            ? { ...atual, aberto }
            : { laudoId: editando.id, aberto }),
          aoFechar: () => {
            const restaurarFoco = restaurarFocoProjeteisRef.current;
            restaurarFocoProjeteisRef.current = null;
            if (restaurarFoco) restaurarFoco();
            else botaoProjeteisRef.current?.focus();
          },
          preenchimento: consultaProjeteis.preenchimento,
        }} /></React.Suspense>}
        {croqui.aberto && <LimiteCroqui key={editando.id} className="fixed inset-0 z-50 bg-background" titulo="O croqui encontrou um problema"
          descricao="O laudo continua aberto. Feche o croqui para voltar a ele."
          acoes={() => <Button type="button" variant="outline" onClick={croqui.fechar}>Fechar croqui</Button>}
        ><React.Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 text-sm text-muted-foreground" role="status">Carregando croqui...</div>}>
          <CroquiLaudoDialog key={editando.id} laudoId={editando.id} situarFigura={croqui.situarFigura} aplicarFigura={croqui.aplicarFigura}
            onFechar={() => { croqui.fechar(); queueMicrotask(() => botaoCroquiRef.current?.focus()); }} />
        </React.Suspense></LimiteCroqui>}
        {apresentacaoAberta && <React.Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 text-sm text-muted-foreground" role="status">Carregando cabeçalho e fechamento...</div>}>
          <ApresentacaoLaudoDialog
            key={editando.id}
            abaInicial={apresentacaoAberta}
            laudoId={editando.id}
            apresentacaoJson={editando.apresentacao_json}
            categorias={categorias}
            placeholders={placeholders}
            placeholderChaves={placeholderChaves}
            onSalvo={salvo => {
              setEditando(atual => atual?.id === salvo.id ? { ...atual, apresentacao_json: salvo.apresentacao_json, updated_at: salvo.updated_at } : atual);
              setLaudos(atuais => atuais.map(item => item.id === salvo.id ? { ...item, updated_at: salvo.updated_at } : item));
            }}
            onFechar={() => { setApresentacaoAberta(null); queueMicrotask(() => botaoApresentacaoRef.current?.focus()); }}
          />
        </React.Suspense>}
        <AtalhosLaudoDialog aberto={atalhosLaudoAberto} onAbertoChange={setAtalhosLaudoAberto} />
        <CorretorOrtograficoDialog aberto={corretorAberto} onAbertoChange={definirCorretorAberto} />
        <IndicePlaceholdersDialog
          open={indicePlaceholdersOpen}
          onOpenChange={setIndicePlaceholdersOpen}
          itens={itensIndicePlaceholders}
        />

        <ExportarBkpLaudoDialog
          aberto={exportarBkpAberto}
          laudoId={editando.id}
          emAndamento={editando.status === 'Em andamento'}
          falhaConversa={assistente.propsPainel.falhaConversa}
          onAbertoChange={setExportarBkpAberto}
        />

        <Dialog open={dialogoCampoReservadoAberto} onOpenChange={aberto => {
          if (!aberto) fecharDialogoCampoReservado();
        }}>
          <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-5xl flex-col overflow-hidden">
            <DialogHeader className="shrink-0">
              <DialogTitle>Personalizar texto neste laudo</DialogTitle>
              <DialogDescription>
                O valor será aplicado somente neste laudo e não altera a REP.
              </DialogDescription>
              {contextoCampoReservado && (
                <div className="space-y-2 break-words rounded-md border border-l-4 border-l-primary bg-accent p-4 text-left text-accent-foreground" role="group" aria-label="Informação em edição">
                  <p className="text-xs font-medium">Informação em edição</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 text-lg font-bold leading-snug text-foreground">{contextoCampoReservado.nome}</p>
                    {contextoCampoReservado.unidade && (
                      <Badge variant="outline" className="max-w-full whitespace-normal break-words border-primary/20 bg-primary/10 text-primary">
                        Unidade: {contextoCampoReservado.unidade}
                      </Badge>
                    )}
                  </div>
                  {contextoCampoReservado.tabela && <p className="text-sm font-medium">{contextoCampoReservado.tabela}</p>}
                  {contextoCampoReservado.secao && <p className="text-xs text-muted-foreground">Seção: {contextoCampoReservado.secao}</p>}
                  {contextoCampoReservado.trecho && <p className="text-sm">Trecho: {contextoCampoReservado.trecho}</p>}
                  <Badge variant="outline" className="bg-muted/50 text-muted-foreground">
                    {campoReservadoSelecionadoRef.current?.elemento.hasAttribute('data-placeholder') ? 'Vinculado à REP' : 'Preenchimento manual'}
                  </Badge>
                </div>
              )}
            </DialogHeader>
            <div className="min-h-0 space-y-3 overflow-y-auto">
              {(() => {
                const chave = campoReservadoSelecionadoRef.current?.elemento.getAttribute('data-placeholder')?.slice(2, -2);
                const valor = chave ? criarConsultaPlaceholder(mapaPlaceholdersResolvidos)(chave)?.valor : '';
                const textoOriginal = valor ? new DOMParser().parseFromString(valor, 'text/html').body.textContent?.trim() : '';
                if (!chave) return null;
                return (
                  <div className="space-y-2 text-left" role="group" aria-label="Origem do campo">
                    {chave && (
                      <div className="space-y-1 rounded-md border bg-muted/30 px-3 py-2">
                        <p className="text-xs font-medium text-muted-foreground">Valor original da REP</p>
                        <p className="break-words text-sm">{textoOriginal || 'Não preenchido'}</p>
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="space-y-2" role="group" aria-labelledby="rotulo-texto-campo-laudo">
                <p id="rotulo-texto-campo-laudo" className="text-sm font-semibold">Texto neste laudo</p>
                {dialogoCampoReservadoAberto && <EditorCampoLaudo valor={valorInicialCampoReservado} elementoOrigem={campoReservadoSelecionadoRef.current?.elemento}
                  onRecuoChange={recuo => { rascunhoRecuoCampoReservadoRef.current = recuo; }}
                  onChange={html => { rascunhoCampoReservadoRef.current = html; setErroCampoReservado(null); }} />}
              </div>
              {erroCampoReservado && <MensagemCurta>{erroCampoReservado}</MensagemCurta>}
            </div>
            <DialogFooter className="shrink-0">
              {campoReservadoSelecionadoRef.current?.elemento.hasAttribute('data-placeholder-personalizado-html') && campoReservadoSelecionadoRef.current.elemento.hasAttribute('data-placeholder') && <Button type="button" variant="secondary" onClick={restaurarValorDaRep}>Restaurar valor da REP</Button>}
              <Button type="button" variant="outline" onClick={fecharDialogoCampoReservado}>Cancelar</Button>
              <Button type="button" onClick={confirmarPreenchimentoCampoReservado}>Aplicar valor</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal de Visualização (Preview PDF) */}
        <Dialog open={previewOpen} onOpenChange={(open) => {
          if (!open && previewBlobUrl) {
            URL.revokeObjectURL(previewBlobUrl);
            setPreviewBlobUrl('');
          }
          setPreviewOpen(open);
        }}>
          <DialogContent className="max-w-[90vw] w-[1000px] h-[95vh] flex flex-col p-0 overflow-hidden">
            <DialogHeader className="p-4 border-b">
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Pré-visualização do Laudo (PDF)
                <ReiterandoBadge numeroRep={editando.rep_numero} />
              </DialogTitle>
            </DialogHeader>
            <div className="flex-1 bg-slate-100 dark:bg-slate-800">
              {carregandoPreview ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Gerando PDF...
                </div>
              ) : (
                <iframe
                  src={previewBlobUrl}
                  className="w-full h-full border-0"
                  title="Preview PDF"
                  onError={() => toast.error('Não foi possível abrir a prévia. Baixe o PDF para visualizá-lo.')}
                />
              )}
            </div>
            <div className="p-4 border-t flex justify-end gap-2 bg-background">
              <Button variant="outline" onClick={() => baixarPdfVisualizado(previewBlobUrl, nomeArquivoPreview)} disabled={!previewBlobUrl}>
                <Download className="mr-2 h-4 w-4" />
                Baixar PDF
              </Button>
              <Button variant="outline" onClick={() => setPreviewOpen(false)}>Fechar</Button>
            </div>
          </DialogContent>
        </Dialog>

        <DialogosAssistenteIa dialogos={assistente.dialogos} onAbrirConfiguracoes={() => navigate('/modelos-ia')} />

        <AtualizarRepGdlDialog
          open={repIdParaAtualizarGdl !== null}
          repId={repIdParaAtualizarGdl}
          onOpenChange={aberto => { if (!aberto) setRepIdParaAtualizarGdl(null); }}
          onConcluida={(resultado) => {
            void carregarLaudos();
            if (laudoAtualRef.current === editando.id) void handleEditar(editando, true);
            toast.success(resultado.camposAtualizados === 0 && resultado.pecasAtualizadas === 0 && resultado.laudoReconciliado
              ? 'Estrutura do laudo reconciliada com os dados locais.'
              : 'REP atualizada com as informações do GDL.');
          }}
        />
      </div>
      </TooltipProvider>
    );
  }

  // Modo lista
  return (
    <div className="w-full px-4 md:px-8 py-4 md:py-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Laudos</h1>
          <p className="text-muted-foreground mt-1">Escreva e edite os laudos periciais usando os templates cadastrados</p>
        </div>
        <ImportarBkpLaudo onImportado={async () => { await carregarLaudos(); await carregarPlaceholders(); }} />
      </div>

      <Tabs value={tabFiltro} onValueChange={value => setTabFiltro(value as AbaLaudos)} className="w-full">
        <TabsList className="w-full h-auto bg-transparent p-0 gap-3 flex mb-4">
          <TabsTrigger value="todos" className={pillVariant('todos')}>
            {tabFiltro !== 'todos' && <span className={dotClasses('todos')} />}
            Todos
            <span className={badgePill('todos')}>{contagem.todos}</span>
          </TabsTrigger>
          <TabsTrigger value="em_andamento" className={pillVariant('em_andamento')}>
            <span className={dotClasses('em_andamento')} />
            Em andamento
            <span className={badgePill('em_andamento')}>{contagem.em_andamento}</span>
          </TabsTrigger>
          <TabsTrigger value="concluidos" className={pillVariant('concluidos')}>
            <span className={dotClasses('concluidos')} />
            Concluídos
            <span className={badgePill('concluidos')}>{contagem.concluidos}</span>
          </TabsTrigger>
          <TabsTrigger value="entregues" className={pillVariant('entregues')}>
            <span className={dotClasses('entregues')} />
            Entregues
            <span className={badgePill('entregues')}>{contagem.entregues}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle>{tituloTab[tabFiltro]}</CardTitle>
          <CardDescription>{laudosFiltrados.length} laudo(s)</CardDescription>
        </CardHeader>
        <CardContent>
          {filtroDashboard.size > 0 && <div className="mb-4 flex items-center justify-between rounded-md border border-primary/20 bg-accent/60 p-3 text-sm"><span>Filtro aplicado pelo dashboard.</span><Button variant="outline" size="sm" onClick={() => navigate('/laudos')}>Limpar filtro</Button></div>}
          {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{error}</AlertDescription></Alert>}
          {erroPdf && <Alert variant="destructive" className="mb-4">
            <AlertDescription>
              <p>{erroPdf.mensagem}</p>
              <div className="mt-2 flex gap-2">
                <Button type="button" variant="outline" onClick={erroPdf.repetir}>Tentar novamente</Button>
                <Button type="button" variant="ghost" onClick={() => setErroPdf(null)}>Fechar</Button>
              </div>
            </AlertDescription>
          </Alert>}

          {loading ? (
            <div className="text-center py-8 text-muted-foreground">Carregando...</div>
          ) : (
            <DataTable
              columns={laudoColumns}
              data={laudosFiltrados}
              densidade="compacta"
              enableRowPinning
              hideSearch
              defaultSorting={[{ id: "data_requisicao", desc: true }]}
              initialColumnVisibility={{
                template_nome: false,
                nome_envolvido: false,
                data_inicio: false,
              }}
            />
          )}
        </CardContent>
      </Card>

      <AlertDialog open={atualizacaoStatusPendente !== null} onOpenChange={aberto => {
        if (!aberto) setAtualizacaoStatusPendente(null);
      }}>
        <AlertDialogContent className="max-h-[90vh] max-w-2xl gap-5 overflow-y-auto">
          <AlertDialogHeader className="space-y-1">
            <AlertDialogTitle className="flex items-center gap-2 text-xl">
              <CircleAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              Há revisões a fazer
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                {atualizacaoStatusPendente && possuiPendenciasConclusaoLaudo(atualizacaoStatusPendente.pendencias) && <>
                  <Alert variant="atencao">
                    <AlertDescription>
                      Revise as pendências abaixo antes de {atualizacaoStatusPendente?.novoStatus === 'Entregue' ? 'entregá-lo' : 'concluí-lo'}.
                    </AlertDescription>
                  </Alert>
                  <div className="overflow-hidden rounded-md border">
                    <Table className="text-sm">
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead className="h-10 px-3">Seção</TableHead>
                          <TableHead className="h-10 whitespace-nowrap px-3 text-center">Padrão XXX</TableHead>
                          <TableHead className="h-10 whitespace-nowrap px-3 text-center">Figura-modelo</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {atualizacaoStatusPendente?.pendencias.secoes.map((secao, indice) => (
                          <TableRow key={`${secao.titulo}-${indice}`}>
                            <TableCell className="p-3 font-medium">{secao.titulo}</TableCell>
                            <TableCell className="whitespace-nowrap p-3 text-center">{secao.camposReservados || '—'}</TableCell>
                            <TableCell className="whitespace-nowrap p-3 text-center">{secao.figurasDummy || '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>}
                {atualizacaoStatusPendente && atualizacaoStatusPendente.croquis.length > 0 && (
                  <React.Suspense fallback={<p role="status">Carregando croquis...</p>}>
                    <PendenciasCroqui laudoId={atualizacaoStatusPendente.laudo.id} pendentes={atualizacaoStatusPendente.croquis} />
                  </React.Suspense>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {atualizacaoStatusPendente?.croquis.length
              ? <AlertDialogCancel onClick={() => { void handleEditar(atualizacaoStatusPendente.laudo); }}>Voltar à edição</AlertDialogCancel>
              : <AlertDialogCancel>Cancelar</AlertDialogCancel>}
            <AlertDialogAction onClick={confirmarAtualizacaoStatus}>
              {atualizacaoStatusPendente?.novoStatus === 'Entregue' ? 'Entregar' : 'Concluir'}
              {atualizacaoStatusPendente?.croquis.length ? ' e descartar pendências' : ' mesmo assim'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de confirmação para exclusão de laudo */}
      <Dialog open={deleteDialogOpen} onOpenChange={(open) => {
        if (!open) { setSenhaExclusao(''); setSenhaExclusaoErro(''); }
        setDeleteDialogOpen(open);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Excluir Laudo
            </DialogTitle>
          </DialogHeader>

          {passoExclusao === 'senha' ? (
            <>
              <div className="space-y-3">
                <Alert variant="destructive">
                  <AlertDescription>
                    <strong>ATENÇÃO:</strong> Este laudo está <strong>{laudoParaExcluir && precisaSenhaParaExcluir(laudoParaExcluir.status) ? laudoParaExcluir.status : 'concluído ou entregue'}</strong>. A exclusão é irreversível, a REP
                    voltará para <strong>Pendente</strong> e esta ação requer autenticação.
                  </AlertDescription>
                </Alert>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Lock className="h-4 w-4" />
                    Digite sua senha para confirmar a exclusão
                  </div>
                  <Input
                    type="password"
                    placeholder="••••••••"
                    value={senhaExclusao}
                    onChange={e => { setSenhaExclusao(e.target.value); setSenhaExclusaoErro(''); }}
                    onKeyDown={e => { if (e.key === 'Enter') handleConfirmarExclusao(); }}
                    disabled={verificandoSenhaExclusao}
                    autoFocus
                  />
                  {senhaExclusaoErro && (
                    <MensagemCurta>{senhaExclusaoErro}</MensagemCurta>
                  )}
                  {textoEsperaSenha && (
                    <MensagemCurta className="font-medium tabular-nums">{textoEsperaSenha}</MensagemCurta>
                  )}
                </div>
                {erroExclusao && <Alert variant="destructive"><AlertDescription>{erroExclusao}</AlertDescription></Alert>}
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <Button variant="outline" onClick={() => setDeleteDialogOpen(false)} disabled={verificandoSenhaExclusao}>
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleConfirmarExclusao}
                  disabled={verificandoSenhaExclusao || emEsperaSenha || !senhaExclusao}
                >
                  {verificandoSenhaExclusao ? 'Excluindo...' : 'Confirmar Exclusão'}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-3">
                <p>Tem certeza que deseja excluir o laudo da REP nº <strong>{laudoParaExcluir?.rep_numero}</strong>?</p>
                <Alert variant="destructive">
                  <AlertDescription>
                    A REP vinculada voltará para o status <strong>Pendente</strong>.
                  </AlertDescription>
                </Alert>
                {erroExclusao && <Alert variant="destructive"><AlertDescription>{erroExclusao}</AlertDescription></Alert>}
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>Cancelar</Button>
                <Button variant="destructive" onClick={() => void handleExcluir()}>Excluir Laudo</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {timelineLaudo && (
        <RepTimelineDialog
          open={timelineOpen}
          onOpenChange={setTimelineOpen}
          repId={timelineLaudo.rep_id}
          repNumero={timelineLaudo.rep_numero}
        />
      )}

      {/* Preview PDF da lista */}
      <Dialog open={listaPreviewOpen} onOpenChange={(open) => {
        if (!open && listaPreviewBlobUrl) {
          URL.revokeObjectURL(listaPreviewBlobUrl);
          setListaPreviewBlobUrl('');
        }
        setListaPreviewOpen(open);
      }}>
        <DialogContent className="max-w-[90vw] w-[1000px] h-[95vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b">
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Pré-visualização do Laudo (PDF)
              <ReiterandoBadge numeroRep={numeroRepListaPreview} />
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 bg-slate-100 dark:bg-slate-800">
            {listaPreviewLoading ? (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                Gerando PDF...
              </div>
            ) : (
              <iframe
                src={listaPreviewBlobUrl}
                className="w-full h-full border-0"
                title="Preview PDF"
                onError={() => toast.error('Não foi possível abrir a prévia. Baixe o PDF para visualizá-lo.')}
              />
            )}
          </div>
          <div className="p-4 border-t flex justify-end gap-2 bg-background">
            <Button variant="outline" onClick={() => baixarPdfVisualizado(listaPreviewBlobUrl, nomeArquivoListaPreview)} disabled={!listaPreviewBlobUrl}>
              <Download className="mr-2 h-4 w-4" />
              Baixar PDF
            </Button>
            <Button variant="outline" onClick={() => setListaPreviewOpen(false)}>Fechar</Button>
          </div>
        </DialogContent>
      </Dialog>
      <AtualizarRepGdlDialog
        open={repIdParaAtualizarGdl !== null}
        repId={repIdParaAtualizarGdl}
        onOpenChange={aberto => { if (!aberto) setRepIdParaAtualizarGdl(null); }}
        onConcluida={(resultado) => {
          void carregarLaudos();
          toast.success(resultado.camposAtualizados === 0 && resultado.pecasAtualizadas === 0 && resultado.laudoReconciliado
            ? 'Estrutura do laudo reconciliada com os dados locais.'
            : 'REP atualizada com as informações do GDL.');
        }}
      />
      <EnviarCopiaGoogleDriveDialog
        aberto={laudoParaEnviarDrive !== null}
        laudoId={laudoParaEnviarDrive?.id ?? null}
        onAbertoChange={aberto => { if (!aberto) setLaudoParaEnviarDrive(null); }}
      />

    </div>
  );
};
