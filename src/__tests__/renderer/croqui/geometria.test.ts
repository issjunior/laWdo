import { describe, expect, it } from 'vitest';
import { usarIdentificadoresDistintos } from './identificadores';
import { interpretarCroqui } from '@shared/croqui/documento';
import type { CruzamentoCroqui, ElementoCroqui, ViaCroqui } from '@shared/types/croqui.types';
import { anguloPermitido, desenharCruzamento, pontoDoBraco } from '@/components/croqui/cruzamento';
import { extremidadeEm, moverPontoEixo, posicaoAncora, posicaoExtremidade } from '@/components/croqui/geometria';
import { adicionarObjeto, criarCota, criarCruzamento, criarDocumento, criarElemento, criarVia, substituirObjeto } from '@/components/croqui/objetos';
import { desenharVia, estadoDaVia, pontoDoEixo, posicaoNoEixo, type DesenhoPista } from '@/components/croqui/pista';
import { acrescentarTransicao, alterarFaixas, EXTENSAO_MINIMA, moverTransicao, removerTransicao } from '@/components/croqui/secoes';

usarIdentificadoresDistintos();

const centro = { x: 800, y: 600 };
const coordenadas = (desenho: DesenhoPista) => [...desenho.preenchimentos, ...desenho.linhas].flatMap(forma => forma.pontos);
const exigir = <T>(valor: T | null): T => {
  if (valor === null) throw new Error('Operação recusada');
  return valor;
};
const comoDocumento = (...objetos: (ViaCroqui | CruzamentoCroqui)[]) => ({ ...criarDocumento(), objetos });

describe('cotas vinculadas', () => {
  const documento = criarDocumento();
  const veiculo = criarElemento('automovel', centro, documento);

  it('acompanha a roda ao mover e girar o veículo sem alterar a medida digitada', () => {
    const roda = posicaoAncora(veiculo, 'roda-dianteira-direita');
    expect(roda).toEqual({ x: centro.x + 0.32 * 220, y: centro.y + 50 });
    const cota = { ...criarCota({ tipo: 'ancora', objetoId: veiculo.id, ancora: 'roda-dianteira-direita' }, { tipo: 'livre', x: 100, y: 100 }), texto: '3,20 m' };
    const inicial = adicionarObjeto(adicionarObjeto(documento, veiculo), cota);

    const girado: ElementoCroqui = { ...veiculo, x: veiculo.x + 100, rotacao: 90 };
    const depois = substituirObjeto(inicial, girado);
    const ponta = posicaoExtremidade(cota.inicio, depois.objetos);
    expect(ponta.x).toBeCloseTo(girado.x - 50);
    expect(ponta.y).toBeCloseTo(girado.y + 0.32 * 220);
    expect(depois.objetos.find(objeto => objeto.id === cota.id)).toMatchObject({ texto: '3,20 m', inicio: cota.inicio });
  });

  it('prende a ponta à âncora mais próxima somente dentro da tolerância', () => {
    const objetos = [veiculo];
    expect(extremidadeEm({ x: centro.x + 2, y: centro.y + 3 }, objetos, 20)).toEqual({ tipo: 'ancora', objetoId: veiculo.id, ancora: 'centro' });
    expect(extremidadeEm({ x: 0, y: 0 }, objetos, 20)).toEqual({ tipo: 'livre', x: 0, y: 0 });
  });

  it('preserva a curvatura ao mover uma extremidade do eixo', () => {
    const eixo = { inicio: { x: 0, y: 0 }, meio: { x: 50, y: 40 }, fim: { x: 100, y: 0 } };
    expect(moverPontoEixo(eixo, 'fim', { x: 200, y: 0 })).toEqual({ ...eixo, fim: { x: 200, y: 0 }, meio: { x: 100, y: 40 } });
    expect(moverPontoEixo(eixo, 'meio', { x: 50, y: 90 }).meio).toEqual({ x: 50, y: 90 });
  });
});

