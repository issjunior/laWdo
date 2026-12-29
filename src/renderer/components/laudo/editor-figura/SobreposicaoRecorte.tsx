import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import {
  calcularCorteFigura, corteInteiro, LADOS_CORTE, pontoPercentualFigura, posicaoAlca, type AlcaCorte, type CorteFigura, type OperacaoCorte,
} from '@/features/figuras/edicao/geometria';
import { cn } from '@/lib/utils';
import type { PontoFigura } from '@shared/types/imagem-laudo.types';

const NOMES_ALCA: Record<AlcaCorte, string> = {
  'superior-esquerdo': 'canto superior esquerdo', superior: 'borda superior', 'superior-direito': 'canto superior direito', direito: 'borda direita',
  'inferior-direito': 'canto inferior direito', inferior: 'borda inferior', 'inferior-esquerdo': 'canto inferior esquerdo', esquerdo: 'borda esquerda',
};
const CURSORES: Record<AlcaCorte, string> = {
  'superior-esquerdo': 'cursor-nwse-resize', 'inferior-direito': 'cursor-nwse-resize', 'superior-direito': 'cursor-nesw-resize', 'inferior-esquerdo': 'cursor-nesw-resize',
  superior: 'cursor-ns-resize', inferior: 'cursor-ns-resize', esquerdo: 'cursor-ew-resize', direito: 'cursor-ew-resize',
};
const PASSOS: Record<string, PontoFigura> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
/** Menor lado do recorte, em pixels da tela. */
const LADO_MINIMO = 4;

interface SobreposicaoRecorteProps {
  corte: CorteFigura;
  largura: number;
  altura: number;
  /** Largura sobre altura, em pixels; ausente no recorte livre. */
  proporcao?: number;
  onAlterar: (corte: CorteFigura) => void;
  onEncerrar: () => void;
  onCancelar: () => void;
}

