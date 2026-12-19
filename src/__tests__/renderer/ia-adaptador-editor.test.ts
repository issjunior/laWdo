import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  criarAdaptadorEditorLaudo,
  type EditorLaudoIa,
  type ModoAdaptadorEditor,
  type SecaoLaudoIa,
} from '@/features/ia/adaptador-editor-laudo'
import { extrairFragmentosIa } from '@/features/ia/conteudo-ia'
import { serializarBlocosContextoIa } from '@/lib/ia-consulta-contexto'
import type { FragmentoIa } from '@shared/types/ia.types'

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
  const body = document.createElement('div')
  document.body.append(body)
  body.innerHTML = html
  let no: Element = body
  let selecionado = ''
  // Intervalo parcial, como o da seleção real; sem ele, vale o elemento posicionado inteiro.
  let intervalo: Range | null = null
  const historico: string[] = []
  const editor: EditorLaudoIa = {
    getBody: () => body,
    getContent: () => body.innerHTML,
    setContent: conteudo => { body.innerHTML = conteudo },
    insertContent: conteudo => {
      if (selecionado) no.innerHTML = conteudo
      else no.insertAdjacentHTML('beforeend', conteudo)
    },
    selection: {
      getContent: args => {
        if (!intervalo) return selecionado
        if (args?.format === 'text') return intervalo.toString()
        const recorte = document.createElement('div')
        recorte.append(intervalo.cloneContents())
        return recorte.innerHTML
      },
      getBookmark: () => intervalo?.cloneRange() ?? no,
      moveToBookmark: bookmark => {
        if (bookmark instanceof Range) intervalo = bookmark.cloneRange()
        else {
          intervalo = null
          no = bookmark as Element
        }
      },
      getNode: () => {
        if (!intervalo) return no
        const comum = intervalo.commonAncestorContainer
        return comum instanceof Element ? comum : comum.parentElement!
      },
      getRng: () => {
        if (intervalo) return intervalo.cloneRange()
        const inteiro = document.createRange()
        inteiro.selectNodeContents(no)
        return inteiro
      },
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
    posicionar: (elemento: Element, texto = '') => { intervalo = null; no = elemento; selecionado = texto },
    selecionar: (inicio: [Node, number], fim: [Node, number]) => {
      intervalo = document.createRange()
      intervalo.setStart(...inicio)
      intervalo.setEnd(...fim)
    },
    desfazer: () => { body.innerHTML = historico.pop() ?? body.innerHTML },
  }
}

