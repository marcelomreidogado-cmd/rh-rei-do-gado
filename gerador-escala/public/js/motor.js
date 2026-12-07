// Gerador de escala 5x2 — motor puro (sem tela, sem banco). Testado em tests/gerador-motor.test.js.
// Regras:
//  - semana de segunda a domingo; cada pessoa tem 2 folgas por semana (dia em que a unidade fecha conta como folga);
//  - folga fixa: o dia escolhido no cadastro (Folga 1 / Folga 2); o resto gira de semana para semana;
//  - quem está no mesmo PAR/GRUPO nunca folga no mesmo dia;
//  - cada função fica com pelo menos 1 pessoa trabalhando em todo dia aberto (quando dá);
//  - folgas espalhadas pelos dias da semana (sem dia com todo mundo de folga);
//  - dias sem folga (Configurar; padrão: sábado — decisão do Marcelo, 03/12/2026): ninguém folga nesses dias;
//  - horas: jornada única de 8h24 por dia (42h por semana); compensação conferida na semana ou no mês (escolha da unidade); almoço descontado em turno acima de 6h; dia acima de 10h é aviso.

export const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];
const pad = (n) => String(n).padStart(2, '0');
const D = (s) => new Date(s + 'T00:00:00Z');
export const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const addDias = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const dow = (s) => D(s).getUTCDay();
export const ddmm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
export const addMeses = (mk, n) => { const d = new Date(Date.UTC(+mk.slice(0, 4), +mk.slice(5, 7) - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };

export function diasDoMes(mk) {
  const out = []; let d = mk + '-01';
  while (d.slice(0, 7) === mk) { out.push(d); d = addDias(d, 1); }
  return out;
}
/** Semanas (segunda a domingo) que tocam o mês. */
export function semanasDoMes(mk) {
  const dias = diasDoMes(mk), last = dias[dias.length - 1];
  let seg = addDias(dias[0], -((dow(dias[0]) + 6) % 7));
  const out = [];
  while (seg <= last) { out.push(Array.from({ length: 7 }, (_, i) => addDias(seg, i))); seg = addDias(seg, 7); }
  return out;
}

// ---------- horas ----------
export const toMin = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(h || '').trim()); return m ? +m[1] * 60 + +m[2] : NaN; };
export const fmtMin = (m) => { m = Math.round(m); const s = m < 0 ? '-' : ''; m = Math.abs(m); return `${s}${Math.floor(m / 60)}h${pad(m % 60)}`; };
export const hhmm = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
/** Jornada única de todas as escalas: 8h24 por dia = 42h por semana (decisão do Marcelo, 02/12/2026). */
export const JORNADA_DIA = 8 * 60 + 24;
export const metaSemanal = () => JORNADA_DIA * 5;
/** Intervalo descontado: almoço da unidade em turno acima de 6h; 15 min de 4h a 6h. */
export const intervalo = (un, bruto) => (bruto > 360 ? Number(un && un.almocoMin != null ? un.almocoMin : 60) : bruto > 240 ? 15 : 0);
/** Minutos por dia da jornada (8h24). */
export const jornadaDia = () => JORNADA_DIA;
/** Horário da pessoa no dia da semana `dw` (0=dom): o do dia, se tiver, senão o padrão. */
export function horarioDo(p, dw) {
  const h = dw != null && p.horarios && p.horarios[dw];
  return h && h.entrada && h.saida ? { entrada: h.entrada, saida: h.saida } : { entrada: p.entrada, saida: p.saida };
}
/** Minutos trabalhados num dia (saída − entrada − intervalo). `dw` = dia da semana (usa o horário do dia). */
export function horasDia(p, un, dw) {
  const h = horarioDo(p, dw), e = toMin(h.entrada), s = toMin(h.saida);
  if (Number.isNaN(e) || Number.isNaN(s)) return 0;
  let t = s - e; if (t <= 0) t += 1440;
  return t - intervalo(un, t);
}
/** Saída sugerida para fechar a jornada do dia (ex.: 42h → 8h24 + almoço). */
export function sugerirSaida(entrada, un, seg) {
  const e = toMin(entrada); if (Number.isNaN(e)) return '';
  const dia = jornadaDia(un, seg);
  return hhmm(e + dia + intervalo(un, dia + 61));
}
const r5 = (m) => Math.round(m / 5) * 5;
/**
 * Sugere o horário de cada pessoa a partir do horário de funcionamento:
 * dentro de cada função, abertura → fechamento → intermediário (e repete); turno = jornada do dia + almoço.
 * Dia em que a unidade abre menos que um turno: trabalha o horário da loja (chega até 2h antes se fechar a jornada).
 * Compensação no mês (decisão do Marcelo, 07/12: "domingo com compensação"): o que falta nos dias curtos
 * (ex.: domingo 11h–17h) entra nos outros dias, pela média de quantas vezes a pessoa trabalha o dia curto (máx. 10h/dia).
 * Devolve a equipe nova (só muda quem tem horarioAuto !== false, a não ser com todos=true).
 */
