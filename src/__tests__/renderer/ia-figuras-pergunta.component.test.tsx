import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AssistenteIaPanel } from '@/components/ai/AssistenteIaPanel'
import type { ChatMessage } from '@/components/ai/tipos-conversa'
import type { FigurasPerguntaIa } from '@shared/types/ia.types'

beforeEach(() => {
  Object.assign(window.ipcAPI, {
    configuracao: { obter: vi.fn().mockResolvedValue({ success: true, data: null }) },
    ia: { copiarResposta: vi.fn().mockResolvedValue({ success: true }) },
  })
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(cleanup)

const item = (numero: number, imagemId = `img-${numero}`) => ({ chave: `oc-${numero}`, numero, legenda: `Vista ${numero}`, imagemId })

const figuras: FigurasPerguntaIa = {
  itens: [item(1), item(2), item(3), item(4, 'img-1')],
  incluir: false,
  incluidas: [],
  limite: 2,
  cabemTodas: false,
  motivo: null,
  qualidade: 'economica',
  qualidadeSalva: 'economica',
  modeloCompativel: null,
}

function montar(figurasPergunta: FigurasPerguntaIa | null, mensagens: ChatMessage[] = []) {
  const acoes = {
    onDefinirFiguras: vi.fn(),
    onDefinirQualidadeFiguras: vi.fn(),
    onSelecionarModelo: vi.fn(),
    onReenviarMensagem: vi.fn(),
  }
  render(
    <AssistenteIaPanel
      secaoTitulo="Laudo inteiro"
      editorId="laudo-single-editor"
      messages={mensagens}
      onSendMessage={vi.fn()}
      onApplyResponse={vi.fn()}
      figurasPergunta={figurasPergunta}
      {...acoes}
    />,
  )
  return acoes
}

const controle = () => screen.getByRole('checkbox', { name: /^Incluir figuras/ })

describe('figuras antes do envio', () => {
  it('não mostra o controle sem figuras no contexto', () => {
    montar(null)

    expect(screen.queryByRole('checkbox', { name: /^Incluir figuras/ })).not.toBeInTheDocument()
  })

  it('começa desligado acima do limite e sugere incluir quando a pergunta fala de imagens', () => {
    const acoes = montar(figuras)

    expect(controle()).not.toBeChecked()
    expect(screen.getByText(/o modelo aceita 2 imagens/)).toBeInTheDocument()
    expect(screen.queryByText(/marque Incluir figuras/)).not.toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox', { name: 'Pergunta ao assistente IA' }), { target: { value: 'O que aparece nas fotos?' } })
    expect(screen.getByText(/marque Incluir figuras/)).toBeInTheDocument()

    fireEvent.click(controle())
    expect(acoes.onDefinirFiguras).toHaveBeenCalledWith(true)
  })

  it('trava a escolha no limite, sem contar de novo a foto repetida', () => {
    const acoes = montar({ ...figuras, incluir: true, incluidas: ['oc-1', 'oc-2'] })

    expect(screen.getByText('Ficam de fora: Figuras 3, 4.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Escolher' }))

    expect(screen.getByRole('checkbox', { name: /Figura 3/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: /Figura 4/ }))
    expect(acoes.onDefinirFiguras).toHaveBeenCalledWith(true, ['oc-1', 'oc-2', 'oc-4'])
  })

  it('avisa da qualidade Econômica e permite manter a Original', () => {
    const acoes = montar({ ...figuras, incluir: true, incluidas: ['oc-1'], qualidadeSalva: 'original' })

    fireEvent.click(screen.getByRole('button', { name: 'Manter Original' }))

    expect(acoes.onDefinirQualidadeFiguras).toHaveBeenCalledWith(true)
  })

  it('oferece outro modelo só quando há um compatível', () => {
    const acoes = montar({ ...figuras, motivo: 'sem_visao', modeloCompativel: { id: 'modelo-visao', rotulo: 'Modelo com visão' } })

    expect(controle()).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Usar Modelo com visão' }))

    expect(acoes.onSelecionarModelo).toHaveBeenCalledWith('modelo-visao')
  })

  it('explica o Modo protegido sem sugerir outro modelo', () => {
    montar({ ...figuras, motivo: 'protegido' })

    expect(controle()).toBeDisabled()
    expect(screen.getByText(/Modo protegido não envia imagens/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Usar / })).not.toBeInTheDocument()
  })
})

describe('figuras na conversa', () => {
  const resposta = (figurasConsulta: ChatMessage['figurasConsulta']): ChatMessage => ({
    id: 'r', role: 'assistant', content: 'Resposta', timestamp: 1, figurasConsulta,
  })

  it.each([
    [{ enviadas: [1, 2], fora: [], qualidade: 'economica' as const }, 'Enviadas 2 de 2 figuras (Econômica).'],
    [{ enviadas: [1], fora: [2, 3, 4], qualidade: 'alta' as const }, 'Enviadas 1 de 4 figuras (Alta). Ficaram de fora: Figuras 2–4.'],
    [{ enviadas: [], fora: [1, 2] }, 'Respondida só com texto e legendas: as 2 figuras não foram enviadas.'],
  ])('diz na resposta o que foi enviado', (figurasConsulta, esperado) => {
    montar(null, [resposta(figurasConsulta)])

    expect(screen.getByText(esperado)).toBeInTheDocument()
  })

  it('oferece repetir ou enviar sem a figura ilegível', () => {
    const acoes = montar(null, [{
      id: 'p', role: 'user', content: 'O que aparece?', timestamp: 1, permiteReenvio: true, figurasIlegiveis: [3],
    }])

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar sem a Figura 3' }))

    expect(acoes.onReenviarMensagem.mock.calls).toEqual([['p'], ['p', true]])
  })
})
