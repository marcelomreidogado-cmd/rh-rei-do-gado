import fs from 'node:fs';
// Escala 5x2 do Rei do Gado v1.26 — regras aprovadas em 24/11/2026 (claude/ESCALA-5x2-REGRAS.md). Dados ficticios.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/js/calc.js';
import * as E from '../public/js/escalaRei.js';

const FS = [0, 2, 3, 4, 5, 6]; // segunda fechada
const hor = { 0: ['09:00', '14:00'], 2: ['09:30', '19:00'], 3: ['09:30', '19:00'], 4: ['09:30', '19:00'], 5: ['09:30', '19:00'], 6: ['09:00', '19:30'] };
const loja = (nome, a, m) => ({ nome, abre: FS, horario: hor, minimos: { atendimento: a, manipulacao: m } });
const unidades = {
  bingen: loja('Bingen', [1, 0, 1, 1, 1, 1, 1], [1, 0, 1, 1, 1, 1, 1]),
  correas: loja('Correas', [1, 0, 1, 1, 1, 1, 1], [1, 0, 1, 1, 1, 1, 1]),
  coronel: loja('Coronel', [2, 0, 2, 2, 2, 2, 2], [1, 0, 1, 1, 2, 1, 1]), // terca 2 atend.; quinta 2 + 2
};
const P = (id, unidade, f, cobre, extra = {}) => ({ id, nome: id, unidade, funcao: f === 'h' ? 'atendimento' : f, funcoes: f === 'h' ? ['atendimento', 'manipulacao'] : [f], podeCobrir: cobre, ...extra });
const equipe = () => [P('ana', 'bingen', 'atendimento', false), P('ivo', 'bingen', 'manipulacao', true), P('joana', 'bingen', 'atendimento', true),
  P('gil', 'correas', 'atendimento', true), P('tais', 'correas', 'manipulacao', false), P('vera', 'correas', 'h', false),
  P('caio', 'coronel', 'manipulacao', true), P('jair', 'coronel', 'h', false), P('pedro', 'coronel', 'manipulacao', false)];
const mk = '2026-12';
const weeks = C.semanasDoMes(mk);
const ferias = (id, d) => (id === 'gil' && d >= '2026-12-30' ? 'férias' : '');

test('v1.26: 2 folgas por semana (segunda fechada + 1), nunca sábado, domingo a cada 3 semanas', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  for (const p of ps) {
    weeks.forEach((w) => {
      if (w.some((d) => ferias(p.id, d))) return;
      const f = w.filter((d) => r.folgas[p.id].includes(d));
      assert.equal(f.length, 1, `${p.id} semana ${w[0]}: 1 folga além da segunda (${f})`);
      assert.ok(!f.some((d) => C.weekday(d) === 6), `${p.id}: nunca folga no sábado`);
      assert.ok(!f.some((d) => C.weekday(d) === 1), `${p.id}: segunda já é fechada`);
    });
    const doms = r.folgas[p.id].filter((d) => C.weekday(d) === 0);
    for (let i = 1; i < doms.length; i++) assert.equal(C.isoDiffDays(doms[i - 1], doms[i]), 21, `${p.id}: domingo de folga a cada 3 semanas`);
  }
});

test('v1.30: folga fixa só de quem o Marcelo escolheu na Equipe (cobrindo outras lojas ou não); o resto gira', () => {
  const ps = equipe(); ps.find((p) => p.id === 'tais').folgaFixa = 3; ps.find((p) => p.id === 'caio').folgaFixa = 5; // quarta (não cobre) e sexta (cobre)
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  for (const [id, dia] of [['tais', 3], ['caio', 5]]) {
    const dias = new Set(r.folgas[id].filter((d) => C.weekday(d) !== 0 && C.weekday(d) !== 1 && !ferias(id, d)).map((d) => C.weekday(d)));
    assert.deepEqual([...dias], [dia], `${id}: folga sempre no dia escolhido (${[...dias]})`);
    assert.equal(r.plano[id].fixa, dia);
  }
  for (const p of ps.filter((x) => x.folgaFixa == null)) { assert.equal(r.plano[p.id].fixa, null, `${p.id}: sem dia escolhido, o sistema não fixa`); assert.equal(r.plano[p.id].volante, true); }
});

test('v1.26: só quem cobre outras lojas vai cobrir; a mesma pessoa cobre a mesma loja; abaixo do mínimo só onde não dá', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const porLoja = {};
  for (const [id, m] of Object.entries(r.cobre)) {
    const p = ps.find((x) => x.id === id);
    assert.ok(E.ehVolante(p), `${id} não cobre outras lojas e foi cobrir`);
    for (const [d, u] of Object.entries(m)) {
      assert.notEqual(u, p.unidade); assert.ok(!r.folgas[id].includes(d), `${id} cobrindo no dia de folga ${d}`);
      ((porLoja[u] = porLoja[u] || {})[id] = (porLoja[u][id] || 0) + 1);
    }
  }
  // a Coronel tem 1 pessoa de atendimento (híbrido) para 2 no mínimo: alguém de outra loja cobre quase todo dia, sempre a mesma pessoa
  const cor = Object.values(porLoja.coronel || {}).sort((a, b) => b - a);
  assert.ok(cor[0] >= 15, `a mesma pessoa cobre a Coronel na maior parte dos dias (${JSON.stringify(porLoja.coronel)})`);
  // fora da Coronel (e das férias), todas as lojas ficam no mínimo
  const outras = r.abaixo.filter((x) => x.unidade !== 'coronel' && x.date < '2026-12-30');
  assert.deepEqual(outras, [], 'Bingen e Correas sempre no mínimo');
  assert.ok(r.abaixo.length <= 12, `poucos dias abaixo do mínimo (${r.abaixo.length})`);
});

test('v1.26: horas — compensatória fecha o mês na média de 42h/semana; a outra sugestão nunca passa de 42h na semana', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const A = E.horasCompensatoria({ weeks, mk, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias });
  for (const p of ps) {
    const { min, alvo } = A[p.id].mes;
    assert.ok(min <= alvo && min > alvo - 5, `${p.id}: mês ${C.fmtH(min / 60)} de ${C.fmtH(alvo / 60)}`);
    for (const v of Object.values(A[p.id].dias)) assert.ok(v.ini >= '07:00' && v.horas <= 10, `${p.id}: entrada ${v.ini}, ${v.horas}h`);
  }
  assert.equal(A.ana.mes.alvo, Math.round(42 * 60 * 31 / 7), 'dezembro: 42h × 31 ÷ 7 = 186h');
  assert.equal(A.gil.mes.alvo, Math.round(42 * 60 * 29 / 7), 'férias tiram os dias da meta do mês');
  const B = C.turnos5x2({ weeks, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 });
  for (const p of ps) for (const s of B[p.id].semanas) assert.ok(s.normais <= 42 + 1e-9, `${p.id} ${s.inicio}: ${C.fmtH(s.normais)}`);
  // horário da loja sem ajuste: semana que trabalha domingo 39h45, de folga no domingo 43h30 (o lanche é dentro da jornada)
  assert.equal(C.minutosTurno(9.5, 19, 60), 510); assert.equal(C.minutosTurno(9, 19.5, 60), 570); assert.equal(C.minutosTurno(9, 14, 60), 285);
});

test('v1.27: Meu horário é ponto de partida — a entrada se ajusta e a semana não passa de 42h', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  // Meu horário 8:00–19:00 (10h de trabalho por dia) em todos os dias de semana: passaria muito de 42h
  const turnoDe = (pid, d) => (UTEIS_T.includes(C.weekday(d)) ? { ini: '08:00', fim: '19:00', idx: 0, k: 1, livre: true, fixo: false } : null);
  const B = C.turnos5x2({ weeks, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60, turnoDe });
  for (const p of ps) for (const s of B[p.id].semanas) assert.ok(s.normais <= 42 + 1e-9, `${p.id} ${s.inicio}: ${C.fmtH(s.normais)} (entrada ajustada)`);
  assert.ok(Object.values(B.ana.dias).some((v) => v.ini > '08:00'), 'entrou mais tarde que o Meu horário para não passar');
});
const UTEIS_T = [2, 3, 4, 5];

test('v1.27: sugestão nos dias abaixo do mínimo e escala toda fixa', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const sg = E.sugestoesAbaixo({ weeks, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, abaixo: r.abaixo });
  assert.equal(sg.length, r.abaixo.length);
  for (const x of sg) {
    assert.ok(x.opcoes.length >= 1 && x.opcoes.some((o) => o.tipo === 'extra'), 'sempre tem a opção de extra');
    for (const o of x.opcoes.filter((y) => y.aplica)) {
      const depois = C.faltas5x2({ weeks, pessoas: ps, unidades, folgas: o.aplica.folgas, cobre: o.aplica.cobre, unavailable: ferias });
      assert.ok(!depois.some((y) => y.date === x.date && y.unidade === x.unidade && y.funcao === x.funcao && y.falta >= x.falta), `${o.texto}: resolve o dia`);
    }
  }
  // domingo: a rede precisa de 7 e trabalham 6 (cada um folga 1 domingo a cada 3 semanas)
  const dom = sg.find((x) => C.weekday(x.date) === 0);
  if (dom) assert.deepEqual(E.balancoDia({ pessoas: ps, unidades, folgas: r.folgas, unavailable: ferias, d: dom.date }), { precisa: 7, trabalham: 6 });
  // v1.30: o sistema não fixa folga sozinho — a antiga sugestão "Fixa" (todasFixas) é ignorada
  const f = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias, todasFixas: true });
  assert.deepEqual(f.folgas, r.folgas, 'todasFixas não muda nada');
});

