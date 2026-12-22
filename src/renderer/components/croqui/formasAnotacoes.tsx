import type {
  BalaoCroqui, DocumentoCroqui, ObjetoCroqui, PontoCroqui, TextoCroqui, TrajetoriaCroqui,
} from '@shared/types/croqui.types';
import { FONTE_CROQUI, Rotulo } from './formas';
import { entradasLegenda } from './legenda';
import { Circle, Line, Rect, Text } from './konva';

const TINTA = '#111827';

function pontaDeSeta(ponta: PontoCroqui, direcao: number): number[] {
  const canto = (abertura: number) => [ponta.x - 28 * Math.cos(direcao + abertura), ponta.y - 28 * Math.sin(direcao + abertura)];
  return [ponta.x, ponta.y, ...canto(0.4), ...canto(-0.4)];
}

export function FormaSeta({ inicio, fim, texto, posicaoTexto }: { inicio: PontoCroqui; fim: PontoCroqui; texto: string; posicaoTexto: PontoCroqui }) {
  const pontos = [inicio.x, inicio.y, fim.x, fim.y];
  const direcao = Math.atan2(fim.y - inicio.y, fim.x - inicio.x);
  return <>
    <Line points={pontos} stroke="#ffffff" strokeWidth={10} hitStrokeWidth={40} />
    <Line points={pontos} stroke={TINTA} strokeWidth={5} listening={false} />
    <Line points={pontaDeSeta(fim, direcao)} closed fill={TINTA} stroke="#ffffff" strokeWidth={2} />
    <Rotulo {...posicaoTexto} texto={texto} />
  </>;
}

/** Identificador lido do objeto apontado, a não ser que o perito tenha escrito outro texto. */
export function textoDoBalao(balao: BalaoCroqui, objetos: ObjetoCroqui[]): string {
  if (balao.texto) return balao.texto;
  const { alvo } = balao;
  if (alvo.tipo !== 'ancora') return '?';
  const objeto = objetos.find(item => item.id === alvo.objetoId);
  return objeto && 'rotulo' in objeto && objeto.rotulo ? objeto.rotulo : '?';
}

let medidor: CanvasRenderingContext2D | null = null;
export function larguraTexto(texto: string, tamanho: number, negrito = false): number {
  medidor ??= document.createElement('canvas').getContext('2d');
  if (!medidor) return texto.length * tamanho * 0.6;
  medidor.font = `${negrito ? 'bold ' : ''}${tamanho}px ${FONTE_CROQUI}`;
  return medidor.measureText(texto).width;
}

export function FormaBalao({ ponta, x, y, texto }: { ponta: PontoCroqui; x: number; y: number; texto: string }) {
  const largura = Math.max(64, larguraTexto(texto, 34, true) + 32);
  const altura = 60;
  return <>
    <Line points={[x, y, ponta.x, ponta.y]} stroke="#ffffff" strokeWidth={9} />
    <Line points={[x, y, ponta.x, ponta.y]} stroke={TINTA} strokeWidth={4} listening={false} />
    <Circle x={ponta.x} y={ponta.y} radius={8} fill={TINTA} stroke="#ffffff" strokeWidth={2} />
    <Rect x={x - largura / 2} y={y - altura / 2} width={largura} height={altura} cornerRadius={altura / 2} fill="#ffffff" stroke={TINTA} strokeWidth={4} />
    <Text x={x - largura / 2} y={y - 17} width={largura} text={texto} align="center" wrap="none" listening={false}
      fontFamily={FONTE_CROQUI} fontStyle="bold" fontSize={34} fill={TINTA} />
  </>;
}

export function FormaCirculo({ centro, raio, tracejado, texto, posicaoTexto }: {
  centro: PontoCroqui; raio: number; tracejado: boolean; texto: string; posicaoTexto: PontoCroqui;
}) {
  return <>
    <Circle x={centro.x} y={centro.y} radius={raio} stroke="#ffffff" strokeWidth={9} fillEnabled={false} hitStrokeWidth={40} />
    <Circle x={centro.x} y={centro.y} radius={raio} stroke="#dc2626" strokeWidth={4} dash={[20, 12]} dashEnabled={tracejado} fillEnabled={false} listening={false} />
    <Rotulo {...posicaoTexto} texto={texto} />
  </>;
}

/** Desenhado em torno da origem; o grupo define posição e rotação. */
export function FormaTexto({ objeto }: { objeto: TextoCroqui }) {
  const largura = Math.max(40, ...objeto.texto.split('\n').map(linha => larguraTexto(linha, objeto.tamanho) + 8));
  const altura = objeto.texto.split('\n').length * objeto.tamanho * 1.2;
  return <Text text={objeto.texto || ' '} x={-largura / 2} y={-altura / 2} width={largura} align="center" lineHeight={1.2}
    fontFamily={FONTE_CROQUI} fontSize={objeto.tamanho} fill={TINTA} stroke="#ffffff" strokeWidth={6} lineJoin="round" fillAfterStrokeEnabled />;
}

export function FormaTrajetoria({ trajetoria }: { trajetoria: TrajetoriaCroqui }) {
  const { pontos, cor } = trajetoria;
  const [anterior, fim] = [pontos[pontos.length - 2], pontos[pontos.length - 1]];
  const lineares = pontos.flatMap(p => [p.x, p.y]);
  return <>
    <Line points={lineares} stroke="#ffffff" strokeWidth={13} tension={0.4} lineCap="round" lineJoin="round" hitStrokeWidth={40} />
    <Line points={lineares} stroke={cor} strokeWidth={7} tension={0.4} dash={[28, 18]} lineJoin="round" listening={false} />
    <Line points={pontaDeSeta(fim, Math.atan2(fim.y - anterior.y, fim.x - anterior.x))} closed fill={cor} stroke="#ffffff" strokeWidth={2} />
  </>;
}

const LINHA_LEGENDA = 44;
const MARGEM_LEGENDA = 20;

/** Quadro da legenda interna, desenhado em torno do canto superior esquerdo. */
export function FormaLegenda({ documento }: { documento: DocumentoCroqui }) {
  const entradas = entradasLegenda(documento).filter(entrada => !entrada.oculto);
  if (!entradas.length) return null;
  const coluna = Math.max(...entradas.map(entrada => larguraTexto(entrada.codigo, 30, true))) + 24;
  const largura = MARGEM_LEGENDA * 2 + Math.max(
    larguraTexto('Legenda', 30, true), ...entradas.map(entrada => coluna + larguraTexto(entrada.descricao, 30)),
  ) + 8;
  const altura = MARGEM_LEGENDA * 2 + (entradas.length + 1) * LINHA_LEGENDA - 10;
  const texto = { fontFamily: FONTE_CROQUI, fontSize: 30, fill: TINTA, wrap: 'none', listening: false } as const;
  return <>
    <Rect width={largura} height={altura} fill="#ffffff" stroke={TINTA} strokeWidth={3} />
    <Text {...texto} x={MARGEM_LEGENDA} y={MARGEM_LEGENDA} text="Legenda" fontStyle="bold" />
    {entradas.map((entrada, i) => {
      const y = MARGEM_LEGENDA + (i + 1) * LINHA_LEGENDA;
      return [
        <Text key={`c-${entrada.objetoId}`} {...texto} x={MARGEM_LEGENDA} y={y} text={entrada.codigo} fontStyle="bold" />,
        <Text key={`d-${entrada.objetoId}`} {...texto} x={MARGEM_LEGENDA + coluna} y={y} text={entrada.descricao} />,
      ];
    })}
  </>;
}
