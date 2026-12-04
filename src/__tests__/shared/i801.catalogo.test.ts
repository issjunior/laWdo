import { describe, expect, it } from 'vitest'
import {
  obterCampoPersonalizadoI801PorChaveGdl,
  obterPendenciaPecaI801,
  obterTipoPecaI801PorCodigo,
} from '../../shared/catalogos/i801.catalogo'

describe('catálogo I-801', () => {
  type PecaMinima = {
    tipoCodigo: string
    comuns: { unidadeMedida: string; dataEntrada: string }
  }

  const criarPeca = (sobrescrita: Partial<PecaMinima> = {}): PecaMinima => ({
    tipoCodigo: 'caminhonete',
    comuns: { unidadeMedida: 'UNIDADE', dataEntrada: '2026-10-21' },
    ...sobrescrita,
  })

  it('exige somente os campos obrigatórios do item I-801', () => {
    expect(obterPendenciaPecaI801(criarPeca())).toBeUndefined()
    expect(obterPendenciaPecaI801(criarPeca({ tipoCodigo: '' }))).toBe('Tipo do item obrigatório')
    expect(obterPendenciaPecaI801(criarPeca({ comuns: { unidadeMedida: '', dataEntrada: '2026-10-21' } }))).toBe('Medida obrigatória')
    expect(obterPendenciaPecaI801(criarPeca({ comuns: { unidadeMedida: 'UNIDADE', dataEntrada: '' } }))).toBe('Data de entrada obrigatória')
  })

  it.each([
    ['Placa', 'placa', true],
    ['Chassi Aparente', 'chassi_aparente', true],
    ['anoFabricacao', 'ano_fabricacao', true],
    ['Ano de Fabricação', 'ano_fabricacao', true],
    ['Placa Original', 'placa_original', false],
  ])('reconhece a chave GDL %s', (chave, id, confirmado) => {
    const tipo = obterTipoPecaI801PorCodigo('caminhonete')

    expect(obterCampoPersonalizadoI801PorChaveGdl(tipo, chave)).toMatchObject({ id, mapeamentoApiConfirmado: confirmado })
  })
})