test('v1.27: a loja nunca abre descoberta — alguém abre e a diferença sai em outro dia, sem passar de 42h', () => {
  const ps = equipe();
  // todos da Correas na mesma semana de folga no domingo (entram mais tarde em todos os dias de semana)
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const carga = C.turnos5x2({ weeks, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 });
  for (const p of ps.filter((x) => x.unidade === 'correas')) for (const [d, v] of Object.entries(carga[p.id].dias)) if ([2, 3, 4, 5].includes(C.weekday(d))) { v.ini = '09:55'; v.horas = (19 * 60 - 595 - 60) / 60; }
  E.garanteAbertura({ weeks, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, carga });
  const onde = (p, d) => ((r.folgas[p.id] || []).includes(d) || ferias(p.id, d) ? null : (r.cobre[p.id] || {})[d] || p.unidade);
  let descobertos = 0;
  for (const d of weeks.flat()) for (const u of Object.keys(unidades)) {
    if (!(unidades[u].abre || []).includes(C.weekday(d))) continue;
    const ts = ps.filter((p) => onde(p, d) === u).map((p) => carga[p.id].dias[d]).filter(Boolean);
    if (ts.length && !ts.some((t) => t.ini <= unidades[u].horario[C.weekday(d)][0])) descobertos++;
  }
  assert.equal(descobertos, 0, 'toda loja tem alguém na abertura');
  for (const p of ps) for (const s of carga[p.id].semanas) assert.ok(s.normais <= 42 + 1e-9, `${p.id} ${s.inicio}: ${C.fmtH(s.normais)}`);
});

// v1.28 — equipe no formato da de dez/2026 do Marcelo (2 em Bingen, 2 em Correas com híbrido, 5 na Coronel). Fictícia.
const equipe2 = () => [P('bruno', 'bingen', 'atendimento', false), P('igor', 'bingen', 'manipulacao', false),
  P('thais', 'correas', 'manipulacao', false), P('vando', 'correas', 'h', false),
  P('gus', 'coronel', 'atendimento', true), P('jai', 'coronel', 'atendimento', true), P('carlos', 'coronel', 'manipulacao', true), P('paulo', 'coronel', 'manipulacao', false), P('jef', 'coronel', 'h', false)];

test('v1.28: domingo — no máximo 2 que manipulam folgando juntos e a loja não folga inteira', () => {
  const ps = equipe2();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades });
  for (const w of weeks) {
    const dom = w[6]; const off = ps.filter((p) => r.folgas[p.id].includes(dom));
    assert.ok(off.filter((p) => C.funcoesP(p).includes('manipulacao')).length <= 2, `${dom}: ${off.map((p) => p.id)}`);
    for (const u of Object.keys(unidades)) { const da = ps.filter((p) => p.unidade === u); assert.ok(off.filter((p) => p.unidade === u).length < da.length, `${dom}: ${u} inteira de folga`); }
  }
});

test('v1.28: híbrido passa para a manipulação e vem um atendente cobrir (Correas)', () => {
  const ps = equipe2();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades });
  const vemCorreas = Object.entries(r.cobre).filter(([, m]) => Object.values(m).includes('correas')).map(([id]) => id);
  assert.ok(vemCorreas.length, `alguém de outra loja cobre a Correas (${vemCorreas})`);
  // quem faz as duas funções cobre a que faltou: em todo dia em que alguém vem para a Correas, a loja fecha as duas funções
  for (const [id, m] of Object.entries(r.cobre)) for (const [d, u] of Object.entries(m)) if (u === 'correas') {
    const fl = C.faltas5x2({ weeks, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre }).filter((x) => x.date === d && x.unidade === 'correas');
    assert.equal(fl.length, 0, `${d}: Correas completa com o híbrido + ${id}`);
  }
  assert.ok(!r.abaixo.some((x) => C.weekday(x.date) !== 0), `dias de semana no mínimo (${r.abaixo.map((x) => x.date)})`);
});

test('v1.28: "Prefere cobrir" — a pessoa vai primeiro para a loja escolhida', () => {
  const ps = equipe2(); ps.find((p) => p.id === 'jai').prefereLoja = 'correas';
  const r = E.gerarRei({ weeks, pessoas: ps, unidades });
  const lojas = Object.values(r.cobre.jai || {});
  assert.ok(lojas.length && lojas.filter((u) => u === 'correas').length >= lojas.length / 2, `jai cobre ${lojas}`);
});

test('v1.28: sugestão nunca tira o domingo de folga do ciclo de 3 semanas', () => {
  const ps = equipe2();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades });
  const s = E.sugestoesAbaixo({ weeks, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, abaixo: r.abaixo });
  for (const x of s.filter((y) => C.weekday(y.date) === 0)) assert.ok(!x.opcoes.some((o) => o.tipo === 'folga'), `${x.date}: ${x.opcoes.map((o) => o.texto)}`);
});

// ---------- v1.29: início da 5x2 em 16/12, feriado com a loja fechada e a semana que vira o mês ----------
const INI = '2026-12-16';
const comFechado = (dias) => Object.fromEntries(Object.entries(unidades).map(([k, u]) => [k, { ...u, extras: Object.fromEntries(dias.map((d) => [d, { tipo: 'fechado' }])) }]));
const semInicio = (ws) => ws.filter((w) => w[w.length - 1] >= INI);
const antes = (id, d) => (d < INI ? 'antes da 5x2' : '');

test('v1.29: escala começa em 16/12 — nada antes, semana da transição com 2 folgas (segunda + 1 a partir do dia 16)', () => {
  const ps = equipe(), ws = semInicio(weeks);
  assert.equal(ws[0][0], '2026-12-14', 'primeira semana é a de 14/12');
  const r = E.gerarRei({ weeks: ws, pessoas: ps, unidades, unavailable: antes, inicio: INI });
  for (const p of ps) {
    assert.ok(r.folgas[p.id].every((d) => d >= INI), `${p.id}: nenhuma folga antes de 16/12 (${r.folgas[p.id]})`);
    ws.forEach((w) => { const f = w.filter((d) => r.folgas[p.id].includes(d)); assert.equal(f.length, 1, `${p.id} semana ${w[0]}: 1 folga além da segunda (${f})`); assert.ok(!f.some((d) => C.weekday(d) === 6), 'nunca sábado'); });
  }
  assert.ok(r.abaixo.every((x) => x.date >= INI), 'dias antes do início não ficam abaixo do mínimo');
});

test('v1.29: feriado com a loja fechada (25/12) — ninguém trabalha, não conta como folga e sai da conta do mês', () => {
  const ps = equipe(), ws = semInicio(weeks), un = comFechado(['2026-12-25']);
  const ind = (id, d) => antes(id, d) || (C.fechadoEm(un[ps.find((p) => p.id === id).unidade], d) ? 'feriado' : '');
  assert.equal(C.abreEm(un.bingen, '2026-12-25'), false);
  assert.ok(!C.unidadesNoDia(un, '2026-12-25').bingen.abre.includes(5), 'a loja fica fechada no dia');
  const r = E.gerarRei({ weeks: ws, pessoas: ps, unidades: un, unavailable: ind, inicio: INI });
  const sem = ws.find((w) => w.includes('2026-12-25'));
  for (const p of ps) {
    assert.ok(!r.folgas[p.id].includes('2026-12-25'), `${p.id}: a folga não cai no feriado`);
    assert.equal(sem.filter((d) => r.folgas[p.id].includes(d)).length, 1, `${p.id}: a semana do Natal continua com a folga dela`);
  }
  assert.ok(!r.abaixo.some((x) => x.date === '2026-12-25'), 'loja fechada não fica abaixo do mínimo');
  const h = E.horasCompensatoria({ weeks: ws, mk, pessoas: ps, unidades: un, folgas: r.folgas, cobre: r.cobre, unavailable: ind, inicio: INI });
  // 16 a 31/12 = 16 dias, sem o dia 25 = 15 -> 42h x 15 / 7 = 90h
  for (const p of ps) { assert.equal(h[p.id].mes.alvo, 90 * 60, `${p.id}: mês de 90h`); assert.ok(!h[p.id].dias['2026-12-25'], 'não trabalha no feriado'); assert.ok(Object.keys(h[p.id].dias).every((d) => d >= INI), 'nenhuma hora antes de 16/12'); }
});

