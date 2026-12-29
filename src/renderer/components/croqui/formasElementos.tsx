import type { ReactNode } from 'react';
import type { ElementoCroqui, TipoElementoCroqui } from '@shared/types/croqui.types';
import { FONTE_CROQUI } from './texto';
import { DESENHOS_LATERAIS } from './formasLaterais';
import { animal, bicicleta, buraco, cone, lombada, manchaOleo, manchaSangue, motocicleta, patinete } from './formasObjetos';
import {
  placaCurva, placaLombada, placaObrigatorio, placaParada, placaPedestres, placaPreferencia, placaProibido, placaProibidoEstacionar,
  placaProibidoUltrapassar, placaVelocidade,
} from './formasPlacas';
import { barreira, bocaDeLobo, hidrante, lixeira, palmeira, pontoOnibus } from './formasUrbanas';
import { RECUOS_RODAS } from './geometria';
import { Circle, Ellipse, Group, Line, Rect, Text } from './konva';

const ESCURO = '#111827';
const VIDRO = '#1e293b';
const BRANCO = '#ffffff';

type Desenho = (elemento: ElementoCroqui) => ReactNode;

/** Quatro rodas, ou mais de um eixo nos veículos pesados, salientes em relação à carroceria. */
function rodas({ tipo, comprimento: c, largura: l }: ElementoCroqui, extras: number[] = []) {
  const recuos = RECUOS_RODAS[tipo] ?? { dianteira: 0.32, traseira: 0.32 };
  const largura = Math.min(c * 0.2, 44);
  return [recuos.dianteira, -recuos.traseira, ...extras].flatMap(posicao => [1, -1].map(lado => (
    <Rect key={`${posicao}:${lado}`} x={posicao * c - largura / 2} y={lado * l / 2 - l * 0.08} width={largura} height={l * 0.16} fill={ESCURO} cornerRadius={4} />
  )));
}

const carroceria = ({ cor, largura: l }: ElementoCroqui, x: number, largura: number, raio = l * 0.24, altura = l) => (
  <Rect x={x} y={-altura / 2} width={largura} height={altura} fill={cor} stroke={ESCURO} strokeWidth={3} cornerRadius={raio} />
);

const faroes = ({ comprimento: c, largura: l }: ElementoCroqui) => [-1, 1].map(lado => (
  <Line key={`farol${lado}`} points={[c * 0.47, lado * l * 0.32, c * 0.47, lado * l * 0.12]} stroke="#fde047" strokeWidth={6} />
));

const vidro = (pontos: number[]) => <Line closed fill={VIDRO} points={pontos} />;

const automovel: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {rodas(elemento)}
    {carroceria(elemento, -c / 2, c)}
    {vidro([c * 0.08, -l * 0.36, c * 0.21, -l * 0.4, c * 0.21, l * 0.4, c * 0.08, l * 0.36])}
    {vidro([-c * 0.27, -l * 0.34, -c * 0.36, -l * 0.38, -c * 0.36, l * 0.38, -c * 0.27, l * 0.34])}
    {faroes(elemento)}
  </>;
};

const caminhonete: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {rodas(elemento)}
    {carroceria(elemento, -c / 2, c, l * 0.16)}
    {vidro([c * 0.1, -l * 0.36, c * 0.21, -l * 0.4, c * 0.21, l * 0.4, c * 0.1, l * 0.36])}
    <Rect x={-c * 0.46} y={-l * 0.38} width={c * 0.36} height={l * 0.76} stroke={ESCURO} strokeWidth={5} fill="#00000026" />
    {faroes(elemento)}
  </>;
};

const van: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {rodas(elemento)}
    {carroceria(elemento, -c / 2, c, l * 0.18)}
    {vidro([c * 0.28, -l * 0.42, c * 0.4, -l * 0.38, c * 0.4, l * 0.38, c * 0.28, l * 0.42])}
    {[-0.3, -0.1, 0.1].map(posicao => <Line key={posicao} points={[posicao * c, -l * 0.34, posicao * c, l * 0.34]} stroke={ESCURO} strokeWidth={3} />)}
    {faroes(elemento)}
  </>;
};

