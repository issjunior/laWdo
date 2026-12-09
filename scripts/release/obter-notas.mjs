import { execFile } from 'node:child_process';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';

import {
  consultarPrsDesdeUltimaRelease,
  descreverUsados,
  montarNotasAutomaticas,
} from './notas-automaticas.mjs';
import { gerarSecoesNotas, normalizarTextoNotas } from './notas-release.mjs';

const executarArquivo = promisify(execFile);

export const tamanhoMaximoNotas = 20 * 1024;

const urlGist = /^https:\/\/gist\.github\.com\/([A-Za-z0-9-]+)\/([0-9a-f]+)\/?$/;

function falhar(mensagem) {
  throw new Error(mensagem);
}

const mesmoDono = (primeiro, segundo) => primeiro?.toLowerCase() === segundo?.toLowerCase();

export function escolherFonte({ campo, url }) {
  const texto = campo?.trim() ?? '';
  const endereco = url?.trim() ?? '';
  if (texto && endereco) {
    falhar('Informe apenas uma fonte de notas: o campo de texto ou o link do Gist. Deixe ambos vazios para gerar as notas automaticamente.');
  }
  if (!texto && !endereco) return { tipo: 'automatico' };
  return texto ? { tipo: 'campo', texto } : { tipo: 'gist', url: endereco };
}

export function identificarGist(url, dono) {
  const correspondencia = urlGist.exec(url);
  if (!correspondencia) falhar('O link deve ter o formato https://gist.github.com/<dono>/<id>.');
  if (!mesmoDono(correspondencia[1], dono)) falhar(`O Gist deve pertencer a ${dono}.`);
  return correspondencia[2];
}

export function extrairNotasDoGist(gist, dono) {
  // O dono na URL é decorativo para a API; vale o dono devolvido por ela.
  if (!mesmoDono(gist?.owner?.login, dono)) falhar(`O Gist deve pertencer a ${dono}.`);
  const arquivos = Object.values(gist.files ?? {});
  if (arquivos.length !== 1 || !arquivos[0]?.filename?.toLowerCase().endsWith('.md')) {
    falhar('O Gist deve conter um único arquivo .md.');
  }
  const [arquivo] = arquivos;
  if (arquivo.truncated || arquivo.size > tamanhoMaximoNotas || typeof arquivo.content !== 'string') {
    falhar(`O arquivo do Gist deve ter no máximo ${tamanhoMaximoNotas / 1024} KB.`);
  }
  return arquivo.content;
}

export function validarNotas(texto) {
  const notas = normalizarTextoNotas(texto);
  // O marcador é em maiúsculas; a palavra "pendente" em texto corrente não é placeholder.
  if (notas.length < 10 || /\bPENDENTE\b|<[^>]+>/.test(notas)) {
    falhar('Informe um resumo final da atualização, sem placeholders, para o manifesto assinado.');
  }
  // A promoção recusa notas com outras seções; falhar aqui evita descobrir isso depois dos builds.
  const secoes = [...gerarSecoesNotas(notas).matchAll(/^## (.+)$/gm)].map(([, secao]) => secao);
  if (secoes.join('|') !== 'Alterações|Correções') {
    falhar('Use somente as seções "Alterações" e "Correções"; subtítulos devem começar com ###.');
  }
  return notas;
}

async function consultarGist(id) {
  try {
    const { stdout } = await executarArquivo('gh', ['api', `gists/${id}`], { maxBuffer: 4 * 1024 * 1024 });
    return JSON.parse(stdout);
  } catch {
    // O token do Actions pode não ter acesso a gists; a leitura por identificador é anônima.
    const resposta = await fetch(`https://api.github.com/gists/${id}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'lawdo-release' },
    });
    if (!resposta.ok) falhar(`Não foi possível ler o Gist (HTTP ${resposta.status}).`);
    return resposta.json();
  }
}

export async function obterNotas(
  { campo, url, dono, repositorio },
  consultar = consultarGist,
  consultarPrs = consultarPrsDesdeUltimaRelease,
) {
  const fonte = escolherFonte({ campo, url });
  if (fonte.tipo === 'campo') return { notas: validarNotas(fonte.texto), gistId: null, origem: 'campo' };
  if (fonte.tipo === 'automatico') {
    const { texto, usados } = montarNotasAutomaticas(await consultarPrs(repositorio));
    return { notas: validarNotas(texto), gistId: null, origem: 'prs', usados };
  }

  if (!dono) falhar('GITHUB_REPOSITORY_OWNER não foi informado.');
  const gistId = identificarGist(fonte.url, dono);
  return { notas: validarNotas(extrairNotasDoGist(await consultar(gistId), dono)), gistId, origem: 'gist' };
}

async function executar() {
  const { values } = parseArgs({ options: { saida: { type: 'string' } } });
  if (!values.saida) falhar('Informe --saida <diretório>.');

  const { notas, gistId, origem, usados } = await obterNotas({
    campo: process.env.NOTAS_ATUALIZACAO,
    url: process.env.URL_NOTAS_GIST,
    dono: process.env.GITHUB_REPOSITORY_OWNER,
    repositorio: process.env.GITHUB_REPOSITORY,
  });

  const saida = resolve(values.saida);
  await mkdir(saida, { recursive: true });
  await writeFile(join(saida, 'notas.md'), `${notas}\n`, 'utf8');
  if (gistId) await writeFile(join(saida, 'gist-id'), `${gistId}\n`, 'utf8');

  if (process.env.GITHUB_STEP_SUMMARY) {
    const prsConsiderados = usados ? `\n### PRs considerados\n\n${descreverUsados(usados)}\n` : '';
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      `## Prévia das notas da release\n\n${gerarSecoesNotas(notas)}\n${prsConsiderados}`,
      'utf8',
    );
  }
  const rotulos = { campo: 'do campo de texto', gist: 'do Gist', prs: 'dos PRs integrados desde a última release' };
  process.stdout.write(`Notas obtidas ${rotulos[origem]}.\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  executar().catch(erro => {
    process.stderr.write(`${erro instanceof Error ? erro.message : 'Erro inesperado'}\n`);
    process.exitCode = 1;
  });
}
