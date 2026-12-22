import type {
  BalaoCroqui, DocumentoCroqui, EstiloLinhaCroqui, ObjetoCroqui, PontaCroqui, PontoCroqui, TextoCroqui, TrajetoriaCroqui,
} from '@shared/types/croqui.types';
import { estiloResolvido, tracejado } from './estilo';
import { Rotulo } from './formas';
import { LINHA_LEGENDA, MARGEM_LEGENDA, quadroDaLegenda } from './legenda';
import { Circle, Line, Rect, Text } from './konva';
import { FONTE_CROQUI, larguraTexto } from './texto';

const TINTA = '#111827';

function pontaDeSeta(ponta: PontoCroqui, direcao: number, tamanho = 28, abertura = 0.4): number[] {
  const canto = (desvio: number) => [ponta.x - tamanho * Math.cos(direcao + desvio), ponta.y - tamanho * Math.sin(direcao + desvio)];
  return [ponta.x, ponta.y, ...canto(abertura), ...canto(-abertura)];
}

/** Ponta de uma linha; `direcao` aponta para fora do traço. */
function Ponta({ forma, ponto, direcao, estilo, halo, abertura }: {
  forma: PontaCroqui; ponto: PontoCroqui; direcao: number; estilo: Required<EstiloLinhaCroqui>; halo: string; abertura: number;
}) {
  const { cor, espessura } = estilo;
  if (forma === 'seta') {
    return <Line points={pontaDeSeta(ponto, direcao, Math.max(12, 24 + (espessura - 4) * 4), abertura)} closed fill={cor} stroke={halo} strokeWidth={2} />;
  }
  if (forma === 'bola') return <Circle x={ponto.x} y={ponto.y} radius={espessura * 1.5 + 2} fill={cor} stroke={halo} strokeWidth={2} />;
  if (forma === 'nenhuma') return null;
  const meio = 10 + espessura * 2;
  const [dx, dy] = [-Math.sin(direcao) * meio, Math.cos(direcao) * meio];
  const pontos = [ponto.x - dx, ponto.y - dy, ponto.x + dx, ponto.y + dy];
  return <>
    <Line points={pontos} stroke={halo} strokeWidth={espessura + 4} />
    <Line points={pontos} stroke={cor} strokeWidth={espessura} listening={false} />
  </>;
}

/** Medições e linhas: mesmo desenho, com o texto acompanhando a inclinação só nas medições. */
export function FormaMedida({ tipo, inicio, fim, estilo, texto, posicaoTexto }: {
  tipo: 'cota' | 'seta'; inicio: PontoCroqui; fim: PontoCroqui; estilo?: EstiloLinhaCroqui; texto: string; posicaoTexto: PontoCroqui;
}) {
  const aparencia = estiloResolvido(tipo, estilo);
  const { cor, espessura, traco } = aparencia;
  // Sobre o branco, o contorno escuro é que mantém a linha visível.
  const halo = cor === '#f8fafc' ? '#3f3f46' : '#ffffff';
  const pontos = [inicio.x, inicio.y, fim.x, fim.y];
  const direcao = Math.atan2(fim.y - inicio.y, fim.x - inicio.x);
  let rotacao = tipo === 'cota' ? direcao * 180 / Math.PI : 0;
  if (rotacao > 90) rotacao -= 180;
  if (rotacao <= -90) rotacao += 180;
  const comum = { estilo: aparencia, halo, abertura: tipo === 'cota' ? 0.35 : 0.4 };
  return <>
    <Line points={pontos} stroke={halo} strokeWidth={espessura + 5} hitStrokeWidth={40} />
    <Line points={pontos} stroke={cor} strokeWidth={espessura} dash={tracejado(traco, espessura)} dashEnabled={traco !== 'cheio'}
      lineCap={traco === 'cheio' ? 'butt' : 'round'} listening={false} />
    <Ponta {...comum} forma={aparencia.inicio} ponto={inicio} direcao={direcao + Math.PI} />
    <Ponta {...comum} forma={aparencia.fim} ponto={fim} direcao={direcao} />
    <Rotulo {...posicaoTexto} rotacao={rotacao} texto={texto} acima={tipo === 'cota'} />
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

/** Quadro da legenda interna, desenhado em torno do canto superior esquerdo. */
export function FormaLegenda({ documento }: { documento: DocumentoCroqui }) {
  const quadro = quadroDaLegenda(documento);
  if (!quadro) return null;
  const { entradas, coluna, largura, altura } = quadro;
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
