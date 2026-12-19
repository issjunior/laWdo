import { describe, expect, it } from 'vitest'
import { marcarValidadeMensagens } from '@/features/ia/conversa-ia'
import {
  assinaturaFigura,
  avaliarFiguras,
  blocoDaFigura,
  inventariarFiguras,
  type FiguraInventariada,
} from '@/features/ia/figuras-consulta'
import { localizarAlvoEvidencia } from '@/lib/ia-evidencia-navegacao'
import { obterModeloIa } from '@shared/catalogos/modelos-ia.catalogo'
import { formatarNumerosFiguras, perguntaTrataDeImagens } from '@shared/ia-figuras-consulta'

const texto = (html: string) => {
  const elemento = document.createElement('div')
  elemento.innerHTML = html
  return elemento.textContent ?? ''
}

const figura = (imagemId: string, legenda = '', atributos = '') => (
  `<figure class="laudo-figure" data-image-id="${imagemId}" ${atributos}><img><figcaption>Figura XX${legenda ? `: ${legenda}` : ''}</figcaption></figure>`
)

const secoes = [
  {
    chave: 'objetivo', indice: 0,
    conteudo: figura('moldura', 'Exemplo', 'data-dummy="true"')
      + figura('a', 'Primeira', 'data-figure-id="oc-a"'),
  },
  {
    chave: 'exames', indice: 1,
    conteudo: `<table data-layout-pares-figuras="true"><tbody><tr><td>${figura('b', '', 'data-figure-id="oc-b"')}</td>`
      + `<td>${figura('c', 'Sem identidade')}</td></tr></tbody></table>`
      + `<div data-cond-suprimido="true">${figura('suprimida', 'Fora')}</div>`
      + `<div data-placeholder-preview="true">${figura('previa', 'Fora')}</div>`
      + figura('a', 'Repetida', 'data-figure-id="oc-b"'),
  },
]

describe('inventário das figuras de uma pergunta', () => {
  it('numera pelo laudo inteiro e lista só o que é foto visível das seções consultadas', () => {
    const figuras = inventariarFiguras(secoes, new Set(['exames']), texto)

    // Moldura de exemplo e figura de outra seção contam no número, mas não entram.
    expect(figuras.map(item => [item.numero, item.imagemId, item.legenda])).toEqual([
      [3, 'b', ''],
      [4, 'c', 'Sem identidade'],
      [7, 'a', 'Repetida'],
    ])
    expect(figuras.every(item => item.secaoChave === 'exames')).toBe(true)
  })

  it('dá chave própria à figura sem identificador ou com identificador repetido', () => {
    const chaves = inventariarFiguras(secoes, new Set(['objetivo', 'exames']), texto).map(item => item.chave)

    expect(chaves).toEqual(['oc-a', 'oc-b', 'sem-id-4', 'sem-id-7'])
  })

  it('não altera a assinatura quando só a numeração muda', () => {
    const antes = inventariarFiguras([secoes[1]], new Set(['exames']), texto)
    const depois = inventariarFiguras(secoes, new Set(['exames']), texto)
    const assinaturas = (lista: FiguraInventariada[]) => lista.map(item => assinaturaFigura(item.chave, item.imagemId, item.legenda))

    expect(depois.map(item => item.numero)).not.toEqual(antes.map(item => item.numero))
    expect(assinaturas(depois)).toEqual(assinaturas(antes))
  })
})

const gemini = obterModeloIa('gemini', 'gemini-3.5-flash-lite')
const qwen = obterModeloIa('groq', 'qwen/qwen3.8-27b')
const semVisao = obterModeloIa('groq', 'openai/gpt-oss-120b')

const inventariadas = (quantidade: number): FiguraInventariada[] => Array.from({ length: quantidade }, (_, indice) => ({
  chave: `oc-${indice + 1}`, numero: indice + 1, legenda: '', imagemId: `img-${indice + 1}`, secaoChave: 'exames',
}))

const avaliar = (extra: Partial<Parameters<typeof avaliarFiguras>[0]> = {}) => avaliarFiguras({
  figuras: inventariadas(4),
  modelo: gemini,
  modeloCompativel: null,
  protegido: false,
  contextoExigeDivisao: false,
  qualidadeSalva: 'economica',
  preferencia: null,
  ...extra,
})!

const preferencia = { escopo: 'documento', modelo: null, incluir: null, chaves: null, manterOriginal: false }

