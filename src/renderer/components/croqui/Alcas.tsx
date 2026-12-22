import { useRef } from 'react';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import { LIMITE_PONTOS_AREA } from '@shared/croqui/documento';
import type { AreaCroqui, CotaCroqui, CruzamentoCroqui, ObjetoCroqui, PontoCroqui, ViaCroqui } from '@shared/types/croqui.types';
import { anguloPermitido, NOMES_BRACOS, pontoDoBraco } from './cruzamento';
import { Rotulo } from './formas';
import { extremidadeEm, posicaoExtremidade } from './geometria';
import { Circle } from './konva';
import { estadoDaVia, pontoDoEixo, posicaoNoEixo } from './pista';
import { moverTransicao } from './secoes';

export interface InteracaoAlcas {
  unidadePx: number;
  iniciar: (evento: KonvaEventObject<DragEvent>) => void;
  /** Mostra o objeto durante o arraste, sem registrar no histórico. */
  previa: (objeto: ObjetoCroqui) => void;
  /** Encerra o arraste; `restaurar` é chamado quando ele foi cancelado com Esc. */
  concluir: (restaurar: () => void, resultado: () => ObjetoCroqui) => void;
  alterar: (objeto: ObjetoCroqui) => void;
}

function Alca({ posicao, cor = '#2563eb', interacao, mover, onDuploClique }: {
  posicao: PontoCroqui; cor?: string; interacao: InteracaoAlcas; mover: (ponto: PontoCroqui) => { objeto: ObjetoCroqui; posicao: PontoCroqui };
  onDuploClique?: () => void;
}) {
  const { unidadePx } = interacao;
  // Para onde a alça volta se o arraste for cancelado.
  const partida = useRef(posicao);
  /** Reposiciona a alça dentro do que o objeto aceita. */
  const aplicar = (no: NoKonva) => {
    const resultado = mover({ x: no.x(), y: no.y() });
    no.position(resultado.posicao);
    return resultado.objeto;
  };
  return (
    <Circle
      name="alca"
      x={posicao.x}
      y={posicao.y}
      radius={8 * unidadePx}
      fill="#ffffff"
      stroke={cor}
      strokeWidth={2 * unidadePx}
      draggable
      onDblClick={onDuploClique}
      onDragStart={evento => {
        partida.current = posicao;
        interacao.iniciar(evento);
      }}
      onDragMove={evento => interacao.previa(aplicar(evento.target))}
      onDragEnd={evento => {
        const no = evento.target;
        interacao.concluir(() => no.position(partida.current), () => aplicar(no));
      }}
    />
  );
}

/** Nas alças abaixo, `original` é o objeto registrado e `atual` o que está na tela durante o arraste. */
export function AlcasVia({ original, atual, interacao }: { original: ViaCroqui; atual: ViaCroqui; interacao: InteracaoAlcas }) {
  const moverEixo = (chave: keyof ViaCroqui['eixo']) => (ponto: PontoCroqui) => {
    const { inicio, meio, fim } = original.eixo;
    // Mover uma extremidade leva o ponto central junto, preservando a curvatura.
    const meioAjustado = chave === 'meio' ? ponto
      : { x: meio.x + (ponto.x - original.eixo[chave].x) / 2, y: meio.y + (ponto.y - original.eixo[chave].y) / 2 };
    return { objeto: { ...original, eixo: { inicio, fim, [chave]: ponto, meio: meioAjustado } }, posicao: ponto };
  };

  /** A alça da transição fica na lateral que muda, longe das alças do eixo. */
  const ladoQueMuda = (indice: number) => {
    const [anterior, secao] = [original.secoes[indice - 1], original.secoes[indice]];
    return anterior.faixasEsquerda !== secao.faixasEsquerda && anterior.faixasDireita === secao.faixasDireita ? -1 : 1;
  };
  const naLateral = (via: ViaCroqui, t: number, lado: number): PontoCroqui => {
    const estado = estadoDaVia(via, t);
    const amostra = pontoDoEixo(via.eixo, t);
    const largura = lado > 0 ? estado.larguraDireita + via.acostamentoDireita : estado.larguraEsquerda + via.acostamentoEsquerda;
    const d = lado * (estado.meioCanteiro + largura);
    return { x: amostra.x + amostra.nx * d, y: amostra.y + amostra.ny * d };
  };

  return <>
    {(['inicio', 'meio', 'fim'] as const).map(chave => (
      <Alca key={`${atual.id}-${chave}`} posicao={atual.eixo[chave]} interacao={interacao} mover={moverEixo(chave)} />
    ))}
    {atual.secoes.slice(1).flatMap((secao, i) => (['posicao', 'fim'] as const).map(ponta => (
      <Alca
        key={`${atual.id}-${i}-${ponta}`}
        posicao={naLateral(atual, secao[ponta], ladoQueMuda(i + 1))}
        cor={ponta === 'posicao' ? '#ea580c' : '#16a34a'}
        interacao={interacao}
        mover={ponto => {
          const movida = moverTransicao(original, i + 1, ponta, posicaoNoEixo(original.eixo, ponto));
          return { objeto: movida, posicao: naLateral(movida, movida.secoes[i + 1][ponta], ladoQueMuda(i + 1)) };
        }}
      />
    )))}
  </>;
}

