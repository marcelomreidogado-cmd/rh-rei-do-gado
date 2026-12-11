// Regras de negocio puras (sem DOM / sem Firebase) - testadas em tests/calc.test.js
export const VT_DIARIO = 11.8;

export const STORES = [
  { id: 'bingen', nome: 'Bingen', cod: '00001', cnpj: '39.305.061/0001-00', empresa: 'AIM CASA DE CARNES BINGEN LTDA' },
  { id: 'correas', nome: 'Correas', cod: '00002', cnpj: '36.148.327/0001-52', empresa: 'AIM CASA DE CARNES CORREAS LTDA' },
  { id: 'coronel', nome: 'Coronel', cod: '00003', cnpj: '33.148.048/0001-09', empresa: 'AIM CASA DE CARNES LTDA' },
];
export const storeById = (id) => STORES.find((s) => s.id === id);

export const CATEGORIAS = { atendimento: 'Atendimento', manipulacao: 'Manipulação', hibrido: 'Híbrido (atendimento e manipulação)', nenhum: 'Não trabalha domingo' };
export const HIBRIDO = 'hibrido';
/** Funcoes que a pessoa pode fazer no dia (hibrido = atendimento ou manipulacao). */
export const funcoesDe = (e) => (!e ? [] : e.categoria === HIBRIDO ? ['atendimento', 'manipulacao'] : [e.categoria]);
/**
 * Distribui as pessoas de um dia entre as funcoes: quem so faz uma funcao fica nela; o hibrido vai para a funcao
 * em que estiver faltando mais gente (empate: a primeira da lista dele).
 * minimos: {funcao: n}; pessoas: [{id, funcoes:[...]}]. Retorna { papel:{id:funcao}, tem:{funcao:n}, falta:{funcao:n} }.
 */
export function alocar(minimos, pessoas) {
  const tem = {}, papel = {};
  for (const f of Object.keys(minimos || {})) tem[f] = 0;
  const fixos = pessoas.filter((p) => p.funcoes.length === 1), flex = pessoas.filter((p) => p.funcoes.length > 1);
  for (const p of fixos) { papel[p.id] = p.funcoes[0]; tem[p.funcoes[0]] = (tem[p.funcoes[0]] || 0) + 1; }
  for (const p of flex) {
    const f = [...p.funcoes].sort((a, b) => (((minimos || {})[b] || 0) - (tem[b] || 0)) - (((minimos || {})[a] || 0) - (tem[a] || 0)))[0];
    papel[p.id] = f; tem[f] = (tem[f] || 0) + 1;
  }
  const falta = {};
  for (const [f, n] of Object.entries(minimos || {})) falta[f] = Math.max(0, n - (tem[f] || 0));
  return { papel, tem, falta };
}

// Onde a pessoa trabalha de verdade (pode ser diferente da loja do registro/imposto, usada na folha).
export const ADM = 'adm';
export const WORK_PLACES = [...STORES.map((s) => ({ id: s.id, nome: s.nome })), { id: ADM, nome: 'Administrativo (seg. a sex.)' }];
const FUNCAO_ADM = /financ|administ|escrit|contab|\bRH\b|recursos humanos/i;
/** Loja onde trabalha: o que foi cadastrado; se vazio, administrativo pela função ou a loja do registro. */
export const workStore = (e) => (e ? e.lojaTrabalho || (FUNCAO_ADM.test(e.funcao || '') ? ADM : e.loja) : null);
export const workPlaceName = (id) => WORK_PLACES.find((w) => w.id === id)?.nome || '';
/** Entra na escala de domingo? (ativo, trabalha em loja e tem funcao de atendimento/manipulacao) */
export const inEscala = (e) => !!e && e.ativo !== false && workStore(e) !== ADM && ['atendimento', 'manipulacao', HIBRIDO].includes(e.categoria);

// Campos que se repetem para os meses seguintes quando alterados
export const RECURRING = ['salario', 'premio', 'adiantamento', 'assiduidade', 'aluguelMoto'];

// ---------- motoboy ----------
export const ehMotoboy = (emp) => !!emp && emp.motoboy === true;
/** Adicional de periculosidade do motoboy (CLT art. 193, §4º): % (padrao 30) sobre o salario base. */
export function periculosidade(emp, entry = {}) {
  if (!ehMotoboy(emp)) return 0;
  const base = num(emp.salarioBase) || num(entry.salario);
  return round2(base * (emp.periculosidadePct ?? 30) / 100);
}

// ---------- numeros ----------
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Aceita 1234.5, "1.234,56", "1234,56", "R$ 47,97", "" -> number */
export function num(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v).replace(/R\$/g, '').replace(/\s/g, '');
  if (!s || s === '-') return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.945 / 1.234.567 = milhar (padrao BR)
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}
export const brl = (n, dash = true) => {
  const v = round2(num(n));
  if (!v && dash) return '';
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/** Valor em dinheiro para mostrar: R$ 1.234,56 (vazio quando zero). */
export const money = (n) => { const b = brl(n); return b ? `R$ ${b}` : ''; };
export const passagem = (dias, vt = VT_DIARIO) => round2(Math.max(0, Math.floor(num(dias))) * num(vt));

// ---------- datas / meses ----------
export const pad = (n) => String(n).padStart(2, '0');
export const monthKey = (y, m) => `${y}-${pad(m)}`;
export const parseMonth = (k) => { const [y, m] = k.split('-').map(Number); return { y, m }; };
export function addMonths(k, n) {
  const { y, m } = parseMonth(k);
  const t = y * 12 + (m - 1) + n;
  return monthKey(Math.floor(t / 12), (t % 12) + 1);
}
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const monthLabel = (k) => { const { y, m } = parseMonth(k); return `${MESES[m - 1]}/${y}`; };
export const daysInMonth = (k) => { const { y, m } = parseMonth(k); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const monthStart = (k) => `${k}-01`;
export const monthEnd = (k) => `${k}-${pad(daysInMonth(k))}`;
export const isoAddDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const isoDiffDays = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
export const fmtDM = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
export const fmtDMY = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
export function parseDateBR(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
}
export function sundaysOf(k) {
  const out = [];
  for (let d = 1; d <= daysInMonth(k); d++) {
    const iso = `${k}-${pad(d)}`;
    if (new Date(iso + 'T00:00:00Z').getUTCDay() === 0) out.push(iso);
  }
  return out;
}

// ---------- afastamentos (falta / atestado / licenca / inss) ----------
// leave: { type:'falta', dates:[iso...] } | { type:'atestado'|'licenca'|'inss', start:iso|null, end:iso|null }
export const LEAVE_LABEL = { falta: 'Falta', atestado: 'Atestado', licenca: 'Licença', inss: 'INSS' };

/** Fim de um atestado a partir do inicio + quantidade de dias corridos (inclui o dia inicial). */
export const endFromDays = (start, dias) => isoAddDays(start, Math.max(1, Math.floor(num(dias))) - 1);
export const daysFromRange = (start, end) => isoDiffDays(start, end) + 1;

/** Dias (iso) do afastamento que caem dentro do mes. Inicio/fim nulos = em aberto. */
export function leaveDaysInMonth(leave, mk) {
  const ms = monthStart(mk), me = monthEnd(mk);
  if (leave.type === 'falta') return (leave.dates || []).filter((d) => d >= ms && d <= me).sort();
  const s = leave.start && leave.start > ms ? leave.start : ms;
  const e = leave.end && leave.end < me ? leave.end : me;
  if (s > e) return [];
  const out = [];
  for (let d = s; d <= e; d = isoAddDays(d, 1)) out.push(d);
  return out;
}
export const leavesOf = (leaves, empId, mk, types) =>
  leaves.filter((l) => l.empId === empId && (!types || types.includes(l.type)) && leaveDaysInMonth(l, mk).length > 0);

/** Datas seguidas viram faixa: [18,19,20,25] -> "18/10 a 20/10, 25/10". */
export function faixasDatas(days) {
  const ds = [...new Set(days)].sort(), out = [];
  for (let i = 0; i < ds.length; i++) {
    let j = i; while (j + 1 < ds.length && isoAddDays(ds[j], 1) === ds[j + 1]) j++;
    out.push(j > i ? `${fmtDM(ds[i])} a ${fmtDM(ds[j])}` : fmtDM(ds[i])); i = j;
  }
  return out.join(', ');
}
export function formatLeave(leave, mk) {
  const days = leaveDaysInMonth(leave, mk);
  if (!days.length) return '';
  if (leave.type === 'falta') return faixasDatas(days);
  const open = !leave.end;
  const tag = leave.type === 'atestado' ? '' : `${LEAVE_LABEL[leave.type]} `;
  const from = leave.start ? fmtDM(days[0]) : null;
  if (leave.start && leave.start >= monthStart(mk) && leave.end && leave.end <= monthEnd(mk)) {
    const n = daysFromRange(leave.start, leave.end);
    return n === 1 ? `${tag}${fmtDM(leave.start)}` : `${tag}${fmtDM(leave.start)} a ${fmtDM(leave.end)} (${n}d)`;
  }
  if (open) return `${tag}${from ? 'desde ' + fmtDM(leave.start) : '(informar início)'}`.trim();
  const cont = leave.start && leave.start < monthStart(mk) ? ' (cont.)' : '';
  const a = fmtDM(days[0]), b = fmtDM(days[days.length - 1]);
  return `${tag}${a === b ? a : a + ' a ' + b}${cont}`;
}
export function leaveText(leaves, empId, mk, kind) {
  const types = kind === 'falta' ? ['falta'] : ['atestado', 'licenca', 'inss'];
  return leavesOf(leaves, empId, mk, types).map((l) => formatLeave(l, mk)).filter(Boolean).join(' | ');
}

/** Assiduidade paga no mes: perde-se com qualquer falta/atestado/licenca/INSS no mes (a menos que haja ajuste manual). */
export function assiduidadeEfetiva(entry, leaves, mk) {
  if (entry.assiduidadeManual) return num(entry.assiduidade);
  const has = leavesOf(leaves, entry.empId, mk).length > 0;
  const hasLegacy = !!(entry.faltaTxt || entry.atestadoTxt);
  return has || hasLegacy ? 0 : num(entry.assiduidade);
}

// ---------- lancamento do mes ----------
export const emptyEntry = (month, empId, salario = 0) => ({
  month, empId, salario, consumo: 0, horaExtra: 0, feriado: 0, assiduidade: 0, adiantamento: 0, vale: 0, vales: [], premio: 0, aluguelMoto: 0,
  descAdic: 0, descAdicNota: '', dias: 0, vt: VT_DIARIO, faltaTxt: '', atestadoTxt: '', obs: '', excluded: false,
});

/** Novo mes herda SOMENTE campos recorrentes do mes anterior; o resto zera. */
export function carryOver(prev, month, empId, fallbackSalario = 0) {
  const e = emptyEntry(month, empId, fallbackSalario);
  if (!prev) return e;
  for (const f of RECURRING) e[f] = prev[f] ?? e[f];
  if (prev.assiduidadeManual) e.assiduidadeManual = false;
  return e;
}

export const entryId = (month, empId) => `${month}_${empId}`;

// ---------- vales (cada vale tem dia e valor; nao passa para o mes seguinte) ----------
/** Limpa a lista de vales: so os que tem data e valor, em ordem de data. */
export const normVales = (vales) => (vales || []).map((v) => ({ data: String(v.data || ''), valor: round2(num(v.valor)) }))
  .filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v.data) && v.valor > 0).sort((a, b) => a.data.localeCompare(b.data));
