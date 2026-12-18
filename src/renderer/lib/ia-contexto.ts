import { normalizarHtmlCampo } from '@/lib/campos-reservados'
import { listarNosTexto } from '@/lib/placeholders/aplicacao'
import { criarConsultaPlaceholder } from '@shared/placeholders/registro'
import { lerReferencia, substituirReferencias } from '@shared/placeholders/referencia'
import type { MapaPlaceholdersResolvidos, ValorPlaceholderResolvido } from '@shared/placeholders/tipos'

function converterHtmlEmTexto(valor: string): string {
  const documento = new DOMParser().parseFromString(valor, 'text/html')
  documento.querySelectorAll('br').forEach(quebra => quebra.replaceWith(documento.createTextNode(' ')))
  return documento.body.textContent?.replace(/\s+/g, ' ').trim() || ''
}

function obterPersonalizacao(elemento: HTMLElement): string | null {
  const valor = elemento.getAttribute('data-placeholder-personalizado-html')
  if (!valor) return null
  try { return normalizarHtmlCampo(decodeURIComponent(valor)) } catch { return null }
}

function removerAncorasTabelasPersonalizadas(documento: Document): void {
  documento.querySelectorAll('[data-acao-tabela-placeholder]').forEach(acao => acao.remove())
  documento.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada="true"]').forEach(tabela => {
    const identificador = tabela.getAttribute('data-placeholder-tabela-personalizada-id')
    if (!identificador) return
    Array.from(documento.querySelectorAll<HTMLElement>('[data-placeholder-tabela-personalizada-id]'))
      .filter(elemento => elemento !== tabela && elemento.getAttribute('data-placeholder-tabela-personalizada-id') === identificador)
      .forEach(ancora => ancora.remove())
  })
}

type Consulta = (chave: string) => ValorPlaceholderResolvido | undefined

function descreverValor(chave: string, consultar: Consulta): string {
  const resolvido = consultar(chave)
  if (!resolvido?.preenchido) return `[dado não preenchido: ${chave}]`
  // Valor de texto não passa pelo conversor HTML: `A < B` e marcação digitada ficam literais.
  return resolvido.formato === 'texto'
    ? resolvido.valor.replace(/\s+/g, ' ').trim()
    : converterHtmlEmTexto(resolvido.valor)
}

/** Resolve apenas os nós originais, para que valores já inseridos não sejam varridos de novo. */
function resolverNosTexto(nos: Text[], consultar: Consulta): void {
  nos.forEach(no => {
    if (no.isConnected) no.data = substituirReferencias(no.data, chave => descreverValor(chave, consultar))
  })
}

const CAMPO_PROTEGIDO = '[campo protegido]'

/**
 * Contexto do modo protegido: nenhum campo é resolvido nem sai personalizado. O mascaramento de
 * números, datas e identificadores do texto restante é feito no processo principal.
 */
export function protegerHtmlContextoIa(html: string): string {
  const documento = new DOMParser().parseFromString(html, 'text/html')
  documento.querySelectorAll('[data-placeholder-preview="true"], [data-cond-suprimido="true"], [data-controles-bloco-condicional="true"], [data-acao-bloco-condicional], script, style').forEach(elemento => elemento.remove())
  removerAncorasTabelasPersonalizadas(documento)
  documento.querySelectorAll('[data-placeholder], [data-placeholder-tabela-personalizada="true"]').forEach(elemento => {
    if (elemento.tagName === 'TABLE') {
      const substituto = documento.createElement('p')
      substituto.textContent = CAMPO_PROTEGIDO
      elemento.replaceWith(substituto)
      return
    }
    elemento.textContent = CAMPO_PROTEGIDO
    elemento.removeAttribute('data-placeholder')
    elemento.removeAttribute('data-placeholder-personalizado-html')
  })
  listarNosTexto(documento.body).forEach(no => { no.data = substituirReferencias(no.data, () => CAMPO_PROTEGIDO) })
  return documento.body.innerHTML
}

/** Resolve placeholders preservando a estrutura do HTML para consultas factuais. */
export function resolverHtmlContextoIa(html: string, mapa: MapaPlaceholdersResolvidos): string {
  const documento = new DOMParser().parseFromString(html, 'text/html')
  documento.querySelectorAll('[data-placeholder-preview="true"], [data-cond-suprimido="true"], [data-controles-bloco-condicional="true"], [data-acao-bloco-condicional], script, style').forEach(elemento => elemento.remove())
  removerAncorasTabelasPersonalizadas(documento)
  const consultar = criarConsultaPlaceholder(mapa)
  const nos = listarNosTexto(documento.body)
  documento.querySelectorAll<HTMLElement>('[data-placeholder]').forEach(elemento => {
    const personalizado = obterPersonalizacao(elemento)
    if (personalizado) {
      elemento.innerHTML = personalizado
      nos.push(...listarNosTexto(elemento))
      elemento.removeAttribute('data-placeholder')
      elemento.removeAttribute('data-placeholder-personalizado-html')
      elemento.classList.remove('placeholder-personalizado')
      return
    }
    const chave = lerReferencia(elemento.getAttribute('data-placeholder'))
    if (!chave) return
    elemento.textContent = descreverValor(chave, consultar)
    elemento.removeAttribute('data-placeholder')
  })
  resolverNosTexto(nos, consultar)
  return documento.body.innerHTML
}

/** Decide o que a consulta leva do laudo: no modo protegido, nenhum dado de campo sai da tela. */
export function prepararHtmlContextoIa(html: string, mapa: MapaPlaceholdersResolvidos, protegido: boolean): string {
  return protegido ? protegerHtmlContextoIa(html) : resolverHtmlContextoIa(html, mapa)
}

export function resolverTextoContextoIa(
  html: string,
  mapa: MapaPlaceholdersResolvidos,
): string {
  const documento = new DOMParser().parseFromString(html, 'text/html')
  documento.querySelectorAll('[data-placeholder-preview="true"], [data-cond-suprimido="true"], [data-controles-bloco-condicional="true"], [data-acao-bloco-condicional], script, style').forEach(elemento => elemento.remove())
  removerAncorasTabelasPersonalizadas(documento)
  const consultar = criarConsultaPlaceholder(mapa)
  const nos = listarNosTexto(documento.body)
  documento.querySelectorAll<HTMLElement>('[data-placeholder]').forEach(elemento => {
    const personalizado = obterPersonalizacao(elemento)
    if (personalizado) {
      elemento.textContent = converterHtmlEmTexto(personalizado)
      nos.push(...listarNosTexto(elemento))
      elemento.removeAttribute('data-placeholder')
      return
    }
    const chave = lerReferencia(elemento.getAttribute('data-placeholder'))
    if (!chave) return
    elemento.textContent = descreverValor(chave, consultar)
  })
  resolverNosTexto(nos, consultar)

  return (documento.body.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
}
