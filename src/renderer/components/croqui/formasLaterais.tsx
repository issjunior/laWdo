/**
 * Veículos tombados, vistos de lado: x segue o comprimento e a largura do objeto é a altura do perfil,
 * com as rodas para +y. A inversão para o outro lado é feita por quem desenha.
 */
import type { ReactNode } from 'react';
import type { ElementoCroqui, TipoElementoCroqui } from '@shared/types/croqui.types';
import { RECUOS_RODAS } from './geometria';
import { Circle, Line, Rect } from './konva';

const ESCURO = '#111827';
const PNEU = '#1f2937';
const VIDRO = '#1e293b';
const METAL = '#9ca3af';
const BAU = '#e5e7eb';

type Desenho = (elemento: ElementoCroqui) => ReactNode;

const recuos = (tipo: TipoElementoCroqui) => RECUOS_RODAS[tipo] ?? { dianteira: 0.32, traseira: 0.32 };

function rodas({ tipo, comprimento: c, largura: l }: ElementoCroqui, extras: number[] = []) {
  const { dianteira, traseira } = recuos(tipo);
  const raio = Math.min(l * 0.2, c * 0.09);
  return [dianteira, -traseira, ...extras].map(posicao => [
    <Circle key={`p${posicao}`} x={posicao * c} y={l * 0.3} radius={raio} fill={PNEU} />,
    <Circle key={`c${posicao}`} x={posicao * c} y={l * 0.3} radius={raio * 0.45} fill={METAL} />,
  ]);
}

const chapa = (cor: string, pontos: number[]) => <Line closed points={pontos} fill={cor} stroke={ESCURO} strokeWidth={3} lineJoin="round" />;
const vidro = (pontos: number[]) => <Line closed points={pontos} fill={VIDRO} />;
const farol = (x: number, y: number, raio: number) => <Circle x={x} y={y} radius={raio} fill="#fde047" stroke={ESCURO} strokeWidth={1} />;

const automovel: Desenho = elemento => {
  const { comprimento: c, largura: l, cor } = elemento;
  return <>
    {chapa(cor, [-c * 0.3, -l * 0.06, -c * 0.18, -l * 0.48, c * 0.08, -l * 0.48, c * 0.24, -l * 0.06])}
    {chapa(cor, [-c / 2, l * 0.3, -c / 2, -l * 0.02, -c * 0.44, -l * 0.08, c * 0.26, -l * 0.08, c * 0.48, l * 0.04, c / 2, l * 0.3])}
    {vidro([-c * 0.25, -l * 0.09, -c * 0.16, -l * 0.41, -c * 0.05, -l * 0.41, -c * 0.05, -l * 0.09])}
    {vidro([-c * 0.01, -l * 0.09, -c * 0.01, -l * 0.41, c * 0.07, -l * 0.41, c * 0.19, -l * 0.09])}
    {farol(c * 0.46, l * 0.1, l * 0.05)}
    {rodas(elemento)}
  </>;
};

const caminhonete: Desenho = elemento => {
  const { comprimento: c, largura: l, cor } = elemento;
  return <>
    {chapa(cor, [-c * 0.08, -l * 0.08, -c * 0.05, -l * 0.48, c * 0.14, -l * 0.48, c * 0.27, -l * 0.08])}
    {chapa(cor, [-c / 2, l * 0.28, -c / 2, -l * 0.14, -c * 0.1, -l * 0.14, -c * 0.1, -l * 0.08, c * 0.46, -l * 0.06, c / 2, l * 0.28])}
    {vidro([-c * 0.03, -l * 0.12, -c * 0.02, -l * 0.41, c * 0.12, -l * 0.41, c * 0.22, -l * 0.12])}
    <Line points={[-c * 0.47, -l * 0.04, -c * 0.12, -l * 0.04]} stroke={ESCURO} strokeWidth={3} />
    {farol(c * 0.46, l * 0.08, l * 0.05)}
    {rodas(elemento)}
  </>;
};

