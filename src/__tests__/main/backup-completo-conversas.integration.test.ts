import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const falhas = vi.hoisted(() => ({ troca: null as null | ((origem: string, destino: string) => boolean) }));

vi.mock('node:fs/promises', async importOriginal => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rename: typeof real.rename = async (origem, destino) => {
    if (falhas.troca?.(String(origem), String(destino))) throw new Error('troca interrompida');
    return real.rename(origem, destino);
  };
  return { ...real, default: { ...real, rename }, rename };
});

let diretorio: string;
let sqlite: typeof import('../../main/database/sqlite');
let backup: typeof import('../../main/services/backup.service');
let arquivo: typeof import('../../main/services/backup-arquivo.service');
let versaoSchema: number;

const pasta = () => path.join(diretorio, 'conversas-ia');
const conversa = (texto: string) => JSON.stringify({ formato: 1, mensagens: [{ id: texto, role: 'user', content: texto, timestamp: 1 }] });
const escrever = (laudoId: string, texto: string) => writeFile(path.join(pasta(), `${laudoId}.json`), conversa(texto));
const ler = (laudoId: string) => readFile(path.join(pasta(), `${laudoId}.json`), 'utf8');
const nomes = async () => (await readdir(pasta())).sort();

beforeEach(async () => {
  falhas.troca = null;
  diretorio = await mkdtemp(path.join(os.tmpdir(), 'lawdo-backup-conversas-'));
  vi.mocked(app.getPath).mockReturnValue(diretorio);
  vi.resetModules();
  sqlite = await import('../../main/database/sqlite');
  backup = await import('../../main/services/backup.service');
  arquivo = await import('../../main/services/backup-arquivo.service');
  versaoSchema = (await import('../../main/database/index')).CURRENT_SCHEMA_VERSION;
  await sqlite.executeNonQuery('CREATE TABLE schema_version (version INTEGER)');
  await sqlite.executeNonQuery('INSERT INTO schema_version VALUES (?)', [versaoSchema]);
  await sqlite.executeNonQuery('CREATE TABLE users (id TEXT PRIMARY KEY, foto_url TEXT, username TEXT, email TEXT, senha_hash TEXT)');
  await sqlite.executeNonQuery("INSERT INTO users VALUES ('perito', NULL, 'perito-local', 'local@teste.invalid', 'hash-local')");
  await sqlite.executeNonQuery('CREATE TABLE reps (id TEXT PRIMARY KEY)');
  await sqlite.executeNonQuery('CREATE TABLE laudos (id TEXT PRIMARY KEY, conteudo TEXT NOT NULL, status TEXT NOT NULL)');
  await sqlite.executeNonQuery("INSERT INTO laudos VALUES ('a', '<p>A</p>', 'Em andamento'), ('b', '<p>B</p>', 'Em andamento'), ('concluido', '<p>C</p>', 'Concluído')");
  await sqlite.executeNonQuery('CREATE TABLE configuracoes (chave TEXT PRIMARY KEY, valor TEXT)');
  await sqlite.executeNonQuery(`CREATE TABLE imagens_laudo (
    id TEXT PRIMARY KEY, laudo_id TEXT REFERENCES laudos(id), caminho_relativo TEXT,
    imagem_origem_id TEXT, disponivel_painel INTEGER, ajustes_json TEXT)`);
  await mkdir(pasta(), { recursive: true });
  await escrever('a', 'conversa de A no backup');
  await escrever('b', 'conversa de B no backup');
  // Sobra de uma remoção que não se completou: não pode entrar na cópia.
  await escrever('concluido', 'conversa que deveria ter sido apagada');
});

afterEach(async () => {
  await sqlite?.closeDatabase();
  await rm(diretorio, { recursive: true, force: true });
  vi.mocked(app.getPath).mockReset();
});

async function criarEExtrair() {
  const destino = path.join(diretorio, 'novo.lawdo-backup');
  expect(await backup.criarBackup(destino, 'senha-teste')).toEqual({ success: true, path: destino });
  const extraido = path.join(diretorio, 'extraido');
  return { extraido, manifesto: await arquivo.extrairArquivoBackup(destino, 'senha-teste', extraido) };
}

