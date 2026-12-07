import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { gerarNotasRelease } from './notas-release.mjs';
import { lerVersoesDoFeed, planejarRetencao, removerTabelaInstaladores } from './reter-instaladores.mjs';

const manifesto = {
  versao: '0.1.10',
  commit: 'a'.repeat(40),
  dataPublicacao: '2026-07-24T12:00:00.000Z',
  canais: ['stable'],
  versaoSchema: 30,
  requerBackupCompletoImagens: false,
  notas: 'Correções de estabilidade.',
  artefatos: [{
    plataforma: 'windows',
    arquitetura: 'x64',
    formato: 'nsis',
    canal: 'stable',
    nome: 'laWdo.exe',
    tamanho: 42,
    hashSha256: 'b'.repeat(64),
    url: 'https://github.com/issjunior/laWdo/releases/download/v0.1.10/laWdo.exe',
  }],
};
const notas = gerarNotasRelease(manifesto, 'Uma alteração.');

function criarRelease(patch, extras = {}) {
  return {
    tag_name: `v0.1.${patch}`,
    draft: false,
    body: notas,
    assets: [{ name: `laWdo-0.1.${patch}.exe` }],
    ...extras,
  };
}

const releases = Array.from({ length: 10 }, (_, indice) => criarRelease(indice + 1));
const tags = plano => plano.map(item => item.tag);

test('mantém as cinco versões mais novas, ordenadas por versão', () => {
  const plano = planejarRetencao(releases, new Set(['0.1.10']));
  assert.deepEqual(tags(plano), ['v0.1.5', 'v0.1.4', 'v0.1.3', 'v0.1.2', 'v0.1.1']);
});

test('não conta rascunhos nem releases suspensas entre as cinco', () => {
  const suspensa = criarRelease(9, { body: `${notas}\n<!-- lawdo:suspensa-do-feed: falha -->\n` });
  const lista = [...releases.filter(release => release.tag_name !== 'v0.1.9'), suspensa, criarRelease(11, { draft: true })];
  const plano = planejarRetencao(lista, new Set(['0.1.10']));
  assert.deepEqual(tags(plano), ['v0.1.4', 'v0.1.3', 'v0.1.2', 'v0.1.1']);
});

test('preserva a versão antiga ainda anunciada no feed', () => {
  const plano = planejarRetencao(releases, new Set(['0.1.10', '0.1.3']));
  assert.deepEqual(tags(plano), ['v0.1.5', 'v0.1.4', 'v0.1.2', 'v0.1.1']);
});

test('remove só instaladores e ignora release já limpa', () => {
  const lista = [
    ...releases.slice(2),
    criarRelease(2, { body: removerTabelaInstaladores(notas), assets: [] }),
    criarRelease(1, { assets: [{ name: 'a.AppImage' }, { name: 'manifesto.json' }, { name: 'manifesto.json.sig' }, { name: 'notas-release.md' }] }),
  ];
  const plano = planejarRetencao(lista, new Set(['0.1.10']));
  assert.deepEqual(tags(plano), ['v0.1.5', 'v0.1.4', 'v0.1.3', 'v0.1.1']);
  assert.deepEqual(plano.at(-1).instaladores, ['a.AppImage']);
});

test('recusa feed vazio', async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'lawdo-feed-vazio-'));
  const versoes = await lerVersoesDoFeed(raiz);
  assert.throws(() => planejarRetencao(releases, versoes), /não referencia nenhuma versão/);
});

test('lê as versões dos índices dos canais e ignora o histórico', async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'lawdo-feed-retencao-'));
  await mkdir(join(raiz, 'stable'));
  await mkdir(join(raiz, 'historico'));
  await writeFile(join(raiz, 'stable', 'windows-x64.json'), JSON.stringify(manifesto));
  await writeFile(join(raiz, 'historico', 'antigo.json'), '{}');
  assert.deepEqual([...await lerVersoesDoFeed(raiz)], ['0.1.10']);
});

test('retira a tabela preservando seções e marcador de suspensão', () => {
  const marcador = '<!-- lawdo:suspensa-do-feed: falha -->';
  const resultado = removerTabelaInstaladores(`${notas}\n${marcador}\n`.replace(/\n/g, '\r\n'));
  assert.match(resultado, /## Alterações/);
  assert.match(resultado, /## Correções/);
  assert.match(resultado, new RegExp(marcador));
  assert.doesNotMatch(resultado, /Instaladores|releases\/download|\| Plataforma/);
});
