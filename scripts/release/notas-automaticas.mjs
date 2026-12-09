import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const executarArquivo = promisify(execFile);

const cabecalhoSecaoPr = /^##\s+Notas de release\s*$/im;
const proximoCabecalho = /^##\s+/m;
const cabecalhoAlteracoes = /^(?:###\s*)?Alterações:?\s*$/i;
const cabecalhoCorrecoes = /^(?:###\s*)?Correções:?\s*$/i;
const itemLista = /^\s*[-*]\s+(?!\[[ xX]\])(.+?)\s*$/;
const semImpacto = /sem impacto para o usu[aá]rio/i;

const prefixosIgnorados = ['codex/release-v'];
const prefixosIgnoradosSemSecao = ['dependabot/'];
const tituloVersaoAutomatica = /^update_versao_para_/;

function falhar(mensagem) {
  throw new Error(mensagem);
}

// Devolve null quando o PR não tem a seção preenchida (usa o título como fallback);
// devolve listas vazias quando o autor declarou que não há impacto para o usuário.
export function extrairNotasDoPr(corpo) {
  const texto = String(corpo ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n?/g, '\n');
  const inicio = cabecalhoSecaoPr.exec(texto);
  if (!inicio) return null;

  const resto = texto.slice(inicio.index + inicio[0].length);
  const fim = proximoCabecalho.exec(resto);
  const secao = fim ? resto.slice(0, fim.index) : resto;

  const notas = { alteracoes: [], correcoes: [] };
  let atual = 'alteracoes';
  for (const linha of secao.split('\n')) {
    if (cabecalhoAlteracoes.test(linha.trim())) atual = 'alteracoes';
    else if (cabecalhoCorrecoes.test(linha.trim())) atual = 'correcoes';
    else {
      const item = itemLista.exec(linha);
      if (item) notas[atual].push(item[1]);
    }
  }

  if (notas.alteracoes.length || notas.correcoes.length) return notas;
  return semImpacto.test(secao) ? notas : null;
}

export function deveIgnorarPr(pr) {
  const ramo = pr.headRefName ?? '';
  return prefixosIgnorados.some(prefixo => ramo.startsWith(prefixo)) || tituloVersaoAutomatica.test(pr.title ?? '');
}

export function montarNotasAutomaticas(prs) {
  const alteracoes = [];
  const correcoes = [];
  const usados = [];
  const adicionar = (lista, item) => {
    if (!lista.includes(item)) lista.push(item);
  };

  const ordenados = prs
    .filter(pr => !deveIgnorarPr(pr))
    .sort((a, b) => String(a.mergedAt).localeCompare(String(b.mergedAt)));

  for (const pr of ordenados) {
    const notas = extrairNotasDoPr(pr.body);
    if (notas) {
      notas.alteracoes.forEach(item => adicionar(alteracoes, item));
      notas.correcoes.forEach(item => adicionar(correcoes, item));
      usados.push({ numero: pr.number, titulo: pr.title, origem: notas.alteracoes.length || notas.correcoes.length ? 'secao' : 'sem-impacto' });
      continue;
    }
    if (prefixosIgnoradosSemSecao.some(prefixo => (pr.headRefName ?? '').startsWith(prefixo))) continue;
    adicionar(alteracoes, pr.title);
    usados.push({ numero: pr.number, titulo: pr.title, origem: 'titulo' });
  }

  if (!alteracoes.length && !correcoes.length) {
    falhar('Nenhum PR com notas de release foi integrado desde a última release. Informe as notas manualmente.');
  }

  const linhas = alteracoes.map(item => `- ${item}`);
  if (correcoes.length) linhas.push('', 'Correções:', ...correcoes.map(item => `- ${item}`));
  return { texto: linhas.join('\n'), usados };
}

export function descreverUsados(usados) {
  return usados.map(({ numero, titulo, origem }) => {
    const marca = origem === 'titulo' ? ' (sem seção "Notas de release"; usado o título)' : origem === 'sem-impacto' ? ' (sem impacto para o usuário)' : '';
    return `- #${numero} ${titulo}${marca}`;
  }).join('\n');
}

export async function consultarPrsDesdeUltimaRelease(repositorio) {
  if (!repositorio) falhar('GITHUB_REPOSITORY não foi informado.');

  const { stdout: saidaRelease } = await executarArquivo('gh', ['api', `repos/${repositorio}/releases/latest`]);
  const release = JSON.parse(saidaRelease);
  let desde = release.published_at;
  try {
    const { stdout } = await executarArquivo('git', ['log', '-1', '--format=%cI', `refs/tags/${release.tag_name}`]);
    if (stdout.trim()) desde = stdout.trim();
  } catch {
    // Sem a tag local, vale a data de publicação da release.
  }
  if (!desde) falhar('Não foi possível determinar a data da última release.');
  desde = new Date(desde).toISOString().replace(/\.\d{3}Z$/, 'Z');

  const { stdout } = await executarArquivo('gh', [
    'pr', 'list', '--repo', repositorio, '--state', 'merged', '--base', 'main',
    '--search', `merged:>${desde}`, '--limit', '200',
    '--json', 'number,title,body,mergedAt,headRefName',
  ], { maxBuffer: 16 * 1024 * 1024 });
  return JSON.parse(stdout);
}
