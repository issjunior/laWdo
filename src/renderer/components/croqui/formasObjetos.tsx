/** Duas rodas vistas de cima, animal e irregularidades do piso. Coordenadas locais, com a frente para +x. */
import type { ReactNode } from 'react';
import type { ElementoCroqui } from '@shared/types/croqui.types';
import { Circle, Ellipse, Line, Rect } from './konva';

const ESCURO = '#111827';
const PNEU = '#1f2937';
const METAL = '#9ca3af';

type Desenho = (elemento: ElementoCroqui) => ReactNode;

const guidao = (x: number, largura: number, espessura: number) => <>
  <Line points={[x - largura * 0.12, -largura / 2, x, 0, x - largura * 0.12, largura / 2]} stroke={ESCURO} strokeWidth={espessura} lineCap="round" lineJoin="round" />
  {[-1, 1].map(lado => <Circle key={lado} x={x - largura * 0.12} y={lado * largura / 2} radius={espessura * 0.9} fill={ESCURO} />)}
</>;

export const motocicleta: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[1, -1].map(lado => <Rect key={lado} x={lado * 0.38 * c - c * 0.13} y={-l * 0.11} width={c * 0.26} height={l * 0.22} fill={PNEU} cornerRadius={l * 0.11} />)}
  {/* Rabeta, banco, tanque e carenagem dianteira. */}
  <Line closed fill={cor} stroke={ESCURO} strokeWidth={3} lineJoin="round"
    points={[-c * 0.34, -l * 0.12, -c * 0.05, -l * 0.2, c * 0.14, -l * 0.3, c * 0.28, -l * 0.18, c * 0.28, l * 0.18, c * 0.14, l * 0.3, -c * 0.05, l * 0.2, -c * 0.34, l * 0.12]} />
  <Ellipse x={-c * 0.13} radiusX={c * 0.15} radiusY={l * 0.13} fill={ESCURO} />
  <Ellipse x={c * 0.1} radiusX={c * 0.11} radiusY={l * 0.21} fill={cor} stroke={ESCURO} strokeWidth={2} />
  {guidao(c * 0.24, l, 5)}
  <Circle x={c * 0.31} radius={l * 0.1} fill="#fde047" stroke={ESCURO} strokeWidth={2} />
</>;

export const bicicleta: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[1, -1].map(lado => <Rect key={lado} x={lado * 0.36 * c - c * 0.17} y={-l * 0.05} width={c * 0.34} height={l * 0.1} fill={PNEU} cornerRadius={l * 0.05} />)}
  <Line points={[-c * 0.36, 0, -c * 0.02, -l * 0.08, c * 0.26, 0, -c * 0.02, l * 0.08, -c * 0.36, 0]} stroke={cor} strokeWidth={5} lineJoin="round" />
  {/* Pedivela e pedais. */}
  <Line points={[0, -l * 0.3, 0, l * 0.3]} stroke={METAL} strokeWidth={5} />
  {[-1, 1].map(lado => <Rect key={lado} x={-c * 0.05} y={lado * l * 0.3 - l * 0.05} width={c * 0.1} height={l * 0.1} fill={ESCURO} />)}
  <Line closed fill={ESCURO} points={[-c * 0.24, -l * 0.14, -c * 0.06, -l * 0.03, -c * 0.06, l * 0.03, -c * 0.24, l * 0.14]} />
  {guidao(c * 0.26, l, 4)}
</>;

export const patinete: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[1, -1].map(lado => <Rect key={lado} x={lado * 0.4 * c - c * 0.09} y={-l * 0.1} width={c * 0.18} height={l * 0.2} fill={PNEU} cornerRadius={l * 0.08} />)}
  <Rect x={-c * 0.34} y={-l * 0.2} width={c * 0.6} height={l * 0.4} fill={cor} stroke={ESCURO} strokeWidth={2} cornerRadius={l * 0.14} />
  {guidao(c * 0.34, l, 4)}
</>;