export const valeTotal = (vales) => round2(normVales(vales).reduce((s, v) => s + v.valor, 0));
const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** Texto do vale para o e-mail: "R$ 50,00 (05/10)" ou "R$ 150,00 (05/10 R$ 50,00; 12/10 R$ 100,00)". */
export function valeTexto(entry) {
  const vs = normVales(entry?.vales);
  if (!vs.length) return money(entry?.vale);
  const tot = money(valeTotal(vs));
  return vs.length === 1 ? `${tot} (${dm(vs[0].data)})` : `${tot} (${vs.map((v) => `${dm(v.data)} ${money(v.valor)}`).join('; ')})`;
}

/** Funcionario deve aparecer no mes? (ativo e ja admitido/entrou; nao desligado antes do mes) */
export function activeInMonth(emp, mk) {
  if (emp.ativo === false && !emp.demissao) return false;
  const start = emp.entrada || emp.admissao;
  if (start && start > monthEnd(mk)) return false;
  if (emp.demissao && emp.demissao < monthStart(mk)) return false;
  return true;
}

/**
 * Propagacao: uma alteracao de campo recorrente no mes M vale para todos os meses seguintes
 * ja existentes e ainda ABERTOS. Devolve os ids a atualizar.
 */
export function propagationTargets(entries, empId, fromMonth, closedMonths = new Set()) {
  return entries
    .filter((e) => e.empId === empId && e.month > fromMonth && !closedMonths.has(e.month) && !e.excluded)
    .map((e) => e.id || entryId(e.month, e.empId));
}

/** Totais para a linha de conferencia */
export function rowView(entry, leaves, mk, vtDefault = VT_DIARIO) {
  const vt = entry.vt ?? vtDefault;
  return {
    assiduidade: assiduidadeEfetiva(entry, leaves, mk),
    passagem: passagem(entry.dias, vt),
    faltas: entry.faltaTxt ? entry.faltaTxt : leaveText(leaves, entry.empId, mk, 'falta'),
    atestado: entry.atestadoTxt ? entry.atestadoTxt : leaveText(leaves, entry.empId, mk, 'atestado'),
  };
}

// ---------- telefone / CPF ----------
export function normalizePhone(raw, dddPadrao = '24') {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (!d) return { ok: false, digits: '', wa: '', display: '' };
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  d = d.replace(/^0+/, '');
  if (d.length === 8 || d.length === 9) d = dddPadrao + d;
  if (d.length === 10 && /^[6-9]/.test(d[2])) d = d.slice(0, 2) + '9' + d.slice(2); // celular sem o 9
  const ok = d.length === 11 || d.length === 10;
  const display = d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : raw;
  return { ok, digits: d, wa: ok ? '55' + d : '', display };
}
export function cpfDigits(raw) {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 10) d = d.padStart(11, '0');
  return d;
}
export function cpfValid(raw) {
  const d = cpfDigits(raw);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const calc = (n) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === +d[9] && calc(10) === +d[10];
}
export const cpfFmt = (raw) => { const d = cpfDigits(raw); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : String(raw ?? ''); };

