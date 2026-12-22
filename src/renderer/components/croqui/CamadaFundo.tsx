import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import type { FundoCroqui, RecursoCroqui } from '@shared/types/croqui.types';
import { FONTE_CROQUI } from './texto';
import { urlDoRecurso } from './fundo';
import { Group, Image, Rect, Text } from './konva';
import { normalizarAngulo } from './vinculos';

export const ID_FUNDO = 'imagem-de-fundo';
const CORPO_CREDITO = 24;

const limitar = (valor: number) => Math.min(100_000, Math.max(100, valor));

export function CamadaFundo({ fundo, recurso, editavel, onCarregar, onSelecionar, onIniciar, onArrastar, encerrar, onAlterar, reanexar }: {
  fundo: FundoCroqui;
  recurso: RecursoCroqui | undefined;
  editavel: boolean;
  onCarregar: () => void;
  onSelecionar: () => void;
  onIniciar: () => void;
  onArrastar: (evento: KonvaEventObject<DragEvent>) => void;
  /** Devolve `false` quando a interação foi cancelada com Esc. */
  encerrar: (restaurar: () => void) => boolean;
  onAlterar: (fundo: FundoCroqui) => void;
  reanexar: () => void;
}) {
  const [carregada, setCarregada] = useState<{ id: string; imagem: HTMLImageElement } | null>(null);

  useEffect(() => {
    if (!recurso) return;
    let ativo = true;
    const imagem = new window.Image();
    imagem.onload = () => {
      if (!ativo) return;
      setCarregada({ id: recurso.id, imagem });
    };
    imagem.onerror = () => { if (ativo) toast.error('Não foi possível exibir a imagem de fundo do projeto.'); };
    imagem.src = urlDoRecurso(recurso);
    return () => { ativo = false; };
  }, [recurso]);

  // Avisa somente depois que o nó foi montado.
  useEffect(() => { if (carregada) onCarregar(); }, [carregada, onCarregar]);

  if (!recurso || carregada?.id !== recurso.id) return null;

  const restaurar = (no: NoKonva) => {
    no.setAttrs({ x: fundo.x, y: fundo.y, rotation: fundo.rotacao, scaleX: 1, scaleY: 1 });
    reanexar();
  };

  return (
    <Image
      id={ID_FUNDO}
      image={carregada.imagem}
      x={fundo.x}
      y={fundo.y}
      width={fundo.largura}
      height={fundo.altura}
      rotation={fundo.rotacao}
      opacity={fundo.opacidade}
      visible={fundo.visivel}
      listening={editavel}
      draggable={editavel}
      onMouseDown={evento => { if (evento.evt.button === 0) onSelecionar(); }}
      onDragStart={onArrastar}
      onDragEnd={evento => {
        const no = evento.target;
        if (!encerrar(() => restaurar(no))) return;
        if (no.x() !== fundo.x || no.y() !== fundo.y) onAlterar({ ...fundo, x: no.x(), y: no.y() });
      }}
      onTransformStart={onIniciar}
      onTransformEnd={evento => {
        const no = evento.target;
        if (!encerrar(() => restaurar(no))) return;
        const alterado = {
          ...fundo,
          x: no.x(),
          y: no.y(),
          rotacao: normalizarAngulo(no.rotation()),
          largura: limitar(fundo.largura * Math.abs(no.scaleX())),
          altura: limitar(fundo.altura * Math.abs(no.scaleY())),
        };
        no.scale({ x: 1, y: 1 });
        onAlterar(alterado);
      }}
    />
  );
}

/** Quadro da atribuição, em unidades da folha; `null` quando não há crédito. */
export function caixaDoCredito(credito: string, larguraFolha: number) {
  if (!credito.trim()) return null;
  return { largura: Math.min(larguraFolha, credito.length * CORPO_CREDITO * 0.55 + 16), altura: CORPO_CREDITO + 12 };
}

/** Atribuição impressa no canto inferior direito enquanto o fundo aparece. */
export function CreditoFundo({ credito, largura, altura }: { credito: string; largura: number; altura: number }) {
  const caixa = caixaDoCredito(credito, largura);
  if (!caixa) return null;
  return (
    <Group x={largura - caixa.largura} y={altura - caixa.altura}>
      <Rect width={caixa.largura} height={caixa.altura} fill="#ffffff" opacity={0.85} />
      <Text width={caixa.largura} y={6} align="center" text={credito} fontSize={CORPO_CREDITO} fontFamily={FONTE_CROQUI} fill="#111827" wrap="none" ellipsis />
    </Group>
  );
}
