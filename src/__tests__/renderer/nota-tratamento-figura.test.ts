import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  atualizarLegendaOcorrencia, criarFiguraLaudoHtml, reindexarFiguras, reorganizarFiguras, restaurarLegendaFigura, substituirImagemOcorrencia,
} from '@/features/figuras/documento';
import { extrairFigurasDaRaiz } from '@/features/figuras/extracao';
import { definirNotaTratamento, formatarNotaTratamento, separarNotaDaLegenda } from '@/features/figuras/nota-tratamento';
import { SELETOR_NOTA_TRATAMENTO } from '@shared/figura/html';
import type { TratamentoFigura } from '@shared/types/imagem-laudo.types';

const FONTE = 'data:image/png;base64,AA';

function montar(html: string) {
  const { body } = document.implementation.createHTMLDocument('');
  body.innerHTML = html;
  return { raiz: body, figura: body.querySelector<HTMLElement>('figure')! };
}
const montarFigura = (legenda: string, tratamentos?: TratamentoFigura[]) => montar(criarFiguraLaudoHtml(FONTE, 'foto', legenda, { tratamentos }));
const montarAntiga = (legendaHtml: string) => montar(`<figure class="laudo-figure" data-image-id="foto" data-figure-id="oc"><img src="${FONTE}" alt="x"><figcaption>${legendaHtml}</figcaption></figure>`);
const notas = (raiz: ParentNode) => Array.from(raiz.querySelectorAll(SELETOR_NOTA_TRATAMENTO)).map(nota => nota.textContent);
const legenda = (raiz: ParentNode) => raiz.querySelector('figcaption')?.textContent;

