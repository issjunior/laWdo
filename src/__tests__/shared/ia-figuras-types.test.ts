import { describe, expect, it } from 'vitest'

import { ehAcaoPainelFiguras } from '@shared/figura/painel'
import {
  INSTRUCOES_FIGURAS_IA_PADRAO,
  contarPalavras,
  instrucoesFigurasIaValidas,
  normalizarTextoFiguraIa,
  resultadoFiguraIaValido,
} from '@shared/types/ia-figuras.types'
import { comandoPainelIaValido } from '@shared/types/ia.types'

describe('contratos de legenda e descrição', () => {
  it('conta palavras ignorando sinais soltos', () => {
    expect(contarPalavras('  Vista lateral — arma nº 2,\ncalibre .38 ')).toBe(7)
    expect(contarPalavras(' — ... ')).toBe(0)
  })

  it('exige limite inteiro positivo e instrução preenchida', () => {
    const comLegenda = (campos: Record<string, unknown>) => ({
      ...INSTRUCOES_FIGURAS_IA_PADRAO, legenda: { ...INSTRUCOES_FIGURAS_IA_PADRAO.legenda, ...campos },
    })

    expect(instrucoesFigurasIaValidas(INSTRUCOES_FIGURAS_IA_PADRAO)).toBe(true)
    for (const campos of [{ maxPalavras: 0 }, { maxPalavras: -1 }, { maxPalavras: 1.5 }, { maxPalavras: '15' }, { maxPalavras: 1_001 }, { instrucao: '  ' }, { instrucao: 'a'.repeat(2_001) }]) {
      expect(instrucoesFigurasIaValidas(comLegenda(campos))).toBe(false)
    }
  })

  it('retira numeração somente da legenda', () => {
    expect(normalizarTextoFiguraIa('Legenda: Fig. 3 - Porta dianteira', 'legenda')).toBe('Porta dianteira')
    expect(normalizarTextoFiguraIa('Figura humana desenhada na parede', 'legenda')).toBe('Figura humana desenhada na parede')
    expect(normalizarTextoFiguraIa('Figura 2: texto\nem duas linhas', 'descricao')).toBe('Figura 2: texto\nem duas linhas')
  })

  it('valida o resultado trocado com a janela destacada', () => {
    expect(resultadoFiguraIaValido({ tipo: 'texto', texto: 'a' })).toBe(true)
    expect(resultadoFiguraIaValido({ tipo: 'modelo_incompativel', modelo: null, mensagem: 'm' })).toBe(true)
    expect(resultadoFiguraIaValido({ tipo: 'excesso', texto: 'a' })).toBe(false)
    expect(resultadoFiguraIaValido({ tipo: 'outro' })).toBe(false)
  })

  it('aceita as novas ações das janelas destacadas somente com os campos certos', () => {
    const solicitar = (operacao: string, ...parametros: unknown[]) => (
      ehAcaoPainelFiguras('solicitarOperacao', ['s', 'laudo', 1, operacao, ...parametros])
    )
    expect(solicitar('generateCaption', 'foto', undefined)).toBe(true)
    expect(solicitar('applyCaption', 'foto', '', 'Nova', 'f1')).toBe(true)
    expect(solicitar('applyCaption', 'foto', 'Antiga')).toBe(false)
    expect(solicitar('describeFigure', 'foto', 'f1')).toBe(true)
    expect(solicitar('cancelAi')).toBe(true)

    const inserir = { tipo: 'inserir_descricao', mensagemId: 'm', destino: 'abaixo', texto: 'Texto' }
    expect(comandoPainelIaValido(inserir)).toBe(true)
    expect(comandoPainelIaValido({ ...inserir, destino: 'topo' })).toBe(false)
    expect(comandoPainelIaValido({ ...inserir, texto: ' ' })).toBe(false)
  })
})
