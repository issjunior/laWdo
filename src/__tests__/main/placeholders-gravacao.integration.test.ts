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

describe('placeholders: gravação sem perda de dados', () => {
  let diretorio = ''
  let fechar: (() => Promise<void>) | undefined
  let consultar: <T>(sql: string, parametros?: unknown[]) => Promise<T[]>
  let executar: (sql: string, parametros?: unknown[]) => Promise<unknown>
  let semear: () => Promise<void>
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

    const { placeholderService } = await import('../../main/services/placeholder.service.js')
    semear = () => placeholderService.seedSistema()
    await semear()

    const handlers = new Map<string, (...args: unknown[]) => Promise<Resposta>>()
    vi.mocked(ipcMain.handle).mockImplementation((canal, handler) => {
      handlers.set(canal, handler as unknown as (...args: unknown[]) => Promise<Resposta>)
    })
    const { registerPlaceholderHandlers } = await import('../../main/ipc/handlers/placeholder.handlers.js')
    registerPlaceholderHandlers()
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

    await semear()
    await semear()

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

  it('mantém a chave antiga fora do padrão e não renomeia chave de sistema', async () => {
    await executar("INSERT INTO placeholders (id, chave, valor) VALUES ('antigo', 'Observação Final', 'x')")
    const mantido = await invocar('placeholder:update', 'antigo', { chave: 'Observação Final', valor: 'y' })
    expect(mantido.data).toMatchObject({ chave: 'Observação Final', valor: 'y' })
    expect((await invocar('placeholder:update', 'antigo', { chave: 'Outra Ruim' })).success).toBe(false)

    const [sistema] = await consultar<{ id: string }>("SELECT id FROM placeholders WHERE chave = 'numero_rep'")
    expect((await invocar('placeholder:update', sistema.id, { chave: 'outro_nome' })).success).toBe(false)
  })
})
