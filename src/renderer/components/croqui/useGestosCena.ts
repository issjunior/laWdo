/** Gestos que começam fora dos objetos: seleção por área, Shift e deslocamento da vista. */
import { useEffect, useRef, useState, type Dispatch, type MouseEvent as EventoReact, type RefObject, type SetStateAction } from 'react';
import type { Layer as CamadaKonva } from 'konva/lib/Layer';
import type { Node as NoKonva } from 'konva/lib/Node';
import type { Stage as PalcoKonva } from 'konva/lib/Stage';
import type { DocumentoCroqui, PontoCroqui } from '@shared/types/croqui.types';
import { ID_FUNDO } from './CamadaFundo';
import { contem, limitesDosObjetos, type Retangulo } from './transformacao';

/** Abaixo deste deslocamento, em pixels, o gesto é um clique. */
const LIMIAR_PX = 4;

const objetoSob = (no: NoKonva | null | undefined): string | null => no?.findAncestor('.objeto', true)?.id() ?? null;

const retanguloEntre = (a: PontoCroqui, b: PontoCroqui): Retangulo => ({
  x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), largura: Math.abs(b.x - a.x), altura: Math.abs(b.y - a.y),
});

interface Opcoes {
  palcoRef: RefObject<PalcoKonva | null>;
  cenaRef: RefObject<CamadaKonva | null>;
  documento: DocumentoCroqui;
  selecionando: boolean;
  selecionadosIds: readonly string[];
  /** Mover vista ligado ou barra de espaço pressionada. */
  panoramica: boolean;
  setVista: Dispatch<SetStateAction<{ escala: number; x: number; y: number }>>;
  onSelecionar: (ids: string[]) => void;
}

export function useGestosCena({ palcoRef, cenaRef, documento, selecionando, selecionadosIds, panoramica, setVista, onSelecionar }: Opcoes) {
  const [retangulo, setRetangulo] = useState<Retangulo | null>(null);
  const [deslocando, setDeslocando] = useState(false);
  const encerrarRef = useRef<(() => void) | null>(null);

  useEffect(() => () => encerrarRef.current?.(), []);

  /** Segue o mouse pela janela inteira até soltar, mesmo fora da folha. */
  const acompanhar = (mover: (evento: MouseEvent) => void, soltar: (evento: MouseEvent) => void) => {
    encerrarRef.current?.();
    const encerrar = () => {
      window.removeEventListener('mousemove', mover);
      window.removeEventListener('mouseup', aoSoltar);
      window.removeEventListener('blur', encerrar);
      encerrarRef.current = null;
      setRetangulo(null);
      setDeslocando(false);
    };
    const aoSoltar = (evento: MouseEvent) => {
      encerrar();
      soltar(evento);
    };
    window.addEventListener('mousemove', mover);
    window.addEventListener('mouseup', aoSoltar);
    window.addEventListener('blur', encerrar);
    encerrarRef.current = encerrar;
  };

  /** Precisa ser chamado na captura: o que for tratado aqui não chega ao Konva. */
  const aoPressionar = (evento: EventoReact) => {
    const palco = palcoRef.current;
    if (!palco) return;
    const limite = palco.container().getBoundingClientRect();
    const naTela = (origem: { clientX: number; clientY: number }) => ({ x: origem.clientX - limite.left, y: origem.clientY - limite.top });
    const inicio = naTela(evento);

    if (evento.button === 1 || (evento.button === 0 && panoramica)) {
      evento.stopPropagation();
      setDeslocando(true);
      let anterior = inicio;
      acompanhar(movimento => {
        const atual = naTela(movimento);
        const [dx, dy] = [atual.x - anterior.x, atual.y - anterior.y];
        anterior = atual;
        setVista(vista => ({ ...vista, x: vista.x + dx, y: vista.y + dy }));
      }, () => undefined);
      return;
    }
    if (!selecionando || evento.button !== 0) return;

    const alvo = palco.getIntersection(inicio);
    if (alvo && (alvo.name() === 'alca' || alvo.getParent()?.className === 'Transformer')) return;
    const somando = evento.shiftKey;
    if (!somando) {
      if (alvo?.name() === 'proxy') return;
      const id = objetoSob(alvo);
      // Objetos destravados, o fundo livre e a legenda são tratados pelos próprios nós.
      if (id && !documento.objetos.some(objeto => objeto.id === id && objeto.bloqueado)) return;
      if (!id && alvo && (alvo.id() === ID_FUNDO || alvo.findAncestor('.legenda', true))) return;
    }
    evento.stopPropagation();

    const naCena = (ponto: PontoCroqui) => ({ x: (ponto.x - palco.x()) / palco.scaleX(), y: (ponto.y - palco.y()) / palco.scaleY() });
    let arrastou = false;
    const areaAte = (movimento: MouseEvent) => retanguloEntre(naCena(inicio), naCena(naTela(movimento)));
    acompanhar(movimento => {
      const atual = naTela(movimento);
      if (!arrastou && Math.hypot(atual.x - inicio.x, atual.y - inicio.y) <= LIMIAR_PX) return;
      arrastou = true;
      setRetangulo(areaAte(movimento));
    }, soltura => {
      if (!arrastou) {
        const id = objetoSob(cenaRef.current?.getIntersection(inicio));
        if (!somando) onSelecionar(id ? [id] : []);
        else if (id) onSelecionar(selecionadosIds.includes(id) ? selecionadosIds.filter(item => item !== id) : [...selecionadosIds, id]);
        return;
      }
      const area = areaAte(soltura);
      const dentro = documento.objetos.filter(objeto => {
        if (objeto.bloqueado) return false;
        const limites = limitesDosObjetos([objeto], documento);
        return limites !== null && contem(area, limites);
      }).map(objeto => objeto.id);
      onSelecionar(somando ? [...new Set([...selecionadosIds, ...dentro])] : dentro);
    });
  };

  const cancelar = () => {
    if (!encerrarRef.current) return false;
    encerrarRef.current();
    return true;
  };

  return { aoPressionar, cancelar, retangulo, deslocando };
}
