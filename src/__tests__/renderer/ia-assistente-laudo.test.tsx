import { webcrypto } from 'node:crypto'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Editor } from 'tinymce'
import { useAssistenteIaLaudo, type EntradaAssistenteIaLaudo } from '@/features/ia/useAssistenteIaLaudo'
import type { SecaoEstruturalLaudo } from '@/lib/estrutura-laudo'

interface PedidoConsulta {
  operationId: string
  memoria: unknown[]
}

const respostaDe = (pedido: PedidoConsulta) => ({
  success: true,
  data: { operationId: pedido.operationId, estado: 'respondida', resposta: 'Resposta', modelo: 'modelo', evidencias: [] },
})

const consultar = vi.fn()

beforeEach(() => {
  consultar.mockReset()
  consultar.mockImplementation(async (pedido: PedidoConsulta) => respostaDe(pedido))
  // O setup global substitui `crypto` sem `subtle`, usado na impressão digital do conteúdo.
  vi.stubGlobal('crypto', webcrypto)
  const semEfeito = () => () => undefined
  Object.assign(window, {
    ipcAPI: {
      configuracao: { obter: vi.fn(async () => ({ success: true, data: null })) },
      ia: {
        consultar,
        obterContexto: vi.fn(async () => ({ success: false })),
        cancelar: vi.fn(async () => ({ success: true })),
        onProgresso: semEfeito,
        onProgressoConsulta: semEfeito,
        onPainelPronto: semEfeito,
        onPainelComando: semEfeito,
        onPainelReencaixar: semEfeito,
        onPainelFechado: semEfeito,
        painelFechar: vi.fn(),
        painelPublicar: vi.fn(),
        painelAbrir: vi.fn(),
      },
    },
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function editorFalso() {
  const body = document.createElement('body')
  body.innerHTML = '<p>Primeiro</p><p>Segundo</p>'
  const paragrafos = body.querySelectorAll('p')
  let no: Element = paragrafos[0]
  const eventos = new Map<string, (evento?: unknown) => void>()
  const editor = {
    id: 'secao-0',
    on: (nome: string, acao: (evento?: unknown) => void) => { eventos.set(nome, acao) },
    getBody: () => body,
    getContent: () => body.innerHTML,
    getContainer: () => null,
    setContent: (html: string) => { body.innerHTML = html },
    insertContent: (html: string) => { no.insertAdjacentHTML('beforeend', html) },
    selection: {
      getContent: () => '',
      getBookmark: () => no,
      moveToBookmark: (bookmark: Element) => { no = bookmark },
      getNode: () => no,
    },
    dom: { setHTML: (elemento: Element, html: string) => { elemento.innerHTML = html } },
    undoManager: { transact: (acao: () => void) => acao() },
  }
  return {
    editor: editor as unknown as Editor,
    paragrafos,
    focar: () => eventos.get('focus')?.(),
    posicionar: (elemento: Element) => { no = elemento },
  }
}

function montar() {
  const falso = editorFalso()
  const secoes: SecaoEstruturalLaudo[] = [
    { id: 'exames', nivel: 2, titulo: 'EXAMES', conteudo: '<p>Primeiro</p><p>Segundo</p>' } as SecaoEstruturalLaudo,
  ]
  const registrarAlteracao = vi.fn()
  const entrada: EntradaAssistenteIaLaudo = {
    laudoId: 'laudo-1',
    secoes,
    secoesAtuaisRef: { current: secoes },
    modoEditor: 'multi',
    htmlDocumentoUnico: '',
    mapaPlaceholders: {},
    painelRecolhido: false,
    obterEditor: id => id === 'secao-0' ? falso.editor : null,
    dividirDocumento: (_html, base) => base,
    atualizarDocumentoUnico: vi.fn(),
    atualizarConteudoSecao: vi.fn(),
    revelarSecoes: vi.fn(),
    registrarAlteracao,
    reconciliarImagens: vi.fn(async () => undefined),
    aoExibirPainel: vi.fn(),
  }
  const hook = renderHook(
    (props: EntradaAssistenteIaLaudo) => useAssistenteIaLaudo(props),
    { initialProps: entrada },
  )
  act(() => hook.result.current.registrarEditor(falso.editor, vi.fn()))
  return {
    ...hook,
    falso,
    registrarAlteracao,
    painel: () => hook.result.current.propsPainel,
    trocarLaudo: (laudoId: string) => hook.rerender({ ...entrada, laudoId }),
  }
}

const perguntar = (assistente: ReturnType<typeof montar>) => {
  act(() => assistente.painel().onSendMessage('Quais avarias?', 'perguntar'))
}

const aguardarResposta = (assistente: ReturnType<typeof montar>) => (
  waitFor(() => expect(assistente.painel().messages).toHaveLength(2))
)

describe('controlador do assistente no laudo', () => {
  it('insere a resposta de pergunta na posição do cursor no momento da ação', async () => {
    const assistente = montar()
    const { falso } = assistente
    act(() => falso.focar())
    act(() => assistente.result.current.abrir())
    perguntar(assistente)
    await aguardarResposta(assistente)

    falso.posicionar(falso.paragrafos[1])
    act(() => assistente.painel().onApplyResponse(assistente.painel().messages[1]))
    falso.posicionar(falso.paragrafos[0])
    act(() => assistente.result.current.dialogos.confirmarResposta())

    await waitFor(() => expect(assistente.registrarAlteracao).toHaveBeenCalledTimes(1))
    expect(falso.paragrafos[1].textContent).toContain('Resposta')
    expect(falso.paragrafos[0].textContent).toBe('Primeiro')
  })

  it('pede a posição do cursor em vez de ignorar a inserção', async () => {
    const assistente = montar()
    act(() => assistente.result.current.abrir())
    perguntar(assistente)
    await aguardarResposta(assistente)

    act(() => assistente.painel().onApplyResponse(assistente.painel().messages[1]))

    expect(assistente.painel().error).toContain('Posicione o cursor')
    expect(assistente.result.current.dialogos.respostaPendente).toBeNull()
  })

  it('reinicia a conversa e a memória ao trocar de laudo', async () => {
    const assistente = montar()
    act(() => assistente.result.current.abrir())
    perguntar(assistente)
    await aguardarResposta(assistente)

    act(() => assistente.trocarLaudo('laudo-2'))
    expect(assistente.painel().messages).toHaveLength(0)

    perguntar(assistente)
    await aguardarResposta(assistente)
    expect(consultar.mock.calls[1][0].memoria).toEqual([])
  })

  it('descarta a resposta que chega depois da troca de laudo', async () => {
    let responder: () => void = () => undefined
    consultar.mockImplementation((pedido: PedidoConsulta) => new Promise(resolver => {
      responder = () => resolver(respostaDe(pedido))
    }))
    const assistente = montar()
    act(() => assistente.result.current.abrir())
    perguntar(assistente)
    await waitFor(() => expect(consultar).toHaveBeenCalledTimes(1))

    act(() => assistente.trocarLaudo('laudo-2'))
    await act(async () => responder())

    expect(assistente.painel().messages).toHaveLength(0)
    expect(assistente.painel().loading).toBe(false)
  })
})
