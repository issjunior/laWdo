import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Image as ImageIcon, ImageDown, ImageOff, LoaderCircle, Sparkles, Trash2, Upload } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { ImagemLaudo } from '@/components/laudo/IlustracoesPanel';
import { criarAjustesIniciais } from '@/features/figuras/edicao/geometria';
import { formatarNotaTratamento } from '@/features/figuras/nota-tratamento';
import { ajustesFiguraValidos, obterTratamentosFigura, type AjustesFigura } from '@shared/types/imagem-laudo.types';
import { MENSAGEM_LEGENDA_IA_BLOQUEADA } from '@shared/types/ia.types';
import { AvisoGeracaoLegenda } from './AvisoGeracaoLegenda';
import { useGeracaoLegendaIa, type AcoesLegendaIa } from './useGeracaoLegendaIa';

const EditorFiguraDialog = lazy(() => import('@/components/laudo/EditorFiguraDialog').then(modulo => ({ default: modulo.EditorFiguraDialog })));

interface SeletorFiguraDialogProps {
  modo?: 'substituir' | 'inserir';
  laudoId: string;
  aberto: boolean;
  figuraAlvo: ImagemLaudo | null;
  imagens: ImagemLaudo[];
  imagemSelecionadaId: string | null;
  onAbertoChange: (aberto: boolean) => void;
  onSelecionar: (imagemId: string) => void;
  onConfirmar: (legenda: string, imagemEditada?: { dataUri: string; ajustes: AjustesFigura }) => void;
  onBuscarGdl: () => void;
  onCarregarArquivo?: (arquivo: File) => Promise<void>;
  legendaIa?: AcoesLegendaIa;
  legendaIaBloqueada?: boolean;
  onExcluirFigura?: () => Promise<boolean> | boolean;
}

function ImagemPreview({ src, alt, textoFallback }: { src: string; alt: string; textoFallback: string }) {
  const [falhou, setFalhou] = useState(false);
  useEffect(() => setFalhou(false), [src]);

  if (!src || falhou) {
    return <div className="flex h-full w-full items-center justify-center bg-muted p-3 text-center text-xs text-muted-foreground"><span className="flex flex-col items-center gap-2"><ImageOff className="h-5 w-5" />{textoFallback}</span></div>;
  }

  return <img src={src} alt={alt} onError={() => setFalhou(true)} className="h-full w-full object-contain" />;
}

function TextoTruncado({ texto, className }: { texto: string; className: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild><p tabIndex={0} className={className}>{texto}</p></TooltipTrigger>
      <TooltipContent className="max-w-72 break-words">{texto}</TooltipContent>
    </Tooltip>
  );
}