// ---------- nomes (casamento com contracheque) ----------
export const normName = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
export function lev(a, b) {
  const p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = p[0]; p[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = p[j];
      p[j] = Math.min(p[j] + 1, p[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return p[b.length];
}
const PART = new Set(['DA', 'DE', 'DO', 'DAS', 'DOS', 'E']);
/** 0..1: quanto os nomes se parecem (tolerante a erros de OCR e grafias diferentes) */
export function nameScore(a, b) {
  const ta = normName(a).split(' ').filter((t) => t && !PART.has(t));
  const tb = normName(b).split(' ').filter((t) => t && !PART.has(t));
  if (!ta.length || !tb.length) return 0;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  let sum = 0;
  for (const t of short) {
    let best = 0;
    for (const u of long) best = Math.max(best, 1 - lev(t, u) / Math.max(t.length, u.length));
    sum += best;
  }
  return sum / short.length;
}
export function bestEmployeeMatch(name, employees, storeId) {
  const scored = employees.map((e) => ({ emp: e, score: nameScore(name, e.nome) + (storeId && e.loja === storeId ? 0.05 : 0) }));
  scored.sort((x, y) => y.score - x.score);
  return scored[0] && scored[0].score >= 0.8 ? scored[0] : null;
}

// ---------- escala de domingo ----------
export const DEFAULT_REQUIRED = { bingen: { atendimento: 1, manipulacao: 1 }, correas: { atendimento: 1, manipulacao: 1 }, coronel: { atendimento: 1, manipulacao: 1 } };

const reqOf = (required, storeId) => ({ atendimento: 0, manipulacao: 0, ...((required && required[storeId]) || {}) });
/** Quem trabalha numa loja no domingo, separado por funcao (hibrido entra onde falta). */
export function papeisDoDia(assign, storeId, emps, required) {
  const ids = (assign && assign[storeId]) || [];
  const pessoas = ids.map((id) => emps.find((x) => x.id === id)).filter(Boolean).map((e) => ({ id: e.id, funcoes: funcoesDe(e).filter((f) => ['atendimento', 'manipulacao'].includes(f)) })).filter((p) => p.funcoes.length);
  const r = alocar(reqOf(required, storeId), pessoas);
  const out = { atendimento: [], manipulacao: [] };
  for (const id of ids) if (r.papel[id]) out[r.papel[id]].push(id);
  return { ...out, tem: r.tem, falta: r.falta };
}
export function countAssigned(assign, storeId, emps, required) {
  const p = papeisDoDia(assign, storeId, emps, required);
  return { atendimento: p.tem.atendimento || 0, manipulacao: p.tem.manipulacao || 0 };
}
/** Situacao de uma loja num domingo: faltam / sobram por categoria */
export function checkDay(assign, storeId, emps, required) {
  const req = reqOf(required, storeId);
  const p = papeisDoDia(assign, storeId, emps, required);
  return ['atendimento', 'manipulacao'].map((cat) => { const tem = p.tem[cat] || 0; return { cat, tem, precisa: req[cat] || 0, falta: Math.max(0, (req[cat] || 0) - tem), sobra: Math.max(0, tem - (req[cat] || 0)) }; });
}

/**
 * Escala de domingo — regra da empresa: TODO MUNDO trabalha todo domingo na sua loja, exceto 1 FOLGA por mes.
 * 1) distribui a folga de cada funcionario num domingo diferente dos colegas da mesma loja/funcao (quando da);
 * 2) se a folga deixa a loja abaixo do minimo (required = minimo por domingo), chama alguem de OUTRA loja
 *    que esteja com sobra naquele domingo para cobrir.
 * unavailable(empId, iso) -> motivo (ferias/atestado...) quando nao pode trabalhar.
 * Retorna { assignments: {dia: {loja: [ids que trabalham]}}, folgas: {dia: [ids]}, covers: {dia: {id: lojaOrigem}}, shortages }.
 */
export function suggestSchedule({ sundays, employees, required, unavailable = () => false, offset = 0 }) {
  const staff = employees.filter(inEscala).sort((a, b) => a.nome.localeCompare(b.nome));
  const folgas = Object.fromEntries(sundays.map((d) => [d, []]));
  const folgaDe = {};
  // 1) folgas
  // lojas com menos gente primeiro: as folgas delas precisam de cobertura, entao as lojas maiores evitam folgar nesses dias
  const lojas = [...STORES].sort((a, b) => staff.filter((e) => workStore(e) === a.id).length - staff.filter((e) => workStore(e) === b.id).length);
  const who = (id) => staff.find((x) => x.id === id);
  for (const s of lojas) {
    const team = staff.filter((e) => workStore(e) === s.id);
    team.forEach((e, i) => {
      const cands = sundays.map((d, k) => ({ d, k })).filter(({ d }) => !unavailable(e.id, d));
      if (!cands.length) return; // afastado o mes todo
      const score = ({ d, k }) => {
        const f = folgas[d].map(who);
        const junto = (o) => funcoesDe(o).some((c) => funcoesDe(e).includes(c)); // faz alguma funcao em comum
        const same = f.filter((o) => workStore(o) === s.id && junto(o)).length; // colega da mesma loja e funcao
        const sameCat = f.filter(junto).length; // mesma funcao em qualquer loja (tira quem poderia cobrir)
        const store = f.filter((o) => workStore(o) === s.id).length;
        const rot = (k - (i + offset) % sundays.length + sundays.length) % sundays.length; // gira a semana da folga a cada mes
        // quanto a loja fica abaixo do minimo nesse domingo se ele folgar (o hibrido conta onde faltar)
        const sobra = team.filter((o) => o.id !== e.id && !folgas[d].includes(o.id) && !unavailable(o.id, d)).map((o) => o.id);
        const deficit = Object.values(papeisDoDia({ [s.id]: sobra }, s.id, staff, required).falta).reduce((a, n) => a + n, 0);
        return deficit * 100000 + same * 10000 + sameCat * 1000 + store * 100 + f.length * 10 + rot;
      };
      const best = cands.sort((x, y) => score(x) - score(y))[0];
      folgas[best.d].push(e.id); folgaDe[e.id] = best.d;
    });
  }
  // 2) quem trabalha + cobertura
  const assignments = {}, covers = {}, shortages = [], nCover = {};
  for (const d of sundays) {
    const day = {}; covers[d] = {};
    for (const s of STORES) day[s.id] = staff.filter((e) => workStore(e) === s.id && folgaDe[e.id] !== d && !unavailable(e.id, d)).map((e) => e.id);
    const who2 = (id) => staff.find((e) => e.id === id);
    const faltaEm = (sid, c, dia = day) => papeisDoDia(dia, sid, staff, required).falta[c] || 0;
    const somaFalta = (sid, dia = day) => faltaEm(sid, 'atendimento', dia) + faltaEm(sid, 'manipulacao', dia);
    for (const s of STORES) for (const c of ['atendimento', 'manipulacao']) {
      while (faltaEm(s.id, c) > 0) {
        // doador: alguem de outra loja que faz essa funcao (ou hibrido) e cuja loja nao fica com falta a mais sem ele
        const pool = [];
        for (const o of STORES) {
          if (o.id === s.id) continue;
          for (const id of day[o.id]) {
            if (covers[d][id] || !funcoesDe(who2(id)).includes(c)) continue;
            const teste = { ...day, [o.id]: day[o.id].filter((x) => x !== id) };
            if (somaFalta(o.id, teste) <= somaFalta(o.id)) pool.push({ id, from: o.id, hib: who2(id).categoria === HIBRIDO ? 1 : 0 });
          }
        }
        if (!pool.length) break;
        pool.sort((x, y) => (nCover[x.id] || 0) - (nCover[y.id] || 0) || x.hib - y.hib || x.id.localeCompare(y.id));
        const p = pool[0];
        day[p.from] = day[p.from].filter((id) => id !== p.id); day[s.id].push(p.id);
        covers[d][p.id] = p.from; nCover[p.id] = (nCover[p.id] || 0) + 1;
      }
      const falta = faltaEm(s.id, c);
      if (falta > 0) shortages.push({ date: d, store: s.id, cat: c, falta });
    }
    assignments[d] = day;
  }
  return { assignments, folgas, covers, shortages };
}

/** Quem folga no dia (derivado do que esta lancado): equipe da loja que nao esta escalada em lugar nenhum e nao esta afastada. */
export function folgasDoDia(assign, storeId, employees, unavailable = () => false, d) {
  const busy = new Set(Object.values(assign || {}).flat());
  return employees.filter((e) => inEscala(e) && workStore(e) === storeId && !busy.has(e.id) && !unavailable(e.id, d)).map((e) => e.id);
}

// ---------- ferias (CLT) ----------
// Periodo aquisitivo: 12 meses a partir da admissao. "Vencimento" = ultimo dia do aquisitivo.
// Periodo concessivo: 12 meses depois do vencimento. "Conceder ate" (igual ao relatorio da contabilidade)
// = fim do concessivo - 32 dias: ultimo dia para INICIAR 30 dias de ferias sem cair em dobro.
export const addYearsIso = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y + n, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) dt.setUTCDate(0); // 29/02 -> 28/02
  return dt.toISOString().slice(0, 10);
};
/** Vencimento do 1o periodo aquisitivo a partir da admissao. */
export const primeiroVencFerias = (admissao) => (admissao ? isoAddDays(addYearsIso(admissao, 1), -1) : null);
export const concederAte = (venc) => isoAddDays(addYearsIso(venc, 1), -32);
export const limiteConcessivo = (venc) => addYearsIso(venc, 1);
export const inicioAquisitivo = (venc) => isoAddDays(addYearsIso(venc, -1), 1);
export const FERIAS_DIAS = 30, FERIAS_ABONO = 10;

/** Dias ja usados (gozo + abono) de um periodo, pelos registros de ferias do funcionario. */
export function feriasUsadas(registros, venc) {
  return (registros || []).filter((r) => r.venc === venc).reduce((s, r) => s + Math.max(0, Math.floor(num(r.dias))) + (r.abono ? FERIAS_ABONO : 0), 0);
}
/** Vencimento do periodo mais antigo ainda em aberto. */
export function vencAberto(emp) {
  let v = emp.feriasVenc || primeiroVencFerias(emp.admissao || emp.entrada);
  if (!v) return null;
  for (let i = 0; i < 60 && feriasUsadas(emp.ferias, v) >= FERIAS_DIAS; i++) v = addYearsIso(v, 1);
  return v;
}
/** Fim das ferias (inclui o dia inicial). */
export const fimFerias = (r) => isoAddDays(r.inicio, Math.max(1, Math.floor(num(r.dias))) - 1);

/**
 * Situacao das ferias de um funcionario numa data (hoje).
 * nivel: dobro (prazo estourado) | urgente (menos de 60 dias para o prazo) | vencida (pode tirar) | aquisicao | sem_dados
 */
export function feriasStatus(emp, hoje) {
  const venc = vencAberto(emp);
  if (!venc) return { nivel: 'sem_dados', texto: 'Sem data de admissão' };
  const ate = concederAte(venc), lim = limiteConcessivo(venc), ini = inicioAquisitivo(venc);
  const usados = feriasUsadas(emp.ferias, venc), saldo = FERIAS_DIAS - usados;
  let vencidos = 0;
  for (let v = venc; v < hoje && vencidos < 20; v = addYearsIso(v, 1)) vencidos++;
  const avos = hoje <= ini ? 0 : Math.min(12, Math.floor(monthsBetween(ini, isoAddDays(hoje, 1))));
  const diasPrazo = isoDiffDays(hoje, ate);
  let nivel, texto;
  if (hoje > ate) { nivel = 'dobro'; texto = hoje > lim ? 'Prazo estourado — férias em dobro' : `Passou do prazo para iniciar (${fmtDMY(ate)}) — risco de pagar em dobro`; }
  else if (hoje > venc && diasPrazo <= 60) { nivel = 'urgente'; texto = `Marcar férias até ${fmtDMY(ate)} (${diasPrazo} dias)`; }
  else if (hoje > venc) { nivel = 'vencida'; texto = `Pode tirar férias — prazo para iniciar até ${fmtDMY(ate)}`; }
  else { nivel = 'aquisicao'; texto = `Em aquisição: ${avos}/12 avos — vence em ${fmtDMY(venc)}`; }
  if (vencidos > 1) texto += ` · ${vencidos} períodos vencidos`;
  return { nivel, texto, venc, concederAte: ate, limite: lim, inicioAquisitivo: ini, usados, saldo, vencidos, avos, diasPrazo };
}
function monthsBetween(a, b) { // meses completos de a ate b
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}
/** Ferias registradas que cobrem a data iso (para escala de domingo etc.). */
export const emFerias = (emp, iso) => (emp?.ferias || []).some((r) => r.inicio && r.inicio <= iso && fimFerias(r) >= iso);

/**
 * Leitura do relatorio "Previsao de Vencimento de Ferias" da contabilidade (texto do OCR).
 * Devolve [{nome, venc, concederAte}] — datas corrigidas usando a relacao venc <-> conceder ate.
 */
export function parseRelatorioFerias(text, { hoje = new Date().toISOString().slice(0, 10) } = {}) {
  const out = [];
  const toIso = (s) => {
    if ((s.match(/\d/g) || []).length < 5) return null;
    const d = s.replace(/O/g, '0').replace(/S/g, '5').replace(/[Il|]/g, '1').replace(/\D/g, '');
    if (d.length !== 8) return null;
    const iso = `${d.slice(4)}-${d.slice(2, 4)}-${d.slice(0, 2)}`;
    const t = new Date(iso + 'T00:00:00Z');
    return Number.isNaN(+t) || t.toISOString().slice(0, 10) !== iso ? null : iso;
  };
  const perto = (iso) => { if (!iso) return false; const d = isoDiffDays(hoje, iso); return d >= -800 && d <= 400; }; // vencimento em aberto: ate ~2 anos atras e no maximo ~1 ano a frente
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/[—–]/g, ' ');
    const D8 = '([\\dOSIl|][\\dOSIl|/]{5,9}[\\dOSIl|])'; // OCR troca 0->O, 5->S, 1->I/l
    const m = line.match(new RegExp(`^\\s*\\S{3,8}\\s+([A-ZÀ-Ú][A-ZÀ-Ú' ]{5,}?)\\s+[-\\s]*${D8}\\s+${D8}\\s+${D8}`));
    if (!m) continue;
    const nome = m[1].trim().replace(/\s+/g, ' ');
    if (/^(EMPRESA|DEPARTAMENTO|CODIGO|CÓDIGO|PREVIS)/.test(nome)) continue;
    const vRaw = toIso(m[3]), cRaw = toIso(m[4]);
    const vDeC = cRaw ? addYearsIso(isoAddDays(cRaw, 32), -1) : null;
    // o relatorio sempre tem "conceder ate" = vencimento + 1 ano - 32 dias; quando as duas leituras discordam,
    // vale a que o OCR leu sem trocar letras por numeros e que cai numa data plausivel
    const limpo = (t) => /^[\d/]+$/.test(t);
    let venc = null;
    if (vRaw && vDeC && vRaw === vDeC) venc = vRaw;
    else {
      const cands = [[vRaw, limpo(m[3])], [vDeC, limpo(m[4])]].filter(([v]) => perto(v));
      venc = (cands.find(([, l]) => l) || cands[0] || [null])[0];
    }
    if (!venc) continue;
    out.push({ nome, venc, concederAte: concederAte(venc) });
  }
  return out;
}