/** Minutos a mais nos dias normais para compensar os dias curtos (só na compensação no mês). */
export function extraCompensacao(un, abertos, trabalhadoNoDia, dur = JORNADA_DIA, fixas = []) {
  if (un.compensacao !== 'mes' || !abertos.length) return 0;
  const sem = diasSemFolga(un);
  const fix = fixas.filter((d) => abertos.includes(d));
  const need = Math.max(0, 2 - (7 - abertos.length) - fix.length);
  const elegiveis = abertos.filter((d) => !sem.includes(d) && !fix.includes(d)).length || 1;
  // chance de a pessoa trabalhar o dia (folga fixa = nunca; dia sem folga = sempre; o resto gira)
  const chance = (d) => (fix.includes(d) ? 0 : sem.includes(d) ? 1 : Math.max(0, 1 - need / elegiveis));
  let falta = 0, normais = 0;
  for (const d of abertos) { const def = Math.max(0, dur - trabalhadoNoDia(d)); if (def > 0) falta += def * chance(d); else normais += chance(d); }
  if (!falta || !normais) return 0;
  return Math.max(0, Math.min(600 - dur, r5(falta / normais)));
}

export function sugerirHorarios(un, seg, todos = false) {
  const dur = jornadaDia(un, seg), brutoDur = dur + intervalo(un, dur + 61);
  const abertos = [0, 1, 2, 3, 4, 5, 6].filter((d) => { const h = un.horario && un.horario[d]; return h && !h.fechado && !Number.isNaN(toMin(h.abre)) && !Number.isNaN(toMin(h.fecha)); });
  if (!abertos.length) return (un.equipe || []).slice();
  const span = (d) => { const h = un.horario[d], a = toMin(h.abre); let f = toMin(h.fecha); if (f <= a) f += 1440; return [a, f]; };
  // dia de referência: o horário de funcionamento mais comum
  const cont = {};
  for (const d of abertos) { const k = span(d).join('-'); cont[k] = (cont[k] || 0) + 1; }
  const refKey = Object.entries(cont).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0][0];
  const ref = abertos.find((d) => span(d).join('-') === refKey);
  const turno = (d, tipo, extra = 0) => {
    const [a, f] = span(d), sp = f - a;
    if (sp <= brutoDur) {
      if (brutoDur - sp <= 120) return [f - brutoDur, f]; // chega mais cedo para fechar a jornada
      return [a, f]; // dia curto: horário da loja
    }
    if (tipo === 'abertura') return [a, Math.min(a + brutoDur + extra, a + 600 + intervalo(un, 601))];
    if (tipo === 'fechamento') return [Math.max(f - brutoDur - extra, f - 600 - intervalo(un, 601)), f];
    const meio = r5(a + (sp - brutoDur) / 2); return [meio, meio + brutoDur + extra];
  };
  const trabDia = (d) => { const [a, b] = turno(d, 'abertura'); const t = b - a; return t - intervalo(un, t); };
  const ordemTipos = ['abertura', 'fechamento', 'intermediario'];
  const porFuncao = {};
  for (const p of (un.equipe || []).filter((x) => x.ativo !== false && String(x.nome || '').trim())) (porFuncao[p.funcao || ''] ||= []).push(p);
  const novo = new Map();
  for (const lista of Object.values(porFuncao)) {
    lista.sort((a, b) => String(a.grupo || 'zz').localeCompare(String(b.grupo || 'zz')) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    lista.forEach((p, i) => {
      if (!todos && p.horarioAuto === false) return;
      const tipo = ordemTipos[i % (lista.length >= 3 ? 3 : 2)];
      const extra = extraCompensacao(un, abertos, trabDia, dur, folgasFixas(p));
      const [e0, s0] = turno(ref, tipo, extra);
      const horarios = {};
      for (const d of abertos) {
        const [e, s] = turno(d, tipo, extra);
        if (e !== e0 || s !== s0) horarios[d] = { entrada: hhmm(e), saida: hhmm(s) };
      }
      novo.set(p.id, { ...p, entrada: hhmm(e0), saida: hhmm(s0), horarios, turno: tipo, horarioAuto: true });
    });
  }
  return (un.equipe || []).map((p) => novo.get(p.id) || p);
}

