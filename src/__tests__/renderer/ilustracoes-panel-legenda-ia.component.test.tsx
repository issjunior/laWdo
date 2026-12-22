import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { IlustracoesPanel, type ImagemLaudo } from '@/components/laudo/IlustracoesPanel'
import type { AcoesLegendaIa } from '@/components/laudo/useGeracaoLegendaIa'
import { MENSAGEM_DESCRICAO_IA_BLOQUEADA, MENSAGEM_LEGENDA_IA_BLOQUEADA } from '@shared/types/ia.types'
import type { ResultadoFiguraIa } from '@shared/types/ia-figuras.types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() } }))

const ipcApiOriginal = window.ipcAPI

const figura: ImagemLaudo = {
  id: 'figura-1',
  url: 'data:image/png;base64,AA==',
  thumbnailUrl: 'data:image/png;base64,AA==',
  legenda: 'Figura de teste',
  numero_figura: 1,
  sequencia: 1,
  created_at: '2026-12-02T00:00:00.000Z',
}

type Gerar = AcoesLegendaIa['gerar']
const resposta = (texto: string): ResultadoFiguraIa => ({ tipo: 'texto', texto })

const montarAcoes = (gerar: Gerar, aplicar: AcoesLegendaIa['aplicar'] = vi.fn().mockResolvedValue(true)) => (
  { gerar, aplicar, cancelar: vi.fn() }
)

const renderizar = async (legendaIa: AcoesLegendaIa, opcoes: {
  bloqueada?: boolean; figuras?: ImagemLaudo[]; descrever?: (id: string, ocorrenciaId?: string) => void
} = {}) => {
  const tela = render(<IlustracoesPanel laudoId="laudo-1" onInsertImage={vi.fn()} onRefreshHtml={vi.fn()}
    onUpdateLegendaInEditor={vi.fn()} figurasNoEditor={opcoes.figuras ?? [figura]} legendaIa={legendaIa}
    onDescreverFigura={opcoes.descrever} legendaIaBloqueada={opcoes.bloqueada} />)
  await act(async () => { await Promise.resolve() })
  return tela
}

const botaoGerar = () => screen.getByRole('button', { name: 'Gerar legenda com IA' })
const campoLegenda = () => screen.getByPlaceholderText('Descreva a figura...')
const desfazerDoAviso = () => {
  const [, opcoes] = vi.mocked(toast.success).mock.calls.at(-1)!
  return (opcoes as { action: { label: string; onClick: () => void } }).action
}

