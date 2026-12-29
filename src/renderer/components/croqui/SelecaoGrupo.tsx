import { useEffect, useMemo, useRef, type RefObject } from 'react';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import type { Rect as RetanguloKonva } from 'konva/lib/shapes/Rect';
import type { Transformer as TransformadorKonva } from 'konva/lib/shapes/Transformer';
import type { DocumentoCroqui, PontoCroqui } from '@shared/types/croqui.types';
import { Rect, Transformer } from './konva';
import { escalaPermitida, limitesDosObjetos, matrizDoProxy, transformarObjetos, type Retangulo } from './transformacao';

const FOLGA = 6;

interface Props {
  documento: DocumentoCroqui;
  /** Objetos destravados da seleção. */
  ids: ReadonlySet<string>;
  /** Aproximação da folha na tela. */
  escala: number;
  transformadorRef: RefObject<TransformadorKonva | null>;
  onPrevia: (documento: DocumentoCroqui | null) => void;
  onAlterar: (documento: DocumentoCroqui) => void;
  iniciarArraste: (evento: KonvaEventObject<DragEvent>) => void;
  aderir: (evento: KonvaEventObject<DragEvent>, caixa: Retangulo, ids: ReadonlySet<string>, origem: PontoCroqui) => void;
  iniciarTransformacao: () => void;
  encerrar: (restaurar: () => void) => boolean;
  onClique: (evento: KonvaEventObject<MouseEvent>) => void;
  onDuploClique: () => void;
}

/** Retângulo sobre o conjunto selecionado: o que se faz com ele é aplicado a todos os objetos. */
export function SelecaoGrupo({
  documento, ids, escala, transformadorRef, onPrevia, onAlterar, iniciarArraste, aderir, iniciarTransformacao, encerrar, onClique, onDuploClique,
}: Props) {
  const retanguloRef = useRef<RetanguloKonva>(null);
  const { justa, caixa, somenteDetritos, limites } = useMemo(() => {
    const selecionados = documento.objetos.filter(objeto => ids.has(objeto.id));
    const semFolga = limitesDosObjetos(selecionados, documento);
    return {
      justa: semFolga,
      caixa: semFolga && { x: semFolga.x - FOLGA, y: semFolga.y - FOLGA, largura: semFolga.largura + FOLGA * 2, altura: semFolga.altura + FOLGA * 2 },
      somenteDetritos: selecionados.length === 1 && selecionados[0].tipo === 'detritos',
      limites: escalaPermitida(documento, ids),
    };
  }, [documento, ids]);

  useEffect(() => {
    const transformador = transformadorRef.current;
    if (!transformador || !retanguloRef.current) return;
    transformador.nodes([retanguloRef.current]);
    transformador.getLayer()?.batchDraw();
  }, [caixa, transformadorRef]);

  if (!caixa || !justa) return null;

  const matriz = (no: NoKonva) => matrizDoProxy(caixa, {
    x: no.x(), y: no.y(), rotacao: no.rotation(), escalaX: no.scaleX(), escalaY: no.scaleY(),
  });
  const acompanhar = (evento: KonvaEventObject<Event>) => onPrevia(transformarObjetos(documento, ids, matriz(evento.target)));

  const concluir = (evento: KonvaEventObject<Event>) => {
    const no = evento.target;
    const resultado = matriz(no);
    const mudou = Math.abs(resultado.a - 1) + Math.abs(resultado.b) + Math.abs(resultado.c) + Math.abs(resultado.d - 1) > 1e-6
      || Math.hypot(resultado.e, resultado.f) > 1e-3;
    const restaurar = () => {
      no.setAttrs({ x: caixa.x, y: caixa.y, rotation: 0, scaleX: 1, scaleY: 1 });
      transformadorRef.current?.forceUpdate();
    };
    if (!encerrar(restaurar)) return;
    restaurar();
    onPrevia(null);
    if (mudou) onAlterar(transformarObjetos(documento, ids, resultado));
  };

  return <>
    <Rect
      ref={retanguloRef}
      name="proxy"
      x={caixa.x}
      y={caixa.y}
      width={caixa.largura}
      height={caixa.altura}
      fill="transparent"
      draggable
      onClick={onClique}
      onDblClick={onDuploClique}
      onDragStart={iniciarArraste}
      onDragMove={evento => {
        aderir(evento, justa, ids, caixa);
        acompanhar(evento);
      }}
      onDragEnd={concluir}
      onTransformStart={iniciarTransformacao}
      onTransform={acompanhar}
      onTransformEnd={concluir}
    />
    <Transformer
      ref={transformadorRef}
      flipEnabled={false}
      // As laterais esticam a área de detritos sem deformar os fragmentos.
      keepRatio
      shiftBehavior="none"
      enabledAnchors={somenteDetritos ? undefined : ['top-left', 'top-right', 'bottom-left', 'bottom-right']}
      rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
      rotationSnapTolerance={4}
      anchorStroke="#2563eb"
      borderStroke="#2563eb"
      boundBoxFunc={(anterior, nova) => {
        const fatores = [Math.abs(nova.width) / (caixa.largura * escala), Math.abs(nova.height) / (caixa.altura * escala)];
        return fatores.every(fator => fator >= limites.minima - 1e-6 && fator <= limites.maxima + 1e-6) ? nova : anterior;
      }}
    />
  </>;
}
