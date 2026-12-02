import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { IlustracoesPanel, type ImagemLaudo } from '@/components/laudo/IlustracoesPanel'
import { MENSAGEM_LEGENDA_IA_BLOQUEADA } from '@shared/types/ia.types'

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

const renderizar = async (onGerarLegenda: (id: string) => Promise<string | null>, legendaIaBloqueada = false) => {
  render(<IlustracoesPanel laudoId="laudo-1" onInsertImage={vi.fn()} onRefreshHtml={vi.fn()}
    figurasNoEditor={[figura]} onGerarLegenda={onGerarLegenda} legendaIaBloqueada={legendaIaBloqueada} />)
  await act(async () => { await Promise.resolve() })
}

describe('legenda com IA no painel de ilustrações', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear()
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

  it('preenche a legenda da figura com a resposta da IA', async () => {
    const gerar = vi.fn().mockResolvedValue('Vista lateral da arma apreendida')
    await renderizar(gerar)

    fireEvent.click(screen.getByRole('button', { name: 'Gerar legenda com IA' }))

    await waitFor(() => expect(screen.getByPlaceholderText('Descreva a figura...')).toHaveValue('Vista lateral da arma apreendida'))
    expect(gerar).toHaveBeenCalledWith('figura-1')
  })

  it('desativa o botão no Modo protegido e informa onde reativar', async () => {
    const gerar = vi.fn()
    await renderizar(gerar, true)

    const botao = screen.getByRole('button', { name: MENSAGEM_LEGENDA_IA_BLOQUEADA })
    fireEvent.click(botao)

    expect(botao).toBeDisabled()
    expect(botao.parentElement).toHaveAttribute('title', MENSAGEM_LEGENDA_IA_BLOQUEADA)
    expect(gerar).not.toHaveBeenCalled()
  })

  it('exibe o motivo da falha em vez de ignorar o clique', async () => {
    await renderizar(vi.fn().mockRejectedValue(new Error('A chave de API foi recusada pelo provedor.')))

    const botao = screen.getByRole('button', { name: 'Gerar legenda com IA' })
    fireEvent.click(botao)

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('A chave de API foi recusada pelo provedor.'))
    expect(screen.getByPlaceholderText('Descreva a figura...')).toHaveValue('Figura de teste')
    expect(botao).toBeEnabled()
  })
})