test('v1.29: semana que vira o mês é de dezembro (começa em 28/12) — janeiro copia, ninguém fica com 1 ou 3 folgas e o domingo segue a cada 3 semanas', () => {
  const ps = equipe(), wd = semInicio(weeks);
  // 25/12 e 01/01 marcados como loja fechada na escala de DEZEMBRO (01/01 está na última semana dela)
  const unD = comFechado(['2026-12-25', '2027-01-01']);
  const indD = (id, d) => antes(id, d) || (C.fechadoEm(unD[ps.find((p) => p.id === id).unidade], d) ? 'feriado' : '');
  const dez = E.gerarRei({ weeks: wd, pessoas: ps, unidades: unD, unavailable: indD, inicio: INI });
  const wj = C.semanasDoMes('2027-01'), virada = wj[0];
  assert.equal(virada[0], '2026-12-28', 'a primeira semana de janeiro começa em dezembro');
  for (const p of ps) {
    assert.equal(virada.filter((d) => dez.folgas[p.id].includes(d)).length, 1, `${p.id}: dezembro dá a folga da semana da virada`);
    assert.ok(!dez.folgas[p.id].includes('2027-01-01'), `${p.id}: folga não cai em 01/01 (loja fechada)`);
  }
  const unJ = comFechado(['2027-01-01']);
  const indJ = (id, d) => (C.fechadoEm(unJ[ps.find((p) => p.id === id).unidade], d) ? 'feriado' : '');
  const folgasDez = Object.fromEntries(Object.entries(dez.folgas).map(([id, l]) => [id, l.filter((d) => virada.includes(d))]));
  const grupos = Object.fromEntries(Object.entries(dez.plano).map(([id, x]) => [id, x.grupoDomingo]));
  const jan = E.gerarRei({ weeks: wj, pessoas: ps, unidades: unJ, unavailable: indJ, decididas: { dias: virada, folgas: folgasDez }, gruposAntes: grupos });
  for (const p of ps) {
    assert.deepEqual(jan.folgas[p.id].filter((d) => virada.includes(d)), folgasDez[p.id], `${p.id}: janeiro copia a semana da virada`);
    wj.slice(1).forEach((w) => assert.equal(w.filter((d) => jan.folgas[p.id].includes(d)).length, 1, `${p.id} semana ${w[0]}: 1 folga além da segunda`));
    const doms = [...new Set([...dez.folgas[p.id], ...jan.folgas[p.id]])].filter((d) => C.weekday(d) === 0).sort();
    for (let i = 1; i < doms.length; i++) assert.equal(C.isoDiffDays(doms[i - 1], doms[i]), 21, `${p.id}: domingo a cada 3 semanas entre dezembro e janeiro (${doms})`);
    assert.equal(jan.plano[p.id].grupoDomingo, grupos[p.id], `${p.id}: mesmo grupo de domingo`);
  }
});

test('v1.29 (revisão): quem entra em janeiro sem estar na escala de dezembro ganha a folga normal na semana da virada', () => {
  const ps = equipe(), wd = semInicio(weeks), unD = comFechado(['2026-12-25', '2027-01-01']);
  const indD = (id, d) => antes(id, d) || (C.fechadoEm(unD[ps.find((p) => p.id === id).unidade], d) ? 'feriado' : '');
  const dez = E.gerarRei({ weeks: wd, pessoas: ps, unidades: unD, unavailable: indD, inicio: INI });
  const wj = C.semanasDoMes('2027-01'), virada = wj[0], unJ = comFechado(['2027-01-01']);
  const novo = P('nina', 'coronel', 'atendimento', true), psJ = [...ps, novo];
  const indJ = (id, d) => (C.fechadoEm(unJ[psJ.find((p) => p.id === id).unidade], d) ? 'feriado' : '');
  const folgasDez = Object.fromEntries(Object.entries(dez.folgas).map(([id, l]) => [id, l.filter((d) => virada.includes(d))]));
  const jan = E.gerarRei({ weeks: wj, pessoas: psJ, unidades: unJ, unavailable: indJ, decididas: { dias: virada, folgas: folgasDez } });
  const f = virada.filter((d) => jan.folgas.nina.includes(d));
  assert.equal(f.length, 1, `nina: 1 folga além da segunda na semana da virada (${f})`);
  assert.ok(!f.includes('2027-01-01') && !f.some((d) => C.weekday(d) === 6), 'nem no feriado nem no sábado');
});

test('v1.29 (revisão): domingo com a loja fechada não engole a folga — ela vai para outro dia da semana', () => {
  const ps = equipe(), ws = semInicio(weeks), un = comFechado(['2026-12-20', '2026-12-27', '2027-01-03']);
  const ind = (id, d) => antes(id, d) || (C.fechadoEm(un[ps.find((p) => p.id === id).unidade], d) ? 'feriado' : '');
  const r = E.gerarRei({ weeks: ws, pessoas: ps, unidades: un, unavailable: ind, inicio: INI });
  for (const p of ps) ws.forEach((w) => {
    const f = w.filter((d) => r.folgas[p.id].includes(d));
    assert.equal(f.length, 1, `${p.id} semana ${w[0]}: 1 folga além da segunda (${f})`);
    assert.ok(!f.some((d) => C.weekday(d) === 0), `${p.id}: não folga no domingo fechado`);
  });
});

test('v1.29.1: "Até 42h por semana" fecha a meta também na semana do início, do Natal e do Ano-Novo (4 dias = 33h36) e 42h nas semanas cheias', () => {
  const ps = equipe(), un = comFechado(['2026-12-25', '2027-01-01']);
  const ind = (id, d) => antes(id, d) || (C.fechadoEm(un[ps.find((p) => p.id === id).unidade], d) ? 'feriado — loja fechada' : '');
  const ws = semInicio(weeks);
  const r = E.gerarRei({ weeks: ws, pessoas: ps, unidades: un, unavailable: ind, inicio: INI });
  const t = C.turnos5x2({ weeks: ws, pessoas: ps, unidades: un, folgas: r.folgas, cobre: r.cobre, unavailable: ind, almoco: 60, inicioMin: '08:00' });
  for (const p of ps) for (const s of t[p.id].semanas) {
    assert.ok(!s.afastado, `${p.id} ${s.inicio}: início/feriado não é afastamento`);
    assert.ok(s.normais <= s.meta + 1e-9, `${p.id} ${s.inicio}: nunca passa (${C.fmtH(s.normais)} de ${C.fmtH(s.meta)})`);
    assert.ok(s.meta - s.normais < 5 / 60, `${p.id} ${s.inicio}: fecha a meta (${C.fmtH(s.normais)} de ${C.fmtH(s.meta)})`);
  }
  // janeiro sem feriado depois do dia 4: semana cheia = 42h
  const wj = C.semanasDoMes('2027-01').slice(1, 4);
  const rj = E.gerarRei({ weeks: wj, pessoas: ps, unidades });
  const tj = C.turnos5x2({ weeks: wj, pessoas: ps, unidades, folgas: rj.folgas, cobre: rj.cobre, almoco: 60, inicioMin: '08:00' });
  for (const p of ps) for (const s of tj[p.id].semanas) assert.ok(s.normais <= 42 && 42 - s.normais < 5 / 60, `${p.id} ${s.inicio}: 42h (${C.fmtH(s.normais)})`);
});

test('v1.34: horário único — domingo 4h45, entrada fixa no mês por pessoa (3+1 = 9:05; 2+2 = 9:25 e 1 dia 9:05)', () => {
  assert.equal(C.minutosTurno(9, 14, 60), 285); // domingo 9h-14h = 4h45 (lanche de 15 min)
  // 3 domingos + 1 folga: faltam 5h15 em 13 dias -> 9:05 fixa (+10 min no mês)
  assert.deepEqual(E.entradaDoMes(315, 13), { fixa: 25, extras: [] });
  // 2 domingos + 2 folgas: faltam 1h30 em 14 dias -> 9:25 fixa e 1 dia 20 min mais cedo (9:05), exato
  assert.deepEqual(E.entradaDoMes(90, 14), { fixa: 5, extras: [20] });
  assert.deepEqual(E.entradaDoMes(540, 12), { fixa: 45, extras: [] }); // 4 domingos: 8:45
  assert.deepEqual(E.entradaDoMes(-30, 14), { fixa: 0, extras: [] }); // nada a pagar: horário da loja
  const q = E.horarioUnicoDias({ horario: hor, abre: FS });
  assert.deepEqual(q.com[2], ['09:05', '19:00']); assert.deepEqual(q.sem[2], ['09:05', '19:00']); // mesma entrada nas duas semanas
  assert.deepEqual(q.com[6], ['09:00', '19:30']); assert.deepEqual(q.com[0], ['09:00', '14:00']);
  // por pessoa no mês: 1 entrada fixa de ter a sex (no máximo 2 dias diferentes), sábado/domingo da loja, cumpre o mês
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const carga = E.horarioUnico({ weeks, mk, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 });
  for (const p of ps) {
    const c = carga[p.id];
    if (c.mes.alvo > 0 && c.fixa + c.extras.length > 0) assert.ok(c.mes.min >= c.mes.alvo && c.mes.min <= c.mes.alvo + 15, `${p.id}: ${c.mes.min} x ${c.mes.alvo}`);
    assert.ok(c.extras.length <= 2);
    const entradas = new Set();
    for (const [d, t] of Object.entries(c.dias)) {
      const w = C.weekday(d);
      if (w === 0 || w === 6) { assert.deepEqual([t.ini, t.fim], hor[w], `${p.id} ${d}`); continue; }
      assert.equal(t.fim, hor[w][1]); assert.ok(t.ini <= hor[w][0]); assert.equal(Number(t.ini.slice(3)) % 5, 0);
      if (!t.diferente && d.slice(0, 7) === mk) entradas.add(t.ini);
    }
    assert.ok(entradas.size <= 1, `${p.id}: entradas ${[...entradas]}`);
  }
});

