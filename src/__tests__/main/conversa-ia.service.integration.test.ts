import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MensagemConversaIa } from '../../shared/types/conversa-ia.types';

const falhas = vi.hoisted(() => ({ troca: false }));

vi.mock('node:fs/promises', async importOriginal => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rename: typeof real.rename = async (origem, destino) => {
    if (falhas.troca) throw new Error('troca interrompida');
    return real.rename(origem, destino);
  };
  return { ...real, default: { ...real, rename }, rename };
});

let diretorio: string;
let sqlite: typeof import('../../main/database/sqlite');
let modulo: typeof import('../../main/services/conversa-ia.service');

const mensagem = (id: string, content = `texto ${id}`): MensagemConversaIa => ({ id, role: 'user', content, timestamp: 1 });
const pasta = () => path.join(diretorio, 'conversas-ia');
const arquivos = async () => (await readdir(pasta()).catch(() => [] as string[])).sort();

async function gravar(laudoId: string, ...mensagens: MensagemConversaIa[]): Promise<void> {
  const { geracao } = await modulo.conversaIaService.carregar(laudoId);
  await modulo.conversaIaService.gravar(laudoId, geracao, mensagens);
}

beforeEach(async () => {
  falhas.troca = false;
  diretorio = await mkdtemp(path.join(os.tmpdir(), 'lawdo-conversa-ia-'));
  vi.mocked(app.getPath).mockReturnValue(diretorio);
  vi.resetModules();
  sqlite = await import('../../main/database/sqlite');
  modulo = await import('../../main/services/conversa-ia.service');
  await sqlite.executeNonQuery('CREATE TABLE laudos (id TEXT PRIMARY KEY, status TEXT NOT NULL)');
  await sqlite.executeNonQuery("INSERT INTO laudos VALUES ('a', 'Em andamento'), ('b', 'Em andamento'), ('concluido', 'Concluído')");
});

afterEach(async () => {
  await sqlite?.closeDatabase();
  await rm(diretorio, { recursive: true, force: true });
  vi.mocked(app.getPath).mockReset();
});

describe('conversa do assistente de IA em arquivo', () => {
  it('grava e recupera a conversa de cada laudo em elaboração, sem temporários', async () => {
    await gravar('a', mensagem('1'), mensagem('2'));
    await gravar('b', mensagem('3'));

    expect((await modulo.conversaIaService.carregar('a')).mensagens.map(item => item.id)).toEqual(['1', '2']);
    expect((await modulo.conversaIaService.carregar('b')).mensagens.map(item => item.id)).toEqual(['3']);
    expect(await arquivos()).toEqual(['a.json', 'b.json']);
    expect(JSON.parse(await readFile(path.join(pasta(), 'a.json'), 'utf8'))).toMatchObject({ formato: 1 });
  });

  it('não recria a conversa com gravação pedida antes da remoção', async () => {
    const { geracao } = await modulo.conversaIaService.carregar('a');
    await modulo.conversaIaService.gravar('a', geracao, [mensagem('1')]);

    const atrasada = modulo.conversaIaService.gravar('a', geracao, [mensagem('1'), mensagem('2')]);
    const remocao = modulo.conversaIaService.remover('a');

    await expect(atrasada).rejects.toThrow('CONVERSA_ENCERRADA');
    await remocao;
    await expect(modulo.conversaIaService.gravar('a', geracao, [mensagem('1')])).rejects.toThrow('CONVERSA_ENCERRADA');
    expect(await arquivos()).toEqual([]);
  });

  it('não guarda nem devolve conversa de laudo concluído ou inexistente', async () => {
    await mkdir(pasta(), { recursive: true });
    await writeFile(path.join(pasta(), 'concluido.json'), modulo.serializarConversa([mensagem('1')]));

    for (const laudoId of ['concluido', 'inexistente']) {
      const carregada = await modulo.conversaIaService.carregar(laudoId);
      expect(carregada).toMatchObject({ mensagens: [], persistente: false });
      await expect(modulo.conversaIaService.gravar(laudoId, carregada.geracao, [mensagem('2')])).rejects.toThrow('CONVERSA_ENCERRADA');
    }
    expect(await arquivos()).toEqual(['concluido.json']);
  });

  it.each(['../fora', 'a/b', 'a\\b', 'a.json', ''])('recusa o identificador de laudo %j', laudoId => {
    expect(() => modulo.conversaIaService.carregar(laudoId)).toThrow('Laudo inválido.');
    expect(() => modulo.conversaIaService.gravar(laudoId, 0, [])).toThrow('Laudo inválido.');
    expect(() => modulo.conversaIaService.remover(laudoId)).toThrow('Laudo inválido.');
  });

  it('recusa conversa acima do limite e preserva a anterior', async () => {
    await gravar('a', mensagem('1'));

    await expect(gravar('a', mensagem('2', 'x'.repeat(10 * 1024 * 1024)))).rejects.toThrow('CONVERSA_GRANDE');

    expect((await modulo.conversaIaService.carregar('a')).mensagens.map(item => item.id)).toEqual(['1']);
    expect(await arquivos()).toEqual(['a.json']);
  });

  it('preserva o arquivo anterior e apaga o temporário quando a gravação é interrompida', async () => {
    await gravar('a', mensagem('1'));
    falhas.troca = true;

    await expect(gravar('a', mensagem('1'), mensagem('2'))).rejects.toThrow('troca interrompida');

    falhas.troca = false;
    expect((await modulo.conversaIaService.carregar('a')).mensagens.map(item => item.id)).toEqual(['1']);
    expect(await arquivos()).toEqual(['a.json']);
  });

  it.each([
    ['JSON truncado', '{"formato":1,'],
    ['campo não previsto', '{"formato":1,"mensagens":[{"id":"1","role":"user","content":"x","timestamp":1,"miniatura":"data:"}]}'],
    ['formato desconhecido', '{"formato":2,"mensagens":[]}'],
  ])('separa arquivo com %s, avisa e permite recomeçar', async (_caso, conteudo) => {
    await mkdir(pasta(), { recursive: true });
    await writeFile(path.join(pasta(), 'a.json'), conteudo);

    const carregada = await modulo.conversaIaService.carregar('a');

    expect(carregada).toMatchObject({ mensagens: [], persistente: true, aviso: expect.stringContaining('ilegível') });
    const separados = await arquivos();
    expect(separados).toEqual([expect.stringMatching(/^a\.corrompido-\d+$/)]);
    expect(await readFile(path.join(pasta(), separados[0]), 'utf8')).toBe(conteudo);
    await modulo.conversaIaService.gravar('a', carregada.geracao, [mensagem('2')]);
    await modulo.conversaIaService.remover('a');
    expect(await arquivos()).toEqual([]);
  });

  it('limpa órfãos e temporários sem tocar nas conversas em elaboração', async () => {
    await mkdir(pasta(), { recursive: true });
    for (const nome of ['a.json', 'a.json.123.tmp', 'concluido.json', 'excluido.json', 'excluido.corrompido-1']) {
      await writeFile(path.join(pasta(), nome), '{}');
    }

    await modulo.conversaIaService.limparOrfas();

    expect(await arquivos()).toEqual(['a.json']);
  });

  it('substitui a conversa somente em laudo em elaboração', async () => {
    await gravar('a', mensagem('1'));
    await modulo.conversaIaService.substituir('a', [mensagem('2')]);
    await modulo.conversaIaService.substituir('concluido', [mensagem('3')]);

    expect((await modulo.conversaIaService.carregar('a')).mensagens.map(item => item.id)).toEqual(['2']);
    expect(await arquivos()).toEqual(['a.json']);
  });
});
