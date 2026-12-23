import { describe, expect, it, vi } from 'vitest';
import { usarIdentificadoresDistintos } from './identificadores';
import { FOLHAS_CROQUI, interpretarCroqui, LIMITE_OBJETOS_CROQUI } from '@shared/croqui/documento';
import type {
  CotaCroqui, CruzamentoCroqui, DetritosCroqui, DocumentoCroqui, ElementoCroqui, ObjetoCroqui, PinturaCroqui, ViaCroqui,
} from '@shared/types/croqui.types';
import { vegetacaoDoCruzamento } from '@/components/croqui/cruzamento';
import { estiloResolvido } from '@/components/croqui/estilo';
import { aplicarFundo, CREDITOS_FUNDO } from '@/components/croqui/fundo';
import { entradasLegenda, itensDaLegenda, LEGENDA_PADRAO, quadroDaLegenda } from '@/components/croqui/legenda';
import {
  adicionarObjeto, colarObjetos, criarCota, criarCruzamento, criarDetritos, criarDocumento, criarElemento, criarPintura,
  criarPosicao, criarVia, definirBloqueio, prepararCopia, removerObjetos, substituirObjeto,
} from '@/components/croqui/objetos';
import {
  ajustarDesenho, escalaEntre, escalaPermitida, limitesDosObjetos, transformarObjetos, translacao, trocarEnquadramento,
} from '@/components/croqui/transformacao';
import { identificacaoDesenhada, trocarVista } from '@/components/croqui/veiculos';

usarIdentificadoresDistintos();
// O jsdom não mede texto; a largura usa a estimativa do próprio croqui.
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

const centro = { x: 800, y: 600 };
const comObjetos = (...objetos: ObjetoCroqui[]) => objetos.reduce(adicionarObjeto, criarDocumento());
const achar = <T extends ObjetoCroqui>(documento: DocumentoCroqui, id: string) => documento.objetos.find(objeto => objeto.id === id) as T;
const valido = (documento: DocumentoCroqui) => interpretarCroqui(JSON.parse(JSON.stringify(documento))).ok;
const todos = (documento: DocumentoCroqui) => new Set(documento.objetos.map(objeto => objeto.id));

/** Via com linha de retenção fora do eixo, veículo com medição presa e área de detritos. */
function cena() {
  const via = criarVia(centro);
  const pintura = criarPintura('retencao', centro, [via]);
  const veiculo = criarElemento('automovel', { x: 400, y: 250 }, criarDocumento());
  const cota = criarCota({ tipo: 'ancora', objetoId: veiculo.id, ancora: 'centro' }, { tipo: 'livre', x: 900, y: 200 });
  const detritos = criarDetritos({ x: 1200, y: 900 }, criarDocumento(), 12);
  return { documento: comObjetos(via, pintura, veiculo, cota, detritos), via, pintura, veiculo, cota, detritos };
}