const van: Desenho = elemento => {
  const { comprimento: c, largura: l, cor } = elemento;
  return <>
    {chapa(cor, [-c / 2, l * 0.3, -c / 2, -l * 0.46, c * 0.26, -l * 0.46, c * 0.42, -l * 0.06, c / 2, l * 0.02, c / 2, l * 0.3])}
    {vidro([c * 0.18, -l * 0.38, c * 0.25, -l * 0.38, c * 0.37, -l * 0.08, c * 0.18, -l * 0.08])}
    {[-0.42, -0.21, 0].map(x => <Rect key={x} x={x * c} y={-l * 0.38} width={c * 0.15} height={l * 0.28} fill={VIDRO} />)}
    {farol(c * 0.46, l * 0.1, l * 0.04)}
    {rodas(elemento)}
  </>;
};

const onibus: Desenho = elemento => {
  const { comprimento: c, largura: l, cor } = elemento;
  return <>
    <Rect x={-c / 2} y={-l / 2} width={c} height={l * 0.8} fill={cor} stroke={ESCURO} strokeWidth={3} cornerRadius={l * 0.1} />
    {Array.from({ length: 7 }, (_, i) => <Rect key={i} x={-c * 0.45 + i * c * 0.12} y={-l * 0.38} width={c * 0.09} height={l * 0.32} fill={VIDRO} />)}
    <Rect x={c * 0.4} y={-l * 0.4} width={c * 0.08} height={l * 0.4} fill={VIDRO} />
    {farol(c * 0.47, l * 0.14, l * 0.04)}
    {rodas(elemento)}
  </>;
};

const cabine = (cor: string, c: number, l: number, inicio: number) => <>
  {chapa(cor, [inicio * c, l * 0.26, inicio * c, -l * 0.4, c * 0.44, -l * 0.4, c / 2, -l * 0.04, c / 2, l * 0.26])}
  {vidro([(inicio + 0.05) * c, -l * 0.32, c * 0.42, -l * 0.32, c * 0.47, -l * 0.04, (inicio + 0.05) * c, -l * 0.04])}
</>;

const caminhao: Desenho = elemento => {
  const { comprimento: c, largura: l, cor } = elemento;
  return <>
    <Line points={[-c * 0.48, l * 0.22, c * 0.3, l * 0.22]} stroke={ESCURO} strokeWidth={l * 0.1} />
    <Rect x={-c / 2} y={-l / 2} width={c * 0.71} height={l * 0.68} fill={BAU} stroke={ESCURO} strokeWidth={3} />
    {cabine(cor, c, l, 0.24)}
    {rodas(elemento, [-0.18])}
  </>;
};

const carreta: Desenho = elemento => {
  const { comprimento: c, largura: l, cor } = elemento;
  return <>
    <Line points={[c * 0.18, l * 0.22, c * 0.42, l * 0.22]} stroke={ESCURO} strokeWidth={l * 0.1} />
    <Rect x={-c / 2} y={-l / 2} width={c * 0.8} height={l * 0.68} fill={BAU} stroke={ESCURO} strokeWidth={3} />
    {cabine(cor, c, l, 0.34)}
    {rodas(elemento, [0.26, 0.2, -0.28, -0.44])}
  </>;
};

const tubo = (pontos: number[], cor: string, espessura: number) => (
  <Line points={pontos} stroke={cor} strokeWidth={espessura} lineCap="round" lineJoin="round" />
);

const motocicleta: Desenho = ({ tipo, comprimento: c, largura: l, cor }) => {
  const { dianteira, traseira } = recuos(tipo);
  const raio = Math.min(l * 0.3, c * 0.17);
  const [frente, atras, eixo] = [dianteira * c, -traseira * c, l * 0.2];
  return <>
    {[frente, atras].map(x => [
      <Circle key={`p${x}`} x={x} y={eixo} radius={raio} stroke={PNEU} strokeWidth={raio * 0.4} />,
      <Circle key={`c${x}`} x={x} y={eixo} radius={raio * 0.22} fill={METAL} />,
    ])}
    {tubo([atras, eixo, -c * 0.08, l * 0.18], ESCURO, l * 0.07)}
    {tubo([c * 0.16, l * 0.34, atras - c * 0.06, l * 0.3], METAL, l * 0.07)}
    <Rect x={-c * 0.09} y={l * 0.02} width={c * 0.22} height={l * 0.24} fill={METAL} stroke={ESCURO} strokeWidth={3} cornerRadius={l * 0.06} />
    {chapa(cor, [-c * 0.44, -l * 0.12, -c * 0.1, -l * 0.08, c * 0.02, -l * 0.26, c * 0.18, -l * 0.2, c * 0.22, -l * 0.04, -c * 0.02, l * 0.06, -c * 0.3, -l * 0.02])}
    {tubo([-c * 0.32, -l * 0.14, -c * 0.04, -l * 0.11], ESCURO, l * 0.11)}
    {tubo([frente, eixo, c * 0.2, -l * 0.28, c * 0.15, -l * 0.44, c * 0.08, -l * 0.44], ESCURO, l * 0.07)}
    {farol(c * 0.25, -l * 0.2, l * 0.08)}
  </>;
};

