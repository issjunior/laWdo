import { beforeEach, describe, expect, it, vi } from 'vitest'

const listarVinculadasMock = vi.fn()
const obterImagemMock = vi.fn()
const obterMiniaturasMock = vi.fn()

vi.mock('../../main/services/imagem-laudo.service.js', () => ({
  listarIdsImagensVinculadasLaudo: (...args: unknown[]) => listarVinculadasMock(...args),
  obterImagemLaudoPorId: (...args: unknown[]) => obterImagemMock(...args),
  obterMiniaturasImagensLaudo: (...args: unknown[]) => obterMiniaturasMock(...args),
}))

import { ErroFigurasIlegiveis, prepararFigurasConsulta } from '../../main/services/ia-consulta-figuras.service'
import { obterModeloIa } from '../../shared/catalogos/modelos-ia.catalogo'
import type { BlocoContextoIa } from '../../shared/types/ia.types'

const gemini = obterModeloIa('gemini', 'gemini-3.5-flash-lite')
const qwen = obterModeloIa('groq', 'qwen/qwen3.8-27b')

const figura = (numero: number, imagemId = `img-${numero}`) => ({ blocoId: `figura-${numero}`, imagemId })

const bloco = (numero: number): BlocoContextoIa => ({
  id: `figura-${numero}`, tipo: 'figura', ordem: numero, secaoId: 'secao-0', secaoTitulo: 'Exames',
  titulo: `Figura ${numero}`, texto: 'Legenda', ancora: `oc-${numero}`, imagemId: `img-${numero}`,
})

const preparar = (itens: Array<{ blocoId: string; imagemId: string }>, extra: Partial<Parameters<typeof prepararFigurasConsulta>[0]> = {}) => (
  prepararFigurasConsulta({
    laudoId: 'laudo-1',
    itens,
    blocos: itens.map((_, indice) => bloco(indice + 1)),
    modelo: gemini,
    qualidadeSalva: 'economica',
    manterOriginal: false,
    verificarCancelamento: () => undefined,
    ...extra,
  })
)

describe('figuras de uma consulta', () => {
  beforeEach(() => {
    listarVinculadasMock.mockReset().mockImplementation(async (_laudo: string, ids: string[]) => new Set(ids))
    obterImagemMock.mockReset().mockImplementation(async (_laudo: string, id: string) => ({
      id, mimeType: 'image/jpeg', tamanho: 10, dataUri: `data:image/jpeg;base64,original-${id}`,
    }))
    obterMiniaturasMock.mockReset().mockImplementation(async (_laudo: string, ids: string[]) => (
      ids.map(id => ({ id, thumbnailDataUri: `data:image/jpeg;base64,${id}` }))
    ))
  })

  it('pede as miniaturas em blocos de 30 e preserva a ordem do laudo', async () => {
    const itens = Array.from({ length: 65 }, (_, indice) => figura(indice + 1))

    const { imagens } = await preparar(itens)

    expect(obterMiniaturasMock.mock.calls.map(chamada => (chamada[1] as string[]).length)).toEqual([30, 30, 5])
    expect(imagens.map(imagem => imagem.figuras[0].blocoId)).toEqual(itens.map(item => item.blocoId))
  })

  it('envia uma vez a foto repetida, com os rótulos de todas as ocorrências', async () => {
    // Mesma imagem em duas figuras, e a mesma foto registrada com outro identificador.
    obterMiniaturasMock.mockImplementation(async (_laudo: string, ids: string[]) => (
      ids.map(id => ({ id, thumbnailDataUri: `data:image/jpeg;base64,${id === 'copia' ? 'img-1' : id}` }))
    ))

    const { imagens } = await preparar([figura(1), figura(2, 'img-1'), figura(3, 'copia')])

    expect(imagens).toHaveLength(1)
    expect(imagens[0].figuras.map(item => item.rotulo)).toEqual(['Figura 1', 'Figura 2', 'Figura 3'])
  })

  it.each([
    ['sem vínculo com o laudo', () => listarVinculadasMock.mockResolvedValue(new Set(['img-1']))],
    ['arquivo que a redução não lê', () => obterMiniaturasMock.mockResolvedValue([{ id: 'img-1', thumbnailDataUri: 'data:image/jpeg;base64,a' }])],
  ])('não entrega nada quando há figura %s, e diz qual é', async (_cenario, simular) => {
    simular()

    const erro = await preparar([figura(1), figura(2)]).catch((e: unknown) => e)

    expect(erro).toBeInstanceOf(ErroFigurasIlegiveis)
    expect((erro as ErroFigurasIlegiveis).blocos).toEqual(['figura-2'])
  })

  it('não lê imagem sem vínculo com o laudo', async () => {
    listarVinculadasMock.mockResolvedValue(new Set())

    await expect(preparar([figura(1)], { qualidadeSalva: 'original' })).rejects.toThrow('FIGURA_ILEGIVEL')

    expect(obterImagemMock).not.toHaveBeenCalled()
  })

  it('usa o original com uma figura e propõe a econômica com várias', async () => {
    await expect(preparar([figura(1)], { qualidadeSalva: 'original' })).resolves.toMatchObject({ qualidade: 'original' })
    expect(obterMiniaturasMock).not.toHaveBeenCalled()

    await expect(preparar([figura(1), figura(2)], { qualidadeSalva: 'original' })).resolves.toMatchObject({ qualidade: 'economica' })
    expect(obterMiniaturasMock).toHaveBeenCalledWith('laudo-1', ['img-1', 'img-2'], { larguraMaxima: 512, qualidadeJpeg: 70 })

    await expect(preparar([figura(1), figura(2)], { qualidadeSalva: 'original', manterOriginal: true }))
      .resolves.toMatchObject({ qualidade: 'original' })
  })

  it('recusa mais imagens distintas do que o modelo aceita', async () => {
    await expect(preparar([1, 2, 3, 4].map(numero => figura(numero)), { modelo: qwen })).rejects.toThrow('REQUISICAO_GRANDE')
    await expect(preparar([figura(1), figura(2), figura(3), figura(4, 'img-1')], { modelo: qwen })).resolves.toMatchObject({ qualidade: 'economica' })
  })

  it('para entre os blocos de miniaturas quando a operação é cancelada', async () => {
    let cancelada = false
    obterMiniaturasMock.mockImplementation(async () => { cancelada = true; return [] })

    await expect(preparar(Array.from({ length: 40 }, (_, indice) => figura(indice + 1)), {
      verificarCancelamento: () => { if (cancelada) throw new Error('CANCELADO') },
    })).rejects.toThrow('CANCELADO')

    expect(obterMiniaturasMock).toHaveBeenCalledTimes(1)
  })
})