// ---------- escala 5x2 (EC 141/2026 — fim da 6x1) — SIMULACAO ----------
// Modelo usado no varejo: cada pessoa tem 2 folgas por semana (seg a dom). Dia em que a loja nao abre conta como
// folga para todos. A outra folga e um DIA FIXO da semana (previsivel para o funcionario) e, a cada 3 semanas,
// troca para o DOMINGO (comercio: folga no domingo pelo menos 1 vez a cada 3 semanas — Lei 10.101/2000, art. 6º).
// Dias marcados como "sem folga" (ex.: sabado) nunca recebem folga. Cada unidade e calculada sozinha:
// a sugestao NUNCA tira gente de uma unidade para cobrir outra.
export const DIAS_SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const DIAS_SEM_LONGO = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const weekday = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay(); // 0 = domingo
/** Semanas (segunda a domingo) que cobrem o mes inteiro: [[7 datas], ...] */
export function semanasDoMes(mk) {
  let d = monthStart(mk);
  d = isoAddDays(d, -((weekday(d) + 6) % 7));
  const out = [];
  while (d <= monthEnd(mk)) { out.push(Array.from({ length: 7 }, (_, i) => isoAddDays(d, i))); d = isoAddDays(d, 7); }
  return out;
}
/** Numero da semana corrida (continua entre meses) para o rodizio de domingo. */
export const semanaCorrida = (seg) => Math.floor(isoDiffDays('2024-01-01', seg) / 7); // 01/01/2024 foi segunda

/** Funcoes que a pessoa da 5x2 pode fazer (hibrido tem mais de uma). */
export const funcoesP = (p) => (p.funcoes && p.funcoes.length ? p.funcoes : [p.funcao]);
const minimosDia = (u, dow) => { const o = {}; for (const [f, arr] of Object.entries((u && u.minimos) || {})) o[f] = (arr || [])[dow] || 0; return o; };
const abreNo = (u, dow) => !!u && (u.abre || []).includes(dow);
/**
 * Unidades como ficam numa data: abertura extra (ex.: uma segunda que a loja abre) vira dia aberto, com o horario
 * informado e o minimo de pessoas da terca (ou o primeiro dia aberto). extras: {data: {ini, fim, obs}}.
 */
export function unidadesNoDia(unidades, d) {
  if (!Object.values(unidades).some((u) => u.extras && u.extras[d])) return unidades;
  const dow = weekday(d), out = {};
  for (const [id, u] of Object.entries(unidades)) {
    const x = u.extras && u.extras[d];
    if (!x) { out[id] = u; continue; }
    if (x.tipo === 'fechado') { out[id] = { ...u, abre: (u.abre || []).filter((w) => w !== dow) }; continue; }
    // v1.35.3: 'horario' = dia NORMAL com outro horario de funcionamento (ex.: 24/12 ate 16h) — nao e feriado: mesmos minimos
    if (x.tipo === 'horario') { const horario = { ...(u.horario || {}) }; if (x.ini && x.fim) horario[dow] = [x.ini, x.fim]; out[id] = { ...u, horario }; continue; }
    const ref = (u.abre || []).includes(2) ? 2 : (u.abre || [])[0] ?? dow;
    const minimos = {}; for (const [f, arr] of Object.entries(u.minimos || {})) { const a = [...(arr || [0, 0, 0, 0, 0, 0, 0])]; if (!(u.abre || []).includes(dow)) a[dow] = a[ref] || 0; if (x.minimos && x.minimos[f] != null && x.minimos[f] !== '') a[dow] = Math.max(0, Number(x.minimos[f]) || 0); minimos[f] = a; }
    const horario = { ...(u.horario || {}) }; if (x.ini && x.fim) horario[dow] = [x.ini, x.fim];
    out[id] = { ...u, abre: [...new Set([...(u.abre || []), dow])], minimos, horario };
  }
  return out;
}
/** Feriado com a loja FECHADA (v1.29): extras[d].tipo === 'fechado' — ninguem trabalha e o dia nao conta como folga. */
export const fechadoEm = (u, d) => !!(u && u.extras && u.extras[d] && u.extras[d].tipo === 'fechado');
export const abreEm = (u, d) => !!u && !fechadoEm(u, d) && (abreNo(u, weekday(d)) || !!(u.extras && u.extras[d]));
const somaFalta = (falta) => Object.values(falta).reduce((a, n) => a + n, 0);

/**
 * Um dia da rede inteira: quem esta presente em cada unidade (fora = de folga/afastado; cobre = {id: unidade} ja
 * decidido), e, se completar=true, chama gente de outra unidade para onde faltar (o doador so sai se a unidade dele
 * nao ficar com falta a mais; prefere quem cobriu menos vezes, depois quem nao e hibrido e quem esta sobrando mais).
 * Retorna { cobre:{id:unidade}, falta:{unidade:{funcao:n}}, total }.
 */
export function simulaDia({ pessoas, unidades, dow, fora, cobre: fixo = {}, completar = true, vezes = {}, pref = null }) {
  const cobre = { ...fixo };
  const ondeEsta = (p) => cobre[p.id] || p.unidade;
  const presentes = pessoas.filter((p) => !fora.has(p.id) && unidades[ondeEsta(p)] && abreNo(unidades[ondeEsta(p)], dow));
  const conta = (u, sem = null, com = null) => alocar(minimosDia(unidades[u], dow),
    [...presentes.filter((p) => ondeEsta(p) === u && p.id !== sem), ...(com ? [com] : [])].map((p) => ({ id: p.id, funcoes: funcoesP(p) }))).falta;
  const ids = Object.keys(unidades).filter((u) => abreNo(unidades[u], dow));
  // folga da funcao na rede no dia (quem faz - minimo somado): prefere mandar quem e da funcao com mais gente sobrando
  const sobraFuncao = (p) => Math.min(...funcoesP(p).map((f) => presentes.filter((o) => funcoesP(o).includes(f)).length - ids.reduce((a, u) => a + (minimosDia(unidades[u], dow)[f] || 0), 0)));
  if (completar) {
    for (let guarda = 0; guarda < 60; guarda++) {
      let mudou = false;
      for (const u of ids) for (const [f, n] of Object.entries(conta(u))) {
        if (!n) continue;
        const antes = {};
        // v1.28: tambem vale quem faz OUTRA funcao quando a loja tem hibrido: o hibrido passa para a funcao que falta
        // e quem chega faz a dele (ex.: Correas sem manipulador -> o hibrido manipula e vem um atendente)
        const faltaU = somaFalta(conta(u));
        const hibAqui = presentes.some((p) => ondeEsta(p) === u && funcoesP(p).length > 1); // o hibrido da loja muda de funcao
        const doadores = presentes.filter((p) => !cobre[p.id] && p.unidade !== u && p.podeCobrir !== false)
          .filter((p) => (conta(u, null, p)[f] || 0) < n && somaFalta(conta(u, null, p)) < faltaU)
          .filter((p) => { const o = ondeEsta(p); antes[o] = antes[o] ?? somaFalta(conta(o)); return somaFalta(conta(o, p.id)) <= antes[o]; })
          .sort((a, b) => (pref ? pref(b, u) - pref(a, u) : 0) || (hibAqui && funcoesP(a).includes(f)) - (hibAqui && funcoesP(b).includes(f)) || sobraFuncao(b) - sobraFuncao(a) || (vezes[a.id] || 0) - (vezes[b.id] || 0) || funcoesP(a).length - funcoesP(b).length || a.nome.localeCompare(b.nome));
        if (!doadores.length) continue;
        cobre[doadores[0].id] = u; mudou = true; break;
      }
      if (!mudou) break;
    }
  }
  const falta = {}; let total = 0;
  for (const u of ids) { falta[u] = conta(u); total += somaFalta(falta[u]); }
  return { cobre, falta, total };
}

/** Quem fica fora no planejamento: afastado em metade ou mais dos dias do periodo. */
const ausentes = (pessoas, weeks, unavailable) => {
  const dias = weeks.flat();
  return new Set(pessoas.filter((p) => dias.filter((d) => unavailable(p.id, d)).length * 2 >= dias.length).map((p) => p.id));
};

/**
 * Gera a escala 5x2 olhando a REDE inteira (todas as unidades juntas, com troca de loja no dia).
 * pessoas: [{id, nome, unidade, funcao, funcoes?}] (funcoes com 2+ itens = hibrido, cobre a funcao que faltar)
 * unidades: {id: {abre: [dias da semana 0..6], minimos: {funcao: [7 numeros, indice = dia da semana]}}}
 * semFolga: dias da semana que nunca recebem folga (ex.: [6] = sabado)
 * Cada pessoa: dia(s) fechado(s) da unidade + folga num dia que MUDA a cada semana; a cada 3 semanas a folga e o domingo.
 * O dia de cada semana e o grupo do domingo sao escolhidos para que, depois da cobertura entre lojas, falte o minimo de gente.
 * Retorna { folgas: {id: [datas]}, plano: {id: {fixo:[dias], grupoDomingo}}, faltas, avisos }.
 */