describe('limites e transformação do conjunto', () => {
  it('calcula a caixa pela geometria girada', () => {
    const veiculo = { ...criarElemento('automovel', centro, criarDocumento()), rotacao: 90 };
    const caixa = limitesDosObjetos([veiculo], comObjetos(veiculo));
    expect(caixa?.largura).toBeCloseTo(veiculo.largura);
    expect(caixa?.altura).toBeCloseTo(veiculo.comprimento);
  });

  it('move todos os tipos, levando a ponta presa sem deslocar a pintura em dobro', () => {
    const { documento, via, pintura, veiculo, cota, detritos } = cena();
    const movido = transformarObjetos(documento, todos(documento), translacao(100, 50));

    expect(achar<ViaCroqui>(movido, via.id).eixo.meio).toEqual({ x: via.eixo.meio.x + 100, y: via.eixo.meio.y + 50 });
    expect(achar<PinturaCroqui>(movido, pintura.id)).toMatchObject({ x: pintura.x + 100, y: pintura.y + 50, vinculo: pintura.vinculo });
    expect(achar<ElementoCroqui>(movido, veiculo.id).x).toBe(veiculo.x + 100);
    expect(achar<CotaCroqui>(movido, cota.id)).toMatchObject({ inicio: cota.inicio, fim: { x: 1000, y: 250 } });
    expect(achar<DetritosCroqui>(movido, detritos.id).fragmentos[0].x).toBeCloseTo(detritos.fragmentos[0].x + 100);
    expect(valido(movido)).toBe(true);
  });

  it('escala medidas e o afastamento da pintura em relação ao eixo', () => {
    const { documento, pintura, veiculo, detritos } = cena();
    const reduzido = transformarObjetos(documento, todos(documento), escalaEntre(0.5, centro, centro));

    expect(pintura.vinculo?.deslocamento).not.toBe(0);
    expect(achar<PinturaCroqui>(reduzido, pintura.id).vinculo?.deslocamento).toBeCloseTo((pintura.vinculo?.deslocamento ?? 0) / 2);
    expect(achar<PinturaCroqui>(reduzido, pintura.id).largura).toBeCloseTo(pintura.largura / 2);
    expect(achar<ElementoCroqui>(reduzido, veiculo.id).comprimento).toBe(veiculo.comprimento / 2);
    expect(achar<DetritosCroqui>(reduzido, detritos.id).fragmentos[0].tamanho).toBeCloseTo(detritos.fragmentos[0].tamanho / 2);
    expect(valido(reduzido)).toBe(true);
  });

  it('mantém presa à própria pista a pintura selecionada sem a via', () => {
    const { documento, via, pintura } = cena();
    const movido = transformarObjetos(documento, new Set([pintura.id]), translacao(200, 0));

    expect(achar(movido, via.id)).toBe(achar(documento, via.id));
    const nova = achar<PinturaCroqui>(movido, pintura.id);
    expect(nova.vinculo?.objetoId).toBe(via.id);
    // A projeção na pista é amostrada; a folga é de décimos de milímetro.
    expect(Math.abs(nova.x - (pintura.x + 200))).toBeLessThan(3);
    expect(nova.y).toBeCloseTo(pintura.y);
  });

  it('estica a área de detritos sem deformar os fragmentos', () => {
    const { documento, detritos } = cena();
    const esticado = transformarObjetos(documento, new Set([detritos.id]), { a: 2, b: 0, c: 0, d: 1, e: -1200, f: 0 });
    const fragmentos = achar<DetritosCroqui>(esticado, detritos.id).fragmentos;

    expect(fragmentos.map(f => f.tamanho)).toEqual(detritos.fragmentos.map(f => f.tamanho));
    expect(fragmentos[0].x).toBeCloseTo(detritos.fragmentos[0].x * 2 - 1200);
    expect(fragmentos[0].y).toBeCloseTo(detritos.fragmentos[0].y);
  });

  it('restringe a escala ao que continua salvável', () => {
    const { documento } = cena();
    const { minima, maxima } = escalaPermitida(documento, todos(documento));

    for (const fator of [minima, maxima]) {
      expect(valido(transformarObjetos(documento, todos(documento), escalaEntre(fator, centro, centro)))).toBe(true);
    }
  });
});

describe('orientação e ajuste à folha', () => {
  const dentroDaFolha = (documento: DocumentoCroqui) => {
    const { largura, altura } = FOLHAS_CROQUI[documento.enquadramento];
    const caixas = [limitesDosObjetos(documento.objetos, documento)];
    if (documento.fundo) caixas.push(documento.fundo);
    const quadro = quadroDaLegenda(documento);
    if (documento.legenda && quadro) caixas.push({ x: documento.legenda.x, y: documento.legenda.y, largura: quadro.largura, altura: quadro.altura });
    return caixas.every(caixa => caixa && caixa.x >= -0.5 && caixa.y >= -0.5
      && caixa.x + caixa.largura <= largura + 0.5 && caixa.y + caixa.altura <= altura + 0.5);
  };
  const completo = () => ({
    ...aplicarFundo(cena().documento, { mime: 'image/jpeg', dados: 'QUJD', largura: 800, altura: 600 }, {
      fonte: 'osm', consultadoEm: '2026-12-22', credito: CREDITOS_FUNDO.osm,
    }),
    legenda: { ...LEGENDA_PADRAO, x: 1100, y: 40 },
  });

  it('mantém desenho, fundo e legenda dentro da folha na ida e na volta', () => {
    const retrato = trocarEnquadramento(completo(), 'retrato');
    expect(retrato.enquadramento).toBe('retrato');
    expect(dentroDaFolha(retrato)).toBe(true);

    const paisagem = trocarEnquadramento(retrato, 'paisagem');
    expect(dentroDaFolha(paisagem)).toBe(true);
    expect(valido(paisagem)).toBe(true);
    expect(trocarEnquadramento(paisagem, 'paisagem')).toBe(paisagem);
  });

  it('amplia o desenho até a folha e não registra um segundo ajuste', () => {
    const veiculo = criarElemento('automovel', { x: 200, y: 200 }, criarDocumento());
    const ajustado = ajustarDesenho(comObjetos(veiculo));

    expect(achar<ElementoCroqui>(ajustado, veiculo.id).comprimento).toBeGreaterThan(veiculo.comprimento);
    expect(achar<ElementoCroqui>(ajustado, veiculo.id)).toMatchObject({ x: centro.x, y: centro.y });
    expect(ajustarDesenho(ajustado)).toBe(ajustado);
  });
});

