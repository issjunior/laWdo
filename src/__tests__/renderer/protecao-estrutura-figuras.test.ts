import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Editor as TinyMceEditorInstance } from 'tinymce';

import { criarHtmlNotaTratamento } from '@/features/figuras/nota-tratamento';
import { registrarProtecaoEstruturaFiguras } from '@/features/figuras/protecao-estrutura';

type Manipulador = (evento: KeyboardEvent) => void;

const figuraHtml = (id: string) => `<figure class="laudo-figure" data-image-id="img-${id}" data-figure-id="oc-${id}">`
  + `<img src="data:image/png;base64,AA==" alt="Figura 01">`
  + `<figcaption>Figura 01: legenda ${id}</figcaption></figure>`;

function criarEditor(html: string, opcoes: { somenteLeitura?: boolean } = {}) {
  document.body.innerHTML = `<div id="corpo">${html}</div>`;
  const corpo = document.getElementById('corpo') as HTMLElement;
  let intervalo = document.createRange();
  const manipuladores: Manipulador[] = [];
  const transferencias: Array<(evento: Event) => void> = [];
  const abertas: unknown[] = [];
  const notificar = vi.fn(() => { const aviso = {}; abertas.push(aviso); return aviso; });
  const editor = {
    getBody: () => corpo,
    mode: { isReadOnly: () => Boolean(opcoes.somenteLeitura) },
    on: (nome: string, manipulador: Manipulador) => {
      if (nome === 'keydown') manipuladores.push(manipulador);
      if (nome === 'cut paste') transferencias.push(manipulador as (evento: Event) => void);
    },
    off: vi.fn(),
    nodeChanged: vi.fn(),
    notificationManager: { open: notificar, getNotifications: () => abertas },
    undoManager: { transact: (acao: () => void) => acao() },
    dom: {
      create: (tag: string, _atributos: Record<string, string>, conteudo: string) => {
        const elemento = document.createElement(tag);
        elemento.innerHTML = conteudo;
        return elemento;
      },
      isBlock: (no: Node) => no.nodeType === 1 && ['P', 'DIV', 'FIGURE', 'TABLE', 'H2'].includes((no as Element).tagName),
      getParent: (no: Node, predicado: (no: Node) => boolean, raiz: Node) => {
        let atual: Node | null = no;
        while (atual && atual !== raiz) {
          if (predicado(atual)) return atual;
          atual = atual.parentNode;
        }
        return null;
      },
    },
    selection: {
      getRng: () => intervalo,
      getNode: () => {
        const no = intervalo.startContainer;
        if (!intervalo.collapsed && no === intervalo.endContainer && intervalo.endOffset === intervalo.startOffset + 1) {
          const selecionado = no.childNodes[intervalo.startOffset];
          if (selecionado?.nodeType === 1) return selecionado as Element;
        }
        return no.nodeType === 1 ? no as Element : no.parentElement as Element;
      },
      setCursorLocation: (no: Node, deslocamento: number) => {
        intervalo = document.createRange();
        intervalo.setStart(no, deslocamento);
        intervalo.collapse(true);
      },
      select: (no: Node, conteudo: boolean) => {
        intervalo = document.createRange();
        if (conteudo) intervalo.selectNodeContents(no);
        else intervalo.selectNode(no);
      },
      collapse: (inicio: boolean) => { intervalo.collapse(inicio); },
    },
  } as unknown as TinyMceEditorInstance;
  const solicitar = vi.fn();
  registrarProtecaoEstruturaFiguras(editor, { obterSolicitacaoExclusao: () => solicitar });
  const definirIntervalo = (configurar: (novo: Range) => void) => {
    intervalo = document.createRange();
    configurar(intervalo);
  };
  const teclar = (tecla: string, modificadores: KeyboardEventInit = {}) => {
    const evento = new KeyboardEvent('keydown', { key: tecla, cancelable: true, ...modificadores });
    manipuladores.forEach(manipulador => manipulador(evento));
    return evento.defaultPrevented;
  };
  const transferir = (tipo: 'cut' | 'paste') => {
    const evento = new Event(tipo, { cancelable: true });
    transferencias.forEach(manipulador => manipulador(evento));
    return evento.defaultPrevented;
  };
  return { corpo, definirIntervalo, teclar, transferir, solicitar, notificar, obterIntervalo: () => intervalo };
}

