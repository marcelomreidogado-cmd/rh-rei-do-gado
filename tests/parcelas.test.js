import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/js/calc.js';

const bruno = { id: 'b', parcelamentos: [{ id: 'p1', desc: 'Empréstimo cartão', total: 1932.36, n: 4, inicio: '2026-11' }] };

test('parcelas: 4x de 1.932,36 a partir da folha de novembro — nov, dez, jan e fev, e depois para', () => {
  assert.deepEqual(['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03'].map((mk) => C.parcelasDoMes(bruno, mk).map((x) => `${x.k}/${x.n} ${x.valor}`)),
    [[], ['1/4 483.09'], ['2/4 483.09'], ['3/4 483.09'], ['4/4 483.09'], []]);
  assert.equal(C.ultimaFolha(bruno.parcelamentos[0]), '2027-02');
});

test('parcelas: a última acerta os centavos e a soma bate com o total', () => {
  const v = C.valoresParcelas(1000, 3);
  assert.deepEqual(v, [333.33, 333.33, 333.34]);
  assert.equal(Math.round(v.reduce((a, b) => a + b, 0) * 100), 100000);
  assert.deepEqual(C.valoresParcelas(2040, 10), Array(10).fill(204));
});

test('parcelas: soma com o desconto avulso do mês e com outro parcelamento; encerrado para na folha escolhida', () => {
  const emp = { parcelamentos: [...bruno.parcelamentos, { id: 'p2', desc: 'Cartão loja', total: 300, n: 3, inicio: '2026-12', encerradoEm: '2027-02' }] };
  assert.equal(C.descAdicTotal(emp, { descAdic: 10 }, '2026-12'), C.round2(10 + 483.09 + 100));
  assert.equal(C.parcelasDoMes(emp, '2027-02').length, 1, 'p2 encerrado em fev: só a do Bruno');
  assert.equal(C.textoParcelas(emp, '2027-01'), 'Empréstimo cartão 3/4; Cartão loja 2/3');
  assert.equal(C.descAdicTotal({}, { descAdic: 50 }, '2026-12'), 50, 'sem parcelamento = só o avulso');
});

test('parcelas: virada de ano e 10x', () => {
  const j = { parcelamentos: [{ id: 'j', total: 2040, n: 10, inicio: '2026-11' }] };
  assert.equal(C.parcelasDoMes(j, '2027-08')[0].k, 10);
  assert.equal(C.parcelasDoMes(j, '2027-09').length, 0);
  assert.equal(C.mesesEntre('2026-11', '2027-08'), 9);
});
