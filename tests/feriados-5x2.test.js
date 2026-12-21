// v1.34.9 (10/12): "alterar equipe" não pode apagar os feriados/dias especiais do mês (25/12 e 01/01 fechados)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../public/js/data.js';

const banco = new Map();
D.S.store = {
  get: async (c, id) => (banco.has(`${c}/${id}`) ? structuredClone(banco.get(`${c}/${id}`)) : null),
  set: async (c, id, v) => { banco.set(`${c}/${id}`, structuredClone(v)); },
  del: async (c, id) => { banco.delete(`${c}/${id}`); },
};

test('feriados do mês ficam guardados quando a escala volta para a confirmação da equipe', async () => {
  const extras = [{ date: '2026-12-25', tipo: 'fechado', lojas: ['bingen', 'correas', 'coronel'], nome: 'Natal' }];
  await D.save5x2Mes('2026-12', { equipe: ['a'], confirmado: true, folgas: {}, extras });
  // o que o "alterar equipe" faz agora: guarda só os feriados e volta para a confirmação
  await D.save5x2Mes('2026-12', { extras, confirmado: false });
  const st = await D.load5x2('2026-12');
  assert.equal(st.mes, null);
  assert.deepEqual(st.extrasSalvos.map((e) => e.date), ['2026-12-25']);
});

test('a tela não usa mais o apagar do mês no "alterar equipe"', () => {
  const src = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.ok(!/act === 'refazer'[^\n]*clear5x2Mes/.test(src));
  assert.match(src, /extras: extrasMes\(\),/); // ao confirmar a equipe, os feriados guardados voltam
});

test('v1.37.1: "alterar equipe" guarda o modo do horário, a terça de cada loja e os horários feitos à mão', async () => {
  const hs = { horarioModo: 'dia', horarioLoja: false, diaCedo: { coronel: '2027-01-19' }, horasDia: { a: { '2027-01-06': ['10:00', '16:00'] } } };
  await D.save5x2Mes('2027-01', { equipe: ['a'], confirmado: true, folgas: {}, extras: [], ...hs });
  const st0 = await D.load5x2('2027-01');
  await D.save5x2Mes('2027-01', { extras: [], confirmado: false, ...D.horarioDoMes(st0.mes) });
  const st = await D.load5x2('2027-01');
  assert.equal(st.mes, null);
  assert.deepEqual(st.horarioSalvo, hs);
  const src = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(src, /act === 'refazer'[^\n]*horarioDoMes/);
  assert.match(src, /\.\.\.D\.horarioDoMes\(st\.mes \|\| st\.horarioSalvo/);
});

test('v1.38: dia da semana que vira o mês (ex.: 03/01) muda direto na escala do mês dono (dezembro)', async () => {
  await D.save5x2Mes('2026-12', { equipe: ['igor', 'jef'], confirmado: true, folgas: { jef: ['2027-01-03'] }, cobre: {}, extras: [] });
  const r = await D.editaDiaVizinho('2026-12', 'igor', '2027-01-03', 'bingen');
  assert.equal(r.cobre.igor['2027-01-03'], 'bingen');
  const st = await D.load5x2('2027-01');
  assert.equal(st.vizinhos.ant.cobre.igor['2027-01-03'], 'bingen');
  assert.deepEqual(st.vizinhos.ant.folgas.jef, ['2027-01-03']);
  const r2 = await D.editaDiaVizinho('2026-12', 'igor', '2027-01-03', 'T');
  assert.equal(r2.cobre.igor['2027-01-03'], undefined);
  assert.equal(await D.editaDiaVizinho('2025-01', 'igor', '2025-01-03', 'F'), null);
  const src = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(src, /if \(dono\) \{ await salvaDiaVizinho\(dono, pid, d, v \? u : 'T'\); return; \}/);
});

test('v1.39: Aplicar da semana do mês anterior usa só as folgas do mês dono (a cópia em janeiro pode estar velha)', async () => {
  await D.save5x2Mes('2026-12', { equipe: ['p'], confirmado: true, folgas: { p: ['2026-12-29'] }, cobre: {}, extras: [] });
  await D.save5x2Mes('2027-01', { equipe: ['p'], confirmado: true, folgas: { p: ['2026-12-30', '2027-01-06'] }, cobre: {}, extras: [] }); // copia velha: 30/12
  const st = await D.load5x2('2027-01');
  const antes = new Set(st.vizinhos.ant.folgas.p), depois = new Set(['2026-12-29', '2026-12-30']);
  let r = null; for (const d of ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']) if (antes.has(d) !== depois.has(d)) r = (await D.editaDiaVizinho('2026-12', 'p', d, depois.has(d) ? 'F' : 'T')) || r;
  assert.ok(r && r.folgas.p.includes('2026-12-30'));
  const src = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(src, /const antes = new Set\(\(vz\?\.folgas \|\| \{\}\)\[x\.pid\] \|\| \[\]\)/);
});

test('v1.45: extra incluído em janeiro — mexer num dia da semana de dezembro só muda aquele dia', async () => {
  await D.save5x2Mes('2026-12', { equipe: ['jef'], confirmado: true, folgas: { jef: ['2026-12-28'] }, cobre: {}, extras: [] });
  const r = await D.editaDiaVizinho('2026-12', 'x1', '2027-01-02', 'T');
  assert.deepEqual(r.folgas.x1, ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03']);
  assert.deepEqual(r.folgas.jef, ['2026-12-28']);
  const r2 = await D.editaDiaVizinho('2026-12', 'jef', '2027-01-02', 'F');
  assert.deepEqual(r2.folgas.jef, ['2026-12-28', '2027-01-02']);
});
