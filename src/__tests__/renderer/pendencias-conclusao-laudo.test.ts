import { describe, expect, it } from 'vitest';
import { identificarPendenciasConclusaoLaudo, possuiPendenciasConclusaoLaudo } from '@/lib/pendencias-conclusao-laudo';

describe('pendências para conclusão do laudo', () => {
  it('conta campos reservados e XXX legado sem duplicar o campo marcado', () => {
    const pendencias = identificarPendenciasConclusaoLaudo(
      '<h2 data-estrutura-nivel="2">1. Material</h2><p><span data-reservado="true">XXX</span> e xxx</p><p><span data-reservado="true">Preenchido</span></p>',
    );

    expect(pendencias).toEqual({
      camposReservados: 2,
      figurasDummy: 0,
      secoes: [{ titulo: '1. Material', camposReservados: 2, figurasDummy: 0 }],
    });
  });

  it('ignora XXX presente apenas em atributos e marcação não visível', () => {
    const pendencias = identificarPendenciasConclusaoLaudo(
      '<p data-exemplo="XXX">Conteúdo real</p><img alt="XXX"><script>const campo = "XXX";</script><style>.xxx { color: red; }</style>',
    );

    expect(pendencias).toEqual({ camposReservados: 0, figurasDummy: 0, secoes: [] });
  });

  it('conta exclusivamente figuras marcadas como dummy', () => {
    const pendencias = identificarPendenciasConclusaoLaudo(
      '<figure class="laudo-figure" data-dummy="true"></figure><figure class="laudo-figure"></figure><p>Figura dummy</p>',
    );

    expect(pendencias).toEqual({
      camposReservados: 0,
      figurasDummy: 1,
      secoes: [{ titulo: '1. Conteúdo', camposReservados: 0, figurasDummy: 1 }],
    });
    expect(possuiPendenciasConclusaoLaudo(pendencias)).toBe(true);
    expect(possuiPendenciasConclusaoLaudo({ camposReservados: 0, figurasDummy: 0, secoes: [] })).toBe(false);
  });

  it('agrupa pendências encontradas em seções diferentes', () => {
    const pendencias = identificarPendenciasConclusaoLaudo(
      '<h2 data-estrutura-nivel="2">1. Exame</h2><p>XXX</p><h2 data-estrutura-nivel="2">2. Ilustrações</h2><figure class="laudo-figure" data-dummy="true"></figure>',
    );

    expect(pendencias.secoes).toEqual([
      { titulo: '1. Exame', camposReservados: 1, figurasDummy: 0 },
      { titulo: '2. Ilustrações', camposReservados: 0, figurasDummy: 1 },
    ]);
  });

  it('ignora campos e figuras de blocos suprimidos sem ocultar pendências visíveis', () => {
    const html = '<h2 data-estrutura-nivel="2">DAS ARMAS</h2>'
      + '<p><span data-reservado="true">XXX</span></p>'
      + '<div class="cond-bloco" data-cond-suprimido="true">'
      + '<p><span data-reservado="true">XXX</span> e XXX</p>'
      + '<figure class="laudo-figure" data-dummy="true"></figure></div>';

    expect(identificarPendenciasConclusaoLaudo(html).secoes).toEqual([
      { titulo: '1. DAS ARMAS', camposReservados: 1, figurasDummy: 0 },
    ]);
    expect(identificarPendenciasConclusaoLaudo(html.replace('<p><span data-reservado="true">XXX</span></p>', '')).secoes).toEqual([]);
  });

  it('numera como o laudo quando o preâmbulo não conta na numeração', () => {
    const html = '<h2 data-estrutura-nivel="2" data-ocultar-titulo="true" data-contar-na-numeracao="false">PREÂMBULO</h2><p>XXX</p>'
      + '<h2 data-estrutura-nivel="2">OBJETIVO</h2><p>Sem pendência</p>'
      + '<h2 data-estrutura-nivel="2">DO EXAME</h2><h3 data-estrutura-nivel="3">DOS PROJÉTEIS</h3><p>XXX</p>';

    expect(identificarPendenciasConclusaoLaudo(html).secoes.map(secao => secao.titulo)).toEqual(['PREÂMBULO', '2.1 DOS PROJÉTEIS']);
  });
});