export function SeletorFiguraDialog({
  modo = 'substituir',
  laudoId,
  aberto,
  figuraAlvo,
  imagens,
  imagemSelecionadaId,
  onAbertoChange,
  onSelecionar,
  onConfirmar,
  onBuscarGdl,
  onCarregarArquivo,
  legendaIa,
  legendaIaBloqueada = false,
  onExcluirFigura,
}: SeletorFiguraDialogProps) {
  const imagemSelecionada = imagens.find(imagem => imagem.id === imagemSelecionadaId) || null;
  const [legenda, setLegenda] = useState('');
  const [erroLegenda, setErroLegenda] = useState<string | null>(null);
  const [editorImagemAberto, setEditorImagemAberto] = useState(false);
  const [imagemOriginal, setImagemOriginal] = useState('');
  /** Cópia feita na abertura: aplicar no editor não pode recarregar a imagem que ele ainda mostra. */
  const [ajustesIniciais, setAjustesIniciais] = useState<AjustesFigura>();
  const [imagemEditada, setImagemEditada] = useState<{ dataUri: string; ajustes: AjustesFigura } | undefined>();
  const [excluindoFigura, setExcluindoFigura] = useState(false);
  const entradaArquivoRef = useRef<HTMLInputElement>(null);
  const selecionadaRef = useRef(imagemSelecionadaId);
  selecionadaRef.current = imagemSelecionadaId;
  const imagemPedidaRef = useRef<string | null>(null);
  const geracao = useGeracaoLegendaIa({
    gerar: async modelo => {
      if (!legendaIa || !imagemSelecionada) return { tipo: 'erro', mensagem: 'A descrição por IA não está disponível neste laudo. Informe a legenda manualmente.' };
      imagemPedidaRef.current = imagemSelecionada.id;
      return legendaIa.gerar(imagemSelecionada.id, modelo);
    },
    // Só preenche o rascunho; nada vai ao laudo antes da confirmação.
    aoGerar: texto => {
      if (selecionadaRef.current === imagemPedidaRef.current) setLegenda(texto);
      return null;
    },
  });
  const gerandoLegenda = geracao.gerando;
  const notaTratamento = imagemEditada ? formatarNotaTratamento(obterTratamentosFigura(imagemEditada.ajustes)) : '';
  const descartarAvisoRef = useRef(geracao.descartar);
  descartarAvisoRef.current = geracao.descartar;

  useEffect(() => {
    if (!aberto) return;
    setLegenda(figuraAlvo?.legenda || '');
    setErroLegenda(null);
  }, [aberto, figuraAlvo?.id, figuraAlvo?.legenda]);
  useEffect(() => { setErroLegenda(null); setImagemEditada(undefined); descartarAvisoRef.current(); }, [imagemSelecionadaId, aberto]);
  const legendaSelecionada = imagemSelecionada?.legenda;
  useEffect(() => {
    if (modo === 'inserir' && legendaSelecionada !== undefined) setLegenda(legendaSelecionada);
  }, [modo, imagemSelecionadaId, legendaSelecionada]);

  const abrirEditorImagem = async () => {
    if (!imagemSelecionada) return;
    const resposta = await window.ipcAPI.ilustracoes.obterImagem(laudoId, imagemSelecionada.id);
    if (!resposta.success || !resposta.data?.dataUri) { setErroLegenda(resposta.error || 'A imagem não está disponível.'); return; }
    const ajustesGravados: unknown = resposta.data.ajustesFigura;
    setImagemOriginal(resposta.data.dataUri);
    setAjustesIniciais(imagemEditada?.ajustes ?? criarAjustesIniciais(ajustesFiguraValidos(ajustesGravados) ? obterTratamentosFigura(ajustesGravados) : imagemSelecionada.tratamentos));
    setEditorImagemAberto(true);
  };

  const excluirFigura = async () => {
    if (!figuraAlvo || !onExcluirFigura || !window.confirm('Deseja remover esta figura do laudo?')) return;
    setExcluindoFigura(true);
    try {
      if (await onExcluirFigura()) onAbertoChange(false);
    } finally {
      setExcluindoFigura(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={onAbertoChange}>
      <TooltipProvider delayDuration={200}>
      <DialogContent className="flex max-h-[92vh] max-w-6xl flex-col gap-5 overflow-hidden">
        <DialogHeader>
          <DialogTitle>{modo === 'inserir' ? 'Inserir figura' : 'Substituir figura'}</DialogTitle>
          <DialogDescription>{modo === 'inserir' ? 'Selecione uma imagem e revise a legenda antes de inseri-la na posição escolhida.' : 'Selecione uma imagem, compare-a com a figura atual e confirme a legenda que será exibida no laudo.'}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(470px,1.2fr)]">
            <Card className="min-w-0">
              <CardHeader className="space-y-1 p-4 pb-3">
                <CardTitle className="text-sm">Escolha a nova figura</CardTitle>
                <p className="text-xs text-muted-foreground">Miniaturas compactas mantêm mais imagens visíveis e destacam a seleção atual.</p>
                <div className="flex flex-wrap gap-2">
                  {modo === 'substituir' && <Button type="button" variant="outline" size="sm" onClick={onBuscarGdl}><ImageDown className="h-4 w-4" />Buscar no GDL</Button>}
                  {onCarregarArquivo && <><Button type="button" variant="outline" size="sm" onClick={() => entradaArquivoRef.current?.click()}><Upload className="h-4 w-4" />Buscar localmente</Button><input ref={entradaArquivoRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={event => { const arquivo = event.target.files?.[0]; if (arquivo) void onCarregarArquivo(arquivo); event.target.value = ''; }} /></>}
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                {imagens.length === 0 ? (
                  <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-md border border-dashed bg-muted/40 p-6 text-center">
                    <ImageIcon className="h-8 w-8 text-muted-foreground" />
                    <div className="space-y-1"><p className="text-sm font-medium">Nenhuma imagem está disponível</p><p className="text-xs text-muted-foreground">{modo === 'inserir' ? 'Busque uma imagem local para continuar.' : 'Busque imagens no GDL ou localmente para continuar.'}</p></div>
                  </div>
                ) : (
                  <div className="h-[344px] overflow-y-auto pr-1"><div className="grid grid-cols-3 gap-3">
                    {imagens.map(imagem => {
                      const selecionada = imagem.id === imagemSelecionadaId;
                      const titulo = imagem.legenda || imagem.nomeArquivo || 'Imagem sem nome';
                      return <Tooltip key={imagem.id}><TooltipTrigger asChild><button type="button" aria-label={`Selecionar ${titulo}`} aria-pressed={selecionada} onClick={() => onSelecionar(imagem.id)} className={`group relative flex min-w-0 flex-col gap-2 rounded-md border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selecionada ? 'border-2 border-primary bg-primary/5' : 'border-border hover:bg-accent'}`}>
                        <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-md border bg-muted"><ImagemPreview src={imagem.thumbnailUrl || imagem.url} alt={titulo} textoFallback="Miniatura indisponível" /></div>
                        <div className="min-h-8"><p className="line-clamp-2 text-xs font-medium leading-tight">{titulo}</p></div>
                        {imagem.origem === 'gdl' && <Badge variant="secondary" className="absolute left-1 top-1 h-4 px-1 text-[8px]">GDL</Badge>}
                        {selecionada && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-3 w-3" /></span>}
                      </button></TooltipTrigger><TooltipContent className="max-w-64 break-words">{titulo}</TooltipContent></Tooltip>;
                    })}
                  </div></div>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="space-y-1 p-4 pb-3"><CardTitle className="text-sm">{modo === 'inserir' ? 'Prévia da figura' : 'Substituir Figuras'}</CardTitle><p className="text-xs text-muted-foreground">Revise a imagem e a legenda antes de confirmar.</p></CardHeader>
              <CardContent className="space-y-4 p-4 pt-0">
                <div className={`grid items-stretch gap-2 ${modo === 'inserir' ? 'grid-cols-1' : 'grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)]'}`}>
                  {modo === 'substituir' && <section className="grid min-w-0 grid-rows-[auto_1fr_auto] gap-2"><p className="text-xs font-medium text-muted-foreground">Figura original</p><div className="aspect-[4/3] w-full overflow-hidden rounded-md border bg-muted">{figuraAlvo ? <ImagemPreview src={figuraAlvo.thumbnailUrl || figuraAlvo.url} alt={figuraAlvo.legenda || 'Figura original'} textoFallback="Imagem original indisponível" /> : <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted-foreground">Figura original não disponível</div>}</div><div className="min-h-11 rounded-md bg-muted/50 p-2"><p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Legenda atual</p><TextoTruncado texto={figuraAlvo?.legenda || 'Sem legenda'} className="line-clamp-2 text-xs" /></div></section>}
                  {modo === 'substituir' && <div aria-label="Figura original será substituída pela nova figura" className="flex h-full items-center justify-center text-primary"><ArrowRight className="h-6 w-6" /></div>}
                  <section className="grid min-w-0 grid-rows-[auto_1fr_auto] gap-2"><p className="text-xs font-medium text-muted-foreground">Nova figura</p><div className="aspect-[4/3] w-full overflow-hidden rounded-md border bg-muted">{imagemSelecionada ? <ImagemPreview src={imagemEditada?.dataUri || imagemSelecionada.thumbnailUrl || imagemSelecionada.url} alt={imagemSelecionada.nomeArquivo || imagemSelecionada.legenda || 'Nova figura'} textoFallback="Imagem selecionada indisponível" /> : <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted-foreground">Selecione uma miniatura</div>}</div><div className="min-h-11 rounded-md bg-muted/50 p-2"><p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Arquivo selecionado</p><TextoTruncado texto={imagemSelecionada?.nomeArquivo || imagemSelecionada?.legenda || 'Aguardando seleção'} className="line-clamp-2 text-xs" /></div></section>
                </div>

                <div className="space-y-2 border-t pt-4">
                  <div className="flex items-center justify-between gap-3"><Label htmlFor="legenda-substituicao">Legenda da nova figura</Label><span className="inline-flex" title={legendaIaBloqueada ? MENSAGEM_LEGENDA_IA_BLOQUEADA : undefined}><Button type="button" variant="outline" size="sm" onClick={() => geracao.iniciar()} disabled={legendaIaBloqueada || !imagemSelecionada || gerandoLegenda}>{gerandoLegenda ? <LoaderCircle className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-2 h-3.5 w-3.5" />}{gerandoLegenda ? 'Gerando' : 'Descrição com IA'}</Button></span></div>
                  <Input id="legenda-substituicao" value={legenda} onChange={(event) => setLegenda(event.target.value)} disabled={!imagemSelecionada || gerandoLegenda} placeholder="Descreva a figura..." />
                  <p className="text-xs text-muted-foreground">A legenda original é o ponto de partida. Você pode editar ou gerar uma descrição com IA para a imagem selecionada.</p>
                  {notaTratamento && <p className="text-xs text-muted-foreground">Abaixo da legenda sairá: <em>{notaTratamento}</em></p>}
                  {geracao.aviso && (
                    <AvisoGeracaoLegenda
                      aviso={geracao.aviso}
                      rotuloAplicar="Usar na legenda"
                      onAplicar={texto => { setLegenda(texto); geracao.descartar(); }}
                      onCopiar={geracao.copiar}
                      onAguardar={geracao.aguardar}
                      onCancelarOperacao={() => void legendaIa?.cancelar()}
                      onUsarModelo={geracao.iniciar}
                      onTentarNovamente={() => geracao.iniciar()}
                      onDescartar={geracao.descartar}
                    />
                  )}
                  {erroLegenda && <Alert variant="destructive" className="py-3"><AlertTitle>Descrição indisponível</AlertTitle><AlertDescription>{erroLegenda}</AlertDescription></Alert>}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <DialogFooter>
          {modo === 'substituir' && figuraAlvo && onExcluirFigura && <Button variant="destructive" className="mr-auto" onClick={() => void excluirFigura()} disabled={excluindoFigura}><Trash2 className="h-4 w-4" />{excluindoFigura ? 'Excluindo figura' : 'Excluir figura'}</Button>}
          <Button variant="outline" onClick={() => onAbertoChange(false)}>Cancelar</Button>
          <Button variant="secondary" onClick={() => void abrirEditorImagem()} disabled={!imagemSelecionada}>Editar imagem</Button>
          <Button onClick={() => onConfirmar(legenda.trim(), imagemEditada)} disabled={!imagemSelecionada || gerandoLegenda}>{modo === 'inserir' ? 'Inserir figura' : 'Substituir figura'}</Button>
        </DialogFooter>
        {editorImagemAberto && <Suspense fallback={null}><EditorFiguraDialog aberto origem={imagemOriginal} ajustesIniciais={ajustesIniciais} onAbertoChange={setEditorImagemAberto} onAplicar={(dataUri, ajustes) => {
          setImagemEditada({ dataUri, ajustes });
        }} /></Suspense>}
      </DialogContent>
      </TooltipProvider>
    </Dialog>
  );
}