// ---------- unidade ----------
export const fechadoNoDia = (un, data) => !!((un.horario && un.horario[dow(data)] && un.horario[dow(data)].fechado) || (un.fechados || []).includes(data));
export const ativos = (un) => (un.equipe || []).filter((p) => p.ativo !== false && String(p.nome || '').trim());
/** Dias da semana (0=dom) em que ninguém folga. Sem configuração = sábado (decisão do Marcelo, 03/12/2026). */
export const diasSemFolga = (un) => (Array.isArray(un && un.semFolga) ? un.semFolga : [6]).map(Number).filter((x) => x >= 0 && x <= 6);
export const podeFolgar = (un, data) => !diasSemFolga(un).includes(dow(data));
export const folgasFixas = (p) => [p.folga1, p.folga2].filter((x) => x !== undefined && x !== null && x !== '' && x !== 'gira').map(Number).filter((x) => x >= 0 && x <= 6);

/** Quantas folgas a pessoa precisa nos dias abertos da semana (2 menos os dias fechados). */
export const precisa = (un, sem) => Math.max(0, 2 - sem.filter((d) => fechadoNoDia(un, d)).length);

function combinacoes(arr, k) {
  if (k <= 0) return [[]];
  if (k > arr.length) return [arr.slice()];
  const out = [];
  const rec = (i, cur) => { if (cur.length === k) { out.push(cur.slice()); return; } for (let j = i; j < arr.length; j++) { cur.push(arr[j]); rec(j + 1, cur); cur.pop(); } };
  rec(0, []);
  return out;
}

