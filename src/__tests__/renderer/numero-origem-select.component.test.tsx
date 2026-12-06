import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Form, FormField, FormItem } from '@/components/forms/form'
import { NumeroOrigemSelect } from '@/components/rep/exam-fields/numero-origem-select'
import type { ReferenciaOrigemGdl } from '@shared/types/b602-gdl.types'

const ORIGENS: ReferenciaOrigemGdl[] = [
  { tipo: 'BO', numero: '100/2026' },
  { tipo: 'BO/PM', numero: '100/2026' },
  { tipo: 'BOC', numero: '200/2026' },
]

function renderizar(valor: string, referencias: ReferenciaOrigemGdl[]) {
  const onValorChange = vi.fn()
  function Formulario() {
    const form = useForm({ defaultValues: { numero: valor } })
    return (
      <Form {...form}>
        <FormField control={form.control} name="numero" render={() => (
          <FormItem>
            <NumeroOrigemSelect rotulo="Nº BO" placeholder="Número" valor={valor} referencias={referencias} onValorChange={onValorChange} />
          </FormItem>
        )} />
      </Form>
    )
  }
  render(<Formulario />)
  return onValorChange
}

afterEach(cleanup)

describe('seletor de número de BO/IP', () => {
  it('sem origens do GDL é um campo de texto', () => {
    const onValorChange = renderizar('', [])
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText('Número'), { target: { value: '55' } })
    expect(onValorChange).toHaveBeenCalledWith('55')
  })

  it('mostra a origem do valor salvo sem alterar o formulário na abertura', () => {
    const onValorChange = renderizar('100/2026', ORIGENS)
    expect(screen.getByRole('combobox')).toHaveTextContent('BO, BO/PM — 100/2026')
    expect(screen.queryByPlaceholderText('Número')).not.toBeInTheDocument()
    expect(onValorChange).not.toHaveBeenCalled()
  })

  it('preserva em preenchimento manual o valor que não veio das origens', () => {
    const onValorChange = renderizar('999/2020', ORIGENS)
    expect(screen.getByRole('combobox')).toHaveTextContent('Preenchimento manual')
    expect(screen.getByPlaceholderText('Número')).toHaveValue('999/2020')
    expect(onValorChange).not.toHaveBeenCalled()
  })
})