describe('legenda com IA no painel de ilustrações', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear()
    vi.mocked(toast.success).mockClear()
    Object.defineProperty(window, 'ipcAPI', {
      value: {
        ...ipcApiOriginal,
        desempenho: { registrar: vi.fn() },
        ilustracoes: {
          listarImagens: vi.fn().mockResolvedValue({ success: true, data: [] }),
          obterMiniaturas: vi.fn().mockResolvedValue({ success: true, data: [] }),
          atualizarLegenda: vi.fn().mockResolvedValue({ success: true }),
        },
      },
      writable: true,
    })
  })

  afterAll(() => {
    Object.defineProperty(window, 'ipcAPI', { value: ipcApiOriginal, writable: true })
  })

  it('aplica na ocorrência indicada, comparando com a legenda lida no clique', async () => {
    const acoes = montarAcoes(vi.fn().mockResolvedValue(resposta('Vista lateral da arma apreendida')))
    await renderizar(acoes, { figuras: [{ ...figura, ocorrenciaId: 'a' }, { ...figura, ocorrenciaId: 'b', legenda: 'Segunda ocorrência' }] })

    fireEvent.click(screen.getAllByRole('button', { name: 'Gerar legenda com IA' })[1])

    await waitFor(() => expect(acoes.aplicar).toHaveBeenCalledWith('figura-1', 'Segunda ocorrência', 'Vista lateral da arma apreendida', 'b'))
    expect(acoes.gerar).toHaveBeenCalledWith('figura-1', undefined)
    expect(toast.success).toHaveBeenCalledWith('Legenda aplicada à Figura 2.', expect.anything())
  })

  it('desfaz trocando de volta somente se a legenda aplicada ainda estiver lá', async () => {
    const aplicar = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await renderizar(montarAcoes(vi.fn().mockResolvedValue(resposta('Legenda nova')), aplicar))
    fireEvent.click(botaoGerar())
    await waitFor(() => expect(toast.success).toHaveBeenCalled())

    const desfazer = desfazerDoAviso()
    expect(desfazer.label).toBe('Desfazer')
    await act(async () => { desfazer.onClick() })

    expect(aplicar).toHaveBeenLastCalledWith('figura-1', 'Legenda nova', 'Figura de teste', undefined)
    expect(toast.error).toHaveBeenCalledWith('A legenda mudou depois; nada foi desfeito.')
  })

  it('não sobrescreve uma edição feita durante a geração', async () => {
    let concluir: (resultado: ResultadoFiguraIa) => void = () => {}
    const acoes = montarAcoes(vi.fn(() => new Promise<ResultadoFiguraIa>(resolver => { concluir = resolver })))
    await renderizar(acoes)

    fireEvent.click(botaoGerar())
    fireEvent.change(campoLegenda(), { target: { value: 'Texto do perito' } })
    await act(async () => { concluir(resposta('Sugestão da IA')) })

    expect(acoes.aplicar).not.toHaveBeenCalled()
    expect(campoLegenda()).toHaveValue('Texto do perito')
    expect(screen.getByLabelText('Legenda sugerida')).toHaveValue('Sugestão da IA')

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(acoes.aplicar).toHaveBeenCalledWith('figura-1', 'Texto do perito', 'Sugestão da IA', undefined))
  })

  it('mantém a proposta quando o documento já não confere', async () => {
    await renderizar(montarAcoes(vi.fn().mockResolvedValue(resposta('Sugestão da IA')), vi.fn().mockResolvedValue(false)))

    fireEvent.click(botaoGerar())

    await waitFor(() => expect(screen.getByLabelText('Legenda sugerida')).toHaveValue('Sugestão da IA'))
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('não aplica sozinha uma sugestão acima do limite', async () => {
    const acoes = montarAcoes(vi.fn().mockResolvedValue({ tipo: 'excesso', texto: 'Texto longo demais', limite: 2 }))
    await renderizar(acoes)

    fireEvent.click(botaoGerar())

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('limite de 2 palavras'))
    expect(acoes.aplicar).not.toHaveBeenCalled()
    expect(campoLegenda()).toHaveValue('Figura de teste')
  })

  it('explica a ocupação junto ao botão e permite cancelar ou aguardar', async () => {
    const gerar = vi.fn().mockResolvedValueOnce({ tipo: 'ocupada' }).mockResolvedValue(resposta('Depois da espera'))
    const acoes = montarAcoes(gerar)
    await renderizar(acoes)

    fireEvent.click(botaoGerar())
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Há outra operação de IA em andamento.'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar operação' }))
    expect(acoes.cancelar).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Aguardar' }))
    await waitFor(() => expect(acoes.aplicar).toHaveBeenCalledWith('figura-1', 'Figura de teste', 'Depois da espera', undefined), { timeout: 4_000 })
  })

  it('oferece um modelo com visão do mesmo provedor', async () => {
    const gerar = vi.fn()
      .mockResolvedValueOnce({ tipo: 'modelo_incompativel', mensagem: 'O modelo selecionado não analisa imagens.', modelo: { id: 'modelo-visao', rotulo: 'Modelo Visão' } })
      .mockResolvedValue(resposta('Com o outro modelo'))
    await renderizar(montarAcoes(gerar))

    fireEvent.click(botaoGerar())
    fireEvent.click(await screen.findByRole('button', { name: 'Usar Modelo Visão' }))

    await waitFor(() => expect(gerar).toHaveBeenLastCalledWith('figura-1', 'modelo-visao'))
  })

  it('pede a descrição da ocorrência clicada', async () => {
    const descrever = vi.fn()
    await renderizar(montarAcoes(vi.fn()), { descrever, figuras: [{ ...figura, ocorrenciaId: 'a' }] })

    fireEvent.click(screen.getByRole('button', { name: 'Descrever figura 1 com IA' }))

    expect(descrever).toHaveBeenCalledWith('figura-1', 'a')
  })

  it('desativa os botões no Modo protegido e informa onde reativar', async () => {
    const acoes = montarAcoes(vi.fn())
    const descrever = vi.fn()
    await renderizar(acoes, { bloqueada: true, descrever })

    const botao = screen.getByRole('button', { name: MENSAGEM_LEGENDA_IA_BLOQUEADA })
    fireEvent.click(botao)

    expect(botao).toBeDisabled()
    expect(botao.parentElement).toHaveAttribute('title', MENSAGEM_LEGENDA_IA_BLOQUEADA)
    expect(screen.getByRole('button', { name: MENSAGEM_DESCRICAO_IA_BLOQUEADA })).toBeDisabled()
    expect(acoes.gerar).not.toHaveBeenCalled()
  })

  it('exibe o motivo da falha em vez de ignorar o clique', async () => {
    await renderizar(montarAcoes(vi.fn().mockResolvedValue({ tipo: 'erro', mensagem: 'A chave de API foi recusada pelo provedor.' })))

    fireEvent.click(botaoGerar())

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('A chave de API foi recusada pelo provedor.'))
    expect(campoLegenda()).toHaveValue('Figura de teste')
    await waitFor(() => expect(botaoGerar()).toBeEnabled())
  })
})
