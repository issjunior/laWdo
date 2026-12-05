import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXAM_FIELD_MAP, EXAM_MENU_REGISTRY } from '../../renderer/components/rep/exam-fields'
import { PLACEHOLDER_DO_CAMPO } from '../../renderer/lib/placeholders/campos-formulario'
import { PLACEHOLDERS_COMUNS } from '../../shared/catalogos/placeholders-comuns.catalogo'
import { RESOLVEDORES_NATUREZA } from '../../shared/placeholders/naturezas'
import { normalizarChave } from '../../shared/placeholders/referencia'
import { DEFINICOES_PLACEHOLDERS, ehChaveCanonica } from '../../shared/placeholders/registro'
import { CONTEXTOS_GOLDEN } from '../fixtures/placeholders/reps'

describe('consistência do registro de placeholders', () => {
  const canonicas = DEFINICOES_PLACEHOLDERS.map(definicao => normalizarChave(definicao.chave))
  const aliases = DEFINICOES_PLACEHOLDERS.flatMap(definicao => (definicao.aliases ?? []).map(normalizarChave))

  it('não repete chave nem alias e nenhum alias coincide com chave canônica', () => {
    const todas = [...canonicas, ...aliases]
    expect(todas.filter((chave, indice) => todas.indexOf(chave) !== indice)).toEqual([])
  })

  it('tem no registro toda chave oferecida pelos menus e pelo formulário', () => {
    const doMenu = Object.values(EXAM_MENU_REGISTRY).flatMap(secoes => secoes.flatMap(secao => secao.items.flatMap(item => (
      item.type === 'group' ? item.fields.map(campo => `${item.prefix}1${campo.name ? `_${campo.name}` : ''}`) : [item.name]
    ))))
    const chaves = [...doMenu, ...PLACEHOLDERS_COMUNS.map(item => item.chave), ...Object.values(PLACEHOLDER_DO_CAMPO)]
    expect(chaves.filter(chave => !ehChaveCanonica(chave))).toEqual([])
  })
})

describe('naturezas de exame', () => {
  // Local de crime usa só as chaves do núcleo.
  const SEM_CHAVES_PROPRIAS = ['LOC']

  it('toda natureza com formulário tem resolvedor, definições e fixture', () => {
    const comFormulario = Object.keys(EXAM_FIELD_MAP).filter(codigo => !SEM_CHAVES_PROPRIAS.includes(codigo))
    expect(RESOLVEDORES_NATUREZA.map(natureza => natureza.codigo).sort()).toEqual(comFormulario.sort())
    const fixtures = Object.values(CONTEXTOS_GOLDEN).map(contexto => contexto.tipoExameCodigo)
    for (const { codigo, definicoes } of RESOLVEDORES_NATUREZA) {
      expect(definicoes.length, codigo).toBeGreaterThan(0)
      expect(fixtures, codigo).toContain(codigo)
    }
  })
})

describe('gramática das referências', () => {
  // `{{ALIGN:...}}` é diretiva de layout, fora da gramática de placeholders.
  // Barra invertida seguida de duas chaves, com ou sem escape na segunda.
  const PADRAO_PROPRIO = /\\\{\\?\{/
  const raiz = path.resolve(__dirname, '../..')

  it('só referencia.ts contém expressão regular de {{...}}', () => {
    const arquivos = ['main', 'preload', 'renderer', 'shared'].flatMap(pasta => (
      readdirSync(path.join(raiz, pasta), { recursive: true, encoding: 'utf8' })
        .filter(nome => /\.tsx?$/.test(nome))
        .map(nome => path.join(pasta, nome).replaceAll(path.sep, '/'))
    )).filter(nome => !nome.startsWith('renderer/public/') && nome !== 'shared/placeholders/referencia.ts')
    const infratores = arquivos.flatMap(nome => readFileSync(path.join(raiz, nome), 'utf8').split('\n')
      .flatMap((linha, indice) => PADRAO_PROPRIO.test(linha) && !linha.includes('ALIGN') ? [`${nome}:${indice + 1}`] : []))
    expect(infratores).toEqual([])
  })
})
