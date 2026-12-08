import assert from 'node:assert/strict';
import test from 'node:test';

import { classificarFalha, limiteTentativas } from './classificar-falha-release.mjs';

const semRunner = { name: 'Build macOS', conclusion: 'cancelled', steps: [] };
const falhaDeCodigo = { name: 'CI / Validar', conclusion: 'failure', steps: [{ name: 'Executar lint' }] };
const sucesso = { name: 'Build Linux x64', conclusion: 'success', steps: [{ name: 'Obter código' }] };
const ignorado = { name: 'Assinar e criar rascunho', conclusion: 'skipped', steps: [] };

test('retenta quando os jobs falhos não receberam runner', () => {
  const resultado = classificarFalha([sucesso, semRunner, ignorado], 1);

  assert.equal(resultado.retentar, true);
  assert.deepEqual(resultado.jobs, ['Build macOS']);
});

test('não retenta falha ocorrida em um passo', () => {
  assert.equal(classificarFalha([sucesso, falhaDeCodigo], 1).retentar, false);
});

test('não retenta quando há falha de código junto com falta de runner', () => {
  assert.equal(classificarFalha([semRunner, falhaDeCodigo], 1).retentar, false);
});

test('respeita o limite de tentativas', () => {
  assert.equal(classificarFalha([semRunner], limiteTentativas - 1).retentar, true);
  assert.equal(classificarFalha([semRunner], limiteTentativas).retentar, false);
});

test('não retenta sem jobs falhos ou sem a lista de passos', () => {
  assert.equal(classificarFalha([sucesso, ignorado], 1).retentar, false);
  assert.equal(classificarFalha([{ name: 'x', conclusion: 'failure' }], 1).retentar, false);
});