describe('nota de tratamento abaixo da legenda', () => {
  beforeEach(() => {
    let sequencia = 0;
    vi.spyOn(crypto, 'randomUUID').mockImplementation(() => `figura-${++sequencia}-0-0-0`);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it.each([
    [[], ''],
    [['brilho'], 'Tratamento da imagem: brilho.'],
    [['sombras', 'brilho', 'contraste'], 'Tratamento da imagem: brilho, contraste e sombras.'],
    [['inverter', 'cinza'], 'Tratamento da imagem: tons de cinza e inversão de cores.'],
  ] as Array<[TratamentoFigura[], string]>)('descreve %j em ordem fixa', (tratamentos, esperado) => {
    expect(formatarNotaTratamento(tratamentos)).toBe(esperado);
  });

  it.each(['Estojo sobre o piso', ''])('sai em linha própria e não editável com a descrição "%s"', descricao => {
    const { raiz, figura } = montarFigura(descricao, ['brilho', 'contraste']);
    const nota = figura.querySelector('figcaption')!.nextElementSibling!;
    expect(nota.matches(SELETOR_NOTA_TRATAMENTO)).toBe(true);
    expect(nota.getAttribute('contenteditable')).toBe('false');
    expect(notas(raiz)).toEqual(['Tratamento da imagem: brilho e contraste.']);
    expect(legenda(raiz)).toBe(`Figura XX${descricao ? `: ${descricao}` : ''}`);
    expect(extrairFigurasDaRaiz(raiz)).toEqual([expect.objectContaining({ legenda: descricao, tratamentos: ['brilho', 'contraste'] })]);
  });

  it('é atualizada sem se acumular e sai quando não há mais tratamento', () => {
    const { raiz, figura } = montarFigura('Vista geral', ['brilho']);
    definirNotaTratamento(figura, ['brilho', 'nitidez']);
    definirNotaTratamento(figura, ['nitidez']);
    expect(notas(raiz)).toEqual(['Tratamento da imagem: nitidez.']);
    definirNotaTratamento(figura, []);
    expect(notas(raiz)).toEqual([]);
    expect(legenda(raiz)).toBe('Figura XX: Vista geral');
  });

  it('acompanha a foto que entra na substituição', () => {
    const { raiz, figura } = montarFigura('Vista geral', ['brilho']);
    expect(substituirImagemOcorrencia(raiz, figura, { url: `${FONTE}BB`, imagemId: 'outra', tratamentos: ['cinza'] })).toBe(true);
    expect(notas(raiz)).toEqual(['Tratamento da imagem: tons de cinza.']);
    substituirImagemOcorrencia(raiz, figura, { url: FONTE, imagemId: 'terceira' });
    expect(notas(raiz)).toEqual([]);
  });

  it('não muda ao reescrever, renumerar ou recriar a legenda', () => {
    const { raiz, figura } = montarFigura('Vista geral', ['brilho']);
    const esperada = ['Tratamento da imagem: brilho.'];
    expect(atualizarLegendaOcorrencia(raiz, 'foto', 'Nova descrição')).toBe(true);
    expect([legenda(raiz), notas(raiz)]).toEqual(['Figura XX: Nova descrição', esperada]);
    const { raiz: renumerada } = montar(reindexarFiguras(raiz.innerHTML));
    expect([legenda(renumerada), notas(renumerada)]).toEqual(['Figura 01: Nova descrição', esperada]);
    figura.querySelector('figcaption')!.remove();
    restaurarLegendaFigura(figura, 2, 'Recriada');
    expect(Array.from(figura.children).map(filho => filho.tagName)).toEqual(['IMG', 'FIGCAPTION', 'DIV']);
  });

  it('permanece com a própria figura ao reorganizar o par', () => {
    const { raiz } = montar(`<table><tbody><tr><td>${criarFiguraLaudoHtml(FONTE, 'a', 'A', { tratamentos: ['brilho'] })}</td><td>${criarFiguraLaudoHtml(FONTE, 'b', 'B')}</td></tr></tbody></table>`);
    expect(reorganizarFiguras(raiz.querySelector<HTMLElement>('[data-image-id="a"]')!, 'uma-por-linha').alterou).toBe(true);
    expect(notas(raiz.querySelector('[data-image-id="a"]')!)).toEqual(['Tratamento da imagem: brilho.']);
    expect(notas(raiz.querySelector('[data-image-id="b"]')!)).toEqual([]);
  });
});

describe('nota no formato anterior, escrita na legenda', () => {
  it('passa para a linha própria e preserva a formatação da descrição', () => {
    const { raiz, figura } = montarAntiga('Figura 01: Estojo <em>calibre 12</em> (imagem com ajuste de brilho e contraste, em tons de cinza, com cores invertidas)');
    const tratamentos: TratamentoFigura[] = ['brilho', 'contraste', 'cinza', 'inverter'];
    expect(extrairFigurasDaRaiz(raiz)[0]).toMatchObject({ legenda: 'Estojo calibre 12', tratamentos });
    definirNotaTratamento(figura, tratamentos);
    expect(figura.querySelector('figcaption')!.innerHTML).toBe('Figura 01: Estojo <em>calibre 12</em>');
    expect(notas(raiz)).toEqual(['Tratamento da imagem: brilho, contraste, tons de cinza e inversão de cores.']);
  });

  it('não deixa dois-pontos sobrando na figura que só tem número', () => {
    const { raiz, figura } = montarAntiga('Figura 04: (imagem em tons de cinza)');
    definirNotaTratamento(figura, ['cinza']);
    expect(legenda(raiz)).toBe('Figura 04');
  });

  it('não se perde quando a legenda é reescrita antes de editar a imagem', () => {
    const { raiz } = montarAntiga('Figura 02: Antiga (imagem com cores invertidas)');
    atualizarLegendaOcorrencia(raiz, 'foto', 'Nova', 'oc');
    expect([legenda(raiz), notas(raiz)]).toEqual(['Figura 02: Nova', ['Tratamento da imagem: inversão de cores.']]);
  });

  it.each(['Estojo (imagem ampliada)', 'Estojo (imagem com ajuste de foco)', '(imagem em tons de cinza) do estojo', 'Estojo (vista lateral)'])(
    'não confunde com parênteses escritos pelo perito: %s', texto => {
      expect(separarNotaDaLegenda(texto)).toEqual({ legenda: texto });
    });
});