test('v1.34.3: entrada fixa no mês nunca tem mais de 2 dias diferentes e nunca fica abaixo do que falta', () => {
  for (let n = 8; n <= 20; n++) for (let falta = 1; falta <= 900; falta++) {
    const { fixa, extras } = E.entradaDoMes(falta, n);
    assert.ok(extras.length <= 2, `${falta} em ${n} dias: ${extras.length} dias diferentes`);
    assert.equal(fixa % 5, 0); for (const x of extras) assert.equal(x % 5, 0);
    if (fixa < 120) { const pago = fixa * n + extras.reduce((a, b) => a + b, 0); assert.ok(pago >= falta, `${falta}/${n}: pagou ${pago}`); }
  }
});

test('v1.34.5: grupos do domingo continuam da Escala de domingo antiga (dezembro/2026 do Marcelo)', () => {
  // ids = nomes; folgas da escala antiga: 06/12 Igor+Jeferson · 13/12 Bruno+Thais+Jaiane · 20/12 Carlos+Gustavo+Paulo · 27/12 Vanderlei
  const ps = ['bruno', 'carlos', 'gustavo', 'igor', 'jaiane', 'jeferson', 'paulo', 'thais', 'vanderlei'].map((id) => ({ id }));
  const todos = ps.map((p) => p.id);
  const trab = (fol) => ({ x: todos.filter((id) => !fol.includes(id)) });
  const assignments = { '2026-12-06': trab(['igor', 'jeferson']), '2026-12-13': trab(['bruno', 'thais', 'jaiane']), '2026-12-20': trab(['carlos', 'gustavo', 'paulo']), '2026-12-27': trab(['vanderlei']) };
  const antes = (id, d) => (d < '2026-12-14' ? 'antes da 5x2' : ''); // a 5x2 comeca em 14/12: as folgas antigas contam
  const g = E.gruposDaEscalaDomingo({ escalas: [{ assignments }], pessoas: ps, unavailable: antes });
  const folgaEm = (id, dom) => (C.semanaCorrida(C.isoAddDays(dom, -6)) + g[id]) % 3 === 0;
  for (const id of ['carlos', 'gustavo', 'paulo']) assert.ok(folgaEm(id, '2026-12-20') && folgaEm(id, '2027-01-10'), id);
  for (const id of ['igor', 'jeferson', 'vanderlei']) assert.ok(folgaEm(id, '2026-12-27') && folgaEm(id, '2027-01-17'), id);
  for (const id of ['bruno', 'thais', 'jaiane']) assert.ok(folgaEm(id, '2027-01-03') && !folgaEm(id, '2026-12-20'), id);
  assert.deepEqual(E.gruposDaEscalaDomingo({ escalas: [{ assignments: { '2026-12-06': {} } }], pessoas: ps }), {}); // domingo sem escala não conta
  const g2 = E.gruposDaEscalaDomingo({ escalas: [{ assignments }], pessoas: [...ps, { id: 'novo' }], unavailable: antes });
  assert.equal(g2.novo, undefined); // quem não está na escala antiga não ganha grupo daqui
});

test('v1.34.6: domingo já decidido na escala antiga vale (Igor e Jeferson trabalham 27/12) e coberturas do mês anterior são repetidas', () => {
  const ps = ['bruno', 'carlos', 'igor', 'jeferson', 'vanderlei'].map((id) => ({ id }));
  const all = ps.map((p) => p.id);
  const assignments = { '2026-12-06': { x: ['bruno', 'carlos', 'vanderlei'] }, '2026-12-27': { x: all.filter((id) => id !== 'vanderlei') } };
  const dd = E.domingosDecididos({ escalas: [{ assignments }], pessoas: [...ps, { id: 'novo' }], inicio: '2026-12-14' });
  assert.deepEqual(Object.keys(dd), ['2026-12-27']); // 06/12 é antes do início
  assert.equal(dd['2026-12-27'].igor, 'trabalha'); assert.equal(dd['2026-12-27'].jeferson, 'trabalha'); assert.equal(dd['2026-12-27'].vanderlei, 'folga');
  assert.equal(dd['2026-12-27'].novo, undefined);
  assert.deepEqual(E.aprendizadoCobertura({ a: { '2026-12-16': 'bingen', '2026-12-23': 'bingen', '2026-12-17': 'correas' } }), { a: { bingen: 2, correas: 1 } });
  // no gerador: quem tem domingo do grupo mas está marcado "trabalha" não folga no domingo e ganha a folga noutro dia
  const pes = equipe();
  const r0 = E.gerarRei({ weeks, pessoas: pes, unidades, unavailable: ferias });
  const dom = weeks.map((w) => w.find((d) => C.weekday(d) === 0)).find((d) => d && Object.values(r0.folgas).some((l) => l.includes(d)));
  const quem = Object.keys(r0.folgas).find((id) => r0.folgas[id].includes(dom));
  const r1 = E.gerarRei({ weeks, pessoas: pes, unidades, unavailable: ferias, domingosFixos: { [dom]: { [quem]: 'trabalha' } } });
  assert.ok(!r1.folgas[quem].includes(dom), `${quem} trabalha ${dom}`);
  const semana = weeks.find((w) => w.includes(dom));
  assert.equal(r1.folgas[quem].filter((d) => semana.includes(d)).length, r0.folgas[quem].filter((d) => semana.includes(d)).length, '2 folgas na semana');
});

test('v1.34.8: horário único — meta de 8h24 por dia trabalhado (semana que vira o mês não joga a entrada para 7:30)', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const carga = E.horarioUnico({ weeks, mk, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 });
  for (const p of ps) {
    const c = carga[p.id], dias = Object.keys(c.dias).filter((d) => d.slice(0, 7) === mk).length;
    assert.equal(c.mes.alvo, dias * 504, p.id);
    for (const [d, t] of Object.entries(c.dias)) assert.ok(t.ini >= '08:30', `${p.id} ${d} entra ${t.ini}`); // no máximo 1h antes da loja
  }
});

test('v1.35: horário do dia escolhido à mão e "igual para todos da loja"', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const base = { weeks, mk, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 };
  const c0 = E.horarioUnico(base);
  const p = ps.find((x) => Object.keys(c0[x.id].dias).some((d) => d.slice(0, 7) === mk && C.weekday(d) === 3));
  const d = Object.keys(c0[p.id].dias).find((x) => x.slice(0, 7) === mk && C.weekday(x) === 3);
  const c1 = E.horarioUnico({ ...base, horasDia: { [p.id]: { [d]: ['09:30', '16:00'] } } });
  assert.deepEqual([c1[p.id].dias[d].ini, c1[p.id].dias[d].fim], ['09:30', '16:00']); // vale só naquele dia
  assert.ok(c1[p.id].dias[d].manual);
  assert.ok(c1[p.id].mes.min >= c1[p.id].mes.alvo); // a entrada fixa se ajusta para cumprir o mês
  // igual para todos da loja: todo mundo da mesma loja com a mesma entrada de ter a sex, sem dia diferente
  const c2 = E.horarioUnico({ ...base, igualLoja: true });
  for (const u of Object.keys(unidades)) {
    const ent = new Set();
    for (const q of ps.filter((x) => x.unidade === u)) {
      assert.equal(c2[q.id].extras.length, 0);
      for (const [dd, t] of Object.entries(c2[q.id].dias)) if (dd.slice(0, 7) === mk && [2, 3, 4, 5].includes(C.weekday(dd)) && !(c2[q.id].dias[dd].manual) && (r.cobre[q.id] || {})[dd] == null) ent.add(t.ini);
    }
    assert.ok(ent.size <= 1, `${u}: ${[...ent]}`);
  }
});

test('v1.35: horário escolhido à mão não é trocado pela garantia de abertura', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const base = { weeks, mk, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 };
  const c0 = E.horarioUnico(base);
  const quem = {}; // entra todo mundo da loja tarde num dia: ninguém abre
  const p = ps.find((x) => Object.keys(c0[x.id].dias).some((d) => d.slice(0, 7) === mk && C.weekday(d) === 3));
  const d = Object.keys(c0[p.id].dias).find((x) => x.slice(0, 7) === mk && C.weekday(x) === 3);
  for (const q of ps) if (c0[q.id].dias[d]) (quem[q.id] = {})[d] = ['10:00', '19:00'];
  const c1 = E.horarioUnico({ ...base, horasDia: quem });
  E.garanteAbertura({ ...base, carga: c1 });
  for (const id of Object.keys(quem)) assert.equal(c1[id].dias[d].ini, '10:00', id);
});

test('v1.35.3: "Horário diferente (dia normal)" — 24/12 até 16h não é feriado: mesmos mínimos e conta no mês', () => {
  const d = weeks.flat().find((x) => x.slice(0, 7) === mk && C.weekday(x) === 4);
  const u0 = Object.keys(unidades)[0];
  const un = { ...unidades, [u0]: { ...unidades[u0], extras: { [d]: { tipo: 'horario', ini: '09:30', fim: '16:00' } } } };
  const dia = C.unidadesNoDia(un, d)[u0];
  assert.deepEqual(dia.horario[4], ['09:30', '16:00']);
  assert.deepEqual(dia.minimos, unidades[u0].minimos); assert.deepEqual(dia.abre, unidades[u0].abre);
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades: un, unavailable: ferias });
  const c = E.horarioUnico({ weeks, mk, pessoas: ps, unidades: un, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 });
  const p = ps.find((x) => x.unidade === u0 && c[x.id].dias[d] && !(r.cobre[x.id] || {})[d]);
  assert.equal(c[p.id].dias[d].fim, '16:00'); // sai às 16h
  assert.equal(c[p.id].mes.alvo % 504, 0); // o dia conta como dia normal na meta (8h24 por dia trabalhado)
});

