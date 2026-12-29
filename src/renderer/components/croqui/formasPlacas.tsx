/** Placas de sinalização, sempre de frente. */
import type { ReactNode } from 'react';
import type { ElementoCroqui } from '@shared/types/croqui.types';
import { FONTE_CROQUI } from './texto';
import { Circle, Ellipse, Group, Line, Rect, Text } from './konva';

const ESCURO = '#111827';
const VERMELHO = '#dc2626';
const BRANCO = '#ffffff';

type Desenho = (elemento: ElementoCroqui) => ReactNode;

/** Texto centrado dentro de uma placa. */
const legendaPlaca = (texto: string, { comprimento: c, largura: l }: ElementoCroqui, tamanho: number, cor: string, deslocamento = 0) => (
  <Text text={texto} x={-c / 2} y={deslocamento * l - l * tamanho / 2} width={c} align="center" wrap="none"
    fontFamily={FONTE_CROQUI} fontStyle="bold" fontSize={l * tamanho} fill={cor} />
);

export const placaParada: Desenho = elemento => {
  const { comprimento: c, largura: l, cor } = elemento;
  const pontos = Array.from({ length: 8 }, (_, i) => {
    const angulo = (i + 0.5) * Math.PI / 4;
    return [Math.cos(angulo) * c * 0.54, Math.sin(angulo) * l * 0.54];
  }).flat();
  return <>
    <Line closed points={pontos} fill={cor} stroke={BRANCO} strokeWidth={4} />
    {legendaPlaca('PARE', elemento, 0.28, BRANCO)}
  </>;
};

export const placaPreferencia: Desenho = ({ comprimento: c, largura: l, cor }) => (
  <Line closed points={[-c / 2, -l * 0.4, c / 2, -l * 0.4, 0, l / 2]} fill={BRANCO} stroke={cor} strokeWidth={Math.max(6, c * 0.1)} lineJoin="round" />
);

const circuloPlaca = ({ comprimento: c, largura: l, cor }: ElementoCroqui) => (
  <Ellipse radiusX={c * 0.46} radiusY={l * 0.46} fill={BRANCO} stroke={cor} strokeWidth={Math.max(6, c * 0.1)} />
);

const tarja = ({ comprimento: c, largura: l }: ElementoCroqui) => (
  <Line points={[-c * 0.3, -l * 0.3, c * 0.3, l * 0.3]} stroke={VERMELHO} strokeWidth={c * 0.09} />
);

export const placaVelocidade: Desenho = elemento => <>
  {circuloPlaca(elemento)}
  {legendaPlaca(elemento.valor ?? '', elemento, 0.36, ESCURO, -0.06)}
  {legendaPlaca('km/h', elemento, 0.16, ESCURO, 0.2)}
</>;

export const placaProibido: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {circuloPlaca(elemento)}
    <Line points={[0, l * 0.22, 0, -l * 0.1]} stroke={ESCURO} strokeWidth={c * 0.1} />
    <Line closed points={[0, -l * 0.3, c * 0.14, -l * 0.08, -c * 0.14, -l * 0.08]} fill={ESCURO} />
    {tarja(elemento)}
  </>;
};

export const placaProibidoUltrapassar: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {circuloPlaca(elemento)}
    {[-0.17, 0.17].map(x => <Group key={x} x={x * c}>
      <Line closed points={[-c * 0.11, -l * 0.04, -c * 0.08, -l * 0.14, c * 0.08, -l * 0.14, c * 0.11, -l * 0.04]} fill={BRANCO} stroke={ESCURO} strokeWidth={c * 0.02} lineJoin="round" />
      <Rect x={-c * 0.15} y={-l * 0.04} width={c * 0.3} height={l * 0.12} fill={ESCURO} cornerRadius={c * 0.02} />
      {[-0.12, 0.07].map(roda => <Rect key={roda} x={roda * c} y={l * 0.08} width={c * 0.05} height={l * 0.05} fill={ESCURO} />)}
    </Group>)}
    {tarja(elemento)}
  </>;
};

export const placaProibidoEstacionar: Desenho = elemento => <>
  {circuloPlaca(elemento)}
  {legendaPlaca('E', elemento, 0.62, ESCURO, 0.03)}
  {tarja(elemento)}
</>;

/** Aponta para a frente; a rotação do objeto dá o sentido desejado. */
export const placaObrigatorio: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {circuloPlaca(elemento)}
    <Line points={[0, l * 0.32, 0, -l * 0.18]} stroke={ESCURO} strokeWidth={c * 0.09} />
    <Line closed points={[0, -l * 0.36, c * 0.12, -l * 0.14, -c * 0.12, -l * 0.14]} fill={ESCURO} />
  </>;
};

/** Fundo das placas de advertência. */
const losango = ({ comprimento: c, largura: l, cor }: ElementoCroqui) => <>
  <Line closed points={[0, -l / 2, c / 2, 0, 0, l / 2, -c / 2, 0]} fill={cor} stroke={cor} strokeWidth={2} lineJoin="round" />
  <Line closed points={[0, -l * 0.45, c * 0.45, 0, 0, l * 0.45, -c * 0.45, 0]} stroke={ESCURO} strokeWidth={Math.max(2, c * 0.03)} lineJoin="round" />
</>;

export const placaCurva: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {losango(elemento)}
    <Line points={[-c * 0.13, l * 0.24, -c * 0.13, l * 0.04, -c * 0.07, -l * 0.07, c * 0.08, -l * 0.14]} tension={0.3} stroke={ESCURO} strokeWidth={c * 0.08} />
    <Line closed points={[c * 0.22, -l * 0.19, c * 0.03, -l * 0.23, c * 0.11, -l * 0.03]} fill={ESCURO} />
  </>;
};

export const placaLombada: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {losango(elemento)}
    <Line closed tension={0} fill={ESCURO} points={[
      [-0.3, 0.12], [-0.3, 0.06], [-0.2, 0.05], [-0.12, -0.03], [-0.05, -0.09], [0.05, -0.09], [0.12, -0.03], [0.2, 0.05], [0.3, 0.06], [0.3, 0.12],
    ].flatMap(([x, y]) => [x * c, y * l])} />
  </>;
};

export const placaPedestres: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  const membro = (chave: string, pontos: number[], espessura = 0.05) => (
    <Line key={chave} points={pontos.map((valor, i) => valor * (i % 2 ? l : c))} stroke={ESCURO} strokeWidth={c * espessura} lineCap="round" lineJoin="round" />
  );
  return <>
    {losango(elemento)}
    {[-0.24, -0.16, 0.16, 0.24].map(x => <Line key={x} points={[x * c, l * 0.02, x * c * 1.2, l * 0.2]} stroke={ESCURO} strokeWidth={c * 0.035} />)}
    <Circle y={-l * 0.29} radius={Math.min(c, l) * 0.05} fill={ESCURO} />
    {membro('tronco', [0, -0.17, 0, 0.02], 0.1)}
    {membro('bracos', [-0.16, -0.08, 0, -0.18, 0.16, -0.08])}
    {membro('perna-e', [0, 0.02, -0.08, 0.27], 0.06)}
    {membro('perna-d', [0, 0.02, 0.09, 0.27], 0.06)}
  </>;
};