export function gerar5x2({ weeks, pessoas, unidades, semFolga = [6], domingo3 = true, unavailable = () => '' }) {
  const folgas = {}, plano = {}, avisos = [];
  const fora0 = ausentes(pessoas, weeks, unavailable);
  const foraDia = {}; for (let d = 0; d < 7; d++) foraDia[d] = new Set(fora0);
  const gruposDom = [new Set(fora0), new Set(fora0), new Set(fora0)];
  const rede = (dow, fora) => simulaDia({ pessoas, unidades, dow, fora }).total;
  const sobra = (u, dow, fora) => { // gente a mais na unidade no dia (desempate)
    const un = unidades[u]; if (!abreNo(un, dow)) return 0;
    // folga vai para o dia com MAIS sobra em relacao ao movimento (minimo): quem sobra reforca os dias mais cheios
    const min = Object.values(minimosDia(un, dow)).reduce((a, n) => a + n, 0);
    return (pessoas.filter((p) => p.unidade === u && !fora.has(p.id)).length - min) / Math.max(1, min);
  };
  // unidades com menos gente primeiro (as folgas delas dependem de cobertura); fixos antes dos hibridos
  const tam = (u) => pessoas.filter((p) => p.unidade === u).length;
  const ordem = pessoas.filter((p) => unidades[p.unidade]).sort((a, b) => tam(a.unidade) - tam(b.unidade) || a.unidade.localeCompare(b.unidade)
    || (funcoesP(a).length > 1) - (funcoesP(b).length > 1) || a.funcao.localeCompare(b.funcao) || a.nome.localeCompare(b.nome));
  const idx = {}, vistos = {};
  for (const p of ordem) { const k = p.unidade + '|' + (funcoesP(p).length > 1 ? '*' : p.funcao); idx[p.id] = vistos[k] = (vistos[k] ?? -1) + 1; }
  // v1.24: a folga da semana MUDA de dia a cada semana (antes era um dia fixo). Primeiro o grupo do domingo de cada
  // pessoa (a cada 3 semanas, como antes); depois, semana a semana, cada folga vai para o dia em que a rede continua
  // coberta, com mais sobra na loja, sem repetir o dia da semana anterior da pessoa.
  const info = {};
  for (const p of ordem) {
    const u = unidades[p.unidade];
    const abre = new Set(u.abre || [0, 1, 2, 3, 4, 5, 6]);
    const precisa = Math.max(0, 2 - (7 - abre.size)); // folgas alem dos dias fechados
    const cands = [2, 3, 4, 5, 6, 1].filter((d) => abre.has(d) && !semFolga.includes(d)); // ter..sab, seg por ultimo
    const usaRodizio = abre.has(0) && precisa > 0 && domingo3 && !semFolga.includes(0);
    let grupoDomingo = null;
    if (usaRodizio && cands.length && !fora0.has(p.id)) {
      const i = idx[p.id];
      const notaG = (g) => -rede(0, new Set([...gruposDom[g], p.id])) * 1000 - gruposDom[g].size * 10 - ((g - i + 30) % 3) * 0.01;
      grupoDomingo = [0, 1, 2].sort((a, b) => notaG(b) - notaG(a))[0];
      gruposDom[grupoDomingo].add(p.id);
    }
    info[p.id] = { precisa, cands, grupoDomingo, anterior: [] };
    folgas[p.id] = [];
    plano[p.id] = { fixo: [], grupoDomingo };
  }
  weeks.forEach((week, w) => {
    const foraSem = {}; for (let d = 0; d < 7; d++) foraSem[d] = new Set(fora0);
    const domOff = (p) => info[p.id].grupoDomingo !== null && (semanaCorrida(week[0]) + info[p.id].grupoDomingo) % 3 === 0;
    for (const p of ordem) if (domOff(p)) foraSem[0].add(p.id);
    // quem tem menos opcao escolhe primeiro; o rodizio da ordem muda a cada semana para ninguem ficar sempre com a sobra
    const vez = ordem.filter((p) => !fora0.has(p.id)).map((p, k) => ({ p, k })).sort((x, y) => info[x.p.id].cands.length - info[y.p.id].cands.length || ((x.k + w * 3) % ordem.length) - ((y.k + w * 3) % ordem.length)).map((x) => x.p);
    for (const p of vez) {
      const I = info[p.id], i = idx[p.id], dias = [];
      const quantas = domOff(p) ? I.precisa - 1 : I.precisa; // semana do domingo de folga: o domingo e a folga da semana
      if (domOff(p)) dias.push(0);
      for (let k = 0; k < quantas; k++) {
        const nota = (d) => {
          const fora = new Set([...foraSem[d], p.id]);
          return -rede(d, fora) * 1000 + sobra(p.unidade, d, fora) * 10
            + (dias.some((x) => Math.abs(x - d) === 1) ? 3 : 0) - (I.anterior.includes(d) ? 8 : 0)
            - ((I.cands.indexOf(d) - i - w + 70) % I.cands.length) * 0.01;
        };
        const d = I.cands.filter((x) => !dias.includes(x)).sort((a, b) => nota(b) - nota(a))[0];
        if (d === undefined) break;
        dias.push(d); foraSem[d].add(p.id);
      }
      if (!plano[p.id].fixo.length) plano[p.id].fixo = dias.filter((d) => d !== 0);
      I.anterior = dias.filter((d) => d !== 0).length ? dias.filter((d) => d !== 0) : I.anterior;
      for (const dow of dias) folgas[p.id].push(week[(dow + 6) % 7]);
    }
  });
  for (const id of Object.keys(folgas)) folgas[id].sort();
  // aviso: mesmo com troca de loja, algum domingo de rodizio fica sem gente
  for (const [uid, u] of Object.entries(unidades)) {
    if (!abreNo(u, 0) || !domingo3 || semFolga.includes(0)) continue;
    for (const f of Object.keys(u.minimos || {})) {
      const min0 = minimosDia(u, 0)[f]; if (!min0) continue;
      const n = pessoas.filter((p) => p.unidade === uid && funcoesP(p).length === 1 && p.funcao === f && !fora0.has(p.id)).length;
      if (n && gruposDom.some((g) => (simulaDia({ pessoas, unidades, dow: 0, fora: g }).falta[uid] || {})[f] > 0)) avisos.push({ unidade: uid, funcao: f, pessoas: n, minDomingo: min0 });
    }
  }
  aplicaExtras({ weeks, pessoas, unidades, folgas, semFolga, unavailable });
  const faltas = faltas5x2({ weeks, pessoas, unidades, folgas, unavailable });
  return { folgas, plano, faltas, avisos };
}

/**
 * Abertura extra (dia em que a loja normalmente fecha): trabalha so o minimo (quem fez menos extras primeiro); o resto
 * fica de folga como num dia fechado. Quem trabalhou ganha uma folga de compensacao na mesma semana, num dia em que a
 * rede continua coberta (se nao houver, a semana fica com 1 folga e a grade mostra o ⚠).
 */
export function aplicaExtras({ weeks, pessoas, unidades, folgas, semFolga, unavailable }) {
  const vezes = {};
  for (const week of weeks) for (const d of week) {
    for (const [uid, u] of Object.entries(unidades)) {
      if (!(u.extras && u.extras[d]) || u.extras[d].tipo === 'fechado' || abreNo(u, weekday(d))) continue;
      const ud = unidadesNoDia(unidades, d)[uid];
      const mins = minimosDia(ud, weekday(d));
      const disp = pessoas.filter((p) => p.unidade === uid && !unavailable(p.id, d) && !(folgas[p.id] || []).includes(d))
        .sort((a, b) => (vezes[a.id] || 0) - (vezes[b.id] || 0) || funcoesP(a).length - funcoesP(b).length || a.nome.localeCompare(b.nome));
      const trabalha = new Set(), tem = {};
      for (const [f, n] of Object.entries(mins)) for (const p of disp) {
        if ((tem[f] || 0) >= n) break;
        if (!trabalha.has(p.id) && funcoesP(p).length === 1 && p.funcao === f) { trabalha.add(p.id); tem[f] = (tem[f] || 0) + 1; }
      }
      for (const [f, n] of Object.entries(mins)) for (const p of disp) { // hibridos completam
        if ((tem[f] || 0) >= n) break;
        if (!trabalha.has(p.id) && funcoesP(p).includes(f)) { trabalha.add(p.id); tem[f] = (tem[f] || 0) + 1; }
      }
      for (const p of disp) {
        if (!trabalha.has(p.id)) { (folgas[p.id] = folgas[p.id] || []).push(d); continue; }
        vezes[p.id] = (vezes[p.id] || 0) + 1;
        // compensacao na mesma semana
        const cands = week.filter((x) => x !== d && x.slice(0, 7) === d.slice(0, 7) && !semFolga.includes(weekday(x)) && abreEm(u, x) && !(folgas[p.id] || []).includes(x) && !unavailable(p.id, x));
        const custo = (x) => simulaDia({ pessoas, unidades: unidadesNoDia(unidades, x), dow: weekday(x), fora: new Set([...pessoas.filter((o) => unavailable(o.id, x) || (folgas[o.id] || []).includes(x)).map((o) => o.id), p.id]) }).total;
        const melhor = cands.map((x) => ({ x, c: custo(x) })).sort((a, b) => a.c - b.c || a.x.localeCompare(b.x))[0];
        if (melhor && melhor.c === 0) folgas[p.id].push(melhor.x);
      }
    }
  }
  for (const id of Object.keys(folgas)) folgas[id] = [...new Set(folgas[id])].sort();
}

const foraNoDia = (pessoas, d, folgas, unavailable) => new Set(pessoas.filter((p) => unavailable(p.id, d) || (folgas[p.id] || []).includes(d)).map((p) => p.id));
const cobreNoDia = (cobre, d) => { const o = {}; for (const [id, m] of Object.entries(cobre || {})) if (m && m[d]) o[id] = m[d]; return o; };

