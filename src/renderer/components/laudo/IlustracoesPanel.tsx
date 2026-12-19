import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical,
  Trash2,
  Maximize2,
  Info,
  Plus,
  Image as ImageIcon,
  ListChecks,
  ExternalLink,
  RefreshCw,
  Minus,
  Search,
  SearchX,
  ImageDown,
  ScanText,
  Sparkles,
  Crop,
  ChevronsRight,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@/components/ui/tooltip';
import Lightbox, { stopNavigationEventsPropagation } from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Captions from "yet-another-react-lightbox/plugins/captions";
import Counter from "yet-another-react-lightbox/plugins/counter";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/captions.css";
import "yet-another-react-lightbox/plugins/counter.css";
import { toast } from 'sonner';
import { Lens } from '@/components/ui/lens';
import {
  AJUSTE_VISUAL_MAXIMO_ALTURA_PAR,
  AJUSTE_VISUAL_MINIMO_ALTURA_PAR,
  ajusteVisualPorAlturaPar,
  alturaParPorAjusteVisual,
  PASSO_AJUSTE_VISUAL_ALTURA_PAR,
  type AjusteVisualParFiguras,
} from '@shared/figura/enquadramento';
import { ehResultadoInsercaoFiguras } from '@shared/figura/painel';
import { MENSAGEM_DESCRICAO_IA_BLOQUEADA, MENSAGEM_LEGENDA_IA_BLOQUEADA } from '@shared/types/ia.types';
import { GdlImagensRepModal } from '@/components/laudo/GdlImagensRepModal';
import { SeletorFiguraDialog } from '@/components/laudo/SeletorFiguraDialog';
import { AvisoGeracaoLegenda } from '@/components/laudo/AvisoGeracaoLegenda';
import { useGeracaoLegendaIa, type AcoesLegendaIa, type AvisoLegendaIa } from '@/components/laudo/useGeracaoLegendaIa';
import { EditorFiguraDialog, type AjustesFigura } from '@/components/laudo/EditorFiguraDialog';
import { PreencherDummiesDialog } from '@/components/laudo/PreencherDummiesDialog';
import type { ImagemRepGdlAdicionadaAoLaudo } from '@shared/types/gdl-arquivos.types';
import type { ImagemLaudoResumo, ResultadoAtualizacaoFiguras, ResultadoExclusaoArquivoImagem, ResultadoInsercaoFiguras } from '@shared/types/imagem-laudo.types';
import { ajustesFiguraValidos } from '@shared/types/imagem-laudo.types';

const MINIATURAS_POR_LOTE = 30;
const MINIATURA_PENDENTE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

function registrarDesempenhoIlustracao(operacao: string, inicio: number, metadados: Record<string, number | boolean>): void {
  window.ipcAPI.desempenho.registrar({ origem: 'ilustracao', categoria: 'painel', evento: 'concluido', operacao, duracaoMs: performance.now() - inicio, metadados });
}

function readFileAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Falha ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

export type { ImagemLaudo } from '@/features/figuras/tipos';
import type { ImagemLaudo } from '@/features/figuras/tipos';

function sugerirLegenda(nomeArquivo: string): string {
  return nomeArquivo.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

interface IlustracoesPanelProps {
  laudoId: string;
  onInsertImage: (imageUrl: string, imageId: string, legenda: string) => Promise<boolean> | boolean;
  onInsertAll?: (imagens: ImagemLaudo[]) => Promise<ResultadoInsercaoFiguras> | ResultadoInsercaoFiguras;
  onDeleteImage?: (imageId: string, indice?: number, ocorrenciaId?: string) => Promise<boolean> | boolean;
  onExcluirArquivo?: (imageId: string) => Promise<ResultadoExclusaoArquivoImagem | undefined>;
  onReorder?: (imagens: ImagemLaudo[]) => void;
  onRefreshHtml: (restaurarLegendas?: boolean) => Promise<ResultadoAtualizacaoFiguras>;
  /** Lista de figuras já existentes no editor (extraídas do HTML pelo LaudosPage) */
  figurasNoEditor?: ImagemLaudo[];
  figurasDevolvidas?: ImagemLaudo[];
  imagensProtegidas?: string[];
  /** Callback quando o painel altera a legenda de uma figura existente no editor */
  onUpdateLegendaInEditor?: (id: string, legenda: string, ocorrenciaId?: string) => Promise<void> | void;
  syncEnabled?: boolean;
  figuraAtivaId?: string | null;
  figuraAtivaOcorrenciaId?: string | null;
  onSyncToggle?: (enabled: boolean) => void;
  onScrollToFigure?: (imageId: string, ocorrenciaId?: string) => void;
  onPopOut?: () => void;
  onRecolher?: () => void;
  onFechar?: () => void;
  onReplaceImage?: (imageId: string, imagem: ImagemLaudo, indice?: number) => Promise<boolean> | boolean;
  onEditImage?: (indice: number, imagem: ImagemLaudo, imagemOrigemId: string, imagemAnteriorId: string) => Promise<void> | void;
  onPrevisualizarAlturaPar?: (indice: number, alturaPercentual: number, ocorrenciaId?: string) => void;
  onConfirmarAlturaPar?: (indice: number, alturaPercentual: number, ocorrenciaId?: string) => Promise<boolean> | boolean | void;
  onCancelarAlturaPar?: (indice: number, ocorrenciaId?: string) => void;
  onDefinirAjusteVisualPar?: (indice: number, ajusteVisual: AjusteVisualParFiguras, ocorrenciaId?: string) => Promise<boolean> | boolean | void;
  legendaIa?: AcoesLegendaIa;
  /** Abre o Assistente com a figura indicada e pede a descrição. */
  onDescreverFigura?: (imagemId: string, ocorrenciaId?: string) => void;
  legendaIaBloqueada?: boolean;
  figuraSubstituicaoSolicitada?: string | null;
  ocorrenciaSubstituicaoSolicitada?: string | null;
  onFiguraSubstituicaoSolicitadaConsumida?: () => void;
  insercaoNoCursorSolicitada?: number | null;
  onInsercaoNoCursorConsumida?: () => void;
  onInserirNoCursor?: (imagem: ImagemLaudo) => Promise<boolean> | boolean;
  onIniciarProcessamentoImagem?: () => () => void;
}

interface SortableItemProps {
  imagem: ImagemLaudo;
  onDelete: (id: string) => void;
  onUpdateLegenda: (id: string, novaLegenda: string) => void;
  onInsert: (img: ImagemLaudo) => void;
  onPreview: (index: number) => void;
  index: number;
}

const SortableItem: React.FC<SortableItemProps> = ({
  imagem,
  onDelete,
  onUpdateLegenda,
  onInsert,
  onPreview,
  index
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: imagem.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 'auto',
    opacity: isDragging ? 0.5 : 1,
  };

  const [legenda, setLegenda] = useState(imagem.legenda);

  // Debounce para salvar legenda
  useEffect(() => {
    if (legenda === imagem.legenda) return;
    const timer = setTimeout(() => {
      onUpdateLegenda(imagem.id, legenda);
    }, 600);
    return () => clearTimeout(timer);
  }, [legenda, imagem.id, onUpdateLegenda, imagem.legenda]);

  return (
    <div ref={setNodeRef} style={style} className="group relative bg-card border rounded-lg p-2 mb-2 hover:shadow-sm transition-shadow">
      <div className="flex gap-3">
        <div
          {...attributes}
          {...listeners}
          className="flex items-center cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
        >
          <GripVertical size={18} />
        </div>

        <div className="relative h-20 w-20 flex-shrink-0 bg-muted rounded overflow-hidden border">
          <img
            src={imagem.thumbnailUrl}
            alt={imagem.legenda}
            className="h-full w-full object-cover cursor-pointer hover:scale-105 transition-transform"
            onClick={() => onPreview(index)}
          />
        </div>

        <div className="flex-1 flex flex-col justify-between min-w-0">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="relative">
                  <Input
                    value={legenda}
                    onChange={(e) => setLegenda(e.target.value)}
                    className="h-8 text-xs bg-transparent border-transparent hover:border-input focus:bg-background pr-7"
                    placeholder="Descreva a figura..."
                  />
                  {imagem.origem === 'gdl' && <Badge variant="secondary" className="absolute right-1 top-1 h-5 text-[9px]">GDL</Badge>}
                </div>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-[200px] text-xs">
                Descreva a figura para identificação no laudo. A numeração (Figura 01, 02...) é gerada automaticamente.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <div className="flex justify-end gap-1">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-primary" onClick={() => onInsert(imagem)}>
                    <Plus size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Insere a figura ao final da seção ILUSTRAÇÕES. Se a seção não existir, ela será criada.</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onPreview(index)}>
                    <Maximize2 size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Ampliar</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                    onClick={() => onDelete(imagem.id)}
                    aria-label={`Excluir imagem ${imagem.nomeArquivo || imagem.legenda || imagem.id}`}
                  >
                    <Trash2 size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Excluir permanentemente</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
      </div>
    </div>
  );
};

