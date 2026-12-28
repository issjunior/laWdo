import { useState, type KeyboardEvent } from 'react';
import { MapPin, SlidersHorizontal, SunMedium, Type, Undo2, type LucideIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useEdicaoFigura, type FerramentaFigura } from '@/features/figuras/edicao/useEdicaoFigura';
import { obterTratamentosFigura, type AjustesFigura, type TipoMarcacaoFigura } from '@shared/types/imagem-laudo.types';
import { PainelAjustar, PROPORCAO_LIVRE, type ProporcaoRecorte } from './editor-figura/PainelAjustar';
import { PainelLuzCor } from './editor-figura/PainelLuzCor';
import { PainelMarcacoes, type EstiloMarcacao } from './editor-figura/PainelMarcacoes';
import { PainelTexto } from './editor-figura/PainelTexto';
import { PalcoFigura, type ZoomFigura } from './editor-figura/PalcoFigura';
import { SobreposicaoAnotacoes } from './editor-figura/SobreposicaoAnotacoes';
import { SobreposicaoRecorte } from './editor-figura/SobreposicaoRecorte';

const FERRAMENTAS: Array<{ id: FerramentaFigura; nome: string; icone: LucideIcon }> = [
  { id: 'ajustar', nome: 'Ajustar imagem', icone: SlidersHorizontal },
  { id: 'tom', nome: 'Luz e cor', icone: SunMedium },
  { id: 'marcacoes', nome: 'Marcações', icone: MapPin },
  { id: 'texto', nome: 'Texto', icone: Type },
];

interface EditorFiguraDialogProps {
  aberto: boolean;
  origem: string;
  ajustesIniciais?: AjustesFigura;
  onAbertoChange: (aberto: boolean) => void;
  onAplicar: (dataUri: string, ajustes: AjustesFigura) => Promise<void> | void;
}

const editandoTexto = (alvo: EventTarget) => alvo instanceof HTMLInputElement || alvo instanceof HTMLTextAreaElement;

export function EditorFiguraDialog(props: EditorFiguraDialogProps) {
  return props.aberto ? <EditorAberto {...props} /> : null;
}