test('v1.36: cobertura fixa da Equipe, em cadeia, e dias em que quem fica faz as duas funções', () => {
  // Rei do Gado (nomes fictícios): Bingen = bruno (atend.) + jef (híbrido) · Correas = van (híbrido) + tha (manip.)
  // Coronel = gus, jai (atend.) + car, pau, igo (manip.)
  const ps = [P('bruno', 'bingen', 'atendimento', false, { naFolga: '-' }), P('jef', 'bingen', 'h', true, { naFolga: 'igo' }),
    P('van', 'correas', 'h', false, { naFolga: 'gus' }), P('tha', 'correas', 'manipulacao', false, { naFolga: '-' }),
    P('gus', 'coronel', 'atendimento', true, { naFolga: 'jef' }), P('jai', 'coronel', 'atendimento', false, { naFolga: 'jef' }),
    P('car', 'coronel', 'manipulacao', true), P('pau', 'coronel', 'manipulacao', true), P('igo', 'coronel', 'manipulacao', true)];
  const d = '2026-12-16'; const so = (id) => ({ [id]: [d] }); const wk = [[d]];
  // Vanderlei folga -> Gustavo vai para Correas -> Jeferson vai para a Coronel -> Igor vai para o Bingen
  let r = E.coberturaFixa({ weeks: wk, pessoas: ps, unidades, folgas: so('van') });
  assert.equal(r.cobre.gus[d], 'correas'); assert.equal(r.cobre.jef[d], 'coronel'); assert.equal(r.cobre.igo[d], 'bingen');
  // Bruno folga -> ninguém vai para o Bingen (Jeferson faz as duas) e o dia não é "abaixo do mínimo"
  r = E.coberturaFixa({ weeks: wk, pessoas: ps, unidades, folgas: so('bruno') });
  assert.deepEqual(r.cobre, {}); assert.ok(r.sozinho.has(`bingen|${d}`));
  const c = E.cobrirRei({ weeks: wk, pessoas: ps, unidades, folgas: so('bruno') });
  assert.ok(!Object.values(c).some((m) => m[d] === 'bingen'), 'ninguém vai para o Bingen');
  // Thais folga -> Vanderlei sozinho em Correas
  r = E.coberturaFixa({ weeks: wk, pessoas: ps, unidades, folgas: so('tha') });
  assert.ok(r.sozinho.has(`correas|${d}`));
  // Jeferson folga -> Igor vai para o Bingen
  r = E.coberturaFixa({ weeks: wk, pessoas: ps, unidades, folgas: so('jef') });
  assert.equal(r.cobre.igo[d], 'bingen');
  // sem regras na equipe: nada muda (cobertura automática de antes)
  assert.deepEqual(E.coberturaFixa({ weeks: wk, pessoas: equipe(), unidades, folgas: so('ana') }).cobre, {});
});

test('v1.37: "um dia no mês" — todo mundo no horário da loja e o que falta sai na terça escolhida (quem folga, no próximo dia)', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const base = { weeks, mk, pessoas: ps, unidades, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60 };
  const dia = {}; for (const u of Object.keys(unidades)) dia[u] = E.primeiraTerca(mk, unidades[u]);
  const c = E.horarioUnico({ ...base, diaCedo: dia });
  for (const p of ps) {
    const x = c[p.id]; if (!x.n) continue;
    assert.equal(x.fixa, 0, `${p.id} sem entrada fixa`);
    const dif = Object.entries(x.dias).filter(([, t]) => t.diferente && !t.manual).map(([d]) => d);
    for (const d of dif) { assert.ok(d >= dia[p.unidade] || !Object.keys(x.dias).some((y) => y >= dia[p.unidade] && [2, 3, 4, 5].includes(C.weekday(y))), `${p.id} ${d} antes da terça`); }
    for (const e of x.extras) assert.ok(e > 0 && e <= 120 && e % 5 === 0, `${p.id} ${e}`);
    if (x.mes.alvo > x.mes.min + 0) assert.fail(`${p.id} ficou devendo ${x.mes.alvo - x.mes.min}`);
    // quem trabalha na terça escolhida e deve horas entra mais cedo nela
    if (x.extras.length && x.dias[dia[p.unidade]] && [2, 3, 4, 5].includes(C.weekday(dia[p.unidade]))) assert.ok(dif[0] === dia[p.unidade] || x.dias[dia[p.unidade]].manual, `${p.id} na terça`);
    // dias normais de terça a sexta: no horário da loja
    for (const [d, t] of Object.entries(x.dias)) if (d.slice(0, 7) === mk && [2, 3, 4, 5].includes(C.weekday(d)) && !t.diferente && !(r.cobre[p.id] || {})[d]) assert.equal(t.ini, unidades[p.unidade].horario[C.weekday(d)][0], `${p.id} ${d}`);
  }
});

test('v1.37: terças do mês e observação de domingos', () => {
  assert.deepEqual(E.tercasDoMes('2027-01'), ['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26']);
  assert.deepEqual(E.domingosDoMes('2027-01'), { domingos: 5, ciclo: 3, gruposCom2Folgas: 2 });
  assert.deepEqual(E.domingosDoMes('2027-02'), { domingos: 4, ciclo: 3, gruposCom2Folgas: 1 });
});

test('v1.37.1: domingos contados a partir do início da 5x2; primeira terça pula feriado', () => {
  assert.equal(E.domingosDoMes('2026-12', '2026-12-14').domingos, 2);
  const un = { abre: [0, 2, 3, 4, 5, 6], horario: {}, extras: { '2027-09-07': { tipo: 'feriado' } } };
  assert.equal(E.primeiraTerca('2027-09', un), '2027-09-14');
  assert.equal(E.primeiraTerca('2027-09', { ...un, extras: { '2027-09-07': { tipo: 'horario' } } }), '2027-09-07');
});

test('v1.37.2: horário das lojas a partir de um mês (dezembro fica com o antigo)', () => {
  const base = { 2: ['09:30', '19:00'], 6: ['09:00', '19:30'] }, novo = { 2: ['09:00', '19:00'], 6: ['09:00', '19:00'] };
  assert.deepEqual(E.horarioVigente({ '2027-01': novo }, '2026-12', base), base);
  assert.deepEqual(E.horarioVigente({ '2027-01': novo }, '2027-01', base), novo);
  assert.deepEqual(E.horarioVigente({ '2027-01': novo }, '2027-05', base), novo);
  assert.deepEqual(E.horarioVigente({}, '2027-05', base), base);
});

test('v1.37.2: "um dia no mês" acima de 1h vai em duas terças (a escolhida e a seguinte)', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const ts = E.tercasDoMes(mk);
  const dia = {}; for (const u of Object.keys(unidades)) dia[u] = ts[0];
  // força falta grande: horario da loja curto
  const curto = Object.fromEntries(Object.entries(unidades).map(([u, x]) => [u, { ...x, horario: { ...x.horario, 2: ['10:00', '19:00'], 3: ['10:00', '19:00'], 4: ['10:00', '19:00'], 5: ['10:00', '19:00'] } }]));
  const c = E.horarioUnico({ weeks, mk, pessoas: ps, unidades: curto, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60, diaCedo: dia });
  let viu = false;
  for (const p of ps) {
    const x = c[p.id]; const tot = x.extras.reduce((a, b) => a + b, 0);
    if (tot > 60) { viu = true; assert.ok(x.extras.length >= 2, `${p.id} dividiu`); const dias = Object.entries(x.dias).filter(([, t]) => t.diferente && !t.manual).map(([d]) => d).sort(); assert.ok(dias.some((d) => d >= ts[1]), `${p.id} segunda parte na terça seguinte ou depois: ${dias}`); }
    for (const e of x.extras) assert.ok(e <= 120);
  }
  assert.ok(viu, 'cenário com mais de 1h');
});

test('v1.38: férias usam "Nas férias, quem cobre" e completam a escala em cadeia sem trocar o que está à mão', () => {
  const unid = { coronel: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} }, bingen: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const ps = [
    { id: 'gus', unidade: 'coronel', funcao: 'atendimento', funcoes: ['atendimento'], naFolga: '', naFerias: 'jef' },
    { id: 'jef', unidade: 'bingen', funcao: 'atendimento', funcoes: ['atendimento', 'manipulacao'], naFolga: 'igor' },
    { id: 'igor', unidade: 'coronel', funcao: 'manipulacao', funcoes: ['manipulacao'], naFolga: '' },
    { id: 'bru', unidade: 'bingen', funcao: 'atendimento', funcoes: ['atendimento'], naFolga: '-' },
  ];
  const weeks = [['2027-01-12', '2027-01-13']];
  const ferias = (id, d) => (id === 'gus' ? 'férias' : '');
  const r = E.coberturaFixa({ weeks, pessoas: ps, unidades: unid, folgas: {}, cobre: {}, unavailable: ferias, ausente: ferias, soAusentes: true });
  assert.equal(r.cobre.jef['2027-01-12'], 'coronel');
  assert.equal(r.cobre.igor['2027-01-12'], 'bingen');
  // a mao: Bruno... ninguem; se ja tem alguem cobrindo a Coronel no dia, nao mexe
  const r2 = E.coberturaFixa({ weeks, pessoas: ps, unidades: unid, folgas: {}, cobre: { bru: { '2027-01-13': 'coronel' } }, unavailable: ferias, ausente: ferias, soAusentes: true });
  assert.equal((r2.cobre.jef || {})['2027-01-13'], undefined);
  assert.equal(r2.cobre.bru['2027-01-13'], 'coronel');
  // na folga (sem ferias) a regra continua a da folga
  const r3 = E.coberturaFixa({ weeks, pessoas: ps, unidades: unid, folgas: { jef: ['2027-01-12'] }, cobre: {} });
  assert.equal(r3.cobre.igor['2027-01-12'], 'bingen');
});

