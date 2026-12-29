import { describe, expect, it } from 'vitest';
import { usarIdentificadoresDistintos } from './identificadores';
import { FOLHAS_CROQUI, interpretarCroqui } from '@shared/croqui/documento';
import type { DocumentoCroqui, ObjetoCroqui, PinturaCroqui } from '@shared/types/croqui.types';
import { aplicarFundo, CREDITOS_FUNDO, removerFundo } from '@/components/croqui/fundo';
import { posicaoExtremidade } from '@/components/croqui/geometria';
import { desfazer, iniciarHistorico, refazer, registrar } from '@/lib/historico';
import { entradasLegenda, itensDaLegenda, LEGENDA_PADRAO } from '@/components/croqui/legenda';
import {
  adicionarObjeto, anotacoesVinculadas, criarArea, criarBalao, criarCota, criarCruzamento, criarDetritos, criarDocumento, criarElemento,
  criarFrenagem, criarLinha, criarPintura, criarSulcagem, criarVia, duplicarObjeto, removerObjeto, substituirObjeto,
} from '@/components/croqui/objetos';
import { alterarDispersao, alterarQuantidade, alterarTamanho, marcaParalela, raioDispersao, tracadoIrregular } from '@/components/croqui/vestigios';
import { moverPintura, sincronizarPintura } from '@/components/croqui/vinculos';

usarIdentificadoresDistintos();

const centro = { x: 800, y: 600 };
const comObjetos = (...objetos: ObjetoCroqui[]) => objetos.reduce(adicionarObjeto, criarDocumento());
const achar = <T extends ObjetoCroqui>(documento: DocumentoCroqui, id: string) => documento.objetos.find(objeto => objeto.id === id) as T;
const valido = (documento: DocumentoCroqui) => interpretarCroqui(JSON.parse(JSON.stringify(documento))).ok;

describe('histórico', () => {
  const base = criarDocumento();
  const versao = (n: number): DocumentoCroqui => ({ ...base, id: `v${n}` });

  it('desfaz, refaz e descarta o futuro após uma nova edição', () => {
    const editado = registrar(registrar(iniciarHistorico(base), versao(1)), versao(2));
    const voltou = desfazer(editado);
    expect(voltou.presente.id).toBe('v1');
    expect(refazer(voltou).presente.id).toBe('v2');
    expect(registrar(voltou, versao(3)).futuro).toEqual([]);
    const inicio = iniciarHistorico(base);
    expect(desfazer(inicio)).toBe(inicio);
    expect(refazer(inicio)).toBe(inicio);
  });

  it('agrupa edições seguidas do mesmo campo em uma operação', () => {
    const digitado = registrar(registrar(iniciarHistorico(base), versao(1), 'nome'), versao(2), 'nome');
    expect(digitado.passado).toEqual([base]);
    expect(desfazer(digitado).presente).toBe(base);
  });

  it('não registra documento inalterado e limita o passado', () => {
    let historico = iniciarHistorico(base);
    expect(registrar(historico, base)).toBe(historico);
    for (let n = 1; n <= 150; n += 1) historico = registrar(historico, versao(n));
    expect(historico.passado).toHaveLength(100);
  });
});

