import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { lerVersaoProjeto } from './versao-projeto.mjs';

export function conferirVersao(atual, esperada) {
  if (!esperada) throw new Error('Informe --esperada <versão>.');
  if (atual !== esperada) {
    throw new Error(`A versão do projeto (${atual}) difere da esperada (${esperada}).`);
  }
}

async function executar() {
  const { values } = parseArgs({ options: { esperada: { type: 'string' } } });
  conferirVersao(await lerVersaoProjeto(), values.esperada);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  executar().catch(erro => {
    process.stderr.write(`${erro instanceof Error ? erro.message : 'Erro inesperado'}\n`);
    process.exitCode = 1;
  });
}
