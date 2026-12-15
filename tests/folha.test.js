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
  assert.match(f.sub, /Ter a Sáb 09:00–19:00/);
  const so = montarFolha({ m, dias, carga: null, sigla: (n) => n.slice(0, 3), mk: '2027-01', loja: 'bin' });
  assert.equal(so.grupos.length, 1);
  assert.equal(so.grupos[0].vem.length, 1); // a Ana vem cobrir o Bingen no dia 06
  assert.match(htmlFolha(f), /Escala/);
});
