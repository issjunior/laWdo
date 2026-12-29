import { memo, type RefObject } from 'react';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import { ehAnotacao } from '@shared/croqui/documento';
import type {
  AnotacaoCroqui, DocumentoCroqui, ElementoCroqui, ObjetoCroqui, PinturaCroqui, PontoCroqui, TextoCroqui,
} from '@shared/types/croqui.types';
import { desenharCruzamento } from './cruzamento';
import { FormaArea, FormaDetritos, FormaFrenagem, FormaLinha, FormaPintura, FormaPista, FormaSulcagem } from './formas';
import { FormaBalao, FormaCirculo, FormaMedida, FormaTexto, FormaTrajetoria, textoDoBalao } from './formasAnotacoes';
import { FormaElemento } from './formasElementos';
import { ehElemento, posicaoExtremidade, posicaoTexto } from './geometria';
import { Group } from './konva';
import { deslocarObjeto } from './objetos';
import { desenharVia } from './pista';
import { ehPosicaoIntermediaria } from './veiculos';
import { moverPintura, normalizarAngulo } from './vinculos';

/** O que a cena oferece a cada objeto desenhado; a referência é estável, para a memorização valer. */
export interface AcoesObjeto {
  documento: () => DocumentoCroqui;
  selecionar: (evento: KonvaEventObject<MouseEvent>, id: string) => void;
  iniciarArraste: (evento: KonvaEventObject<DragEvent>) => void;
  /** Ajusta o nó às guias dos vizinhos; `origem` é a posição dele antes do arraste. */
  aderir: (evento: KonvaEventObject<DragEvent>, objeto: ObjetoCroqui, origem: PontoCroqui) => void;
  iniciarTransformacao: () => void;
  /** Encerra a interação; devolve `false` quando ela foi cancelada com Esc. */
  encerrar: (restaurar: () => void) => boolean;
  /** Mostra o objeto durante o arraste, sem registrar no histórico. */
  previa: (objeto: ObjetoCroqui) => void;
  alterar: (objeto: ObjetoCroqui) => void;
  reanexar: () => void;
}

/** Objetos com posição, rotação e tamanho próprios, que aceitam as alças de transformação. */
export type Posicionado = ElementoCroqui | PinturaCroqui;
export const ehPosicionado = (objeto: ObjetoCroqui): objeto is Posicionado => ehElemento(objeto) || (objeto.tipo === 'pintura' && !objeto.vinculo);

const limitar = (valor: number) => Math.min(2000, Math.max(10, valor));

function elementoDoNo(elemento: Posicionado, no: NoKonva): Posicionado {
  return {
    ...elemento,
    x: no.x(),
    y: no.y(),
    rotacao: normalizarAngulo(no.rotation()),
    comprimento: limitar(elemento.comprimento * Math.abs(no.scaleX())),
    largura: limitar(elemento.largura * Math.abs(no.scaleY())),
  };
}

function FormaLivre({ objeto }: { objeto: ObjetoCroqui }) {
  switch (objeto.tipo) {
    case 'via': return <FormaPista desenho={desenharVia(objeto)} />;
    case 'cruzamento': return <FormaPista desenho={desenharCruzamento(objeto)} />;
    case 'area': return <FormaArea area={objeto} />;
    case 'frenagem': return <FormaFrenagem marca={objeto} />;
    case 'sulcagem': return <FormaSulcagem sulcagem={objeto} />;
    case 'detritos': return <FormaDetritos detritos={objeto} />;
    case 'linha': return <FormaLinha linha={objeto} />;
    case 'trajetoria': return <FormaTrajetoria trajetoria={objeto} />;
    default: return null;
  }
}

function Anotacao({ anotacao, objetos }: { anotacao: AnotacaoCroqui; objetos: ObjetoCroqui[] }) {
  if (anotacao.tipo === 'balao') {
    return <FormaBalao ponta={posicaoExtremidade(anotacao.alvo, objetos)} x={anotacao.x} y={anotacao.y} texto={textoDoBalao(anotacao, objetos)} />;
  }
  if (anotacao.tipo === 'circulo') {
    return <FormaCirculo centro={posicaoExtremidade(anotacao.centro, objetos)} raio={anotacao.raio} tracejado={anotacao.tracejado}
      texto={anotacao.texto} posicaoTexto={posicaoTexto(anotacao, objetos)} />;
  }
  return <FormaMedida tipo={anotacao.tipo} estilo={anotacao.estilo} inicio={posicaoExtremidade(anotacao.inicio, objetos)}
    fim={posicaoExtremidade(anotacao.fim, objetos)} texto={anotacao.texto} posicaoTexto={posicaoTexto(anotacao, objetos)} />;
}

/** O objeto na própria posição, sem interação. */
export function DesenhoObjeto({ objeto, objetos }: { objeto: ObjetoCroqui; objetos: ObjetoCroqui[] }) {
  if (ehAnotacao(objeto)) return <Anotacao anotacao={objeto} objetos={objetos} />;
  if (objeto.tipo !== 'texto' && objeto.tipo !== 'pintura' && !ehElemento(objeto)) return <FormaLivre objeto={objeto} />;
  return (
    <Group x={objeto.x} y={objeto.y} rotation={objeto.rotacao}>
      {objeto.tipo === 'texto' ? <FormaTexto objeto={objeto} />
        : objeto.tipo === 'pintura' ? <FormaPintura pintura={objeto} /> : <FormaElemento elemento={objeto} />}
    </Group>
  );
}

