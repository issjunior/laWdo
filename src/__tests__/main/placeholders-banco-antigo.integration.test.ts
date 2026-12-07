import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'
import { afterAll, describe, expect, it, vi } from 'vitest'

let diretorio = ''
let sqlite: typeof import('../../main/database/sqlite') | undefined

afterAll(async () => {
  await sqlite?.closeDatabase()
  if (diretorio) await rm(diretorio, { recursive: true, force: true })
})

describe('placeholders em banco anterior às categorias', () => {
  it('migra da v14 até a versão atual sem perder personalizados', async () => {
    const schema = await readFile(path.resolve('src/__tests__/fixtures/placeholders/schema-v14.sql'), 'utf8')
    diretorio = await mkdtemp(path.join(os.tmpdir(), 'lawdo-placeholders-v14-'))
    vi.mocked(app.getPath).mockReturnValue(diretorio)
    vi.resetModules()

    // O arquivo precisa existir com o schema antigo antes de o app abri-lo.
    const { default: sqlite3 } = await import('sqlite3')
    const antigo = new sqlite3.Database(path.join(diretorio, 'laudopericial.db'))
    const executar = (sql: string) => new Promise<void>((resolver, rejeitar) => (
      antigo.exec(sql, erro => erro ? rejeitar(erro) : resolver())
    ))
    await executar(schema)
    await executar(`INSERT INTO schema_version (version) VALUES (14);
      INSERT INTO placeholders (id, chave, valor, categoria) VALUES
        ('copia', 'numero_rep', '', 'REP'),
        ('meu', 'meu_campo', 'A < B', 'Personalizado'),
        ('do-perito', 'minha_assinatura', 'x', 'Perito');`)
    await new Promise<void>((resolver, rejeitar) => antigo.close(erro => erro ? rejeitar(erro) : resolver()))

    const banco = await import('../../main/database/index')
    sqlite = await import('../../main/database/sqlite')
    await banco.setupDatabase()

    expect(await sqlite.executeQuery('SELECT id, chave, valor, categoria_id FROM placeholders ORDER BY id')).toEqual([
      { id: 'do-perito', chave: 'minha_assinatura', valor: 'x', categoria_id: 'cat-perito' },
      { id: 'meu', chave: 'meu_campo', valor: 'A < B', categoria_id: 'cat-sem-categoria' },
    ])
    expect(await banco.getSchemaVersion()).toBe(banco.CURRENT_SCHEMA_VERSION)
  }, 60000)
})
