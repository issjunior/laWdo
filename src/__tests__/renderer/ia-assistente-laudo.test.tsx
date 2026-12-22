import { webcrypto } from 'node:crypto'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Editor } from 'tinymce'
import { useAssistenteIaLaudo, type EntradaAssistenteIaLaudo } from '@/features/ia/useAssistenteIaLaudo'
import {
  aplicarAtualizacaoPainelIa,
  atualizacaoPainelIaValida,
  type AtualizacaoPainelIa,
  type EstadoPainelIa,
} from '@shared/types/ia.types'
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
  const container = document.createElement('div')
  container.innerHTML = '<iframe data-diagnostico-pronto="true"></iframe>'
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
    getContainer: () => container,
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
  act(() => assistente.painel().onSendMessage('Quais avarias?'))
}

// O foco define onde as respostas entram; o contexto começa no laudo inteiro.
const abrirNaSecaoDoCursor = (assistente: ReturnType<typeof montar>) => {
  act(() => assistente.falso.focar())
  act(() => assistente.result.current.abrir())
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
    // Dois cliques antes de a tela refletir o primeiro inserem uma vez só.
    act(() => {
      assistente.painel().onApplyResponse(assistente.painel().messages[1])
      assistente.painel().onApplyResponse(assistente.painel().messages[1])
    })
    falso.posicionar(falso.paragrafos[0])

    await waitFor(() => expect(assistente.painel().messages[1].inseridaEm).toBe('cursor'))
    expect(assistente.registrarAlteracao).toHaveBeenCalledTimes(1)
    expect(assistente.result.current.dialogos.respostaPendente).toBeNull()
    expect(falso.paragrafos[1].textContent?.match(/Resposta/g)).toHaveLength(1)
    expect(falso.paragrafos[0].textContent).toBe('Primeiro')
  })

  it('pede a posição do cursor em vez de ignorar a inserção', async () => {
    const assistente = montar()
    act(() => assistente.result.current.abrir())
    act(() => assistente.painel().onSelecionarEscopo(-1))
    perguntar(assistente)
    await aguardarResposta(assistente)

    act(() => assistente.painel().onApplyResponse(assistente.painel().messages[1]))

    expect(assistente.painel().error).toContain('Posicione o cursor')
    expect(assistente.painel().messages[1].inseridaEm).toBeUndefined()
  })

  it('reinicia a conversa e a memória ao trocar de laudo', async () => {
    const assistente = montar()
    abrirNaSecaoDoCursor(assistente)
    perguntar(assistente)
    await aguardarResposta(assistente)

    act(() => assistente.trocarLaudo('laudo-2'))
    expect(assistente.painel().messages).toHaveLength(0)
    abrirNaSecaoDoCursor(assistente)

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
    abrirNaSecaoDoCursor(assistente)
    perguntar(assistente)
    await waitFor(() => expect(consultar).toHaveBeenCalledTimes(1))

    act(() => assistente.trocarLaudo('laudo-2'))
    await act(async () => responder())

    expect(assistente.painel().messages).toHaveLength(0)
    expect(assistente.painel().loading).toBe(false)
  })
})

