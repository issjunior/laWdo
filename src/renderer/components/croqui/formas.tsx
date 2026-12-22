import type {
  AreaCroqui, DetritosCroqui, FrenagemCroqui, LinhaPinturaCroqui, PinturaCroqui, PontoCroqui, SuperficieCroqui, SulcagemCroqui,
} from '@shared/types/croqui.types';
import { CORES_PISTA, COR_CANTEIRO, type DesenhoPista } from './pista';
import { Line, Rect, Text } from './konva';
import { amostrarEixo, tracadoIrregular } from './vestigios';

// Fonte do sistema: a figura não muda quando o aplicativo está sem rede.
export const FONTE_CROQUI = 'Arial';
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

export function FormaFrenagem({ marca }: { marca: FrenagemCroqui }) {
  return <Line points={amostrarEixo(marca.eixo)} stroke="#0a0a0a" strokeWidth={marca.largura} opacity={0.85} lineCap="round" lineJoin="round" hitStrokeWidth={Math.max(40, marca.largura)} />;
}

export function FormaSulcagem({ sulcagem }: { sulcagem: SulcagemCroqui }) {
  const pontos = tracadoIrregular(sulcagem.pontos, sulcagem.espessura);
  return <>
    <Line points={pontos} stroke="#f5f5f4" strokeWidth={sulcagem.espessura + 6} lineCap="round" lineJoin="round" hitStrokeWidth={Math.max(40, sulcagem.espessura)} />
    <Line points={pontos} stroke="#1c1917" strokeWidth={sulcagem.espessura} lineCap="round" lineJoin="round" listening={false} />
  </>;
}

/** Cantos do fragmento em coordenadas unitárias. */
const CANTOS_FRAGMENTO = [[0.5, -0.05], [0.1, 0.42], [-0.45, 0.2], [-0.25, -0.4], [0.2, -0.2]];

export function FormaDetritos({ detritos }: { detritos: DetritosCroqui }) {
  return <>
    {detritos.fragmentos.map((fragmento, indice) => {
      const radianos = fragmento.rotacao * Math.PI / 180;
      const pontos = CANTOS_FRAGMENTO.flatMap(([x, y]) => [
        fragmento.x + (x * Math.cos(radianos) - y * Math.sin(radianos)) * fragmento.tamanho,
        fragmento.y + (x * Math.sin(radianos) + y * Math.cos(radianos)) * fragmento.tamanho,
      ]);
      return <Line key={indice} points={pontos} closed fill="#1f2937" stroke="#f5f5f4" strokeWidth={2} hitStrokeWidth={24} />;
    })}
  </>;
}

const BRANCO = '#ffffff';
const AMARELO = '#facc15';
const LARGURA_BARRA = 30;
/** Contorno discreto: a tinta branca continua visível quando está fora do asfalto. */
const CONTORNO = { stroke: '#3f3f46', strokeWidth: 2 };

/** Seta pintada no piso, apontando para +x; a direita do sentido é +y. */
function SetaPintada({ comprimento: c, largura: l, direcao }: PinturaCroqui) {
  const haste = l * 0.22;
  const ponta = (x: number, y: number, angulo: number, chave: string) => {
    const tamanho = l * 0.55;
    const canto = (abertura: number) => [x - tamanho * Math.cos(angulo + abertura), y - tamanho * Math.sin(angulo + abertura)];
    return <Line key={chave} closed fill={BRANCO} {...CONTORNO} points={[x + Math.cos(angulo) * tamanho * 0.35, y + Math.sin(angulo) * tamanho * 0.35, ...canto(0.6), ...canto(-0.6)]} />;
  };
  const lados = direcao === 'esquerda' || direcao === 'frente-esquerda' ? -1 : 1;
  const curva = direcao !== 'frente';
  const emFrente = direcao === 'frente' || direcao === 'frente-direita' || direcao === 'frente-esquerda';
  return <>
    <Line points={[-c / 2, 0, emFrente ? c * 0.3 : c * 0.1, 0]} stroke={CONTORNO.stroke} strokeWidth={haste + 4} />
    <Line points={[-c / 2, 0, emFrente ? c * 0.3 : c * 0.1, 0]} stroke={BRANCO} strokeWidth={haste} />
    {emFrente && ponta(c * 0.34, 0, 0, 'frente')}
    {curva && <>
      <Line points={[emFrente ? -c * 0.12 : c * 0.1 - haste / 2, 0, c * 0.1, 0, c * 0.1, lados * l * 0.45]} stroke={BRANCO} strokeWidth={haste} lineJoin="round" />
      {ponta(c * 0.1, lados * l * 0.55, lados * Math.PI / 2, 'curva')}
    </>}
  </>;
}

/** Desenhada em coordenadas locais: x no sentido da via e y atravessando a pista. */
export function FormaPintura({ pintura }: { pintura: PinturaCroqui }) {
  const { forma, comprimento: c, largura: l } = pintura;
  const barras = Math.max(1, Math.floor(l / (LARGURA_BARRA * 2)));
  const passo = l / barras;
  return <>
    <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill="transparent" />
    {forma === 'retencao' && <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill={BRANCO} {...CONTORNO} />}
    {forma === 'faixa-pedestres' && Array.from({ length: barras }, (_, i) => (
      <Rect key={i} x={-c / 2} y={-l / 2 + i * passo + (passo - LARGURA_BARRA) / 2} width={c} height={Math.min(LARGURA_BARRA, passo)} fill={BRANCO} {...CONTORNO} />
    ))}
    {forma === 'seta' && <SetaPintada {...pintura} />}
  </>;
}

/** Polilinha deslocada `d` para o lado, usada na linha dupla. */
function paralela(pontos: PontoCroqui[], d: number): number[] {
  return pontos.flatMap((p, i) => {
    const de = pontos[Math.max(0, i - 1)];
    const ate = pontos[Math.min(pontos.length - 1, i + 1)];
    const modulo = Math.hypot(ate.x - de.x, ate.y - de.y) || 1;
    return [p.x - (ate.y - de.y) / modulo * d, p.y + (ate.x - de.x) / modulo * d];
  });
}

export function FormaLinha({ linha }: { linha: LinhaPinturaCroqui }) {
  const cor = linha.cor === 'amarela' ? AMARELO : BRANCO;
  return <>
    {(linha.estilo === 'dupla' ? [-linha.espessura, linha.espessura] : [0]).map(d => {
      const traco = { points: paralela(linha.pontos, d), dash: [60, 40], dashEnabled: linha.estilo === 'seccionada' };
      return [
        <Line key={`contorno${d}`} {...traco} stroke={CONTORNO.stroke} strokeWidth={linha.espessura + 3} listening={false} />,
        <Line key={d} {...traco} stroke={cor} strokeWidth={linha.espessura} hitStrokeWidth={40} />,
      ];
    })}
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

export function FormaCota({ inicio, fim, texto, posicaoTexto }: { inicio: PontoCroqui; fim: PontoCroqui; texto: string; posicaoTexto: PontoCroqui }) {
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
    <Rotulo {...posicaoTexto} rotacao={rotacao} texto={texto} acima />
  </>;
}
