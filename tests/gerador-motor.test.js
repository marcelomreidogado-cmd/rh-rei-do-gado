// Gerador de escala 5x2 (site próprio, gerador-escala/): regras do motor.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../gerador-escala/public/js/motor.js';

const H = (abre, fecha, fechado = false) => ({ abre, fecha, fechado });
const restaurante = () => ({
  nome: 'Restaurante teste', almocoMin: 60,
  horario: { 0: H('11:00', '17:00'), 1: H('', '', true), 2: H('11:00', '23:00'), 3: H('11:00', '23:00'), 4: H('11:00', '23:00'), 5: H('11:00', '23:00'), 6: H('11:00', '23:00') },
  equipe: [
    { id: 'c1', nome: 'Cozinheiro 1', funcao: 'Cozinha', grupo: 'Par 1', entrada: '10:00', saida: '19:24' },
    { id: 'a1', nome: 'Auxiliar 1', funcao: 'Cozinha', grupo: 'Par 1', entrada: '10:00', saida: '19:24' },
    { id: 'c2', nome: 'Cozinheiro 2', funcao: 'Cozinha', grupo: 'Par 2', entrada: '14:00', saida: '23:24' },
    { id: 'a2', nome: 'Auxiliar 2', funcao: 'Cozinha', grupo: 'Par 2', entrada: '14:00', saida: '23:24' },
    { id: 't1', nome: 'Atendente 1', funcao: 'Atendimento', entrada: '10:30', saida: '19:54' },
    { id: 't2', nome: 'Atendente 2', funcao: 'Atendimento', entrada: '14:00', saida: '23:24', folga1: '2' },
    { id: 't3', nome: 'Atendente 3', funcao: 'Atendimento', entrada: '14:00', saida: '23:24' },
  ],
});

test('semanas de segunda a domingo cobrindo o mês', () => {
  const s = M.semanasDoMes('2026-12');
  assert.equal(s[0][0], '2026-11-30');
  assert.equal(s.at(-1)[6], '2027-01-03');
  assert.ok(s.every((w) => w.length === 7 && M.dow(w[0]) === 1));
});

test('cada pessoa tem 2 folgas por semana (segunda fechada conta como uma)', () => {
  const un = restaurante(), f = M.gerar(un, '2026-12');
  for (const sem of M.semanasDoMes('2026-12')) for (const p of un.equipe) {
    const abertos = sem.filter((d) => !M.fechadoNoDia(un, d));
    assert.equal(abertos.filter((d) => f[p.id].includes(d)).length, 1, `${p.nome} semana ${sem[0]}`);
  }
});

test('par nunca folga junto; folga fixa respeitada; função sempre coberta; sem erro na conferência', () => {
  const un = restaurante(); un.horario[1] = H('11:00', '23:00'); // tudo aberto: 2 folgas em dias abertos
  const f = M.gerar(un, '2027-02');
  for (const d of M.diasDoMes('2027-02')) {
    assert.ok(!(f.c1.includes(d) && f.a1.includes(d)), `par 1 em ${d}`);
    assert.ok(!(f.c2.includes(d) && f.a2.includes(d)), `par 2 em ${d}`);
    const cozinha = ['c1', 'a1', 'c2', 'a2'].filter((id) => !f[id].includes(d));
    assert.ok(cozinha.length >= 1, `cozinha descoberta em ${d}`);
    if (M.dow(d) === 2) assert.ok(f.t2.includes(d), `folga fixa de terça em ${d}`);
  }
  for (const sem of M.semanasDoMes('2027-02')) for (const p of un.equipe) assert.equal(sem.filter((d) => f[p.id].includes(d)).length, 2);
  const erros = M.conferir(un, '2027-02', f).filter((x) => x.tipo === 'erro');
  assert.deepEqual(erros, []);
});

