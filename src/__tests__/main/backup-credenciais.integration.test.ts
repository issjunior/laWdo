import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ diretorio: '', computador: 'A' }));

// Cada computador tem a própria chave: o que um cifra, o outro não consegue ler.
vi.mock('electron', () => ({
  app: { getPath: () => mocks.diretorio, getVersion: () => '0.1.0-test' },
  BrowserWindow: { getAllWindows: () => [] },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (texto: string) => Buffer.from(`v10${mocks.computador.repeat(28)}${texto}`),
    decryptString: (valor: Buffer) => {
      const inicio = `v10${mocks.computador.repeat(28)}`;
      const texto = valor.toString('utf8');
      if (!texto.startsWith(inicio)) throw new Error('chave de outro computador');
      return texto.slice(inicio.length);
    },
  },
}));

const credenciais = { login: 'perito.ficticio', senha: 'senha-ficticia', cpfUsuario: '52998224725' };
const CHAVES = ['gdl_login_producao', 'gdl_senha_producao', 'gdl_cpf_usuario_producao'];
const SENHA_ARQUIVO = 'senha-do-arquivo';

let sqlite: typeof import('../../main/database/sqlite');
let arquivo: typeof import('../../main/services/backup-arquivo.service');
let configuracao: typeof import('../../main/services/configuracao.service')['configuracaoService'];
let completo: typeof import('../../main/services/backup.service');
let parcial: typeof import('../../main/services/config-backup.service');
let versaoSchema: number;

beforeEach(async () => {
  mocks.computador = 'A';
  mocks.diretorio = await mkdtemp(path.join(os.tmpdir(), 'lawdo-backup-credenciais-'));
  vi.resetModules();
  sqlite = await import('../../main/database/sqlite');
  arquivo = await import('../../main/services/backup-arquivo.service');
  completo = await import('../../main/services/backup.service');
  parcial = await import('../../main/services/config-backup.service');
  ({ configuracaoService: configuracao } = await import('../../main/services/configuracao.service'));
  const banco = await import('../../main/database/index');
  versaoSchema = banco.CURRENT_SCHEMA_VERSION;
  await banco.setupDatabase();
  await sqlite.executeNonQuery("INSERT INTO users (id, nome, email, username, senha_hash) VALUES ('perito', 'Perito', 'teste@local.invalid', 'perito', 'hash')");
  await configuracao.salvarCredenciaisGdl('producao', credenciais);
});
afterEach(async () => {
  await sqlite?.closeDatabase();
  await rm(mocks.diretorio, { recursive: true, force: true });
});

async function extrair(origem: string) {
  const pasta = path.join(mocks.diretorio, 'extraido');
  return { pasta, manifesto: await arquivo.extrairArquivoBackup(origem, SENHA_ARQUIVO, pasta) };
}

const tipos = {
  completo: {
    entradaSegredos: 'segredos.json',
    criar: (destino: string) => completo.criarBackup(destino, SENHA_ARQUIVO),
    restaurar: async (pasta: string, manifesto: Awaited<ReturnType<typeof extrair>>['manifesto']) => {
      await completo.restaurarBackupExtraido(pasta, manifesto);
      await completo.concluirRestauracaoPendente();
    },
  },
  configuracao: {
    entradaSegredos: 'configuracao.json',
    criar: (destino: string) => parcial.exportarConfig(destino, SENHA_ARQUIVO),
    restaurar: (pasta: string, manifesto: Awaited<ReturnType<typeof extrair>>['manifesto']) => parcial.restaurarConfig(pasta, manifesto),
  },
};

async function criarEExtrair(tipo: keyof typeof tipos) {
  const destino = path.join(mocks.diretorio, `${tipo}.lawdo-backup`);
  expect(await tipos[tipo].criar(destino)).toEqual({ success: true, path: destino });
  return extrair(destino);
}