const onibus: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {rodas(elemento)}
    {carroceria(elemento, -c / 2, c, l * 0.14)}
    {vidro([c * 0.42, -l * 0.4, c * 0.47, -l * 0.34, c * 0.47, l * 0.34, c * 0.42, l * 0.4])}
    {[-0.3, -0.05, 0.2].map(posicao => <Rect key={posicao} x={posicao * c} y={-l * 0.22} width={c * 0.12} height={l * 0.44} stroke={ESCURO} strokeWidth={3} fill="#ffffff66" />)}
  </>;
};

const caminhao: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {rodas(elemento, [-0.18])}
    {carroceria(elemento, c * 0.24, c * 0.26, l * 0.18, l * 0.94)}
    {vidro([c * 0.41, -l * 0.38, c * 0.47, -l * 0.34, c * 0.47, l * 0.34, c * 0.41, l * 0.38])}
    <Rect x={-c / 2} y={-l / 2} width={c * 0.71} height={l} fill="#e5e7eb" stroke={ESCURO} strokeWidth={3} />
  </>;
};

const carreta: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {rodas(elemento, [0.26, 0.2, -0.28, -0.44])}
    <Line points={[c * 0.2, 0, c * 0.36, 0]} stroke={ESCURO} strokeWidth={l * 0.3} />
    {carroceria(elemento, c * 0.34, c * 0.16, l * 0.18, l * 0.94)}
    {vidro([c * 0.44, -l * 0.38, c * 0.48, -l * 0.34, c * 0.48, l * 0.34, c * 0.44, l * 0.38])}
    <Rect x={-c / 2} y={-l / 2} width={c * 0.8} height={l} fill="#e5e7eb" stroke={ESCURO} strokeWidth={3} />
  </>;
};

/** Barra de luzes atravessada no teto, sem emblema de corporação. */
const sinalizador = ({ comprimento: c, largura: l }: ElementoCroqui, x: number, cores: [string, string]) => cores.map((cor, i) => (
  <Rect key={cor} x={x * c - c * 0.03} y={(i - 1) * l * 0.32} width={c * 0.06} height={l * 0.32} fill={cor} stroke={ESCURO} strokeWidth={2} />
));

const viatura: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {automovel(elemento)}
    {[-1, 1].map(lado => <Rect key={lado} x={-c * 0.42} y={lado * l * 0.44 - l * 0.035} width={c * 0.84} height={l * 0.07} fill="#1d4ed8" />)}
    {sinalizador(elemento, -0.03, ['#dc2626', '#2563eb'])}
  </>;
};

const ambulancia: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {rodas(elemento)}
    {carroceria(elemento, -c / 2, c, l * 0.18)}
    {vidro([c * 0.28, -l * 0.42, c * 0.4, -l * 0.38, c * 0.4, l * 0.38, c * 0.28, l * 0.42])}
    {[-1, 1].map(lado => <Rect key={lado} x={-c * 0.46} y={lado * l * 0.42 - l * 0.04} width={c * 0.7} height={l * 0.08} fill="#dc2626" />)}
    {[[0.3, 0.1], [0.1, 0.3]].map(([x, y]) => <Rect key={x} x={-c * 0.36 - x * l} y={-y * l} width={x * l * 2} height={y * l * 2} fill="#dc2626" />)}
    {sinalizador(elemento, 0.22, ['#dc2626', '#ef4444'])}
    {faroes(elemento)}
  </>;
};

