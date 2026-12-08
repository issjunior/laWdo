import assert from 'node:assert/strict';
import test from 'node:test';

import { obterNotas, tamanhoMaximoNotas } from './obter-notas.mjs';

const dono = 'issjunior';
const url = 'https://gist.github.com/issjunior/0123456789abcdef';
const markdown = '## Alterações\r\n\r\n- Novo fluxo de release.\r\n\r\n## Correções\r\n\r\n- Ajuste no Linux.\r\n';

function gist(arquivos = [{}], login = dono) {
  return {
    owner: { login },
    files: Object.fromEntries(arquivos.map((arquivo, indice) => {
      const completo = { filename: `notas-${indice}.md`, size: 100, truncated: false, content: markdown, ...arquivo };
      return [completo.filename, completo];
    })),
  };
}

const semConsulta = () => assert.fail('o Gist não deveria ser consultado');

test('exige exatamente uma fonte de notas', async () => {
  await assert.rejects(obterNotas({ campo: ' ', url: '', dono }, semConsulta), /exatamente uma fonte/);
  await assert.rejects(obterNotas({ campo: 'Notas finais', url, dono }, semConsulta), /exatamente uma fonte/);
});

test('converte o campo de linha única em texto com quebras', async () => {
  const resultado = await obterNotas({ campo: '- Item um\\n\\nCorreções:\\n- Item dois', dono }, semConsulta);

  assert.deepEqual(resultado, { notas: '- Item um\n\nCorreções:\n- Item dois', gistId: null });
});

test('lê o markdown do Gist e devolve o identificador', async () => {
  const resultado = await obterNotas({ url, dono }, async id => {
    assert.equal(id, '0123456789abcdef');
    return gist();
  });

  assert.equal(resultado.gistId, '0123456789abcdef');
  assert.match(resultado.notas, /^## Alterações\n\n- Novo fluxo/);
});

test('recusa URL inválida ou de outro dono antes de consultar', async () => {
  for (const invalida of ['http://gist.github.com/issjunior/abc', 'https://example.com/issjunior/abc', `${url}/raw`]) {
    await assert.rejects(obterNotas({ url: invalida, dono }, semConsulta), /formato/);
  }
  await assert.rejects(obterNotas({ url: 'https://gist.github.com/outro/abc', dono }, semConsulta), /pertencer/);
});

test('recusa Gist cujo dono real diverge do dono na URL', async () => {
  await assert.rejects(obterNotas({ url, dono }, async () => gist([{}], 'outro')), /pertencer/);
});

test('exige um único arquivo markdown dentro do limite', async () => {
  const casos = [
    [gist([{}, {}]), /único arquivo/],
    [gist([{ filename: 'notas.txt' }]), /único arquivo/],
    [gist([{ size: tamanhoMaximoNotas + 1 }]), /no máximo/],
    [gist([{ truncated: true }]), /no máximo/],
  ];
  for (const [resposta, erro] of casos) {
    await assert.rejects(obterNotas({ url, dono }, async () => resposta), erro);
  }
});

test('recusa notas curtas, com placeholders ou com seções extras', async () => {
  await assert.rejects(obterNotas({ campo: 'curto', dono }), /placeholders/);
  await assert.rejects(obterNotas({ campo: 'Resumo PENDENTE da versão', dono }), /placeholders/);
  await assert.rejects(obterNotas({ campo: 'Versão <numero> publicada', dono }), /placeholders/);
  await assert.rejects(obterNotas({ campo: '- Item\\n## Outra seção\\n- Item', dono }), /somente as seções/);
});