describe('objetos', () => {
  it('ordena por camada: superfícies e vias abaixo de elementos e anotações', () => {
    const veiculo = criarElemento('automovel', centro, criarDocumento());
    const cota = criarCota({ tipo: 'livre', ...centro }, { tipo: 'livre', x: 0, y: 0 });
    const documento = comObjetos(cota, veiculo, criarVia(centro));
    expect(documento.objetos.map(objeto => objeto.tipo)).toEqual(['via', 'automovel', 'cota']);
    expect(valido(documento)).toBe(true);
  });

  it('duplica com identidade e identificador próprios, sem o vínculo da original', () => {
    const via = criarVia(centro);
    const comVia = comObjetos(via);
    const pintura = criarPintura('retencao', centro, comVia.objetos);
    const veiculo = criarElemento('automovel', centro, comVia);
    const documento = adicionarObjeto(adicionarObjeto(comVia, pintura), veiculo);

    const copia = duplicarObjeto(documento, veiculo);
    expect(copia).toMatchObject({ rotulo: 'V2', x: veiculo.x + 60, y: veiculo.y + 60 });
    expect(copia.id).not.toBe(veiculo.id);
    expect(duplicarObjeto(documento, pintura)).toMatchObject({ vinculo: null });

    const movida = substituirObjeto(adicionarObjeto(documento, copia), { ...copia, x: 0 } as ObjetoCroqui);
    expect(achar(movida, veiculo.id)).toBe(veiculo);
  });

  it('mantém ou remove a anotação ao excluir o objeto e permite desfazer o vínculo', () => {
    const veiculo = criarElemento('motocicleta', centro, criarDocumento());
    const ancora = { tipo: 'ancora' as const, objetoId: veiculo.id, ancora: 'roda-dianteira' };
    const cota = { ...criarCota(ancora, { tipo: 'livre', x: 0, y: 0 }), texto: '3,20 m' };
    const balao = criarBalao({ ...ancora, ancora: 'centro' }, { x: 100, y: 100 });
    const documento = {
      ...comObjetos(veiculo, cota, balao),
      legenda: { ...LEGENDA_PADRAO, itens: [{ objetoId: veiculo.id, descricao: 'Moto' }] },
    };
    expect(anotacoesVinculadas(documento, veiculo.id)).toHaveLength(2);
    const pontaPresa = posicaoExtremidade(ancora, documento.objetos);

    const mantida = removerObjeto(documento, veiculo.id, true);
    expect(achar(mantida, cota.id)).toMatchObject({ texto: '3,20 m', inicio: { tipo: 'livre', ...pontaPresa } });
    expect(achar(mantida, balao.id)).toMatchObject({ texto: 'V1' });
    expect(mantida.legenda?.itens).toEqual([]);
    expect(valido(mantida)).toBe(true);

    const removida = removerObjeto(documento, veiculo.id, false);
    expect(removida.objetos).toEqual([]);

    const historico = desfazer(registrar(iniciarHistorico<DocumentoCroqui>(documento), mantida));
    expect(achar(historico.presente, cota.id)).toMatchObject({ inicio: ancora });
  });
});