describe('decisão do que segue com a pergunta', () => {
  it('não oferece nada quando o contexto não tem figuras', () => {
    expect(avaliarFiguras({ figuras: [], modelo: gemini, modeloCompativel: null, protegido: false, contextoExigeDivisao: false, qualidadeSalva: 'economica', preferencia: null })).toBeNull()
  })

  it('começa com todas quando cabem no modelo', () => {
    expect(avaliar()).toMatchObject({ incluir: true, cabemTodas: true, incluidas: ['oc-1', 'oc-2', 'oc-3', 'oc-4'], motivo: null })
  })

  it('começa desligado acima do limite e respeita a escolha do perito', () => {
    expect(avaliar({ modelo: qwen })).toMatchObject({ incluir: false, cabemTodas: false, incluidas: [], limite: 3 })
    expect(avaliar({ modelo: qwen, preferencia: { ...preferencia, incluir: true } }))
      .toMatchObject({ incluir: true, incluidas: [] })
    expect(avaliar({ modelo: qwen, preferencia: { ...preferencia, incluir: true, chaves: ['oc-2', 'sumiu'] } }))
      .toMatchObject({ incluidas: ['oc-2'] })
  })

  it.each([
    ['no Modo protegido', { protegido: true }, 'protegido'],
    ['em modelo sem visão', { modelo: semVisao }, 'sem_visao'],
    ['quando o texto será dividido', { contextoExigeDivisao: true }, 'contexto_grande'],
  ])('não inclui figuras %s, mesmo que pedidas', (_cenario, extra, motivo) => {
    expect(avaliar({ ...extra, preferencia: { ...preferencia, incluir: true, chaves: ['oc-1'] } }))
      .toMatchObject({ incluir: false, incluidas: [], motivo })
  })

  it('só sugere outro modelo quando falta visão', () => {
    expect(avaliar({ modelo: semVisao, modeloCompativel: qwen }).modeloCompativel).toMatchObject({ id: qwen.id })
    expect(avaliar({ modelo: semVisao, modeloCompativel: qwen, protegido: true }).modeloCompativel).toBeNull()
  })

  it('propõe a econômica para várias figuras originais', () => {
    expect(avaliar({ qualidadeSalva: 'original' })).toMatchObject({ qualidade: 'economica', qualidadeSalva: 'original' })
    expect(avaliar({ qualidadeSalva: 'original', preferencia: { ...preferencia, manterOriginal: true } }).qualidade).toBe('original')
    expect(avaliar({ qualidadeSalva: 'original', preferencia: { ...preferencia, incluir: true, chaves: ['oc-1'] } }).qualidade).toBe('original')
  })
})

describe('evidência de figura', () => {
  const [primeira] = inventariadas(1)
  const bloco = blocoDaFigura({ ...primeira, legenda: 'Vista' }, { id: 'exames', titulo: 'Exames' }, 0)

  it('avisa quando a foto ou a legenda muda', () => {
    const marcar = (assinatura: string) => marcarValidadeMensagens(
      [{ id: 'm', role: 'assistant', content: 'r', timestamp: 1, evidencias: [bloco] }],
      new Set(['exames']),
      () => new Set([assinatura]),
    )[0].evidenciasDesatualizadas ?? []

    expect(marcar(assinaturaFigura('oc-1', 'img-1', 'Vista'))).toEqual([])
    expect(marcar(assinaturaFigura('oc-1', 'img-1', 'Vista alterada'))).toEqual([bloco.id])
    expect(marcar(assinaturaFigura('oc-1', 'img-trocada', 'Vista'))).toEqual([bloco.id])
  })

  it('leva à ocorrência citada, ou a outra com a mesma foto', () => {
    const raiz = document.createElement('div')
    raiz.innerHTML = figura('img-1', 'Outra', 'data-figure-id="oc-0"') + figura('img-1', 'Vista', 'data-figure-id="oc-1"')
    const [outra, citada] = raiz.querySelectorAll('figure')

    expect(localizarAlvoEvidencia(raiz, bloco)).toBe(citada)
    citada.remove()
    expect(localizarAlvoEvidencia(raiz, bloco)).toBe(outra)
    outra.remove()
    expect(localizarAlvoEvidencia(raiz, bloco)).toBe(raiz)
  })
})

describe('texto sobre figuras', () => {
  it('resume trechos seguidos de números', () => {
    expect(formatarNumerosFiguras([7, 1, 2, 3, 9, 10])).toBe('1–3, 7, 9, 10')
  })

  it('reconhece a pergunta que trata de imagens', () => {
    expect(perguntaTrataDeImagens('O que aparece nas fotos?')).toBe(true)
    expect(perguntaTrataDeImagens('Quantas armas foram examinadas?')).toBe(false)
  })
})