/** Quem esta trabalhando numa unidade no dia (contando quem foi emprestado e quem veio cobrir), ja com a funcao do dia. */
export function contagem5x2({ pessoas, unidade, unidades = {}, d, folgas, cobre = {}, unavailable = () => '' }) {
  const presentes = pessoas.filter((p) => !unavailable(p.id, d) && !(folgas[p.id] || []).includes(d)
    && ((cobre[p.id] || {})[d] ? cobre[p.id][d] === unidade : p.unidade === unidade)).map((p) => ({ id: p.id, funcoes: funcoesP(p) }));
  return alocar(minimosDia(unidadesNoDia(unidades, d)[unidade], weekday(d)), presentes);
}

/** Quantos de uma funcao estao trabalhando numa unidade no dia (hibrido conta onde for alocado). */
export function naUnidade5x2({ funcao, ...a }) {
  return contagem5x2(a).tem[funcao] || 0;
}

/** Faltas de gente por unidade/funcao/dia (ja considera as coberturas entre unidades). */
export function faltas5x2({ weeks, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', inicio = '' }) {
  const out = [];
  for (const week of weeks) for (const d of week) {
    if (inicio && d < inicio) continue; // antes do inicio da 5x2 (v1.29)
    const r = simulaDia({ pessoas, unidades: unidadesNoDia(unidades, d), dow: weekday(d), fora: foraNoDia(pessoas, d, folgas, unavailable), cobre: cobreNoDia(cobre, d), completar: false });
    for (const [u, fs] of Object.entries(r.falta)) for (const [f, n] of Object.entries(fs)) if (n > 0) out.push({ date: d, unidade: u, funcao: f, falta: n });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.unidade.localeCompare(b.unidade));
}

/**
 * Cobertura entre unidades: onde faltar gente num dia, chama alguem que faca aquela funcao (ou hibrido) de outra
 * unidade que esteja trabalhando naquele dia e cuja unidade nao fique com falta a mais sem ele. Prefere quem cobriu
 * menos vezes no mes e, no empate, quem nao e hibrido. Coberturas ja lancadas (inicial) sao mantidas.
 * Retorna cobre: {pessoaId: {data: unidadeDestino}} (so para aquele dia — ninguem muda de unidade no cadastro).
 */
export function cobrir5x2({ weeks, pessoas, unidades, folgas, cobre: inicial = {}, unavailable = () => '' }) {
  const cobre = JSON.parse(JSON.stringify(inicial || {}));
  const vezes = {}; for (const [id, m] of Object.entries(cobre)) vezes[id] = Object.keys(m).length;
  for (const week of weeks) for (const d of week) {
    const r = simulaDia({ pessoas, unidades: unidadesNoDia(unidades, d), dow: weekday(d), fora: foraNoDia(pessoas, d, folgas, unavailable), cobre: cobreNoDia(cobre, d), vezes });
    for (const [id, u] of Object.entries(r.cobre)) if (!(cobre[id] || {})[d]) { (cobre[id] = cobre[id] || {})[d] = u; vezes[id] = (vezes[id] || 0) + 1; }
  }
  return cobre;
}

// ---------- carga horaria (5x2) ----------
const hm = (t) => { const m = /^(\d{1,2}):?(\d{2})?$/.exec(String(t || '').trim()); return m ? +m[1] + (+(m[2] || 0)) / 60 : null; };
/** Horas trabalhadas num turno: duracao menos o intervalo (CLT art. 71: >6h = intervalo informado; >4h = 15 min). */
export function horasTurno(ini, fim, intervaloMin = 60, lancheMin = 0) {
  const a = hm(ini), b = hm(fim); if (a === null || b === null) return 0;
  let dur = b - a; if (dur <= 0) dur += 24;
  if (dur > 6) dur -= ((intervaloMin || 0) + (lancheMin || 0)) / 60; else if (dur > 4) dur -= Math.max(15, lancheMin || 0) / 60;
  return Math.round(dur * 100) / 100;
}
/**
 * Minutos trabalhados num turno (a e b em horas decimais). Turno > 6h desconta o almoco (o lanche de 15 min e
 * DENTRO da jornada: conta como trabalhado, Sumula 118 TST); de 4h a 6h desconta a pausa legal de 15 min.
 */
export function minutosTurno(a, b, almoco = 60, lanche = 0) {
  let dur = Math.round((b - a) * 60); if (dur <= 0) dur += 24 * 60;
  if (dur > 360) dur -= (almoco || 0) + (lanche || 0); else if (dur > 240) dur -= Math.max(15, lanche || 0);
  return dur;
}
/** Jornada semanal usada na escala: a informada nos ajustes, ou 42h na transicao e 40h a partir de 16/12/2027. */
export const metaSemanal = (iso, informada) => (Number(informada) > 0 ? Number(informada) : iso < '2027-12-16' ? 42 : 40);
const hhmm = (h) => { const t = Math.round(h * 60); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

/**
 * Turnos de um dia de funcionamento (5x2). Se UMA pessoa cobre a loja do abrir ao fechar sem passar de maxDia horas
 * de trabalho, turno unico (todos no horario da loja). Se nao (ex.: shopping 10h-22h), turno de ABERTURA (abre a loja)
 * e de FECHAMENTO (fecha a loja), cada um com a jornada media do dia (meta/5, ex.: 8h24) + almoco + lanche; se sobrar
 * um buraco no meio, entra um INTERMEDIARIO. Retorna [[ini, fim], ...] em HH:MM.
 */
export function turnosDoHorario(ini, fim, { meta = 42, almoco = 60, lanche = 0, maxDia = 9.5 } = {}) {
  const a = hm(ini), b = hm(fim); if (a === null || b === null || b <= a) return [];
  if (horasTurno(ini, fim, almoco, lanche) <= maxDia + 1e-9) return [[hhmm(a), hhmm(b)]];
  const dia = meta / 5;
  const L = dia + (dia > 6 ? (almoco + lanche) / 60 : dia > 4 ? Math.max(15, lanche) / 60 : 0);
  // abertura, INTERMEDIARIO (centrado no dia: entra quando o movimento cresce, sai depois do pico) e fechamento.
  // O intermediario so recebe gente em dia com 3 ou mais pessoas (ver distribuiTurnos).
  const mid = (a + b) / 2;
  return [[hhmm(a), hhmm(a + L)], [hhmm(mid - L / 2), hhmm(mid + L / 2)], [hhmm(b - L), hhmm(b)]];
}
/**
 * Quantas pessoas em cada turno com n pessoas no dia. 2 turnos: metade (sobra no fechamento). 3 turnos (abertura,
 * intermediario, fechamento): 1 abre e 1 fecha; de 3 pessoas em diante o resto vai para o intermediario (4 = 1+2+1,
 * 6 = 2+2+2, 8 = 2+4+2). Com 2 pessoas: 1 abre e 1 fecha; com 1: so abre.
 */
export function distribuiTurnos(n, k) {
  if (k <= 1) return [n];
  if (k === 2) return n <= 1 ? [n, 0] : [Math.floor(n / 2), Math.ceil(n / 2)];
  if (k === 3) { if (n <= 1) return [n, 0, 0]; if (n === 2) return [1, 0, 1]; const e = Math.max(1, Math.round(n / 4)); return [e, n - 2 * e, e]; }
  const base = Math.floor(n / k), rem = n % k; return Array.from({ length: k }, (_, t) => base + (t >= k - rem ? 1 : 0));
}

/**
 * Menor equipe (de uma funcao numa loja) que cobre o minimo de todos os dias do mes na 5x2: 2 folgas por semana,
 * sem folga nos dias de semFolga e domingo de folga a cada 3 semanas. Retorna o numero ou null se passar de max.
 */
export function equipeMinima({ weeks, unidade, funcao, semFolga = [6], domingo3 = true, max = 30 }) {
  const un = { u: { ...unidade, minimos: { [funcao]: (unidade.minimos || {})[funcao] || [] } } };
  if (!Object.values(un.u.minimos[funcao]).some((x) => x > 0)) return 0;
  for (let n = 1; n <= max; n++) {
    const gente = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, nome: 'P' + String(i).padStart(2, '0'), unidade: 'u', funcao }));
    const r = gerar5x2({ weeks, pessoas: gente, unidades: un, semFolga, domingo3 });
    if (!r.faltas.length && !r.avisos.length) return n;
  }
  return null;
}
export const NOMES_TURNO = (k) => (k === 2 ? ['Abertura', 'Fechamento'] : k === 3 ? ['Abertura', 'Intermediário', 'Fechamento'] : Array.from({ length: k }, (_, i) => (k === 1 ? 'Turno' : `Turno ${i + 1}`)));
export const SIGLA_TURNO = (k) => (k === 2 ? ['Abre', 'Fecha'] : k === 3 ? ['Abre', 'Meio', 'Fecha'] : Array.from({ length: k }, (_, i) => `T${i + 1}`));

/**
 * Quem faz qual turno em cada dia (so dias com 2 ou mais turnos). Cada turno com pelo menos 1 pessoa (abertura primeiro),
 * o resto dividido por igual (sobra vai para o fechamento), por funcao. A pessoa fica no MESMO turno a semana toda e
 * troca na semana seguinte (quem abriu passa a fechar). turnosDe(u, d) -> [[ini, fim], ...].
 * Retorna {pid: {data: indiceDoTurno}}.
 */