interface Props {
  objeto: ObjetoCroqui;
  /** Informado somente às anotações, cujas pontas dependem dos demais objetos. */
  objetos?: ObjetoCroqui[];
  /** Ferramenta de seleção ativa. */
  selecionando: boolean;
  acoes: RefObject<AcoesObjeto | null>;
}

export const ObjetoCena = memo(function ObjetoCena({ objeto, objetos, selecionando, acoes }: Props) {
  const comum = {
    id: objeto.id,
    name: 'objeto',
    onMouseDown: (evento: KonvaEventObject<MouseEvent>) => acoes.current?.selecionar(evento, objeto.id),
  };

  if (ehAnotacao(objeto)) {
    return (
      <Group {...comum}>
        <Anotacao anotacao={objeto} objetos={objetos ?? []} />
      </Group>
    );
  }

  const arraste = {
    draggable: selecionando && !objeto.bloqueado,
    onDragStart: (evento: KonvaEventObject<DragEvent>) => acoes.current?.iniciarArraste(evento),
  };

  if (objeto.tipo === 'texto') {
    return (
      <Group {...comum} {...arraste} x={objeto.x} y={objeto.y} rotation={objeto.rotacao}
        onDragMove={evento => acoes.current?.aderir(evento, objeto, objeto)}
        onDragEnd={evento => {
          const no = evento.target;
          const movido: TextoCroqui = { ...objeto, x: no.x(), y: no.y() };
          if (!acoes.current?.encerrar(() => no.position({ x: objeto.x, y: objeto.y }))) return;
          if (movido.x !== objeto.x || movido.y !== objeto.y) acoes.current.alterar(movido);
        }}
      >
        <FormaTexto objeto={objeto} />
      </Group>
    );
  }

  if (objeto.tipo === 'pintura' && objeto.vinculo) {
    // Presa à via: o arraste a leva ao longo da pista, sem girar nem redimensionar.
    const arrastada = (no: NoKonva) => moverPintura(objeto, no.x() - objeto.x, no.y() - objeto.y, acoes.current?.documento().objetos ?? []);
    return (
      <Group key={`${objeto.id}-presa`} {...comum} {...arraste} x={objeto.x} y={objeto.y} rotation={objeto.rotacao}
        onDragMove={evento => acoes.current?.previa(arrastada(evento.target))}
        onDragEnd={evento => {
          const no = evento.target;
          const resultado = arrastada(no);
          const moveu = no.x() !== objeto.x || no.y() !== objeto.y;
          no.position({ x: objeto.x, y: objeto.y });
          if (acoes.current?.encerrar(() => undefined) && moveu) acoes.current.alterar(resultado);
        }}
      >
        <FormaPintura pintura={objeto} />
      </Group>
    );
  }

  if (!ehPosicionado(objeto)) {
    const arrastado = (dx: number, dy: number) => objeto.tipo === 'linha'
      ? moverPintura(objeto, dx, dy, acoes.current?.documento().objetos ?? [])
      : deslocarObjeto(objeto, dx, dy);
    return (
      <Group {...comum} {...arraste}
        onDragMove={evento => {
          if (objeto.tipo !== 'linha' || !objeto.vinculo) acoes.current?.aderir(evento, objeto, { x: 0, y: 0 });
          acoes.current?.previa(arrastado(evento.target.x(), evento.target.y()));
        }}
        onDragEnd={evento => {
          const no = evento.target;
          const { x, y } = no.position();
          no.position({ x: 0, y: 0 });
          if (acoes.current?.encerrar(() => undefined) && (x || y)) acoes.current.alterar(arrastado(x, y));
        }}
      >
        <FormaLivre objeto={objeto} />
      </Group>
    );
  }

  const restaurar = (no: NoKonva) => {
    no.setAttrs({ x: objeto.x, y: objeto.y, rotation: objeto.rotacao, scaleX: 1, scaleY: 1 });
    acoes.current?.reanexar();
  };
  return (
    <Group {...comum} {...arraste} x={objeto.x} y={objeto.y} rotation={objeto.rotacao}
      opacity={ehElemento(objeto) && ehPosicaoIntermediaria(objeto) ? 0.5 : 1}
      onDragMove={evento => {
        acoes.current?.aderir(evento, objeto, objeto);
        acoes.current?.previa(elementoDoNo(objeto, evento.target));
      }}
      onDragEnd={evento => {
        const no = evento.target;
        if (!acoes.current?.encerrar(() => restaurar(no))) return;
        if (no.x() !== objeto.x || no.y() !== objeto.y) acoes.current.alterar(elementoDoNo(objeto, no));
      }}
      onTransformStart={() => acoes.current?.iniciarTransformacao()}
      onTransform={evento => acoes.current?.previa(elementoDoNo(objeto, evento.target))}
      onTransformEnd={evento => {
        const no = evento.target;
        if (!acoes.current?.encerrar(() => restaurar(no))) return;
        const alterado = elementoDoNo(objeto, no);
        no.scale({ x: 1, y: 1 });
        acoes.current.alterar(alterado);
      }}
    >
      {objeto.tipo === 'pintura' ? <FormaPintura pintura={objeto} /> : <FormaElemento elemento={objeto} />}
    </Group>
  );
});
