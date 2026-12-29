import { useEffect, useMemo, useRef, useState } from 'react';
import type { Stage as PalcoKonva } from 'konva/lib/Stage';
import { cn } from '@/lib/utils';
import { Group, Layer, Stage } from './konva';
import { DesenhoObjeto } from './ObjetoCena';
import { chaveDoItem, objetoDeExemplo, type ItemPaleta } from './paleta';
import { criarDocumento } from './objetos';
import { limitesDosObjetos } from './transformacao';

const LARGURA = 72;
const ALTURA = 44;
const FOLGA = 4;

/** Cada figura é desenhada uma vez e guardada como imagem, para não manter dezenas de telas abertas. */
const imagens = new Map<string, string>();

function Desenho({ item, onPronto }: { item: ItemPaleta; onPronto: (imagem: string) => void }) {
  const palcoRef = useRef<PalcoKonva>(null);
  const { objeto, caixa } = useMemo(() => {
    const exemplo = objetoDeExemplo(item);
    return { objeto: exemplo, caixa: limitesDosObjetos([exemplo], { ...criarDocumento(), objetos: [exemplo] }) };
  }, [item]);
  useEffect(() => {
    const imagem = palcoRef.current?.toDataURL({ pixelRatio: 2 });
    if (imagem) onPronto(imagem);
  }, [onPronto]);
  if (!caixa) return null;
  const escala = Math.min((LARGURA - FOLGA * 2) / caixa.largura, (ALTURA - FOLGA * 2) / caixa.altura);
  return (
    <Stage ref={palcoRef} width={LARGURA} height={ALTURA} listening={false}>
      <Layer listening={false}>
        <Group scaleX={escala} scaleY={escala}
          x={LARGURA / 2 - (caixa.x + caixa.largura / 2) * escala} y={ALTURA / 2 - (caixa.y + caixa.altura / 2) * escala}>
          <DesenhoObjeto objeto={objeto} objetos={[]} />
        </Group>
      </Layer>
    </Stage>
  );
}

/** O próprio desenho do item, reduzido para o painel. */
export function Miniatura({ item }: { item: ItemPaleta }) {
  const chave = chaveDoItem(item);
  const [imagem, setImagem] = useState(() => imagens.get(chave));
  const guardar = useMemo(() => (nova: string) => {
    imagens.set(chave, nova);
    setImagem(nova);
  }, [chave]);
  return (
    // Fundo claro também no tema escuro: a figura do croqui é impressa sobre branco.
    <span aria-hidden="true" className={cn('pointer-events-none block h-11 w-18 shrink-0 overflow-hidden rounded', item.sobreAsfalto ? 'bg-zinc-600' : 'bg-white')}>
      {imagem ? <img src={imagem} alt="" className="h-11 w-18" /> : <Desenho item={item} onPronto={guardar} />}
    </span>
  );
}
