import { DomUtils, parseDocument } from 'htmlparser2'
import { lerReferencia } from '../../shared/placeholders/referencia.js'
import { criarHtmlCampoReservado } from '../../shared/utils/campo-reservado.js'

type No = ReturnType<typeof parseDocument>['children'][number]
type Elemento = ReturnType<typeof DomUtils.findAll>[number]

interface ArmaNoLaudo {
  /** `data-arma-chave`; vazia em laudos antigos. */
  chave: string
  indice: number
  html: string
}

interface GrupoArmas {
  antes: string
  armas: ArmaNoLaudo[]
  depois: string
}

/** Índice inexistente: referência a uma arma que saiu da REP. */
const SEM_ARMA = 0

const ehElemento = (no: No): no is Elemento => 'attribs' in no
const ehGrupo = (no: No) => ehElemento(no) && no.attribs['data-repeat-group'] === 'armas'
const ehTitulo = (item: Elemento) => item.attribs['data-repeat-item'] === 'arma'
const ehChaveEstavel = (chave: string) => Boolean(chave) && !/^legado-\d+$/.test(chave)
const serializar = (nos: No | No[]) => DomUtils.getOuterHTML(nos, { encodeEntities: 'utf8', emptyAttrs: true })

/** Separa o conteúdo por arma, do título de uma até o da próxima. */
function separarArmas(html: string): GrupoArmas {
  const raiz = parseDocument(html).children
  const ultimoGrupo = raiz.map(ehGrupo).lastIndexOf(true)
  const internos = ultimoGrupo < 0 ? raiz : raiz.slice(0, ultimoGrupo + 1)
    .flatMap(no => ehElemento(no) && ehGrupo(no) ? no.children : [no])
  const antes: No[] = []
  const armas: Array<{ chave: string; indice: number; nos: No[] }> = []
  for (const no of internos) {
    const titulo = DomUtils.findOne(ehTitulo, [no])
    // Sem o título, apagado pelo perito, os blocos ainda identificam a primeira arma.
    const marcador = titulo ?? (armas.length ? null : DomUtils.findOne(item => Boolean(item.attribs['data-arma-chave']), [no]))
    if (marcador) {
      const chave = marcador.attribs['data-arma-chave'] || ''
      const repetida = chave ? armas.find(arma => arma.chave === chave) : undefined
      if (repetida) armas.push(...armas.splice(armas.indexOf(repetida), 1))
      else armas.push({ chave, indice: Number(marcador.attribs['data-arma-indice']) || armas.length + 1, nos: titulo ? [] : antes.splice(0) })
    }
    (armas.at(-1)?.nos ?? antes).push(no)
  }
  return {
    antes: serializar(antes).trim(),
    armas: armas.map(({ nos, ...arma }) => ({ ...arma, html: serializar(nos).trim() })),
    depois: ultimoGrupo < 0 ? '' : serializar(raiz.slice(ultimoGrupo + 1)).trim(),
  }
}

/** Relaciona cada arma da REP ao texto já escrito. Sem chave estável, usa a posição, desde que a quantidade não tenha mudado. */
function relacionarArmas(novas: ArmaNoLaudo[], atuais: ArmaNoLaudo[]): Map<ArmaNoLaudo, ArmaNoLaudo> {
  const relacao = new Map<ArmaNoLaudo, ArmaNoLaudo>()
  novas.forEach((nova, posicao) => {
    const porChave = ehChaveEstavel(nova.chave) ? atuais.find(atual => atual.chave === nova.chave) : undefined
    const porPosicao = novas.length === atuais.length && !ehChaveEstavel(atuais[posicao].chave) ? atuais[posicao] : undefined
    const atual = porChave ?? porPosicao
    if (atual) relacao.set(nova, atual)
  })
  return relacao
}

function trocarIndices(html: string, indices: Map<number, number>, proprio?: ArmaNoLaudo, atual?: ArmaNoLaudo): string {
  const referencias = html.replace(/\bb602_arma_(\d+|N)_/g, (original, valor: string) => {
    if (valor === 'N') return proprio ? `b602_arma_${proprio.indice}_` : original
    return `b602_arma_${indices.get(Number(valor)) ?? SEM_ARMA}_`
  })
  if (!proprio || !atual) return referencias
  // As molduras vazias levam o índice da arma e não podem se repetir no laudo.
  return referencias.replace(/(\bdata-image-id="dummy-[^"]*-)(\d+)(-\d+")/g, (original, inicio: string, indice: string, fim: string) => (
    Number(indice) === atual.indice ? `${inicio}${proprio.indice}${fim}` : original
  ))
}

