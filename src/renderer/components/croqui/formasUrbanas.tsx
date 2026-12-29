/** Mobiliário urbano. Palmeira, hidrante, lixeira e ponto de ônibus são vistos de frente, com o pé na borda inferior. */
import type { ReactNode } from 'react';
import type { ElementoCroqui } from '@shared/types/croqui.types';
import { Circle, Ellipse, Line, Rect } from './konva';

const ESCURO = '#111827';

type Desenho = (elemento: ElementoCroqui) => ReactNode;

/** Folhas de um lado da palmeira, em frações da figura, do broto à ponta. */
const FOLHAS = [
  [0, -0.24, 0.2, -0.46, 0.4, -0.42], [0, -0.24, 0.28, -0.36, 0.49, -0.24], [0, -0.24, 0.24, -0.24, 0.42, -0.04], [0, -0.24, 0.12, -0.18, 0.22, 0.06],
];

export const palmeira: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const traco = Math.min(c, l) * 0.07;
  return <>
    <Line points={[c * 0.03, l * 0.48, -c * 0.03, l * 0.15, 0, -l * 0.24]} tension={0.4} stroke="#4a2f1a" strokeWidth={traco * 1.5} />
    <Line points={[c * 0.03, l * 0.48, -c * 0.03, l * 0.15, 0, -l * 0.24]} tension={0.4} stroke="#a27b4f" strokeWidth={traco} />
    {['#23491a', cor].map((tom, camada) => [-1, 1].map(lado => FOLHAS.map((folha, i) => (
      <Line key={`${camada}${lado}${i}`} points={folha.map((valor, j) => j % 2 ? valor * l : lado * valor * c)} tension={0.5} lineCap="round"
        stroke={tom} strokeWidth={camada ? traco * 0.75 : traco * 1.25} />
    ))))}
    <Line points={[0, -l * 0.24, 0, -l * 0.46]} lineCap="round" stroke={cor} strokeWidth={traco} />
    {[-1, 1].map(lado => <Circle key={lado} x={lado * c * 0.05} y={-l * 0.2} radius={traco * 0.6} fill="#7a5230" />)}
  </>;
};

/** Barreira do tipo New Jersey vista de cima: base larga e topo estreito, em módulos. */
export const barreira: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const modulos = Math.max(1, Math.round(c / 100));
  return <>
    <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill={cor} stroke="#3f3f46" strokeWidth={3} />
    <Rect x={-c / 2} y={-l * 0.18} width={c} height={l * 0.36} fill="#f4f4f5" stroke="#71717a" strokeWidth={2} />
    {Array.from({ length: modulos - 1 }, (_, i) => -c / 2 + (i + 1) * c / modulos).map(x => (
      <Line key={x} points={[x, -l / 2, x, l / 2]} stroke="#3f3f46" strokeWidth={3} />
    ))}
  </>;
};

export const hidrante: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const traco = Math.max(1.5, c * 0.04);
  const peca = { fill: cor, stroke: ESCURO, strokeWidth: traco };
  return <>
    <Rect x={-c * 0.48} y={-l * 0.12} width={c * 0.96} height={l * 0.2} cornerRadius={c * 0.04} {...peca} />
    <Rect x={-c * 0.28} y={-l * 0.28} width={c * 0.56} height={l * 0.68} {...peca} />
    <Rect x={-c * 0.4} y={l * 0.38} width={c * 0.8} height={l * 0.12} {...peca} />
    <Ellipse y={-l * 0.3} radiusX={c * 0.34} radiusY={l * 0.12} {...peca} />
    <Rect x={-c * 0.1} y={-l * 0.5} width={c * 0.2} height={l * 0.1} {...peca} />
    <Circle y={-l * 0.02} radius={Math.min(c * 0.19, l * 0.13)} fill="#fca5a5" stroke={ESCURO} strokeWidth={traco} />
  </>;
};

/** Grelha junto à guia, vista de cima. */
export const bocaDeLobo: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const barras = Math.max(3, Math.round(c / 16));
  return <>
    <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill="#a1a1aa" stroke="#3f3f46" strokeWidth={3} />
    {Array.from({ length: barras }, (_, i) => (
      <Rect key={i} x={-c * 0.44 + i * c * 0.88 / barras + c * 0.44 / barras * 0.4} y={-l * 0.36} width={c * 0.88 / barras * 0.6} height={l * 0.72} fill={cor} />
    ))}
  </>;
};

export const lixeira: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const traco = Math.max(1.5, c * 0.04);
  return <>
    <Line closed points={[-c * 0.4, -l * 0.3, c * 0.4, -l * 0.3, c * 0.3, l / 2, -c * 0.3, l / 2]} fill={cor} stroke={ESCURO} strokeWidth={traco} lineJoin="round" />
    {[-0.17, 0, 0.17].map(x => <Line key={x} points={[x * c, -l * 0.16, x * c * 0.8, l * 0.38]} stroke={ESCURO} strokeWidth={traco} opacity={0.5} />)}
    <Rect x={-c * 0.48} y={-l * 0.42} width={c * 0.96} height={l * 0.13} cornerRadius={c * 0.04} fill={cor} stroke={ESCURO} strokeWidth={traco} />
    <Rect x={-c * 0.15} y={-l * 0.5} width={c * 0.3} height={l * 0.08} fill={ESCURO} />
  </>;
};

/** Abrigo com cobertura, banco e a placa de parada ao lado. */
export const pontoOnibus: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const traco = Math.max(2, l * 0.03);
  return <>
    <Rect x={-c * 0.42} y={-l * 0.3} width={c * 0.6} height={l * 0.62} fill="#bfdbfe" opacity={0.6} />
    {[-0.44, 0.17].map(x => <Rect key={x} x={x * c} y={-l * 0.34} width={c * 0.03} height={l * 0.84} fill="#4b5563" />)}
    <Rect x={-c / 2} y={-l * 0.44} width={c * 0.76} height={l * 0.12} fill={cor} stroke={ESCURO} strokeWidth={traco} cornerRadius={l * 0.03} />
    <Rect x={-c * 0.38} y={l * 0.14} width={c * 0.5} height={l * 0.08} fill="#92400e" stroke={ESCURO} strokeWidth={traco * 0.6} />
    {[-0.32, 0.04].map(x => <Rect key={x} x={x * c} y={l * 0.22} width={c * 0.02} height={l * 0.28} fill={ESCURO} />)}
    <Rect x={c * 0.385} y={-l * 0.2} width={c * 0.02} height={l * 0.7} fill="#4b5563" />
    <Rect x={c * 0.3} y={-l / 2} width={c * 0.19} height={l * 0.34} fill={cor} stroke={ESCURO} strokeWidth={traco} cornerRadius={l * 0.03} />
    {/* Ônibus de frente, como no símbolo da placa. */}
    <Rect x={c * 0.345} y={-l * 0.43} width={c * 0.1} height={l * 0.18} fill="#ffffff" cornerRadius={l * 0.02} />
    <Rect x={c * 0.36} y={-l * 0.405} width={c * 0.07} height={l * 0.075} fill={cor} />
  </>;
};