test('quem gira muda de dia de uma semana para a outra', () => {
  const un = restaurante(); un.horario[1] = H('11:00', '23:00');
  const f = M.gerar(un, '2027-02');
  const sem = M.semanasDoMes('2027-02');
  let repetidas = 0, total = 0;
  for (const p of un.equipe.filter((x) => !x.folga1)) for (let i = 1; i < sem.length; i++) {
    const a = f[p.id].filter((d) => sem[i - 1].includes(d)).map(M.dow).sort().join(), b = f[p.id].filter((d) => sem[i].includes(d)).map(M.dow).sort().join();
    total++; if (a === b) repetidas++;
  }
  assert.ok(repetidas / total < 0.5, `${repetidas}/${total} semanas repetiram o mesmo dia`);
});

test('a semana que começou no mês anterior é copiada da escala anterior', () => {
  const un = restaurante();
  const nov = M.gerar(un, '2026-11'), dez = M.gerar(un, '2026-12', { anterior: nov });
  const sem = M.semanasDoMes('2026-12')[0];
  for (const p of un.equipe) assert.deepEqual(dez[p.id].filter((d) => sem.includes(d)), nov[p.id].filter((d) => sem.includes(d)));
});

test('horas: jornada única 8h24 por dia (42h); saída sugerida; jornada passando é erro', () => {
  const un = restaurante();
  assert.equal(M.metaSemanal(un, '2027-12-13'), 42 * 60);
  assert.equal(M.metaSemanal(un, '2028-01-03'), 42 * 60);
  assert.equal(M.sugerirSaida('10:00', un, '2027-01-04'), '19:24');
  assert.equal(M.horasDia({ entrada: '10:00', saida: '19:24' }, un), 504);
  const p = un.equipe[0];
  p.saida = '20:00';
  const f = M.gerar(un, '2027-02');
  assert.ok(M.conferir(un, '2027-02', f).some((x) => x.tipo === 'erro' && /passa da jornada/.test(x.texto)));
});

test('data fechada (ex.: Natal) conta como folga e texto do WhatsApp sai', () => {
  const un = restaurante(); un.fechados = ['2026-12-25'];
  const f = M.gerar(un, '2026-12');
  assert.ok(!Object.values(f).some((l) => l.includes('2026-12-25')));
  const t = M.textoWhatsapp(un, '2026-12', f);
  assert.match(t, /Sex 25\/12: fechado/);
  assert.match(t, /Cozinheiro 1 \(Cozinha\): 10:00 às 19:24/);
});

test('sugestão de horário pelo funcionamento: abertura e fechamento por função, 8h24 + almoço, domingo curto', () => {
  const un = restaurante();
  for (const p of un.equipe) { delete p.entrada; delete p.saida; }
  const eq = M.sugerirHorarios({ ...un }, '2027-01-04', true);
  const por = Object.fromEntries(eq.map((p) => [p.id, p]));
  // cozinha (mesma função "Cozinha"): 4 pessoas → abertura, fechamento, intermediário, abertura
  const turnos = eq.filter((p) => p.funcao === 'Cozinha').map((p) => p.turno);
  assert.ok(turnos.includes('abertura') && turnos.includes('fechamento'));
  for (const p of eq) assert.equal(M.horasDia(p, un, 2), 504, `${p.nome} terça`);
  const ab = eq.find((p) => p.turno === 'abertura'), fe = eq.find((p) => p.turno === 'fechamento');
  assert.equal(ab.entrada, '11:00'); assert.equal(ab.saida, '20:24');
  assert.equal(fe.entrada, '13:36'); assert.equal(fe.saida, '23:00');
  // domingo 11h–17h: dia curto, trabalha o horário da loja
  assert.deepEqual(por[ab.id].horarios[0], { entrada: '11:00', saida: '17:00' });
  // quem foi ajustado à mão não muda (a não ser pedindo todos)
  un.equipe[0].horarioAuto = false; un.equipe[0].entrada = '09:00'; un.equipe[0].saida = '18:24';
  assert.equal(M.sugerirHorarios(un, '2027-01-04').find((p) => p.id === 'c1').entrada, '09:00');
});

test('compensação no mês: confere o total do mês em vez de cada semana', () => {
  const un = restaurante(); un.horario[1] = H('11:00', '23:00');
  const f = M.gerar(un, '2027-02');
  un.compensacao = 'mes';
  un.equipe[0].horarios = { 2: { entrada: '10:00', saida: '20:00' }, 3: { entrada: '10:00', saida: '17:48' } }; // terça +1h, quarta −1h
  const c = M.conferir(un, '2027-02', f).filter((x) => x.pessoa === 'c1');
  assert.ok(!c.some((x) => /semana/.test(x.texto)), 'no mês não confere semana a semana');
});