describe('sinalização horizontal', () => {
  it('faz só a faixa de pedestres vinculada acompanhar o alargamento da via', () => {
    const via = criarVia(centro);
    const comVia = comObjetos(via);
    const faixa = criarPintura('faixa-pedestres', centro, comVia.objetos);
    const livre: PinturaCroqui = { ...criarPintura('retencao', { x: 100, y: 100 }, comVia.objetos), vinculo: null };
    const placa = criarElemento('placa-parada', { x: 200, y: 200 }, comVia);
    const documento = [faixa, livre, placa].reduce<DocumentoCroqui>(adicionarObjeto, comVia);
    expect(faixa).toMatchObject({ largura: 280, vinculo: { objetoId: via.id } });

    const alargada = substituirObjeto(documento, { ...via, secoes: [{ ...via.secoes[0], larguraFaixa: 200 }] });
    expect(achar<PinturaCroqui>(alargada, faixa.id).largura).toBe(400);
    expect(achar(alargada, livre.id)).toBe(livre);
    expect(achar(alargada, placa.id)).toBe(placa);
  });

  it('mantém posição e medidas ao desvincular', () => {
    const via = criarVia(centro);
    const faixa = criarPintura('faixa-pedestres', centro, [via]);
    expect(sincronizarPintura({ ...faixa, vinculo: null }, [{ ...via, secoes: [{ ...via.secoes[0], larguraFaixa: 300 }] }]))
      .toMatchObject({ x: faixa.x, y: faixa.y, largura: faixa.largura });
  });

  it('solta a pintura quando a via é excluída, sem movê-la', () => {
    const via = criarVia(centro);
    const seta = criarPintura('seta', centro, [via]);
    const documento = removerObjeto(comObjetos(via, seta), via.id, false);
    expect(achar(documento, seta.id)).toMatchObject({ x: seta.x, y: seta.y, vinculo: null });
    expect(valido(documento)).toBe(true);
  });

  it('nasce vinculada no miolo do cruzamento e segue para o braço ao ser arrastada', () => {
    const cruzamento = criarCruzamento(centro, 4);
    const faixa = criarPintura('faixa-pedestres', centro, [cruzamento]);
    expect(faixa.vinculo?.objetoId).toBe(cruzamento.id);
    const arrastada = moverPintura(faixa, 400, 0, [cruzamento]);
    expect(arrastada.vinculo).toMatchObject({ objetoId: cruzamento.id, braco: 1 });
    expect(moverPintura(arrastada, 0, 2000, [cruzamento]).vinculo).toBeNull();
  });

  it.each([
    ['início de uma via, traçada no sentido do eixo', criarVia(centro), centro, -500],
    ['fim de uma via, traçada no sentido do eixo', criarVia(centro), centro, 500],
    ['ponta de um braço traçado contra o sentido da linha', criarCruzamento(centro, 3), { x: 450, y: 600 }, -100],
    ['centro de um braço traçado contra o sentido da linha', criarCruzamento(centro, 3), { x: 450, y: 600 }, 250],
  ] as const)('continua salvável ao arrastar uma linha vinculada até o %s', (_caso, pista, origem, dx) => {
    const linha = criarLinha('continua', origem, [pista]);
    expect(linha.vinculo).not.toBeNull();
    const arrastada = moverPintura(linha, dx, 0, [pista]);
    const extensao = (vinculo: typeof linha.vinculo) => (vinculo ? vinculo.fim - vinculo.posicao : 0);
    expect(arrastada.vinculo).not.toBeNull();
    expect(extensao(arrastada.vinculo)).toBeCloseTo(extensao(linha.vinculo));
    expect(valido(comObjetos(pista, arrastada))).toBe(true);
  });
});

describe('vestígios', () => {
  const documento = criarDocumento();

  it('reposiciona ou redimensiona os fragmentos sem sortear outra distribuição', () => {
    const detritos = criarDetritos(centro, documento, 25);
    expect(alterarQuantidade(detritos, 10).fragmentos).toEqual(detritos.fragmentos.slice(0, 10));
    expect(alterarQuantidade(detritos, 40).fragmentos.slice(0, 25)).toEqual(detritos.fragmentos);
    expect(alterarQuantidade(detritos, 10_000).fragmentos).toHaveLength(300);
    expect(raioDispersao(alterarDispersao(detritos, 300))).toBeCloseTo(300);
    expect(alterarTamanho(detritos, 40).fragmentos.map(f => [f.x, f.y])).toEqual(detritos.fragmentos.map(f => [f.x, f.y]));
    expect(criarDetritos(centro, documento, 1).fragmentos).toEqual([{ ...centro, tamanho: 30, rotacao: 0 }]);
  });

  it('repete o mesmo traçado irregular de sulcagem a cada abertura', () => {
    const sulco = criarSulcagem([{ x: 0, y: 0 }, { x: 300, y: 40 }], documento);
    const primeiro = tracadoIrregular(sulco.pontos, sulco.espessura);
    expect(tracadoIrregular(structuredClone(sulco.pontos), sulco.espessura)).toEqual(primeiro);
    expect(primeiro.slice(-2)).toEqual([300, 40]);
  });

  it('cria a segunda marca de frenagem independente da primeira', () => {
    const marca = criarFrenagem(centro, documento);
    const par = marcaParalela(marca, 60);
    expect(par.eixo.meio).toEqual({ x: centro.x, y: centro.y + 60 });
    expect(marca.eixo.meio).toEqual(centro);
  });
});