const texto = (elemento: Element | null) => elemento?.firstChild as Text;

describe('proteção da estrutura das figuras no editor', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('abre uma linha depois da figura ao pressionar Enter na legenda', () => {
    const { corpo, definirIntervalo, teclar } = criarEditor(`${figuraHtml('a')}<p>Depois</p>`);
    const legenda = corpo.querySelector('figcaption');
    definirIntervalo(r => { r.setStart(texto(legenda), 5); r.collapse(true); });

    expect(teclar('Enter')).toBe(true);
    expect(corpo.querySelectorAll('figure')).toHaveLength(1);
    expect(corpo.querySelector('figure')?.nextElementSibling?.tagName).toBe('P');
    expect(corpo.querySelector('figure')?.nextElementSibling?.textContent).toBe('');
  });

  it('abre a linha depois da tabela quando a figura faz parte de um par', () => {
    const { corpo, definirIntervalo, teclar } = criarEditor(
      `<table data-layout-pares-figuras="true"><tbody><tr><td>${figuraHtml('a')}</td><td>${figuraHtml('b')}</td></tr></tbody></table>`,
    );
    const figura = corpo.querySelector('figure') as HTMLElement;
    definirIntervalo(r => { r.setStart(figura, 1); r.collapse(true); });

    expect(teclar('Enter')).toBe(true);
    expect(corpo.querySelector('table')?.nextElementSibling?.tagName).toBe('P');
    expect(corpo.querySelectorAll('td figure')).toHaveLength(2);
  });

  it('não mescla a legenda com o bloco anterior no início da legenda', () => {
    const { corpo, definirIntervalo, teclar } = criarEditor(`<p>Antes</p>${figuraHtml('a')}`);
    definirIntervalo(r => { r.setStart(texto(corpo.querySelector('figcaption')), 0); r.collapse(true); });

    expect(teclar('Backspace')).toBe(true);
  });

  it('permite editar o texto da legenda', () => {
    const { corpo, definirIntervalo, teclar } = criarEditor(figuraHtml('a'));
    const legenda = texto(corpo.querySelector('figcaption'));
    definirIntervalo(r => { r.setStart(legenda, 6); r.collapse(true); });
    expect(teclar('Backspace')).toBe(false);

    definirIntervalo(r => { r.setStart(legenda, 2); r.setEnd(legenda, 8); });
    expect(teclar('Delete')).toBe(false);
  });

  it('remove a linha vazia depois da figura sem apagar a figura', () => {
    const { corpo, definirIntervalo, teclar } = criarEditor(`${figuraHtml('a')}<p><br></p>`);
    const paragrafo = corpo.querySelector('p') as HTMLElement;
    definirIntervalo(r => { r.setStart(paragrafo, 0); r.collapse(true); });

    expect(teclar('Backspace')).toBe(true);
    expect(corpo.querySelector('p')).toBeNull();
    expect(corpo.querySelector('figure img')).not.toBeNull();
  });

  it('bloqueia a mescla de um parágrafo com texto na figura anterior', () => {
    const { corpo, definirIntervalo, teclar } = criarEditor(`${figuraHtml('a')}<p>Texto</p>`);
    definirIntervalo(r => { r.setStart(texto(corpo.querySelector('p')), 0); r.collapse(true); });

    expect(teclar('Backspace')).toBe(true);
    expect(corpo.querySelector('p')?.textContent).toBe('Texto');
  });

  it('bloqueia seleção que pega parte da figura e avisa o usuário', () => {
    const { corpo, definirIntervalo, teclar, notificar } = criarEditor(`<p>Antes</p>${figuraHtml('a')}`);
    definirIntervalo(r => {
      r.setStart(texto(corpo.querySelector('p')), 2);
      r.setEnd(texto(corpo.querySelector('figcaption')), 4);
    });

    expect(teclar('Delete')).toBe(true);
    expect(notificar).toHaveBeenCalledWith(expect.objectContaining({ type: 'info' }));
  });

  it('mantém a exclusão da ocorrência quando a imagem está selecionada', () => {
    const { corpo, definirIntervalo, teclar, solicitar } = criarEditor(figuraHtml('a'));
    const figura = corpo.querySelector('figure') as HTMLElement;
    definirIntervalo(r => { r.setStart(figura, 0); r.setEnd(figura, 1); });

    expect(teclar('Delete')).toBe(true);
    expect(solicitar).toHaveBeenCalledWith('img-a', 'oc-a');
  });

  it('não interfere no modo somente leitura', () => {
    const { corpo, definirIntervalo, teclar } = criarEditor(figuraHtml('a'), { somenteLeitura: true });
    definirIntervalo(r => { r.setStart(texto(corpo.querySelector('figcaption')), 3); r.collapse(true); });

    expect(teclar('Enter')).toBe(false);
  });

  describe('nota de tratamento', () => {
    const comNota = (id: string) => figuraHtml(id).replace('</figure>', `${criarHtmlNotaTratamento(['brilho'])}</figure>`);
    const nota = (corpo: HTMLElement) => corpo.querySelector('.nota-tratamento-figura') as HTMLElement;

    it('não aceita digitar, apagar, colar nem recortar, com um só aviso por vez', () => {
      const { corpo, definirIntervalo, teclar, transferir, notificar } = criarEditor(comNota('a'));
      definirIntervalo(r => { r.selectNode(nota(corpo)); });

      expect(['a', ' ', 'Delete', 'Backspace'].map(tecla => teclar(tecla))).toEqual([true, true, true, true]);
      expect(teclar('/', { ctrlKey: true, altKey: true })).toBe(true);
      expect([transferir('cut'), transferir('paste')]).toEqual([true, true]);
      expect(notificar).toHaveBeenCalledTimes(1);
      expect(notificar).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining('Editar imagem') }));
      expect(nota(corpo).textContent).toBe('Tratamento da imagem: brilho.');
    });

    it('protege também com o cursor ao lado dela', () => {
      const { corpo, definirIntervalo, teclar } = criarEditor(comNota('a'));
      const figura = corpo.querySelector('figure') as HTMLElement;
      definirIntervalo(r => { r.setStart(figura, figura.childNodes.length); r.collapse(true); });
      expect(teclar('a')).toBe(true);
    });

    it('não interfere em atalhos, setas, na legenda nem no texto fora da figura', () => {
      const { corpo, definirIntervalo, teclar, transferir } = criarEditor(`<p>Antes</p>${comNota('a')}`);
      definirIntervalo(r => { r.selectNode(nota(corpo)); });
      expect([teclar('c', { ctrlKey: true }), teclar('z', { ctrlKey: true }), teclar('ArrowDown')]).toEqual([false, false, false]);
      for (const elemento of [corpo.querySelector('figcaption'), corpo.querySelector('p')]) {
        definirIntervalo(r => { r.setStart(texto(elemento), 3); r.collapse(true); });
        expect([teclar('a'), teclar('Backspace'), transferir('paste')]).toEqual([false, false, false]);
      }
    });

    it('não impede excluir a figura com a imagem selecionada', () => {
      const { corpo, definirIntervalo, teclar, solicitar } = criarEditor(comNota('a'));
      const figura = corpo.querySelector('figure') as HTMLElement;
      definirIntervalo(r => { r.setStart(figura, 0); r.setEnd(figura, 1); });
      expect(teclar('Delete')).toBe(true);
      expect(solicitar).toHaveBeenCalledWith('img-a', 'oc-a');
    });
  });
});
