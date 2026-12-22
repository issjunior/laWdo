import type { AreaCroqui, ElementoCroqui, PontoCroqui, SuperficieCroqui } from '@shared/types/croqui.types';
import { RECUO_RODA } from './geometria';
import { CORES_PISTA, COR_CANTEIRO, type DesenhoPista } from './pista';
import { Circle, Line, Rect, Text } from './konva';

// Fonte do sistema: a figura não muda quando o aplicativo está sem rede.
const FONTE_CROQUI = 'Arial';
const TAMANHO_TEXTO = 36;

const APARENCIA_AREA: Record<SuperficieCroqui, { fill: string; stroke?: string; strokeWidth?: number }> = {
  asfalto: { fill: CORES_PISTA.asfalto.pista },
  terra: { fill: CORES_PISTA.terra.pista },
  calcada: { fill: '#d4d4d8', stroke: '#71717a', strokeWidth: 4 },
  vegetacao: { fill: COR_CANTEIRO, stroke: '#4d7c0f', strokeWidth: 4 },
};

export function FormaPista({ desenho }: { desenho: DesenhoPista }) {
  return <>
    {/* O contorno na mesma cor cobre a fresta entre polígonos vizinhos. */}
    {desenho.preenchimentos.map((item, indice) => <Line key={`p-${indice}`} points={item.pontos} closed fill={item.cor} stroke={item.cor} strokeWidth={1.5} lineJoin="round" />)}
    {desenho.linhas.map((linha, indice) => (
      <Line key={`l-${indice}`} points={linha.pontos} stroke={linha.cor} strokeWidth={linha.largura} dash={linha.tracejado} dashEnabled={Boolean(linha.tracejado)} listening={false} />
    ))}
  </>;
}

export function FormaArea({ area }: { area: AreaCroqui }) {
  return <Line points={area.pontos.flatMap(p => [p.x, p.y])} closed {...APARENCIA_AREA[area.superficie]} />;
}

/** Desenhado em coordenadas locais, com a frente voltada para +x. */
export function FormaElemento({ elemento }: { elemento: ElementoCroqui }) {
  const { comprimento: c, largura: l, cor } = elemento;
  if (elemento.tipo === 'poste') {
    return <>
      <Circle radius={c / 2} fill={cor} stroke="#111827" strokeWidth={4} />
      <Circle radius={c / 6} fill="#111827" />
    </>;
  }
  const roda = { width: c * 0.2, height: l * 0.16, fill: '#111827', cornerRadius: 4 };
  return <>
    {[1, -1].flatMap(frente => [1, -1].map(lado => <Rect key={`${frente}${lado}`} {...roda}
      x={frente * RECUO_RODA * c - roda.width / 2} y={lado * l / 2 - roda.height / 2} />))}
    <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill={cor} stroke="#111827" strokeWidth={3} cornerRadius={l * 0.24} />
    <Line closed fill="#1e293b" points={[c * 0.08, -l * 0.36, c * 0.21, -l * 0.4, c * 0.21, l * 0.4, c * 0.08, l * 0.36]} />
    <Line closed fill="#1e293b" points={[-c * 0.27, -l * 0.34, -c * 0.36, -l * 0.38, -c * 0.36, l * 0.38, -c * 0.27, l * 0.34]} />
    <Line points={[c * 0.46, -l * 0.32, c * 0.46, -l * 0.12]} stroke="#fde047" strokeWidth={6} />
    <Line points={[c * 0.46, l * 0.12, c * 0.46, l * 0.32]} stroke="#fde047" strokeWidth={6} />
  </>;
}

/** Texto centrado no ponto, com contorno branco para continuar legível sobre a pista. */
export function Rotulo({ x, y, texto, rotacao = 0, acima = false }: PontoCroqui & { texto: string; rotacao?: number; acima?: boolean }) {
  if (!texto) return null;
  return <Text x={x} y={y} rotation={rotacao} text={texto} width={900} offsetX={450}
    offsetY={acima ? TAMANHO_TEXTO + 10 : TAMANHO_TEXTO / 2} align="center" wrap="none" listening={false}
    fontFamily={FONTE_CROQUI} fontSize={TAMANHO_TEXTO} fontStyle="bold" fill="#111827"
    stroke="#ffffff" strokeWidth={8} lineJoin="round" fillAfterStrokeEnabled />;
}

function seta(ponta: PontoCroqui, direcao: number): number[] {
  const canto = (abertura: number) => [ponta.x + 24 * Math.cos(direcao + abertura), ponta.y + 24 * Math.sin(direcao + abertura)];
  return [ponta.x, ponta.y, ...canto(0.35), ...canto(-0.35)];
}

export function FormaCota({ inicio, fim, texto }: { inicio: PontoCroqui; fim: PontoCroqui; texto: string }) {
  const direcao = Math.atan2(fim.y - inicio.y, fim.x - inicio.x);
  let rotacao = direcao * 180 / Math.PI;
  if (rotacao > 90) rotacao -= 180;
  if (rotacao <= -90) rotacao += 180;
  const pontos = [inicio.x, inicio.y, fim.x, fim.y];
  return <>
    <Line points={pontos} stroke="#ffffff" strokeWidth={9} hitStrokeWidth={40} />
    <Line points={pontos} stroke="#111827" strokeWidth={4} listening={false} />
    <Line points={seta(inicio, direcao)} closed fill="#111827" listening={false} />
    <Line points={seta(fim, direcao + Math.PI)} closed fill="#111827" listening={false} />
    <Rotulo x={(inicio.x + fim.x) / 2} y={(inicio.y + fim.y) / 2} rotacao={rotacao} texto={texto} acima />
  </>;
}
