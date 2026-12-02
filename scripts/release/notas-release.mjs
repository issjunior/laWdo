const rotulosPlataforma = {
  windows: 'Windows',
  linux: 'Linux',
  macos: 'macOS',
};

const cabecalhoAlteracoes = /^(?:##\s*)?Alterações:?\s*$/m;
const cabecalhoCorrecoes = /^(?:##\s*)?Correções:?\s*$/m;

function escaparCelula(valor) {
  return String(valor).replaceAll('|', '\\|');
}

export function normalizarTextoNotas(texto) {
  return texto.replaceAll('\\n', '\n').replace(/\r\n?/g, '\n').trim();
}

export function separarSecoesNotas(texto) {
  const normalizado = normalizarTextoNotas(texto);
  const correcoes = normalizado.match(cabecalhoCorrecoes);
  const antes = correcoes ? normalizado.slice(0, correcoes.index) : normalizado;
  const depois = correcoes ? normalizado.slice(correcoes.index + correcoes[0].length) : '';

  return {
    alteracoes: antes.replace(cabecalhoAlteracoes, '').trim(),
    correcoes: depois.trim(),
  };
}

export function gerarSecoesNotas(texto) {
  const { alteracoes, correcoes } = separarSecoesNotas(texto);
  if (!alteracoes) throw new Error('As alterações da release não podem ficar vazias.');

  return [
    '## Alterações',
    '',
    alteracoes,
    '',
    '## Correções',
    '',
    correcoes || '- Nenhuma correção adicional informada.',
    '',
  ].join('\n');
}

export function gerarNotasRelease(manifesto, alteracoes) {
  const secoes = gerarSecoesNotas(alteracoes);

  const linhasInstaladores = manifesto.artefatos.map(artefato => (
    `| ${rotulosPlataforma[artefato.plataforma] ?? artefato.plataforma} `
    + `| ${escaparCelula(artefato.arquitetura)} `
    + `| ${escaparCelula(artefato.formato)} `
    + `| [${escaparCelula(artefato.nome)}](${artefato.url}) |`
  ));

  return [
    secoes,
    '**Instaladores**',
    '',
    '| Plataforma | Arquitetura | Formato | Download |',
    '| --- | --- | --- | --- |',
    ...linhasInstaladores,
    '',
  ].join('\n');
}