const trator: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[-1, 1].map(lado => <Group key={lado}>
    <Rect x={-c * 0.48} y={lado * l * 0.38 - l * 0.12} width={c * 0.46} height={l * 0.24} fill={ESCURO} cornerRadius={l * 0.05} />
    <Rect x={c * 0.18} y={lado * l * 0.32 - l * 0.07} width={c * 0.24} height={l * 0.14} fill={ESCURO} cornerRadius={l * 0.04} />
    <Line points={[c * 0.3, 0, c * 0.3, lado * l * 0.3]} stroke={ESCURO} strokeWidth={l * 0.05} />
  </Group>)}
  <Rect x={-c * 0.02} y={-l * 0.16} width={c * 0.52} height={l * 0.32} fill={cor} stroke={ESCURO} strokeWidth={3} cornerRadius={l * 0.06} />
  <Rect x={-c * 0.42} y={-l * 0.26} width={c * 0.42} height={l * 0.52} fill={cor} stroke={ESCURO} strokeWidth={3} cornerRadius={l * 0.06} />
  <Rect x={-c * 0.34} y={-l * 0.18} width={c * 0.26} height={l * 0.36} fill={VIDRO} cornerRadius={l * 0.04} />
  <Circle x={c * 0.18} y={-l * 0.08} radius={l * 0.04} fill={ESCURO} />
</>;

/** Tração animal: caçamba de tábuas, varais e o cavalo à frente. */
const carroca: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[-1, 1].map(lado => <Group key={lado}>
    <Rect x={-c * 0.38} y={lado * l * 0.45 - l * 0.05} width={c * 0.24} height={l * 0.1} fill={ESCURO} cornerRadius={l * 0.03} />
    <Line points={[-c * 0.06, lado * l * 0.22, c * 0.32, lado * l * 0.18]} stroke="#78350f" strokeWidth={l * 0.05} lineCap="round" />
  </Group>)}
  <Rect x={-c / 2} y={-l * 0.38} width={c * 0.46} height={l * 0.76} fill={cor} stroke={ESCURO} strokeWidth={3} />
  {[-0.19, 0, 0.19].map(y => <Line key={y} points={[-c / 2, y * l, -c * 0.04, y * l]} stroke={ESCURO} strokeWidth={2} />)}
  <Ellipse x={c * 0.18} radiusX={c * 0.16} radiusY={l * 0.14} fill="#7c4a2d" stroke={ESCURO} strokeWidth={2} />
  <Line points={[c * 0.03, 0, -c * 0.02, l * 0.05]} stroke={ESCURO} strokeWidth={l * 0.05} lineCap="round" />
  <Line closed points={[c * 0.3, -l * 0.08, c * 0.4, -l * 0.07, c * 0.5, -l * 0.04, c * 0.5, l * 0.04, c * 0.4, l * 0.07, c * 0.3, l * 0.08]} fill="#7c4a2d" stroke={ESCURO} strokeWidth={2} lineJoin="round" />
</>;

const pedestre: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Ellipse x={c * 0.18} y={-l * 0.16} radiusX={c * 0.26} radiusY={l * 0.09} fill={ESCURO} />
  <Ellipse x={c * 0.18} y={l * 0.16} radiusX={c * 0.26} radiusY={l * 0.09} fill={ESCURO} />
  <Ellipse radiusX={c * 0.28} radiusY={l / 2} fill={cor} stroke={ESCURO} strokeWidth={3} />
  <Circle radius={Math.min(c, l) * 0.28} fill="#fcd9b6" stroke={ESCURO} strokeWidth={3} />
</>;

/** Corpo deitado, com a cabeça voltada para a frente e os membros abertos. */
const vitima: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const membro = (pontos: number[], chave: string) => <Line key={chave} points={pontos} stroke={cor} strokeWidth={Math.max(8, l * 0.13)} lineCap="round" lineJoin="round" />;
  return <>
    {membro([-c * 0.08, -l * 0.08, -c * 0.3, -l * 0.26, -c * 0.47, -l * 0.3], 'perna-e')}
    {membro([-c * 0.08, l * 0.08, -c * 0.3, l * 0.2, -c * 0.47, l * 0.4], 'perna-d')}
    {membro([c * 0.18, -l * 0.14, c * 0.08, -l * 0.42, c * 0.24, -l * 0.46], 'braco-e')}
    {membro([c * 0.18, l * 0.14, c * 0.02, l * 0.36, -c * 0.1, l * 0.42], 'braco-d')}
    <Ellipse x={c * 0.08} radiusX={c * 0.19} radiusY={l * 0.17} fill={cor} stroke={ESCURO} strokeWidth={3} />
    <Circle x={c * 0.37} radius={Math.min(c * 0.11, l * 0.17)} fill="#fcd9b6" stroke={ESCURO} strokeWidth={3} />
  </>;
};