test('v1.38: cobertura de férias tirada à mão não volta sozinha (bloqueado)', () => {
  const unid = { coronel: { abre: [2], horario: {}, minimos: {} }, bingen: { abre: [2], horario: {}, minimos: {} } };
  const ps = [{ id: 'gus', unidade: 'coronel', funcoes: ['atendimento'], naFerias: 'jef' }, { id: 'jef', unidade: 'bingen', funcoes: ['atendimento', 'manipulacao'], naFolga: 'igor' }, { id: 'igor', unidade: 'coronel', funcoes: ['manipulacao'] }];
  const fer = (id) => (id === 'gus' ? 'férias' : '');
  const r = E.coberturaFixa({ weeks: [['2027-01-12']], pessoas: ps, unidades: unid, folgas: {}, cobre: {}, unavailable: fer, ausente: fer, soAusentes: true, bloqueado: new Set(['jef|2027-01-12']) });
  assert.equal((r.cobre.jef || {})['2027-01-12'], undefined);
  assert.equal((r.cobre.igor || {})['2027-01-12'], undefined);
});

test('v1.38: gerar com Gustavo de férias e Jeferson de folga — Igor continua no Bingen', () => {
  const unid = { coronel: { abre: [2, 3], horario: {}, minimos: {} }, bingen: { abre: [2, 3], horario: {}, minimos: {} } };
  const ps = [{ id: 'gus', unidade: 'coronel', funcoes: ['atendimento'], naFerias: 'jef' }, { id: 'jef', unidade: 'bingen', funcoes: ['atendimento', 'manipulacao'], naFolga: 'igor' }, { id: 'igor', unidade: 'coronel', funcoes: ['manipulacao'] }];
  const fer = (id) => (id === 'gus' ? 'férias' : '');
  const r = E.coberturaFixa({ weeks: [['2027-01-12', '2027-01-13']], pessoas: ps, unidades: unid, folgas: { jef: ['2027-01-13'] }, cobre: {}, unavailable: fer });
  assert.equal(r.cobre.igor['2027-01-13'], 'bingen');
  assert.equal(r.cobre.jef['2027-01-12'], 'coronel');
  const src = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(src, /if \(modo === 'rei' && manter\) cobre = semAutoFerias/);
});

test('v1.38.1: férias de verdade na escala (Gustavo: cadastro 30/12, sai de verdade 11/01 a 30/01)', () => {
  const fr = { ini: '2027-01-11', fim: '2027-01-30' };
  assert.equal(E.ausenciaReal('férias', '2027-01-05', fr), ''); // no cadastro ja esta de ferias, mas trabalha
  assert.equal(E.ausenciaReal('', '2027-01-20', fr), 'férias');
  assert.equal(E.ausenciaReal('', '2027-01-31', fr), '');
  assert.equal(E.ausenciaReal('atestado', '2027-01-05', fr), 'atestado'); // atestado continua
  assert.equal(E.ausenciaReal('férias', '2027-07-10', fr), 'férias'); // outras ferias, longe, continuam
  assert.equal(E.ausenciaReal('férias', '2027-01-05', null), 'férias');
});

test('v1.38.2: quem sai de férias no meio do mês ganha folga nas semanas em que trabalha inteiras', () => {
  const ps = equipe();
  const alvo = ps.find((p) => p.unidade === Object.keys(unidades)[0]);
  const ini = weeks[1][1]; // ferias a partir da terca da 2a semana ate o fim
  const fer = (id, d) => (id === alvo.id && d >= ini ? 'férias' : '');
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: fer });
  const sem0 = weeks[0].filter((d) => C.weekday(d) !== 1);
  assert.ok((r.folgas[alvo.id] || []).some((d) => sem0.includes(d)), 'folga na 1a semana');
  for (const w of weeks.slice(1)) assert.ok(!(r.folgas[alvo.id] || []).some((d) => w.includes(d) && C.weekday(d) !== 1), 'sem folga nas semanas de ferias');
});

test('v1.38.2: grupo do domingo continua da 5x2 do mês anterior (3 semanas depois do último domingo de folga)', () => {
  const g = E.gruposDaFolga5x2({ bruno: ['2026-12-16', '2027-01-03'], igor: ['2026-12-16', '2026-12-22'], paulo: ['2026-12-20'] });
  assert.equal(g.igor, undefined);
  const prox = (id, ini) => { for (let d = ini; ; d = C.isoAddDays(d, 7)) { const seg = C.isoAddDays(d, -6); if ((C.semanaCorrida(seg) + g[id]) % 3 === 0) return d; } };
  assert.equal(prox('bruno', '2027-01-10'), '2027-01-24');
  assert.equal(prox('paulo', '2026-12-27'), '2027-01-10');
});

test('v1.38.2: quem não folgou domingo no mês anterior mantém o grupo do plano', () => {
  const plano = { igor: 2, bruno: 0 };
  const g = { ...plano, ...E.gruposDaFolga5x2({ bruno: ['2027-01-03'], igor: ['2026-12-22'] }) };
  assert.equal(g.igor, 2);
  assert.notEqual(g.bruno, undefined);
  const src = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(src, /\{ \.\.\.gruposViz\(\), \.\.\.E\.gruposDaFolga5x2\(ant5x2\.folgas, m\.ciclo\) \}/);
});

test('v1.38.4: "um dia no mês" nunca passa de 10h de trabalho no dia (loja 9-19: no máximo 1h mais cedo)', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias });
  const u9 = Object.fromEntries(Object.entries(unidades).map(([u, x]) => [u, { ...x, horario: { ...x.horario, 2: ['09:00', '19:00'], 3: ['09:00', '19:00'], 4: ['09:00', '19:00'], 5: ['09:00', '19:00'], 6: ['09:00', '19:00'] } }]));
  const dia = {}; for (const u of Object.keys(unidades)) dia[u] = E.tercasDoMes(mk)[0];
  const c = E.horarioUnico({ weeks, mk, pessoas: ps, unidades: u9, folgas: r.folgas, cobre: r.cobre, unavailable: ferias, almoco: 60, diaCedo: dia });
  for (const p of ps) for (const e of c[p.id].extras) assert.ok(e <= 60, `${p.id} ${e}`);
});

