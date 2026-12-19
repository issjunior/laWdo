import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DialogoReescritaIa } from '@/components/ai/DialogoReescritaIa'
import { InstrucaoReescritaIaCard } from '@/components/ai/InstrucaoReescritaIaCard'
import { INSTRUCAO_REESCRITA_IA_PADRAO, type InstrucaoReescritaIa } from '@shared/types/ia-reescrita.types'

afterEach(cleanup)

const AVISO = 'Confira os dados antes de substituir.'

function Revisao({ proposto, onConfirmar = () => undefined }: { proposto: string; onConfirmar?: () => void }) {
  const [texto, setTexto] = useState(proposto)
  return (
    <DialogoReescritaIa
      htmlOriginal="<p>O orifício mede 10 mm.</p>"
      htmlProposto={`<p>${texto}</p>`}
      fragmentosOriginais={[{ id: 'texto-0', texto: 'O orifício mede 10 mm.' }]}
      fragmentosPropostos={[{ id: 'texto-0', texto }]}
      onAlterarFragmento={(_id, novo) => setTexto(novo)}
      onOpenChange={() => undefined}
      onConfirmar={onConfirmar}
    />
  )
}

describe('revisão da reescrita', () => {
  const editar = (texto: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Editar proposta' }))
    fireEvent.change(screen.getByLabelText('Trecho 1 da proposta'), { target: { value: texto } })
    fireEvent.click(screen.getByRole('button', { name: 'Concluir edição' }))
  }

  it('refaz o alerta de dados conforme a proposta é editada', () => {
    const onConfirmar = vi.fn()
    render(<Revisao proposto="O orifício possui 10 mm." onConfirmar={onConfirmar} />)
    expect(screen.queryByText(AVISO)).toBeNull()

    editar('O orifício possui 12 mm.')
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(screen.getByText('Saíram: 10 mm')).toBeTruthy()
    expect(screen.getByText('Entraram: 12 mm')).toBeTruthy()

    editar('O orifício apresenta 10 mm.')
    expect(screen.queryByText(AVISO)).toBeNull()
    expect(onConfirmar).not.toHaveBeenCalled()
  })
})

describe('instrução de redação da reescrita', () => {
  const salvar = vi.fn()

  function Cartao({ inicial }: { inicial: InstrucaoReescritaIa }) {
    const [instrucao, setInstrucao] = useState(inicial)
    return <InstrucaoReescritaIaCard instrucao={instrucao} onChange={setInstrucao} podeSalvar estadoLeitura={null} />
  }

  const montar = (instrucao: string) => {
    salvar.mockReset().mockResolvedValue({ success: true })
    Object.assign(window, { ipcAPI: { configuracao: { salvar } } })
    render(<Cartao inicial={{ versao: 1, instrucao }} />)
    return screen.getByLabelText('Instrução de redação') as HTMLTextAreaElement
  }

  const botaoSalvar = () => screen.getByRole('button', { name: 'Salvar instrução de reescrita' }) as HTMLButtonElement

  it('salva a instrução editada e restaura o padrão', async () => {
    const campo = montar('Seja breve.')
    fireEvent.change(campo, { target: { value: 'Use frases curtas.' } })
    fireEvent.click(botaoSalvar())

    await waitFor(() => expect(salvar).toHaveBeenCalledWith(
      'instrucao_reescrita_ia',
      JSON.stringify({ versao: 1, instrucao: 'Use frases curtas.' }),
      'json',
      'Instrução de redação da reescrita',
    ))

    fireEvent.click(screen.getByRole('button', { name: 'Restaurar padrão da reescrita' }))
    expect(campo.value).toBe(INSTRUCAO_REESCRITA_IA_PADRAO.instrucao)
  })

  it('não salva instrução vazia', () => {
    montar('   ')

    expect(botaoSalvar().disabled).toBe(true)
    fireEvent.click(botaoSalvar())
    expect(salvar).not.toHaveBeenCalled()
  })
})