const pontoImpacto: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const pontos = Array.from({ length: 16 }, (_, i) => {
    const raio = i % 2 ? 0.22 : 0.5;
    const angulo = i * Math.PI / 8;
    return [Math.cos(angulo) * raio * c, Math.sin(angulo) * raio * l];
  }).flat();
  return <Line closed points={pontos} fill={cor} stroke={BRANCO} strokeWidth={4} />;
};

const norte: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Line closed points={[0, -l * 0.16, c * 0.26, l / 2, 0, l * 0.3]} fill={cor} stroke={cor} strokeWidth={3} />
  <Line closed points={[0, -l * 0.16, -c * 0.26, l / 2, 0, l * 0.3]} fill={BRANCO} stroke={cor} strokeWidth={3} />
  <Text text="N" x={-c / 2} y={-l / 2} width={c} align="center" fontFamily={FONTE_CROQUI} fontStyle="bold" fontSize={l * 0.3} fill={cor} />
</>;

const semaforo: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill={cor} stroke={ESCURO} strokeWidth={3} cornerRadius={l * 0.3} />
  {['#ef4444', '#facc15', '#22c55e'].map((luz, i) => <Circle key={luz} x={(i - 1) * c * 0.3} radius={Math.min(l * 0.34, c * 0.13)} fill={luz} />)}
</>;

/** De frente, em concreto, com cruzeta e isoladores; o pé fica na borda inferior. */
const poste: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const traco = Math.max(1.5, c * 0.03);
  const cruzeta = -l * 0.38;
  return <>
    {[-1, 1].map(lado => <Line key={lado} points={[lado * c * 0.3, cruzeta, lado * c * 0.05, -l * 0.24]} stroke="#4b5563" strokeWidth={traco * 1.4} />)}
    <Line closed points={[-c * 0.07, -l * 0.46, c * 0.07, -l * 0.46, c * 0.12, l / 2, -c * 0.12, l / 2]} fill={cor} stroke="#374151" strokeWidth={traco} lineJoin="round" />
    <Rect x={-c * 0.48} y={cruzeta - l * 0.02} width={c * 0.96} height={l * 0.04} fill={cor} stroke="#374151" strokeWidth={traco} />
    {[-0.42, -0.2, 0.42].map(x => (
      <Rect key={x} x={(x - 0.045) * c} y={cruzeta - l * 0.085} width={c * 0.09} height={l * 0.065} fill="#7c4a2d" stroke="#43230f" strokeWidth={traco * 0.5} cornerRadius={c * 0.02} />
    ))}
  </>;
};

/** Volumes da copa, em frações da figura: posição e raios. */
const COPA = [
  [-0.31, -0.08, 0.18, 0.15], [-0.2, -0.24, 0.21, 0.18], [0.02, -0.31, 0.23, 0.18],
  [0.24, -0.22, 0.2, 0.18], [0.33, -0.06, 0.16, 0.14], [0, -0.1, 0.24, 0.17],
];
const LUZES_COPA = [[-0.24, -0.28, 0.1, 0.075], [0, -0.38, 0.12, 0.08], [0.22, -0.27, 0.09, 0.07], [-0.34, -0.12, 0.07, 0.055], [-0.04, -0.16, 0.09, 0.06]];