describe('transições de faixa', () => {
  const via = criarVia(centro);
  const afunilada = exigir(acrescentarTransicao(via, 'faixasDireita', -1));
  const reaberta = exigir(acrescentarTransicao(afunilada, 'faixasDireita', 1));

  it('afunila e volta a alargar, com larguras intermediárias dentro da transição', () => {
    const [, fecha, abre] = reaberta.secoes;
    expect(estadoDaVia(reaberta, fecha.posicao).direita).toBeCloseTo(1);
    expect(estadoDaVia(reaberta, (fecha.posicao + fecha.fim) / 2).direita).toBeCloseTo(0.5);
    expect(estadoDaVia(reaberta, (fecha.fim + abre.posicao) / 2).direita).toBeCloseTo(0);
    expect(estadoDaVia(reaberta, 1).direita).toBeCloseTo(1);
    expect(estadoDaVia(reaberta, 0.5).esquerda).toBe(1);
    expect(interpretarCroqui(comoDocumento(reaberta)).ok).toBe(true);
  });

  it('interrompe a linha central no trecho de sentido único', () => {
    const linhasAmarelas = (alvo: ViaCroqui) => desenharVia(alvo).linhas.filter(linha => linha.cor === '#facc15');
    expect(linhasAmarelas(via)).toHaveLength(1);
    expect(linhasAmarelas(reaberta)).toHaveLength(2);
  });

  it('move uma transição sem invadir nem deslocar a vizinha', () => {
    const [, fecha, abre] = reaberta.secoes;
    const movida = moverTransicao(reaberta, 1, 'fim', 1);
    expect(movida.secoes[1].fim).toBe(abre.posicao);
    expect(movida.secoes[2]).toEqual(abre);
    expect(moverTransicao(reaberta, 2, 'posicao', 0).secoes[2].posicao).toBe(fecha.fim);
    expect(moverTransicao(reaberta, 1, 'fim', 0).secoes[1].fim).toBeCloseTo(fecha.posicao + EXTENSAO_MINIMA);
  });

  it('remove a transição e a seguinte que deixar de mudar algo', () => {
    expect(removerTransicao(reaberta, 1).secoes).toEqual([via.secoes[0]]);
  });

  it('recusa operações que deixariam a via sem faixa ou sem espaço', () => {
    const maoUnica = exigir(alterarFaixas(via, 'faixasEsquerda', -1));
    expect(alterarFaixas(maoUnica, 'faixasDireita', -1)).toBeNull();
    expect(acrescentarTransicao(maoUnica, 'faixasDireita', -1)).toBeNull();
    let atual: ViaCroqui = via;
    for (let i = 0; i < 100; i += 1) {
      const proxima = acrescentarTransicao(atual, 'faixasDireita', i % 2 ? 1 : -1);
      if (!proxima) break;
      atual = proxima;
    }
    expect(atual.secoes.length).toBeLessThan(100);
    expect(interpretarCroqui(comoDocumento(atual)).ok).toBe(true);
  });
});

describe('curvas fechadas', () => {
  const curva: ViaCroqui = { ...criarVia(centro), eixo: { inicio: { x: 700, y: 900 }, meio: { x: 800, y: 300 }, fim: { x: 900, y: 900 } } };

  it('gera geometria finita mesmo com raio menor que a largura', () => {
    expect(coordenadas(desenharVia(curva)).every(Number.isFinite)).toBe(true);
  });

  it('não divide por zero quando os pontos do eixo coincidem', () => {
    const ponto = { x: 10, y: 10 };
    const degenerada = { ...curva, eixo: { inicio: ponto, meio: ponto, fim: ponto } };
    expect(coordenadas(desenharVia(degenerada)).every(Number.isFinite)).toBe(true);
    expect(pontoDoEixo(degenerada.eixo, 0.5)).toMatchObject({ x: 10, y: 10, ny: 1 });
  });

  it('localiza um ponto do desenho ao longo do eixo', () => {
    const alvo = pontoDoEixo(curva.eixo, 0.3);
    expect(posicaoNoEixo(curva.eixo, alvo)).toBeCloseTo(0.3, 2);
  });
});

describe('cruzamentos', () => {
  const t = criarCruzamento(centro, 3);

  it('monta o T e o cruzamento de quatro braços', () => {
    expect(t.bracos).toHaveLength(3);
    expect(criarCruzamento(centro, 4).bracos).toHaveLength(4);
  });

  it('mantém folga mínima entre braços vizinhos', () => {
    expect(anguloPermitido(t, 2, 45)).toBe(45);
    const proximo = anguloPermitido(t, 2, 5);
    expect(Math.abs(proximo)).toBeCloseTo(30);
  });

  it('termina a pintura do acesso no encontro, com T oblíquo entre terra e asfalto', () => {
    const obliquo: CruzamentoCroqui = {
      ...t,
      bracos: t.bracos.map((braco, i) => i === 2 ? { ...braco, angulo: 60, superficie: 'terra', faixasDireita: 2 } : braco),
    };
    const desenho = desenharCruzamento(obliquo);
    expect(coordenadas(desenho).every(Number.isFinite)).toBe(true);
    const acesso = obliquo.bracos[2];
    const centrais = desenho.linhas.filter(linha => linha.cor === '#facc15').map(linha => [linha.pontos[0], linha.pontos[1]]);
    const distancias = centrais.map(([x, y]) => Math.hypot(x - centro.x, y - centro.y));
    expect(distancias).toHaveLength(3);
    expect(Math.min(...distancias)).toBeGreaterThan(0);
    expect(pontoDoBraco(obliquo, acesso, 100).x).toBeCloseTo(centro.x + 50);
    expect(interpretarCroqui(comoDocumento(obliquo)).ok).toBe(true);
  });

  it('alarga somente o braço alterado e mantém os objetos livres no lugar', () => {
    const base = criarDocumento();
    const poste = criarElemento('poste', { x: 100, y: 100 }, base);
    const documento = adicionarObjeto(adicionarObjeto(base, t), poste);
    const largo = { ...t, bracos: t.bracos.map((braco, i) => i === 2 ? { ...braco, larguraFaixa: 220 } : braco) };
    const depois = substituirObjeto(documento, largo);
    expect(depois.objetos.find(objeto => objeto.id === poste.id)).toBe(poste);
    expect(desenharCruzamento(largo).preenchimentos).not.toEqual(desenharCruzamento(t).preenchimentos);
  });
});
