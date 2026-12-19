import { useState } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '@/components/ai/tipos-conversa'
import { paraArquivo, useConversaPersistida } from '@/features/ia/useConversaPersistida'
import { esquemaMensagemConversaIa } from '@shared/types/conversa-ia.types'

const carregarConversa = vi.fn()
const gravarConversa = vi.fn()

const mensagem = (id: string): ChatMessage => ({ id, role: 'user', content: `texto ${id}`, timestamp: 1 })
const carregada = (mensagens: ChatMessage[] = [], extras: object = {}) =>
  ({ success: true, data: { mensagens, geracao: 3, persistente: true, ...extras } })
const gravados = () => gravarConversa.mock.calls.map(chamada => (chamada[2] as ChatMessage[]).map(item => item.id))

beforeEach(() => {
  carregarConversa.mockReset().mockResolvedValue(carregada())
  gravarConversa.mockReset().mockResolvedValue({ success: true })
  Object.assign(window, { ipcAPI: { ia: { carregarConversa, gravarConversa } } })
})

afterEach(cleanup)

function montar() {
  return renderHook(({ laudoId }: { laudoId: string }) => {
    const [mensagens, setMensagens] = useState<ChatMessage[]>([])
    return { mensagens, setMensagens, ...useConversaPersistida(laudoId, mensagens, setMensagens) }
  }, { initialProps: { laudoId: 'laudo' } })
}

type Montado = ReturnType<typeof montar>['result']

const enviar = (result: Montado, id: string) =>
  act(async () => { result.current.setMensagens(atual => [...atual, mensagem(id)]) })

const ids = (result: Montado) => result.current.mensagens.map(item => item.id)

describe('conversa persistida do assistente de IA', () => {
  it('não grava antes de a carga terminar e depois junta o que foi perguntado no intervalo', async () => {
    let responder: (valor: unknown) => void = () => undefined
    carregarConversa.mockReturnValue(new Promise(resolve => { responder = resolve }))
    const { result } = montar()

    await enviar(result, 'nova')
    expect(gravarConversa).not.toHaveBeenCalled()

    await act(async () => { responder(carregada([mensagem('salva')])) })
    expect(ids(result)).toEqual(['salva', 'nova'])
    await waitFor(() => expect(gravarConversa).toHaveBeenCalledTimes(1))
    expect(gravarConversa).toHaveBeenCalledWith('laudo', 3, expect.any(Array))
    expect(gravados()).toEqual([['salva', 'nova']])
  })

  it('não regrava a conversa que acabou de carregar', async () => {
    carregarConversa.mockResolvedValue(carregada([mensagem('salva')]))
    const { result } = montar()

    await waitFor(() => expect(ids(result)).toEqual(['salva']))
    expect(gravarConversa).not.toHaveBeenCalled()
  })

  it('nunca grava sobre o arquivo enquanto a carga falha e recupera ao tentar de novo', async () => {
    carregarConversa.mockRejectedValueOnce(new Error('indisponível'))
    const { result } = montar()
    await waitFor(() => expect(result.current.falha).toContain('carregar'))

    await enviar(result, 'nova')
    expect(gravarConversa).not.toHaveBeenCalled()

    carregarConversa.mockResolvedValue(carregada([mensagem('salva')]))
    await act(async () => { result.current.tentarNovamente() })
    expect(result.current.falha).toBeNull()
    expect(ids(result)).toEqual(['salva', 'nova'])
    await waitFor(() => expect(gravados()).toEqual([['salva', 'nova']]))
  })

  it.each([
    ['resposta de erro', () => gravarConversa.mockResolvedValueOnce({ success: false, error: 'falhou' }), 'Não foi possível salvar'],
    ['exceção', () => gravarConversa.mockRejectedValueOnce(new Error('canal')), 'Não foi possível salvar'],
    ['tamanho excedido', () => gravarConversa.mockResolvedValueOnce({ success: false, error: 'CONVERSA_GRANDE' }), 'grande demais'],
  ])('mostra a falha de gravação por %s e repete sem duplicar mensagens', async (_caso, falhar, aviso) => {
    const { result } = montar()
    await act(async () => {})
    falhar()

    await enviar(result, 'um')
    await waitFor(() => expect(result.current.falha).toContain(aviso))

    await act(async () => { result.current.tentarNovamente() })
    expect(result.current.falha).toBeNull()
    expect(gravados()).toEqual([['um'], ['um']])
    expect(ids(result)).toEqual(['um'])
  })

  it('descarta o que está na tela quando a conversa foi encerrada e recarrega', async () => {
    const { result } = montar()
    await act(async () => {})
    gravarConversa.mockResolvedValueOnce({ success: false, error: 'CONVERSA_ENCERRADA' })
    carregarConversa.mockResolvedValue(carregada([mensagem('restaurada')], { geracao: 4 }))

    await enviar(result, 'antiga')

    await waitFor(() => expect(ids(result)).toEqual(['restaurada']))
    expect(result.current.falha).toBeNull()
    expect(gravados()).toEqual([['antiga']])
  })

  it('não grava conversa de laudo que não a guarda', async () => {
    carregarConversa.mockResolvedValue(carregada([], { persistente: false }))
    const { result } = montar()
    await act(async () => {})

    await enviar(result, 'um')

    expect(gravarConversa).not.toHaveBeenCalled()
  })

  it('não leva ao arquivo miniaturas, alvos de edição nem proposta aplicável de substituição', () => {
    const salvo = paraArquivo({
      ...mensagem('proposta'), role: 'assistant', aplicacao: 'substituir', permiteAplicacao: true,
      conteudoProposto: '<p>proposta</p>', alvo: { id: 'alvo', conteudo: '<p>trecho</p>', tipo: 'selecao' },
      miniatura: 'data:image/png;base64,AAAA', permiteReenvio: true,
    } as ChatMessage)

    expect(salvo).toMatchObject({ aplicacao: undefined, permiteAplicacao: false })
    expect(JSON.stringify(salvo)).not.toMatch(/data:image|<p>|alvo/)
    expect(esquemaMensagemConversaIa.safeParse(salvo).success).toBe(true)
  })
})

describe('figuras na conversa gravada', () => {
  it('grava o resumo do envio e a imagem da evidência, sem o estado de reenvio', () => {
    const arquivo = paraArquivo({
      ...mensagem('m'),
      role: 'assistant',
      figurasConsulta: { enviadas: [1, 2], fora: [3], qualidade: 'economica' },
      figurasIlegiveis: [3],
      permiteReenvio: true,
      evidencias: [{
        id: 'figura-1', tipo: 'figura', ordem: 0, secaoId: 'exames', secaoTitulo: 'Exames', titulo: 'Figura 1',
        texto: 'Vista', ancora: 'oc-1', imagemId: 'img-1',
      }],
    })

    const lida = esquemaMensagemConversaIa.parse(JSON.parse(JSON.stringify(arquivo)))

    expect(lida.figurasConsulta).toEqual({ enviadas: [1, 2], fora: [3], qualidade: 'economica' })
    expect(lida.evidencias?.[0].imagemId).toBe('img-1')
    expect(lida).not.toHaveProperty('figurasIlegiveis')
    expect(lida).not.toHaveProperty('permiteReenvio')
    expect(JSON.stringify(lida)).not.toContain('data:image')
  })
})
