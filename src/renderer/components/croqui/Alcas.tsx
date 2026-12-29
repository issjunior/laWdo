import { useRef } from 'react';
import type { KonvaEventObject, Node as NoKonva } from 'konva/lib/Node';
import { LIMITE_PONTOS_AREA, LIMITE_PONTOS_TRACADO } from '@shared/croqui/documento';
import type {
  AnotacaoCroqui, AreaCroqui, BalaoCroqui, CirculoCroqui, CotaCroqui, CruzamentoCroqui, DetritosCroqui, FrenagemCroqui, LinhaPinturaCroqui, ObjetoCroqui, PontoCroqui, SulcagemCroqui, TrajetoriaCroqui,
  ViaCroqui,
} from '@shared/types/croqui.types';
import { anguloPermitido, NOMES_BRACOS, pontoDoBraco } from './cruzamento';
import { Rotulo } from './formas';
import { baseDoTexto, extremidadeEm, moverPontoEixo, posicaoExtremidade, posicaoTexto } from './geometria';
import { Circle } from './konva';
import { estadoDaVia, pontoDoEixo, posicaoNoEixo } from './pista';
import { comprimentoMinimo } from './rotatoria';
import { moverTransicao } from './secoes';
import { projetarNaPista, sincronizarPintura } from './vinculos';

export interface InteracaoAlcas {
  unidadePx: number;
  iniciar: (evento: KonvaEventObject<DragEvent>) => void;
  /** Mostra o objeto durante o arraste, sem registrar no histórico. */
  previa: (objeto: ObjetoCroqui) => void;
  /** Encerra o arraste; `restaurar` é chamado quando ele foi cancelado com Esc. */
  concluir: (restaurar: () => void, resultado: () => ObjetoCroqui) => void;
  alterar: (objeto: ObjetoCroqui) => void;
}

