// v1.45 (24/12): "a escala não aparece atualizada para os outros logins" — a tela da Escala 5x2 escuta o banco
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { memoryStore } from '../public/js/store.js';
import * as D from '../public/js/data.js';

test('gravação de OUTRO login avisa a tela aberta; a própria gravação não', async () => {
  D.S.store = memoryStore(); D.S.user = { id: 'marcelo' };
  const vistos = [];
  const parar = D.watch5x2('2027-01', (doc, v) => vistos.push([doc.updatedBy, v]));
  await D.save5x2Mes('2027-01', { confirmado: true, folgas: {} }); // esta aba
  assert.equal(vistos.length, 0);
  await D.S.store.set('rh_sundays', '5x2-2027-01', { confirmado: true, folgas: { a: ['2027-01-05'] }, updatedBy: 'gerente', sessao: 'outra-aba' });
  await D.S.store.set('rh_sundays', '5x2-2027-01-B', { confirmado: true, updatedBy: 'marcelo', sessao: 'outro-computador' });
  assert.deepEqual(vistos, [['gerente', 'A'], ['marcelo', 'B']]);
  parar();
  await D.S.store.set('rh_sundays', '5x2-2027-01', { confirmado: true, sessao: 'x' });
  assert.equal(vistos.length, 2);
});

test('Firestore: a 1ª resposta do onSnapshot (estado já carregado) é ignorada', () => {
  const src = fs.readFileSync(new URL('../public/js/store.js', import.meta.url), 'utf8');
  assert.match(src, /if \(primeira\) \{ primeira = false; return; \}/);
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /pararAoVivo = D\.watch5x2\(mk/);
  assert.match(v, /pararAoVivo\?\.\(\); pararAoVivo = null;/);
});