describe('figuras no assistente', () => {
  const descreverImagem = vi.fn()
  const FIGURA = '<figure class="laudo-figure" data-image-id="foto" data-figure-id="f1"><img><figcaption>Figura 01</figcaption></figure>'

  const respostaFigura = (pedido: { operationId: string }, extras: Record<string, unknown> = {}) => ({
    success: true,
    data: { operationId: pedido.operationId, descricao: 'Objeto escuro.', miniaturaDataUri: 'data:,', limitePalavras: 100, excedeuLimite: false, ...extras },
  })

  beforeEach(() => {
    descreverImagem.mockReset()
    descreverImagem.mockImplementation(async (pedido: { operationId: string }) => respostaFigura(pedido))
    Object.assign(window.ipcAPI.ia, {
      descreverImagem,
      obterContexto: vi.fn(async () => ({ success: true, data: { provedor: 'groq', modelo: 'openai/gpt-oss-120b' } })),
    })
  })

  const comFigura = () => {
    const assistente = montar()
    assistente.falso.editor.getBody().insertAdjacentHTML('beforeend', FIGURA)
    return assistente
  }

  const descrever = async (assistente: ReturnType<typeof montar>) => {
    act(() => assistente.result.current.descreverFiguraDoLaudo('foto', 'f1'))
    await waitFor(() => expect(assistente.painel().messages).toHaveLength(2))
    return assistente.painel().messages[1]
  }

  it('descreve a figura pedida em Ilustrações e insere o texto editado abaixo dela', async () => {
    const assistente = comFigura()
    const proposta = await descrever(assistente)

    expect(proposta).toMatchObject({ acao: 'descrever_imagem', content: 'Objeto escuro.' })
    expect(assistente.painel().messages[0].content).toBe('Descrever Figura 1')
    expect(assistente.registrarAlteracao).not.toHaveBeenCalled()

    act(() => assistente.painel().onInserirDescricao(proposta.id, 'abaixo', 'Texto revisado.'))

    await waitFor(() => expect(assistente.registrarAlteracao).toHaveBeenCalledTimes(1))
    expect(assistente.falso.editor.getBody().querySelector('figure + p')?.textContent).toBe('Texto revisado.')

    // Uma descrição entra uma vez só, por qualquer dos dois destinos, até o perito liberar.
    const mensagem = () => assistente.painel().messages.find((item: { id: string }) => item.id === proposta.id)
    expect(mensagem()?.inseridaEm).toBe('abaixo')
    await act(async () => assistente.painel().onInserirDescricao(proposta.id, 'abaixo', 'Texto revisado.'))
    await act(async () => assistente.painel().onInserirDescricao(proposta.id, 'cursor', 'Texto revisado.'))
    expect(assistente.registrarAlteracao).toHaveBeenCalledTimes(1)

    act(() => assistente.painel().onLiberarInsercao(proposta.id))
    expect(mensagem()?.inseridaEm).toBeUndefined()
    await act(async () => assistente.painel().onInserirDescricao(proposta.id, 'abaixo', 'Texto revisado.'))
    expect(assistente.registrarAlteracao).toHaveBeenCalledTimes(2)
  })

  it('não insere no cursor quando ele está dentro de uma figura', async () => {
    const assistente = comFigura()
    const proposta = await descrever(assistente)
    act(() => assistente.falso.focar())
    assistente.falso.posicionar(assistente.falso.editor.getBody().querySelector('img')!)

    act(() => assistente.painel().onInserirDescricao(proposta.id, 'cursor', 'Texto.'))

    await waitFor(() => expect(assistente.painel().error).toContain('fora de figuras'))
    expect(assistente.registrarAlteracao).not.toHaveBeenCalled()
    // A recusa não consome a inserção: o outro destino continua disponível.
    await act(async () => assistente.painel().onInserirDescricao(proposta.id, 'abaixo', 'Texto.'))
    expect(assistente.registrarAlteracao).toHaveBeenCalledTimes(1)
  })

  it('responde ocupado durante uma consulta, sem interrompê-la, e permite cancelá-la', async () => {
    consultar.mockImplementation(() => new Promise(() => undefined))
    const assistente = comFigura()
    abrirNaSecaoDoCursor(assistente)
    perguntar(assistente)
    await waitFor(() => expect(consultar).toHaveBeenCalled())

    await expect(assistente.result.current.gerarLegendaImagem('foto')).resolves.toEqual({ tipo: 'ocupada' })
    act(() => assistente.result.current.descreverFiguraDoLaudo('foto', 'f1'))

    expect(descreverImagem).not.toHaveBeenCalled()
    expect(assistente.painel().loading).toBe(true)
    expect(assistente.painel().error).toContain('operação de IA em andamento')
    await act(() => assistente.result.current.cancelarOperacaoEmAndamento())
    expect(window.ipcAPI.ia.cancelar).toHaveBeenCalledWith(consultar.mock.calls[0][0].operationId)
  })

  it('devolve o excesso e oferece modelo com visão do mesmo provedor', async () => {
    const assistente = comFigura()
    await waitFor(() => expect(assistente.painel().opcoesModelo.length).toBeGreaterThan(0))

    descreverImagem.mockImplementationOnce(async pedido => respostaFigura(pedido, { excedeuLimite: true, limitePalavras: 1 }))
    await expect(assistente.result.current.gerarLegendaImagem('foto'))
      .resolves.toEqual({ tipo: 'excesso', texto: 'Objeto escuro.', limite: 1 })

    descreverImagem.mockResolvedValueOnce({ success: false, error: 'MODELO_INCOMPATIVEL' })
    await expect(assistente.result.current.gerarLegendaImagem('foto'))
      .resolves.toMatchObject({ tipo: 'modelo_incompativel', modelo: { id: 'qwen/qwen3.8-27b' } })
    expect(descreverImagem).toHaveBeenLastCalledWith(expect.objectContaining({ modo: 'legenda', modelo: 'openai/gpt-oss-120b' }))

    // O modelo aceito vale para os próximos pedidos de figura, sem trocar o das respostas de texto.
    await assistente.result.current.gerarLegendaImagem('foto', 'qwen/qwen3.8-27b')
    await assistente.result.current.gerarLegendaImagem('foto')
    expect(descreverImagem).toHaveBeenLastCalledWith(expect.objectContaining({ modelo: 'qwen/qwen3.8-27b' }))
    expect(assistente.painel().modeloSelecionado).toBe('openai/gpt-oss-120b')
  })
})

