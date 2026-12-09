import { pathToFileURL } from 'node:url';

import { lerVersaoProjeto } from './versao-projeto.mjs';

function falhar(mensagem) {
  throw new Error(mensagem);
}

export function validarSolicitacao(ambiente) {
  const plataformas = {
    windows: ambiente.INCLUIR_WINDOWS === 'true',
    linux: ambiente.INCLUIR_LINUX === 'true',
    macos: ambiente.INCLUIR_MACOS === 'true',
  };
  const confirmacao = ambiente.CONFIRMACAO_PLATAFORMAS_OMITIDAS?.trim().toUpperCase();
  const modo = ambiente.MODO?.trim();

  if (ambiente.GITHUB_REF !== 'refs/heads/main') {
    falhar('A criação de release deve ser iniciada exclusivamente a partir da branch main.');
  }

  if (modo !== 'criar' && modo !== 'retomar') {
    falhar('O modo deve ser criar ou retomar.');
  }

  if (!Object.values(plataformas).some(Boolean)) {
    falhar('Selecione ao menos uma plataforma para a release.');
  }

  if (Object.values(plataformas).some(incluida => !incluida) && confirmacao !== 'CONFIRMO') {
    falhar('Para uma release parcial, informe CONFIRMO no campo de confirmação.');
  }

  return Object.entries(plataformas)
    .filter(([, incluida]) => incluida)
    .map(([plataforma]) => plataforma);
}

async function executar() {
  const plataformas = validarSolicitacao(process.env);
  const versao = await lerVersaoProjeto();
  process.stdout.write(`Solicitação válida sobre a versão atual ${versao}: ${plataformas.join(', ')}.\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  executar().catch(erro => {
    process.stderr.write(`${erro instanceof Error ? erro.message : 'Erro inesperado'}\n`);
    process.exitCode = 1;
  });
}