/** Refaz os vínculos com a posição atual, dos quais dependem a condição e a restauração de cada bloco. */
function alinharVinculos(html: string, novas: ArmaNoLaudo[], propria?: ArmaNoLaudo): string {
  const documento = parseDocument(html)
  for (const item of DomUtils.findAll(() => true, documento.children)) {
    const chave = item.attribs['data-arma-chave'] || ''
    const arma = novas.find(nova => nova.chave === chave) ?? (ehChaveEstavel(chave) ? undefined : propria)
    if (!arma) {
      if (ehChaveEstavel(chave)) DomUtils.removeElement(item)
      continue
    }
    if (chave || ehTitulo(item)) {
      item.attribs['data-arma-chave'] = arma.chave
      item.attribs['data-arma-indice'] = String(arma.indice)
    }
    const comIndice = (condicao: string) => condicao.replace(/^b602_arma_(?:\d+|N)_/, `b602_arma_${arma.indice}_`)
    if (item.attribs['data-cond-bloco']) item.attribs['data-cond-bloco'] = comIndice(item.attribs['data-cond-bloco'])
    if (item.attribs['data-cond-origem']) {
      try {
        const origem: unknown = JSON.parse(Buffer.from(item.attribs['data-cond-origem'], 'base64url').toString('utf8'))
        if (Array.isArray(origem) && origem.length === 4 && typeof origem[2] === 'string') {
          item.attribs['data-cond-origem'] = Buffer.from(JSON.stringify([origem[0], arma.chave, comIndice(origem[2]), origem[3]])).toString('base64url')
        }
      } catch { /* Vínculo ilegível: o texto é mantido e só a restauração fica indisponível. */ }
    }
  }
  for (const item of DomUtils.findAll(no => (lerReferencia(no.attribs['data-placeholder']) || '').startsWith(`b602_arma_${SEM_ARMA}_`), documento.children)) {
    const reservado = parseDocument(criarHtmlCampoReservado('Campo de preenchimento manual no laudo: referência a uma arma removida da REP')).children[0]
    if (reservado) DomUtils.replaceElement(item, reservado)
  }
  return serializar(documento.children)
}

/** Acrescenta os blocos cuja condição passou a ser atendida depois da criação do laudo. */
function incluirBlocosAusentes(html: string, htmlModelo: string): string {
  const documento = parseDocument(html)
  const listar = (nos: No[]) => DomUtils.findAll(no => Boolean(no.attribs['data-cond-bloco']), nos)
  const equivale = (a: Elemento, b: Elemento) => a.attribs['data-cond-bloco'] === b.attribs['data-cond-bloco']
    || Boolean(a.attribs['data-bloco-pericial']) && a.attribs['data-bloco-pericial'] === b.attribs['data-bloco-pericial']
  const doModelo = listar(parseDocument(htmlModelo).children)
  doModelo.forEach((bloco, posicao) => {
    const existentes = listar(documento.children)
    if (existentes.some(item => equivale(item, bloco))) return
    const novo = parseDocument(serializar(bloco)).children[0]
    const anterior = doModelo.slice(0, posicao).reverse().flatMap(item => existentes.filter(atual => equivale(atual, item))).at(0)
    const seguinte = doModelo.slice(posicao + 1).flatMap(item => existentes.filter(atual => equivale(atual, item))).at(0)
    if (anterior) DomUtils.append(anterior, novo)
    else if (seguinte) DomUtils.prepend(seguinte, novo)
    else DomUtils.appendChild(documento, novo)
  })
  return serializar(documento.children)
}

/** Recompõe DAS ARMAS mantendo o que o perito escreveu em cada arma que continua na REP. */
export function preservarArmasB602(htmlBase: string, htmlAtual: string): string {
  const novas = separarArmas(htmlBase).armas
  const { antes, armas: atuais, depois } = separarArmas(htmlAtual)
  if (!htmlBase.includes('data-repeat-group="armas"') || novas.length === 0 || atuais.length === 0) return htmlBase

  const relacao = relacionarArmas(novas, atuais)
  const indices = new Map<number, number>()
  for (const [nova, atual] of relacao) indices.set(atual.indice, nova.indice)
  for (const item of DomUtils.findAll(no => Boolean(no.attribs['data-arma-chave']), parseDocument(htmlAtual).children)) {
    const nova = novas.find(arma => ehChaveEstavel(arma.chave) && arma.chave === item.attribs['data-arma-chave'])
    const indice = Number(item.attribs['data-arma-indice'])
    if (nova && indice && !indices.has(indice)) indices.set(indice, nova.indice)
  }

  const mantidas = new Map([...relacao].map(([nova, atual]) => (
    [nova, incluirBlocosAusentes(alinharVinculos(trocarIndices(atual.html, indices, nova, atual), novas, nova), nova.html)]
  )))
  // Uma arma cujo título foi apagado continua dentro do texto da anterior.
  const jaIncluida = (arma: ArmaNoLaudo) => [...mantidas.values()].some(html => html.includes(`data-arma-chave="${arma.chave}"`))
  const partes = novas.flatMap(nova => {
    const mantida = mantidas.get(nova)
    if (mantida !== undefined) return [mantida]
    return jaIncluida(nova) ? [] : [alinharVinculos(nova.html, novas, nova)]
  })

  const base = parseDocument(htmlBase)
  const grupo = DomUtils.findOne(no => no.attribs['data-repeat-group'] === 'armas', base.children)
  if (!grupo) return htmlBase
  const foraDasArmas = (html: string) => html && alinharVinculos(trocarIndices(html, indices), novas)
  grupo.children = []
  const [abertura, fechamento] = serializar(grupo).split(/(?=<\/div>$)/)
  return [abertura, foraDasArmas(antes), ...partes, fechamento, foraDasArmas(depois)].filter(Boolean).join('\n')
}
