import { ELEMENTOS_CROQUI } from '@shared/croqui/catalogo';
import type { ElementoCroqui, TipoElementoCroqui } from '@shared/types/croqui.types';
import { FormaElemento } from './formasElementos';
import { Group, Layer, Stage } from './konva';

const LARGURA = 72;
const ALTURA = 44;

/** O próprio desenho do item, reduzido para o menu. */
export function Miniatura({ tipo }: { tipo: TipoElementoCroqui }) {
  const { comprimento, largura, cor, valor } = ELEMENTOS_CROQUI[tipo];
  const elemento: ElementoCroqui = { id: tipo, tipo, x: 0, y: 0, rotacao: 0, comprimento, largura, cor, rotulo: '', valor };
  const escala = Math.min((LARGURA - 8) / comprimento, (ALTURA - 8) / largura);
  return (
    // Fundo claro também no tema escuro: a figura do croqui é impressa sobre branco.
    <span aria-hidden="true" className="pointer-events-none block rounded bg-white">
      <Stage width={LARGURA} height={ALTURA} listening={false}>
        <Layer listening={false}>
          <Group x={LARGURA / 2} y={ALTURA / 2} scaleX={escala} scaleY={escala}>
            <FormaElemento elemento={elemento} />
          </Group>
        </Layer>
      </Stage>
    </span>
  );
}