export function AlcasCruzamento({ original, atual, interacao }: { original: CruzamentoCroqui; atual: CruzamentoCroqui; interacao: InteracaoAlcas }) {
  const ponta = (cruzamento: CruzamentoCroqui, i: number) => pontoDoBraco(cruzamento, cruzamento.bracos[i], cruzamento.bracos[i].comprimento);
  return <>
    {atual.bracos.map((braco, i) => (
      <Alca
        key={`${atual.id}-${i}`}
        posicao={ponta(atual, i)}
        interacao={interacao}
        mover={({ x, y }) => {
          const angulo = Math.atan2(y - original.y, x - original.x) * 180 / Math.PI;
          const movido = {
            ...original,
            bracos: original.bracos.map((item, indice) => indice === i ? {
              ...item,
              angulo: anguloPermitido(original, i, Math.round(angulo)),
              comprimento: Math.max(200, Math.min(3000, Math.hypot(x - original.x, y - original.y))),
            } : item),
          };
          return { objeto: movido, posicao: ponta(movido, i) };
        }}
      />
    ))}
    {atual.bracos.map((braco, i) => (
      <Rotulo key={`nome-${i}`} {...pontoDoBraco(atual, braco, braco.comprimento - 30 * interacao.unidadePx)} texto={NOMES_BRACOS[i]} />
    ))}
  </>;
}

export function AlcasArea({ original, atual, interacao }: { original: AreaCroqui; atual: AreaCroqui; interacao: InteracaoAlcas }) {
  const moverVertice = (i: number) => (ponto: PontoCroqui) => (
    { objeto: { ...original, pontos: original.pontos.map((item, indice) => indice === i ? ponto : item) }, posicao: ponto }
  );
  return <>
    {original.pontos.length < LIMITE_PONTOS_AREA && atual.pontos.map((ponto, i) => {
      const proximo = atual.pontos[(i + 1) % atual.pontos.length];
      const meio = { x: (ponto.x + proximo.x) / 2, y: (ponto.y + proximo.y) / 2 };
      return (
        <Circle
          key={`meio-${i}`}
          {...meio}
          radius={5 * interacao.unidadePx}
          fill="#2563eb"
          onClick={evento => {
            if (evento.evt.button !== 0) return;
            interacao.alterar({ ...original, pontos: [...original.pontos.slice(0, i + 1), meio, ...original.pontos.slice(i + 1)] });
          }}
        />
      );
    })}
    {atual.pontos.map((ponto, i) => (
      <Alca
        key={`${atual.id}-${i}`}
        posicao={ponto}
        interacao={interacao}
        mover={moverVertice(i)}
        onDuploClique={() => {
          if (original.pontos.length > 3) interacao.alterar({ ...original, pontos: original.pontos.filter((_, indice) => indice !== i) });
        }}
      />
    ))}
  </>;
}

export function AlcasCota({ original, atual, objetos, tolerancia, interacao }: {
  original: CotaCroqui; atual: CotaCroqui; objetos: ObjetoCroqui[]; tolerancia: number; interacao: InteracaoAlcas;
}) {
  return <>
    {(['inicio', 'fim'] as const).map(chave => (
      <Alca
        key={`${atual.id}-${chave}`}
        posicao={posicaoExtremidade(atual[chave], objetos)}
        interacao={interacao}
        mover={ponto => {
          const alterada = { ...original, [chave]: extremidadeEm(ponto, objetos, tolerancia) };
          return { objeto: alterada, posicao: posicaoExtremidade(alterada[chave], objetos) };
        }}
      />
    ))}
  </>;
}
