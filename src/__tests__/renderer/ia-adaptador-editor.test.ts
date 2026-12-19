import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  criarAdaptadorEditorLaudo,
  type EditorLaudoIa,
  type ModoAdaptadorEditor,
  type SecaoLaudoIa,
} from '@/features/ia/adaptador-editor-laudo'
import { serializarBlocosContextoIa } from '@/lib/ia-consulta-contexto'

// Contrato único do editor: a mesma suíte roda no documento único e no editor por seções.

const secoesBase = (): SecaoLaudoIa[] => [
  { id: 'exames', nivel: 2, titulo: 'EXAMES', conteudo: '<p>Agrupador</p>' },
  { id: 'veiculo', parentId: 'exames', nivel: 3, titulo: 'Do veículo', conteudo: '<p>Avaria frontal</p>' },
  { nivel: 2, titulo: 'ANEXO', conteudo: '<p>Primeiro anexo</p>' },
  { nivel: 2, titulo: 'ANEXO', conteudo: '<p>&nbsp;</p>' },
  {
    nivel: 2,
    titulo: 'ILUSTRAÇÕES',
    conteudo: '<p>Intro</p><figure class="laudo-figure" data-image-id="a" data-figure-id="1"></figure><figure class="laudo-figure" data-image-id="a" data-figure-id="2"></figure><p>Fim</p>',
  },
]

const montarDocumento = (secoes: SecaoLaudoIa[]) => secoes.map((secao, indice) => (
  `<section data-laudo-secao="true" data-secao-index="${indice}" data-secao-id="${secao.id || ''}" data-parent-id="${secao.parentId || ''}">`
  + `<div contenteditable="false" data-laudo-secao-header="true">${secao.titulo}</div>`
  + `<div data-laudo-secao-content="true">${secao.conteudo}</div></section>`
)).join('')

/** Editor mínimo. O histórico registra somente o que foi alterado dentro de `transact`. */
function editorFalso(html: string) {
  const body = document.createElement('body')
  body.innerHTML = html
  let no: Element = body
  let selecionado = ''
  const historico: string[] = []
  const editor: EditorLaudoIa = {
    getBody: () => body,
    getContent: () => body.innerHTML,
    setContent: conteudo => { body.innerHTML = conteudo },
    insertContent: conteudo => { no.insertAdjacentHTML('beforeend', conteudo) },
    selection: {
      getContent: () => selecionado,
      getBookmark: () => no,
      moveToBookmark: bookmark => { no = bookmark as Element },
      getNode: () => no,
    },
    dom: { setHTML: (elemento, conteudo) => { elemento.innerHTML = conteudo } },
    undoManager: {
      transact: acao => {
        historico.push(body.innerHTML)
        acao()
      },
    },
  }
  return {
    editor,
    body,
    historico,
    posicionar: (elemento: Element, texto = '') => { no = elemento; selecionado = texto },
    desfazer: () => { body.innerHTML = historico.pop() ?? body.innerHTML },
  }
}

function cenario(modo: ModoAdaptadorEditor, estado = secoesBase()) {
  const editores = new Map<string, ReturnType<typeof editorFalso>>()
  // No modo por seções, as duas últimas ainda não foram montadas.
  if (modo === 'single') editores.set('laudo-single-editor', editorFalso(montarDocumento(estado)))
  else [0, 1, 2].forEach(indice => editores.set(`secao-${indice}`, editorFalso(estado[indice].conteudo)))

  let ativo: string | null = null
  const revelar = vi.fn((indices: number[]) => indices.forEach(indice => {
    if (!editores.has(`secao-${indice}`)) editores.set(`secao-${indice}`, editorFalso(estado[indice].conteudo))
  }))
  const atualizarDocumento = vi.fn()
  const adaptador = criarAdaptadorEditorLaudo(modo, {
    obterEditor: id => editores.get(id)?.editor ?? null,
    obterEditorAtivo: () => ativo,
    obterSecoes: () => estado,
    obterHtmlDocumento: () => montarDocumento(estado),
    lerHtml: editor => editor.getContent(),
    dividirDocumento: (html, base) => Array.from(
      new DOMParser().parseFromString(html, 'text/html').querySelectorAll('section'),
      (no, indice) => ({
        ...base[indice],
        titulo: no.querySelector('[data-laudo-secao-header]')?.textContent ?? '',
        conteudo: no.querySelector('[data-laudo-secao-content]')?.innerHTML ?? '',
      }),
    ),
    atualizarDocumento,
    atualizarSecao: (indice, conteudo) => { estado[indice] = { ...estado[indice], conteudo } },
    revelarSecoes: revelar,
    editorPronto: () => true,
  })

  const idEditor = (indice: number) => modo === 'single' ? 'laudo-single-editor' : `secao-${indice}`
  const falso = (indice: number) => editores.get(idEditor(indice))!
  const raiz = (indice: number) => modo === 'single'
    ? falso(indice).body.querySelectorAll<HTMLElement>('[data-laudo-secao-content]')[indice]
    : falso(indice).body

  return { adaptador, atualizarDocumento, revelar, falso, raiz, idEditor, ativar: (id: string) => { ativo = id } }
}

