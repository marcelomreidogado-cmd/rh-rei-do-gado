// Servico de dados: estado em memoria + regras de negocio que gravam no store.
import * as C from './calc.js';

export const COL = {
  emp: 'rh_employees', entries: 'rh_entries', months: 'rh_months', leaves: 'rh_leaves', payslips: 'rh_payslips',
  payslipImgs: 'rh_payslip_imgs', sundays: 'rh_sundays', config: 'rh_config', log: 'rh_log', admins: 'rh_admins',
  // equipe = copia SEM dados sensiveis (sem CPF, telefone, salario) para quem so ve Escala/Ferias; ferias = controle de ferias
  equipe: 'rh_equipe', ferias: 'rh_ferias',
};

// Perfis de acesso: 'total' (tudo) ou 'escala_ferias' (so as abas Escala de domingo e Ferias)
export const PERFIS = { total: 'Acesso total', escala_ferias: 'Só Escala e Férias' };
export const PERFIL_VIEWS = { escala_ferias: ['escala', 'escala5x2', 'ferias'] };
/** Abas que o administrador escolhe para cada usuario. */
export const ABAS = [['folha', 'Folha'], ['contracheques', 'Contracheques'], ['escala', 'Escala de domingo'], ['escala5x2', 'Escala 5x2'], ['ferias', 'Férias'], ['funcionarios', 'Funcionários'], ['config', 'Configurações'], ['historico', 'Histórico']];
/** Abas que nao precisam de salario/CPF: quem so tem estas fica com acesso restrito tambem no banco. */
export const ABAS_LIVRES = PERFIL_VIEWS.escala_ferias;
export const perfilDasAbas = (abas) => (abas.length && abas.every((a) => ABAS_LIVRES.includes(a)) ? 'escala_ferias' : 'total');
/** Abas liberadas para um usuario (rh_admins/{uid}): a lista escolhida; senao a do perfil antigo; senao todas. */
export const abasDe = (adm) => { const v = ABAS.map((a) => a[0]); const l = Array.isArray(adm?.abas) && adm.abas.length ? adm.abas : PERFIL_VIEWS[adm?.perfil] || v; return v.filter((k) => l.includes(k)); };
const EQUIPE_FIELDS = ['nome', 'loja', 'lojaTrabalho', 'categoria', 'funcao', 'admissao', 'entrada', 'ativo', 'demissao'];
const FERIAS_FIELDS = ['ferias', 'feriasVenc', 'feriasVencOrigem', 'feriasVencEm'];
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] ?? null]));

export const DEFAULT_CONFIG = {
  vt: C.VT_DIARIO, dddPadrao: '24', required: C.DEFAULT_REQUIRED,
  waTemplate: 'Olá, {nome}! Segue o seu contracheque de {mes}. Qualquer dúvida é só falar com a gente. 🙂',
  emailAssunto: 'Folha de pagamento Rei do Gado - {mes}',
  // Consumo Nota Facil (controle interno, nao vai no e-mail): cada pessoa tem um valor disponivel por mes
  notaFacil: { limite: 850, pessoas: [{ id: 'marcelo', nome: 'Marcelo' }, { id: 'igor', nome: 'Igor' }, { id: 'ary', nome: 'Ary' }] },
};

export const S = {
  store: null, user: null, perfil: 'total', rulesV2: false, employees: [], entries: new Map(), months: new Map(), leaves: [], config: { ...DEFAULT_CONFIG },
  payslips: new Map(), sundays: new Map(),
};

export function init(store) { S.store = store; }

const nowIso = () => new Date().toISOString();