/** Antes, só a senha era portável: login e CPF seguiam cifrados pela chave do computador de origem. */
async function montarAntigo(tipo: keyof typeof tipos) {
  const destino = path.join(mocks.diretorio, `${tipo}-antigo.lawdo-backup`);
  if (tipo === 'completo') {
    const copia = path.join(mocks.diretorio, 'antigo.db');
    await sqlite.criarBackupConsistente(copia);
    await arquivo.criarArquivoBackup(destino, SENHA_ARQUIVO, 'completo', '0.1.30', versaoSchema, [
      { nome: 'laudopericial.db', caminho: copia },
      { nome: 'segredos.json', conteudo: Buffer.from(JSON.stringify([{ chave: 'gdl_senha_producao', valor: credenciais.senha }])) },
    ]);
  } else {
    const { pasta } = await criarEExtrair('configuracao');
    const dados = JSON.parse(await readFile(path.join(pasta, 'configuracao.json'), 'utf8')) as { configuracoes: { chave: string; valor: string | null }[] };
    for (const item of dados.configuracoes) {
      if (!['gdl_login_producao', 'gdl_cpf_usuario_producao'].includes(item.chave)) continue;
      const [linha] = await sqlite.executeQuery<{ valor: string }>('SELECT valor FROM configuracoes WHERE chave = ?', [item.chave]);
      item.valor = linha.valor;
    }
    await rm(pasta, { recursive: true, force: true });
    await arquivo.criarArquivoBackup(destino, SENHA_ARQUIVO, 'configuracao', '0.1.30', versaoSchema, [
      { nome: 'configuracao.json', conteudo: Buffer.from(JSON.stringify(dados)) },
    ]);
  }
  return extrair(destino);
}

async function lerCifrados() {
  return sqlite.executeQuery<{ chave: string; valor: string; tipo: string }>(
    `SELECT chave, valor, tipo FROM configuracoes WHERE chave IN (${CHAVES.map(() => '?').join(', ')})`, CHAVES);
}

describe.each(Object.keys(tipos) as (keyof typeof tipos)[])('credenciais do GDL no backup %s', tipo => {
  it('chegam legíveis a outro computador e voltam a ficar cifradas nele', async () => {
    const { pasta, manifesto } = await criarEExtrair(tipo);
    mocks.computador = 'B';
    await tipos[tipo].restaurar(pasta, manifesto);

    expect(await configuracao.obterCredenciaisGdl('producao')).toEqual(credenciais);
    const gravados = await lerCifrados();
    expect(gravados).toHaveLength(3);
    for (const { valor, tipo: tipoGravado } of gravados) {
      expect(tipoGravado).toBe('senha');
      expect(Object.values(credenciais)).not.toContain(valor);
    }
  });

  it('segredo que este computador não lê fica fora da cópia', async () => {
    mocks.computador = 'B';
    const { pasta } = await criarEExtrair(tipo);
    const conteudo = await readFile(path.join(pasta, tipos[tipo].entradaSegredos), 'utf8');
    mocks.computador = 'A';
    for (const { valor } of await lerCifrados()) expect(conteudo).not.toContain(valor);
    for (const valor of Object.values(credenciais)) expect(conteudo).not.toContain(valor);
  });

  it('cópia antiga continua funcionando no computador de origem', async () => {
    const { pasta, manifesto } = await montarAntigo(tipo);
    await tipos[tipo].restaurar(pasta, manifesto);
    expect(await configuracao.obterCredenciaisGdl('producao')).toEqual(credenciais);
  });

  it('cópia antiga em outro computador é reconhecida como ilegível', async () => {
    const { pasta, manifesto } = await montarAntigo(tipo);
    mocks.computador = 'B';
    await tipos[tipo].restaurar(pasta, manifesto);
    expect(await configuracao.obterCredenciaisGdl('producao')).toBeNull();
    expect(await configuracao.obterEstadoCredenciaisGdl('producao'))
      .toEqual({ configuradas: false, cpfValido: false, login: '', cpfUsuario: '', ilegiveis: true });
  });

  it('login gravado como texto por versões antigas é protegido ao restaurar', async () => {
    await sqlite.executeNonQuery("UPDATE configuracoes SET valor = ?, tipo = 'texto' WHERE chave = 'gdl_login_producao'", [credenciais.login]);
    const { pasta, manifesto } = await criarEExtrair(tipo);
    mocks.computador = 'B';
    await tipos[tipo].restaurar(pasta, manifesto);
    expect(await configuracao.obterCredenciaisGdl('producao')).toEqual(credenciais);
    expect((await lerCifrados()).map(item => item.tipo)).toEqual(['senha', 'senha', 'senha']);
  });
});