interface FiguraEditorItemProps {
  imagem: ImagemLaudo;
  index: number;
  ativo?: boolean;
  onDelete: (id: string, indice: number) => void;
  onUpdateLegenda: (id: string, legenda: string) => void;
  onPreview: () => void;
  onScrollToFigure?: (id: string, ocorrenciaId?: string) => void;
  onReplaceImage?: (id: string) => void;
  onEditImage?: () => void;
  legendaIa?: AcoesLegendaIa;
  onDescreverFigura?: (imagemId: string, ocorrenciaId?: string) => void;
  legendaIaBloqueada?: boolean;
  onPrevisualizarAlturaPar?: (alturaPercentual: number) => void;
  onConfirmarAlturaPar?: (alturaPercentual: number) => Promise<boolean> | boolean | void;
  onCancelarAlturaPar?: () => void;
  onDefinirAjusteVisualPar?: (ajusteVisual: AjusteVisualParFiguras) => Promise<boolean> | boolean | void;
}

const FiguraEditorItem: React.FC<FiguraEditorItemProps> = ({
  imagem,
  index,
  ativo = false,
  onDelete,
  onUpdateLegenda,
  onPreview,
  onScrollToFigure,
  onReplaceImage,
  onEditImage,
  legendaIa,
  onDescreverFigura,
  legendaIaBloqueada = false,
  onPrevisualizarAlturaPar,
  onConfirmarAlturaPar,
  onCancelarAlturaPar,
  onDefinirAjusteVisualPar,
}) => {
  const [legenda, setLegenda] = useState(imagem.legenda);
  const onUpdateLegendaRef = useRef(onUpdateLegenda);
  const legendaRef = useRef(legenda);
  legendaRef.current = legenda;
  const edicoesRef = useRef(0);
  const pedidoRef = useRef({ legenda: '', edicoes: 0 });

  /** Grava a digitação ainda no intervalo de espera, para a comparação partir do documento atual. */
  const registrarPendente = () => {
    if (legendaRef.current !== imagem.legenda) onUpdateLegendaRef.current(imagem.id, legendaRef.current);
  };

  const conflito = (texto: string): AvisoLegendaIa => ({
    tipo: 'proposta',
    texto,
    mensagem: 'A legenda ou a figura mudou enquanto a IA trabalhava. A sugestão não foi aplicada.',
  });

  const aplicarLegenda = async (nova: string, anterior: string): Promise<AvisoLegendaIa | null> => {
    if (!legendaIa) return null;
    if (!(await legendaIa.aplicar(imagem.id, anterior, nova, imagem.ocorrenciaId))) return conflito(nova);
    toast.success(`Legenda aplicada à Figura ${index + 1}.`, {
      duration: 15_000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void legendaIa.aplicar(imagem.id, nova, anterior, imagem.ocorrenciaId)
            .then(desfeito => { if (!desfeito) toast.error('A legenda mudou depois; nada foi desfeito.'); })
            .catch((erro: unknown) => toast.error(erro instanceof Error ? erro.message : 'Não foi possível desfazer.'));
        },
      },
    });
    return null;
  };

  const geracao = useGeracaoLegendaIa({
    gerar: async modelo => {
      if (!legendaIa) return { tipo: 'erro', mensagem: 'A geração de legenda não está disponível.' };
      registrarPendente();
      pedidoRef.current = { legenda: legendaRef.current.trim(), edicoes: edicoesRef.current };
      return legendaIa.gerar(imagem.id, modelo);
    },
    aoGerar: texto => edicoesRef.current === pedidoRef.current.edicoes
      ? aplicarLegenda(texto, pedidoRef.current.legenda)
      : conflito(texto),
  });

  useEffect(() => {
    setLegenda(imagem.legenda);
  }, [imagem.legenda]);
  onUpdateLegendaRef.current = onUpdateLegenda;
  const itemRef = useRef<HTMLDivElement>(null);
  const [ajusteAltura, setAjusteAltura] = useState(
    imagem.alturaParPercentual === undefined ? undefined : ajusteVisualPorAlturaPar(imagem.alturaParPercentual),
  );
  const previsualizacaoAlturaAtivaRef = useRef(false);
  const [ajustandoPar, setAjustandoPar] = useState(false);
  const onCancelarAlturaParRef = useRef(onCancelarAlturaPar);
  onCancelarAlturaParRef.current = onCancelarAlturaPar;

  useEffect(() => {
    if (!previsualizacaoAlturaAtivaRef.current) {
      setAjusteAltura(imagem.alturaParPercentual === undefined ? undefined : ajusteVisualPorAlturaPar(imagem.alturaParPercentual));
    }
  }, [imagem.alturaParPercentual]);

  useEffect(() => {
    if (ativo) return;
    if (previsualizacaoAlturaAtivaRef.current) onCancelarAlturaParRef.current?.();
    previsualizacaoAlturaAtivaRef.current = false;
  }, [ativo]);

  useEffect(() => () => {
    if (previsualizacaoAlturaAtivaRef.current) onCancelarAlturaParRef.current?.();
  }, []);

  useEffect(() => {
    if (ativo && itemRef.current) {
      const item = itemRef.current;
      const lista = item.parentElement;
      if (!lista) return;

      const limitesItem = item.getBoundingClientRect();
      const limitesLista = lista.getBoundingClientRect();
      if (limitesItem.top < limitesLista.top) {
        lista.scrollTo({
          top: lista.scrollTop - (limitesLista.top - limitesItem.top),
          behavior: 'smooth',
        });
      } else if (limitesItem.bottom > limitesLista.bottom) {
        lista.scrollTo({
          top: lista.scrollTop + (limitesItem.bottom - limitesLista.bottom),
          behavior: 'smooth',
        });
      }
    }
  }, [ativo]);

  useEffect(() => {
    if (legenda === imagem.legenda) return;
    const timer = setTimeout(() => {
      onUpdateLegendaRef.current(imagem.id, legenda);
    }, 600);
    return () => clearTimeout(timer);
  }, [legenda, imagem.id, imagem.legenda]);

  return (
    <div
      ref={itemRef}
      className={`flex flex-wrap items-center gap-2 bg-muted/30 rounded-lg p-2 border transition-all ${
        ativo ? 'ring-2 ring-primary border-primary/50 bg-primary/5' : 'border-border/50'
      }`}
    >
      <div className="w-12 h-12 rounded overflow-hidden shrink-0 bg-muted flex items-center justify-center relative cursor-pointer group/thumb"
        onClick={() => imagem.ocorrenciaId ? onScrollToFigure?.(imagem.id, imagem.ocorrenciaId) : onScrollToFigure?.(imagem.id)}
        title="Clique para localizar no editor"
      >
        <img
          src={imagem.thumbnailUrl || imagem.url}
          alt={imagem.legenda}
          className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
        <Badge
          className="absolute top-0 left-0 h-4 px-1 text-[9px] rounded-none rounded-br"
          variant="secondary"
          aria-label={imagem.dummy ? `Figura ${index + 1}, exemplo` : `Figura ${index + 1}`}
        >
          {`Fig. ${index + 1}`}
        </Badge>
      </div>
      <div className="flex h-12 min-w-0 flex-1 flex-col justify-between">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <input
                type="text"
                value={legenda}
                onChange={(e) => { edicoesRef.current += 1; setLegenda(e.target.value); }}
                placeholder="Descreva a figura..."
                className="w-full bg-transparent text-xs border-none outline-none p-0 text-foreground placeholder:text-muted-foreground/50 truncate"
              />
            </TooltipTrigger>
            <TooltipContent side="bottom" align="start" className="text-xs max-w-[250px]">
              A numeração (Figura 01, 02...) é gerada automaticamente
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <div className="flex h-5 items-center gap-1">
          {!imagem.dummy && (
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={onPreview}
              title="Ampliar"
            >
              <Maximize2 size={13} />
            </Button>
          )}
          {legendaIa && (
            // O botão desabilitado não recebe o ponteiro; o aviso precisa ficar no elemento externo.
            <span className="inline-flex shrink-0" title={legendaIaBloqueada ? MENSAGEM_LEGENDA_IA_BLOQUEADA : undefined}>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 text-primary hover:text-primary"
                onClick={() => geracao.iniciar()}
                disabled={legendaIaBloqueada || geracao.gerando}
                title={legendaIaBloqueada ? undefined : 'Gerar legenda com IA'}
                aria-label={legendaIaBloqueada ? MENSAGEM_LEGENDA_IA_BLOQUEADA : 'Gerar legenda com IA'}
              >
                <Sparkles size={13} className={geracao.gerando ? 'animate-pulse' : undefined} />
              </Button>
            </span>
          )}
          {onDescreverFigura && !imagem.dummy && (
            <span className="inline-flex shrink-0" title={legendaIaBloqueada ? MENSAGEM_DESCRICAO_IA_BLOQUEADA : undefined}>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 text-primary hover:text-primary"
                onClick={() => onDescreverFigura(imagem.id, imagem.ocorrenciaId)}
                disabled={legendaIaBloqueada}
                title={legendaIaBloqueada ? undefined : 'Descrever com IA'}
                aria-label={legendaIaBloqueada ? MENSAGEM_DESCRICAO_IA_BLOQUEADA : `Descrever figura ${index + 1} com IA`}
              >
                <ScanText size={13} />
              </Button>
            </span>
          )}
          {onReplaceImage && (
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 shrink-0 text-primary hover:text-primary"
              onClick={() => onReplaceImage(imagem.id)}
              title="Substituir figura"
            >
              <RefreshCw size={13} />
            </Button>
          )}
          {onEditImage && !imagem.dummy && <Button variant="ghost" size="icon" className="h-5 w-5 shrink-0 text-primary" onClick={onEditImage} title="Editar imagem" aria-label={`Editar figura ${index + 1}`}><Crop size={13} /></Button>}
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5 shrink-0 text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(imagem.id, index)}
            aria-label={imagem.dummy
              ? `Remover figura de exemplo ${index + 1}`
              : `Remover imagem em uso ${imagem.nomeArquivo || imagem.legenda || index + 1}`}
          >
            <Trash2 size={13} />
          </Button>
        </div>
      </div>
      {geracao.aviso && (
        <div className="basis-full">
          <AvisoGeracaoLegenda
            aviso={geracao.aviso}
            rotuloAplicar="Aplicar"
            onAplicar={texto => geracao.concluir(() => {
              registrarPendente();
              return aplicarLegenda(texto, legendaRef.current.trim());
            })}
            onCopiar={geracao.copiar}
            onAguardar={geracao.aguardar}
            onCancelarOperacao={() => void legendaIa?.cancelar()}
            onUsarModelo={geracao.iniciar}
            onTentarNovamente={() => geracao.iniciar()}
            onDescartar={geracao.descartar}
          />
        </div>
      )}
      {ativo && ajusteAltura !== undefined && onPrevisualizarAlturaPar && onConfirmarAlturaPar && (
        <div className="basis-full space-y-1 pt-1">
          {onDefinirAjusteVisualPar && (
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Preencher quadro</span>
              <Switch
                aria-label="Preencher quadro"
                checked={imagem.ajusteVisualPar === 'preencher'}
                disabled={ajustandoPar}
                onCheckedChange={preencher => {
                  const resultado = onDefinirAjusteVisualPar(preencher ? 'preencher' : 'conter');
                  if (resultado instanceof Promise) setAjustandoPar(true);
                  void Promise.resolve(resultado).then(aplicado => {
                    if (aplicado === false) throw new Error('O par de figuras não está mais disponível.');
                  }).catch((erro: unknown) => toast.error(erro instanceof Error ? erro.message : 'Não foi possível ajustar as figuras.'))
                    .finally(() => setAjustandoPar(false));
                }}
              />
            </div>
          )}
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Ajuste da altura</span>
            <span className="font-medium text-foreground">{ajusteAltura}%</span>
          </div>
          <Slider
            aria-label="Ajuste da altura"
            min={AJUSTE_VISUAL_MINIMO_ALTURA_PAR}
            max={AJUSTE_VISUAL_MAXIMO_ALTURA_PAR}
            step={PASSO_AJUSTE_VISUAL_ALTURA_PAR}
            disabled={ajustandoPar}
            value={[ajusteAltura]}
            onValueChange={([valor]) => {
              setAjusteAltura(valor);
              previsualizacaoAlturaAtivaRef.current = true;
              onPrevisualizarAlturaPar(alturaParPorAjusteVisual(valor));
            }}
            onValueCommit={([valor]) => {
              setAjusteAltura(valor);
              previsualizacaoAlturaAtivaRef.current = false;
              const resultado = onConfirmarAlturaPar(alturaParPorAjusteVisual(valor));
              if (resultado instanceof Promise) setAjustandoPar(true);
              void Promise.resolve(resultado).then(aplicado => {
                if (aplicado === false) throw new Error('O par de figuras não está mais disponível.');
              }).catch((erro: unknown) => {
                onCancelarAlturaPar?.();
                setAjusteAltura(imagem.alturaParPercentual === undefined ? undefined : ajusteVisualPorAlturaPar(imagem.alturaParPercentual));
                toast.error(erro instanceof Error ? erro.message : 'Não foi possível ajustar as figuras.');
              }).finally(() => setAjustandoPar(false));
            }}
          />
        </div>
      )}
    </div>
  );
};

