import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';

import { compararVersoes } from './comparar-versoes.mjs';
import { normalizarManifesto } from './manifesto.mjs';

const executarArquivo = promisify(execFile);

export const releasesComInstaladores = 5;

// Manifestos, assinaturas e notas anexados ficam: a geração do feed pode depender deles.
const extensaoInstalador = /\.(exe|AppImage|deb|dmg|zip|blockmap)$/;
const tagDeVersao = /^v\d+\.\d+\.\d+$/;
const marcadorSuspensao = '<!-- lawdo:suspensa-do-feed';
const blocoInstaladores = /^\*\*Instaladores\*\*[ \t]*\r?\n(?:[ \t]*\r?\n)?(?:\|.*(?:\r?\n|$))+(?:[ \t]*\r?\n)*/m;

export function removerTabelaInstaladores(notas) {
  return notas.replace(blocoInstaladores, '');
}

export function planejarRetencao(releases, versoesNoFeed) {
  if (versoesNoFeed.size === 0) throw new Error('O feed não referencia nenhuma versão.');

  const publicadas = releases
    .filter(release => !release.draft && tagDeVersao.test(release.tag_name))
    .sort((primeira, segunda) => compararVersoes(segunda.tag_name.slice(1), primeira.tag_name.slice(1)));
  const corte = publicadas
    .filter(release => !(release.body ?? '').includes(marcadorSuspensao))[releasesComInstaladores - 1];
  if (!corte) return [];

  return publicadas
    .slice(publicadas.indexOf(corte) + 1)
    .filter(release => !versoesNoFeed.has(release.tag_name.slice(1)))
    .map(release => {
      const notas = release.body ?? '';
      const notasSemTabela = removerTabelaInstaladores(notas);
      return {
        tag: release.tag_name,
        instaladores: release.assets.map(asset => asset.name).filter(nome => extensaoInstalador.test(nome)),
        notas: notasSemTabela === notas ? null : notasSemTabela,
      };
    })
    .filter(item => item.instaladores.length > 0 || item.notas !== null);
}

export async function lerVersoesDoFeed(diretorio) {
  const versoes = new Set();
  for (const canal of ['stable', 'experimental']) {
    let arquivos;
    try {
      arquivos = await readdir(join(diretorio, canal));
    } catch (erro) {
      if (erro?.code === 'ENOENT') continue;
      throw erro;
    }
    for (const arquivo of arquivos.filter(nome => nome.endsWith('.json'))) {
      const conteudo = await readFile(join(diretorio, canal, arquivo), 'utf8');
      versoes.add(normalizarManifesto(JSON.parse(conteudo)).versao);
    }
  }
  return versoes;
}

async function gh(...argumentos) {
  const { stdout } = await executarArquivo('gh', argumentos, { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

async function aplicar(item, repositorio, temporario) {
  for (const nome of item.instaladores) {
    await gh('release', 'delete-asset', item.tag, nome, '--repo', repositorio, '--yes');
  }
  if (item.notas === null) return;

  const caminhoNotas = join(temporario, `${item.tag}.md`);
  await writeFile(caminhoNotas, item.notas, 'utf8');
  // Sem --latest=false, editar uma release antiga pode torná-la a "latest" usada no cálculo da próxima versão.
  await gh('release', 'edit', item.tag, '--repo', repositorio, '--notes-file', caminhoNotas, '--latest=false');
}

async function executar() {
  const { values } = parseArgs({
    options: {
      feed: { type: 'string' },
      repositorio: { type: 'string' },
      aplicar: { type: 'boolean', default: false },
    },
  });
  if (!values.feed || !values.repositorio) throw new Error('Informe --feed e --repositorio.');

  const versoesNoFeed = await lerVersoesDoFeed(resolve(values.feed));
  const paginas = JSON.parse(await gh('api', '--paginate', '--slurp', `repos/${values.repositorio}/releases`));
  const plano = planejarRetencao(paginas.flat(), versoesNoFeed);

  const temporario = await mkdtemp(join(tmpdir(), 'lawdo-retencao-'));
  try {
    for (const item of plano) {
      process.stdout.write(
        `${item.tag}: ${item.instaladores.length} instalador(es)${item.notas === null ? '' : ' e tabela das notas'}`
        + `${item.instaladores.map(nome => `\n  - ${nome}`).join('')}\n`
      );
      if (values.aplicar) await aplicar(item, values.repositorio, temporario);
    }
  } finally {
    await rm(temporario, { recursive: true, force: true });
  }

  process.stdout.write(values.aplicar
    ? `Retenção aplicada em ${plano.length} release(s).\n`
    : `Simulação: ${plano.length} release(s) seriam alteradas. Nada foi removido.\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  executar().catch(erro => {
    process.stderr.write(`${erro instanceof Error ? erro.message : 'Erro inesperado'}\n`);
    process.exitCode = 1;
  });
}