const bicicleta: Desenho = ({ tipo, comprimento: c, largura: l, cor }) => {
  const { dianteira, traseira } = recuos(tipo);
  const raio = Math.min(l * 0.3, c * 0.2);
  const [frente, atras, eixo] = [dianteira * c, -traseira * c, l * 0.2];
  const [selim, direcao, pedal] = [[-c * 0.12, -l * 0.24], [c * 0.2, -l * 0.24], [-c * 0.02, l * 0.22]];
  return <>
    {[frente, atras].map(x => [
      ...[0, 1, 2, 3].map(i => {
        const angulo = i * Math.PI / 4;
        const [dx, dy] = [Math.cos(angulo) * raio, Math.sin(angulo) * raio];
        return <Line key={`r${x}:${i}`} points={[x - dx, eixo - dy, x + dx, eixo + dy]} stroke={METAL} strokeWidth={1.5} />;
      }),
      <Circle key={`p${x}`} x={x} y={eixo} radius={raio} stroke={PNEU} strokeWidth={4} />,
    ])}
    {tubo([atras, eixo, ...pedal, ...selim, atras, eixo], cor, 5)}
    {tubo([...pedal, ...direcao, ...selim], cor, 5)}
    {tubo([frente, eixo, ...direcao, c * 0.18, -l * 0.42], cor, 5)}
    {tubo([c * 0.1, -l * 0.42, c * 0.24, -l * 0.42], ESCURO, 5)}
    {tubo([...selim, -c * 0.13, -l * 0.34], ESCURO, 4)}
    {tubo([-c * 0.2, -l * 0.35, -c * 0.06, -l * 0.35], ESCURO, 6)}
    <Circle x={pedal[0]} y={pedal[1]} radius={raio * 0.28} stroke={ESCURO} strokeWidth={3} />
    {tubo([pedal[0] - c * 0.04, pedal[1] + raio * 0.45, pedal[0] + c * 0.04, pedal[1] + raio * 0.45], ESCURO, 4)}
  </>;
};

const patinete: Desenho = elemento => {
  const { tipo, comprimento: c, largura: l, cor } = elemento;
  const { dianteira, traseira } = recuos(tipo);
  return <>
    {tubo([-traseira * c, l * 0.3, c * 0.24, l * 0.32], cor, l * 0.09)}
    {tubo([dianteira * c, l * 0.3, c * 0.26, -l * 0.42], cor, 6)}
    {tubo([c * 0.14, -l * 0.44, c * 0.34, -l * 0.44], ESCURO, 6)}
    {rodas(elemento)}
  </>;
};

const viatura: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {automovel(elemento)}
    <Rect x={-c * 0.44} y={l * 0.04} width={c * 0.86} height={l * 0.08} fill="#1d4ed8" />
    {['#dc2626', '#2563eb'].map((cor, i) => <Rect key={cor} x={-c * 0.1 + i * c * 0.05} y={-l * 0.54} width={c * 0.05} height={l * 0.07} fill={cor} stroke={ESCURO} strokeWidth={1} />)}
  </>;
};

const ambulancia: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {van(elemento)}
    <Rect x={-c * 0.48} y={l * 0.06} width={c * 0.9} height={l * 0.08} fill="#dc2626" />
    <Rect x={c * 0.12} y={-l * 0.53} width={c * 0.1} height={l * 0.07} fill="#dc2626" stroke={ESCURO} strokeWidth={1} />
  </>;
};

export const DESENHOS_LATERAIS: Partial<Record<TipoElementoCroqui, Desenho>> = {
  automovel, caminhonete, van, onibus, caminhao, carreta, motocicleta, bicicleta, patinete,
  viatura, ambulancia,
};