describe('duplicação e colagem', () => {
  it('recria os vínculos internos e solta os que apontam para fora do conjunto', () => {
    const { documento, via, pintura, veiculo, cota } = cena();
    const travado = definirBloqueio(documento, new Set([veiculo.id]), true);
    const completa = colarObjetos(travado, prepararCopia(travado, new Set([via.id, pintura.id, veiculo.id, cota.id])));
    const copias = completa?.ids.map(id => achar(completa.documento, id)) ?? [];
    const copiaDe = (tipo: ObjetoCroqui['tipo']) => copias.find(objeto => objeto.tipo === tipo);
    const [novaVia, novoVeiculo] = [copiaDe('via'), copiaDe('automovel')];

    expect(novaVia?.id).not.toBe(via.id);
    expect((copiaDe('pintura') as PinturaCroqui).vinculo?.objetoId).toBe(novaVia?.id);
    expect((copiaDe('cota') as CotaCroqui).inicio).toMatchObject({ tipo: 'ancora', objetoId: novoVeiculo?.id });
    expect(novoVeiculo).toMatchObject({ rotulo: 'V2' });
    expect(novoVeiculo).not.toHaveProperty('bloqueado');
    expect(completa && valido(completa.documento)).toBe(true);

    const soCota = colarObjetos(documento, prepararCopia(documento, new Set([cota.id])));
    expect(soCota && (achar<CotaCroqui>(soCota.documento, soCota.ids[0])).inicio.tipo).toBe('livre');
  });

  it('recusa a colagem que ultrapassa o limite de objetos', () => {
    const { documento, veiculo } = cena();
    const cheio = { ...documento, objetos: Array.from({ length: LIMITE_OBJETOS_CROQUI }, (_, i) => ({ ...veiculo, id: `v${i}` })) };
    expect(colarObjetos(cheio, [veiculo])).toBeNull();
  });
});

describe('posições e vistas do veículo', () => {
  function comPosicoes() {
    const veiculo = criarElemento('automovel', centro, criarDocumento());
    const resultado = criarPosicao(comObjetos(veiculo), veiculo, 'impacto');
    if (!resultado) throw new Error('posição não criada');
    const atual = achar<ElementoCroqui>(resultado.documento, veiculo.id);
    return { documento: resultado.documento, atual, impacto: achar<ElementoCroqui>(resultado.documento, resultado.id) };
  }

  it('partilha código, cor e uma única entrada na legenda', () => {
    const { documento, atual, impacto } = comPosicoes();
    const pintado = substituirObjeto(documento, { ...atual, cor: '#dc2626' });

    expect(achar<ElementoCroqui>(pintado, impacto.id)).toMatchObject({ rotulo: 'V1', cor: '#dc2626' });
    expect(identificacaoDesenhada(impacto)).toBe('V1 (impacto)');
    expect(entradasLegenda(pintado).map(entrada => entrada.objetoId)).toEqual([atual.id]);
  });

  it('passa a entrada da legenda para outra posição ao excluir a representante', () => {
    const { documento, atual, impacto } = comPosicoes();
    const itens = itensDaLegenda(entradasLegenda(documento)).map(item => ({ ...item, descricao: 'Sedan' }));
    const restante = removerObjetos({ ...documento, legenda: { ...LEGENDA_PADRAO, itens } }, new Set([atual.id]), false);

    expect(entradasLegenda(restante)).toMatchObject([{ objetoId: impacto.id, descricao: 'Sedan' }]);
  });

  it('troca a largura pela altura ao tombar e a devolve na vista de cima', () => {
    const veiculo = criarElemento('automovel', centro, criarDocumento());
    const tombado = trocarVista(veiculo, 'tombado-direita');

    expect(tombado.largura).toBeCloseTo(veiculo.comprimento * 0.34);
    expect(trocarVista(tombado, 'cima')).toEqual(veiculo);
  });
});

describe('aparência e mata', () => {
  it('conserva o desenho anterior de medições e linhas sem estilo próprio', () => {
    expect(estiloResolvido('cota')).toMatchObject({ traco: 'cheio', inicio: 'seta', fim: 'seta', espessura: 4 });
    expect(estiloResolvido('seta')).toMatchObject({ inicio: 'nenhuma', fim: 'seta', espessura: 5 });
  });

  it('encosta a mata de braços vizinhos no mesmo canto, sem filete', () => {
    const base = criarCruzamento(centro, 4);
    const cruzamento: CruzamentoCroqui = {
      ...base, bracos: base.bracos.map(braco => ({ ...braco, vegetacaoEsquerda: 150, vegetacaoDireita: 150 })),
    };
    const trechos = vegetacaoDoCruzamento(cruzamento);
    // Os dois últimos vértices de cada trecho formam a divisa com o trecho do braço vizinho.
    const divisas = trechos.map(trecho => trecho.slice(-4).map(Math.round).join());

    expect(trechos).toHaveLength(8);
    expect(new Set(divisas).size).toBe(4);
  });
});