describe('legenda', () => {
  const veiculo = criarElemento('motocicleta', centro, criarDocumento());
  const marca = criarFrenagem(centro, criarDocumento());
  const documento = comObjetos(veiculo, marca);

  it('lista veículos antes dos vestígios e acompanha a troca de identificador', () => {
    expect(entradasLegenda(documento).map(entrada => entrada.codigo)).toEqual(['V1', 'F1']);
    const renomeado = substituirObjeto(documento, { ...veiculo, rotulo: 'M1' });
    expect(entradasLegenda(renomeado)[0]).toMatchObject({ codigo: 'M1', descricao: 'Motocicleta' });
  });

  it('preserva ordem, descrição e ocultação após salvar e reabrir', () => {
    const entradas = entradasLegenda(documento);
    const itens = itensDaLegenda([{ ...entradas[1], oculto: true }, { ...entradas[0], descricao: 'Moto vermelha' }]);
    const salvo = { ...documento, legenda: { ...LEGENDA_PADRAO, itens } };
    const leitura = interpretarCroqui(JSON.parse(JSON.stringify(salvo)));
    expect(leitura.ok && entradasLegenda(leitura.documento)).toMatchObject([
      { codigo: 'F1', oculto: true }, { codigo: 'V1', descricao: 'Moto vermelha', oculto: false },
    ]);
    expect(salvo.objetos).toHaveLength(2);
  });
});

describe('fundo', () => {
  const imagem = { mime: 'image/jpeg' as const, dados: 'QUJD', largura: 2000, altura: 1000 };
  const origem = { fonte: 'osm' as const, consultadoEm: '2026-12-22', credito: CREDITOS_FUNDO.osm };

  it('centraliza a imagem na folha e substitui a anterior sem acumular recursos', () => {
    const folha = FOLHAS_CROQUI.paisagem;
    const primeiro = aplicarFundo(criarDocumento(), imagem, origem);
    const segundo = aplicarFundo(primeiro, imagem, origem);
    expect(segundo.fundo).toMatchObject({ largura: folha.largura, altura: folha.largura / 2, x: 0, y: (folha.altura - folha.largura / 2) / 2 });
    expect(segundo.recursos).toHaveLength(1);
    expect(segundo.recursos?.[0].id).toBe(segundo.fundo?.recursoId);
    expect(valido(segundo)).toBe(true);
  });

  it('remove a imagem sem mexer nos objetos', () => {
    const veiculo = criarElemento('automovel', centro, criarDocumento());
    const semFundo = removerFundo(aplicarFundo(comObjetos(veiculo), imagem, origem));
    expect(semFundo).not.toHaveProperty('fundo');
    expect(semFundo).not.toHaveProperty('recursos');
    expect(semFundo.objetos).toEqual([veiculo]);
  });
});

describe('superfícies', () => {
  const cantos = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }];

  it('entra abaixo das vias e dos veículos já desenhados, com o piso escolhido preservado', () => {
    const via = criarVia(centro);
    const veiculo = criarElemento('automovel', centro, criarDocumento());
    const calcada = criarArea(cantos);
    const vegetacao = { ...criarArea(cantos), superficie: 'vegetacao' as const };
    const documento = comObjetos(veiculo, via, calcada, vegetacao);

    expect(documento.objetos.map(objeto => objeto.id)).toEqual([calcada.id, vegetacao.id, via.id, veiculo.id]);
    const reaberto = interpretarCroqui(JSON.parse(JSON.stringify(documento)));
    expect(reaberto.ok && reaberto.documento.objetos.slice(0, 2)).toEqual([
      { ...calcada, superficie: 'calcada' }, { ...vegetacao, superficie: 'vegetacao' },
    ]);
  });
});