export function SobreposicaoRecorte({ corte, largura, altura, proporcao, onAlterar, onEncerrar, onCancelar }: SobreposicaoRecorteProps) {
  const operacao = useRef<(OperacaoCorte & { ponteiroId: number; tela: PontoFigura; iniciada: boolean }) | null>(null);
  const proporcaoPercentual = proporcao ? proporcao * altura / largura : undefined;
  const temCorte = !corteInteiro(corte);

  const ponto = (evento: PointerEvent<SVGSVGElement>) => pontoPercentualFigura(evento.clientX, evento.clientY, evento.currentTarget.getBoundingClientRect(), largura / altura);
  const iniciar = (evento: PointerEvent<SVGSVGElement>) => {
    if (evento.button !== 0 || operacao.current) return;
    const { acao, alca } = (evento.target as SVGElement).dataset;
    operacao.current = {
      tipo: acao === 'mover' ? 'mover' : acao === 'redimensionar' ? 'redimensionar' : 'criar',
      alca: LADOS_CORTE.find(item => item === alca),
      inicio: ponto(evento), corteInicial: corte, proporcao: proporcaoPercentual, ponteiroId: evento.pointerId,
      tela: { x: evento.clientX, y: evento.clientY }, iniciada: false,
    };
    evento.currentTarget.setPointerCapture(evento.pointerId);
  };
  const mover = (evento: PointerEvent<SVGSVGElement>) => {
    const atual = operacao.current;
    if (!atual || atual.ponteiroId !== evento.pointerId) return;
    // Um clique sem arraste não descarta a seleção existente.
    if (!atual.iniciada && Math.hypot(evento.clientX - atual.tela.x, evento.clientY - atual.tela.y) < LADO_MINIMO) return;
    atual.iniciada = true;
    const limites = evento.currentTarget.getBoundingClientRect();
    const novo = calcularCorteFigura(atual, ponto(evento));
    if (novo.largura * limites.width / 100 >= LADO_MINIMO && novo.altura * limites.height / 100 >= LADO_MINIMO) onAlterar(novo);
  };
  const terminar = (evento: PointerEvent<SVGSVGElement>, cancelar = false) => {
    const atual = operacao.current;
    if (!atual || atual.ponteiroId !== evento.pointerId) return;
    if (!cancelar) mover(evento);
    operacao.current = null;
    if (cancelar) onCancelar();
    else onEncerrar();
    if (!cancelar) evento.currentTarget.releasePointerCapture(evento.pointerId);
  };
  const teclar = (evento: KeyboardEvent<SVGElement>, alca?: AlcaCorte) => {
    const passo = PASSOS[evento.key];
    if (!passo) return;
    evento.preventDefault();
    const inicio = alca ? posicaoAlca(corte, alca) : { x: 0, y: 0 };
    const tamanho = evento.shiftKey ? 5 : 0.5;
    const destino = { x: inicio.x + passo.x * tamanho, y: inicio.y + passo.y * tamanho };
    const novo = calcularCorteFigura({ tipo: alca ? 'redimensionar' : 'mover', alca, inicio, corteInicial: corte, proporcao: proporcaoPercentual },
      alca ? { x: Math.min(100, Math.max(0, destino.x)), y: Math.min(100, Math.max(0, destino.y)) } : destino);
    if (novo.largura >= 1 && novo.altura >= 1) onAlterar(novo);
  };

  const x = corte.x * largura / 100;
  const y = corte.y * altura / 100;
  const larguraCorte = corte.largura * largura / 100;
  const alturaCorte = corte.altura * altura / 100;

  return <svg aria-label="Área de recorte da figura" className="absolute inset-0 size-full cursor-crosshair touch-none" viewBox={`0 0 ${largura} ${altura}`} preserveAspectRatio="xMidYMid meet"
    onPointerDown={iniciar} onPointerMove={mover} onPointerUp={evento => terminar(evento)} onPointerCancel={evento => terminar(evento, true)}>
    <rect width={largura} height={altura} fill="transparent" />
    {temCorte && <>
      <path d={`M0 0H${largura}V${altura}H0Z M${x} ${y}V${y + alturaCorte}H${x + larguraCorte}V${y}Z`} fill="black" fillRule="evenodd" opacity="0.55" pointerEvents="none" />
      <rect x={x} y={y} width={larguraCorte} height={alturaCorte} fill="transparent" stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke" data-acao="mover"
        role="button" tabIndex={0} aria-label="Mover recorte" className="cursor-move outline-none focus-visible:stroke-ring" onKeyDown={evento => teclar(evento)} onKeyUp={onEncerrar} />
      {[1, 2].map(terco => <path key={terco} d={`M${x + larguraCorte * terco / 3} ${y}v${alturaCorte} M${x} ${y + alturaCorte * terco / 3}h${larguraCorte}`}
        stroke="white" strokeWidth="1" opacity="0.6" vectorEffect="non-scaling-stroke" pointerEvents="none" />)}
      {LADOS_CORTE.map(alca => {
        const posicao = posicaoAlca(corte, alca);
        const traco = `M${posicao.x * largura / 100} ${posicao.y * altura / 100}h0`;
        // Traço de comprimento zero com ponta redonda: a alça mantém o tamanho na tela em qualquer zoom.
        return <g key={alca} role="button" tabIndex={0} aria-label={`Ajustar ${NOMES_ALCA[alca]}`} className="group outline-none" onKeyDown={evento => teclar(evento, alca)} onKeyUp={onEncerrar}>
          <path d={traco} stroke="black" strokeWidth="15" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="group-focus-visible:stroke-ring" pointerEvents="none" />
          <path d={traco} stroke="white" strokeWidth="11" strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
          <path d={traco} stroke="transparent" strokeWidth="24" strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents="stroke" data-acao="redimensionar" data-alca={alca} className={cn(CURSORES[alca])} />
        </g>;
      })}
    </>}
  </svg>;
}
