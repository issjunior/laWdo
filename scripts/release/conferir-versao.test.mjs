import assert from 'node:assert/strict';
import test from 'node:test';

import { conferirVersao } from './conferir-versao.mjs';

test('aceita somente a versão esperada', () => {
  assert.doesNotThrow(() => conferirVersao('1.2.3', '1.2.3'));
  assert.throws(() => conferirVersao('1.2.3', '1.2.4'), /difere/);
  assert.throws(() => conferirVersao('1.2.3', undefined), /--esperada/);
});
