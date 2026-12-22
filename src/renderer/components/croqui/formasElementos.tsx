import type { ReactNode } from 'react';
import type { ElementoCroqui, TipoElementoCroqui } from '@shared/types/croqui.types';
import { FONTE_CROQUI } from './formas';
import { RECUOS_RODAS } from './geometria';
import { Circle, Ellipse, Line, Rect, Text } from './konva';

const ESCURO = '#111827';
const VIDRO = '#1e293b';
const VERMELHO = '#dc2626';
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

const motocicleta: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[1, -1].map(lado => <Rect key={lado} x={lado * 0.38 * c - c * 0.13} y={-l * 0.09} width={c * 0.26} height={l * 0.18} fill={ESCURO} cornerRadius={l * 0.09} />)}
  <Ellipse radiusX={c * 0.27} radiusY={l * 0.24} fill={cor} stroke={ESCURO} strokeWidth={3} />
  <Ellipse x={-c * 0.12} radiusX={c * 0.14} radiusY={l * 0.14} fill={VIDRO} />
  <Line points={[c * 0.22, -l / 2, c * 0.26, 0, c * 0.22, l / 2]} stroke={ESCURO} strokeWidth={6} lineCap="round" />
</>;

const bicicleta: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[1, -1].map(lado => <Rect key={lado} x={lado * 0.36 * c - c * 0.17} y={-l * 0.06} width={c * 0.34} height={l * 0.12} fill={ESCURO} cornerRadius={l * 0.06} />)}
  <Line points={[-c * 0.36, 0, c * 0.3, 0]} stroke={cor} strokeWidth={7} />
  <Ellipse x={-c * 0.1} radiusX={c * 0.09} radiusY={l * 0.13} fill={cor} stroke={ESCURO} strokeWidth={2} />
  <Line points={[c * 0.22, -l / 2, c * 0.26, 0, c * 0.22, l / 2]} stroke={ESCURO} strokeWidth={5} lineCap="round" />
</>;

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

const poste: Desenho = ({ comprimento: c, cor }) => <>
  <Circle radius={c / 2} fill={cor} stroke={ESCURO} strokeWidth={4} />
  <Circle radius={c / 6} fill={ESCURO} />
</>;

const arvore: Desenho = ({ comprimento: c, largura: l, cor }) => <>
  {[0, 1, 2, 3, 4, 5].map(i => (
    <Ellipse key={i} x={Math.cos(i * Math.PI / 3) * c * 0.24} y={Math.sin(i * Math.PI / 3) * l * 0.24} radiusX={c * 0.26} radiusY={l * 0.26} fill={cor} stroke="#365314" strokeWidth={2} />
  ))}
  <Ellipse radiusX={c * 0.28} radiusY={l * 0.28} fill={cor} />
  <Circle radius={Math.min(c, l) * 0.08} fill="#78350f" />
</>;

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

/** Texto centrado dentro de uma placa. */
const legendaPlaca = (texto: string, { comprimento: c, largura: l }: ElementoCroqui, tamanho: number, cor: string, deslocamento = 0) => (
  <Text text={texto} x={-c / 2} y={deslocamento * l - l * tamanho / 2} width={c} align="center" wrap="none"
    fontFamily={FONTE_CROQUI} fontStyle="bold" fontSize={l * tamanho} fill={cor} />
);

const placaParada: Desenho = elemento => {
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

const placaPreferencia: Desenho = ({ comprimento: c, largura: l, cor }) => (
  <Line closed points={[-c / 2, -l * 0.4, c / 2, -l * 0.4, 0, l / 2]} fill={BRANCO} stroke={cor} strokeWidth={Math.max(6, c * 0.1)} lineJoin="round" />
);

const circuloPlaca = ({ comprimento: c, largura: l, cor }: ElementoCroqui) => (
  <Ellipse radiusX={c * 0.46} radiusY={l * 0.46} fill={BRANCO} stroke={cor} strokeWidth={Math.max(6, c * 0.1)} />
);

const placaVelocidade: Desenho = elemento => <>
  {circuloPlaca(elemento)}
  {legendaPlaca(elemento.valor ?? '', elemento, 0.36, ESCURO, -0.06)}
  {legendaPlaca('km/h', elemento, 0.16, ESCURO, 0.2)}
</>;

const placaProibido: Desenho = elemento => {
  const { comprimento: c, largura: l } = elemento;
  return <>
    {circuloPlaca(elemento)}
    <Line points={[0, l * 0.22, 0, -l * 0.1]} stroke={ESCURO} strokeWidth={c * 0.1} />
    <Line closed points={[0, -l * 0.3, c * 0.14, -l * 0.08, -c * 0.14, -l * 0.08]} fill={ESCURO} />
    <Line points={[-c * 0.3, -l * 0.3, c * 0.3, l * 0.3]} stroke={VERMELHO} strokeWidth={c * 0.09} />
  </>;
};

const DESENHOS: Record<TipoElementoCroqui, Desenho> = {
  automovel, caminhonete, motocicleta, bicicleta, onibus, caminhao, carreta, pedestre, vitima,
  'ponto-impacto': pontoImpacto,
  norte, semaforo, poste, arvore, muro,
  'meio-fio': meioFio,
  defensa,
  'placa-parada': placaParada,
  'placa-preferencia': placaPreferencia,
  'placa-velocidade': placaVelocidade,
  'placa-proibido': placaProibido,
};

/** Desenhado em coordenadas locais, com a frente voltada para +x. */
export function FormaElemento({ elemento }: { elemento: ElementoCroqui }) {
  // Área invisível: permite selecionar e arrastar figuras de traços finos.
  return <>
    <Rect x={-elemento.comprimento / 2} y={-elemento.largura / 2} width={elemento.comprimento} height={elemento.largura} fill="transparent" />
    {DESENHOS[elemento.tipo](elemento)}
  </>;
}
