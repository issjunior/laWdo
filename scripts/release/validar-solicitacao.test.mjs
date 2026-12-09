import assert from 'node:assert/strict';
import test from 'node:test';

import { validarSolicitacao } from './validar-solicitacao.mjs';

const base = {
  GITHUB_REF: 'refs/heads/main',
  MODO: 'criar',
  INCLUIR_WINDOWS: 'true',
  INCLUIR_LINUX: 'true',
  INCLUIR_MACOS: 'true',
};

test('aceita a release completa a partir da main', () => {
  assert.deepEqual(validarSolicitacao(base), ['windows', 'linux', 'macos']);
});

test('recusa outra branch e modo desconhecido', () => {
  assert.throws(() => validarSolicitacao({ ...base, GITHUB_REF: 'refs/heads/feature' }), /main/);
  assert.throws(() => validarSolicitacao({ ...base, MODO: 'outro' }), /criar ou retomar/);
});

test('exige ao menos uma plataforma', () => {
  const nenhuma = { ...base, INCLUIR_WINDOWS: 'false', INCLUIR_LINUX: 'false', INCLUIR_MACOS: 'false' };

  assert.throws(() => validarSolicitacao(nenhuma), /ao menos uma/);
});

test('release parcial exige CONFIRMO', () => {
  const parcial = { ...base, INCLUIR_MACOS: 'false' };

  assert.throws(() => validarSolicitacao(parcial), /CONFIRMO/);
  assert.deepEqual(validarSolicitacao({ ...parcial, CONFIRMACAO_PLATAFORMAS_OMITIDAS: ' confirmo ' }), ['windows', 'linux']);
});