export async function log(action, detail = '') {
  try { await S.store.set(COL.log, `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, { ts: nowIso(), user: S.user?.id || '?', action, detail }); } catch (e) { /* log nao pode travar a operacao */ }
}

const tryList = async (col) => { try { return await S.store.list(col); } catch (e) { return null; } };
const mergeFerias = (e, f) => (f ? { ...e, ...pick(f, FERIAS_FIELDS) } : e);

export async function loadAll() {
  const setConfig = (cfg) => { S.config = { ...DEFAULT_CONFIG, ...(cfg || {}), required: { ...DEFAULT_CONFIG.required, ...((cfg && cfg.required) || {}) } }; };
  if (S.perfil === 'escala_ferias') {
    // so o necessario para Escala e Ferias: equipe (sem CPF/telefone/salario), afastamentos, configuracao e ferias
    const [eq, lea, cfg, fer] = await Promise.all([S.store.list(COL.equipe), S.store.list(COL.leaves), S.store.get(COL.config, 'settings'), S.store.list(COL.ferias)]);
    const fm = new Map(fer.map((f) => [f.id, f]));
    S.employees = eq.map((e) => mergeFerias(e, fm.get(e.id))).sort((a, b) => a.nome.localeCompare(b.nome));
    S.entries = new Map(); S.months = new Map(); S.leaves = lea; setConfig(cfg); S.rulesV2 = true;
    return;
  }
  const [emp, ent, mon, lea, cfg, fer, eq] = await Promise.all([
    S.store.list(COL.emp), S.store.list(COL.entries), S.store.list(COL.months), S.store.list(COL.leaves), S.store.get(COL.config, 'settings'),
    tryList(COL.ferias), tryList(COL.equipe),
  ]);
  S.rulesV2 = !!(fer && eq); // regras novas do Firestore aplicadas (colecoes rh_ferias/rh_equipe liberadas)
  const fm = new Map((fer || []).map((f) => [f.id, f]));
  S.employees = emp.map((e) => mergeFerias(e, fm.get(e.id))).sort((a, b) => a.nome.localeCompare(b.nome));
  S.entries = new Map(ent.map((e) => [e.id, e]));
  S.months = new Map(mon.map((m) => [m.id, m]));
  S.leaves = lea;
  setConfig(cfg);
  await migrar().catch((e) => console.warn('migracao', e));
  if (S.rulesV2) syncShared(S.employees, fm, new Map(eq.map((x) => [x.id, x]))).catch((e) => console.warn('sync equipe/ferias', e));
}

/** Ajustes pedidos pelo Marcelo que mexem no cadastro (rodam uma vez so; marcados em configuracao.migracoes). */
async function migrar() {
  const feitas = S.config.migracoes || {};
  if (!feitas.jefersonHibrido) {
    // 29/10/2026: Jeferson entra nas escalas como hibrido (atendimento ou manipulacao)
    const j = S.employees.find((e) => e.id === 'jeferson-soares') || S.employees.find((e) => /^JEFERSON\b/i.test(e.nome || ''));
    if (j && j.categoria !== C.HIBRIDO) await saveEmployee({ ...j, categoria: C.HIBRIDO });
    await saveConfig({ migracoes: { ...(S.config.migracoes || feitas), jefersonHibrido: true } });
  }
  if (!(S.config.migracoes || {}).marcioMotoboy) {
    // 30/10/2026: Marcio e motoboy (periculosidade 30% + aluguel de moto na folha)
    const m = S.employees.find((e) => e.id === 'marcio-goncalves') || S.employees.find((e) => /^MARCIO\b/i.test(e.nome || '') && /moto/i.test(e.funcao || ''));
    if (m && !m.motoboy) await saveEmployee({ ...m, motoboy: true, periculosidadePct: m.periculosidadePct ?? 30 });
    await saveConfig({ migracoes: { ...(S.config.migracoes || {}), marcioMotoboy: true } });
  }
}

/** Mantem rh_equipe (copia sem dados sensiveis) e rh_ferias em dia, a partir do cadastro completo. */
async function syncShared(emp, fm, em) {
  const ops = [];
  for (const e of emp) {
    const want = pick(e, EQUIPE_FIELDS), have = em.get(e.id);
    if (!have || EQUIPE_FIELDS.some((k) => (have[k] ?? null) !== want[k])) ops.push({ op: 'set', col: COL.equipe, id: e.id, data: want });
    if (!fm.has(e.id) && FERIAS_FIELDS.some((k) => e[k] != null)) ops.push({ op: 'set', col: COL.ferias, id: e.id, data: pick(e, FERIAS_FIELDS) }); // migra ferias antigas
  }
  if (ops.length) await S.store.batch(ops);
}

// ---------- consultas ----------
export const emp = (id) => S.employees.find((e) => e.id === id);
export const monthDoc = (mk) => S.months.get(mk) || null;
export const monthClosed = (mk) => monthDoc(mk)?.status === 'closed';
export const closedSet = () => new Set([...S.months.values()].filter((m) => m.status === 'closed').map((m) => m.id));
export const entriesOf = (mk) => [...S.entries.values()].filter((e) => e.month === mk);
export const entryFor = (mk, empId) => S.entries.get(C.entryId(mk, empId)) || null;
/** Ultimo mes com a folha fechada (ou null). */
export const ultimoMesFechado = () => [...closedSet()].sort().pop() || null;
/** Premio do funcionario no ultimo mes fechado: { valor, mes } */
export function premioUltimoFechado(empId) {
  const fechados = [...closedSet()].sort().reverse();
  for (const m of fechados) { const e = entryFor(m, empId); if (e && !e.excluded) return { valor: C.num(e.premio), mes: m }; }
  return { valor: 0, mes: fechados[0] || null };
}
export const monthsKnown = () => [...S.months.keys()].sort();
export const leavesOfEmp = (empId) => S.leaves.filter((l) => l.empId === empId);

/** Linhas do mes agrupadas por loja, na ordem Bingen, Correas, Coronel. */
export function rowsByStore(mk, { includeExcluded = false } = {}) {
  const out = [];
  for (const st of C.STORES) {
    const rows = entriesOf(mk)
      .filter((e) => (includeExcluded || !e.excluded) && emp(e.empId)?.loja === st.id)
      .map((e) => ({ entry: e, emp: emp(e.empId) }))
      .sort((a, b) => a.emp.nome.localeCompare(b.emp.nome));
    out.push({ store: st, rows });
  }
  return out;
}

// ---------- meses ----------
function previousEntry(empId, mk) {
  let best = null;
  for (const e of S.entries.values()) if (e.empId === empId && e.month < mk && !e.excluded && (!best || e.month > best.month)) best = e;
  if (!best) for (const e of S.entries.values()) if (e.empId === empId && e.month < mk && (!best || e.month > best.month)) best = e;
  return best;
}

/** Cria (se preciso) os lancamentos do mes para quem esta ativo, herdando so os campos recorrentes. */
export async function ensureMonthEntries(mk) {
  const ops = [];
  for (const e of S.employees) {
    if (!C.activeInMonth(e, mk) || entryFor(mk, e.id)) continue;
    const ent = C.carryOver(previousEntry(e.id, mk), mk, e.id, e.salarioBase || 0);
    if (!ent.salario) ent.salario = e.salarioBase || 0;
    ent.vt = S.config.vt;
    ops.push({ op: 'set', col: COL.entries, id: C.entryId(mk, e.id), data: ent });
    S.entries.set(C.entryId(mk, e.id), { id: C.entryId(mk, e.id), ...ent });
  }
  if (ops.length) await S.store.batch(ops);
  return ops.length;
}

export async function createMonth(mk) {
  if (monthDoc(mk)) return monthDoc(mk);
  const prev = monthDoc(C.addMonths(mk, -1));
  const doc = { status: 'open', hiddenCols: prev?.hiddenCols || ['horaExtra', 'feriado'], consumoPeriodo: '', note: '', createdAt: nowIso(), createdBy: S.user?.id || '' };
  await S.store.set(COL.months, mk, doc);
  S.months.set(mk, { id: mk, ...doc });
  const n = await ensureMonthEntries(mk);
  await log('mes_criado', `${mk} (${n} lançamentos)`);
  return S.months.get(mk);
}

export async function updateMonth(mk, patch) {
  await S.store.set(COL.months, mk, patch, true);
  S.months.set(mk, { ...S.months.get(mk), ...patch });
}

export async function setMonthStatus(mk, status) {
  const patch = status === 'closed' ? { status, sentAt: nowIso(), sentBy: S.user?.id || '' } : { status, reopenedAt: nowIso(), reopenedBy: S.user?.id || '' };
  await updateMonth(mk, patch);
  await log(status === 'closed' ? 'mes_enviado_fechado' : 'mes_reaberto', mk);
}

// ---------- lancamentos ----------
const MONEY = ['salario', 'consumo', 'horaExtra', 'feriado', 'assiduidade', 'adiantamento', 'vale', 'premio', 'descAdic', 'aluguelMoto', 'liquido'];
export const hasAbsence = (empId, mk, entry) => C.leavesOf(S.leaves, empId, mk).length > 0 || !!(entry && (entry.faltaTxt || entry.atestadoTxt));

/**
 * Grava um campo do lancamento. Campos recorrentes (salario, premio, adiantamento, assiduidade) tambem sao
 * repassados aos meses seguintes ja criados e ainda abertos. Devolve os meses atualizados.
 */
export async function setEntryField(mk, empId, field, raw) {
  if (monthClosed(mk)) throw new Error('Este mês está fechado. Clique em “Reabrir mês para editar” para alterar.');
  const id = C.entryId(mk, empId);
  const e = S.entries.get(id);
  if (!e) throw new Error('Lançamento não encontrado.');
  let value = raw;
  if (field === 'liquido' && String(raw ?? '').trim() === '') value = null; // vazio = usa o do contracheque, se houver
  else if (MONEY.includes(field)) value = C.round2(C.num(raw));
  else if (field === 'dias') value = Math.max(0, Math.min(31, Math.floor(C.num(raw))));
  else value = String(raw ?? '').trim();
  const patch = { [field]: value };
  let propagate = C.RECURRING.includes(field);
  if (field === 'assiduidade') {
    if (hasAbsence(empId, mk, e)) { patch.assiduidadeManual = true; propagate = false; } // ajuste so deste mes
    else patch.assiduidadeManual = false;
  }
  if (field === 'dias' && !e.vt) patch.vt = S.config.vt;
  const ops = [{ op: 'set', col: COL.entries, id, data: patch, merge: true }];
  const targets = propagate ? C.propagationTargets([...S.entries.values()], empId, mk, closedSet()) : [];
  for (const t of targets) ops.push({ op: 'set', col: COL.entries, id: t, data: { [field]: value }, merge: true });
  await S.store.batch(ops);
  S.entries.set(id, { ...e, ...patch });
  for (const t of targets) S.entries.set(t, { ...S.entries.get(t), [field]: value });
  if (e[field] !== value) await log('lancamento', `${mk} ${emp(empId)?.nome}: ${field} ${e[field] ?? ''} → ${value}${targets.length ? ` (repassado a ${targets.length} mês(es))` : ''}`);
  return targets.map((t) => S.entries.get(t).month).sort();
}

/** Grava os vales do mes (cada um com dia e valor) e o total na coluna Vale. */
export async function setVales(mk, empId, vales) {
  if (monthClosed(mk)) throw new Error('Este mês está fechado. Clique em “Reabrir mês para editar” para alterar.');
  const id = C.entryId(mk, empId);
  const e = S.entries.get(id);
  if (!e) throw new Error('Lançamento não encontrado.');
  const list = C.normVales(vales);
  const patch = { vales: list, vale: C.valeTotal(list) };
  await S.store.set(COL.entries, id, patch, true);
  S.entries.set(id, { ...e, ...patch });
  await log('vales', `${mk} ${emp(empId)?.nome}: ${list.map((v) => `${C.fmtDMY(v.data)} ${C.money(v.valor)}`).join('; ') || '(nenhum)'} = ${C.money(patch.vale) || 'R$ 0,00'}`);
}

export async function setRowExcluded(mk, empId, excluded) {
  if (monthClosed(mk)) throw new Error('Mês fechado. Reabra o mês para alterar.');
  const id = C.entryId(mk, empId);
  await S.store.set(COL.entries, id, { excluded }, true);
  S.entries.set(id, { ...S.entries.get(id), excluded });
  await log(excluded ? 'linha_excluida' : 'linha_restaurada', `${mk} ${emp(empId)?.nome}`);
}

export async function addEntryFor(mk, empId) {
  const id = C.entryId(mk, empId);
  const e = entryFor(mk, empId);
  if (e) return setRowExcluded(mk, empId, false);
  const ent = C.carryOver(previousEntry(empId, mk), mk, empId, emp(empId)?.salarioBase || 0);
  ent.vt = S.config.vt;
  await S.store.set(COL.entries, id, ent);
  S.entries.set(id, { id, ...ent });
}

export async function setHiddenCols(mk, cols) { await updateMonth(mk, { hiddenCols: cols }); await log('colunas_ocultas', `${mk}: ${cols.join(', ') || '(nenhuma)'}`); }

export async function repeatDias(mk) {
  const prev = C.addMonths(mk, -1);
  const ops = [];
  for (const e of entriesOf(mk)) {
    const p = entryFor(prev, e.empId);
    if (p && p.dias && !e.dias) { ops.push({ op: 'set', col: COL.entries, id: e.id, data: { dias: p.dias }, merge: true }); S.entries.set(e.id, { ...e, dias: p.dias }); }
  }
  if (ops.length) { await S.store.batch(ops); await log('dias_repetidos', `${mk}: ${ops.length} funcionário(s)`); }
  return ops.length;
}

// ---------- afastamentos ----------
export async function saveLeave(leave) {
  const id = leave.id || `l-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const doc = { ...leave }; delete doc.id;
  await S.store.set(COL.leaves, id, doc);
  const i = S.leaves.findIndex((l) => l.id === id);
  const full = { id, ...doc };
  if (i >= 0) S.leaves[i] = full; else S.leaves.push(full);
  await log('afastamento', `${emp(leave.empId)?.nome}: ${leave.type} ${leave.dates ? leave.dates.join(',') : `${leave.start || '?'} → ${leave.end || 'em aberto'}`}`);
  return full;
}
export async function deleteLeave(id) {
  const l = S.leaves.find((x) => x.id === id);
  await S.store.del(COL.leaves, id);
  S.leaves = S.leaves.filter((x) => x.id !== id);
  if (l) await log('afastamento_removido', `${emp(l.empId)?.nome}: ${l.type}`);
}

// ---------- funcionarios ----------
export async function saveEmployee(e) {
  const id = e.id || slugify(e.nome);
  const doc = { ...e }; delete doc.id;
  doc.cpf = C.cpfDigits(doc.cpf);
  const saved = { ...doc };
  if (S.rulesV2) for (const k of FERIAS_FIELDS) delete saved[k]; // ferias ficam em rh_ferias
  await S.store.set(COL.emp, id, saved);
  if (S.rulesV2) { try { await S.store.set(COL.equipe, id, pick(doc, EQUIPE_FIELDS)); } catch (err) { console.warn(err); } }
  const full = { id, ...doc };
  const i = S.employees.findIndex((x) => x.id === id);
  if (i >= 0) S.employees[i] = full; else S.employees.push(full);
  S.employees.sort((a, b) => a.nome.localeCompare(b.nome));
  await log('funcionario', `${doc.nome} (${i >= 0 ? 'alterado' : 'novo'})`);
  return full;
}
/**
 * v1.25: desligado com data -> as linhas dele em meses ABERTOS depois do desligamento saem da folha (ficam em
 * "Linhas excluídas", da pra restaurar). Meses fechados e o mes do desligamento (rescisao) nao mudam.
 */
export async function tiraDesligadoDaFolha(emp) {
  if (!emp?.demissao) return 0;
  const mDem = emp.demissao.slice(0, 7); let n = 0;
  for (const mk of S.months.keys()) {
    if (mk <= mDem || monthClosed(mk)) continue;
    const e = entryFor(mk, emp.id);
    if (e && !e.excluded) { await setRowExcluded(mk, emp.id, true); n++; }
  }
  return n;
}
// ---------- ferias (rh_ferias/{empId}; antes das regras novas ficavam dentro de rh_employees) ----------
async function saveFerias(empId, patch) {
  const e = emp(empId); if (!e) throw new Error('Funcionário não encontrado.');
  const full = { ...e, ...patch };
  if (!S.rulesV2) { await saveEmployee(full); return full; }
  await S.store.set(COL.ferias, empId, pick(full, FERIAS_FIELDS));
  const i = S.employees.findIndex((x) => x.id === empId); S.employees[i] = full;
  return full;
}
export async function setFeriasVenc(empId, venc, origem = 'manual') {
  const e = await saveFerias(empId, { feriasVenc: venc, feriasVencOrigem: origem, feriasVencEm: nowIso() });
  await log('ferias_vencimento', `${e.nome}: período em aberto vence ${C.fmtDMY(venc)} (${origem})`);
}
export async function addFerias(empId, reg) {
  const e = emp(empId); if (!e) throw new Error('Funcionário não encontrado.');
  const r = { id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, criadoEm: nowIso(), criadoPor: S.user?.id || '', ...reg };
  await saveFerias(empId, { ferias: [...(e.ferias || []), r] });
  await log('ferias', `${e.nome}: ${r.inicio ? C.fmtDMY(r.inicio) + ' a ' + C.fmtDMY(C.fimFerias(r)) : 'período quitado'} (${r.dias} dias${r.abono ? ' + abono 10' : ''}) — período venc. ${C.fmtDMY(r.venc)}`);
  return r;
}
export async function removeFerias(empId, regId) {
  const e = emp(empId); if (!e) return;
  const r = (e.ferias || []).find((x) => x.id === regId);
  await saveFerias(empId, { ferias: (e.ferias || []).filter((x) => x.id !== regId) });
  if (r) await log('ferias_removida', `${e.nome}: ${r.inicio ? C.fmtDMY(r.inicio) : 'quitação'} (${r.dias} dias)`);
}

export function slugify(nome) {
  const t = C.normName(nome).split(' ').filter((x) => x && !['DA', 'DE', 'DO', 'DAS', 'DOS', 'E'].includes(x));
  let base = t.slice(0, 2).join('-').toLowerCase() || 'func';
  let id = base, n = 2;
  while (S.employees.some((e) => e.id === id)) id = `${base}-${n++}`;
  return id;
}

// ---------- contracheques ----------
export async function loadPayslips(mk) {
  const list = await S.store.listWhere(COL.payslips, 'month', mk);
  S.payslips.set(mk, new Map(list.map((p) => [p.empId, p])));
  return S.payslips.get(mk);
}
export const payslipOf = (mk, empId) => S.payslips.get(mk)?.get(empId) || null;
export async function savePayslip(mk, empId, data, img) {
  const id = C.entryId(mk, empId);
  const doc = { ...data, month: mk, empId };
  await S.store.set(COL.payslips, id, doc, true);
  if (img) await S.store.set(COL.payslipImgs, id, { img, month: mk, empId });
  if (!S.payslips.has(mk)) S.payslips.set(mk, new Map());
  S.payslips.get(mk).set(empId, { id, ...(S.payslips.get(mk).get(empId) || {}), ...doc });
  await log('contracheque', `${mk} ${emp(empId)?.nome}: líquido ${data.liquido ?? ''} INSS ${data.inss ?? ''} FGTS ${data.fgts ?? ''}`);
}
export async function patchPayslip(mk, empId, patch) {
  const id = C.entryId(mk, empId);
  await S.store.set(COL.payslips, id, patch, true);
  S.payslips.get(mk).set(empId, { ...S.payslips.get(mk).get(empId), ...patch });
}
export async function payslipImage(mk, empId) { const d = await S.store.get(COL.payslipImgs, C.entryId(mk, empId)); return d?.img || null; }

// ---------- escala de domingo ----------
// ---------- escala 5x2 (simulacao) — fica em rh_sundays (ids "5x2-...") para os dois perfis poderem usar ----------
// 5x2-cfg       : Rei do Gado — {lojas:{id:{abre:[dias], minimos:{atendimento:[7], manipulacao:[7]}}}, semFolga, domingo3}
// 5x2-AAAA-MM   : Rei do Gado — {equipe:[ids], confirmado, folgas:{id:[datas]}}
// 5x2-outro     : outro negocio — {unidades:[{id,nome,abre,minimos:{funcao:[7]}}], funcoes:[{id,nome}], pessoas:[{id,nome,funcao,unidade}], semFolga, domingo3, meses:{AAAA-MM:{folgas}}}
const FECHA_SEG = [0, 2, 3, 4, 5, 6];
export function default5x2Cfg() {
  const req = S.config.required || {};
  const lojas = {};
  for (const st of C.STORES) {
    const r = req[st.id] || {};
    const sem = st.id === 'coronel' ? 2 : 1;
    lojas[st.id] = { abre: [...FECHA_SEG], minimos: { atendimento: [r.atendimento ?? 1, 0, sem, sem, sem, sem, sem], manipulacao: [r.manipulacao ?? 1, 0, 1, 1, 1, 1, 1] } };
  }
  return { lojas, semFolga: [6], domingo3: true };
}
/**
 * O Firestore nao aceita lista dentro de lista. "Meu horario" (turnosDias = {dow: [[ini, fim], ...]}) e gravado como
 * {dow: ["ini|fim", ...]} e volta ao formato normal ao ler (v1.25.1; antes dava "Nested arrays are not supported").
 */
const turnosParaBanco = (t) => (t ? Object.fromEntries(Object.entries(t).map(([d, l]) => [d, (l || []).map((x) => (Array.isArray(x) ? `${x[0]}|${x[1]}` : x))])) : t);
const turnosDoBanco = (t) => (t ? Object.fromEntries(Object.entries(t).map(([d, l]) => [d, (l || []).map((x) => (typeof x === 'string' ? x.split('|') : x))])) : t);
const docParaBanco = (o) => (o && o.turnosDias ? { ...o, turnosDias: turnosParaBanco(o.turnosDias) } : o);
const docDoBanco = (o) => (o && o.turnosDias ? { ...o, turnosDias: turnosDoBanco(o.turnosDias) } : o);
/** v1.37.1: o que o Marcelo escolheu no horario do mes (fica guardado mesmo com a escala voltando para a confirmacao). */
export function horarioDoMes(doc) {
  if (!doc) return {};
  return { horarioModo: doc.horarioModo || null, horarioLoja: !!doc.horarioLoja, diaCedo: doc.diaCedo || {}, horasDia: doc.horasDia || {} };
}

export async function load5x2(mk) {
  const [doc, cfg0, docB] = await Promise.all([S.store.get(COL.sundays, `5x2-${mk}`), S.store.get(COL.sundays, '5x2-cfg'), S.store.get(COL.sundays, `5x2-${mk}-B`)]);
  const cfg = docDoBanco(cfg0);
  const base = default5x2Cfg();
  const c = cfg ? { ...base, ...cfg, lojas: { ...base.lojas, ...(cfg.lojas || {}) } } : base;
  // v1.29: meses vizinhos (a semana que vira o mes e dividida): folgas ja decididas, grupos de domingo e feriados
  const mA = C.addMonths(mk, -1), mP = C.addMonths(mk, 1);
  const [ant, prox] = await Promise.all([S.store.get(COL.sundays, `5x2-${mA}`), S.store.get(COL.sundays, `5x2-${mP}`)]);
  const viz = (x, m) => (x && x.confirmado ? { mk: m, folgas: x.folgas || null, cobre: x.cobre || {}, plano: x.plano || {}, cicloDom: x.cicloDom || 3, extras: x.extras || [], compradas: x.compradas || {}, updatedAt: x.updatedAt || null } : null); // v1.44: ciclo em que o plano foi feito
  // v1.34.9: os feriados/dias especiais do mes ficam guardados mesmo quando a escala volta para a confirmacao da equipe
  // v1.36: versao B do mes (para comparar com a oficial sem apagar nada) — so a oficial vale para os meses vizinhos
  return { cfg: c, aoVivoEm: { A: doc?.updatedAt ?? null, B: docB?.updatedAt ?? null }, // v1.45.1: o que foi lido (mesmo sem confirmar), para o ao vivo
    mes: doc && doc.confirmado ? doc : null, mesB: docB && docB.confirmado ? docB : null, extrasSalvos: (doc && doc.extras) || [], horarioSalvo: horarioDoMes(doc), // v1.37.1: modo de horario, terca e horarios a mao sobrevivem ao "alterar equipe"
    vizinhos: { ant: viz(ant, mA), prox: viz(prox, mP) } };
}
/** v1.45: cada aba aberta tem um numero — assim a propria gravacao nao recarrega a tela, mas o mesmo login em outro computador sim. */
export const SESSAO = Math.random().toString(36).slice(2, 10);
/** v1.45: escala do mes ao vivo — chama cb(doc, 'A'|'B') quando OUTRO login grava a oficial ou a versao B. */
export function watch5x2(mk, cb, conhecido = {}, versoes = ['A', 'B']) {
  if (!S.store.watch) return () => {};
  const ult = { A: conhecido.A ?? null, B: conhecido.B ?? null }; // o que a tela ja carregou: a 1a resposta igual e ignorada
  const para = versoes.map((v) => S.store.watch(COL.sundays, v === 'B' ? `5x2-${mk}-B` : `5x2-${mk}`, (doc) => {
    const em = doc?.updatedAt ?? null; if (em === ult[v]) return; ult[v] = em;
    if (!doc || doc.sessao !== SESSAO) cb(doc, v); // apagada em outro login tambem atualiza
  }));
  return () => para.forEach((f) => f && f());
}
export async function save5x2Mes(mk, data) { await S.store.set(COL.sundays, `5x2-${mk}`, { ...data, updatedAt: nowIso(), updatedBy: S.user?.id || '', sessao: SESSAO }); }
/**
 * v1.38 (Marcelo 14/12): mudar um dia da semana que vira o mes direto do mes em que ele esta olhando — grava na escala
 * do mes DONO da semana (ex.: 03/01 e da escala de dezembro). k: 'T' trabalha, 'F' folga, ou o id da loja que vai cobrir.
 * Devolve {folgas, cobre} novos do mes dono (ou null se o mes dono nao tem escala).
 */
export async function editaDiaVizinho(mk, pid, d, k) {
  const doc = await S.store.get(COL.sundays, `5x2-${mk}`);
  if (!doc || !doc.confirmado) return null;
  const folgas = { ...(doc.folgas || {}) }, cobre = { ...(doc.cobre || {}) };
  // v1.45: pessoa incluida depois (extra) ainda nao existe no mes dono — comeca de folga na semana toda, como no mes dela
  const seg = C.isoAddDays(d, -((C.weekday(d) + 6) % 7));
  const fora = !(doc.equipe || []).includes(pid) && !folgas[pid];
  const fl = new Set(fora ? [...Array(7).keys()].map((i) => C.isoAddDays(seg, i)) : folgas[pid] || []); if (k === 'F' || k === 'FC') fl.add(d); else fl.delete(d); folgas[pid] = [...fl].sort();
  const cb = { ...(cobre[pid] || {}) }; if (k !== 'T' && k !== 'F' && k !== 'FC') cb[d] = k; else delete cb[d]; cobre[pid] = cb;
  // v1.46: folga comprada = continua folga da semana (regra 5x2), mas a pessoa trabalha nesse dia
  const compradas = { ...(doc.compradas || {}) }; const cp = new Set(compradas[pid] || []); if (k === 'FC') cp.add(d); else cp.delete(d); compradas[pid] = [...cp].sort();
  const { id, ...resto } = doc; void id;
  await save5x2Mes(mk, { ...resto, folgas, cobre, compradas });
  return { folgas, cobre, compradas };
}
/** v1.48: ajusta um EXTRA na semana da virada gravada no mes dono (dias = os 7 dias). Entra na equipe dele se faltar. */
export async function ajustaExtraVizinho(mk, pid, dias, vem, desde) {
  const doc = await S.store.get(COL.sundays, `5x2-${mk}`);
  if (!doc || !doc.confirmado) return null;
  const equipe = [...(doc.equipe || [])], folgas = { ...(doc.folgas || {}) }, cobre = { ...(doc.cobre || {}) };
  const novo = !equipe.includes(pid);
  if (novo && !(vem && vem.some((d) => dias.includes(d)))) return null; // nao vem nessa semana e nem esta la: nada a fazer
  if (!novo && !(vem && vem.length)) { // sem dias escolhidos: so mexe se ainda estiver com cara de 5x2 (igual a regra do proprio mes)
    const fl = folgas[pid] || []; // so a semana da virada (dias antes do inicio da 5x2 nao tem folga gravada)
    if (dias.filter((d) => !fl.includes(d)).length <= dias.length * 0.45) return null;
  }
  if (novo) { equipe.push(pid); const todos = C.semanasDoMes(mk).flat(); folgas[pid] = todos.filter((d) => !dias.includes(d)); } // fora da semana: de folga
  const ini = new Set(dias); const resto = (folgas[pid] || []).filter((d) => !ini.has(d));
  const at = new Set(folgas[pid] || []);
  const sem = dias.filter((d) => (!novo && desde && d < desde ? at.has(d) : !(vem && vem.includes(d))));
  folgas[pid] = [...resto, ...sem].sort();
  cobre[pid] = Object.fromEntries(Object.entries(cobre[pid] || {}).filter(([d]) => !ini.has(d) || (desde && d < desde) || (vem && vem.includes(d))));
  if (!novo && JSON.stringify(folgas[pid]) === JSON.stringify([...(doc.folgas?.[pid] || [])].sort()) && JSON.stringify(cobre[pid]) === JSON.stringify(doc.cobre?.[pid] || {})) return null; // nada mudou: nao grava
  const { id, ...r } = doc; void id;
  await save5x2Mes(mk, { ...r, equipe, folgas, cobre });
  return { folgas, cobre, equipe };
}
/** v1.46: folga comprada em lote (semana da virada fica no mes dono). pares = [[pid, data]]; on=false desfaz. */
export async function compraVizinho(mk, pares, on) {
  const doc = await S.store.get(COL.sundays, `5x2-${mk}`);
  if (!doc || !doc.confirmado) return null;
  const compradas = { ...(doc.compradas || {}) };
  for (const [pid, d] of pares) { const cp = new Set(compradas[pid] || []); if (on && (doc.folgas?.[pid] || []).includes(d)) cp.add(d); else cp.delete(d); compradas[pid] = [...cp].sort(); }
  const { id, ...resto } = doc; void id;
  await save5x2Mes(mk, { ...resto, compradas });
  return compradas;
}
export async function save5x2MesB(mk, data) { await S.store.set(COL.sundays, `5x2-${mk}-B`, { ...data, updatedAt: nowIso(), updatedBy: S.user?.id || '', sessao: SESSAO }); }
export async function clear5x2Mes(mk) { await S.store.del(COL.sundays, `5x2-${mk}`); }
export async function save5x2Cfg(cfg) { await S.store.set(COL.sundays, '5x2-cfg', { ...docParaBanco(cfg), updatedAt: nowIso(), updatedBy: S.user?.id || '' }); await log('escala_5x2_ajustes', ''); }
export async function load5x2Outro() { return docDoBanco(await S.store.get(COL.sundays, '5x2-outro')) || { unidades: [], funcoes: [], pessoas: [], semFolga: [6], domingo3: true, meses: {} }; }
export async function save5x2Outro(doc) { const d = { ...doc }; delete d.id; await S.store.set(COL.sundays, '5x2-outro', { ...docParaBanco(d), updatedAt: nowIso(), updatedBy: S.user?.id || '' }); }

export async function loadSundays(mk) {
  const d = await S.store.get(COL.sundays, mk);
  S.sundays.set(mk, d || { id: mk, assignments: {} });
  return S.sundays.get(mk);
}
export async function saveSundays(mk, assignments) {
  await S.store.set(COL.sundays, mk, { assignments, updatedAt: nowIso(), updatedBy: S.user?.id || '' });
  S.sundays.set(mk, { id: mk, assignments });
  await log('escala_domingo', mk);
}
/** Quantos domingos cada pessoa ja trabalhou (meses anteriores do mesmo ano) para equilibrar a escala. */
export async function sundayHistory(mk) {
  const counts = {};
  const { y } = C.parseMonth(mk);
  for (let m = 1; m < C.parseMonth(mk).m; m++) {
    const k = C.monthKey(y, m);
    const d = S.sundays.get(k) || (await S.store.get(COL.sundays, k));
    if (!d) continue;
    for (const day of Object.values(d.assignments || {})) for (const ids of Object.values(day)) for (const id of ids) counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

// ---------- usuarios do sistema (logins) ----------
export async function listAdmins() { return (await S.store.list(COL.admins)).sort((a, b) => String(a.id).localeCompare(String(b.id))); }
export async function addAdmin(auth, id, pass, abas = ABAS.map((a) => a[0])) {
  if (typeof abas === 'string') abas = PERFIL_VIEWS[abas] || ABAS.map((a) => a[0]); // compatibilidade: perfil
  abas = ABAS.map((a) => a[0]).filter((k) => abas.includes(k));
  if (!abas.length) throw new Error('Marque pelo menos uma aba.');
  const perfil = perfilDasAbas(abas);
  if (perfil !== 'total' && !S.rulesV2) throw new Error('Para criar usuário só de Escala e Férias, atualize antes as regras do Firestore (veja o aviso nesta tela). Sem isso o banco não consegue limitar o acesso.');
  const login = String(id).trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw new Error('ID deve ter 3 a 30 caracteres: letras, números, ponto, traço ou _ (sem espaço e sem acento).');
  let uid;
  try { uid = await auth.createUser(login, pass); }
  catch (e) {
    if (e.code === 'existe') throw new Error(`O ID "${login}" já foi usado antes e continua cadastrado no Firebase (remover o acesso não apaga o login). Para liberar de novo, inclua com a MESMA senha que ele tinha. Se ninguém lembra a senha, use outro ID (ex.: ${login}2) ou apague "${login}" em Firebase → Authentication → Users.`);
    throw e;
  }
  const ja = await S.store.get(COL.admins, uid).catch(() => null);
  if (ja) throw new Error(`O ID "${login}" já está na lista de usuários.`);
  try { await S.store.set(COL.admins, uid, { id: login, uid, perfil, abas, criadoEm: nowIso(), criadoPor: S.user?.id || '' }); }
  catch (e) { throw new Error(e.code === 'permission-denied' ? 'O login foi criado, mas as regras do Firestore ainda não permitem liberar o acesso. Atualize as regras (README → “Regras do Firestore”) e clique em Incluir de novo com o mesmo ID.' : e.message); }
  await log('usuario_incluido', `${login} (${abas.join(', ')})`);
  return uid;
}
export async function setAdminPerfil(uid, perfil) {
  if (uid === S.user?.uid) throw new Error('Você não pode mudar o seu próprio acesso.');
  if (perfil !== 'total' && !S.rulesV2) throw new Error('Atualize antes as regras do Firestore.');
  await S.store.set(COL.admins, uid, { perfil }, true);
  await log('usuario_perfil', `${uid}: ${PERFIS[perfil]}`);
}
/** Troca as abas que o usuario ve (o perfil do banco acompanha: so abas livres = acesso restrito). */
export async function setAdminAbas(uid, abas) {
  if (uid === S.user?.uid) throw new Error('Você não pode mudar o seu próprio acesso.');
  abas = ABAS.map((a) => a[0]).filter((k) => abas.includes(k));
  if (!abas.length) throw new Error('Marque pelo menos uma aba.');
  const perfil = perfilDasAbas(abas);
  if (perfil !== 'total' && !S.rulesV2) throw new Error('Atualize antes as regras do Firestore.');
  await S.store.set(COL.admins, uid, { perfil, abas }, true);
  await log('usuario_abas', `${uid}: ${abas.join(', ')}`);
  return perfil;
}
export async function removeAdmin(uid) {
  if (uid === S.user?.uid) throw new Error('Você não pode remover o seu próprio acesso.');
  const a = await S.store.get(COL.admins, uid);
  await S.store.del(COL.admins, uid);
  await log('usuario_removido', a?.id || uid);
}

// ---------- configuracoes / backup ----------
export async function saveConfig(patch) {
  S.config = { ...S.config, ...patch };
  await S.store.set(COL.config, 'settings', S.config);
  await log('configuracao', Object.keys(patch).join(', '));
}

export async function importSeed(seed, { overwrite = false } = {}) {
  if (!seed || !seed.employees || !seed.months) throw new Error('Arquivo inválido: não parece o JSON de dados iniciais.');
  const ops = [];
  let nEmp = 0, nEnt = 0, nLea = 0;
  for (const e of seed.employees) {
    if (!overwrite && S.employees.some((x) => x.id === e.id)) continue;
    const { id, ...doc } = e; doc.cpf = C.cpfDigits(doc.cpf);
    ops.push({ op: 'set', col: COL.emp, id, data: doc }); nEmp++;
  }
  for (const [mk, m] of Object.entries(seed.months)) {
    if (!S.months.has(mk) || overwrite) ops.push({ op: 'set', col: COL.months, id: mk, data: { status: m.status, consumoPeriodo: m.consumoPeriodo || '', note: m.note || '', hiddenCols: ['horaExtra', 'feriado'], importedAt: nowIso() } });
    for (const e of m.entries) {
      const id = C.entryId(mk, e.empId);
      if (!overwrite && S.entries.has(id)) continue;
      ops.push({ op: 'set', col: COL.entries, id, data: { ...C.emptyEntry(mk, e.empId), ...e, month: mk } }); nEnt++;
    }
  }
  for (const l of seed.leaves || []) {
    if (!overwrite && S.leaves.some((x) => x.id === l.id)) continue;
    const { id, ...doc } = l; ops.push({ op: 'set', col: COL.leaves, id, data: doc }); nLea++;
  }
  await S.store.batch(ops);
  await log('importacao_inicial', `${nEmp} funcionários, ${nEnt} lançamentos, ${nLea} afastamentos`);
  await loadAll();
  return { nEmp, nEnt, nLea };
}

export async function exportBackup() {
  const out = { geradoEm: nowIso(), employees: S.employees, entries: [...S.entries.values()], months: [...S.months.values()], leaves: S.leaves, config: S.config };
  out.payslips = await S.store.list(COL.payslips);
  out.sundays = await S.store.list(COL.sundays);
  return out;
}

export async function loadLog(limit = 300) {
  const l = await S.store.list(COL.log);
  return l.sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, limit);
}