function EditorAberto({ origem, ajustesIniciais, onAbertoChange, onAplicar }: EditorFiguraDialogProps) {
  const [ferramenta, setFerramenta] = useState<FerramentaFigura>('ajustar');
  const [zoom, setZoom] = useState<ZoomFigura>(1);
  const [verOriginal, setVerOriginal] = useState(false);
  const [proporcao, setProporcao] = useState<ProporcaoRecorte>(PROPORCAO_LIVRE);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [tipoMarcacao, setTipoMarcacao] = useState<TipoMarcacaoFigura | null>('seta');
  const [estilo, setEstilo] = useState<EstiloMarcacao>({ cor: 'vermelho', tamanho: 'medio' });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const edicao = useEdicaoFigura({ origem, ajustesIniciais, ferramenta, ampliada: zoom > 1, verOriginal });
  const { ajustes, previa, quadro } = edicao;
  // Os ajustes só valem depois que a foto carrega; antes disso, uma alteração seria perdida.
  const bloqueado = salvando || !edicao.foto;
  const tratada = obterTratamentosFigura({ ...ajustes, informarTratamento: true }).length > 0;
  const quantidades: Partial<Record<FerramentaFigura, number>> = { marcacoes: ajustes.marcacoes?.length, texto: ajustes.textos?.length };

  const sair = () => {
    if (salvando) return;
    if (edicao.alterado) setConfirmarSaida(true);
    else onAbertoChange(false);
  };
  const aplicar = async () => {
    setSalvando(true);
    setErro('');
    try {
      const resultado = await edicao.gerarResultado();
      await onAplicar(resultado.dataUri, resultado.ajustes);
      onAbertoChange(false);
    } catch (falha) { setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar a figura. Tente novamente.'); }
    finally { setSalvando(false); }
  };
  const teclar = (evento: KeyboardEvent) => {
    evento.stopPropagation();
    if (bloqueado || !(evento.ctrlKey || evento.metaKey) || editandoTexto(evento.target)) return;
    const tecla = evento.key.toLowerCase();
    if (tecla !== 'z' && tecla !== 'y') return;
    evento.preventDefault();
    if (tecla === 'y' || evento.shiftKey) edicao.refazer();
    else edicao.desfazer();
  };

  return <Dialog open onOpenChange={aberto => { if (!aberto) sair(); }}>
    <DialogContent className="flex h-[94vh] w-[97vw] max-w-[1500px] flex-col gap-3 overflow-hidden p-4" onKeyDown={teclar} onInteractOutside={evento => evento.preventDefault()}>
      <DialogHeader className="shrink-0 pr-8"><DialogTitle>Editar figura</DialogTitle><DialogDescription className="max-sm:sr-only">As alterações afetam somente esta figura; a imagem original é preservada durante a elaboração do laudo.</DialogDescription></DialogHeader>
      <fieldset disabled={bloqueado} className="grid min-h-0 min-w-0 flex-1 content-start gap-4 overflow-y-auto disabled:pointer-events-none disabled:opacity-60 lg:grid-cols-[minmax(0,1fr)_21rem] lg:content-stretch lg:overflow-hidden">
        <PalcoFigura edicao={edicao} zoom={zoom} onZoom={setZoom} verOriginal={verOriginal} onVerOriginal={setVerOriginal}>
          {ferramenta === 'ajustar' && previa && quadro && <SobreposicaoRecorte corte={ajustes.corte} largura={previa.largura} altura={previa.altura} proporcao={proporcao.valor}
            onAlterar={corte => edicao.alterar(atual => ({ ...atual, corte }), 'corte')} onEncerrar={edicao.encerrarPasso} onCancelar={edicao.cancelarPasso} />}
          {(ferramenta === 'marcacoes' || ferramenta === 'texto') && <SobreposicaoAnotacoes edicao={edicao} alvo={ferramenta} selecionadoId={selecionadoId} onSelecionar={setSelecionadoId}
            tipo={ferramenta === 'marcacoes' ? tipoMarcacao : null} estilo={estilo} onCriada={tipo => { if (tipo !== 'numero') setTipoMarcacao(null); }} />}
        </PalcoFigura>
        <div className="flex min-w-0 flex-col gap-3 lg:min-h-0">
          <div className="grid shrink-0 grid-cols-2 gap-1.5" role="group" aria-label="Ferramentas da figura">
            {FERRAMENTAS.map(({ id, nome, icone: Icone }) => <Button key={id} type="button" size="sm" className="justify-start" variant={ferramenta === id ? 'default' : 'outline'} aria-pressed={ferramenta === id}
              onClick={() => { edicao.encerrarPasso(); setSelecionadoId(null); setFerramenta(id); }}><Icone className="size-4" />{nome}{quantidades[id] ? ` (${quantidades[id]})` : ''}</Button>)}
          </div>
          <div className="rounded-lg border p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {ferramenta === 'ajustar' && <PainelAjustar edicao={edicao} proporcao={proporcao} onProporcao={setProporcao} />}
            {ferramenta === 'tom' && <PainelLuzCor edicao={edicao} />}
            {ferramenta === 'marcacoes' && <PainelMarcacoes edicao={edicao} tipo={tipoMarcacao} onTipo={setTipoMarcacao} estilo={estilo} onEstilo={setEstilo} selecionadoId={selecionadoId} onSelecionar={setSelecionadoId} />}
            {ferramenta === 'texto' && <PainelTexto edicao={edicao} selecionadoId={selecionadoId} onSelecionar={setSelecionadoId} />}
          </div>
          {tratada && <label className="flex shrink-0 items-center gap-2 text-sm">
            <Switch aria-label="Informar o tratamento abaixo da legenda" checked={ajustes.informarTratamento !== false} onCheckedChange={informarTratamento => edicao.alterar(atual => ({ ...atual, informarTratamento }))} />
            Informar o tratamento abaixo da legenda
          </label>}
        </div>
      </fieldset>
      {(erro || edicao.erro) && <Alert variant="destructive" className="shrink-0 py-2"><AlertDescription>{erro || edicao.erro}</AlertDescription></Alert>}
      <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-end gap-2 border-t pt-3 sm:space-x-0">
        <Button type="button" variant="ghost" className="mr-auto" title="Restaurar imagem" disabled={bloqueado} onClick={() => { edicao.restaurar(); setProporcao(PROPORCAO_LIVRE); setSelecionadoId(null); }}><Undo2 className="size-4" /><span className="max-sm:sr-only">Restaurar imagem</span></Button>
        <Button type="button" variant="outline" disabled={salvando} onClick={sair}>Cancelar</Button>
        <Button type="button" onClick={() => void aplicar()} disabled={salvando || !previa}>{salvando ? 'Aplicando…' : 'Aplicar ajustes'}</Button>
      </DialogFooter>
      <AlertDialog open={confirmarSaida} onOpenChange={setConfirmarSaida}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Descartar as alterações da figura?</AlertDialogTitle><AlertDialogDescription>Os ajustes feitos desde a abertura do editor serão perdidos. A figura do laudo continua como estava.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Continuar editando</AlertDialogCancel><AlertDialogAction onClick={() => onAbertoChange(false)}>Descartar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  </Dialog>;
}
