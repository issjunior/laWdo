import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { verificarManifesto } from './manifesto.mjs';

const script = join(dirname(fileURLToPath(import.meta.url)), 'gerar-manifesto.mjs');

test('traduz as pastas dos builds em artefatos assinados', async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'lawdo-manifesto-'));
  try {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const pastas = {
      'windows-x64': ['laWdo-Setup-1.2.3-x64.exe', 'latest.yml'],
      'linux-x64': ['laWdo+1.2.3.AppImage'],
      'macos-x64': ['laWdo-1.2.3.dmg'],
      'macos-arm64': ['laWdo-1.2.3-arm64.dmg'],
    };
    for (const [destino, nomes] of Object.entries(pastas)) {
      const diretorio = join(raiz, 'artefatos', `release-1.2.3-${destino}`);
      await mkdir(diretorio, { recursive: true });
      for (const nome of nomes) await writeFile(join(diretorio, nome), nome);
    }

    execFileSync(process.execPath, [
      script,
      '--diretorio', join(raiz, 'artefatos'),
      '--versao', '1.2.3',
      '--commit', 'b'.repeat(40),
      '--versao-schema', '3',
      '--url-release', 'https://example.invalid/v1.2.3',
      '--saida', join(raiz, 'manifesto.json'),
      '--assinatura', join(raiz, 'manifesto.json.sig'),
    ], { env: { ...process.env, CHAVE_PRIVADA_ASSINATURA: privateKey, NOTAS_ATUALIZACAO: 'Notas da versão.' }, stdio: 'pipe' });

    const manifesto = JSON.parse(await readFile(join(raiz, 'manifesto.json'), 'utf8'));
    const assinatura = (await readFile(join(raiz, 'manifesto.json.sig'), 'utf8')).trim();
    const resumo = manifesto.artefatos
      .map(item => `${item.canal}/${item.plataforma}/${item.arquitetura}/${item.nome}`)
      .sort();

    assert.deepEqual(resumo, [
      'experimental/macos/arm64/laWdo-1.2.3-arm64.dmg',
      'experimental/macos/x64/laWdo-1.2.3.dmg',
      'stable/linux/x64/laWdo+1.2.3.AppImage',
      'stable/windows/x64/laWdo-Setup-1.2.3-x64.exe',
    ]);
    const appImage = manifesto.artefatos.find(item => item.formato === 'AppImage');
    assert.equal(appImage.url, 'https://example.invalid/v1.2.3/laWdo%2B1.2.3.AppImage');
    assert.equal(appImage.tamanho, Buffer.byteLength(appImage.nome));
    assert.equal(appImage.hashSha256, createHash('sha256').update(appImage.nome).digest('hex'));
    assert.equal(manifesto.requerBackupCompletoImagens, false);
    assert.equal(verificarManifesto(manifesto, assinatura, publicKey), true);
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
});