export const animal: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {([[0.18, -1], [0.18, 1], [-0.22, -1], [-0.22, 1]] as const).map(([x, lado]) => (
    <Line key={`${x}:${lado}`} points={[x * c, lado * l * 0.2, (x + 0.06) * c, lado * l * 0.46]} stroke={cor} strokeWidth={l * 0.14} lineCap="round" />
  ))}
  <Line points={[-c * 0.3, 0, -c * 0.4, -l * 0.08, -c * 0.49, l * 0.12]} stroke={cor} strokeWidth={l * 0.1} lineCap="round" tension={0.5} />
  <Ellipse x={-c * 0.04} radiusX={c * 0.3} radiusY={l * 0.3} fill={cor} stroke={ESCURO} strokeWidth={3} />
  {[-1, 1].map(lado => <Line key={lado} closed fill={ESCURO} points={[c * 0.3, lado * l * 0.16, c * 0.27, lado * l * 0.36, c * 0.37, lado * l * 0.2]} />)}
  <Ellipse x={c * 0.34} radiusX={c * 0.14} radiusY={l * 0.22} fill={cor} stroke={ESCURO} strokeWidth={3} />
  <Circle x={c * 0.47} radius={l * 0.06} fill={ESCURO} />
</>;

/** Contorno irregular e fixo, em fração do tamanho; o mesmo desenho sai sempre igual. */
const CONTORNO_MANCHA = [0.5, 0.36, 0.47, 0.3, 0.44, 0.48, 0.34, 0.42, 0.5, 0.33, 0.46, 0.4];
const contorno = (comprimento: number, largura: number, escala = 1) => CONTORNO_MANCHA.flatMap((raio, i) => {
  const angulo = i * Math.PI * 2 / CONTORNO_MANCHA.length;
  return [Math.cos(angulo) * raio * comprimento * escala, Math.sin(angulo) * raio * largura * escala];
});

const gotas = (lista: [number, number, number][], c: number, l: number, cor: string) => lista.map(([x, y, raio]) => (
  <Circle key={`${x}:${y}`} x={x * c} y={y * l} radius={raio * Math.min(c, l)} fill={cor} />
));

export const manchaOleo: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Line closed tension={0.35} points={contorno(c, l, 0.92)} fill={cor} opacity={0.85} />
  <Ellipse x={-c * 0.1} y={-l * 0.1} radiusX={c * 0.14} radiusY={l * 0.08} rotation={-20} fill="#ffffff" opacity={0.25} />
  {gotas([[0.44, 0.34, 0.05], [-0.42, 0.38, 0.035], [0.4, -0.4, 0.03]], c, l, cor)}
</>;

export const manchaSangue: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Line closed tension={0.2} points={contorno(c, l, 0.72)} fill={cor} />
  {gotas([[0.4, -0.22, 0.07], [0.46, 0.14, 0.04], [0.3, 0.38, 0.055], [-0.14, 0.44, 0.04], [-0.42, 0.2, 0.06], [-0.44, -0.24, 0.035], [-0.18, -0.43, 0.05], [0.16, -0.44, 0.03]], c, l, cor)}
</>;

export const buraco: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Line closed points={contorno(c, l)} fill="#a8a29e" stroke="#57534e" strokeWidth={3} lineJoin="round" />
  <Line closed points={contorno(c, l, 0.68)} fill={cor} />
</>;

export const cone: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill="#c2410c" stroke={ESCURO} strokeWidth={2} cornerRadius={4} />
  <Ellipse radiusX={c * 0.38} radiusY={l * 0.38} fill={cor} />
  <Ellipse radiusX={c * 0.24} radiusY={l * 0.24} fill="#ffffff" />
  <Ellipse radiusX={c * 0.12} radiusY={l * 0.12} fill={cor} />
</>;

/** Atravessa a pista no eixo y, com faixas alternadas. */
export const lombada: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const faixas = Math.max(1, Math.round(l / 50));
  const passo = l / faixas;
  return <>
    <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill={cor} stroke={ESCURO} strokeWidth={3} />
    {Array.from({ length: faixas }, (_, i) => (
      <Rect key={i} x={-c / 2} y={-l / 2 + i * passo} width={c} height={passo / 2} fill={ESCURO} />
    ))}
  </>;
};
