import { describe, expect, it } from 'vitest'
import type { MetadadosIntegracaoGdl, PecaB602 } from '../../shared/types/b602-gdl.types'
import type { REPFormData } from '../../renderer/components/rep/exam-fields/types'
import { b602Service, getGroupCount } from '../../renderer/components/rep/exam-fields/services/b602.service'
import {
  deserializeCamposEspecificos,
  serializeCamposEspecificos,
} from '../../renderer/components/rep/exam-fields'
import {
  extrairMetadadosIntegracaoGdl,
  extrairPecasB602,
} from '../../renderer/components/rep/exam-fields/integracao-gdl-b602.utils'

function criarFormulario(campos: Partial<REPFormData>): REPFormData {
  return new Proxy(
    campos,
    {
      get(alvo, propriedade: string) {
        return alvo[propriedade] ?? ''
      },
    },
  ) as REPFormData
}

describe('b602Service', () => {
  it('persiste e reabre a Unidade Policial preenchida a partir do Solicitante', () => {
    const serializado = b602Service.serialize(
      criarFormulario({ b602_solicitante_nome: 'UNIDADE POLICIAL TESTE' }),
    )

    expect(serializado).toMatchObject({
      b602: { solicitante_nome: 'UNIDADE POLICIAL TESTE' },
    })
    expect(b602Service.deserialize(serializado)).toMatchObject({
      b602_solicitante_nome: 'UNIDADE POLICIAL TESTE',
    })
  })

  it('faz round-trip canônico de peças e metadados sem recriar arrays legados', () => {
    const peca: PecaB602 = {
      idLocal: 'peca-gdl-1',
      origem: 'gdl',
      alteradaLocalmente: false,
      codPecaGdl: 1001,
      tipoCodigo: '476',
      tipoPeca: 'CARABINA(S)',
      comuns: {
        identificacao: 'CARABINA TESTE',
        quantidade: 1,
        unidadeMedida: 'UNIDADE',
        quantidadeDescricao: '',
        examinadoInLoco: false,
        materialIncinerado: 'N',
        dataEntrada: '',
        lacreEntrada: '',
        lacreSaida: '',
        dataLiberacao: '',
        codigoVestigio: '',
        consumida: 'N',
        observacao: '',
      },
      personalizados: { '476:numero-serie': 'ABC123' },
      extrasGdl: {},
    }
    const metadados: MetadadosIntegracaoGdl = {
      origemInicial: 'gdl',
      dadosSolicitacao: {
        orgao: 'UNIDADE POLICIAL TESTE',
        responsavel: 'RESPONSÁVEL TESTE',
        autoridade: 'AUTORIDADE TESTE',
        origensDisponiveis: [{ tipo: 'BO', numero: '123/2026' }],
      },
      dadosInvestigacao: {
        envolvidos: ['ENVOLVIDO TESTE'],
        boletinsOcorrencia: [{ tipo: 'BO', numero: '123/2026' }],
        inqueritosPoliciais: [],
      },
    }
    const formulario = criarFormulario({
      b602_solicitante_nome: 'UNIDADE POLICIAL TESTE',
      b602_material_enc_0_natureza: 'Arma',
      b602_cartuchos_toggle: 'on',
      b602_estojos_toggle: 'on',
      b602_armas_toggle: 'on',
      b602_armas_0_tipo: 'Pistola',
    })

    const serializado = serializeCamposEspecificos('B-602', formulario, {
      b602: { pecas: [peca], metadadosIntegracaoGdl: metadados },
    })

    expect(serializado).toBeDefined()
    const persistido: unknown = JSON.parse(serializado ?? '')
    expect(persistido).toMatchObject({
      b602: {
        solicitante_nome: 'UNIDADE POLICIAL TESTE',
        pecas: [peca],
      },
      integracaoGdl: metadados,
    })
    expect(persistido).not.toMatchObject({ b602: { material_enc: expect.anything() } })
    expect(persistido).not.toMatchObject({ b602: { cartuchos: expect.anything() } })
    expect(persistido).not.toMatchObject({ b602: { estojos: expect.anything() } })
    expect(persistido).not.toMatchObject({ b602: { armas: expect.anything() } })
    expect(extrairPecasB602(serializado)).toEqual([peca])
    expect(extrairMetadadosIntegracaoGdl(serializado)).toEqual(metadados)
    expect(deserializeCamposEspecificos('B-602', serializado)).toMatchObject({
      b602_solicitante_nome: 'UNIDADE POLICIAL TESTE',
    })
  })
})

describe('contagem de armas no menu B-602', () => {
  const arma = (idLocal: string, tipoCodigo: string, tipoPeca: string) => ({
    idLocal, origem: 'gdl', alteradaLocalmente: false, tipoCodigo, tipoPeca,
    comuns: { quantidade: 1 }, personalizados: {}, extrasGdl: {},
  })

  it('conta as armas de b602.pecas, formato gravado pelo cadastro atual', () => {
    const dados = { pecas: [arma('1', '104', 'PISTOLA(S)'), arma('2', '17', 'CARTUCHO(S)'), arma('3', '104', 'PISTOLA(S)')] }
    expect(getGroupCount('b602_arma_', dados)).toBe(2)
  })

  it('continua contando a lista antiga quando não há pecas', () => {
    expect(getGroupCount('b602_arma_', { armas: [{ tipo: 'Pistola' }] })).toBe(1)
    expect(getGroupCount('b602_arma_', undefined)).toBe(0)
  })
})
