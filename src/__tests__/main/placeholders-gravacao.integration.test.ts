import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { app, ipcMain } from 'electron'

interface Resposta {
  success: boolean
  error?: string
  data?: { id: string; chave: string; valor: string; descricao: string | null }
}

interface Linha {
  id: string
  chave: string
  valor: string
  categoria_id: string | null
}

describe('placeholders: persistência sem perda de dados', () => {
  let diretorio = ''
  let fechar: (() => Promise<void>) | undefined
  let consultar: <T>(sql: string, parametros?: unknown[]) => Promise<T[]>
  let executar: (sql: string, parametros?: unknown[]) => Promise<unknown>
  let normalizar: () => Promise<void>
  let reabrirNaVersaoAnterior: () => Promise<void>
  let invocar: (canal: string, ...args: unknown[]) => Promise<Resposta>

  beforeAll(async () => {
    diretorio = await fs.mkdtemp(path.join(os.tmpdir(), 'lawdo-placeholders-'))
    vi.mocked(app.getPath).mockReturnValue(diretorio)
    vi.resetModules()

    const database = await import('../../main/database/index.js')
    const sqlite = await import('../../main/database/sqlite.js')
    fechar = sqlite.closeDatabase
    consultar = sqlite.executeQuery
    executar = sqlite.executeNonQuery
    await database.setupDatabase()

    const migration = await import('../../main/database/placeholders.migration.js')
    normalizar = () => sqlite.withTransaction(migration.normalizarPersistenciaPlaceholders)
    reabrirNaVersaoAnterior = async () => {
      await executar('DELETE FROM schema_version')
      await executar('INSERT INTO schema_version (version) VALUES (52)')
      await database.setupDatabase()
    }

    const handlers = new Map<string, (...args: unknown[]) => Promise<Resposta>>()
    vi.mocked(ipcMain.handle).mockImplementation((canal, handler) => {
      handlers.set(canal, handler as unknown as (...args: unknown[]) => Promise<Resposta>)
    })
    const { registerPlaceholderHandlers } = await import('../../main/ipc/handlers/placeholder.handlers.js')
    registerPlaceholderHandlers()
    const { registerCategoriaHandlers } = await import('../../main/ipc/handlers/categoria-placeholder.handlers.js')
    registerCategoriaHandlers()
    invocar = (canal, ...args) => handlers.get(canal)!({}, ...args)
  }, 60000)

  afterAll(async () => {
    await fechar?.()
    if (diretorio) await fs.rm(diretorio, { recursive: true, force: true })
  })

  it('renomeia a categoria do usuário em conflito, sem apagar nada', async () => {
    const [exame] = await consultar<{ id: string; label: string }>(
      "SELECT id, label FROM categorias_placeholders WHERE id LIKE 'cat-exam-%' LIMIT 1")
    for (const [id, chave, label, original] of [
      ['u-comum', 'minha_comum', 'Perito', 'cat-perito'],
      ['u-exame', 'minha_exame', exame.label, exame.id],
    ]) {
      await executar('DELETE FROM categorias_placeholders WHERE id = ?', [original])
      await executar('INSERT INTO categorias_placeholders (id, chave, label) VALUES (?, ?, ?)', [id, chave, label])
      await executar('INSERT INTO categorias_placeholders (id, chave, label, parent_id) VALUES (?, ?, ?, ?)',
        [`${id}-sub`, `${chave}_sub`, `${label} sub`, id])
      await executar('INSERT INTO placeholders (id, chave, valor, categoria_id) VALUES (?, ?, ?, ?)',
        [`${id}-p`, `${chave}_p`, 'x', id])
    }
    // Conflito só de chave, com a categoria do sistema já existente.
    await executar("UPDATE categorias_placeholders SET chave = 'antiga' WHERE id = 'cat-lacres'")
    await executar("INSERT INTO categorias_placeholders (id, chave, label) VALUES ('u-chave', 'Lacres', 'Meus lacres')")

    await normalizar()
    await normalizar()

    const linhas = await consultar<{ id: string; chave: string; label: string; parent_id: string | null }>(
      'SELECT id, chave, label, parent_id FROM categorias_placeholders')
    const categoria = (id: string) => linhas.find(linha => linha.id === id)

    expect(categoria('cat-perito')?.label).toBe('Perito')
    expect(categoria(exame.id)?.label).toBe(exame.label)
    expect(categoria('u-comum')?.label).toBe('Perito (personalizada)')
    expect(categoria('u-exame')?.label).toBe(`${exame.label} (personalizada)`)
    expect(categoria('u-comum-sub')?.parent_id).toBe('u-comum')
    expect(categoria('cat-lacres')?.chave).toBe('Lacres')
    expect(categoria('u-chave')).toMatchObject({ chave: 'Lacres_personalizada', label: 'Meus lacres' })
    const vinculos = await consultar<{ categoria_id: string }>(
      "SELECT categoria_id FROM placeholders WHERE id IN ('u-comum-p', 'u-exame-p') ORDER BY id")
    expect(vinculos.map(linha => linha.categoria_id)).toEqual(['u-comum', 'u-exame'])
  })

  it('grava o valor como digitado e limita só o tamanho da descrição', async () => {
    const valor = `  A < B > C <b>teste</b> data: javascript: ${'x'.repeat(1200)}  `
    const criado = await invocar('placeholder:create', { chave: ' meu_valor ', valor, descricao: `<i>${'d'.repeat(1200)}` })

    expect(criado.data).toMatchObject({ chave: 'meu_valor', valor })
    expect(criado.data?.descricao).toHaveLength(1000)
    expect(criado.data?.descricao?.startsWith('<i>')).toBe(true)

    const atualizado = await invocar('placeholder:update', criado.data!.id, { chave: 'meu_valor', valor: '<x>' })
    expect(atualizado.data?.valor).toBe('<x>')
  })

  it.each(['Chave Ruim', 'ação', 'numero_rep', 'placa', 'rep_numero', 'b602_arma_2_marca'])(
    'recusa criar ou renomear para %s', async chave => {
      expect((await invocar('placeholder:create', { chave, valor: 'x' })).success).toBe(false)
      const base = await invocar('placeholder:create', { chave: `base_${Math.random().toString(36).slice(2)}` })
      expect((await invocar('placeholder:update', base.data!.id, { chave })).success).toBe(false)
    })

  it('mantém a chave antiga fora do padrão', async () => {
    await executar("INSERT INTO placeholders (id, chave, valor) VALUES ('antigo', 'Observação Final', 'x')")
    const mantido = await invocar('placeholder:update', 'antigo', { chave: 'Observação Final', valor: 'y' })
    expect(mantido.data).toMatchObject({ chave: 'Observação Final', valor: 'y' })
    expect((await invocar('placeholder:update', 'antigo', { chave: 'Outra Ruim' })).success).toBe(false)
  })

  it('lista o sistema a partir do código, sem gravar no banco, e recusa alterá-lo', async () => {
    const total = async () => (await consultar<{ n: number }>('SELECT COUNT(*) AS n FROM placeholders'))[0].n
    const antes = await total()
    const lista = (await invocar('placeholder:findAll')).data as unknown as Linha[]

    expect(await total()).toBe(antes)
    expect(lista.find(item => item.chave === 'numero_rep')).toMatchObject({ id: 'sistema:numero_rep', categoria_id: 'cat-rep' })
    expect(lista.find(item => item.chave === 'i801_tabela_pecas')?.categoria_id).toBe('cat-exam-I-801')
    expect(lista.some(item => item.chave === 'pagina')).toBe(false)
    expect((await invocar('placeholder:update', 'sistema:numero_rep', { valor: 'x' })).success).toBe(false)
    expect((await invocar('placeholder:delete', 'sistema:numero_rep')).success).toBe(false)
  })

  it('apresenta as categorias do sistema pelo código e protege as fixas', async () => {
    await executar("UPDATE categorias_placeholders SET label = 'Adulterada', cor = 'rose' WHERE id = 'cat-rep'")
    const lista = (await invocar('categoria:findAll')).data as unknown as Array<{ id: string; label: string; cor: string }>

    expect(lista.find(item => item.id === 'cat-rep')).toMatchObject({ label: 'REP/Laudo', cor: 'blue' })
    expect((await invocar('categoria:update', 'cat-rep', { cor: 'rose' })).success).toBe(false)
    expect((await invocar('categoria:delete', 'cat-personalizados')).success).toBe(false)
  })

  it('grava os textos da categoria como digitados e recusa nome vazio', async () => {
    const textos = { label: 'Medidas < 5 > 2', descricao: 'data: <b>x</b> javascript:' }
    const criada = await invocar('categoria:create', { chave: 'MEDIDAS', ...textos })
    expect(criada.data).toMatchObject(textos)

    const editada = await invocar('categoria:update', criada.data!.id, { label: ' <novo> ', descricao: textos.descricao })
    expect(editada.data).toMatchObject({ label: '<novo>', descricao: textos.descricao })
    expect((await invocar('categoria:update', criada.data!.id, { label: '   ' })).success).toBe(false)
  })

  it('não tem o limite de paginação nas categorias', async () => {
    for (let n = 0; n < 101; n++) {
      await executar('INSERT INTO categorias_placeholders (id, chave, label) VALUES (?, ?, ?)', [`m${n}`, `m${n}`, `Muitas ${n}`])
    }
    const lista = (await invocar('categoria:findAll')).data as unknown as unknown[]
    expect(lista.length).toBeGreaterThan(101)
  })

  it('migra o banco v52: remove cópias, preserva e renomeia os casos ambíguos', async () => {
    await executar('DELETE FROM placeholders')
    await executar("INSERT INTO categorias_placeholders (id, chave, label) VALUES ('minha', 'Minha', 'Minha')")
    await executar("INSERT INTO categorias_placeholders (id, chave, label, is_sistema) VALUES ('velha', 'velha', 'Velha', 1)")
    await executar("INSERT INTO categorias_placeholders (id, chave, label, is_sistema) VALUES ('velha-usada', 'velha_usada', 'Velha usada', 1)")
    const linhas: Array<[string, string, string, string | null]> = [
      ['copia', 'numero_rep', '', 'cat-rep'],
      ['copia-exame', 'i801_tabela_pecas', '', 'cat-exam-I-801'],
      ['alias-vazio', 'rep_numero', '', 'cat-rep'],
      ['orfa', 'prazo_rep', '', null],
      ['com-valor', 'perito_nome', 'Fulano', 'cat-perito'],
      ['movida', 'local_fato', '', 'minha'],
      ['ocupada', 'perito_nome_personalizado', 'já existia', 'minha'],
      ['alias-em-uso', 'autoridade', 'Dra. Beltrana', 'minha'],
      ['maiuscula', 'Foo', 'primeiro', 'minha'],
      ['minuscula', 'foo', 'segundo', 'minha'],
      ['acento', 'Observação', 'x', 'velha-usada'],
    ]
    for (const linha of linhas) {
      await executar('INSERT INTO placeholders (id, chave, valor, categoria_id) VALUES (?, ?, ?, ?)', linha)
    }

    await reabrirNaVersaoAnterior()
    await normalizar()

    const restantes = await consultar<Linha>('SELECT id, chave, valor, categoria_id FROM placeholders')
    const porId = Object.fromEntries(restantes.map(linha => [linha.id, linha]))
    expect(Object.keys(porId).sort()).toEqual(
      ['acento', 'alias-em-uso', 'com-valor', 'maiuscula', 'minuscula', 'movida', 'ocupada'])
    expect(porId['com-valor']).toMatchObject({ chave: 'perito_nome_personalizado_2', valor: 'Fulano', categoria_id: 'cat-personalizados' })
    expect(porId.movida).toMatchObject({ chave: 'local_fato_personalizado', categoria_id: 'cat-personalizados' })
    expect(porId['alias-em-uso']).toMatchObject({ chave: 'autoridade', categoria_id: 'minha' })
    expect(porId.minuscula.chave).toBe('foo')
    expect(porId.maiuscula).toMatchObject({ chave: 'Foo_2', valor: 'primeiro' })
    expect(porId.acento.chave).toBe('Observação')

    const categorias = (await consultar<{ id: string }>('SELECT id FROM categorias_placeholders')).map(item => item.id)
    expect(categorias).toContain('velha-usada')
    expect(categorias).not.toContain('velha')
    const [versao] = await consultar<{ v: number }>('SELECT MAX(version) AS v FROM schema_version')
    expect(versao.v).toBe(53)
  })
})
