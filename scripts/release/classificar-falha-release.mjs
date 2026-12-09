import { execFile } from 'node:child_process';
import { appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const executarArquivo = promisify(execFile);

export const limiteTentativas = 3;

const conclusoesComFalha = new Set(['failure', 'cancelled', 'timed_out', 'startup_failure']);

// Um job que nunca recebeu runner termina sem nenhum passo; falha de código sempre tem passos.
export function classificarFalha(jobs, tentativa) {
  const falhos = jobs.filter(job => conclusoesComFalha.has(job.conclusion));
  const nomes = falhos.map(job => job.name);
  const nao = motivo => ({ retentar: false, motivo, jobs: nomes });

  if (!Number.isSafeInteger(tentativa) || tentativa < 1) return nao('Número da tentativa inválido.');
  if (tentativa >= limiteTentativas) return nao(`Limite de ${limiteTentativas} tentativas atingido.`);
  if (falhos.length === 0) return nao('Nenhum job falho foi encontrado.');
  if (falhos.some(job => !Array.isArray(job.steps) || job.steps.length > 0)) {
    return nao('Há job que falhou durante a execução; a falha precisa ser analisada.');
  }
  return { retentar: true, motivo: 'Os jobs falhos não chegaram a receber um runner.', jobs: nomes };
}

async function gh(...argumentos) {
  const { stdout } = await executarArquivo('gh', argumentos, { maxBuffer: 16 * 1024 * 1024 });
  return stdout;
}

async function executar() {
  const { values } = parseArgs({
    options: {
      execucao: { type: 'string' },
      tentativa: { type: 'string' },
      repositorio: { type: 'string' },
    },
  });
  const { execucao, repositorio } = values;
  const tentativa = Number(values.tentativa);
  if (!execucao || !repositorio) throw new Error('Informe --execucao, --tentativa e --repositorio.');

  const { jobs } = JSON.parse(await gh(
    'run', 'view', execucao, '--repo', repositorio, '--attempt', String(tentativa), '--json', 'jobs'
  ));
  const resultado = classificarFalha(jobs, tentativa);
  if (resultado.retentar) await gh('run', 'rerun', execucao, '--repo', repositorio, '--failed');

  const resumo = [
    resultado.retentar ? '## Jobs reexecutados' : '## Nenhuma reexecução',
    '',
    resultado.motivo,
    '',
    ...resultado.jobs.map(nome => `- ${nome}`),
    '',
  ].join('\n');
  process.stdout.write(resumo);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, resumo, 'utf8');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  executar().catch(erro => {
    process.stderr.write(`${erro instanceof Error ? erro.message : 'Erro inesperado'}\n`);
    process.exitCode = 1;
  });
}