test('v1.39: semana com 3 folgas — corta o domingo; conferência acha folga a mais e a menos', () => {
  const un = { lj: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const p = { id: 'a', unidade: 'lj', funcao: 'atendimento' }, q = { id: 'b', unidade: 'lj', funcao: 'atendimento' };
  const week = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
  // segunda (fechada) + quarta marcada agora + domingo = 3 folgas -> corta o domingo
  assert.equal(E.folgaParaCortar({ week, p, unidades: un, folgas: { a: ['2027-01-06', '2027-01-10'] }, d: '2027-01-06' }), '2027-01-10');
  // marcou o domingo: corta a quarta
  assert.equal(E.folgaParaCortar({ week, p, unidades: un, folgas: { a: ['2027-01-06', '2027-01-10'] }, d: '2027-01-10' }), '2027-01-06');
  assert.equal(E.folgaParaCortar({ week, p, unidades: un, folgas: { a: ['2027-01-06'] }, d: '2027-01-06' }), null);
  const c = E.conferirSemanas({ weeks: [week], pessoas: [p, q], unidades: un, folgas: { a: ['2027-01-06', '2027-01-10'], b: [] } });
  assert.equal(c.find((x) => x.pid === 'a').tipo, 'mais');
  assert.deepEqual(c.find((x) => x.pid === 'a').aplica.a, ['2027-01-06']);
  const m = c.find((x) => x.pid === 'b'); assert.equal(m.tipo, 'menos'); assert.equal(m.aplica.b.length, 1);
  // feriado com a loja fechada nao conta como folga e nao cobra folga a mais
  const unF = { lj: { ...un.lj, extras: { '2027-01-08': { tipo: 'fechado' } } } };
  assert.equal(E.conferirSemanas({ weeks: [week], pessoas: [p], unidades: unF, folgas: { a: ['2027-01-10'] } }).length, 0);
});

test('v1.39: domingo fora do ciclo entre dezembro e janeiro (03 e 10 seguidos) — sugere trocar para 24', () => {
  const un = { lj: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const p = { id: 'a', unidade: 'lj', funcao: 'atendimento' };
  const weeks = C.semanasDoMes('2027-01').filter((w) => w[0].slice(0, 7) === '2027-01');
  const folgas = { a: ['2027-01-10', '2027-01-13', '2027-01-20', '2027-01-27'] };
  const todas = { a: ['2026-12-16', '2027-01-03', ...folgas.a] };
  const r = E.cicloDomingo({ weeks, pessoas: [p], unidades: un, folgas, folgasTodas: todas, inicio: '2026-12-14' });
  assert.equal(r.length, 1);
  assert.ok(r[0].aplica.a.includes('2027-01-24') && !r[0].aplica.a.includes('2027-01-10'), JSON.stringify(r[0].aplica.a));
  // 5x2 por semana continua: a semana de 04-10 ganha um dia de terca a sexta; a de 18-24 perde o 20
  assert.ok(r[0].aplica.a.some((d) => d >= '2027-01-05' && d <= '2027-01-08'));
  assert.ok(!r[0].aplica.a.includes('2027-01-20'));
  // no ciclo certo: nada a sugerir
  assert.equal(E.cicloDomingo({ weeks, pessoas: [p], unidades: un, folgas: { a: ['2027-01-06', '2027-01-13', '2027-01-24'] }, folgasTodas: { a: ['2027-01-03', '2027-01-06', '2027-01-13', '2027-01-24'] }, inicio: '2026-12-14' }).length, 0);
});

test('v1.40: ciclo do domingo não cobra folga na semana em que a pessoa volta de férias', () => {
  const un = { lj: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const p = { id: 'g', unidade: 'lj', funcao: 'atendimento' };
  const weeks = C.semanasDoMes('2027-01').filter((w) => w[0].slice(0, 7) === '2027-01');
  const fer = (id, d) => (d >= '2027-01-11' && d <= '2027-01-30' ? 'férias' : '');
  assert.equal(E.cicloDomingo({ weeks, pessoas: [p], unidades: un, folgas: { g: ['2027-01-10'] }, folgasTodas: { g: ['2026-12-20', '2027-01-10'] }, unavailable: fer, inicio: '2026-12-14' }).length, 0);
});

test('v1.44: regra do domingo "trabalha 3 e folga 1" (ciclo de 4 semanas)', () => {
  const ps = equipe();
  const r = E.gerarRei({ weeks, pessoas: ps, unidades, unavailable: ferias, ciclo: 4 });
  for (const p of ps) {
    const doms = (r.folgas[p.id] || []).filter((d) => C.weekday(d) === 0).sort();
    for (let i = 1; i < doms.length; i++) assert.equal((Date.parse(doms[i]) - Date.parse(doms[i - 1])) / 864e5, 28, `${p.id} ${doms}`);
    if (r.plano[p.id]?.grupoDomingo != null) assert.ok([0, 1, 2, 3].includes(r.plano[p.id].grupoDomingo));
  }
  // conferencia e grupos seguem 4 semanas
  const g = E.gruposDaFolga5x2({ a: ['2027-01-03'] }, 4);
  const seg = (d) => C.isoAddDays(d, -6);
  assert.equal((C.semanaCorrida(seg('2027-01-31')) + g.a) % 4, 0);
  assert.deepEqual(E.domingosDoMes('2027-01', '', 4), { domingos: 5, ciclo: 4, gruposCom2Folgas: 1 });
});

test('v1.44: domingo que devia ser de folga fica marcado (contando dezembro)', () => {
  const un = { lj: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const p = { id: 'a', unidade: 'lj', funcao: 'atendimento' };
  const dias = C.semanasDoMes('2027-01').flat();
  const d4 = E.domingosDevidos({ pessoas: [p], folgasTodas: { a: ['2026-12-20'] }, dias, unidades: un, inicio: '2026-12-14', ciclo: 4 });
  assert.ok(d4.has('a|2027-01-17') && !d4.has('a|2027-01-10'), [...d4].join());
  const d3 = E.domingosDevidos({ pessoas: [p], folgasTodas: { a: ['2026-12-20', '2027-01-10'] }, dias, unidades: un, inicio: '2026-12-14', ciclo: 3 });
  assert.ok(!d3.has('a|2027-01-10') && d3.has('a|2027-01-31') && !d3.has('a|2027-01-24'));
});

test('v1.44: grupo do plano feito no ciclo de 3 mantem a data prometida no ciclo de 4 (Igor/Jeferson 17/01)', () => {
  const doms = (g, N) => C.semanasDoMes('2027-01').flat().filter((d) => d.startsWith('2027-01') && C.weekday(d) === 0 && (C.semanaCorrida(C.isoAddDays(d, -6)) + g) % N === 0);
  for (const g of [0, 1, 2]) {
    const g4 = E.grupoNoCiclo(g, '2027-01', 3, 4, true);
    assert.equal(doms(g4, 4)[0], doms(g, 3)[0]);
  }
  const g17 = [0, 1, 2].find((g) => doms(g, 3)[0] === '2027-01-17');
  assert.ok(doms(E.grupoNoCiclo(g17, '2027-01', 3, 4, true), 4).includes('2027-01-17'));
  assert.equal(E.grupoNoCiclo(2, '2027-01', 3, 3), 2);
  assert.equal(E.grupoNoCiclo(5, '2027-01', 3, 4), null);
});

test('v1.45: extra fica fora da conferencia das folgas e do domingo em verde', () => {
  const un = { lj: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const week = C.semanasDoMes('2027-01')[1];
  const p = { id: 'x1', unidade: 'lj', funcao: 'atendimento', extra: true };
  assert.equal(E.conferirSemanas({ weeks: [week], pessoas: [p], unidades: un, folgas: { x1: [...week] } }).length, 0);
  const d = E.domingosDevidos({ pessoas: [p], folgasTodas: { x1: ['2026-12-20'] }, dias: C.semanasDoMes('2027-01').flat(), unidades: un, ciclo: 4 });
  assert.equal(d.size, 0);
});

test('v1.45: cicloDomingo e domingo em verde ignoram extra (com folga antiga de domingo)', () => {
  const un = { lj: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const weeks = C.semanasDoMes('2027-01'); const p = { id: 'x1', unidade: 'lj', funcao: 'atendimento', extra: true };
  assert.equal(E.cicloDomingo({ weeks, pessoas: [p], unidades: un, folgas: {}, folgasTodas: { x1: ['2026-11-01'] }, ciclo: 4 }).length, 0);
  assert.equal(E.domingosDevidos({ pessoas: [p], folgasTodas: { x1: ['2026-11-01'] }, dias: weeks.flat(), unidades: un, ciclo: 4 }).size, 0);
  assert.ok(E.domingosDevidos({ pessoas: [{ ...p, extra: false }], folgasTodas: { x1: ['2026-11-01'] }, dias: weeks.flat(), unidades: un, ciclo: 4 }).size > 0);
});

test('v1.45: extra pode voltar um dia para folga sem cortar outra', () => {
  const un = { lj: { abre: [0, 2, 3, 4, 5, 6], horario: {}, minimos: {} } };
  const week = C.semanasDoMes('2027-01')[1];
  const fl = week.filter((x) => x !== week[1]);
  const p = { id: 'x1', unidade: 'lj', funcao: 'atendimento', extra: true };
  assert.equal(E.folgaParaCortar({ week, p, unidades: un, folgas: { x1: fl }, d: week[2] }), null);
  assert.notEqual(E.folgaParaCortar({ week, p: { ...p, extra: false }, unidades: un, folgas: { x1: fl }, d: week[2] }), null);
});

test('v1.46: folga comprada — marca só em dia de folga, grava no mês dono e desfaz', async () => {
  const { memoryStore } = await import('../public/js/store.js');
  const D = await import('../public/js/data.js');
  D.S.store = memoryStore(); D.S.user = { id: 'marcelo' };
  await D.save5x2Mes('2026-12', { equipe: ['a', 'b'], confirmado: true, folgas: { a: ['2026-12-28', '2026-12-30'], b: ['2026-12-28', '2027-01-02'] }, cobre: {}, extras: [] });
  let cp = await D.compraVizinho('2026-12', [['a', '2026-12-30'], ['b', '2027-01-02'], ['b', '2026-12-31']], true);
  assert.deepEqual(cp, { a: ['2026-12-30'], b: ['2027-01-02'] }); // 31/12 nao e folga do b: nao marca
  const doc = await D.S.store.get('rh_sundays', '5x2-2026-12');
  assert.deepEqual(doc.folgas.a, ['2026-12-28', '2026-12-30']); // a folga continua contada
  cp = await D.compraVizinho('2026-12', [['a', '2026-12-30']], false);
  assert.deepEqual(cp.a, []);
  const r = await D.editaDiaVizinho('2026-12', 'b', '2026-12-31', 'FC');
  assert.ok(r.folgas.b.includes('2026-12-31') && r.compradas.b.includes('2026-12-31'));
  const r2 = await D.editaDiaVizinho('2026-12', 'b', '2026-12-31', 'T');
  assert.ok(!r2.folgas.b.includes('2026-12-31') && !r2.compradas.b.includes('2026-12-31'));
});

test('v1.46: tela e folha mostram FC; loja conta quem trabalha na folga comprada', () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /folgas: m\.folgasLivres \|\| m\.folgas, cobre: m\.c/);
  assert.match(v, /data-act="comprada"/);
  const f = fs.readFileSync(new URL('../public/js/views/escalaFolha.js', import.meta.url), 'utf8');
  assert.match(f, /\{ t: 'FC', k: 'comp' \}/);
});

test('v1.46: lote de folga comprada não pega extra; vizinho atualiza compradas; gerar limpa', () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /m\.pessoas\.filter\(\(p\) => !p\.extra && us\.includes\(p\.unidade\)\)/);
  assert.match(v, /if \(r\.compradas\) x\.compradas = r\.compradas;/);
  assert.match(v, /st\.mes\.compradas = \{\}; \/\/ v1\.46/);
  assert.match(v, /folgas: folgasLivres, cobre, unavailable, ausente, soAusentes: true/);
});

test('v1.48: dias do extra — semanais + avulsos − retirados; extra nunca entra na 5x2', async () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /const fixosExtra = new Set\(m\.pessoas\.filter\(\(p\) => p\.extra\)\.map\(\(p\) => p\.id\)\);/);
  const i = v.indexOf('export function diasDoExtra'); const j = v.indexOf('\n}\n', i);
  const fn = new Function('C', `${v.slice(i, j + 2).replace('export ', '')}; return diasDoExtra;`)(C);
  const dias = C.semanasDoMes('2027-01').flat();
  assert.equal(fn(null, '2027-01', dias), null);
  assert.equal(fn({ semana: [], datas: {} }, '2027-01', dias), null);
  const s = fn({ semana: [6], datas: { '2027-01': ['2027-01-05'] }, fora: { '2027-01': ['2027-01-09'] } }, '2027-01', dias);
  assert.ok(s.has('2027-01-05') && s.has('2027-01-16') && !s.has('2027-01-09') && !s.has('2027-01-06'));
});

