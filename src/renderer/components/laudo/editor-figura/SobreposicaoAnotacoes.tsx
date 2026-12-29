import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { deslocarPontos, moverPonto, pontosDoArraste, proximoNumero } from '@/features/figuras/edicao/anotacoes';
import { fotoParaResultado, pontoPercentualFigura, resultadoParaFoto } from '@/features/figuras/edicao/geometria';
import { espessuraMarcacao, raioNumero } from '@/features/figuras/edicao/renderizacao';
import type { EdicaoFigura } from '@/features/figuras/edicao/useEdicaoFigura';
import {
  LIMITE_MARCACOES_FIGURA, type AjustesFigura, type MarcacaoFigura, type PontoFigura, type TipoMarcacaoFigura,
} from '@shared/types/imagem-laudo.types';
import type { EstiloMarcacao } from './PainelMarcacoes';

const PASSOS: Record<string, PontoFigura> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
const NOMES: Record<TipoMarcacaoFigura, string> = { seta: 'seta', circulo: 'círculo', retangulo: 'retângulo', numero: 'marcador' };
const ARRASTE_MINIMO = 6;

type Arraste = { ponteiroId: number; tela: PontoFigura; inicio: PontoFigura }
  & ({ tipo: 'criar'; id: string } | { tipo: 'mover'; id: string } | { tipo: 'ponto'; id: string; indice: number });

interface SobreposicaoAnotacoesProps {
  edicao: EdicaoFigura;
  alvo: 'marcacoes' | 'texto';
  selecionadoId: string | null;
  onSelecionar: (id: string | null) => void;
  /** Tipo a desenhar; ausente ao selecionar. */
  tipo?: TipoMarcacaoFigura | null;
  estilo?: EstiloMarcacao;
  onCriada?: (tipo: TipoMarcacaoFigura) => void;
}

const trocarMarcacao = (ajustes: AjustesFigura, id: string, mudar: (marcacao: MarcacaoFigura) => MarcacaoFigura): AjustesFigura => ({
  ...ajustes, marcacoes: ajustes.marcacoes?.map(marcacao => marcacao.id === id ? mudar(marcacao) : marcacao),
});

function deslocar(ajustes: AjustesFigura, id: string, desvio: PontoFigura, foto: { largura: number; altura: number }): AjustesFigura {
  return {
    ...trocarMarcacao(ajustes, id, marcacao => ({ ...marcacao, pontos: deslocarPontos(marcacao.pontos, desvio, ajustes, foto) })),
    textos: ajustes.textos?.map(texto => texto.id === id ? { ...texto, ...deslocarPontos([texto], desvio, ajustes, foto)[0] } : texto),
  };
}