describe.each<ModoAdaptadorEditor>(['single', 'multi'])('contrato do editor no modo %s', modo => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('lista chaves estáveis, inclusive em títulos repetidos e seções sem id', () => {
    const escopos = cenario(modo).adaptador.listarEscopos()

    expect(escopos.map(escopo => escopo.chave))
      .toEqual(['exames', 'veiculo', 'legado-2--ANEXO-0', 'legado-2--ANEXO-1', 'legado-2--ILUSTRAÇÕES-0'])
    expect(escopos[1].chavePai).toBe('exames')
  })

  it('substitui só a seção alvo, ainda que não montada, e permite desfazer', async () => {
    const c = cenario(modo)
    const alvo = c.adaptador.capturarEscopo('legado-2--ANEXO-1')!

    expect(await c.adaptador.substituir(alvo, '<p>Novo</p>')).toBe(true)

    const conteudos = c.adaptador.listarEscopos().map(escopo => escopo.conteudo)
    expect(conteudos[3]).toBe('<p>Novo</p>')
    expect(conteudos[2]).toBe('<p>Primeiro anexo</p>')
    expect(c.adaptador.lerConteudo(alvo)).toBe('<p>Novo</p>')
    if (modo === 'single') expect(c.atualizarDocumento).toHaveBeenCalledTimes(1)

    c.falso(3).desfazer()
    expect(c.raiz(3).innerHTML).toBe('<p>&nbsp;</p>')
  })

  it('resolve o cursor para a subseção e insere na posição capturada', async () => {
    const c = cenario(modo)
    expect(c.adaptador.capturarPosicao()).toBeNull()
    c.ativar(c.idEditor(1))
    c.falso(1).posicionar(c.raiz(1).querySelector('p')!, 'Avaria')

    expect(c.adaptador.escopoDoCursor()).toBe('veiculo')
    expect(c.adaptador.capturarSelecao()).toMatchObject({ chave: 'veiculo', tipo: 'selecao' })

    const posicao = c.adaptador.capturarPosicao()!
    c.falso(1).posicionar(c.raiz(0).querySelector('p')!)

    expect(await c.adaptador.inserir(posicao, ' grave')).toBe(true)
    const conteudos = c.adaptador.listarEscopos().map(escopo => escopo.conteudo)
    expect(conteudos[1]).toBe('<p>Avaria frontal grave</p>')
    expect(conteudos[0]).toBe('<p>Agrupador</p>')
  })

  it('sem cursor na seção vazia, anexa ao fim dela', async () => {
    const c = cenario(modo)
    const alvo = c.adaptador.capturarEscopo('legado-2--ANEXO-1')!
    expect(alvo.bookmark).toBeNull()

    expect(await c.adaptador.inserir(alvo, '<p>Acréscimo</p>')).toBe(true)

    const conteudos = c.adaptador.listarEscopos().map(escopo => escopo.conteudo)
    expect(conteudos[3]).toBe('<p>&nbsp;</p><p>Acréscimo</p>')
    expect(conteudos[4]).not.toContain('Acréscimo')
    if (modo === 'multi') expect(c.revelar).toHaveBeenCalledWith([3])
  })

  it('destaca o bloco da última seção sem alterar o texto do laudo', async () => {
    const c = cenario(modo)
    const escopo = c.adaptador.listarEscopos()[4]
    const bloco = serializarBlocosContextoIa(escopo.conteudo, escopo.chave, escopo.titulo)
      .find(item => item.texto === 'Fim')!
    Element.prototype.scrollIntoView = vi.fn()
    vi.useFakeTimers()

    expect(await c.adaptador.navegar(bloco, html => html)).toBe(true)

    const { body } = c.falso(4)
    expect(body.querySelector('[data-mce-ia-evidencia]')?.textContent).toBe('Fim')
    expect(body.querySelector('[data-ia-origem]')).toBeNull()
    vi.runAllTimers()
    expect(body.innerHTML).toBe(modo === 'single' ? montarDocumento(secoesBase()) : secoesBase()[4].conteudo)
    expect(c.falso(4).historico).toHaveLength(0)
  })

  it('insere abaixo da ocorrência indicada, mesmo sem a seção montada, e permite desfazer', async () => {
    const c = cenario(modo)

    expect(await c.adaptador.inserirAposFigura('a', '1', '<p>Descrição</p>')).toBe(true)

    expect(Array.from(c.raiz(4).children, filho => filho.getAttribute('data-figure-id') ?? filho.textContent))
      .toEqual(['Intro', '1', 'Descrição', '2', 'Fim'])
    if (modo === 'multi') expect(c.revelar).toHaveBeenCalledWith([4])
    c.falso(4).desfazer()
    expect(c.raiz(4).innerHTML).toBe(secoesBase()[4].conteudo)
  })

  it('insere abaixo do par lado a lado, sem dividir a tabela', async () => {
    const secoes = secoesBase()
    secoes[1].conteudo = '<table data-layout-pares-figuras="true"><tbody><tr>'
      + '<td><figure class="laudo-figure" data-image-id="a" data-figure-id="1"></figure></td>'
      + '<td><figure class="laudo-figure" data-image-id="b" data-figure-id="2"></figure></td></tr></tbody></table><p>Depois</p>'
    const c = cenario(modo, secoes)

    expect(await c.adaptador.inserirAposFigura('a', '1', '<p>Descrição</p>')).toBe(true)

    expect(Array.from(c.raiz(1).children, filho => filho.tagName)).toEqual(['TABLE', 'P', 'P'])
    expect(c.raiz(1).children[1].textContent).toBe('Descrição')
  })

  it('recusa figura trocada, ausente ou ambígua sem alterar o texto', async () => {
    const c = cenario(modo)

    expect(await c.adaptador.inserirAposFigura('b', '1', '<p>x</p>')).toBe(false)
    expect(await c.adaptador.inserirAposFigura('a', '9', '<p>x</p>')).toBe(false)
    expect(await c.adaptador.inserirAposFigura('a', null, '<p>x</p>')).toBe(false)
    expect(c.adaptador.listarEscopos()[4].conteudo).toBe(secoesBase()[4].conteudo)
  })

  it('recusa posição dentro de uma figura, que seria substituída', () => {
    const c = cenario(modo)
    c.ativar(c.idEditor(1))
    const raiz = c.raiz(1)
    raiz.insertAdjacentHTML('beforeend', '<figure class="laudo-figure"><img><figcaption>Figura 01</figcaption></figure>')

    for (const seletor of ['img', 'figcaption']) {
      c.falso(1).posicionar(raiz.querySelector(seletor)!)
      expect(c.adaptador.capturarPosicao()).toBeNull()
    }
    c.falso(1).posicionar(raiz.querySelector('p')!)
    expect(c.adaptador.capturarPosicao()).not.toBeNull()
  })

  it('numera cada ocorrência da figura e recusa seção ausente', () => {
    const c = cenario(modo)

    expect(c.adaptador.rotuloFigura('a', '2')).toBe('Figura 2')
    expect(c.adaptador.capturarEscopo('sumiu')).toBeNull()
  })
})

describe('contrato do editor: diferenças entre os modos', () => {
  it('no documento único, recusa a posição no título da seção', () => {
    const c = cenario('single')
    c.ativar('laudo-single-editor')
    const falso = c.falso(0)
    falso.posicionar(falso.body.querySelector('[data-laudo-secao-header]')!)

    expect(c.adaptador.capturarPosicao()).toBeNull()
  })

  it('por seções, não há alvo que represente o documento inteiro', () => {
    expect(cenario('multi').adaptador.capturarEscopo('documento')).toBeNull()
  })

  it('por seções, revela a subseção junto do agrupador', async () => {
    const c = cenario('multi')

    await c.adaptador.substituir(c.adaptador.capturarEscopo('veiculo')!, '<p>Novo</p>')

    expect(c.revelar).toHaveBeenCalledWith([1, 0])
  })
})
