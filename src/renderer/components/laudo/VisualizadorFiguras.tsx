import { useEffect, useState } from 'react';
import { Minus, Plus, Search, SearchX } from 'lucide-react';
import Lightbox, { stopNavigationEventsPropagation } from 'yet-another-react-lightbox';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/captions.css';
import 'yet-another-react-lightbox/plugins/counter.css';
import { toast } from 'sonner';
import { Lens } from '@/components/ui/lens';
import type { ImagemLaudo } from '@/features/figuras/tipos';

interface VisualizadorFigurasProps {
  laudoId: string;
  /** Figuras reais do laudo, na ordem do documento. */
  figuras: ImagemLaudo[];
  indiceInicial: number;
  onFechar: () => void;
}

/** Ampliação das figuras do laudo com lupa. Somente visualização: não altera o documento. */
export function VisualizadorFiguras({ laudoId, figuras, indiceInicial, onFechar }: VisualizadorFigurasProps) {
  const [indice, setIndice] = useState(indiceInicial);
  const [original, setOriginal] = useState<{ id: string; url: string } | null>(null);
  const [lensZoom, setLensZoom] = useState(2);
  const [lensSize, setLensSize] = useState(250);
  const [lensOn, setLensOn] = useState(true);
  const imagemId = figuras[indice]?.id;

  // O documento guarda uma prévia reduzida; os detalhes dependem do arquivo armazenado.
  useEffect(() => {
    if (!imagemId) return;
    let cancelado = false;
    void (async () => {
      const armazenada = await window.ipcAPI.ilustracoes.obterImagem(laudoId, imagemId);
      const url = armazenada.data?.dataUri
        ?? (await window.ipcAPI.ilustracoes.obterImagemEstagio(laudoId, imagemId)).data?.dataUri;
      if (!url) throw new Error('Imagem original indisponível.');
      if (!cancelado) setOriginal({ id: imagemId, url });
    })().catch(() => {
      if (!cancelado) toast.warning('Não foi possível carregar a imagem original. A prévia do laudo está sendo exibida, com menos detalhes.');
    });
    return () => { cancelado = true; };
  }, [laudoId, imagemId]);

  return (
    <Lightbox
      open
      index={indice}
      close={onFechar}
      on={{ view: ({ index }) => setIndice(index) }}
      slides={figuras.map(figura => {
        const numero = figura.numero_figura.toString().padStart(2, '0');
        return {
          src: original?.id === figura.id ? original.url : figura.url,
          description: figura.legenda ? `Figura ${numero}: ${figura.legenda}` : `Figura ${numero}`,
        };
      })}
      plugins={[Captions, Counter]}
      styles={{ toolbar: { top: '44px' } }}
      captions={{ descriptionTextAlign: 'center' }}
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
  );
}