export function SobreposicaoAnotacoes({ edicao, alvo, selecionadoId, onSelecionar, tipo, estilo, onCriada }: SobreposicaoAnotacoesProps) {
  const arraste = useRef<Arraste | null>(null);
  const { ajustes, foto, previa } = edicao;
  if (!foto || !previa) return null;
  const { largura, altura } = previa;
  const marcacoes = ajustes.marcacoes ?? [];
  const podeCriar = Boolean(tipo && estilo) && marcacoes.length < LIMITE_MARCACOES_FIGURA;

  const ponto = (evento: PointerEvent<SVGSVGElement>) => pontoPercentualFigura(evento.clientX, evento.clientY, evento.currentTarget.getBoundingClientRect(), largura / altura);
  const excluir = (id: string) => {
    edicao.alterar(atual => ({ ...atual, marcacoes: atual.marcacoes?.filter(item => item.id !== id), textos: atual.textos?.filter(item => item.id !== id) }));
    onSelecionar(null);
  };

  const iniciar = (evento: PointerEvent<SVGSVGElement>) => {
    if (evento.button !== 0 || arraste.current) return;
    const { anotacao, indice } = (evento.target as SVGElement).dataset;
    const base = { ponteiroId: evento.pointerId, tela: { x: evento.clientX, y: evento.clientY }, inicio: ponto(evento) };
    if (anotacao) {
      onSelecionar(anotacao);
      arraste.current = indice === undefined ? { ...base, tipo: 'mover', id: anotacao } : { ...base, tipo: 'ponto', id: anotacao, indice: Number(indice) };
    } else if (podeCriar) arraste.current = { ...base, tipo: 'criar', id: crypto.randomUUID() };
    else { onSelecionar(null); return; }
    evento.currentTarget.setPointerCapture(evento.pointerId);
  };

  const mover = (evento: PointerEvent<SVGSVGElement>) => {
    const atual = arraste.current;
    if (!atual || atual.ponteiroId !== evento.pointerId) return;
    const posicao = ponto(evento);
    const distancia = Math.hypot(evento.clientX - atual.tela.x, evento.clientY - atual.tela.y);
    if (atual.tipo === 'criar') {
      if (!tipo || !estilo || tipo === 'numero' || distancia < ARRASTE_MINIMO) return;
      const pontos = pontosDoArraste(tipo, atual.inicio, posicao);
      edicao.alterarDesdeInicio(inicio => ({ ...inicio, marcacoes: [...(inicio.marcacoes ?? []), {
        id: atual.id, tipo, cor: estilo.cor, tamanho: estilo.tamanho, pontos: pontos.map(item => resultadoParaFoto(item, inicio, foto)),
      }] }), atual.id);
      return;
    }
    if (posicao.x === atual.inicio.x && posicao.y === atual.inicio.y) return;
    if (atual.tipo === 'mover') {
      const desvio = { x: posicao.x - atual.inicio.x, y: posicao.y - atual.inicio.y };
      edicao.alterarDesdeInicio(inicio => deslocar(inicio, atual.id, desvio, foto), atual.id);
    } else {
      edicao.alterarDesdeInicio(inicio => trocarMarcacao(inicio, atual.id, marcacao => {
        // Em pixels, para que os lados da forma continuem perpendiculares.
        const visiveis = marcacao.pontos.map(item => { const { x, y } = fotoParaResultado(item, inicio, foto); return { x: x * largura / 100, y: y * altura / 100 }; });
        const novos = moverPonto(visiveis, atual.indice, { x: posicao.x * largura / 100, y: posicao.y * altura / 100 });
        return { ...marcacao, pontos: novos.map(item => resultadoParaFoto({ x: item.x / largura * 100, y: item.y / altura * 100 }, inicio, foto)) };
      }), atual.id);
    }
  };

  const terminar = (evento: PointerEvent<SVGSVGElement>, cancelar = false) => {
    const atual = arraste.current;
    if (!atual || atual.ponteiroId !== evento.pointerId) return;
    if (cancelar) edicao.cancelarPasso();
    else if (atual.tipo === 'criar' && tipo === 'numero' && estilo) {
      const posicao = ponto(evento);
      edicao.alterar(inicio => ({ ...inicio, marcacoes: [...(inicio.marcacoes ?? []), {
        id: atual.id, tipo, cor: estilo.cor, tamanho: estilo.tamanho, numero: proximoNumero(inicio.marcacoes ?? []), pontos: [resultadoParaFoto(posicao, inicio, foto)],
      }] }));
    } else {
      mover(evento);
      edicao.encerrarPasso();
    }
    arraste.current = null;
    if (cancelar) return;
    evento.currentTarget.releasePointerCapture(evento.pointerId);
    const desenhou = tipo === 'numero' || Math.hypot(evento.clientX - atual.tela.x, evento.clientY - atual.tela.y) >= ARRASTE_MINIMO;
    if (atual.tipo === 'criar' && tipo && desenhou) { onSelecionar(atual.id); onCriada?.(tipo); }
  };

  const teclar = (evento: KeyboardEvent<SVGElement>, id: string) => {
    const passo = PASSOS[evento.key];
    if (passo) {
      evento.preventDefault();
      const tamanho = evento.shiftKey ? 5 : 1;
      edicao.alterar(atual => deslocar(atual, id, { x: passo.x * tamanho, y: passo.y * tamanho }, foto), id);
    } else if (evento.key === 'Delete') { evento.preventDefault(); excluir(id); }
  };
  const interacao = (id: string, rotulo: string) => ({
    role: 'button', tabIndex: 0, 'aria-label': rotulo, 'aria-pressed': selecionadoId === id, className: 'cursor-move outline-none',
    onFocus: () => onSelecionar(id), onKeyDown: (evento: KeyboardEvent<SVGElement>) => teclar(evento, id), onKeyUp: edicao.encerrarPasso,
  });

  return <svg aria-label={alvo === 'texto' ? 'Textos sobre a figura' : 'Marcações sobre a figura'} className={`absolute inset-0 size-full touch-none ${podeCriar ? 'cursor-crosshair' : ''}`}
    viewBox={`0 0 ${largura} ${altura}`} preserveAspectRatio="xMidYMid meet"
    onPointerDown={iniciar} onPointerMove={mover} onPointerUp={evento => terminar(evento)} onPointerCancel={evento => terminar(evento, true)}>
    <rect width={largura} height={altura} fill="transparent" />
    {alvo === 'texto' && previa.areas.map(area => {
      const indice = ajustes.textos?.findIndex(texto => texto.id === area.id) ?? -1;
      if (indice < 0) return null;
      return <g key={area.id} {...interacao(area.id, `Mover texto ${indice + 1}`)}>
        <rect data-anotacao={area.id} x={area.x} y={area.y} width={area.largura} height={area.altura} fill="transparent" strokeWidth="2" vectorEffect="non-scaling-stroke"
          className={selecionadoId === area.id ? 'stroke-primary' : 'stroke-transparent'} />
      </g>;
    })}
    {alvo === 'marcacoes' && marcacoes.map((marcacao, posicao) => {
      const pontos = marcacao.pontos.map(item => { const { x, y } = fotoParaResultado(item, ajustes, foto); return { x: x * largura / 100, y: y * altura / 100 }; });
      const selecionada = selecionadoId === marcacao.id;
      const rotulo = `Mover ${NOMES[marcacao.tipo]} ${marcacao.numero ?? posicao + 1}`;
      const traco = marcacao.tipo === 'numero'
        ? `M${pontos[0].x} ${pontos[0].y}h0`
        : `M${pontos.map(item => `${item.x} ${item.y}`).join('L')}${marcacao.tipo === 'seta' ? '' : 'Z'}`;
      return <g key={marcacao.id} {...interacao(marcacao.id, rotulo)}>
        {marcacao.tipo === 'numero'
          ? <circle data-anotacao={marcacao.id} cx={pontos[0].x} cy={pontos[0].y} r={raioNumero(marcacao.tamanho, largura, altura) * 1.2} fill="transparent" strokeWidth="2" strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke" className={selecionada ? 'stroke-primary' : 'stroke-transparent'} />
          : <>
            {/* A área de toque é mais larga que o traço, para selecionar linhas finas. */}
            <path data-anotacao={marcacao.id} d={traco} fill="none" stroke="transparent" strokeWidth={espessuraMarcacao(marcacao.tamanho, largura, altura) * 1.6 + 12} pointerEvents="stroke" />
            {selecionada && marcacao.tipo !== 'seta' && <path d={traco} fill="none" strokeWidth="1.5" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" className="stroke-primary" pointerEvents="none" />}
          </>}
        {selecionada && marcacao.tipo !== 'numero' && pontos.map((item, indice) => {
          const alca = `M${item.x} ${item.y}h0`;
          return <g key={indice}>
            <path d={alca} stroke="black" strokeWidth="14" strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
            <path d={alca} stroke="white" strokeWidth="10" strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
            <path data-anotacao={marcacao.id} data-indice={indice} d={alca} stroke="transparent" strokeWidth="24" strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents="stroke" className="cursor-crosshair" />
          </g>;
        })}
      </g>;
    })}
  </svg>;
}