function Alca({ posicao, cor = '#2563eb', raio = 8, interacao, mover, onDuploClique }: {
  posicao: PontoCroqui; cor?: string; raio?: number; interacao: InteracaoAlcas; mover: (ponto: PontoCroqui) => { objeto: ObjetoCroqui; posicao: PontoCroqui };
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
      radius={raio * unidadePx}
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
  const moverEixo = (chave: keyof ViaCroqui['eixo']) => (ponto: PontoCroqui) => (
    { objeto: { ...original, eixo: moverPontoEixo(original.eixo, chave, ponto) }, posicao: ponto }
  );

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
              comprimento: Math.max(comprimentoMinimo(original), Math.min(3000, Math.hypot(x - original.x, y - original.y))),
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

export function AlcasFrenagem({ original, atual, interacao }: { original: FrenagemCroqui; atual: FrenagemCroqui; interacao: InteracaoAlcas }) {
  return <>
    {(['inicio', 'meio', 'fim'] as const).map(chave => (
      <Alca
        key={`${atual.id}-${chave}`}
        posicao={atual.eixo[chave]}
        interacao={interacao}
        mover={ponto => ({ objeto: { ...original, eixo: moverPontoEixo(original.eixo, chave, ponto) }, posicao: ponto })}
      />
    ))}
  </>;
}

/** Cantos de uma superfície ou pontos de um traçado: arrastar move, o ponto azul insere e o duplo clique retira. */
export function AlcasPontos({ original, atual, interacao }: {
  original: AreaCroqui | SulcagemCroqui | TrajetoriaCroqui; atual: AreaCroqui | SulcagemCroqui | TrajetoriaCroqui; interacao: InteracaoAlcas;
}) {
  const fechado = original.tipo === 'area';
  const [minimo, maximo] = fechado ? [3, LIMITE_PONTOS_AREA] : [2, LIMITE_PONTOS_TRACADO];
  const moverVertice = (i: number) => (ponto: PontoCroqui) => (
    { objeto: { ...original, pontos: original.pontos.map((item, indice) => indice === i ? ponto : item) }, posicao: ponto }
  );
  return <>
    {original.pontos.length < maximo && atual.pontos.map((ponto, i) => {
      if (!fechado && i === atual.pontos.length - 1) return null;
      const proximo = atual.pontos[(i + 1) % atual.pontos.length];
      const meio = { x: (ponto.x + proximo.x) / 2, y: (ponto.y + proximo.y) / 2 };
      return (
        <Circle
          key={`meio-${i}`}
          name="alca"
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
          if (original.pontos.length > minimo) interacao.alterar({ ...original, pontos: original.pontos.filter((_, indice) => indice !== i) });
        }}
      />
    ))}
  </>;
}

/** Cada fragmento é reposicionado sozinho; o duplo clique o retira. */
export function AlcasDetritos({ original, atual, interacao }: { original: DetritosCroqui; atual: DetritosCroqui; interacao: InteracaoAlcas }) {
  return <>
    {atual.fragmentos.map((fragmento, i) => (
      <Alca
        key={`${atual.id}-${i}`}
        posicao={{ x: fragmento.x, y: fragmento.y }}
        raio={5}
        interacao={interacao}
        mover={ponto => ({
          objeto: { ...original, fragmentos: original.fragmentos.map((item, indice) => indice === i ? { ...item, ...ponto } : item) },
          posicao: ponto,
        })}
        onDuploClique={() => {
          if (original.fragmentos.length > 1) interacao.alterar({ ...original, fragmentos: original.fragmentos.filter((_, indice) => indice !== i) });
        }}
      />
    ))}
  </>;
}

/** As pontas de uma linha: a vinculada muda o trecho coberto; a livre gira e estica em torno da outra ponta. */
export function AlcasLinha({ original, atual, objetos, interacao }: {
  original: LinhaPinturaCroqui; atual: LinhaPinturaCroqui; objetos: ObjetoCroqui[]; interacao: InteracaoAlcas;
}) {
  const ultimo = original.pontos.length - 1;
  const mover = (inicio: boolean) => (ponto: PontoCroqui) => {
    const indice = inicio ? 0 : ultimo;
    const { vinculo } = original;
    let objeto = original;
    if (vinculo) {
      const novo = projetarNaPista(ponto, objetos, vinculo);
      if (novo && novo.objetoId === vinculo.objetoId && novo.braco === vinculo.braco) {
        const trecho = inicio ? { ...vinculo, posicao: novo.posicao } : { ...vinculo, fim: novo.posicao };
        if (Math.abs(trecho.fim - trecho.posicao) >= 0.01) objeto = sincronizarPintura({ ...original, vinculo: trecho }, objetos);
      }
    } else {
      const pivo = original.pontos[inicio ? ultimo : 0];
      const de = { x: original.pontos[indice].x - pivo.x, y: original.pontos[indice].y - pivo.y };
      const para = { x: ponto.x - pivo.x, y: ponto.y - pivo.y };
      const base = de.x * de.x + de.y * de.y;
      if (base && Math.hypot(para.x, para.y) > 10) {
        const a = (de.x * para.x + de.y * para.y) / base;
        const b = (de.x * para.y - de.y * para.x) / base;
        objeto = {
          ...original,
          pontos: original.pontos.map(p => {
            const [x, y] = [p.x - pivo.x, p.y - pivo.y];
            return { x: pivo.x + a * x - b * y, y: pivo.y + b * x + a * y };
          }),
        };
      }
    }
    return { objeto, posicao: objeto.pontos[indice] };
  };
  return <>
    <Alca key={`${atual.id}-inicio`} posicao={atual.pontos[0]} interacao={interacao} mover={mover(true)} />
    <Alca key={`${atual.id}-fim`} posicao={atual.pontos[atual.pontos.length - 1]} interacao={interacao} mover={mover(false)} />
  </>;
}

/** Pontos de uma anotação: os presos aderem às âncoras; o verde afasta o texto para evitar sobreposições. */
export function AlcasAnotacao({ original, atual, objetos, tolerancia, interacao }: {
  original: AnotacaoCroqui; atual: AnotacaoCroqui; objetos: ObjetoCroqui[]; tolerancia: number; interacao: InteracaoAlcas;
}) {
  const ponta = (chave: string, posicao: PontoCroqui, mover: (ponto: PontoCroqui) => AnotacaoCroqui, onde: (anotacao: AnotacaoCroqui) => PontoCroqui, cor?: string) => (
    <Alca
      key={`${atual.id}-${chave}`}
      posicao={posicao}
      cor={cor}
      interacao={interacao}
      mover={ponto => {
        const objeto = mover(ponto);
        return { objeto, posicao: onde(objeto) };
      }}
    />
  );
  const presa = (ponto: PontoCroqui) => extremidadeEm(ponto, objetos, tolerancia);

  if (original.tipo === 'balao' && atual.tipo === 'balao') {
    return <>
      {ponta('balao', atual, ({ x, y }) => ({ ...original, x, y }), item => item as BalaoCroqui)}
      {ponta('alvo', posicaoExtremidade(atual.alvo, objetos), ponto => ({ ...original, alvo: presa(ponto) }),
        item => posicaoExtremidade((item as BalaoCroqui).alvo, objetos))}
    </>;
  }
  if (original.tipo === 'balao' || atual.tipo === 'balao') return null;
  const texto = atual.texto && ponta('texto', posicaoTexto(atual, objetos), ({ x, y }) => {
    const base = baseDoTexto(original, objetos);
    return { ...original, deslocamentoTexto: { x: x - base.x, y: y - base.y } };
  }, item => posicaoTexto(item as CotaCroqui, objetos), '#16a34a');

  if (original.tipo === 'circulo' && atual.tipo === 'circulo') {
    const centro = posicaoExtremidade(atual.centro, objetos);
    const borda = (raio: number, c: PontoCroqui) => ({ x: c.x + raio, y: c.y });
    return <>
      {ponta('centro', centro, ponto => ({ ...original, centro: presa(ponto) }), item => posicaoExtremidade((item as CirculoCroqui).centro, objetos))}
      {ponta('raio', borda(atual.raio, centro), ponto => ({
        ...original, raio: Math.min(10_000, Math.max(10, Math.hypot(ponto.x - centro.x, ponto.y - centro.y))),
      }), item => borda((item as CirculoCroqui).raio, centro))}
      {texto}
    </>;
  }
  if (original.tipo === 'circulo' || atual.tipo === 'circulo') return null;
  return <>
    {(['inicio', 'fim'] as const).map(chave => ponta(chave, posicaoExtremidade(atual[chave], objetos),
      ponto => ({ ...original, [chave]: presa(ponto) }), item => posicaoExtremidade((item as CotaCroqui)[chave], objetos)))}
    {texto}
  </>;
}
