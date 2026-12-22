import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { toast } from 'sonner';
import { Camera, ChevronDown, FileImage, Image as IconeImagem, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { FonteFundoCroqui, ProvedorMapaCroqui, TelaCapturada } from '@shared/types/croqui.types';
import { CampoSelecao } from './campos';
import { PREFIXO_COPIA } from './areaDeTransferencia';
import { CREDITOS_FUNDO, FONTES_FUNDO, hojeIso, importarImagem, urlDoRecurso, type ImagemImportada, type OrigemFundo } from './fundo';
import { RecorteCaptura } from './RecorteCaptura';

const PROVEDORES: Record<ProvedorMapaCroqui, string> = { google: 'Google Maps', osm: 'OpenStreetMap' };

const mensagem = (erro: unknown) => (erro instanceof Error ? erro.message : 'Erro inesperado');

interface Pendente { imagem: ImagemImportada; origem: OrigemFundo }

/** Importação, colagem, mapa no navegador e captura. Nada altera o croqui antes da confirmação. */
export function FerramentasFundo({ raizRef, possuiFundo, onUsar }: {
  raizRef: RefObject<HTMLDivElement | null>;
  possuiFundo: boolean;
  onUsar: (imagem: ImagemImportada, origem: OrigemFundo) => void;
}) {
  const [mapaAberto, setMapaAberto] = useState(false);
  const [provedor, setProvedor] = useState<ProvedorMapaCroqui>('google');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [telas, setTelas] = useState<TelaCapturada[] | null>(null);
  const [capturando, setCapturando] = useState(false);
  const arquivoRef = useRef<HTMLInputElement>(null);
  // O mapa consultado define a origem sugerida para a próxima imagem.
  const fonteRef = useRef<FonteFundoCroqui>('outra');

  const revisar = (imagem: ImagemImportada) => {
    const fonte = fonteRef.current;
    setPendente({ imagem, origem: { fonte, consultadoEm: hojeIso(), credito: CREDITOS_FUNDO[fonte] } });
  };

  const importar = async (arquivo: Blob) => {
    try {
      revisar(await importarImagem(arquivo));
    } catch (erro: unknown) {
      toast.error(mensagem(erro));
    }
  };

  const importarRef = useRef(importar);
  importarRef.current = importar;
  useEffect(() => {
    const colar = (evento: ClipboardEvent) => {
      const alvo = evento.target instanceof HTMLElement ? evento.target : null;
      // Só com o foco no croqui e fora de campos de texto.
      const raiz = raizRef.current;
      if (!alvo || !raiz || (alvo !== document.body && !raiz.contains(alvo) && !alvo.contains(raiz))) return;
      if (alvo.closest('input, textarea, [contenteditable="true"]')) return;
      // Objetos copiados do próprio croqui são tratados pelo editor.
      if (evento.clipboardData?.getData?.('text/plain').startsWith(PREFIXO_COPIA)) return;
      const itens = Array.from(evento.clipboardData?.items ?? []);
      const item = itens.find(atual => atual.kind === 'file' && atual.type.startsWith('image/'));
      const arquivo = item?.getAsFile();
      evento.preventDefault();
      if (arquivo) void importarRef.current(arquivo);
      else toast.error('A área de transferência não contém uma imagem.');
    };
    window.addEventListener('paste', colar);
    return () => window.removeEventListener('paste', colar);
  }, [raizRef]);

  const abrirMapa = async (evento: FormEvent) => {
    evento.preventDefault();
    const numero = (texto: string) => (texto.trim() ? Number(texto.trim().replace(',', '.')) : Number.NaN);
    try {
      const resposta = await window.ipcAPI.croqui.abrirMapa(provedor, numero(latitude), numero(longitude));
      if (!resposta.success) {
        toast.error(resposta.error || 'Não foi possível abrir o mapa.');
        return;
      }
      fonteRef.current = provedor;
      setMapaAberto(false);
      toast.info('Mapa aberto no navegador. Volte aqui para capturar a região, colar ou abrir a imagem.');
    } catch (erro: unknown) {
      toast.error(mensagem(erro));
    }
  };

  const capturar = async () => {
    if (capturando) return;
    setCapturando(true);
    try {
      const resposta = await window.ipcAPI.croqui.capturarTela();
      if (resposta.success && resposta.telas?.length) setTelas(resposta.telas);
      else toast.error(resposta.error || 'Não foi possível capturar a tela.');
    } catch (erro: unknown) {
      toast.error(mensagem(erro));
    } finally {
      setCapturando(false);
    }
  };

  const alterarOrigem = (parcial: Partial<OrigemFundo>) => setPendente(atual => atual && { ...atual, origem: { ...atual.origem, ...parcial } });

  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={capturando}><IconeImagem />Fundo<ChevronDown /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => arquivoRef.current?.click()}><FileImage />Abrir arquivo de imagem</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setMapaAberto(true)}><MapPin />Abrir mapa no navegador</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => { void capturar(); }}><Camera />Capturar região da tela</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Para colar uma captura: Ctrl+V</DropdownMenuLabel>
      </DropdownMenuContent>
    </DropdownMenu>
    <input
      ref={arquivoRef}
      type="file"
      accept="image/png,image/jpeg"
      className="hidden"
      aria-label="Arquivo de imagem de fundo"
      onChange={evento => {
        const arquivo = evento.target.files?.[0];
        evento.target.value = '';
        if (arquivo) void importar(arquivo);
      }}
    />

    <Dialog open={mapaAberto} onOpenChange={setMapaAberto}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Abrir mapa no navegador</DialogTitle>
          <DialogDescription>
            O navegador padrão abrirá o {PROVEDORES[provedor]} no ponto informado. O endereço contém as coordenadas e pode ficar no
            histórico do navegador e da sua conta. Nenhum dado da REP é enviado.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={evento => { void abrirMapa(evento); }}>
          <CampoSelecao rotulo="Mapa" valor={provedor} opcoes={PROVEDORES} onAlterar={setProvedor} />
          <div className="grid grid-cols-2 gap-3">
            <Label className="grid gap-1.5">Latitude<Input value={latitude} inputMode="decimal" required onChange={evento => setLatitude(evento.target.value)} /></Label>
            <Label className="grid gap-1.5">Longitude<Input value={longitude} inputMode="decimal" required onChange={evento => setLongitude(evento.target.value)} /></Label>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setMapaAberto(false)}>Cancelar</Button>
            <Button type="submit">Abrir no navegador</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    {telas && (
      <RecorteCaptura telas={telas} onCancelar={() => setTelas(null)} onRecortar={imagem => { setTelas(null); revisar(imagem); }} />
    )}

    <Dialog open={pendente !== null} onOpenChange={aberto => { if (!aberto) setPendente(null); }}>
      <DialogContent className="max-w-2xl">
        {pendente && <>
          <DialogHeader>
            <DialogTitle>{possuiFundo ? 'Substituir a imagem de fundo?' : 'Usar como imagem de fundo?'}</DialogTitle>
            <DialogDescription>
              Confira a imagem ({pendente.imagem.largura} × {pendente.imagem.altura} px) e registre a origem.
              {possuiFundo && ' A imagem atual será substituída; o desenho não muda.'}
            </DialogDescription>
          </DialogHeader>
          <img src={urlDoRecurso(pendente.imagem)} alt="Prévia da imagem de fundo" className="max-h-[40vh] justify-self-center border object-contain" />
          <div className="grid grid-cols-2 gap-3">
            <CampoSelecao rotulo="Origem" valor={pendente.origem.fonte} opcoes={FONTES_FUNDO}
              onAlterar={fonte => alterarOrigem({ fonte, credito: CREDITOS_FUNDO[fonte] })} />
            <Label className="grid gap-1.5">Data da consulta
              <Input type="date" value={pendente.origem.consultadoEm} onChange={evento => { if (evento.target.value) alterarOrigem({ consultadoEm: evento.target.value }); }} />
            </Label>
          </div>
          <Label className="grid gap-1.5">Crédito impresso
            <Input value={pendente.origem.credito} maxLength={160} onChange={evento => alterarOrigem({ credito: evento.target.value })} />
          </Label>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setPendente(null)}>Cancelar</Button>
            <Button type="button" onClick={() => { onUsar(pendente.imagem, pendente.origem); setPendente(null); }}>
              {possuiFundo ? 'Substituir fundo' : 'Usar como fundo'}
            </Button>
          </DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}