/** De frente, com copa larga sobre tronco bifurcado, como as árvores das calçadas. */
const arvore: Desenho = ({ comprimento: c, largura: l, cor }) => {
  const volumes = (chave: string, contorno: boolean) => COPA.map(([x, y, rx, ry], i) => (
    <Ellipse key={`${chave}${i}`} x={x * c} y={y * l} radiusX={rx * c} radiusY={ry * l} fill={cor} stroke="#23491a" strokeWidth={contorno ? Math.min(c, l) * 0.03 : 0} strokeEnabled={contorno} />
  ));
  return <>
    <Line closed fill="#7a5230" stroke="#4a2f1a" strokeWidth={Math.min(c, l) * 0.012} lineJoin="round" points={[
      [-0.07, 0.5], [-0.045, 0.26], [-0.2, -0.02], [-0.13, -0.04], [0.005, 0.15], [0.12, -0.04], [0.19, -0.02], [0.055, 0.27], [0.08, 0.5],
    ].flatMap(([x, y]) => [x * c, y * l])} />
    {/* O contorno vem antes, para só a borda externa da copa aparecer. */}
    {volumes('borda', true)}
    {volumes('copa', false)}
    {LUZES_COPA.map(([x, y, rx, ry], i) => <Ellipse key={`luz${i}`} x={x * c} y={y * l} radiusX={rx * c} radiusY={ry * l} fill="#ffffff" opacity={0.18} />)}
  </>;
};

const muro: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill={cor} stroke={ESCURO} strokeWidth={3} />
  {Array.from({ length: Math.max(0, Math.floor(c / 40) - 1) }, (_, i) => -c / 2 + (i + 1) * 40).map(x => (
    <Line key={x} points={[x, -l / 2, x - l * 0.5, l / 2]} stroke={ESCURO} strokeWidth={2} />
  ))}
</>;

const meioFio: Desenho = ({ comprimento: c, largura: l, cor }) => (
  <Rect x={-c / 2} y={-l / 2} width={c} height={l} fill={cor} stroke="#3f3f46" strokeWidth={3} />
);

const defensa: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  <Line points={[-c / 2, 0, c / 2, 0]} stroke={ESCURO} strokeWidth={l * 0.55} lineCap="round" />
  <Line points={[-c / 2, 0, c / 2, 0]} stroke={cor} strokeWidth={l * 0.3} lineCap="round" />
  {Array.from({ length: Math.floor(c / 60) + 1 }, (_, i) => -c / 2 + i * (c / (Math.floor(c / 60) || 1))).map(x => (
    <Rect key={x} x={x - l * 0.2} y={-l / 2} width={l * 0.4} height={l} fill={ESCURO} />
  ))}
</>;

const DESENHOS: Record<TipoElementoCroqui, Desenho> = {
  automovel, caminhonete, van, motocicleta, bicicleta, patinete, onibus, caminhao, carreta, viatura, ambulancia, trator, carroca, pedestre, vitima, animal,
  'ponto-impacto': pontoImpacto,
  'mancha-oleo': manchaOleo,
  'mancha-sangue': manchaSangue,
  cone, buraco, lombada,
  norte, semaforo, poste, arvore, muro,
  'meio-fio': meioFio,
  defensa, palmeira, hidrante, lixeira,
  'barreira-concreto': barreira,
  'boca-de-lobo': bocaDeLobo,
  'ponto-onibus': pontoOnibus,
  'placa-parada': placaParada,
  'placa-preferencia': placaPreferencia,
  'placa-velocidade': placaVelocidade,
  'placa-proibido': placaProibido,
  'placa-proibido-ultrapassar': placaProibidoUltrapassar,
  'placa-proibido-estacionar': placaProibidoEstacionar,
  'placa-obrigatorio': placaObrigatorio,
  'placa-curva': placaCurva,
  'placa-lombada': placaLombada,
  'placa-pedestres': placaPedestres,
};

/** Desenhado em coordenadas locais, com a frente voltada para +x. */
export function FormaElemento({ elemento }: { elemento: ElementoCroqui }) {
  const lateral = elemento.vista && elemento.vista !== 'cima' ? DESENHOS_LATERAIS[elemento.tipo] : undefined;
  // Área invisível: permite selecionar e arrastar figuras de traços finos.
  return <>
    <Rect x={-elemento.comprimento / 2} y={-elemento.largura / 2} width={elemento.comprimento} height={elemento.largura} fill="transparent" />
    {lateral
      // Tombado sobre a direita, as rodas apontam para a esquerda do sentido do veículo.
      ? <Group scaleY={elemento.vista === 'tombado-direita' ? -1 : 1}>{lateral(elemento)}</Group>
      : DESENHOS[elemento.tipo](elemento)}
  </>;
}
