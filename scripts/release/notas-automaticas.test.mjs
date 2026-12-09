import assert from 'node:assert/strict';
import test from 'node:test';

import { descreverUsados, extrairNotasDoPr, montarNotasAutomaticas } from './notas-automaticas.mjs';

const pr = (numero, extra = {}) => ({
  number: numero,
  title: `Titulo ${numero}`,
  body: '',
  mergedAt: `2026-01-0${numero}T10:00:00Z`,
  headRefName: `feature/f${numero}`,
  ...extra,
});

const corpo = secao => `## Resumo\n\nTexto\n\n## Notas de release\n\n${secao}\n\n## Pontos de atenção\n\n- [ ] item`;

test('extrai itens de alterações e correções da seção do PR', () => {
  const notas = extrairNotasDoPr(corpo('<!-- guia -->\nAlterações:\n- Novo X\n* Novo Y\n\nCorreções:\n- Corrige Z'));

  assert.deepEqual(notas, { alteracoes: ['Novo X', 'Novo Y'], correcoes: ['Corrige Z'] });
});

test('aceita subtítulos markdown e quebras de linha do Windows', () => {
  const notas = extrairNotasDoPr(corpo('### Alterações\r\n- Item\r\n### Correções\r\n- Outro'));

  assert.deepEqual(notas, { alteracoes: ['Item'], correcoes: ['Outro'] });
});

test('ignora itens de checkbox', () => {
  const notas = extrairNotasDoPr(corpo('Alterações:\n- [ ] Sem impacto para o usuário\n- Item real'));

  assert.deepEqual(notas, { alteracoes: ['Item real'], correcoes: [] });
});

test('"Sem impacto para o usuário" devolve listas vazias', () => {
  const notas = extrairNotasDoPr(corpo('Alterações:\n-\n\nCorreções:\n-\n\nSem impacto para o usuário'));

  assert.deepEqual(notas, { alteracoes: [], correcoes: [] });
});

test('sem seção ou com o template intacto devolve null', () => {
  assert.equal(extrairNotasDoPr('## Resumo\n\nTexto'), null);
  assert.equal(extrairNotasDoPr(null), null);
  assert.equal(extrairNotasDoPr(corpo('<!-- guia -->\nAlterações:\n-\n\nCorreções:\n-')), null);
});

test('junta as seções por ordem de integração sem repetir itens', () => {
  const { texto, usados } = montarNotasAutomaticas([
    pr(3, { body: corpo('Alterações:\n- Terceiro\n\nCorreções:\n- Conserta B') }),
    pr(1, { body: corpo('Alterações:\n- Primeiro\n- Terceiro\n\nCorreções:\n- Conserta A') }),
  ]);

  assert.equal(texto, '- Primeiro\n- Terceiro\n\nCorreções:\n- Conserta A\n- Conserta B');
  assert.deepEqual(usados.map(({ numero }) => numero), [1, 3]);
});

test('omite a seção de correções quando não há itens', () => {
  const { texto } = montarNotasAutomaticas([pr(1, { body: corpo('Alterações:\n- Só isso') })]);

  assert.equal(texto, '- Só isso');
});

test('usa o título do PR sem seção e o marca na descrição', () => {
  const { texto, usados } = montarNotasAutomaticas([pr(1, { title: 'Ajuste da tabela' })]);

  assert.equal(texto, '- Ajuste da tabela');
  assert.equal(usados[0].origem, 'titulo');
  assert.match(descreverUsados(usados), /#1 Ajuste da tabela \(sem seção "Notas de release"; usado o título\)/);
});

test('ignora PRs de versão automática e do Dependabot sem seção', () => {
  const { texto, usados } = montarNotasAutomaticas([
    pr(1, { title: 'update_versao_para_0_1_29', headRefName: 'codex/release-v0.1.29-1' }),
    pr(2, { headRefName: 'dependabot/npm_and_yarn/main/eslint' }),
    pr(3, { title: 'update_versao_para_0_1_30' }),
    pr(4, { body: corpo('Alterações:\n- Entregue') }),
  ]);

  assert.equal(texto, '- Entregue');
  assert.deepEqual(usados.map(({ numero }) => numero), [4]);
});

test('PR sem impacto fica registrado e não gera item', () => {
  const { texto, usados } = montarNotasAutomaticas([
    pr(1, { body: corpo('Sem impacto para o usuário') }),
    pr(2, { body: corpo('Alterações:\n- Visível') }),
  ]);

  assert.equal(texto, '- Visível');
  assert.equal(usados[0].origem, 'sem-impacto');
  assert.match(descreverUsados(usados), /#1 Titulo 1 \(sem impacto para o usuário\)/);
});

test('falha com orientação quando nenhum PR rende itens', () => {
  assert.throws(() => montarNotasAutomaticas([]), /Informe as notas manualmente/);
  assert.throws(
    () => montarNotasAutomaticas([pr(1, { body: corpo('Sem impacto para o usuário') })]),
    /Informe as notas manualmente/,
  );
});