export function atribuiTurnos({ weeks, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', turnosDe }) {
  const out = {}; for (const p of pessoas) out[p.id] = {};
  const principal = {}; // pid -> lado da semana anterior (0 = abre, 1 = fecha)
  const meios = {}; // pid -> quantas vezes ficou no intermediario (rodizio justo)
  const ondeEsta = (p, d) => (unavailable(p.id, d) || (folgas[p.id] || []).includes(d) ? null : (cobre[p.id] || {})[d] || p.unidade);
  weeks.forEach((week) => {
    for (const u of Object.keys(unidades)) {
      const dias = week.map((d) => ({ d, k: abreEm(unidades[u], d) ? (turnosDe(u, d) || []).length : 0 })).filter((x) => x.k >= 2);
      if (!dias.length) continue;
      for (const x of dias) x.pres = pessoas.filter((p) => ondeEsta(p, x.d) === u);
      const gente = pessoas.filter((p) => dias.some((x) => x.pres.includes(p)));
      if (!gente.length) continue;
      // 1) cada pessoa fica num LADO a semana toda (abertura ou fechamento) e troca na seguinte
      const nota = (a) => {
        let n = 0;
        for (const x of dias) {
          const c = [0, 0]; for (const p of x.pres) c[a.get(p)]++;
          const tg = distribuiTurnos(x.pres.length, 2);
          for (let t = 0; t < 2; t++) { if (tg[t] > 0 && c[t] === 0) n += 100; n += 3 * Math.abs(c[t] - tg[t]); }
        }
        for (const p of gente) { const pr = principal[p.id]; if (pr !== undefined && a.get(p) === pr) n += 1; else if (pr === undefined && a.get(p) !== pessoas.indexOf(p) % 2) n += 0.01; }
        return n;
      };
      let melhor = null, mn = Infinity;
      if (2 ** gente.length <= 20000) {
        const a = new Map();
        const rec = (i) => { if (i === gente.length) { const v = nota(a); if (v < mn) { mn = v; melhor = new Map(a); } return; } for (let t = 0; t < 2; t++) { a.set(gente[i], t); rec(i + 1); } };
        rec(0);
      } else melhor = new Map(gente.map((p, i) => [p, principal[p.id] !== undefined ? 1 - principal[p.id] : i % 2]));
      for (const x of dias) {
        const lado = new Map(x.pres.map((p) => [p, melhor.get(p)]));
        // conserto do dia: lado vazio recebe alguem do outro lado
        for (let t = 0; t < 2; t++) {
          const tg = distribuiTurnos(x.pres.length, 2);
          if (tg[t] > 0 && ![...lado.values()].includes(t)) { const p = x.pres.filter((q) => lado.get(q) === 1 - t).pop(); if (p && x.pres.length > 1) lado.set(p, t); }
        }
        // 2) com 3 turnos: quem passa da conta de abertura/fechamento do dia vai para o INTERMEDIARIO
        const tg = distribuiTurnos(x.pres.length, x.k);
        const fim = x.k - 1;
        for (const p of x.pres) out[p.id][x.d] = lado.get(p) === 0 ? 0 : fim;
        if (x.k >= 3) {
          for (const [t, alvoT] of [[0, tg[0]], [fim, tg[fim]]]) {
            const nele = x.pres.filter((p) => out[p.id][x.d] === t).sort((a, b) => (meios[a.id] || 0) - (meios[b.id] || 0) || pessoas.indexOf(a) - pessoas.indexOf(b));
            for (const p of nele.slice(0, Math.max(0, nele.length - alvoT))) { out[p.id][x.d] = 1; meios[p.id] = (meios[p.id] || 0) + 1; }
          }
          // intermediario abaixo do alvo (lado desequilibrado): puxa de quem tem sobra
          let falta = tg[1] - x.pres.filter((p) => out[p.id][x.d] === 1).length;
          for (const t of [fim, 0]) { while (falta > 0) { const c = x.pres.filter((p) => out[p.id][x.d] === t); if (c.length <= tg[t]) break; const p = c.sort((a, b) => (meios[a.id] || 0) - (meios[b.id] || 0))[0]; out[p.id][x.d] = 1; meios[p.id] = (meios[p.id] || 0) + 1; falta--; } }
        }
      }
      for (const p of gente) principal[p.id] = melhor.get(p);
    }
  });
  return out;
}
/**
 * Turnos sugeridos (5x2): cada dia trabalhado comeca com o horario da loja onde a pessoa esta (a dela ou a que foi
 * cobrir); se a semana nao fecha a jornada (ex.: 42h), a pessoa ENTRA MAIS CEDO nos dias longos (de 15 em 15 min,
 * espalhado pela semana, nunca antes de inicioMin, nunca passando da jornada e no maximo maxDia horas no dia); se passa, entra mais tarde.
 * Desconta o almoco (turno > 6h; o lanche de 15 min fica dentro da jornada) ou a pausa legal de 15 min (4h a 6h).
 * A jornada semanal e TETO: nunca passa (conta em minutos inteiros). Horario proprio da pessoa e respeitado sem ajuste.
 * Semana com afastamento nao e ajustada; semana com menos de 5 dias de trabalho tem a meta proporcional.
 * Retorna {id: {dias: {data: {ini, fim, horas, cedo}}, semanas: [{inicio, horas, meta}]}}.
 */
/** Motivo de indisponibilidade que e afastamento de verdade (ferias, atestado...) — nao conta o inicio da 5x2 nem feriado fechado. */
export const ehAfastamento = (m) => !!m && m !== 'antes da 5x2' && !String(m).startsWith('feriado');
export function turnos5x2({ weeks, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', almoco = 60, lanche = 0, jornada = 0, horariosPessoa = {}, inicioMin = '07:00', maxDia = 10, turnoDe = null }) {
  const out = {};
  const ini0 = hm(inicioMin) ?? 7;
  for (const p of pessoas) {
    const dias = {}, semanas = [];
    for (const week of weeks) {
      const meta = metaSemanal(week[0], jornada);
      const trab = [];
      let afastado = false;
      for (const d of week) {
        const dow = weekday(d);
        // v1.29.1: antes do inicio da 5x2 e feriado com a loja fechada NAO sao afastamento — a semana continua sendo
        // ajustada (entra mais cedo/mais tarde) ate fechar a meta dos dias trabalhados
        const mot = unavailable(p.id, d);
        if (mot) { if (ehAfastamento(mot)) afastado = true; continue; }
        if ((folgas[p.id] || []).includes(d)) continue;
        const u = (cobre[p.id] || {})[d] || p.unidade;
        const un = unidadesNoDia(unidades, d)[u];
        if (!abreNo(un, dow)) continue;
        const extra = !!(unidades[u]?.extras || {})[d];
        const proprio = !extra && !(cobre[p.id] || {})[d] && (horariosPessoa[p.id] || {})[dow];
        const hl = (un.horario || {})[dow] || [];
        // turno do dia (abertura/fechamento ou o horario escolhido pelo Marcelo): abertura ajusta a SAIDA, os outros a ENTRADA
        const tt = !proprio && turnoDe ? turnoDe(p.id, d, u) : null;
        if (tt) {
          const a = hm(tt.ini), b = hm(tt.fim); if (a === null || b === null) continue;
          trab.push({ d, a, b, abre: a, proprio: false, especial: extra, fixo: !!tt.fixo || extra, curto: false, lado: tt.lado || 'ini', min: tt.livre ? ini0 : hm(hl[0]) ?? a, max: hm(hl[1]) ?? b, turno: tt.idx, nTurnos: tt.k });
          continue;
        }
        const h = proprio && proprio[0] && proprio[1] ? proprio : hl;
        const a = hm(h[0]), b = hm(h[1]);
        if (a === null || b === null) continue;
        trab.push({ d, a, b, abre: a, proprio: !!proprio, especial: extra, fixo: !!proprio || extra, curto: b - a <= 6, lado: 'ini', min: ini0 });
      }
      // v1.25: conta em MINUTOS inteiros (antes somava horas arredondadas e passava 5 min da meta)
      const minDe = (t) => minutosTurno(t.a, t.b, almoco, lanche);
      // feriado / abertura extra: horario do dia fixo e FORA da conta da jornada (feriado trabalhado e pago a parte)
      const normais = trab.filter((t) => !t.especial);
      const soma = () => normais.reduce((s, t) => s + minDe(t), 0);
      const temProprio = trab.some((t) => t.proprio);
      const alvo = meta * Math.min(normais.length, 5) / 5;
      const alvoMin = Math.round(alvo * 60);
      if (!temProprio && normais.length) { // v1.29.1: semana com afastamento tambem fecha a meta proporcional aos dias trabalhados
        // dias que mudam: os de semana (ter-sex); sabado e domingo ficam no horario da loja ("final de semana e
        // diferente"). Ajuste de 5 em 5 minutos, sempre no dia com menos horas -> horarios iguais na semana.
        // A meta e TETO: a semana nunca passa dela (fica no maximo igual).
        const P = 5 / 60;
        const fds = (t) => [0, 6].includes(weekday(t.d));
        let ajust = trab.filter((t) => !t.fixo && !fds(t));
        if (!ajust.length) ajust = trab.filter((t) => !t.fixo);
        const r60 = (x) => Math.round(x * 60) / 60;
        const mais = (t) => (t.lado === 'fim' ? { ...t, b: r60(t.b + P) } : { ...t, a: r60(t.a - P) });
        const menos = (t) => (t.lado === 'fim' ? { ...t, b: r60(t.b - P) } : { ...t, a: r60(t.a + P) });
        const cabe = (t) => { const n = mais(t); if (minDe(n) > maxDia * 60) return false;
          if (soma() - minDe(t) + minDe(n) > alvoMin) return false; // nunca passa da meta
          return t.lado === 'fim' ? n.b <= t.max + 1e-9 : n.a >= t.min - 1e-9 && (!t.curto || n.b - n.a <= 6 + 1e-9); };
        const cabeMenos = (t) => { const n = menos(t); return n.b - n.a >= 4 - 1e-9 && (t.curto || n.b - n.a > 6); };
        let guarda = 0;
        while (ajust.length && guarda++ < 2000 && soma() < alvoMin) { // mais horas: entra mais cedo (abertura: sai mais tarde)
          const c = ajust.filter(cabe).sort((x, y) => minDe(x) - minDe(y) || x.d.localeCompare(y.d))[0];
          if (!c) break; Object.assign(c, mais(c));
        }
        while (ajust.length && guarda++ < 4000 && soma() > alvoMin) { // passa: entra mais tarde (abertura: sai mais cedo)
          const c = ajust.filter(cabeMenos).sort((x, y) => minDe(y) - minDe(x) || x.d.localeCompare(y.d))[0];
          if (!c) break; Object.assign(c, menos(c));
        }
      }
      const h4 = (min) => Math.round((min / 60) * 10000) / 10000;
      for (const t of trab) dias[t.d] = { ini: hhmm(t.a), fim: hhmm(t.b), horas: h4(minDe(t)), cedo: t.a < t.abre, tarde: t.a > t.abre, turno: t.turno, nTurnos: t.nTurnos };
      const especiais = trab.filter((t) => t.especial).reduce((s, t) => s + minDe(t), 0);
      semanas.push({ inicio: week[0], horas: h4(soma() + especiais), normais: h4(soma()), especiais: h4(especiais), meta: h4(alvoMin), metaCheia: meta, afastado, dias: normais.length, proprio: temProprio });
    }
    out[p.id] = { dias, semanas };
  }
  return out;
}
/** Limite semanal da EC 141/2026: 44h ate 15/12/2026, 42h a partir de 16/12/2026, 40h a partir de 16/12/2027. */
export const limiteSemanal = (iso) => (iso < '2026-12-16' ? 44 : iso < '2027-12-16' ? 42 : 40);
export const LIMITE_DIARIO = 8; // jornada normal (CF art. 7º, XIII)
export const MAX_DIARIO = 10; // normal + 2h extras (CLT art. 59)
/** Formata horas decimais: 7.5 -> "7h30" */
export const fmtH = (h) => { const t = Math.round((h || 0) * 60); return `${Math.floor(t / 60)}h${t % 60 ? String(t % 60).padStart(2, '0') : ''}`; };

/**
 * Carga horaria de cada pessoa: horas por dia (horario da unidade onde trabalha no dia — a dela ou a que foi cobrir —
 * ou o horario proprio da pessoa, se cadastrado) e total por semana.
 * unidades[u].horario = {dow: [inicio, fim]}; horariosPessoa = {id: {dow: [inicio, fim]}}.
 * Retorna {id: {dias: {data: horas}, semanas: [{inicio, horas, limite}]}}.
 */
export function carga5x2({ weeks, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', intervalo = 60, horariosPessoa = {} }) {
  const out = {};
  for (const p of pessoas) {
    const dias = {}, semanas = [];
    for (const week of weeks) {
      let tot = 0;
      for (const d of week) {
        const dow = weekday(d);
        if (unavailable(p.id, d) || (folgas[p.id] || []).includes(d)) continue;
        const u = (cobre[p.id] || {})[d] || p.unidade;
        const un = unidadesNoDia(unidades, d)[u];
        if (!abreNo(un, dow)) continue;
        const extra = !!(unidades[u]?.extras || {})[d];
        const proprio = !extra && !(cobre[p.id] || {})[d] && (horariosPessoa[p.id] || {})[dow];
        const h = proprio && proprio[0] && proprio[1] ? proprio : ((un.horario || {})[dow] || []);
        const horas = horasTurno(h[0], h[1], intervalo);
        if (horas) { dias[d] = horas; tot += horas; }
      }
      semanas.push({ inicio: week[0], horas: Math.round(tot * 100) / 100, limite: limiteSemanal(week[0]) });
    }
    out[p.id] = { dias, semanas };
  }
  return out;
}

// ---------- Consumo Nota Facil (controle interno da folha) ----------
/**
 * Cada pessoa tem um valor disponivel no mes (limite); o que passar disso e pago a loja (devido no mes).
 * cfg = {limite, pessoas:[{id, nome}]}; mes = {limite?, valores:{id: consumo}} (o limite do mes vale sobre o da config).
 */
export function notaFacil(cfg = {}, mes = {}) {
  const limite = round2(num(mes.limite ?? cfg.limite ?? 0));
  const linhas = (cfg.pessoas || []).map((p) => {
    const consumo = round2(num((mes.valores || {})[p.id] || 0));
    return { id: p.id, nome: p.nome, consumo, limite, devido: round2(Math.max(0, consumo - limite)), sobra: round2(Math.max(0, limite - consumo)) };
  });
  const soma = (k) => round2(linhas.reduce((a, l) => a + l[k], 0));
  return { limite, linhas, total: { consumo: soma('consumo'), devido: soma('devido') } };
}

// ---------- totais dos contracheques importados ----------
/** Salario do contracheque: soma dos itens de vencimento "Salário ..." (sem salário-família); senão o salário base do rodapé. */
export function salarioDoContracheque(p) {
  const itens = (p && p.itens) || [];
  const sal = itens.filter((i) => i.tipo === 'venc' && /sal[aá]rio/i.test(i.desc || '') && !/fam[ií]lia|maternidade/i.test(i.desc || ''));
  if (sal.length) return round2(sal.reduce((a, i) => a + num(i.valor), 0));
  return round2(num(p?.base?.salarioBase));
}
/**
 * Totais por loja (loja do registro) dos contracheques do mes, SEM os motoboys (vao a parte).
 * slips: Map/obj {empId: payslip}; emps: lista de funcionarios.
 * Retorna { lojas: [{id, nome, n, salarios, venc, liquido, inss, fgts}], total: {...}, motoboys: [{id, nome, loja, salarios, liquido}] }
 */
export function totaisContracheques(slips, emps) {
  const get = (id) => (slips instanceof Map ? slips.get(id) : slips[id]);
  const zero = () => ({ n: 0, salarios: 0, venc: 0, liquido: 0, inss: 0, fgts: 0 });
  const soma = (t, p) => { t.n++; t.salarios += salarioDoContracheque(p); t.venc += num(p.totalVenc); t.liquido += num(p.liquido); t.inss += num(p.inss); t.fgts += num(p.fgts); };
  const fecha = (t) => { for (const k of ['salarios', 'venc', 'liquido', 'inss', 'fgts']) t[k] = round2(t[k]); return t; };
  const lojas = STORES.map((s) => ({ id: s.id, nome: s.nome, ...zero() }));
  const total = zero(), motoboys = [];
  for (const e of emps) {
    const p = get(e.id); if (!p) continue;
    if (ehMotoboy(e)) { motoboys.push({ id: e.id, nome: e.nome, loja: e.loja, salarios: salarioDoContracheque(p), liquido: round2(num(p.liquido)) }); continue; }
    const l = lojas.find((x) => x.id === e.loja); if (!l) continue;
    soma(l, p); soma(total, p);
  }
  return { lojas: lojas.map(fecha), total: fecha(total), motoboys };
}

// ---------- feriados nacionais (para marcar na escala) ----------
/** Domingo de Pascoa (algoritmo de Meeus/Jones/Butcher). */
function pascoa(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
/** Feriados nacionais do ano (e os moveis mais comuns no comercio): [{date, nome}] */
export function feriadosNacionais(y) {
  const p = pascoa(y);
  return [
    [`${y}-01-01`, 'Confraternização Universal'], [isoAddDays(p, -2), 'Sexta-feira Santa'], [`${y}-04-21`, 'Tiradentes'],
    [`${y}-05-01`, 'Dia do Trabalho'], [isoAddDays(p, 60), 'Corpus Christi'], [`${y}-09-07`, 'Independência'],
    [`${y}-10-12`, 'Nossa Senhora Aparecida'], [`${y}-11-02`, 'Finados'], [`${y}-11-15`, 'Proclamação da República'],
    [`${y}-11-20`, 'Consciência Negra'], [`${y}-12-25`, 'Natal'],
  ].map(([date, nome]) => ({ date, nome })).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- descontos parcelados (v1.31) ----------
// Emprestimo/compra no cartao da loja que o funcionario paga em N folhas. Fica no cadastro do funcionario
// (emp.parcelamentos = [{id, desc, total, n, inicio: 'AAAA-MM' (1a folha), encerradoEm?: 'AAAA-MM', criadoEm, criadoPor}])
// e entra sozinho no "Descontos Adicionais" de cada folha, da 1a ate a ultima parcela.
/** Diferenca em meses entre duas chaves AAAA-MM (b - a). */
export const mesesEntre = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + (Number(b.slice(5, 7)) - Number(a.slice(5, 7)));
/** Valor de cada parcela: total / n em centavos; a ultima acerta os centavos que sobram. */
export function valoresParcelas(total, n) {
  const t = Math.round(num(total) * 100), q = Math.max(1, Math.floor(num(n)) || 1);
  const base = Math.floor(t / q);
  return Array.from({ length: q }, (_, i) => (i === q - 1 ? t - base * (q - 1) : base) / 100);
}
/** Folha (AAAA-MM) da ultima parcela. */
export const ultimaFolha = (p) => addMonths(p.inicio, Math.max(1, Math.floor(num(p.n)) || 1) - 1);
/** Parcelas de um funcionario que caem na folha mk: [{id, desc, k, n, valor}]. Encerrado = para antes do mes encerradoEm. */
export function parcelasDoMes(emp, mk) {
  const out = [];
  for (const p of (emp && emp.parcelamentos) || []) {
    if (!p || !/^\d{4}-\d{2}$/.test(p.inicio || '')) continue;
    const n = Math.max(1, Math.floor(num(p.n)) || 1), k = mesesEntre(p.inicio, mk) + 1;
    if (k < 1 || k > n) continue;
    if (p.encerradoEm && mk >= p.encerradoEm) continue;
    out.push({ id: p.id, desc: p.desc || '', k, n, valor: valoresParcelas(p.total, n)[k - 1] });
  }
  return out;
}
/** Descontos Adicionais do mes = desconto avulso digitado + parcelas que caem nesta folha. */
export const descAdicTotal = (emp, e, mk) => round2(num(e && e.descAdic) + parcelasDoMes(emp, mk).reduce((s, x) => s + x.valor, 0));
/** Texto curto das parcelas do mes (vai na observacao do e-mail da contabilidade). */
export const textoParcelas = (emp, mk) => parcelasDoMes(emp, mk).map((x) => `${x.desc || 'Desconto parcelado'} ${x.k}/${x.n}`).join('; ');