test('planilha da escala: uma linha por pessoa, F/Fe/horário por dia, horas da semana e do mês', () => {
  const un = restaurante(), f = M.gerar(un, '2026-12');
  const linhas = M.planilha(un, '2026-12', f).split('\r\n');
  const cab = linhas[2].split(';');
  assert.equal(cab.length, 3 + 31 + M.semanasDoMes('2026-12').length + 1);
  const c1 = linhas.find((l) => l.startsWith('Cozinheiro 1;')).split(';');
  assert.equal(c1[3 + 6], 'Fe'); // 07/12 segunda fechada
  assert.ok(c1.slice(3, 34).filter((x) => x === 'F').length >= 4);
  assert.ok(c1.slice(3, 34).includes('10:00-19:24'));
});

test('dias sem folga: sábado por padrão — ninguém folga no sábado e a conferência aponta se folgar', () => {
  const un = restaurante(); un.horario[1] = H('11:00', '23:00');
  assert.deepEqual(M.diasSemFolga(un), [6]);
  for (const mk of ['2026-12', '2027-01', '2027-02']) {
    const f = M.gerar(un, mk);
    for (const p of un.equipe) assert.ok(!f[p.id].some((d) => M.dow(d) === 6), `${p.nome} folga no sábado em ${mk}`);
    assert.equal(M.conferir(un, mk, f).filter((c) => c.tipo === 'erro').length, 0, mk);
    for (const sem of M.semanasDoMes(mk)) for (const p of un.equipe) assert.equal(sem.filter((d) => f[p.id].includes(d)).length, 2);
  }
  const f = M.gerar(un, '2027-02'), sab = M.diasDoMes('2027-02').find((d) => M.dow(d) === 6);
  f.t1 = [...f.t1, sab];
  assert.ok(M.conferir(un, '2027-02', f).some((c) => c.tipo === 'erro' && c.texto.includes('dia sem folga')));
});

test('dias sem folga configuráveis: lista vazia libera o sábado; folga fixa num dia bloqueado é trocada', () => {
  const un = restaurante(); un.horario[1] = H('11:00', '23:00'); un.semFolga = [5, 6];
  un.equipe[5].folga1 = '6';
  const f = M.gerar(un, '2027-02');
  for (const p of un.equipe) assert.ok(!f[p.id].some((d) => [5, 6].includes(M.dow(d))), p.nome);
  un.semFolga = [];
  assert.deepEqual(M.diasSemFolga(un), []);
});

test('domingo com compensação: dias normais ficam mais longos e o mês fecha perto da jornada', () => {
  const un = restaurante(); un.compensacao = 'mes'; un.semFolga = [6];
  un.equipe = M.sugerirHorarios(un, '2027-01-04', true);
  const p = un.equipe.find((x) => x.turno === 'abertura');
  assert.ok(M.horasDia(p, un, 2) > 504 && M.horasDia(p, un, 2) <= 600, `terça ${M.fmtMin(M.horasDia(p, un, 2))}`);
  assert.equal(p.horarios[0].saida, '17:00'); // domingo: horário da loja
  for (const mk of ['2027-01', '2027-02', '2027-03']) {
    const f = M.gerar(un, mk);
    for (const x of un.equipe) { const m = M.horasMes(un, mk, x, f[x.id]); assert.ok(Math.abs(m.minutos - m.meta) <= 160, `${x.nome} ${mk}: ${M.fmtMin(m.minutos - m.meta)}`); }
    assert.ok(M.conferir(un, mk, f).filter((c) => c.horas).length <= 2, `${mk}: avisos de horas`);
  }
  // na semana: sem compensação, dia normal fica em 8h24
  un.compensacao = 'semana';
  assert.equal(M.horasDia(M.sugerirHorarios(un, '2027-01-04', true).find((x) => x.turno === 'abertura'), un, 2), 504);
});