describe('reescrita sem trecho selecionado', () => {
  const planejar = vi.fn()
  const executar = vi.fn()
  const MENSAGEM = 'Selecione no laudo o trecho que deseja reescrever.'

  const preparar = () => {
    planejar.mockReset()
    executar.mockReset()
    let comandar: (comando: unknown) => void = () => undefined
    let pronto: (sessionId: string) => void = () => undefined
    Object.assign(window.ipcAPI.ia, {
      planejar,
      executar,
      onPainelComando: (acao: typeof comandar) => { comandar = acao; return () => undefined },
      onPainelPronto: (acao: typeof pronto) => { pronto = acao; return () => undefined },
    })
    const assistente = montar()
    act(() => assistente.falso.focar())
    act(() => assistente.result.current.abrir())
    return { assistente, comandar: (comando: unknown) => comandar(comando), pronto: () => pronto('sessao') }
  }

  const esperarRecusa = async (assistente: ReturnType<typeof montar>) => {
    await waitFor(() => expect(assistente.painel().error).toBe(MENSAGEM))
    expect(planejar).not.toHaveBeenCalled()
    expect(executar).not.toHaveBeenCalled()
    expect(assistente.painel().messages).toHaveLength(0)
  }

  it('não envia nada a partir do painel encaixado', async () => {
    const { assistente } = preparar()

    await act(async () => assistente.painel().onExecutarAcao('reescrever'))

    await esperarRecusa(assistente)
  })

  it('não envia nada a partir do painel destacado', async () => {
    const { assistente, comandar, pronto } = preparar()
    act(() => assistente.painel().onDestacar())
    // Comandos só valem depois de a janela avisar que está pronta.
    act(() => pronto())

    await act(async () => comandar({ tipo: 'executar_acao', acao: 'clareza' }))

    await esperarRecusa(assistente)
  })
})