test('v1.48: gerar — extra sem dias com cara de 5x2 fica de folga; cobertura só nos dias em que vem; qualquer um pode ser extra', () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /if \(vem \|\| !velhas\[p\.id\] \|\| trab > diasG\.length \* 0\.45\)/);
  assert.match(v, /Object\.entries\(velhoCo\[p\.id\] \|\| \{\}\)\.filter\(\(\[d\]\) => vem\.has\(d\)\)/);
  assert.match(v, /class="eq-extra"/);
  assert.match(v, /\|\| !!semanaDoVizinho\(w\[0\]\)/);
});

test('v1.48: folgasDoExtra mantém o que já passou e a cobertura só nos dias em que vem', () => {
  const dias = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  const r = E.folgasDoExtra({ dias, vem: new Set(['2027-01-02']), atual: ['2026-12-28'], cobre: { '2026-12-29': 'bingen', '2027-01-02': 'correas', '2027-01-03': 'bingen' }, desde: '2026-12-30' });
  assert.deepEqual(r.folgas, ['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03']); // 29 ja passou: continua trabalhando
  assert.deepEqual(r.cobre, { '2026-12-29': 'bingen', '2027-01-02': 'correas' });
  assert.equal(E.extraPareceCincoPorDois(dias, ['2026-12-28', '2026-12-31']), true);
  assert.equal(E.extraPareceCincoPorDois(dias, dias.slice(1)), false);
});

test('v1.48: extra na semana da virada grava no mês dono (entra na equipe de lá) e respeita o que já passou', async () => {
  const { memoryStore } = await import('../public/js/store.js');
  const D = await import('../public/js/data.js');
  D.S.store = memoryStore(); D.S.user = { id: 'marcelo' };
  await D.save5x2Mes('2026-12', { equipe: ['a', 't'], confirmado: true, folgas: { a: ['2026-12-28'], t: ['2026-12-28', '2026-12-30'] }, cobre: {}, extras: [] });
  const w = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  let r = await D.ajustaExtraVizinho('2026-12', 't', w, ['2027-01-02'], '2026-12-30');
  assert.deepEqual(r.folgas.t.filter((d) => w.includes(d)), ['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03']);
  assert.deepEqual(r.folgas.a, ['2026-12-28']);
  r = await D.ajustaExtraVizinho('2026-12', 'novo', w, ['2027-01-02'], '');
  assert.ok(r.equipe.includes('novo') && !r.folgas.novo.includes('2027-01-02') && r.folgas.novo.includes('2026-12-15'));
  assert.equal(await D.ajustaExtraVizinho('2026-12', 'outro', w, null, ''), null);
});

test('v1.48: virada — extra sem dias marcado à mão continua; sem mudança não grava', async () => {
  const { memoryStore } = await import('../public/js/store.js');
  const D = await import('../public/js/data.js');
  D.S.store = memoryStore(); D.S.user = { id: 'marcelo' };
  const todos = C.semanasDoMes('2026-12').flat();
  await D.save5x2Mes('2026-12', { equipe: ['t'], confirmado: true, folgas: { t: todos.filter((d) => d >= '2026-12-16' && d !== '2027-01-02') }, cobre: {}, extras: [] }); // 5x2 comeca em 16/12
  const w = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  assert.equal(await D.ajustaExtraVizinho('2026-12', 't', w, null, '2026-12-30'), null);
  assert.ok(!(await D.S.store.get('rh_sundays', '5x2-2026-12')).folgas.t.includes('2027-01-02'));
  assert.equal(await D.ajustaExtraVizinho('2026-12', 't', w, ['2027-01-02'], '2026-12-30'), null); // ja esta assim: nao grava
});

test('v1.48: virada — extra com cara de 5x2 na semana é ajustado mesmo sem dias', async () => {
  const { memoryStore } = await import('../public/js/store.js');
  const D = await import('../public/js/data.js');
  D.S.store = memoryStore(); D.S.user = { id: 'marcelo' };
  await D.save5x2Mes('2026-12', { equipe: ['t'], confirmado: true, folgas: { t: ['2026-12-28', '2027-01-01'] }, cobre: {}, extras: [] });
  const w = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  const r = await D.ajustaExtraVizinho('2026-12', 't', w, null, '2026-12-30');
  assert.deepEqual(r.folgas.t, ['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']); // 29 ja passou
});

test('v1.49: versão B nasce igual à A e aprende com as semanas já feitas', () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /const copia = JSON\.parse\(JSON\.stringify\(st\.mesA\)\)/);
  assert.match(v, /abrirGerarPeriodo\(true\)/);
  assert.match(v, /grAntes = \{ \.\.\.gruposAntes, \.\.\.E\.gruposDaFolga5x2\(antesDoPeriodo, m\.ciclo\) \}/);
  assert.match(v, /decididas: decid, gruposAntes: grAntes/);
});

test('v1.49 (revisão): refazer só as semanas 3 em diante mantém as semanas 1–2 e o domingo continua do domingo dado à mão', () => {
  const ps = equipe(), wj = C.semanasDoMes('2027-01'), un = comFechado([]);
  const ind = () => '';
  const base = E.gerarRei({ weeks: wj, pessoas: ps, unidades: un, unavailable: ind, ciclo: 4 });
  const kept = [...wj[0], ...wj[1]], dom2 = wj[1][6];
  const folgas = Object.fromEntries(Object.entries(base.folgas).map(([id, l]) => [id, l.filter((d) => kept.includes(d))]));
  // "ajuste à mão": alguém sem domingo na 2ª semana ganha esse domingo no lugar da folga do meio da semana
  const x = ps.find((p) => !folgas[p.id].includes(dom2) && !folgas[p.id].includes(wj[0][6]));
  if (x) { const meio = folgas[x.id].find((d) => wj[1].includes(d) && C.weekday(d) !== 1); folgas[x.id] = folgas[x.id].filter((d) => d !== meio).concat(dom2); }
  const grupos = { ...Object.fromEntries(Object.entries(base.plano).map(([id, p]) => [id, p.grupoDomingo])), ...E.gruposDaFolga5x2(folgas, 4) };
  const r = E.gerarRei({ weeks: wj, pessoas: ps, unidades: un, unavailable: ind, decididas: { dias: kept, folgas }, gruposAntes: grupos, ciclo: 4 });
  for (const p of ps) {
    assert.deepEqual(r.folgas[p.id].filter((d) => kept.includes(d)).sort(), [...folgas[p.id]].sort(), `${p.id}: semanas 1–2 iguais ao que foi feito`);
    wj.slice(2).forEach((w) => assert.equal(w.filter((d) => r.folgas[p.id].includes(d) && C.weekday(d) !== 1).length, 1, `${p.id} semana ${w[0]}: 1 folga além da segunda`));
    const doms = r.folgas[p.id].filter((d) => C.weekday(d) === 0).sort();
    for (let i = 1; i < doms.length; i++) assert.ok(C.isoDiffDays(doms[i - 1], doms[i]) >= 28, `${p.id}: domingo no ciclo de 4 (${doms})`);
  }
  assert.ok(x, 'achou alguém para o ajuste à mão');
  const prox = new Date(Date.parse(dom2 + 'T12:00:00Z') + 28 * 864e5).toISOString().slice(0, 10);
  if (prox <= wj[wj.length - 1][6]) assert.ok(r.folgas[x.id].includes(prox), `${x.id}: próximo domingo (${prox}) 4 semanas depois do dado à mão`);
  else assert.ok(!r.folgas[x.id].some((d) => C.weekday(d) === 0 && d > dom2), `${x.id}: sem outro domingo antes de ${prox}`);
});

test('v1.49.1: legenda da escala mostra A/M para quem faz as duas funções, mesmo com 1 loja', () => {
  const v = fs.readFileSync(new URL('../public/js/views/escala5x2.js', import.meta.url), 'utf8');
  assert.match(v, /if \(\(m\.pessoas \|\| \[\]\)\.some\(ehHib\)\) l\.push\(par\('pap', 'A'/);
  assert.match(v, /if \(uns\.length > 1\) l\.push\(`<span class="x5-lp">/);
  assert.match(v, /if \(modo === 'rei'\) l\.push\(par\('fcomp', 'FC'/);
});