// gerador pseudoaleatório com semente (mesma entrada → mesma escala)
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hash = (str) => { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Custo de uma semana (quanto menor melhor). escolha: {pessoaId: [datas de folga]} */
function custoSemana(un, pessoas, abertos, escolha, prevDow) {
  let c = 0;
  const off = new Map(abertos.map((d) => [d, []]));
  for (const p of pessoas) for (const d of escolha[p.id] || []) if (off.has(d)) off.get(d).push(p);
  const porFuncao = {};
  for (const p of pessoas) { const f = p.funcao || ''; porFuncao[f] = (porFuncao[f] || 0) + 1; }
  const media = pessoas.length ? [...off.values()].reduce((s, l) => s + l.length, 0) / Math.max(1, abertos.length) : 0;
  for (const [, lista] of off) {
    // par/grupo: nunca folga junto
    const g = {};
    for (const p of lista) if (p.grupo) g[p.grupo] = (g[p.grupo] || 0) + 1;
    for (const n of Object.values(g)) if (n > 1) c += 10000 * (n - 1);
    // função descoberta no dia
    const fo = {};
    for (const p of lista) { const f = p.funcao || ''; fo[f] = (fo[f] || 0) + 1; }
    for (const [f, n] of Object.entries(fo)) if (n >= porFuncao[f]) c += 500;
    else if (porFuncao[f] > 1) c += 6 * (n / porFuncao[f]) ** 2 * porFuncao[f];
    c += 4 * (lista.length - media) ** 2;
  }
  // rodízio: quem gira não repete o dia da semana anterior
  for (const p of pessoas) {
    const fixos = folgasFixas(p), ant = prevDow[p.id] || [];
    for (const d of escolha[p.id] || []) if (!fixos.includes(dow(d)) && ant.includes(dow(d))) c += 3;
    // duas folgas seguidas: leve preferência (descanso maior)
    // compensação no mês: quem está acima no mês trabalha o dia curto; quem está abaixo folga nele
    if (prevDow.__saldo && prevDow.__sem) {
      const fol = new Set(escolha[p.id] || []);
      const min = prevDow.__sem.filter((d) => !fechadoNoDia(un, d) && !fol.has(d)).reduce((t, d) => t + horasDia(p, un, dow(d)), 0);
      const meta = JORNADA_DIA * Math.min(5, prevDow.__sem.filter((d) => !fechadoNoDia(un, d) && !fol.has(d)).length);
      c += 0.6 * (((prevDow.__saldo[p.id] || 0) + min - meta) / 60) ** 2;
    }
    const ds = (escolha[p.id] || []).slice().sort();
    if (ds.length === 2 && addDias(ds[0], 1) !== ds[1]) c += 0.5;
  }
  return c;
}

function resolverSemana(un, pessoas, sem, prevDow, sorteio) {
  const abertos = sem.filter((d) => !fechadoNoDia(un, d));
  const need = precisa(un, sem);
  // dias em que pode haver folga (sem os "dias sem folga"); se não sobrar o suficiente, usa todos os abertos
  const livresSem = abertos.filter((d) => podeFolgar(un, d));
  const candidatos = livresSem.length >= need ? livresSem : abertos;
  const opcoes = {};
  for (const p of pessoas) {
    const fixos = folgasFixas(p);
    const forcados = candidatos.filter((d) => fixos.includes(dow(d))).slice(0, need);
    const livres = fixos.length >= 2 && forcados.length >= need ? [] : candidatos.filter((d) => !forcados.includes(d));
    opcoes[p.id] = combinacoes(livres, need - forcados.length).map((c) => forcados.concat(c).sort());
    if (!opcoes[p.id].length) opcoes[p.id] = [forcados];
  }
  let melhor = null, melhorCusto = Infinity;
  for (let t = 0; t < 24; t++) {
    const ordem = pessoas.slice().sort(() => sorteio() - 0.5);
    const escolha = {};
    for (const p of ordem) {
      let best = null, bc = Infinity;
      for (const op of opcoes[p.id]) { escolha[p.id] = op; const cc = custoSemana(un, ordem.filter((x) => escolha[x.id]), abertos, escolha, prevDow) + sorteio() * 0.01; if (cc < bc) { bc = cc; best = op; } }
      escolha[p.id] = best;
    }
    // melhora: cada pessoa troca para a melhor opção com as outras paradas, até não melhorar
    for (let volta = 0, mudou = true; mudou && volta < 8; volta++) {
      mudou = false;
      for (const p of ordem) {
        const atual = escolha[p.id];
        let best = atual, bc = custoSemana(un, pessoas, abertos, escolha, prevDow);
        for (const op of opcoes[p.id]) { if (op === atual) continue; escolha[p.id] = op; const cc = custoSemana(un, pessoas, abertos, escolha, prevDow); if (cc < bc - 1e-9) { bc = cc; best = op; } }
        escolha[p.id] = best; if (best !== atual) mudou = true;
      }
    }
    const c = custoSemana(un, pessoas, abertos, escolha, prevDow);
    if (c < melhorCusto) { melhorCusto = c; melhor = { ...escolha }; }
  }
  return melhor || {};
}

/**
 * Gera as folgas do mês. Devolve {pessoaId: [datas]} cobrindo as semanas inteiras que tocam o mês.
 * opts.anterior: folgas da escala do mês anterior ({pessoaId: [datas]}) — a semana que já começou no mês anterior
 *   é copiada dela (não muda o que já foi combinado) e o rodízio continua a partir dela.
 */
export function gerar(un, mk, opts = {}) {
  const pessoas = ativos(un);
  const folgas = Object.fromEntries(pessoas.map((p) => [p.id, []]));
  const ant = opts.anterior || {};
  const sorteio = rng(hash(`${opts.semente || ''}|${mk}|${pessoas.map((p) => p.id).join(',')}`));
  let prevDow = {};
  const saldo = {};
  for (const sem of semanasDoMes(mk)) {
    const herdada = sem[0] < mk + '-01' && pessoas.some((p) => (ant[p.id] || []).some((d) => sem.includes(d)));
    let escolha;
    if (herdada) escolha = Object.fromEntries(pessoas.map((p) => [p.id, (ant[p.id] || []).filter((d) => sem.includes(d) && !fechadoNoDia(un, d))]));
    else {
      if (!Object.keys(prevDow).length) {
        const semAnt = sem.map((d) => addDias(d, -7));
        prevDow = Object.fromEntries(pessoas.map((p) => [p.id, (ant[p.id] || []).filter((d) => semAnt.includes(d)).map(dow)]));
      }
      if (un.compensacao === 'mes') { prevDow.__saldo = saldo; prevDow.__sem = sem; }
      escolha = resolverSemana(un, pessoas, sem, prevDow, sorteio);
    }
    for (const p of pessoas) folgas[p.id].push(...(escolha[p.id] || []));
    for (const p of pessoas) { const fol = new Set(escolha[p.id] || []); const dias = sem.filter((d) => d.slice(0, 7) === mk && !fechadoNoDia(un, d) && !fol.has(d)); saldo[p.id] = (saldo[p.id] || 0) + dias.reduce((t, d) => t + horasDia(p, un, dow(d)) - JORNADA_DIA, 0); }
    prevDow = Object.fromEntries(pessoas.map((p) => [p.id, (escolha[p.id] || []).map(dow)]));
  }
  for (const k of Object.keys(folgas)) folgas[k].sort();
  return folgas;
}

/** Horas da pessoa em cada semana: [{seg, trabalhados, minutos, meta}] */
export function horasSemanas(un, mk, p, folgasP) {
  const set = new Set(folgasP || []);
  return semanasDoMes(mk).map((sem) => {
    const dias = sem.filter((d) => !fechadoNoDia(un, d) && !set.has(d)), trabalhados = dias.length;
    const meta = jornadaDia(un, sem[0]) * Math.min(5, trabalhados);
    return { seg: sem[0], trabalhados, minutos: dias.reduce((t, d) => t + horasDia(p, un, dow(d)), 0), meta };
  });
}

/** Horas da pessoa no mês (só os dias do mês): {trabalhados, minutos, meta}. */
export function horasMes(un, mk, p, folgasP) {
  const set = new Set(folgasP || []);
  const dias = diasDoMes(mk).filter((d) => !fechadoNoDia(un, d) && !set.has(d));
  return { trabalhados: dias.length, minutos: dias.reduce((t, d) => t + horasDia(p, un, dow(d)), 0), meta: dias.reduce((t, d) => t + jornadaDia(un, d), 0) };
}

/** Conferência da escala. Devolve lista de {tipo, texto, pessoa?, data?} — tipo 'erro' (regra quebrada) ou 'aviso'. */
export function conferir(un, mk, folgas) {
  const pessoas = ativos(un), out = [];
  const dias = new Set(diasDoMes(mk));
  const of = (p) => new Set((folgas && folgas[p.id]) || []);
  const porFuncao = {};
  for (const p of pessoas) (porFuncao[p.funcao || ''] ||= []).push(p);
  for (const sem of semanasDoMes(mk)) {
    const need = precisa(un, sem), abertos = sem.filter((d) => !fechadoNoDia(un, d));
    for (const p of pessoas) {
      const n = abertos.filter((d) => of(p).has(d)).length;
      if (n !== need) out.push({ tipo: 'erro', pessoa: p.id, texto: `${p.nome}: ${n} folga${n === 1 ? '' : 's'} na semana de ${ddmm(sem[0])} (o certo é 2${need < 2 ? `, contando ${2 - need} dia${2 - need === 1 ? '' : 's'} fechado` : ''})` });
    }
    for (const d of abertos) {
      if (!dias.has(d)) continue;
      const fora = pessoas.filter((p) => of(p).has(d));
      if (!podeFolgar(un, d)) for (const p of fora) out.push({ tipo: 'erro', pessoa: p.id, data: d, texto: `${p.nome}: folga no ${DIAS[dow(d)]} ${ddmm(d)} — ${DIAS[dow(d)]} é dia sem folga` });
      const g = {};
      for (const p of fora) if (p.grupo) (g[p.grupo] ||= []).push(p.nome);
      for (const [grupo, nomes] of Object.entries(g)) if (nomes.length > 1) out.push({ tipo: 'erro', data: d, texto: `${DIAS[dow(d)]} ${ddmm(d)}: ${nomes.join(' e ')} (${grupo}) folgam juntos` });
      for (const [f, lista] of Object.entries(porFuncao)) if (f && lista.every((p) => of(p).has(d))) out.push({ tipo: 'aviso', data: d, texto: `${DIAS[dow(d)]} ${ddmm(d)}: ninguém de ${f} trabalhando` });
      const h = un.horario && un.horario[dow(d)], abre = toMin(h && h.abre), fecha = toMin(h && h.fecha);
      const trab = pessoas.filter((p) => !of(p).has(d) && !Number.isNaN(toMin(horarioDo(p, dow(d)).entrada))).map((p) => horarioDo(p, dow(d)));
      if (trab.length && !Number.isNaN(abre) && !trab.some((h) => toMin(h.entrada) <= abre)) out.push({ tipo: 'aviso', data: d, texto: `${DIAS[dow(d)]} ${ddmm(d)}: ninguém chega até a abertura (${h.abre})` });
      if (trab.length && !Number.isNaN(fecha) && !trab.some((h) => { const e = toMin(h.entrada), s = toMin(h.saida); return (s <= e ? s + 1440 : s) >= (fecha <= abre ? fecha + 1440 : fecha); })) out.push({ tipo: 'aviso', data: d, texto: `${DIAS[dow(d)]} ${ddmm(d)}: ninguém fica até o fechamento (${h.fecha})` });
    }
  }
  for (const p of pessoas) {
    if (!horasDia(p, un)) { out.push({ tipo: 'aviso', pessoa: p.id, texto: `${p.nome}: sem horário de entrada e saída` }); continue; }
    for (let d = 0; d < 7; d++) { const hd = horasDia(p, un, d); if (hd > 600 && !(un.horario && un.horario[d] && un.horario[d].fechado)) out.push({ tipo: 'erro', pessoa: p.id, texto: `${p.nome}: ${fmtMin(hd)} na ${DIAS[d]} (máximo 10h por dia)` }); }
    if (un.compensacao === 'mes') {
      const m = horasMes(un, mk, p, folgas && folgas[p.id]), dif = m.minutos - m.meta;
      if (Math.abs(dif) > 120) out.push({ tipo: 'aviso', pessoa: p.id, horas: true, texto: `${p.nome}: ${fmtMin(m.minutos)} no mês (jornada ${fmtMin(m.meta)}) — ${dif > 0 ? `${fmtMin(dif)} a mais vão para o banco de horas` : `faltam ${fmtMin(-dif)} (banco de horas)`}` });
      continue;
    }
    const sems = horasSemanas(un, mk, p, folgas && folgas[p.id]);
    const mais = sems.filter((x) => x.minutos > x.meta), menos = sems.filter((x) => x.minutos < x.meta);
    if (mais.length) out.push({ tipo: 'erro', pessoa: p.id, horas: true, texto: `${p.nome}: passa da jornada em ${mais.length} semana${mais.length > 1 ? 's' : ''} (${mais.map((x) => `${ddmm(x.seg)} +${fmtMin(x.minutos - x.meta)}`).join(', ')})` });
    if (menos.length) out.push({ tipo: 'aviso', pessoa: p.id, horas: true, texto: `${p.nome}: abaixo da jornada em ${menos.length} semana${menos.length > 1 ? 's' : ''} (${menos.map((x) => `${ddmm(x.seg)} −${fmtMin(x.meta - x.minutos)}`).join(', ')})` });
  }
  return out;
}

/** Texto para mandar no WhatsApp: folgas de cada dia do mês. */
export function textoWhatsapp(un, mk, folgas) {
  const pessoas = ativos(un), nome = (id) => (pessoas.find((p) => p.id === id) || {}).nome || '';
  const linhas = [`*Escala 5x2 — ${un.nome || ''} — ${mk.slice(5, 7)}/${mk.slice(0, 4)}*`];
  for (const sem of semanasDoMes(mk)) {
    const ds = sem.filter((d) => d.slice(0, 7) === mk);
    if (!ds.length) continue;
    linhas.push('', `_Semana ${ddmm(sem[0])} a ${ddmm(sem[6])}_`);
    for (const d of ds) {
      if (fechadoNoDia(un, d)) { linhas.push(`${DIAS[dow(d)]} ${ddmm(d)}: fechado`); continue; }
      const f = pessoas.filter((p) => ((folgas && folgas[p.id]) || []).includes(d)).map((p) => nome(p.id));
      linhas.push(`${DIAS[dow(d)]} ${ddmm(d)}: folga ${f.length ? f.join(', ') : '—'}`);
    }
  }
  linhas.push('', '*Horário*');
  for (const p of pessoas) {
    const ex = Object.entries(p.horarios || {}).filter(([, h]) => h && h.entrada && h.saida).map(([d, h]) => `${DIAS[d]} ${h.entrada} às ${h.saida}`);
    linhas.push(`${p.nome}${p.funcao ? ` (${p.funcao})` : ''}: ${p.entrada || '?'} às ${p.saida || '?'}${ex.length ? ` (${ex.join('; ')})` : ''}`);
  }
  return linhas.join('\n');
}

/** Planilha da escala (CSV com ";" — abre no Excel em português): uma linha por pessoa, um dia por coluna
 *  (F = folga, Fe = fechado, senão o horário do dia), horas de cada semana e do mês. */
export function planilha(un, mk, folgas) {
  const pessoas = ativos(un), dias = diasDoMes(mk), semanas = semanasDoMes(mk);
  const cel = (v) => { const t = String(v == null ? '' : v); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const linhas = [[`Escala 5x2 — ${un.nome || ''} — ${mk.slice(5, 7)}/${mk.slice(0, 4)}`], [],
    ['Nome', 'Função', 'Par/grupo', ...dias.map((d) => `${ddmm(d)} ${DIAS[dow(d)]}`), ...semanas.map((s) => `Semana ${ddmm(s[0])}`), 'Mês']];
  for (const p of pessoas) {
    const set = new Set((folgas && folgas[p.id]) || []);
    linhas.push([p.nome, p.funcao || '', p.grupo || '',
      ...dias.map((d) => { if (fechadoNoDia(un, d)) return 'Fe'; if (set.has(d)) return 'F'; const h = horarioDo(p, dow(d)); return h.entrada && h.saida ? `${h.entrada}-${h.saida}` : ''; }),
      ...horasSemanas(un, mk, p, folgas && folgas[p.id]).map((s) => fmtMin(s.minutos)), fmtMin(horasMes(un, mk, p, folgas && folgas[p.id]).minutos)]);
  }
  linhas.push([], ['Trabalhando no dia', '', '', ...dias.map((d) => (fechadoNoDia(un, d) ? '' : pessoas.filter((p) => !((folgas && folgas[p.id]) || []).includes(d)).length))]);
  return linhas.map((l) => l.map(cel).join(';')).join('\r\n');
}
