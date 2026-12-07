import { describe, expect, it } from 'vitest'
import { listarItensLacreB602, projetarB602ParaLaudo } from '@shared/utils/b602-pecas-projecao'
import type { PecaB602 } from '@shared/types/b602-gdl.types'

function criarPeca(sobrescritas: Partial<PecaB602> = {}): PecaB602 {
  return {
    idLocal: 'peca-1',
    origem: 'gdl',
    alteradaLocalmente: false,
    tipoCodigo: '104',
    tipoPeca: 'PISTOLA(S)',
    comuns: {
      identificacao: 'Pistola apreendida',
      quantidade: 1,
      unidadeMedida: 'UNIDADES',
      quantidadeDescricao: '',
      examinadoInLoco: false,
      materialIncinerado: 'N',
      dataEntrada: '',
      lacreEntrada: 'LACRE-1',
      lacreSaida: '',
      dataLiberacao: '',
      codigoVestigio: '',
      consumida: 'N',
      observacao: '',
    },
    personalizados: {
      '104:marca_arma': '2',
      '104:modelo': 'G3',
      '104:numero_serie': 'ABC123',
      '104:calibre_nominal': '9mm Luger',
      '104:funcionamento': 'Eficiente',
    },
    extrasGdl: {},
    ...sobrescritas,
  }
}

describe('projetarB602ParaLaudo', () => {
  it('deriva material encaminhado e armas da coleção canônica', () => {
    const resultado = projetarB602ParaLaudo({ pecas: [criarPeca()] })

    expect(resultado.materialEncaminhado).toEqual([expect.objectContaining({
      natureza: 'ARMA(S)', tipo: 'PISTOLA(S)', quantidade: '1',
      dito_oficio: 'Pistola apreendida', numero_lacre: 'LACRE-1',
    })])
    expect(resultado.armas).toEqual([expect.objectContaining({
      tipo: 'PISTOLA(S)', marca: 'Taurus', modelo: 'G3', calibre: '9mm Luger',
      numeracao_serie: 'ABC123', funcionamento: 'Eficiente', func_toggle: 'on',
      chaveOrigem: 'peca-1', exibeBlocosPericiais: true,
    })])
  })

  it('deriva estojos canônicos e mantém leitura das coleções legadas', () => {
    const estojo = criarPeca({
      tipoCodigo: '101',
      tipoPeca: 'ESTOJO(S)',
      personalizados: { '101:origem_coleta': '94' },
    })
    const canonico = projetarB602ParaLaudo({ pecas: [estojo] })
    const legado = projetarB602ParaLaudo({
      material_enc: [{ tipo: 'Pistola' }],
      cartuchos: [{ calibre: '.40' }],
      estojos: [{ calibre: '9mm' }],
      armas: [{ tipo: 'Revólver' }],
    })

    expect(canonico.estojos).toEqual([expect.objectContaining({
      quantidade: '1', origem: 'NECRÓPSIA', estojo: 'Pistola apreendida',
    })])
    expect(legado.armas).toEqual([expect.objectContaining({
      tipo: 'Revólver', chaveOrigem: 'legado-1', exibeBlocosPericiais: false,
    })])
  })

  it('deriva cartuchos canônicos para os blocos e tabelas do laudo', () => {
    const cartucho = criarPeca({
      tipoCodigo: '17',
      tipoPeca: 'CARTUCHO(S)',
      comuns: { ...criarPeca().comuns, identificacao: 'Cartucho íntegro', observacao: 'Apreendido' },
      personalizados: {
        '17:calibre_nominal_cartucho': '49',
        '17:marca_cartucho': '1',
      },
    })

    const resultado = projetarB602ParaLaudo({ pecas: [cartucho] })

    expect(resultado.cartuchos).toEqual([expect.objectContaining({
      quantidade: '1', calibre: '.9mm Luger', marca: 'CBC',
      estojo: 'Cartucho íntegro', observacao: 'Apreendido',
    })])
  })

  it('só projeta armas do catálogo e marca todas como elegíveis aos blocos periciais', () => {
    const resultado = projetarB602ParaLaudo({
      pecas: [
        criarPeca({ tipoCodigo: '613', tipoPeca: 'ARMA(S) DE PRESSÃO' }),
        criarPeca({ tipoCodigo: '272', tipoPeca: 'CARREGADOR(ES)' }),
      ],
    })

    expect(resultado.armas).toHaveLength(1)
    expect(resultado.armas[0]).toEqual(expect.objectContaining({
      tipo: 'ARMA(S) DE PRESSÃO', exibeBlocosPericiais: true,
    }))
  })
})

describe('listarItensLacreB602', () => {
  const comLacres = { ...criarPeca().comuns, lacreEntrada: 'LE', lacreSaida: 'LS' }

  it('segue a ordem das peças e não dá lacre de saída ao cartucho', () => {
    const b602 = { pecas: [
      criarPeca({ tipoCodigo: '17', tipoPeca: 'CARTUCHO(S)', comuns: comLacres }),
      criarPeca({ tipoCodigo: '272', tipoPeca: 'CARREGADOR(ES)', comuns: comLacres }),
    ] }

    expect(listarItensLacreB602(b602)).toEqual([
      { tipo: 'CARTUCHO(S)', lacreEntrada: 'LE', lacreSaida: null },
      { tipo: 'CARREGADOR(ES)', lacreEntrada: 'LE', lacreSaida: 'LS' },
    ])
    expect(projetarB602ParaLaudo(b602).materialEncaminhado.map(item => item.tipo))
      .toEqual(['CARTUCHO(S)', 'CARREGADOR(ES)'])
  })

  it('lê apenas o lacre de entrada do material legado', () => {
    expect(listarItensLacreB602({ material_enc: [{ tipo: 'Pistola', numero_lacre: 'L1' }] }))
      .toEqual([{ tipo: 'Pistola', lacreEntrada: 'L1', lacreSaida: null }])
    expect(listarItensLacreB602(undefined)).toEqual([])
  })
})