async function montarBackup(entradas: { nome: string; conteudo: Buffer }[]) {
  const copiaBanco = path.join(diretorio, 'montado.db');
  await sqlite.criarBackupConsistente(copiaBanco);
  const destino = path.join(diretorio, 'montado.lawdo-backup');
  await arquivo.criarArquivoBackup(destino, 'senha-teste', 'completo', '1.0.0', versaoSchema, [
    { nome: 'laudopericial.db', caminho: copiaBanco },
    { nome: 'segredos.json', conteudo: Buffer.from('[]') },
    ...entradas,
  ]);
  const extraido = path.join(diretorio, 'montado-extraido');
  return { extraido, manifesto: await arquivo.extrairArquivoBackup(destino, 'senha-teste', extraido) };
}

/** Deixa o perfil diferente do que foi copiado. */
async function alterarConversas() {
  await escrever('a', 'conversa de A posterior');
  await rm(path.join(pasta(), 'b.json'));
  await escrever('c', 'conversa criada depois');
}

async function conferirConversasPosteriores() {
  expect(await nomes()).toEqual(['a.json', 'c.json', 'concluido.json']);
  expect(await ler('a')).toContain('A posterior');
}

describe('conversas do assistente de IA no backup completo', () => {
  it('leva só os laudos em elaboração e substitui as conversas na restauração', async () => {
    const { extraido, manifesto } = await criarEExtrair();
    expect(manifesto.arquivos.map(item => item.nome).filter(nome => nome.startsWith('conversas-ia/')).sort())
      .toEqual(['conversas-ia/a.json', 'conversas-ia/b.json']);
    expect((await backup.previaBackupCompleto(extraido, manifesto)).aviso).toContain('conversas do Assistente IA');
    await alterarConversas();

    await backup.restaurarBackupExtraido(extraido, manifesto);
    await backup.concluirRestauracaoPendente();

    expect(await nomes()).toEqual(['a.json', 'b.json']);
    expect(await ler('a')).toContain('A no backup');
    expect(await ler('b')).toContain('B no backup');
  });

  it('devolve as conversas anteriores ao reverter a restauração', async () => {
    const { extraido, manifesto } = await criarEExtrair();
    await alterarConversas();
    await backup.restaurarBackupExtraido(extraido, manifesto);

    expect(await backup.reverterRestauracaoPendente()).toBe(true);

    await conferirConversasPosteriores();
  });

  it.each([
    ['guardar as anteriores', (origem: string) => origem === pasta()],
    ['instalar as restauradas', (origem: string, destino: string) => destino === pasta() && !origem.includes('anterior')],
  ])('preserva banco e conversas quando falha ao %s', async (_etapa, falha) => {
    const { extraido, manifesto } = await criarEExtrair();
    await alterarConversas();
    await sqlite.executeNonQuery("UPDATE laudos SET conteudo = '<p>Posterior</p>' WHERE id = 'a'");
    // Só a primeira ocorrência falha: a reversão precisa conseguir trocar as pastas de volta.
    let falhou = false;
    falhas.troca = (origem, destino) => {
      if (falhou || !falha(origem, destino)) return false;
      falhou = true;
      return true;
    };

    await expect(backup.restaurarBackupExtraido(extraido, manifesto)).rejects.toThrow('troca interrompida');

    expect(falhou).toBe(true);
    await conferirConversasPosteriores();
    expect(await sqlite.executeQuery("SELECT conteudo FROM laudos WHERE id = 'a'")).toEqual([{ conteudo: '<p>Posterior</p>' }]);
  });

  it('restaura um backup anterior às conversas sem manter as locais', async () => {
    const { extraido, manifesto } = await montarBackup([]);

    await backup.restaurarBackupExtraido(extraido, manifesto);
    await backup.concluirRestauracaoPendente();

    expect(await nomes()).toEqual([]);
  });

  it.each([
    ['de laudo concluído', 'conversas-ia/concluido.json'],
    ['de laudo inexistente', 'conversas-ia/outro.json'],
    ['com nome inesperado', 'conversas-ia/a.txt'],
  ])('recusa na prévia uma conversa %s', async (_caso, nome) => {
    const { extraido, manifesto } = await montarBackup([{ nome, conteudo: Buffer.from(conversa('x')) }]);

    await expect(backup.previaBackupCompleto(extraido, manifesto)).rejects.toThrow('não correspondem aos laudos em elaboração');
  });
});
