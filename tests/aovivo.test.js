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
  await D.S.store.set('rh_sundays', '5x2-2027-01', { confirmado: true, folgas: { a: ['2027-01-05'] }, updatedBy: 'gerente', updatedAt: 'g1', sessao: 'outra-aba' });
  await D.S.store.set('rh_sundays', '5x2-2027-01-B', { confirmado: true, updatedBy: 'marcelo', updatedAt: 'm1', sessao: 'outro-computador' });
  assert.deepEqual(vistos, [['gerente', 'A'], ['marcelo', 'B']]);
  parar();
  await D.S.store.set('rh_sundays', '5x2-2027-01', { confirmado: true, updatedAt: 'z', sessao: 'x' });
  assert.equal(vistos.length, 2);
});

test('a tela liga e desliga o ao vivo', () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /const pa = D\.watch5x2\(mk/);
  assert.match(v, /pararAoVivo\?\.\(\); pararAoVivo = null;/);
});

test('v1.45.1: mês na confirmação da equipe (confirmado: false) não dá aviso falso ao abrir', async () => {
  D.S.store = memoryStore({ rh_sundays: { '5x2-2027-03': { confirmado: false, updatedAt: 'u1', updatedBy: 'marcelo', sessao: 'antiga' } } });
  const watchOrig = D.S.store.watch; // como o Firestore: manda a 1a resposta na hora
  D.S.store.watch = (col, id, cb) => { const p = watchOrig(col, id, cb); D.S.store.get(col, id).then(cb); return p; };
  const st = await D.load5x2('2027-03');
  assert.equal(st.mes, null);
  const vistos = [];
  const parar = D.watch5x2('2027-03', (doc) => vistos.push(doc), st.aoVivoEm);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(vistos.length, 0);
  parar();
});

test('v1.46: a tela ouve também a escala oficial do mês vizinho (semana da virada)', () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /D\.watch5x2\(x\.mk, \(doc\) => recarregarAoVivo\(doc\), \{ A: x\.updatedAt \}, \['A'\]\)/);
});

test('v1.46: watch5x2 só da versão A não ouve a B', async () => {
  D.S.store = memoryStore(); D.S.user = { id: 'marcelo' };
  const vistos = [];
  const parar = D.watch5x2('2026-12', (doc, v) => vistos.push(v), { A: null }, ['A']);
  await D.S.store.set('rh_sundays', '5x2-2026-12-B', { updatedAt: 'b', sessao: 'x' });
  await D.S.store.set('rh_sundays', '5x2-2026-12', { updatedAt: 'a', sessao: 'x' });
  assert.deepEqual(vistos, ['A']);
  parar();
});
