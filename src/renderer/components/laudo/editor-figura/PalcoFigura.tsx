import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Eye, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { EdicaoFigura } from '@/features/figuras/edicao/useEdicaoFigura';

const NIVEIS_ZOOM = [1, 2, 4] as const;
export type ZoomFigura = typeof NIVEIS_ZOOM[number];
const CLASSES_ZOOM: Record<ZoomFigura, string> = { 1: 'size-full', 2: 'size-[200%]', 4: 'size-[400%]' };

interface PalcoFiguraProps {
  edicao: EdicaoFigura;
  zoom: ZoomFigura;
  onZoom: (zoom: ZoomFigura) => void;
  verOriginal: boolean;
  onVerOriginal: (ver: boolean) => void;
  /** Controles desenhados sobre a foto. */
  children?: ReactNode;
}

export function PalcoFigura({ edicao, zoom, onZoom, verOriginal, onVerOriginal, children }: PalcoFiguraProps) {
  const area = useRef<HTMLDivElement>(null);
  const [centro, setCentro] = useState({ x: 0.5, y: 0.5 });
  const nivel = NIVEIS_ZOOM.indexOf(zoom);

  const mudarZoom = (novo: ZoomFigura | undefined) => {
    const elemento = area.current;
    if (!novo || !elemento) return;
    setCentro({
      x: (elemento.scrollLeft + elemento.clientWidth / 2) / Math.max(1, elemento.scrollWidth),
      y: (elemento.scrollTop + elemento.clientHeight / 2) / Math.max(1, elemento.scrollHeight),
    });
    onZoom(novo);
  };
  useEffect(() => {
    const elemento = area.current;
    if (!elemento) return;
    elemento.scrollLeft = centro.x * elemento.scrollWidth - elemento.clientWidth / 2;
    elemento.scrollTop = centro.y * elemento.scrollHeight - elemento.clientHeight / 2;
  }, [zoom, centro]);

  return <div className="flex h-[38vh] min-h-36 min-w-0 flex-col gap-2 [@media(min-height:32rem)]:sticky top-0 z-10 bg-background max-lg:pb-2 lg:h-full">
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Controles da prévia">
      <Button type="button" variant="ghost" size="icon" className="size-8" title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={!edicao.podeDesfazer} onClick={edicao.desfazer}><Undo2 className="size-4" /></Button>
      <Button type="button" variant="ghost" size="icon" className="size-8" title="Refazer (Ctrl+Y)" aria-label="Refazer" disabled={!edicao.podeRefazer} onClick={edicao.refazer}><Redo2 className="size-4" /></Button>
      <Button type="button" variant={verOriginal ? 'secondary' : 'ghost'} size="sm" aria-pressed={verOriginal} title="Mantenha pressionado para ver a foto sem luz, cor, marcações e textos"
        onPointerDown={() => onVerOriginal(true)} onPointerUp={() => onVerOriginal(false)} onPointerLeave={() => onVerOriginal(false)} onPointerCancel={() => onVerOriginal(false)}
        onKeyDown={evento => { if (evento.key === ' ' || evento.key === 'Enter') { evento.preventDefault(); onVerOriginal(true); } }}
        onKeyUp={() => onVerOriginal(false)} onBlur={() => onVerOriginal(false)}><Eye className="size-4" />Ver original</Button>
      <div className="ml-auto flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" className="size-8" title="Reduzir" aria-label="Reduzir" disabled={nivel === 0} onClick={() => mudarZoom(NIVEIS_ZOOM[nivel - 1])}><ZoomOut className="size-4" /></Button>
        <Button type="button" variant="ghost" size="sm" className="w-20 tabular-nums" title="Ajustar à janela" onClick={() => mudarZoom(1)}>{zoom === 1 ? 'Ajustada' : `${zoom * 100}%`}</Button>
        <Button type="button" variant="ghost" size="icon" className="size-8" title="Ampliar" aria-label="Ampliar" disabled={nivel === NIVEIS_ZOOM.length - 1} onClick={() => mudarZoom(NIVEIS_ZOOM[nivel + 1])}><ZoomIn className="size-4" /></Button>
      </div>
    </div>
    <div ref={area} className="relative min-h-0 flex-1 overflow-auto rounded-md border bg-muted">
      {!edicao.previa && !edicao.erro && <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Preparando imagem…</p>}
      <div className={cn('relative', CLASSES_ZOOM[zoom])}>
        <canvas ref={edicao.setTela} role="img" aria-label="Prévia da figura" className={cn('absolute inset-0 size-full object-contain', !edicao.previa && 'invisible')} />
        {edicao.previa && children}
      </div>
    </div>
  </div>;
}