describe('figuras nas perguntas', () => {
  interface PedidoComFiguras extends PedidoConsulta {
    blocos: Array<{ id: string; tipo: string; texto: string }>
    figuras?: { itens: Array<{ blocoId: string; imagemId: string }> }
  }

  const figura = (numero: number) => (
    `<figure class="laudo-figure" data-image-id="foto-${numero}" data-figure-id="f${numero}"><img><figcaption>Figura 0${numero}: Vista ${numero}</figcaption></figure>`
  )
  const pedido = (indice: number) => consultar.mock.calls[indice][0] as PedidoComFiguras
  const enviadas = (indice: number) => pedido(indice).figuras?.itens.map(item => item.imagemId)

  beforeEach(() => {
    Object.assign(window.ipcAPI.ia, {
      obterContexto: vi.fn(async () => ({ success: true, data: { provedor: 'gemini', modelo: 'gemini-3.5-flash-lite' } })),
    })
  })

  const comFiguras = async () => {
    const assistente = montar()
    assistente.falso.editor.getBody().insertAdjacentHTML('beforeend', figura(1) + figura(2))
    abrirNaSecaoDoCursor(assistente)
    await waitFor(() => expect(assistente.painel().figurasPergunta?.incluidas).toEqual(['f1', 'f2']))
    return assistente
  }

  const falhar = (error: string, extras: object = {}) => consultar.mockResolvedValueOnce({ success: false, error, ...extras })
  const perguntas = (assistente: ReturnType<typeof montar>) => assistente.painel().messages.filter(item => item.role === 'user')

  it('envia as figuras do contexto e registra o envio na resposta', async () => {
    const assistente = await comFiguras()

    perguntar(assistente)
    await aguardarResposta(assistente)

    expect(enviadas(0)).toEqual(['foto-1', 'foto-2'])
    expect(pedido(0).blocos.filter(bloco => bloco.tipo === 'figura').map(bloco => bloco.texto)).toEqual(['Vista 1', 'Vista 2'])
    expect(assistente.painel().messages[1].figurasConsulta).toEqual({ enviadas: [1, 2], fora: [], qualidade: 'economica' })
    expect(assistente.registrarAlteracao).not.toHaveBeenCalled()
  })

  it('diz que respondeu só com texto quando o perito desliga as figuras', async () => {
    const assistente = await comFiguras()

    act(() => assistente.painel().onDefinirFiguras(false))
    perguntar(assistente)
    await aguardarResposta(assistente)

    expect(enviadas(0)).toEqual([])
    expect(assistente.painel().messages[1].figurasConsulta).toEqual({ enviadas: [], fora: [1, 2] })
  })

  it('identifica a figura ilegível e a deixa de fora no reenvio, sem repetir a pergunta', async () => {
    const assistente = await comFiguras()
    falhar('FIGURA_ILEGIVEL', { figurasIlegiveis: ['figura-2'] })

    perguntar(assistente)
    await waitFor(() => expect(perguntas(assistente)[0]?.figurasIlegiveis).toEqual([2]))
    expect(assistente.painel().error).toContain('Figura 2')

    await act(async () => assistente.painel().onReenviarMensagem(perguntas(assistente)[0].id, true))
    await aguardarResposta(assistente)

    expect(enviadas(1)).toEqual(['foto-1'])
    expect(perguntas(assistente)).toHaveLength(1)
    expect(perguntas(assistente)[0].permiteReenvio).toBe(false)
    expect(assistente.painel().messages[1].figurasConsulta).toMatchObject({ enviadas: [1], fora: [2] })
  })

  it('oferece nova tentativa só para falha transitória', async () => {
    const assistente = await comFiguras()
    falhar('SEM_CONEXAO')

    perguntar(assistente)
    await waitFor(() => expect(perguntas(assistente)[0]?.permiteReenvio).toBe(true))
    await act(async () => assistente.painel().onReenviarMensagem(perguntas(assistente)[0].id))
    await aguardarResposta(assistente)

    expect(enviadas(1)).toEqual(['foto-1', 'foto-2'])
    expect(perguntas(assistente)).toHaveLength(1)

    falhar('REQUISICAO_GRANDE')
    act(() => assistente.painel().onSendMessage('E as fotos?'))
    await waitFor(() => expect(assistente.painel().error).toContain('excede o tamanho'))
    expect(perguntas(assistente)[1].permiteReenvio).toBeFalsy()
  })

  it('publica à janela destacada atualizações que ela aceita, e obedece aos seus comandos', async () => {
    let comandar: (comando: unknown) => void = () => undefined
    let pronto: (sessionId: string) => void = () => undefined
    let sessao = ''
    const publicadas: AtualizacaoPainelIa[] = []
    Object.assign(window.ipcAPI.ia, {
      onPainelComando: (acao: typeof comandar) => { comandar = acao; return () => undefined },
      onPainelPronto: (acao: typeof pronto) => { pronto = acao; return () => undefined },
      painelAbrir: (id: string) => { sessao = id },
      painelPublicar: (_id: string, atualizacao: AtualizacaoPainelIa) => publicadas.push(structuredClone(atualizacao)),
    })
    const assistente = await comFiguras()
    act(() => assistente.painel().onDestacar())
    act(() => pronto(sessao))

    await act(async () => comandar({ tipo: 'definir_figuras', incluir: true, chaves: ['f2'] }))
    await act(async () => comandar({ tipo: 'enviar_pedido_livre', mensagem: 'O que aparece?' }))
    await aguardarResposta(assistente)

    expect(enviadas(0)).toEqual(['foto-2'])
    let recebido: EstadoPainelIa | null = null
    await waitFor(() => {
      recebido = null
      for (const atualizacao of publicadas) {
        // A janela descarta em silêncio o que não passa na validação.
        expect(atualizacaoPainelIaValida(atualizacao)).toBe(true)
        const resultado = aplicarAtualizacaoPainelIa(recebido, atualizacao)
        expect(resultado.requerRessincronizacao).toBe(false)
        recebido = resultado.estado
      }
      expect(recebido!.mensagens[1]?.figurasConsulta).toMatchObject({ enviadas: [2], fora: [1] })
      expect(recebido!.figurasPergunta?.incluidas).toEqual(['f2'])
    })
  })
})
