import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Editor } from 'tinymce';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BarraFiguraLaudo } from '@/components/editor/BarraFiguraLaudo';
import { registrarBarraFigura, type ControlesFiguraLaudo, type SessaoBarraFigura } from '@/features/figuras/barra-figura';
import { normalizarParesFiguras } from '@/features/figuras/documento';
import { criarHtmlFigura } from '@shared/figura/html';

function criarControles(iaBloqueada = false): ControlesFiguraLaudo {
  return { iaBloqueada, ampliar: vi.fn(), solicitarNoPainel: vi.fn(), descrever: vi.fn(), reorganizar: vi.fn(), remover: vi.fn() };
}

function criarSessao(parcial: Partial<SessaoBarraFigura> = {}): SessaoBarraFigura {
  return {
    ancora: 'ancora', imagemId: 'foto', ocorrenciaId: 'ocorrencia', exemplo: false, reorganizacao: null,
    reter: vi.fn(), fechar: vi.fn(), sairDaTelaCheia: vi.fn(), ...parcial,
  };
}

const obterNomes = () => screen.getAllByRole('button').map(botao => botao.getAttribute('aria-label'));

describe('BarraFiguraLaudo', () => {
  it('oferece as ações da foto real, sem Reorganizar quando ela está fora de tabela', () => {
    render(<BarraFiguraLaudo sessao={criarSessao()} controles={criarControles()} />);
    expect(obterNomes()).toEqual(['Ampliar', 'Gerar legenda com IA', 'Descrever com IA', 'Substituir figura', 'Editar imagem', 'Remover figura do laudo']);
  });

  it('oferece somente as ações pertinentes à imagem de exemplo', () => {
    render(<BarraFiguraLaudo sessao={criarSessao({ exemplo: true, reorganizacao: { acoes: ['uma-por-linha'] } })} controles={criarControles()} />);
    expect(obterNomes()).toEqual(['Selecionar foto', 'Reorganizar figuras', 'Remover figura de exemplo']);
  });

  it('desabilita só as ações de IA quando a privacidade as bloqueia', () => {
    render(<BarraFiguraLaudo sessao={criarSessao()} controles={criarControles(true)} />);
    expect(screen.getAllByRole('button').map(botao => (botao as HTMLButtonElement).disabled)).toEqual([false, true, true, false, false, false]);
  });

  it.each([
    ['Gerar legenda com IA', 'legenda'], ['Substituir figura', 'substituir'], ['Editar imagem', 'editar'], ['Descrever com IA', null],
  ] as const)('sai da tela cheia antes de %s', (nome, acao) => {
    const sessao = criarSessao();
    const controles = criarControles();
    render(<BarraFiguraLaudo sessao={sessao} controles={controles} />);
    fireEvent.click(screen.getByRole('button', { name: nome }));
    const destino = vi.mocked(acao ? controles.solicitarNoPainel : controles.descrever);
    if (acao) expect(destino).toHaveBeenCalledWith({ acao, imagemId: 'foto', ocorrenciaId: 'ocorrencia' });
    else expect(destino).toHaveBeenCalledWith('foto', 'ocorrencia');
    expect(vi.mocked(sessao.sairDaTelaCheia).mock.invocationCallOrder[0]).toBeLessThan(destino.mock.invocationCallOrder[0]);
  });

  it('mantém a tela cheia ao ampliar ou remover', () => {
    const sessao = criarSessao();
    const controles = criarControles();
    render(<BarraFiguraLaudo sessao={sessao} controles={controles} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ampliar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover figura do laudo' }));
    expect(controles.ampliar).toHaveBeenCalledWith('ocorrencia');
    expect(controles.remover).toHaveBeenCalledWith('foto', 'ocorrencia');
    expect(sessao.sairDaTelaCheia).not.toHaveBeenCalled();
  });

  it('lista os tamanhos, desabilita o atual e encaminha a ação escolhida', async () => {
    const controles = criarControles();
    render(<BarraFiguraLaudo controles={controles}
      sessao={criarSessao({ reorganizacao: { tamanho: 'metade', acoes: ['tamanho-metade', 'tamanho-inteira', 'adicionar-abaixo'] } })} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorganizar figuras' }), { key: 'Enter' });
    const media = await screen.findByRole('menuitemcheckbox', { name: 'Largura média' });
    expect(media.getAttribute('aria-checked')).toBe('true');
    expect(media.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Largura máxima' }));
    expect(controles.reorganizar).toHaveBeenCalledOnce();
    expect(controles.reorganizar).toHaveBeenCalledWith('ocorrencia', 'tamanho-inteira');
  });
});

describe('registrarBarraFigura', () => {
  let quadro: HTMLIFrameElement;
  let documento: Document;

  beforeEach(() => {
    quadro = document.createElement('iframe');
    document.body.append(quadro);
    documento = quadro.contentDocument!;
    const figura = (id: string, exemplo: boolean) => criarHtmlFigura('data:,a', id, id, exemplo).replace('<figure ', `<figure data-figure-id="o-${id}" `);
    documento.body.innerHTML = `<p>Texto</p><table><tbody><tr><td>${figura('real', false)}</td><td>${figura('exemplo', true)}</td></tr></tbody></table>`;
    normalizarParesFiguras(documento.body);
    documento.querySelectorAll('img').forEach(imagem => {
      imagem.getBoundingClientRect = () => ({ left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0, toJSON: () => ({}) });
    });
  });

  afterEach(() => { vi.useRealTimers(); quadro.remove(); });

  function registrar({ leitura = false } = {}) {
    const container = document.createElement('div');
    const execCommand = vi.fn();
    const eventos = new Map<string, () => void>();
    const editor = {
      getDoc: () => documento, getBody: () => documento.body, getContainer: () => container, execCommand,
      mode: { isReadOnly: () => leitura }, options: { get: () => false },
      on: (nomes: string, tratar: () => void) => nomes.split(' ').forEach(nome => eventos.set(nome, tratar)),
    } as unknown as Editor;
    const aoMudar = vi.fn<(sessao: SessaoBarraFigura | null) => void>();
    registrarBarraFigura(editor, aoMudar);
    return { aoMudar, container, execCommand, eventos };
  }
  const passarSobre = (seletor: string) => fireEvent.mouseMove(documento.querySelector(seletor)!);

  it('identifica a figura sob o mouse sem alterar o HTML do laudo nem o histórico', () => {
    const html = documento.documentElement.outerHTML;
    const { aoMudar, execCommand } = registrar();

    passarSobre('[data-image-id="real"] img');
    expect(aoMudar).toHaveBeenLastCalledWith(expect.objectContaining({ imagemId: 'real', ocorrenciaId: 'o-real', exemplo: false }));
    expect(aoMudar.mock.lastCall?.[0]?.reorganizacao?.acoes).toContain('usar-so-uma');
    passarSobre('[data-image-id="exemplo"] img');
    expect(aoMudar).toHaveBeenLastCalledWith(expect.objectContaining({ ocorrenciaId: 'o-exemplo', exemplo: true }));

    expect(documento.documentElement.outerHTML).toBe(html);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it('espera antes de ocultar e permanece enquanto o ponteiro está na barra', () => {
    vi.useFakeTimers();
    const { aoMudar } = registrar();
    passarSobre('[data-image-id="real"] img');
    const sessao = aoMudar.mock.lastCall![0]!;

    passarSobre('p');
    sessao.reter('ponteiro', true);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(aoMudar).toHaveBeenCalledOnce();

    sessao.reter('ponteiro', false);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(aoMudar).toHaveBeenLastCalledWith(null);
  });

  it('não aparece em leitura nem sobre imagem em processamento e se oculta ao digitar', () => {
    const leitura = registrar({ leitura: true });
    passarSobre('[data-image-id="real"] img');
    expect(leitura.aoMudar).not.toHaveBeenCalled();
    leitura.eventos.get('remove')!();

    const edicao = registrar();
    documento.querySelector('[data-image-id="real"]')!.setAttribute('data-imagem-processando', 'true');
    passarSobre('[data-image-id="real"] img');
    expect(edicao.aoMudar).not.toHaveBeenCalled();
    passarSobre('[data-image-id="exemplo"] img');
    fireEvent.keyDown(documento.body, { key: 'a' });
    expect(edicao.aoMudar).toHaveBeenLastCalledWith(null);
  });

  it('só alterna a tela cheia quando o editor está nela', () => {
    const { aoMudar, container, execCommand } = registrar();
    passarSobre('[data-image-id="real"] img');
    const sessao = aoMudar.mock.lastCall![0]!;
    sessao.sairDaTelaCheia();
    expect(execCommand).not.toHaveBeenCalled();
    container.classList.add('tox-fullscreen');
    sessao.sairDaTelaCheia();
    expect(execCommand).toHaveBeenCalledWith('mceFullScreen');
  });
});
