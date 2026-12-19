import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useControleFigurasLaudo } from '../../renderer/features/figuras/useControleFigurasLaudo';

function criarPromessaControlada<T>() {
  let resolver: (valor: T) => void = () => {};
  const promessa = new Promise<T>(resolve => { resolver = resolve; });
  return { promessa, resolver };
}

function criarOpcoes(sessaoEditor: number, obterSessao: () => number) {
  return {
    editorMode: 'single' as const,
    singleEditorHtml: '',
    secoes: [],
    secoesAtuaisRef: { current: [] as Array<{ conteudo: string }> },
    sessaoEditor,
    obterSessao,
    sessaoAtual: vi.fn(() => true),
    obterEditor: vi.fn(() => null),
    editoresFigurasAlteradosRef: { current: new Set<string>() },
  };
}

describe('useControleFigurasLaudo', () => {
  it('serializa operações da mesma sessão e mantém a pendência até a fila terminar', async () => {
    const primeira = criarPromessaControlada<void>();
    const segunda = criarPromessaControlada<void>();
    const executarPrimeira = vi.fn(() => primeira.promessa);
    const executarSegunda = vi.fn(() => segunda.promessa);
    const { result } = renderHook(() => useControleFigurasLaudo(criarOpcoes(1, () => 1)));

    let operacaoPrimeira!: Promise<void>;
    let operacaoSegunda!: Promise<void>;
    act(() => {
      operacaoPrimeira = result.current.executarOperacaoFigura(executarPrimeira);
      operacaoSegunda = result.current.executarOperacaoFigura(executarSegunda);
    });

    await Promise.resolve();
    expect(executarPrimeira).toHaveBeenCalledOnce();
    expect(executarSegunda).not.toHaveBeenCalled();
    expect(result.current.haOperacoesPendentes()).toBe(true);

    primeira.resolver();
    await operacaoPrimeira;
    await Promise.resolve();
    expect(executarSegunda).toHaveBeenCalledOnce();
    expect(result.current.haOperacoesPendentes()).toBe(true);

    segunda.resolver();
    await operacaoSegunda;
    expect(result.current.haOperacoesPendentes()).toBe(false);
  });

  it('confere a legenda da ocorrência pedida, com a seção recolhida, antes de aplicar ou desfazer', () => {
    const figura = (ocorrencia: string, legenda: string, imagem = 'foto') => (
      `<figure class="laudo-figure" data-image-id="${imagem}" data-figure-id="${ocorrencia}"><img src="data:,a"><figcaption>${legenda}</figcaption></figure>`
    );
    const secoes = [{ conteudo: figura('a', 'Figura 01: Frente') + figura('b', 'Figura 02: Verso') + figura('c', 'Figura 03', 'outra') }];
    const opcoes = { ...criarOpcoes(1, () => 1), editorMode: 'multi' as const, secoes, secoesAtuaisRef: { current: secoes } };
    const { result } = renderHook(() => useControleFigurasLaudo(opcoes));
    const conferir = result.current.conferirLegendaFigura;

    expect(conferir('foto', 'Verso', 'b')).toEqual({ ocorrenciaId: 'b' });
    expect(conferir('foto', '\u00a0Verso ', 'b')).toEqual({ ocorrenciaId: 'b' });
    expect(conferir('foto', 'Frente', 'b')).toBeNull();
    expect(conferir('nova', 'Verso', 'b')).toBeNull();
    expect(conferir('foto', 'Frente', 'sumiu')).toBeNull();
    // Legenda vazia é um estado válido para voltar no Desfazer.
    expect(conferir('outra', '', 'c')).toEqual({ ocorrenciaId: 'c' });
    // Sem ocorrência informada, a foto repetida é ambígua.
    expect(conferir('foto', 'Frente')).toBeNull();

    expect(result.current.atualizarLegendaFigura('foto', 'Nova', 'b')?.html).toContain('Figura 02: Nova');
  });

  it('isola pendências de uma sessão encerrada da sessão seguinte', async () => {
    const pendente = criarPromessaControlada<void>();
    let sessaoAtual = 1;
    const { result, rerender } = renderHook(({ sessao }) => (
      useControleFigurasLaudo(criarOpcoes(sessao, () => sessaoAtual))
    ), { initialProps: { sessao: 1 } });

    let operacao!: Promise<void>;
    act(() => { operacao = result.current.executarOperacaoFigura(() => pendente.promessa); });
    await Promise.resolve();
    expect(result.current.haOperacoesPendentes()).toBe(true);

    sessaoAtual = 2;
    rerender({ sessao: 2 });
    expect(result.current.haOperacoesPendentes()).toBe(false);

    pendente.resolver();
    await operacao;
    expect(result.current.haOperacoesPendentes()).toBe(false);
  });
});
