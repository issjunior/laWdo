import { createCipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { criarArquivoBackup, ErroSenhaBackup, extrairArquivoBackup } from '../../main/services/backup-arquivo.service';

const temporarios: string[] = [];

async function criarDiretorio(): Promise<string> {
  const diretorio = await mkdtemp(path.join(os.tmpdir(), 'lawdo-backup-teste-'));
  temporarios.push(diretorio);
  return diretorio;
}

afterEach(async () => {
  await Promise.all(temporarios.splice(0).map(diretorio => rm(diretorio, { recursive: true, force: true })));
});

const SENHA = 'uma-senha-segura-123';
type Item = { nome: string; conteudo: Buffer };

/** Monta um contêiner à mão, para declarar no manifesto algo diferente do que vai no fluxo. */
async function montarContainer(arquivo: string, declarados: Item[], enviados: Item[]): Promise<void> {
  const manifesto = { formato: 1, tipo: 'completo', criadoEm: new Date().toISOString(), versaoAplicativo: '1', versaoSchema: 1,
    arquivos: declarados.map(item => ({ nome: item.nome, tamanho: item.conteudo.length, sha256: createHash('sha256').update(item.conteudo).digest('hex') })) };
  const partes = [{ nome: 'manifesto.json', conteudo: Buffer.from(JSON.stringify(manifesto)) }, ...enviados].flatMap(item => {
    const metadados = Buffer.from(JSON.stringify({ nome: item.nome, tamanho: item.conteudo.length }));
    const prefixo = Buffer.alloc(4);
    prefixo.writeUInt32BE(metadados.length);
    return [prefixo, metadados, item.conteudo];
  });
  const sal = randomBytes(16);
  const iv = randomBytes(12);
  const cifrador = createCipheriv('aes-256-gcm', scryptSync(SENHA, sal, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }), iv);
  const cifrado = Buffer.concat([cifrador.update(Buffer.concat([...partes, Buffer.alloc(4)])), cifrador.final()]);
  await writeFile(arquivo, Buffer.concat([Buffer.from('LAWDO-BKP-1\n'), sal, iv, cifrado, cifrador.getAuthTag()]));
}

describe('arquivo de backup protegido', () => {
  it('cifra todo o conteúdo e restaura apenas com a senha correta', async () => {
    const diretorio = await criarDiretorio();
    const arquivo = path.join(diretorio, 'teste.lawdo-backup');
    const conteudo = Buffer.from('perfil sigiloso e chave secreta: exemplo', 'utf8');
    await criarArquivoBackup(arquivo, 'uma-senha-segura-123', 'configuracao', '1.0.0', 1, [
      { nome: 'configuracao.json', conteudo },
    ]);

    const cifrado = await readFile(arquivo);
    expect(cifrado.toString('utf8')).not.toContain('perfil sigiloso');
    await expect(extrairArquivoBackup(arquivo, 'senha-incorreta-123', path.join(diretorio, 'errado')))
      .rejects.toThrow('Senha incorreta ou backup alterado.');
    await expect(stat(path.join(diretorio, 'errado'))).rejects.toThrow();
    // Um destino impossível de criar prova que a senha é recusada antes de qualquer gravação.
    await expect(extrairArquivoBackup(arquivo, 'senha-incorreta-123', path.join(arquivo, 'errado')))
      .rejects.toThrow('Senha incorreta ou backup alterado.');

    const manifesto = await extrairArquivoBackup(arquivo, 'uma-senha-segura-123', path.join(diretorio, 'extraido'));
    expect(manifesto.tipo).toBe('configuracao');
    expect(await readFile(path.join(diretorio, 'extraido', 'configuracao.json'))).toEqual(conteudo);
  });

  it('recusa alteração do conteúdo cifrado', async () => {
    const diretorio = await criarDiretorio();
    const arquivo = path.join(diretorio, 'teste.lawdo-backup');
    await criarArquivoBackup(arquivo, 'uma-senha-segura-123', 'completo', '1.0.0', 1, [
      { nome: 'segredos.json', conteudo: Buffer.from('[]') },
    ]);
    const bytes = await readFile(arquivo);
    bytes[bytes.length - 20] ^= 1;
    await writeFile(arquivo, bytes);
    await expect(extrairArquivoBackup(arquivo, 'uma-senha-segura-123', path.join(diretorio, 'extraido')))
      .rejects.toThrow('Senha incorreta ou backup alterado.');
  });

  it('recusa entradas fora do diretório de restauração', async () => {
    const diretorio = await criarDiretorio();
    await expect(criarArquivoBackup(path.join(diretorio, 'invalido.lawdo-backup'), 'uma-senha-segura-123',
      'configuracao', '1.0.0', 1, [{ nome: '../fora.txt', conteudo: Buffer.from('x') }]))
      .rejects.toThrow('Entradas do backup inválidas.');
  });

  it('aceita a modalidade de laudo e identifica a senha errada por um erro próprio', async () => {
    const diretorio = await criarDiretorio();
    const arquivo = path.join(diretorio, 'caso.bkp');
    await criarArquivoBackup(arquivo, SENHA, 'laudo', '1.0.0', 1, [{ nome: 'laudo.json', conteudo: Buffer.from('{}') }]);

    await expect(extrairArquivoBackup(arquivo, 'senha-incorreta-123', path.join(diretorio, 'errado')))
      .rejects.toBeInstanceOf(ErroSenhaBackup);
    expect((await extrairArquivoBackup(arquivo, SENHA, path.join(diretorio, 'extraido'))).tipo).toBe('laudo');
  });

  it('recusa o BKP sem cifragem de versões anteriores antes de derivar a chave', async () => {
    const diretorio = await criarDiretorio();
    const arquivo = path.join(diretorio, 'antigo.bkp');
    await writeFile(arquivo, 'LAWDO-LAUDO-1\nconteudo');

    // Senha vazia falharia na derivação: a mensagem prova que a recusa vem antes.
    await expect(extrairArquivoBackup(arquivo, '', path.join(diretorio, 'extraido'))).rejects.toThrow('versão anterior');
  });

  it.each(['con', 'aux.jpg', 'imagens/nul.png', 'a./b', 'a /b', 'com1'])('recusa o nome inseguro %s', async nome => {
    const diretorio = await criarDiretorio();
    const conteudo = Buffer.from('x');
    await expect(criarArquivoBackup(path.join(diretorio, 'criado'), SENHA, 'completo', '1', 1, [{ nome, conteudo }]))
      .rejects.toThrow('Entradas do backup inválidas.');

    const arquivo = path.join(diretorio, 'recebido');
    await montarContainer(arquivo, [{ nome, conteudo }], [{ nome: 'seguro', conteudo }]);
    await expect(extrairArquivoBackup(arquivo, SENHA, path.join(diretorio, 'extraido'))).rejects.toThrow('Manifesto do backup inválido.');
  });

  it.each([
    ['nomes repetidos no manifesto', ['a', 'a'], 'Entradas repetidas no backup.'],
    ['entrada fora do manifesto', ['a'], 'Entrada não declarada no manifesto.'],
  ])('recusa %s', async (_caso, declarados, mensagem) => {
    const diretorio = await criarDiretorio();
    const arquivo = path.join(diretorio, 'alterado');
    const item = (nome: string) => ({ nome, conteudo: Buffer.from('x') });
    await montarContainer(arquivo, declarados.map(item), ['a', 'b'].map(item));

    await expect(extrairArquivoBackup(arquivo, SENHA, path.join(diretorio, 'extraido'))).rejects.toThrow(mensagem);
  });
});