const fragmento = (texto: string) => [{ id: 'texto-0', texto }]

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

  it('substitui só o trecho selecionado e permite desfazer', async () => {
    const c = cenario(modo)
    c.ativar(c.idEditor(1))
    c.falso(1).posicionar(c.raiz(1).querySelector('p')!, 'Avaria frontal')
    const alvo = c.adaptador.capturarSelecao()!

    expect(await c.adaptador.substituir(alvo, fragmento('Avaria frontal'), fragmento('Avaria traseira'))).toBe(true)

    const conteudos = c.adaptador.listarEscopos().map(escopo => escopo.conteudo)
    expect(conteudos[1]).toBe('<p>Avaria traseira</p>')
    expect(conteudos[0]).toBe('<p>Agrupador</p>')
    if (modo === 'single') expect(c.atualizarDocumento).toHaveBeenCalledTimes(1)

    c.falso(1).desfazer()
    expect(c.raiz(1).innerHTML).toBe('<p>Avaria frontal</p>')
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

  it('numera cada ocorrência da figura', () => {
    expect(cenario(modo).adaptador.rotuloFigura('a', '2')).toBe('Figura 2')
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

  it('por seções, revela a subseção junto do agrupador', async () => {
    const c = cenario('multi')

    c.ativar('secao-1')
    c.falso(1).posicionar(c.raiz(1).querySelector('p')!, 'Avaria')

    await c.adaptador.substituir(c.adaptador.capturarSelecao()!, fragmento('Avaria frontal'), fragmento('Novo'))

    expect(c.revelar).toHaveBeenCalledWith([1, 0])
  })
})

const PLACEHOLDER = '<span contenteditable="false" class="placeholder-tag" data-placeholder="{{veiculo_placa}}">{{veiculo_placa}}</span>'

/** Ponta de seleção logo antes (ou depois) de um trecho que aparece no texto. */
function ponto(raiz: Node, trecho: string, lado: 'antes' | 'depois'): [Node, number] {
  const percurso = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT)
  for (let no = percurso.nextNode() as Text | null; no; no = percurso.nextNode() as Text | null) {
    const posicao = no.data.indexOf(trecho)
    if (posicao >= 0) return [no, lado === 'antes' ? posicao : posicao + trecho.length]
  }
  throw new Error(`Trecho ausente: ${trecho}`)
}

/** Seleciona de um trecho a outro na segunda seção e captura como o controlador faz. */
function selecionarNaSecao(modo: ModoAdaptadorEditor, html: string) {
  const secoes = secoesBase()
  secoes[1].conteudo = html
  const c = cenario(modo, secoes)
  c.ativar(c.idEditor(1))
  const falso = c.falso(1)
  const raiz = c.raiz(1)
  const selecionar = (de: string, ate: string) => {
    falso.selecionar(ponto(raiz, de, 'antes'), ponto(raiz, ate, 'depois'))
  }
  const capturar = () => {
    const alvo = c.adaptador.capturarSelecao()!
    return { alvo, originais: extrairFragmentosIa(alvo.conteudo) }
  }
  return { c, falso, raiz, selecionar, capturar }
}

const propostas = (originais: FragmentoIa[], textos: string[]) => (
  originais.map((original, indice) => ({ id: original.id, texto: textos[indice] }))
)

describe.each<ModoAdaptadorEditor>(['single', 'multi'])('reescrita da seleção no modo %s', modo => {
  it('troca só o texto através de parágrafos, preservando formatação, bordas e o restante', async () => {
    const inicial = '<p>O veículo apresenta avaria frontal.</p>'
      + '<p>O para-choque está <strong>solto</strong> no lado direito.</p><p>Nada mais.</p>'
    const { c, falso, raiz, selecionar, capturar } = selecionarNaSecao(modo, inicial)
    selecionar('avaria', 'no lado')
    const { alvo, originais } = capturar()
    expect(originais.map(item => item.texto)).toEqual(['avaria frontal.', 'O para-choque está ', 'solto', ' no lado'])

    // A IA costuma aparar as pontas: os espaços do laudo precisam sobreviver.
    expect(await c.adaptador.substituir(alvo, originais, propostas(originais, [
      'dano frontal.', 'O parachoque encontra-se', 'desprendido', 'na lateral',
    ]))).toBe(true)

    expect(raiz.innerHTML).toBe('<p>O veículo apresenta dano frontal.</p>'
      + '<p>O parachoque encontra-se <strong>desprendido</strong> na lateral direito.</p><p>Nada mais.</p>')
    falso.desfazer()
    expect(c.raiz(1).innerHTML).toBe(inicial)
  })

  it('mantém o espaço inicial de um trecho escolhido no meio do parágrafo', async () => {
    const { c, raiz, selecionar, capturar } = selecionarNaSecao(modo, '<p>Avaria frontal grave.</p>')
    selecionar(' frontal ', ' frontal ')
    const { alvo, originais } = capturar()
    expect(originais.map(item => item.texto)).toEqual([' frontal '])

    await c.adaptador.substituir(alvo, originais, propostas(originais, ['traseira']))

    expect(raiz.innerHTML).toBe('<p>Avaria traseira grave.</p>')
  })

  it('reúne textos que o editor mantém separados em vários nós', async () => {
    const { c, raiz, selecionar, capturar } = selecionarNaSecao(modo, '<p></p>')
    raiz.querySelector('p')!.append('Avaria ', 'frontal ', 'grave.')
    selecionar('Avaria', 'grave.')
    const { alvo, originais } = capturar()

    expect(await c.adaptador.substituir(alvo, originais, propostas(originais, ['Dano severo.']))).toBe(true)

    expect(raiz.textContent).toBe('Dano severo.')
  })

  it('deixa intacto o campo automático que está inteiro na seleção', async () => {
    const { c, raiz, selecionar, capturar } = selecionarNaSecao(modo, `<p>Placa ${PLACEHOLDER} com avaria.</p>`)
    selecionar('Placa', 'com avaria.')
    expect(c.adaptador.resumirSelecao()?.impedimento).toBeNull()
    const { alvo, originais } = capturar()
    expect(originais.map(item => item.texto)).toEqual(['Placa ', ' com avaria.'])

    await c.adaptador.substituir(alvo, originais, propostas(originais, ['Veículo de placa', 'com dano.']))

    expect(raiz.innerHTML).toBe(`<p>Veículo de placa ${PLACEHOLDER} com dano.</p>`)
  })

  it('recusa a troca quando o texto selecionado não confere, sem alterar nada', async () => {
    const inicial = '<p>Avaria frontal grave.</p>'
    const { c, falso, raiz, selecionar, capturar } = selecionarNaSecao(modo, inicial)
    selecionar('Avaria', 'grave.')
    const { alvo } = capturar()

    for (const texto of ['Avaria lateral grave.', 'Avaria frontal', 'Avaria frontal grave. Extra']) {
      expect(await c.adaptador.substituir(alvo, fragmento(texto), fragmento('Outro'))).toBe(false)
    }
    expect(raiz.innerHTML).toBe(inicial)
    expect(falso.historico).toHaveLength(0)
    expect(c.atualizarDocumento).not.toHaveBeenCalled()
  })

  it.each([
    ['figura', '<p>Antes</p><figure class="laudo-figure"><img><figcaption>Figura 01</figcaption></figure><p>Depois</p>', 'Antes', 'Depois', 'figura'],
    ['duas células', '<table><tbody><tr><td>um</td><td>dois</td></tr></tbody></table>', 'um', 'dois', 'celulas'],
    ['campo automático cortado', `<p>Placa ${PLACEHOLDER} fim</p>`, 'veiculo', 'fim', 'protegida'],
    ['área não editável cortada', '<p>Texto <span contenteditable="false">área fixa</span> fim</p>', 'fixa', 'fim', 'protegida'],
  ])('impede a reescrita com %s', async (_caso, html, de, ate, impedimento) => {
    const { c, falso, selecionar } = selecionarNaSecao(modo, html)
    selecionar(de, ate)

    expect(c.adaptador.resumirSelecao()?.impedimento).toBe(impedimento)
    const alvo = c.adaptador.capturarSelecao()!
    expect(await c.adaptador.substituir(alvo, fragmento('x'), fragmento('y'))).toBe(false)
    expect(falso.historico).toHaveLength(0)
  })

  it('impede a reescrita quando o editor marca várias células', () => {
    const { c, selecionar } = selecionarNaSecao(modo,
      '<table><tbody><tr><td data-mce-selected="1">um</td><td data-mce-selected="1">dois</td></tr></tbody></table>')
    selecionar('um', 'um')

    expect(c.adaptador.resumirSelecao()?.impedimento).toBe('celulas')
  })
})

describe('reescrita da seleção: seções no documento único', () => {
  it.each([
    ['atravessa o título', 'Agrupador', 'Avaria'],
    ['começa no título', 'Do veículo', 'Avaria'],
  ])('impede a seleção que %s', (_caso, de, ate) => {
    const c = cenario('single')
    c.ativar('laudo-single-editor')
    const { body, selecionar } = c.falso(0)
    selecionar(ponto(body, de, 'antes'), ponto(body, ate, 'depois'))

    expect(c.adaptador.resumirSelecao()?.impedimento).toBe('secoes')
  })
})
