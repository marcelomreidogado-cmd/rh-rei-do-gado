import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { montarFolha, htmlFolha } from '../public/js/views/escalaFolha.js';

test('v1.41: folha da equipe — F, sigla da loja que vai cobrir, feriado, férias e filtro por loja', () => {
  const un = (ex = {}) => ({ nome: '', abre: [0, 2, 3, 4, 5, 6], horario: { 2: ['09:00', '19:00'], 0: ['09:00', '14:00'] }, extras: ex });
  const m = {
    unidades: { bin: { ...un(), nome: 'Bingen' }, cor: { ...un({ '2027-01-01': { tipo: 'fechado' } }), nome: 'Coronel' } },
    pessoas: [{ id: 'a', nome: 'ANA SOUZA', unidade: 'cor', funcao: 'atendimento' }, { id: 'b', nome: 'BRUNO LIMA', unidade: 'bin', funcao: 'atendimento' }],
    folgas: { a: ['2027-01-05'] }, cobre: { a: { '2027-01-06': 'bin' } }, funcoes: { atendimento: 'Atendimento' },
    unavailable: (id, d) => (id === 'b' && d >= '2027-01-10' ? 'férias' : ''),
  };
  const dias = ['2027-01-01', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-10'];
  const f = montarFolha({ m, dias, carga: null, sigla: (n) => n.slice(0, 3), mk: '2027-01' });
  const ana = f.grupos.find((g) => g.loja === 'Coronel').pessoas[0];
  assert.deepEqual(ana.cel.map((c) => c.t), ['Fe', '', 'F', 'Bin', '']);
  const bruno = f.grupos.find((g) => g.loja === 'Bingen').pessoas[0];
  assert.equal(bruno.cel[4].t, 'Fé');
  assert.match(f.sub, /Ter 09:00–19:00 · Dom 09:00–14:00/);
  const so = montarFolha({ m, dias, carga: null, sigla: (n) => n.slice(0, 3), mk: '2027-01', loja: 'bin' });
  assert.equal(so.grupos.length, 1);
  assert.equal(so.grupos[0].vem.length, 1); // a Ana vem cobrir o Bingen no dia 06
  assert.match(htmlFolha(f), /Escala/);
});

test('v1.41: cabeçalho com horário de cada dia, dias especiais e abertura extra', () => {
  const lj = { nome: 'Coronel', abre: [0, 2, 3, 4, 5, 6], horario: { 2: ['09:30', '19:00'], 3: ['09:30', '19:00'], 4: ['09:30', '19:00'], 5: ['09:30', '19:00'], 6: ['09:00', '19:30'], 0: ['09:00', '14:00'] },
    extras: { '2026-12-24': { tipo: 'horario', horario: { 4: ['09:00', '16:00'] } }, '2026-12-25': { tipo: 'fechado' }, '2026-12-28': { tipo: 'extra', horario: { 1: ['09:00', '19:00'] } } } };
  const m = { unidades: { cor: lj }, pessoas: [{ id: 'a', nome: 'ANA', unidade: 'cor', funcao: 'atendimento' }], folgas: {}, cobre: {}, funcoes: {}, unavailable: () => '' };
  const dias = ['2026-12-24', '2026-12-25', '2026-12-28'];
  const f = montarFolha({ m, dias, carga: null, sigla: (n) => n.slice(0, 3), mk: '2026-12' });
  assert.match(f.sub, /Ter a Sex 09:30–19:00 · Sáb 09:00–19:30 · Dom 09:00–14:00/);
  assert.match(f.especiais, /25\/12 fechado/);
  assert.match(f.especiais, /24\/12/);
  assert.equal(f.grupos[0].pessoas[0].cel[2].k, 't'); // segunda com abertura extra: trabalha, nao "fechada"
  assert.ok(f.dias[0].esp);
});

test('v1.50: folha da equipe — cor de cada loja, dias com horário diferente marcados e listados', async () => {
  const { ljDe } = await import('../public/js/views/escalaFolha.js');
  assert.equal(ljDe('Bingen'), 'lj-bin'); assert.equal(ljDe('Correas'), 'lj-cor'); assert.equal(ljDe('Coronel'), 'lj-corn'); assert.equal(ljDe('Loja X'), '');
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /FIXAS = \{ bingen: 'Bin', correas: 'Cor', coronel: 'Corn' \}/);
});

test('v1.50 (revisão): horário curto na linha, dia diferente marcado e listado, Vem cobrir com sigla e cor', () => {
  const un = (nome) => ({ nome, abre: [0, 2, 3, 4, 5, 6], horario: { 2: ['09:00', '19:00'] }, extras: {} });
  const m = { unidades: { bin: un('Bingen'), cor: un('Coronel') }, pessoas: [{ id: 'a', nome: 'ANA SOUZA', unidade: 'cor', funcao: 'atendimento' }],
    folgas: {}, cobre: { a: { '2027-01-06': 'bin' } }, funcoes: { atendimento: 'Atendimento' }, unavailable: () => '' };
  const carga = { a: { dias: { '2027-01-05': { ini: '08:50', fim: '19:00' }, '2027-01-12': { ini: '08:20', fim: '19:00', diferente: true } } } };
  const dias = ['2027-01-05', '2027-01-06', '2027-01-12'];
  const sig = (n) => ({ Bingen: 'Bin', Coronel: 'Corn' }[n]);
  const f = montarFolha({ m, dias, carga, sigla: sig, mk: '2027-01' });
  const g = f.grupos.find((x) => x.loja === 'Coronel'), ana = g.pessoas[0];
  assert.equal(ana.horario, 'Ter–Sex 08:50–19:00');
  assert.deepEqual(ana.cel.map((c) => !!c.dif), [false, false, true]);
  assert.deepEqual(g.difs, [{ nome: 'ANA SOUZA', dias: ['12/01 08:20–19:00'] }]);
  assert.equal(ana.cel[1].lj, 'lj-bin'); assert.equal(g.lj, 'lj-corn');
  const so = montarFolha({ m, dias, carga, sigla: sig, mk: '2027-01', loja: 'bin' });
  assert.deepEqual(so.grupos[0].vem[0].cel[1], { t: 'Bin', k: 'cob', lj: 'lj-bin' });
  assert.match(htmlFolha(f), /fl-dif/); assert.match(htmlFolha(f), /Horário diferente/);
});

test('v1.50 (testador): extra mostra os dias que vem (sábado que repete + dia avulso), nunca Ter–Sex', () => {
  const un = { nome: 'Coronel', abre: [0, 2, 3, 4, 5, 6], horario: { 2: ['09:00', '19:00'] }, extras: {} };
  const ds = ['2027-01-09', '2027-01-15', '2027-01-16', '2027-01-12'];
  const m = { unidades: { cor: un }, pessoas: [{ id: 't', nome: 'THAMIRES X', unidade: 'cor', funcao: 'atendimento', extra: true }],
    folgas: { t: ['2027-01-12'] }, cobre: {}, funcoes: {}, unavailable: () => '' };
  const carga = { t: { dias: Object.fromEntries(ds.map((d) => [d, { ini: '09:00', fim: '19:00' }])) } };
  const f = montarFolha({ m, dias: ds, carga, sigla: (n) => n.slice(0, 3), mk: '2027-01' });
  assert.equal(f.grupos[0].pessoas[0].horario, 'Sáb 09:00–19:00 · Sex 15/01');
});
