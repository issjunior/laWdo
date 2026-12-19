import { describe, expect, it } from 'vitest'
import { compararDadosIa, extrairDadosConferiveisIa } from '@/lib/ia-comparacao'

const semDiferenca = { removidos: [], acrescentados: [], reordenados: false }

describe('conferência dos dados da reescrita', () => {
  it('conta placa e número de processo uma vez cada', () => {
    expect(extrairDadosConferiveisIa('Placa ABC-1D23, processo 1234567-89.2026.8.16.0001.'))
      .toEqual(['ABC-1D23', '1234567-89.2026.8.16.0001'])
  })

  it.each([
    ['unidade separada ou colada', 'Orifício de 10cm.', 'O orifício mede 10 cm.'],
    ['mês capitalizado no início da frase', 'Em março de 2026.', 'Março de 2026 foi a data.'],
    ['somente o texto ao redor', 'Há 3 marcas na porta.', 'A porta apresenta 3 marcas.'],
  ])('não acusa diferença por %s', (_caso, original, proposto) => {
    expect(compararDadosIa(original, proposto)).toEqual(semDiferenca)
  })

  it.each([
    ['unidade trocada', 'Mede 10 cm.', 'Mede 10 mm.', ['10 cm'], ['10 mm']],
    ['data trocada', 'Recebido em 04/08/2026.', 'Recebido em 05/08/2026.', ['04/08/2026'], ['05/08/2026']],
    ['mês trocado', 'Em março de 2026.', 'Em abril de 2026.', ['março'], ['abril']],
    ['número por extenso trocado', 'Foram três disparos.', 'Foram quatro disparos.', ['três'], ['quatro']],
    ['campo automático removido', 'Veículo {{veiculo_placa}} avariado.', 'Veículo avariado.', ['{{veiculo_placa}}'], []],
    ['dado inventado', 'Veículo avariado.', 'Veículo avariado, modelo 2020.', [], ['2020']],
  ])('aponta %s', (_caso, original, proposto, removidos, acrescentados) => {
    expect(compararDadosIa(original, proposto)).toEqual({ removidos, acrescentados, reordenados: false })
  })

  it('avisa quando os mesmos dados trocam de ordem', () => {
    expect(compararDadosIa('Entrada de 10 mm e saída de 25 mm.', 'Entrada de 25 mm e saída de 10 mm.'))
      .toEqual({ removidos: [], acrescentados: [], reordenados: true })
  })
})