export const IlustracoesPanel: React.FC<IlustracoesPanelProps> = ({
  laudoId,
  onInsertImage,
  onInsertAll,
  onDeleteImage,
  onExcluirArquivo,
  onReorder,
  onRefreshHtml,
  figurasNoEditor,
  figurasDevolvidas = [],
  imagensProtegidas = [],
  onUpdateLegendaInEditor,
  syncEnabled: _syncEnabled,
  figuraAtivaId,
  figuraAtivaOcorrenciaId,
  onSyncToggle: _onSyncToggle,
  onScrollToFigure,
  onPopOut,
  onRecolher,
  onFechar,
  onReplaceImage,
  onEditImage,
  onPrevisualizarAlturaPar,
  onConfirmarAlturaPar,
  onCancelarAlturaPar,
  onDefinirAjusteVisualPar,
  legendaIa,
  onDescreverFigura,
  legendaIaBloqueada,
  figuraSubstituicaoSolicitada,
  ocorrenciaSubstituicaoSolicitada,
  onFiguraSubstituicaoSolicitadaConsumida,
  insercaoNoCursorSolicitada,
  onInsercaoNoCursorConsumida,
  onInserirNoCursor,
  onIniciarProcessamentoImagem,
}) => {
  const [imagens, setImagens] = useState<ImagemLaudo[]>([]);
  const figurasDevolvidasAtuaisRef = useRef(figurasDevolvidas);
  figurasDevolvidasAtuaisRef.current = figurasDevolvidas;
  const [loading, setLoading] = useState(true);
  const [modalGdlAberto, setModalGdlAberto] = useState(false);
  const [figuraSubstituicaoId, setFiguraSubstituicaoId] = useState<string | null>(null);
  const [figuraSubstituicaoIndice, setFiguraSubstituicaoIndice] = useState<number | null>(null);
  const [figuraSubstituicaoOcorrencia, setFiguraSubstituicaoOcorrencia] = useState<string | undefined>();
  const [imagemSubstituicaoId, setImagemSubstituicaoId] = useState<string | null>(null);
  const [seletorSubstituicaoAberto, setSeletorSubstituicaoAberto] = useState(false);
  const [seletorInsercaoAberto, setSeletorInsercaoAberto] = useState(false);
  const insercaoNoCursorEmAndamentoRef = useRef(false);
  const substituicaoEmAndamentoRef = useRef(false);
  const preenchimentoEmAndamentoRef = useRef(false);
  const [preenchimentoDummiesAberto, setPreenchimentoDummiesAberto] = useState(false);
  const [indiceEdicao, setIndiceEdicao] = useState<number | null>(null);
  const figuraEdicaoRef = useRef<ImagemLaudo | null>(null);
  const [origemEdicao, setOrigemEdicao] = useState('');
  const [imagemBaseEdicaoId, setImagemBaseEdicaoId] = useState('');
  const [ajustesIniciaisEdicao, setAjustesIniciaisEdicao] = useState<AjustesFigura>();

  const abrirEdicao = async (indice: number, figura: ImagemLaudo) => {
    figuraEdicaoRef.current = figura;
    try {
      const respostaAtual = await window.ipcAPI.ilustracoes.obterImagem(laudoId, figura.id);
      let imagemAtual = respostaAtual.success ? respostaAtual.data?.dataUri : undefined;
      if (!imagemAtual) {
        if (figura.imagemOrigemId) throw new Error('A figura editada não está disponível para edição.');
        if (!/^data:image\/(?:jpeg|png|gif|bmp|webp);base64,/i.test(figura.url)) throw new Error('A imagem original não está disponível para edição.');
        const salva = await window.ipcAPI.ilustracoes.salvarImagem(laudoId, {
          id: figura.id, nomeArquivo: `figura-original-${indice + 1}`, dataUri: figura.url,
          legenda: figura.legenda, origem: 'local', sequencia: indice + 1,
        });
        if (!salva.success) throw new Error(salva.error || 'Não foi possível preservar a imagem original.');
        await window.ipcAPI.ilustracoes.arquivarImagem(laudoId, figura.id);
        imagemAtual = figura.url;
      }
      const origemId = respostaAtual.data?.imagemOrigemId || figura.imagemOrigemId;
      const ajustesRecebidos: unknown = respostaAtual.data?.ajustesFigura;
      const ajustes = ajustesFiguraValidos(ajustesRecebidos) ? ajustesRecebidos : undefined;
      let baseId = figura.id;
      let origem = imagemAtual;
      if (origemId && ajustes) {
        const respostaOrigem = await window.ipcAPI.ilustracoes.obterImagem(laudoId, origemId);
        if (respostaOrigem.success && respostaOrigem.data?.dataUri) {
          baseId = origemId;
          origem = respostaOrigem.data.dataUri;
        }
      }
      setOrigemEdicao(origem);
      setImagemBaseEdicaoId(baseId);
      setAjustesIniciaisEdicao(baseId === origemId ? ajustes : undefined);
      setIndiceEdicao(indice);
    } catch { toast.error('Não foi possível carregar a imagem para edição.'); }
  };

  const aplicarEdicao = async (dataUri: string, ajustes: AjustesFigura) => {
    if (indiceEdicao === null) return;
    const figuraAnterior = figuraEdicaoRef.current;
    const figura = figuraAnterior?.ocorrenciaId
      ? figurasNoEditor?.find(item => item.ocorrenciaId === figuraAnterior.ocorrenciaId && item.id === figuraAnterior.id)
      : figurasNoEditor?.[indiceEdicao];
    if (!figura || figura.id !== figuraAnterior?.id) throw new Error('A figura selecionada não está mais disponível.');
    const finalizarProcessamento = onIniciarProcessamentoImagem?.();
    try {
      const id = crypto.randomUUID();
      const resposta = await window.ipcAPI.ilustracoes.salvarImagem(laudoId, {
        id, nomeArquivo: `figura-editada-${indiceEdicao + 1}.png`, dataUri,
        legenda: figura.legenda, origem: 'local', sequencia: indiceEdicao + 1,
        imagemOrigemId: imagemBaseEdicaoId, ajustesJson: JSON.stringify(ajustes),
      });
      if (!resposta.success || !resposta.data) throw new Error(resposta.error || 'Não foi possível salvar a figura editada.');
      await onEditImage?.(indiceEdicao, { ...figura, id, url: '', thumbnailUrl: '', imagemOrigemId: imagemBaseEdicaoId }, imagemBaseEdicaoId, figura.id);
      await window.ipcAPI.ilustracoes.arquivarImagem(laudoId, id);
      toast.success('Figura editada');
    } finally {
      finalizarProcessamento?.();
    }
  };

  useEffect(() => {
    if (!figuraSubstituicaoSolicitada) return;
    setImagemSubstituicaoId(null);
    setFiguraSubstituicaoId(figuraSubstituicaoSolicitada);
    setFiguraSubstituicaoOcorrencia(ocorrenciaSubstituicaoSolicitada || figurasNoEditor?.find(figura => figura.id === figuraSubstituicaoSolicitada)?.ocorrenciaId);
    setSeletorSubstituicaoAberto(true);
    onFiguraSubstituicaoSolicitadaConsumida?.();
  }, [figuraSubstituicaoSolicitada, ocorrenciaSubstituicaoSolicitada, figurasNoEditor, onFiguraSubstituicaoSolicitadaConsumida]);
  useEffect(() => {
    if (insercaoNoCursorSolicitada === null || insercaoNoCursorSolicitada === undefined) return;
    setImagemSubstituicaoId(null);
    setSeletorInsercaoAberto(true);
    onInsercaoNoCursorConsumida?.();
  }, [insercaoNoCursorSolicitada, onInsercaoNoCursorConsumida]);
  const hashesGdlCapturados = useRef(new Set<string>());
  const geracaoMiniaturas = useRef(0);
  const miniaturasPendentes = useRef(new Set<string>());
  useEffect(() => {
    const pendentes = miniaturasPendentes.current;
    geracaoMiniaturas.current += 1;
    pendentes.clear();
    return () => { geracaoMiniaturas.current += 1; pendentes.clear(); };
  }, [laudoId]);

  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [imagensEmVisualizacao, setImagensEmVisualizacao] = useState<ImagemLaudo[]>([]);
  const [lightboxEditorIndex, setLightboxEditorIndex] = useState(-1);

  const [lensZoom, setLensZoom] = useState(2);
  const [lensSize, setLensSize] = useState(250);
  const [lensOn, setLensOn] = useState(true);
  const [atualizandoFiguras, setAtualizandoFiguras] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (figurasDevolvidas.length) setImagens(imagensAtuais => {
      const ids = new Set(imagensAtuais.map(imagem => imagem.id));
      const adicionadas: ImagemLaudo[] = [];
      for (const figura of figurasDevolvidas) {
        if (ids.has(figura.id)) continue;
        ids.add(figura.id);
        adicionadas.push({ ...figura, ocorrenciaId: undefined });
      }
      return adicionadas.length ? [...imagensAtuais, ...adicionadas] : imagensAtuais;
    });
  }, [figurasDevolvidas]);

  useEffect(() => {
    let cancelado = false;
    setLoading(true);
    void (async () => {
      const reconciliacao = await window.ipcAPI.ilustracoes.reconciliarImagens(laudoId);
      if (!reconciliacao.success) throw new Error(reconciliacao.error || 'Não foi possível verificar as imagens do laudo.');
      if (!cancelado && reconciliacao.data?.recuperadasParaPainel) {
        toast.info(`${reconciliacao.data.recuperadasParaPainel} imagem(ns) recuperada(s) para o painel.`);
      }
      if (!cancelado && reconciliacao.data?.arquivosAusentes) {
        toast.warning(`${reconciliacao.data.arquivosAusentes} imagem(ns) não está(ão) disponível(is) no armazenamento local.`);
      }
      const resultado = await window.ipcAPI.ilustracoes.listarImagens(laudoId);
      if (!resultado.success || !resultado.data) throw new Error(resultado.error || 'Não foi possível carregar as imagens do laudo.');
      const resultadoEstagio = await window.ipcAPI.ilustracoes.listarEstagio(laudoId);
      if (!resultadoEstagio.success || !resultadoEstagio.data) throw new Error(resultadoEstagio.error || 'Não foi possível recuperar as imagens temporárias.');
      const carregadas: ImagemLaudo[] = resultado.data.map((imagem: ImagemLaudoResumo) => ({
        id: imagem.id,
        url: '',
        thumbnailUrl: MINIATURA_PENDENTE,
        legenda: imagem.legenda,
        numero_figura: imagem.sequencia,
        sequencia: imagem.sequencia,
        created_at: imagem.createdAt,
        origem: imagem.origem === 'gdl' ? 'gdl' : undefined,
        sha256: imagem.sha256,
        nomeArquivo: imagem.nomeArquivo,
      }));
      const primeirosIds = carregadas.slice(0, MINIATURAS_POR_LOTE).map(imagem => imagem.id);
      const miniaturas = primeirosIds.length > 0
        ? await window.ipcAPI.ilustracoes.obterMiniaturas(laudoId, primeirosIds)
        : { success: true, data: [] };
      if (!miniaturas.success) throw new Error(miniaturas.error || 'Não foi possível carregar as miniaturas das imagens.');
      const miniaturasPorId = new Map((miniaturas.data || []).map(miniatura => [miniatura.id, miniatura.thumbnailDataUri]));
      if (cancelado) return;
      const idsPersistidos = new Set(carregadas.map(imagem => imagem.id));
      const temporarias: ImagemLaudo[] = resultadoEstagio.data.filter(imagem => !idsPersistidos.has(imagem.id)).map(imagem => ({
        id: imagem.id, url: '', thumbnailUrl: imagem.thumbnailDataUri,
        legenda: imagem.legenda, numero_figura: imagem.sequencia, sequencia: imagem.sequencia,
        created_at: new Date().toISOString(), origem: imagem.origem === 'gdl' ? 'gdl' : undefined,
        sha256: imagem.sha256, nomeArquivo: imagem.nomeArquivo,
      }));
      const todas = [...carregadas.map(imagem => ({ ...imagem, thumbnailUrl: miniaturasPorId.get(imagem.id) || imagem.thumbnailUrl })), ...temporarias];
      const idsDisponiveis = new Set(todas.map(imagem => imagem.id));
      for (const figura of figurasDevolvidasAtuaisRef.current) {
        if (idsDisponiveis.has(figura.id)) continue;
        idsDisponiveis.add(figura.id);
        todas.push({ ...figura, ocorrenciaId: undefined });
      }
      setImagens(todas);
      hashesGdlCapturados.current = new Set(
        todas.flatMap(imagem => imagem.origem === 'gdl' && imagem.sha256 ? [imagem.sha256] : []),
      );
    })().catch((error: unknown) => {
      if (cancelado) return;
      setImagens([]);
      hashesGdlCapturados.current.clear();
      toast.error(error instanceof Error ? error.message : 'Não foi possível carregar as imagens do laudo.');
    }).finally(() => {
      if (!cancelado) setLoading(false);
    });
    return () => { cancelado = true; };
  }, [laudoId]);

  const carregarMiniaturas = async (ids: string[]) => {
    const geracao = geracaoMiniaturas.current;
    const unicos = [...new Set(ids)].filter(id => !miniaturasPendentes.current.has(`${geracao}:${id}`));
    if (unicos.length === 0) return;
    for (const id of unicos) miniaturasPendentes.current.add(`${geracao}:${id}`);
    const inicio = performance.now();
    let resultado: Awaited<ReturnType<typeof window.ipcAPI.ilustracoes.obterMiniaturas>>;
    try {
      resultado = await window.ipcAPI.ilustracoes.obterMiniaturas(laudoId, unicos);
    } catch (erro) {
      if (geracao === geracaoMiniaturas.current) toast.error(erro instanceof Error ? erro.message : 'Não foi possível carregar as miniaturas.');
      return;
    } finally {
      for (const id of unicos) miniaturasPendentes.current.delete(`${geracao}:${id}`);
    }
    if (geracao !== geracaoMiniaturas.current) return;
    if (!resultado.success) {
      toast.error(resultado.error || 'Não foi possível carregar as próximas miniaturas.');
      return;
    }
    const miniaturasPorId = new Map((resultado.data || []).map(miniatura => [miniatura.id, miniatura.thumbnailDataUri]));
    setImagens(atuais => atuais.map(imagem => ({
      ...imagem,
      thumbnailUrl: miniaturasPorId.get(imagem.id) || imagem.thumbnailUrl,
    })));
    registrarDesempenhoIlustracao('carregar_miniaturas', inicio, { imagens: unicos.length, itensRenderizados: imagens.length });
  };

  const carregarMiniaturasPendentes = async () => {
    const ids = imagens
      .filter(imagem => imagem.thumbnailUrl === MINIATURA_PENDENTE)
      .slice(0, MINIATURAS_POR_LOTE)
      .map(imagem => imagem.id);
    await carregarMiniaturas(ids);
  };

  const carregarImagemCompleta = async (imagem: ImagemLaudo): Promise<ImagemLaudo> => {
    if (imagem.url) return imagem;
    const inicio = performance.now();
    const resultado = await window.ipcAPI.ilustracoes.obterImagem(laudoId, imagem.id);
    const temporaria = resultado.success && resultado.data ? null : await window.ipcAPI.ilustracoes.obterImagemEstagio(laudoId, imagem.id);
    const dataUri = resultado.data?.dataUri || temporaria?.data?.dataUri;
    if (!dataUri) throw new Error(resultado.error || temporaria?.error || 'Não foi possível carregar a imagem.');
    const carregada = { ...imagem, url: dataUri };
    registrarDesempenhoIlustracao('carregar_imagem_completa', inicio, { imagens: 1, imagensMemoria: imagens.filter(item => Boolean(item.url)).length + 1 });
    return carregada;
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = imagens.findIndex((i) => i.id === active.id);
      const newIndex = imagens.findIndex((i) => i.id === over.id);
      const newArray = arrayMove(imagens, oldIndex, newIndex);
      const reindexed = newArray.map((img, idx) => ({ ...img, sequencia: idx + 1, numero_figura: idx + 1 }));
      setImagens(reindexed);
      void window.ipcAPI.ilustracoes.atualizarOrdem(laudoId, reindexed.map(imagem => ({ id: imagem.id, sequencia: imagem.sequencia })));
      onReorder?.(reindexed);
      void onRefreshHtml().catch((erro: unknown) => {
        toast.error(erro instanceof Error ? erro.message : 'Não foi possível atualizar as figuras.');
      });
    }
  };

  const carregarArquivosLocais = async (arquivos: File[]): Promise<ImagemLaudo[]> => {
    const inicio = performance.now();

    let proximaSequencia = imagens.length + 1;
    const novasImagens: ImagemLaudo[] = [];
    for (const arquivo of arquivos) {
      try {
        const dataUri = await readFileAsDataUri(arquivo);
        const id = crypto.randomUUID();
        const resultado = await window.ipcAPI.ilustracoes.estagiarImagem(laudoId, {
          id,
          nomeArquivo: arquivo.name,
          dataUri,
          legenda: '',
          origem: 'local',
          sequencia: proximaSequencia,
        });
        if (!resultado.success || !resultado.data) throw new Error(resultado.error || 'Não foi possível preparar a imagem.');
        novasImagens.push({ id, url: '', thumbnailUrl: resultado.data.thumbnailDataUri, legenda: '',
          numero_figura: proximaSequencia, sequencia: proximaSequencia, created_at: new Date().toISOString(), nomeArquivo: arquivo.name });
        proximaSequencia += 1;
      } catch (error) {
        toast.error(error instanceof Error ? `${arquivo.name}: ${error.message}` : `Erro ao carregar ${arquivo.name}`);
      }
    }
    if (novasImagens.length > 0) setImagens(prev => [...prev, ...novasImagens]);
    registrarDesempenhoIlustracao('upload_imagens', inicio, { imagens: novasImagens.length, tentativas: arquivos.length });
    return novasImagens;
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivos = Array.from(e.target.files || []);
    if (arquivos.length === 0) return;
    await carregarArquivosLocais(arquivos);
    e.target.value = '';
  };

  const handleImagensGdlCapturadas = (capturadas: ImagemRepGdlAdicionadaAoLaudo[], permitirDuplicadas: boolean) => {
    const novasImagens: ImagemLaudo[] = [];
    for (const capturada of capturadas) {
      if (!permitirDuplicadas && hashesGdlCapturados.current.has(capturada.sha256)) continue;
      novasImagens.push({
        id: capturada.imagemId,
        url: '',
        thumbnailUrl: capturada.thumbnailDataUri || MINIATURA_PENDENTE,
        legenda: sugerirLegenda(capturada.nomeArquivo),
        numero_figura: capturada.sequencia,
        sequencia: capturada.sequencia,
        created_at: new Date().toISOString(),
        origem: 'gdl',
        sha256: capturada.sha256,
        nomeArquivo: capturada.nomeArquivo,
      });
      hashesGdlCapturados.current.add(capturada.sha256);
    }
    if (novasImagens.length === 0 && capturadas.length > 0) {
      toast.info('As imagens selecionadas já foram adicionadas neste painel.');
      return;
    }
    setImagens(prev => [...prev, ...novasImagens]);
    void carregarMiniaturas(novasImagens.filter(imagem => imagem.thumbnailUrl === MINIATURA_PENDENTE).map(imagem => imagem.id));
    if (figuraSubstituicaoId && novasImagens[0]) {
      setImagemSubstituicaoId(novasImagens[0].id);
      setSeletorSubstituicaoAberto(true);
    }
  };

  const handleDelete = async (id: string) => {
    const ocorrenciasNoLaudo = (figurasNoEditor || []).filter(figura => !figura.dummy && figura.id === id);
    if (ocorrenciasNoLaudo.length === 0 && imagensProtegidas.includes(id)) {
      toast.error('Esta imagem faz parte do histórico de edição do laudo e não pode ser excluída nesta sessão.');
      return;
    }
    const mensagemConfirmacao = ocorrenciasNoLaudo.length > 0
      ? `Esta imagem aparece ${ocorrenciasNoLaudo.length === 1 ? '1 vez' : `${ocorrenciasNoLaudo.length} vezes`} no laudo. Ao continuar, o laWdo removerá ${ocorrenciasNoLaudo.length === 1 ? 'a ocorrência' : 'todas as ocorrências'} e salvará o laudo com as demais alterações pendentes. Deseja continuar?`
      : 'Deseja excluir permanentemente esta imagem?';
    if (!confirm(mensagemConfirmacao)) return;
    const removida = imagens.find(imagem => imagem.id === id);
    try {
      if (onExcluirArquivo) {
        const resultado = await onExcluirArquivo(id);
        if (resultado?.preservarNoPainel) return;
      }
      else {
        const resultado = await window.ipcAPI.ilustracoes.excluirImagem(laudoId, id);
        if (!resultado.success) throw new Error(resultado.error || 'Não foi possível excluir a imagem.');
        const descarte = await window.ipcAPI.ilustracoes.descartarEstagio(laudoId, id);
        if (!descarte.success) throw new Error(descarte.error || 'Não foi possível descartar a imagem temporária.');
      }
    } catch (erro: unknown) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível excluir a imagem.');
      return;
    }
    const restantes = imagens
      .filter(img => img.id !== id)
      .map((img, idx) => ({ ...img, sequencia: idx + 1, numero_figura: idx + 1 }));
    setImagens(restantes);
    if (removida?.origem === 'gdl' && removida.sha256) hashesGdlCapturados.current.delete(removida.sha256);
    void window.ipcAPI.ilustracoes.atualizarOrdem(laudoId, restantes.map(imagem => ({ id: imagem.id, sequencia: imagem.sequencia })));
  };

  const handleUpdateLegenda = (id: string, legenda: string) => {
    setImagens(prev => prev.map(img => img.id === id ? { ...img, legenda } : img));
    void window.ipcAPI.ilustracoes.atualizarLegenda(laudoId, id, legenda).then(resultado => {
      if (!resultado.success) toast.error(resultado.error || 'Não foi possível salvar a legenda.');
    });
  };

  const arquivarImagensInseridas = async (ids: string[]) => {
    const resultados = await Promise.all(ids.map(id => window.ipcAPI.ilustracoes.arquivarImagem(laudoId, id)));
    const falha = resultados.find(resultado => !resultado.success);
    if (falha) toast.error(falha.error || 'Não foi possível arquivar as imagens inseridas.');
  };

  const handleDeleteFiguraEditor = async (id: string, indice: number): Promise<boolean> => {
    const figura = figurasNoEditor?.[indice];
    if (!figura || figura.id !== id) return false;
    try {
      if (!await onDeleteImage?.(id, indice, figura.ocorrenciaId)) throw new Error('A figura não está mais disponível no documento.');
      if (!figura.dummy) {
        setImagens(atuais => atuais.some(imagem => imagem.id === id) ? atuais : [...atuais, { ...figura, ocorrenciaId: undefined }]);
      }
      return true;
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível remover a figura.');
      return false;
    }
  };

  const handleInsertAll = async () => {
    const disponiveis = filteredImagens;
    if (disponiveis.length === 0) return;
    const inicio = performance.now();
    try {
      const resultado: ResultadoInsercaoFiguras = onInsertAll ? await onInsertAll(disponiveis) : { inseridas: [], falhas: [] };
      if (!onInsertAll) for (const imagem of disponiveis) {
        try {
          if (await onInsertImage(imagem.url, imagem.id, imagem.legenda)) resultado.inseridas.push(imagem.id);
          else resultado.falhas.push({ imagemId: imagem.id, mensagem: 'O editor não confirmou a inserção.' });
        } catch (erro: unknown) {
          resultado.falhas.push({ imagemId: imagem.id, mensagem: erro instanceof Error ? erro.message : 'Não foi possível inserir a imagem.' });
        }
      }
      if (!ehResultadoInsercaoFiguras(resultado, disponiveis.map(imagem => imagem.id))) throw new Error('Resposta inválida do editor.');
      setImagens(atuais => atuais.filter(imagem => !resultado.inseridas.includes(imagem.id)));
      const naoInseridas = disponiveis.filter(imagem => !resultado.inseridas.includes(imagem.id));
      if (naoInseridas.length > 0) {
        const detalhes = naoInseridas.map(imagem => {
          const falha = resultado.falhas.find(item => item.imagemId === imagem.id);
          return `${imagem.nomeArquivo || 'Imagem'}: ${falha?.mensagem || 'O editor não confirmou a inserção.'}`;
        });
        toast.error(`${detalhes.join('; ')} As imagens continuam disponíveis no painel.`);
      }
      registrarDesempenhoIlustracao('inserir_todas', inicio, { imagens: resultado.inseridas.length, imagensMemoria: 0 });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível preparar as imagens para inserção.');
    }
  };

  const idsNoEditor = new Set((figurasNoEditor || []).map(figura => figura.id));
  const idsDevolvidos = new Set(figurasDevolvidas.map(figura => figura.id));
  const filteredImagens = imagens.filter(imagem => !idsNoEditor.has(imagem.id) || idsDevolvidos.has(imagem.id))
    .sort((a, b) => a.sequencia - b.sequencia);
  const figurasReaisNoEditor = (figurasNoEditor || []).filter(figura => !figura.dummy);

  const abrirCarrosselImagens = (imagemId: string) => {
    const imagensReais = filteredImagens.filter(imagem => !imagem.dummy);
    const indice = imagensReais.findIndex(imagem => imagem.id === imagemId);
    if (indice < 0) return;

    const inicio = performance.now();
    void carregarImagemCompleta(imagensReais[indice]).then(carregada => {
      setImagensEmVisualizacao(imagensReais.map((imagem, posicao) => posicao === indice
        ? carregada : { ...imagem, url: imagem.thumbnailUrl }));
      setLightboxIndex(indice);
      registrarDesempenhoIlustracao('abrir_carrossel', inicio, { imagens: 1, imagensMemoria: 1 });
    }).catch(error => toast.error(error instanceof Error ? error.message : 'Não foi possível abrir as imagens.'));
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden border-y border-border/80 bg-muted/20">
      <div className="relative shrink-0 space-y-3 border-b bg-background p-4">
        <h2 className="flex min-w-0 items-center gap-2 pr-24 text-base font-semibold">
          <ImageIcon className="size-4 shrink-0 text-primary" />
          <span className="truncate">Painel de Ilustrações</span>
        </h2>

        {(onPopOut || onRecolher || onFechar) && (
          <div className="absolute right-3 top-3 flex items-center gap-1">
            <TooltipProvider>
              {onRecolher && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onRecolher} aria-label="Recolher painel de ilustrações">
                      <ChevronsRight size={14} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Recolher painel</TooltipContent>
                </Tooltip>
              )}
              {onPopOut && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onPopOut} aria-label="Destacar painel de ilustrações">
                    <ExternalLink size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Abrir em janela separada</TooltipContent>
              </Tooltip>
              )}
              {onFechar && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onFechar} aria-label="Fechar painel de ilustrações">
                      <X size={14} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Fechar painel</TooltipContent>
                </Tooltip>
              )}
            </TooltipProvider>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Carregados</span>
          <Badge variant="secondary" className="h-4 px-1.5 text-[10px] rounded-full">{imagens.length}</Badge>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info size={12} className="text-muted-foreground/50 cursor-help hover:text-muted-foreground transition-colors" />
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-[240px] text-xs">
                Imagens carregadas neste painel. Arraste para reordenar. Use o botão <strong>+</strong> para inserir individualmente ou <strong>Inserir Todas</strong> para incluir todas de uma vez no laudo.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <TooltipProvider delayDuration={200}>
          <div className="grid grid-cols-3 gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button className="h-14 min-w-0 flex-col gap-1 px-2" variant="outline" asChild>
                  <label className="cursor-pointer" aria-label="Carregar imagens">
                    <Plus size={16} className="shrink-0" />
                    <span className="whitespace-nowrap text-xs font-medium">Carregar</span>
                    <input type="file" multiple accept="image/*" className="hidden" onChange={handleUpload} />
                  </label>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Carregar imagens localmente</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button className="h-14 min-w-0 flex-col gap-1 px-2" variant="outline" onClick={() => setModalGdlAberto(true)} aria-label="Buscar imagens no GDL">
                  <ImageDown size={16} className="shrink-0" />
                  <span className="whitespace-nowrap text-xs font-medium">Buscar no GDL</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Buscar imagens no GDL</TooltipContent>
            </Tooltip>

            {filteredImagens.length > 0 ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="secondary" className="h-14 min-w-0 flex-col gap-1 px-2" onClick={() => { void handleInsertAll(); }} aria-label="Inserir todas as imagens no laudo">
                    <ImageIcon size={16} className="shrink-0" />
                    <span className="whitespace-nowrap text-xs font-medium">Inserir</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Insere a figura ao final da seção ILUSTRAÇÕES. Se a seção não existir, ela será criada.</TooltipContent>
              </Tooltip>
            ) : (
              <div aria-hidden="true" />
            )}
          </div>
        </TooltipProvider>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        {loading ? (
          <div className="text-center py-10 text-xs text-muted-foreground">Carregando...</div>
        ) : filteredImagens.length === 0 ? (
          <div className="text-center py-20 text-xs text-muted-foreground border-2 border-dashed rounded-lg">
            Nenhuma imagem carregada.
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={filteredImagens.map(i => i.id)} strategy={verticalListSortingStrategy}>
              <AnimatePresence>
                {filteredImagens.map((img, idx) => (
                  <motion.div
                    key={img.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                  >
                    <SortableItem
                      imagem={img}
                      index={idx}
                      onDelete={handleDelete}
                      onUpdateLegenda={handleUpdateLegenda}
                      onInsert={img => {
                        void Promise.resolve(onInsertImage(img.url, img.id, img.legenda)).then(inserida => {
                          if (!inserida) {
                            toast.error('Não foi possível inserir a imagem no laudo.');
                            return;
                          }
                          if (img.origem === 'gdl' && img.sha256) hashesGdlCapturados.current.delete(img.sha256);
                          setImagens(prev =>
                            prev.filter(i => i.id !== img.id).map((i, idx) => ({ ...i, sequencia: idx + 1, numero_figura: idx + 1 }))
                          );
                        }).catch(error => toast.error(error instanceof Error ? error.message : 'Não foi possível preparar a imagem.'));
                      }}
                      onPreview={index => {
                        const imagem = filteredImagens[index];
                        if (imagem) abrirCarrosselImagens(imagem.id);
                      }}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </SortableContext>
          </DndContext>
        )}
        {imagens.some(imagem => imagem.thumbnailUrl === MINIATURA_PENDENTE) && (
          <Button variant="outline" className="mt-3 w-full" onClick={() => { void carregarMiniaturasPendentes(); }}>
            Carregar próximas miniaturas
          </Button>
        )}
      </div>

      {/* ─── Figuras já existentes no editor ─── */}
      {figurasNoEditor && figurasNoEditor.length > 0 && (
        <div className="border-t pt-3">
          <div className="flex items-center gap-1.5 px-4 mb-2">
            <span className="text-xs font-medium text-muted-foreground">Figuras no Laudo</span>
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px] rounded-full">{figurasNoEditor.length}</Badge>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info size={12} className="text-muted-foreground/50 cursor-help hover:text-muted-foreground transition-colors" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[240px] text-xs">
                  Figuras já inseridas no editor do laudo. Clique na miniatura para localizar a figura no texto. O destaque azul indica a figura atualmente visível no editor.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <div className="px-4 mb-3">
            {figurasNoEditor.some(figura => figura.dummy) && filteredImagens.length > 0 && (
              <Button variant="secondary" className="mb-2 w-full gap-2" onClick={() => setPreenchimentoDummiesAberto(true)}>
                <ListChecks size={16} /> Preencher figuras do template
              </Button>
            )}
            <Button variant="outline" className="w-full gap-2" disabled={atualizandoFiguras} onClick={() => {
              setAtualizandoFiguras(true);
              void onRefreshHtml(true).then(resultado => {
                if (resultado.erro) { toast.error(resultado.erro); return; }
                const detalhes = resultado.restauradas
                  ? `${resultado.restauradas} legenda(s) restaurada(s)${resultado.semDescricao ? `; ${resultado.semDescricao} sem descrição recuperável` : ''}.`
                  : 'Nenhuma legenda ausente encontrada.';
                if (resultado.falhasConsulta) toast.warning(`${detalhes} Não foi possível consultar ${resultado.falhasConsulta} imagem(ns).`);
                else toast.success(`Figuras atualizadas e renumeradas. ${detalhes}`);
              }).catch((erro: unknown) => {
                toast.error(erro instanceof Error ? erro.message : 'Não foi possível atualizar as figuras.');
              }).finally(() => setAtualizandoFiguras(false));
            }}>
              <ListChecks size={16} /> {atualizandoFiguras ? 'Atualizando figuras e legendas...' : 'Atualizar Figuras e Legendas'}
            </Button>
          </div>
          <div className="space-y-3 max-h-[300px] overflow-y-auto custom-scrollbar px-4 py-1">
            {figurasNoEditor.map((fig, idx) => (
              <FiguraEditorItem
                key={fig.ocorrenciaId || `${fig.id}-${idx}`}
                imagem={fig}
                index={idx}
                ativo={figuraAtivaOcorrenciaId ? fig.ocorrenciaId === figuraAtivaOcorrenciaId : fig.id === figuraAtivaId}
                onDelete={(id, indice) => {
                  if (!fig.dummy) {
                    void handleDelete(id);
                    return;
                  }
                  if (confirm('Deseja remover esta figura do laudo?')) void handleDeleteFiguraEditor(id, indice);
                }}
                onUpdateLegenda={(id, legenda) => {
                  void Promise.resolve(onUpdateLegendaInEditor?.(id, legenda, fig.ocorrenciaId)).catch((erro: unknown) => {
                    toast.error(erro instanceof Error ? erro.message : 'Não foi possível atualizar a legenda.');
                  });
                }}
                onPreview={() => setLightboxEditorIndex(figurasReaisNoEditor.findIndex(figura => fig.ocorrenciaId ? figura.ocorrenciaId === fig.ocorrenciaId : figura.id === fig.id))}
                onScrollToFigure={onScrollToFigure}
                onReplaceImage={(id) => {
                  setImagemSubstituicaoId(null);
                  setFiguraSubstituicaoId(id);
                  setFiguraSubstituicaoIndice(idx);
                  setFiguraSubstituicaoOcorrencia(fig.ocorrenciaId);
                  setSeletorSubstituicaoAberto(true);
                }}
                onEditImage={onEditImage ? () => { void abrirEdicao(idx, fig); } : undefined}
                onPrevisualizarAlturaPar={onPrevisualizarAlturaPar ? altura => fig.ocorrenciaId ? onPrevisualizarAlturaPar(idx, altura, fig.ocorrenciaId) : onPrevisualizarAlturaPar(idx, altura) : undefined}
                onConfirmarAlturaPar={onConfirmarAlturaPar ? altura => fig.ocorrenciaId ? onConfirmarAlturaPar(idx, altura, fig.ocorrenciaId) : onConfirmarAlturaPar(idx, altura) : undefined}
                onCancelarAlturaPar={onCancelarAlturaPar ? () => fig.ocorrenciaId ? onCancelarAlturaPar(idx, fig.ocorrenciaId) : onCancelarAlturaPar(idx) : undefined}
                onDefinirAjusteVisualPar={onDefinirAjusteVisualPar ? ajuste => fig.ocorrenciaId ? onDefinirAjusteVisualPar(idx, ajuste, fig.ocorrenciaId) : onDefinirAjusteVisualPar(idx, ajuste) : undefined}
                legendaIa={legendaIa}
                onDescreverFigura={onDescreverFigura}
                legendaIaBloqueada={legendaIaBloqueada}
              />
            ))}
          </div>
        </div>
      )}

      <div className="shrink-0 border-t bg-background px-4 py-3">
        <p className="text-[10px] text-muted-foreground">
          Revise as imagens e legendas antes de inseri-las no laudo.
        </p>
      </div>

      <Lightbox
        open={lightboxIndex >= 0}
        index={lightboxIndex}
        close={() => { setLightboxIndex(-1); setImagensEmVisualizacao([]); }}
        on={{ view: ({ index }) => {
          const imagem = imagensEmVisualizacao[index];
          if (!imagem || imagem.url !== imagem.thumbnailUrl) return;
          const origem = imagens.find(item => item.id === imagem.id);
          if (!origem) return;
          void carregarImagemCompleta(origem).then(completa => {
            setImagensEmVisualizacao(atuais => atuais.map((item, posicao) => posicao === index ? completa : item));
          }).catch(erro => toast.error(erro instanceof Error ? erro.message : 'Não foi possível carregar a imagem.'));
        } }}
        slides={imagensEmVisualizacao.map(imagem => ({
          src: imagem.url,
          description: imagem.legenda || undefined,
        }))}
        plugins={[Zoom, Captions, Counter]}
        styles={{ toolbar: { top: '44px' } }}
        captions={{ descriptionTextAlign: 'center' }}
      />

      <GdlImagensRepModal
        aberto={modalGdlAberto}
        laudoId={laudoId}
        onAbertoChange={setModalGdlAberto}
        onCapturadas={(imagensCapturadas, permitirDuplicadas) => { handleImagensGdlCapturadas(imagensCapturadas, permitirDuplicadas); }}
      />

      <EditorFiguraDialog
        aberto={indiceEdicao !== null}
        origem={origemEdicao}
        ajustesIniciais={ajustesIniciaisEdicao}
        onAbertoChange={aberto => { if (!aberto) setIndiceEdicao(null); }}
        onAplicar={aplicarEdicao}
      />

      <SeletorFiguraDialog
        modo="inserir"
        laudoId={laudoId}
        aberto={seletorInsercaoAberto}
        figuraAlvo={null}
        imagens={filteredImagens}
        imagemSelecionadaId={imagemSubstituicaoId}
        onAbertoChange={aberto => { setSeletorInsercaoAberto(aberto); if (!aberto) setImagemSubstituicaoId(null); }}
        onSelecionar={setImagemSubstituicaoId}
        onBuscarGdl={() => { setSeletorInsercaoAberto(false); setModalGdlAberto(true); }}
        legendaIa={legendaIa}
        legendaIaBloqueada={legendaIaBloqueada}
        onExcluirFigura={async () => {
          const indice = figuraSubstituicaoIndice;
          const figura = figurasNoEditor?.find(item => figuraSubstituicaoOcorrencia ? item.ocorrenciaId === figuraSubstituicaoOcorrencia : item.id === figuraSubstituicaoId);
          if (indice === null || indice === undefined || !figura) return false;
          return handleDeleteFiguraEditor(figura.id, indice);
        }}
        onCarregarArquivo={async arquivo => {
          const [imagem] = await carregarArquivosLocais([arquivo]);
          if (imagem) setImagemSubstituicaoId(imagem.id);
        }}
        onConfirmar={(legenda, imagemEditada) => {
          if (insercaoNoCursorEmAndamentoRef.current) return;
          const selecionada = imagens.find(imagem => imagem.id === imagemSubstituicaoId);
          if (!selecionada) return;
          insercaoNoCursorEmAndamentoRef.current = true;
          const finalizarProcessamento = onIniciarProcessamentoImagem?.();
          void (async () => {
            let imagem = selecionada;
            if (imagemEditada) {
              const preparacaoOriginal = await window.ipcAPI.ilustracoes.prepararInsercao(laudoId, selecionada.id, 800, 600, window.devicePixelRatio || 1);
              if (!preparacaoOriginal.success) throw new Error(preparacaoOriginal.error || 'Não foi possível preservar a imagem original.');
              const id = crypto.randomUUID();
              const resposta = await window.ipcAPI.ilustracoes.salvarImagem(laudoId, {
                id, nomeArquivo: `figura-inserida-${id}.png`, dataUri: imagemEditada.dataUri, legenda, origem: 'local',
                sequencia: selecionada.sequencia, imagemOrigemId: selecionada.id,
                ajustesJson: JSON.stringify(imagemEditada.ajustes),
              });
              if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar a figura.');
              imagem = { ...selecionada, id, imagemOrigemId: selecionada.id };
            }
            const inserida = await onInserirNoCursor?.({ ...imagem, legenda });
            if (!inserida) {
              if (imagemEditada) await window.ipcAPI.ilustracoes.excluirImagem(laudoId, imagem.id);
              toast.error('A posição escolhida não está mais disponível. Selecione novamente o local no editor.');
              return;
            }
            const arquivamento = await window.ipcAPI.ilustracoes.arquivarImagem(laudoId, imagem.id);
            if (!arquivamento.success) toast.error(arquivamento.error || 'Não foi possível atualizar o painel de imagens.');
            if (imagemEditada) {
              await window.ipcAPI.ilustracoes.arquivarImagem(laudoId, selecionada.id);
            }
            setImagens(atuais => atuais.filter(item => item.id !== selecionada.id));
            setSeletorInsercaoAberto(false);
            setImagemSubstituicaoId(null);
          })().catch((erro: unknown) => toast.error(erro instanceof Error ? erro.message : 'Não foi possível inserir a figura.'))
            .finally(() => { finalizarProcessamento?.(); insercaoNoCursorEmAndamentoRef.current = false; });
        }}
      />

      <SeletorFiguraDialog
        laudoId={laudoId}
        aberto={seletorSubstituicaoAberto}
        figuraAlvo={figurasNoEditor?.find(figura => figuraSubstituicaoOcorrencia ? figura.ocorrenciaId === figuraSubstituicaoOcorrencia : figura.id === figuraSubstituicaoId) || null}
        imagens={filteredImagens}
        imagemSelecionadaId={imagemSubstituicaoId}
        onAbertoChange={(aberto) => { setSeletorSubstituicaoAberto(aberto); if (!aberto) { setFiguraSubstituicaoId(null); setFiguraSubstituicaoIndice(null); setFiguraSubstituicaoOcorrencia(undefined); setImagemSubstituicaoId(null); } }}
        onSelecionar={setImagemSubstituicaoId}
        onBuscarGdl={() => { setSeletorSubstituicaoAberto(false); setModalGdlAberto(true); }}
        legendaIa={legendaIa}
        legendaIaBloqueada={legendaIaBloqueada}
        onCarregarArquivo={async arquivo => {
          const [imagem] = await carregarArquivosLocais([arquivo]);
          if (imagem) setImagemSubstituicaoId(imagem.id);
        }}
        onConfirmar={(legenda, imagemEditada) => {
          if (substituicaoEmAndamentoRef.current) return;
          const imagem = filteredImagens.find(item => item.id === imagemSubstituicaoId);
          if (!figuraSubstituicaoId || !imagem) return;
          substituicaoEmAndamentoRef.current = true;
          const finalizarProcessamento = onIniciarProcessamentoImagem?.();
          void (async () => {
            let carregada = imagem;
            if (imagemEditada) {
              const preparacaoOriginal = await window.ipcAPI.ilustracoes.prepararInsercao(laudoId, imagem.id, 800, 600, window.devicePixelRatio || 1);
              if (!preparacaoOriginal.success) throw new Error(preparacaoOriginal.error || 'Não foi possível preservar a imagem original.');
              const id = crypto.randomUUID();
              const resposta = await window.ipcAPI.ilustracoes.salvarImagem(laudoId, {
                id, nomeArquivo: `figura-substituida-${id}.png`, dataUri: imagemEditada.dataUri,
                legenda, origem: 'local', sequencia: imagem.sequencia,
                imagemOrigemId: imagem.id, ajustesJson: JSON.stringify(imagemEditada.ajustes),
              });
              if (!resposta.success || !resposta.data) throw new Error(resposta.error || 'Não foi possível salvar a figura editada.');
              carregada = { ...imagem, id, imagemOrigemId: imagem.id };
            }
            const substituida = await onReplaceImage?.(figuraSubstituicaoId, { ...carregada, ocorrenciaId: figuraSubstituicaoOcorrencia, legendaSubstituicao: legenda }, figuraSubstituicaoIndice ?? undefined);
            if (!substituida) throw new Error('Não foi possível substituir a figura no editor.');
            void window.ipcAPI.ilustracoes.atualizarLegenda(laudoId, carregada.id, legenda).then(resultado => {
              if (!resultado.success) toast.error(resultado.error || 'Não foi possível salvar a legenda da figura.');
            });
            void arquivarImagensInseridas(imagemEditada ? [carregada.id, imagem.id] : [carregada.id]);
            if (carregada.origem === 'gdl' && carregada.sha256) hashesGdlCapturados.current.delete(carregada.sha256);
            setImagens(prev => prev.filter(item => item.id !== imagem.id).map((item, indice) => ({ ...item, sequencia: indice + 1, numero_figura: indice + 1 })));
            setFiguraSubstituicaoId(null);
            setFiguraSubstituicaoIndice(null);
            setFiguraSubstituicaoOcorrencia(undefined);
            setImagemSubstituicaoId(null);
            setSeletorSubstituicaoAberto(false);
          })().catch(error => toast.error(error instanceof Error ? error.message : 'Não foi possível preparar a imagem.'))
            .finally(() => { finalizarProcessamento?.(); substituicaoEmAndamentoRef.current = false; });
        }}
      />

      <PreencherDummiesDialog
        aberto={preenchimentoDummiesAberto}
        dummies={(figurasNoEditor || []).filter(figura => figura.dummy)}
        imagens={filteredImagens}
        onAbertoChange={setPreenchimentoDummiesAberto}
        onConfirmar={(associacoes) => {
          if (preenchimentoEmAndamentoRef.current) return;
          const imagensPorId = new Map(filteredImagens.map(imagem => [imagem.id, imagem]));
          preenchimentoEmAndamentoRef.current = true;
          const finalizarProcessamento = onIniciarProcessamentoImagem?.();
          void (async () => {
            const usadas: ImagemLaudo[] = [];
            const falhas: string[] = [];
            for (const associacao of associacoes) {
              const imagem = imagensPorId.get(associacao.imagemId);
              if (!imagem) {
                falhas.push('Uma imagem selecionada não está mais disponível.');
                continue;
              }
              try {
                if (await onReplaceImage?.(associacao.figuraId, { ...imagem, ocorrenciaId: associacao.ocorrenciaId })) usadas.push(imagem);
                else falhas.push(`${imagem.nomeArquivo || 'Imagem selecionada'}: a figura não está mais disponível.`);
              } catch (erro: unknown) {
                falhas.push(`${imagem.nomeArquivo || 'Imagem selecionada'}: ${erro instanceof Error ? erro.message : 'não foi possível aplicar a imagem.'}`);
              }
            }
            if (usadas.length > 0) {
              void arquivarImagensInseridas(usadas.map(imagem => imagem.id));
              setImagens(prev => prev.filter(imagem => !usadas.some(usada => usada.id === imagem.id)).map((imagem, indice) => ({ ...imagem, sequencia: indice + 1, numero_figura: indice + 1 })));
              toast.success(`${usadas.length} figura(s) substituída(s)`);
            }
            if (falhas.length === 0) setPreenchimentoDummiesAberto(false);
            else falhas.forEach(falha => toast.error(falha));
          })().catch(error => toast.error(error instanceof Error ? error.message : 'Não foi possível preparar as imagens.'))
            .finally(() => { finalizarProcessamento?.(); preenchimentoEmAndamentoRef.current = false; });
        }}
      />

      {figurasNoEditor && figurasNoEditor.length > 0 && (
        <Lightbox
          open={lightboxEditorIndex >= 0}
          index={lightboxEditorIndex}
          close={() => setLightboxEditorIndex(-1)}
          slides={figurasReaisNoEditor.map(img => {
            const num = img.numero_figura.toString().padStart(2, '0')
            return { src: img.url, description: img.legenda ? `Figura ${num}: ${img.legenda}` : `Figura ${num}` }
          })}
          plugins={[Captions, Counter]}
          styles={{ toolbar: { top: '44px' } }}
          captions={{ descriptionTextAlign: "center" }}
          render={{
            slide: ({ slide, offset, rect }) => {
              if (offset !== 0) return undefined
              const imgEl = (
                <img src={slide.src} alt=""
                  style={{ maxWidth: rect.width, maxHeight: rect.height }}
                  className="object-contain" />
              )
              return (
                <div style={{ width: rect.width, height: rect.height }}
                  className="flex items-center justify-center">
                  {lensOn ? (
                    <Lens zoomFactor={lensZoom} lensSize={lensSize}>{imgEl}</Lens>
                  ) : (
                    imgEl
                  )}
                </div>
              )
            },
            controls: () => {
              const stopNav = stopNavigationEventsPropagation()
              return (
              <div className="absolute bottom-12 left-1/2 -translate-x-1/2 z-50"
                {...stopNav}>
                <div className="flex items-center gap-3 bg-black/85 backdrop-blur-xl border border-white/10 rounded-xl px-4 py-2.5 shadow-2xl">
                  <button onClick={() => setLensOn(o => !o)}
                    className={`p-1 rounded-lg transition-colors ${lensOn ? 'bg-primary/20 text-primary hover:bg-primary/30' : 'text-white/30 hover:text-white/50 hover:bg-white/5'}`}>
                    {lensOn ? <Search size={16} /> : <SearchX size={16} />}
                  </button>
                  <div className="flex items-center gap-1">
                    <span className="text-white/40 text-[10px] uppercase tracking-wider w-7">Zoom</span>
                    <button onClick={() => setLensZoom(z => Math.max(1.5, z - 0.5))}
                      disabled={!lensOn}
                      className="text-white/70 hover:text-white p-0.5 disabled:opacity-20">
                      <Minus size={14} />
                    </button>
                    <input type="range" min="1.5" max="5" step="0.5"
                      value={lensZoom}
                      disabled={!lensOn}
                      onChange={e => setLensZoom(Number(e.target.value))}
                      className="w-20 h-1 accent-primary cursor-pointer disabled:opacity-20" />
                    <button onClick={() => setLensZoom(z => Math.min(5, z + 0.5))}
                      disabled={!lensOn}
                      className="text-white/70 hover:text-white p-0.5 disabled:opacity-20">
                      <Plus size={14} />
                    </button>
                    <span className={`text-xs min-w-[2.5rem] text-center tabular-nums ${lensOn ? 'text-white/80' : 'text-white/20'}`}>{lensOn ? `${lensZoom}x` : 'off'}</span>
                  </div>
                  <div className="w-px h-5 bg-white/10" />
                  <div className="flex items-center gap-1">
                    <span className="text-white/40 text-[10px] uppercase tracking-wider">Tam</span>
                    <button onClick={() => setLensSize(z => Math.max(100, z - 25))}
                      disabled={!lensOn}
                      className="text-white/70 hover:text-white p-0.5 disabled:opacity-20">
                      <Minus size={14} />
                    </button>
                    <input type="range" min="100" max="400" step="25"
                      value={lensSize}
                      disabled={!lensOn}
                      onChange={e => setLensSize(Number(e.target.value))}
                      className="w-20 h-1 accent-primary cursor-pointer disabled:opacity-20" />
                    <button onClick={() => setLensSize(z => Math.min(400, z + 25))}
                      disabled={!lensOn}
                      className="text-white/70 hover:text-white p-0.5 disabled:opacity-20">
                      <Plus size={14} />
                    </button>
                    <span className={`text-xs min-w-[2.5rem] text-center tabular-nums ${lensOn ? 'text-white/80' : 'text-white/20'}`}>{lensOn ? `${lensSize}px` : 'off'}</span>
                  </div>
                </div>
              </div>
              )
            },
          }}
        />
      )}
    </div>
  );
};
