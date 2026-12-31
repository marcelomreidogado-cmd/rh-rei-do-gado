// Escala 5x2 (em uso desde nov/2026; nao e mais simulacao). Dois modos: Rei do Gado (equipe real) e Outro negocio (cadastro livre).
// Calculo em calc.js (gerar5x2): dia fechado conta como folga, 1 folga fixa na semana, domingo a cada 3 semanas,
// sem folga nos dias marcados (sabado); as folgas sao planejadas olhando todas as lojas juntas, com troca de loja no
// dia (cobrir5x2). Carga horaria (carga5x2) pelo horario de funcionamento de cada loja/dia.
import * as C from '../calc.js';
import * as D from '../data.js';
import { S } from '../data.js';
import { esc, $, toast, openModal, confirmBox, alinharTabelas } from '../ui.js';
import { awayReason } from './escala.js';
import * as E from '../escalaRei.js';
import { montarFolha, htmlFolha, desenharFolha, ljDe } from './escalaFolha.js';

let root, mk, modo = 'rei', st; // st: { cfg, mes } (rei) ou { outro } (outro)
let lojaHs = null; // loja escolhida no quadro "Entradas por loja"
let sugCache = []; // sugestoes dos dias abaixo do minimo (v1.27)
let confCache = []; // v1.39: conferencia das folgas (semana com folga a mais/a menos, domingo fora do ciclo)
const FUN_REI = { atendimento: 'Atendimento', manipulacao: 'Manipulação' };
const ROT_HIBRIDO = 'Atend./Manip.';
const rotuloCat = (cat) => (cat === C.HIBRIDO ? ROT_HIBRIDO : FUN_REI[cat] || '');
/** Funcao mostrada ao lado do nome (hibrido = faz as duas). */
const rotulo = (p, m) => (C.funcoesP(p).length > 1 ? (modo === 'rei' ? ROT_HIBRIDO : 'Qualquer função') : m.funcoes[p.funcao] || '');
const ehHib = (p) => C.funcoesP(p).length > 1;
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0]; // seg..dom
const nomeCurto = (n) => { const t = String(n).trim().split(/\s+/); const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase(); return cap(t[0]) + (t[1] && !['DA', 'DE', 'DO', 'DAS', 'DOS', 'da', 'de', 'do'].includes(t[1]) ? ' ' + t[1][0].toUpperCase() + '.' : ''); };
const uid = () => Math.random().toString(36).slice(2, 9);
const limpa = (n) => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '');
let siglas = {};
/** Abreviacao unica de cada unidade (Coronel e Correas nao podem virar os dois "Cor"). */
function montaSiglas(unidades) {
  siglas = {};
  const nomes = Object.values(unidades).map((u) => limpa(u.nome));
  // v1.50 (Marcelo 30/12): siglas do Rei do Gado — Bin = Bingen, Cor = Correas, Corn = Coronel
  const FIXAS = { bingen: 'Bin', correas: 'Cor', coronel: 'Corn' };
  for (const n of nomes) { const fx = Object.entries(FIXAS).find(([k]) => n.toLowerCase().includes(k)); if (fx) siglas[n] = fx[1]; }
  const usadas = new Set(Object.values(siglas));
  for (const n of nomes) {
    if (siglas[n]) continue;
    const cands = [n.slice(0, 3), n.slice(0, 2) + n.slice(-1), n[0] + n.slice(-2), n.slice(0, 4)];
    siglas[n] = cands.find((c) => !usadas.has(c) && nomes.every((o) => o === n || o.slice(0, 3) !== c)) || n.slice(0, 4); usadas.add(siglas[n]);
  }
}
const sigla = (n) => siglas[limpa(n)] || limpa(n).slice(0, 3);
const iniciais = (n) => { const t = String(n).trim().split(/\s+/); return (t[0][0] + (t[1] && t[1].length > 2 ? t[1][0] : (t[2] || '')[0] || '')).toUpperCase(); };

let versao = 'A'; // v1.36: 'A' = escala oficial do mes · 'B' = segunda versao para comparar (nao apaga a oficial)
/** Grava o mes na versao que esta aberta. */
const salvaMes = async (data) => {
  // v1.45.1: outro login gravou enquanto esta tela estava aberta — confirma antes de passar por cima
  if (aoVivo.pend && !(await confirmBox(`${aoVivo.pend} alterou esta escala enquanto você editava. Salvar mesmo assim? A alteração de ${aoVivo.pend} será substituída pela sua.`, { okLabel: 'Salvar a minha' }))) throw Object.assign(new Error('Não salvei. A escala vai mostrar a alteração mais nova.'), { cancelado: true });
  data.updatedAt = new Date().toISOString(); data.updatedBy = S.user?.id || ''; // a barra mostra a alteracao desta aba na hora
  if (versao === 'B') data.alteradaB = !gerandoB; // v1.45.1: B recem-gerada (sem mexer) nao da aviso
  if (versao === 'B') st.mesB = data; else st.mesA = data;
  await (versao === 'B' ? D.save5x2MesB(mk, data) : D.save5x2Mes(mk, data));
  if (aoVivo.pend) { aoVivo.pend = ''; clearTimeout(aoVivo.t); aoVivo.t = null; }
};
let gerandoB = false; let pararAoVivo = null; const aoVivo = { pend: '', t: null }; // v1.45: escala ao vivo entre os logins
const ocupado = () => !!document.querySelector('.modal-bg, .modal') || !!root?.querySelector('.eq-nome:focus, input:focus, select:focus');
/** v1.45: outro login gravou a escala — recarrega (sem perder a versao aberta). Com janela aberta, espera ela fechar (1 aviso, 1 recarga). */
function recarregarAoVivo(doc) {
  if (!root || !root.isConnected || !location.hash.startsWith('#escala5x2')) { pararAoVivo?.(); pararAoVivo = null; return; }
  const quem = doc?.updatedBy || 'outro login';
  if (!aoVivo.pend) { aoVivo.pend = quem; if (ocupado()) toast(`${quem} alterou a escala — ela atualiza quando você fechar esta janela.`); }
  if (aoVivo.t) return; // ja tem uma espera
  const tenta = async () => {
    if (!aoVivo.pend) { aoVivo.t = null; return; }
    if (ocupado()) { aoVivo.t = setTimeout(tenta, 1500); return; }
    aoVivo.t = null; const q = aoVivo.pend; aoVivo.pend = '';
    const v = versao, xs = [...root.querySelectorAll('.table-wrap')].map((w) => w.scrollLeft), novo = await D.load5x2(mk);
    st = { ...novo, mesA: novo.mes }; versao = v === 'B' && novo.mesB ? 'B' : 'A'; st.mes = versao === 'B' ? novo.mesB : novo.mes;
    draw(); root.querySelectorAll('.table-wrap').forEach((w, i) => { w.scrollLeft = xs[i] || 0; });
    toast(`Escala atualizada: ${q} acabou de alterar.`);
  };
  aoVivo.t = setTimeout(tenta, 300);
}
export async function render(el, month) {
  root = el; mk = month;
  pararAoVivo?.(); pararAoVivo = null; clearTimeout(aoVivo.t); aoVivo.t = null; aoVivo.pend = '';
  try { modo = sessionStorage.getItem('5x2modo') || modo; } catch (e) { /* sem storage */ }
  if (modo === 'outro') st = { outro: await D.load5x2Outro() };
  else { st = await D.load5x2(mk); versao = 'A'; st.mesA = st.mes; const pa = D.watch5x2(mk, (doc) => recarregarAoVivo(doc), st.aoVivoEm);
    // v1.46 (testador 29/12): a semana que vira o mes e gravada no mes vizinho — ouvir a oficial dele tambem
    const pv = [st.vizinhos?.ant, st.vizinhos?.prox].filter(Boolean).map((x) => D.watch5x2(x.mk, (doc) => recarregarAoVivo(doc), { A: x.updatedAt }, ['A']));
    pararAoVivo = () => { pa(); pv.forEach((f) => f()); }; }
  draw();
}

// ---------- modelo comum (Rei do Gado ou Outro negocio) ----------
function modelo() {
  if (modo === 'outro') {
    const o = st.outro;
    const unidades = Object.fromEntries(o.unidades.map((u) => [u.id, { nome: u.nome, abre: u.abre, minimos: u.minimos || {}, horario: u.horario || {}, extras: extrasDe(u.id) }]));
    const funcoes = Object.fromEntries(o.funcoes.map((f) => [f.id, f.nome]));
    const pes = o.pessoas.filter((p) => unidades[p.unidade] && (funcoes[p.funcao] || p.funcao === '*')).map((p) => (p.funcao === '*' ? { ...p, funcao: Object.keys(funcoes)[0], funcoes: Object.keys(funcoes) } : p));
    return { unidades, funcoes, pessoas: pes, semFolga: o.semFolga || [6], domingo3: o.domingo3 !== false, folgas: o.meses?.[mk]?.folgas || null, cobre: o.meses?.[mk]?.cobre || {}, turnoMan: o.meses?.[mk]?.turnos || {}, unavailable: () => '', ciclo: 3, ...cargaCfg(o) };
  }
  const cfg = st.cfg;
  const equipe = new Set(st.mes?.equipe || []);
  const hor = horarioRei(cfg, mk); // v1.37.2: horario que vale no mes
  const unidades = Object.fromEntries(C.STORES.map((s) => [s.id, { nome: s.nome, ...cfg.lojas[s.id], horario: hor, extras: extrasDe(s.id) }]));
  const lista = equipeLista().filter((p) => equipe.has(p.id) && unidades[p.unidade] && !foraDoMes(p));
  const pessoas = lista.map((p) => ({ id: p.id, nome: p.nome, unidade: p.unidade, funcao: p.funcao === C.HIBRIDO ? 'atendimento' : p.funcao, funcoes: p.funcao === C.HIBRIDO ? ['atendimento', 'manipulacao'] : [p.funcao], podeCobrir: p.podeCobrir !== false, folgaFixa: p.folgaFixa ?? null, prefereLoja: p.prefereLoja || null, naFolga: p.naFolga || '', naFerias: p.naFerias || '', feriasReal: p.feriasReal || null, empId: p.empId || null, extra: !!p.extra }));
  const porId = Object.fromEntries(pessoas.map((p) => [p.id, p]));
  // afastamento (atestado, ferias...) so para quem veio do cadastro de funcionarios
  const ini = inicio5x2();
  const unavailable = (id, d) => {
    if (ini && d < ini) return 'antes da 5x2';
    const p = porId[id]; if (p && C.fechadoEm(unidades[p.unidade], d)) return 'feriado — loja fechada';
    return motivoAus(p, d);
  };
  // v1.29: a semana que vira o mes pertence ao mes em que comeca — os dias dela vem ao vivo da escala desse mes
  const dv = decididasViz(); let folgas = st.mes?.folgas || null, cobre = st.mes?.cobre || {}, compradas = st.mes?.compradas || {};
  if (dv && folgas) {
    const dset = new Set(dv.dias), donoDe = (d) => vizinhosOk().find((x) => semanas().some((w) => w.includes(d) && w[0].slice(0, 7) === x.mk));
    folgas = Object.fromEntries(Object.entries(folgas).map(([id, l]) => [id, dv.folgas[id] ? [...(l || []).filter((d) => !dset.has(d)), ...dv.folgas[id]].sort() : l]));
    cobre = Object.fromEntries(Object.entries(cobre).map(([id, mm]) => [id, Object.fromEntries(Object.entries(mm || {}).filter(([d]) => !dset.has(d)))]));
    compradas = Object.fromEntries([...new Set([...Object.keys(compradas), ...Object.keys(dv.compradas)])].map((id) => [id, [...(compradas[id] || []).filter((d) => !dset.has(d)), ...(dv.compradas[id] || [])].sort()]));
    for (const d of dset) { const x = donoDe(d); for (const [id, mm] of Object.entries(x?.cobre || {})) if (mm && mm[d]) (cobre[id] = cobre[id] || {})[d] = mm[d]; }
  }
  // v1.46 (Marcelo 29/12): folga comprada — conta como folga da semana (regras), mas a pessoa trabalha (cobertura da loja)
  const cpSet = new Set(Object.entries(compradas).flatMap(([id, l]) => (l || []).filter((d) => (folgas?.[id] || []).includes(d)).map((d) => `${id}|${d}`)));
  const folgasLivres = folgas && cpSet.size ? Object.fromEntries(Object.entries(folgas).map(([id, l]) => [id, (l || []).filter((d) => !cpSet.has(`${id}|${d}`))])) : folgas;
  // v1.38 (Marcelo 14/12): ferias/afastamento ja entram com quem cobre (Equipe -> "Nas ferias, quem cobre", ou a regra da folga),
  // sem precisar gerar de novo. So completa: nunca tira nem troca cobertura que ja esta na escala.
  const ausente = (id, d) => (ini && d < ini) ? '' : motivoAus(porId[id], d);
  autoFerias = new Map();
  if (folgas) {
    const antes = cobre; cobre = E.coberturaFixa({ weeks: semanas(), pessoas, unidades, folgas: folgasLivres, cobre, unavailable, ausente, soAusentes: true, bloqueado: new Set(st.mes?.semAuto || []) }).cobre;
    for (const [id, mm] of Object.entries(cobre)) for (const [d, u] of Object.entries(mm || {})) if ((antes[id] || {})[d] !== u) autoFerias.set(`${id}|${d}`, u);
  }
  return { compradas: cpSet, folgasLivres, unidades, funcoes: FUN_REI, pessoas, semFolga: cfg.semFolga || [6], domingo3: cfg.domingo3 !== false, ciclo: cicloDom(cfg), folgas, cobre, turnoMan: st.mes?.turnos || {}, plano: st.mes?.plano || {}, unavailable, inicio: ini, ...cargaCfg(cfg), horasModo: 'unico' };
}
/** Almoco e jornada semanal (vazio = 42h na transicao, 40h a partir de 16/12/2027). */
// almoco: 1h (o valor antigo "intervalo" de 75 min juntava almoco + lanche; so vale o que foi salvo depois da v1.19)
// v1.25: o lanche de 15 min e DENTRO da jornada (conta como trabalhado) -> nao desconta nada
const cargaCfg = (c) => ({ almoco: c.almocoOk ? (c.almoco ?? 60) : 60, lanche: 0, jornada: Number(c.jornada) || 0, inicioMin: c.inicioMin || '07:00', horariosPessoa: c.horariosPessoa || {} });

/**
 * Equipe da escala 5x2 (Rei do Gado): lista PROPRIA da aba (nome, loja, funcao, cobre outras lojas). Na primeira vez
 * vem com os nomes do cadastro de funcionarios; depois e editada aqui, com extras que nao sao funcionarios.
 */
function equipeLista() {
  const novo = (e) => ({ id: e.id, nome: nomeCurto(e.nome), unidade: C.workStore(e), funcao: e.categoria, podeCobrir: true, empId: e.id });
  // entra quem esta no quadro no mes (inclusive quem foi desligado DURANTE o mes: trabalha ate a data)
  const noQuadro = (e) => C.inEscala({ ...e, ativo: true }) && C.activeInMonth(e, mk) && (e.ativo !== false || !!e.demissao);
  if (!st.cfg.equipe) st.cfg.equipe = S.employees.filter(noQuadro).sort((a, b) => a.nome.localeCompare(b.nome)).map(novo);
  // v1.25: admitido depois que a lista foi criada entra sozinho na lista (fica marcado nas escalas novas)
  const tem = new Set(st.cfg.equipe.map((p) => p.empId).filter(Boolean));
  for (const e of S.employees) if (noQuadro(e) && !tem.has(e.id)) st.cfg.equipe.push(novo(e));
  return st.cfg.equipe;
}
/** Pessoa da lista que veio do cadastro e esta desligada (ou ainda nao entrou) no mes inteiro: sai da escala. */
const foraDoMes = (p) => { if (!p.empId) return false; const e = S.employees.find((x) => x.id === p.empId); return !!e && !C.activeInMonth(e, mk); };

/** Horario de funcionamento do Rei do Gado: o mesmo para todas as lojas (antes era por loja: usa o primeiro preenchido). */
const horarioBase = (cfg) => (cfg.horario && Object.keys(cfg.horario).length ? cfg.horario : (Object.values(cfg.lojas || {}).find((l) => l.horario && Object.keys(l.horario).length) || {}).horario || {});
/** v1.37.2 (Marcelo 14/12): horario das lojas pode mudar a partir de um mes (cfg.horarios = {'AAAA-MM': horario}); meses antes ficam com o anterior. */
const horarioRei = (cfg, mes = '') => E.horarioVigente(cfg.horarios, mes, horarioBase(cfg));
/** Inicio da escala 5x2 (v1.29, ex.: 2026-12-16): antes dele a aba nao planeja nada (6x1 antigo). So no Rei do Gado. */
const inicio5x2 = () => (modo === 'rei' ? st.cfg?.inicio5x2 || '' : '');
/** Semanas do mes que entram na 5x2 (sem as que terminam antes do inicio). */
const semanas = () => { const i = inicio5x2(); const w = C.semanasDoMes(mk); return i ? w.filter((x) => x[x.length - 1] >= i) : w; };
/** Aberturas extras do mes (dia em que a loja normalmente fecha): [{id, date, lojas, ini, fim, obs}] */
/** v1.44 (16/12): ciclo do domingo do Rei do Gado — 4 = trabalha 3 e folga 1 (escolha do Marcelo, padrao); 3 = trabalha 2 e folga 1. */
const cicloDom = (cfg) => (Number(cfg?.cicloDom) === 3 ? 3 : 4);
const extrasMes = () => (modo === 'rei' ? (st.mes?.extras || st.extrasSalvos) : st.outro.meses?.[mk]?.extras) || [];
/** Mes vizinho dono da semana do dia d (a semana pertence ao mes em que comeca), quando ele ja tem escala. */
const semanaDoVizinho = (d) => { const w = semanas().find((x) => x.includes(d)); const x = w && vizinhosOk().find((v) => w[0].slice(0, 7) === v.mk && (st.mes?.equipe || []).length); return x ? x.mk : null; };
/** Feriados/dias especiais do mes vizinho que caem na semana que vira o mes (v1.29). */
const extrasViz = () => { if (modo !== 'rei') return []; const meus = new Set(extrasMes().map((e) => e.date)); return [st.vizinhos?.ant, st.vizinhos?.prox].flatMap((x) => (x?.extras || []).filter((e) => !meus.has(e.date))); };
/** Mes vizinho ja gerado: dias da semana que vira o mes que ja estao decididos la, as folgas e os grupos de domingo. */
const vizinhosOk = () => [st.vizinhos?.ant, st.vizinhos?.prox].filter((x) => x && x.folgas && Object.values(x.folgas).some((l) => (l || []).length) && (!inicio5x2() || x.mk >= inicio5x2().slice(0, 7)));
// a semana pertence ao mes em que ela COMECA (segunda): a semana de 28/12 a 03/01 e decidida inteira por dezembro e
// janeiro so copia — assim ninguem fica com 1 ou 3 folgas na virada
const decididasViz = () => { const dias = [], folgas = {}, compradas = {};
  for (const x of vizinhosOk()) for (const w of semanas()) if (w[0].slice(0, 7) === x.mk) { dias.push(...w); for (const [id, l] of Object.entries(x.folgas)) (folgas[id] = folgas[id] || []).push(...(l || []).filter((d) => w.includes(d)));
    for (const [id, l] of Object.entries(x.compradas || {})) (compradas[id] = compradas[id] || []).push(...(l || []).filter((d) => w.includes(d))); }
  return dias.length ? { dias, folgas, compradas } : null; };
const gruposViz = () => { const o = {}; const N = cicloDom(st.cfg); for (const x of vizinhosOk().reverse()) for (const [id, pl] of Object.entries(x.plano || {})) { const g = pl ? E.grupoNoCiclo(pl.grupoDomingo, mk, Number(x.cicloDom) === 4 ? 4 : 3, N, x.mk < mk) : null; if (g !== null) o[id] = g; } return o; };
/**
 * v1.42 (Marcelo 16/12): "Dias com horário diferente" ficam nos Ajustes (valem para qualquer mes): abrir e fechar a loja
 * num horario num dia certo. Se a loja normalmente abre nesse dia da semana vira "Horário diferente"; se nao abre
 * (ex.: segunda), vira "Abre neste dia". Vale sobre o que estiver marcado no mes para o mesmo dia e loja.
 */
const extrasAjustes = () => (modo !== 'rei' ? [] : (st.cfg?.diasHorario || []).filter((x) => x.date && x.ini && x.fim).flatMap((x) => {
  const ls = x.lojas && x.lojas.length ? x.lojas : C.STORES.map((s) => s.id);
  const abre = (l) => (st.cfg.lojas?.[l]?.abre || []).includes(C.weekday(x.date));
  // o tipo e de cada loja: abre nesse dia -> horario diferente; nao abre -> abre neste dia
  return [['horario', ls.filter(abre)], ['extra', ls.filter((l) => !abre(l))]].filter(([, l]) => l.length).map(([tipo, lojas]) => ({ ...x, lojas, tipo, aj: true }));
}));
const extrasDe = (u) => { const o = {}; for (const x of [...extrasMes(), ...extrasViz(), ...extrasAjustes()]) if ((x.lojas || []).includes(u)) o[x.date] = { ini: x.ini, fim: x.fim, obs: x.obs || '', tipo: x.tipo || 'extra', minimos: x.minimos || null }; return o; };

// ---------- tela ----------
function draw() {
  const top = `<div class="toolbar x5-top"><strong>Escala 5x2</strong>
    <div class="seg"><button class="${modo === 'rei' ? 'on' : ''}" data-act="modo" data-m="rei">Rei do Gado</button><button class="${modo === 'outro' ? 'on' : ''}" data-act="modo" data-m="outro">Outro negócio</button></div>
    <span class="spacer"></span>
    <div class="x5-acoes"><button class="btn" data-act="ajustes">${modo === 'outro' ? '✏️ Cadastro do negócio' : '⚙ Ajustes'}</button>
    ${temEscala() ? `${modo === 'rei' ? '<button class="btn" data-act="equipe">👥 Equipe</button>' : ''}<button class="btn" data-act="extra" title="Feriado ou dia com horário diferente">📅 Feriado</button>${modo === 'rei' ? '<button class="btn" data-act="comprada">💰 Folga comprada</button>' : ''}<button class="btn" data-act="print" title="${modo === 'rei' ? 'Imprimir ou mandar imagem no WhatsApp' : 'Imprimir'}">${modo === 'rei' ? '📤 Imprimir' : '🖨 Imprimir'}</button>` : ''}</div></div>
    <div class="x5-linha2">${barraVersao()}${temEscala() && Object.keys(modelo().unidades || {}).length > 1 ? `<div class="x5-cobmodo"><span>Quem cobre outra loja:</span><div class="seg"><button class="${manual() ? '' : 'on'}" data-act="cobmodo" data-v="auto">Automático</button><button class="${manual() ? 'on' : ''}" data-act="cobmodo" data-v="manual">✋ Eu escolho</button></div>${manual() ? '<small>Clique no número da loja para escolher quem vem cobrir. Clique no dia de uma pessoa para trabalhar, folgar ou cobrir.</small>' : ''}</div>` : ''}</div>`;
  let body;
  if (modo === 'rei' && inicio5x2() && C.monthEnd(mk) < inicio5x2()) body = `<div class="empty"><p>A escala 5x2 começa em ${esc(C.fmtDMY(inicio5x2()))}.</p></div>`;
  else if (modo === 'rei' && !st.mes) body = telaEquipe();
  else if (modo === 'outro' && !(st.outro.pessoas || []).length) body = `<div class="empty"><p>Cadastre as unidades, as funções e as pessoas do negócio.</p><button class="btn primary" data-act="ajustes">✏️ Cadastrar</button></div>`;
  else body = telaEscala();
  root.innerHTML = top + body;
  lerEquipeTela = null;
  const eqb = root.querySelector('#eqbox');
  if (eqb) lerEquipeTela = editorEquipe(eqb, JSON.parse(JSON.stringify(equipeLista())), new Set(st.mes?.equipe || equipeLista().map((p) => p.id)));
  wire();
  alinharTabelas(root); // v1.48.1: dias alinhados entre as lojas (ui.js)
}
const temEscala = () => (modo === 'rei' ? !!st.mes : !!st.outro.meses?.[mk]?.folgas);

/** Passo 1 (Rei do Gado): a equipe da escala (lista da propria aba) e quem entra no mes. */
function telaEquipe() {
  return `<section class="card x5-equipe"><h2>Equipe da escala de ${esc(C.monthLabel(mk))}</h2>
    <div id="eqbox"></div>
    <div class="x5-acoes"><button class="btn primary" data-act="gerar">Confirmar e gerar escala</button></div></section>`;
}
const FUN_EQ = { atendimento: 'Atendimento', manipulacao: 'Manipulação', hibrido: 'Atend./Manip.' };
/** Editor da equipe: marca quem entra no mes, troca nome/loja/funcao, "cobre outras lojas", inclui extra, remove. */
function editorEquipe(box, lista, marcados) {
  const linhas = () => lista.map((p) => { const af = p.empId ? afastamentoNoMes(p.empId, p) : '';
    return `<tr data-eq="${esc(p.id)}"><td><input type="checkbox" class="eq-mes" ${marcados.has(p.id) ? 'checked' : ''} title="Entra na escala deste mês"></td>
      <td><input class="in eq-nome" value="${esc(p.nome)}" placeholder="Nome"><label class="eq-ex" title="Extra: trabalha só nos dias escolhidos, fora da 5x2"><input type="checkbox" class="eq-extra" ${p.extra ? 'checked' : ''}> extra</label>${af ? ` <span class="badge warn">${esc(af)}</span>` : ''}</td>
      <td><select class="in eq-loja">${C.STORES.map((s) => `<option value="${s.id}" ${p.unidade === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></td>
      <td><select class="in eq-fun">${Object.entries(FUN_EQ).map(([k, v]) => `<option value="${k}" ${p.funcao === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td class="c"><input type="checkbox" class="eq-cobre" ${p.podeCobrir !== false ? 'checked' : ''}></td>
      <td>${p.extra ? `<button type="button" class="btn sm eq-dias" data-eq-dias="${esc(p.id)}" title="Dias em que o extra vem neste mês">📅 ${esc(resumoDiasExtra(p.diasExtra, mk))}</button><select class="in eq-fixa" hidden><option value=""></option></select>` : `<select class="in eq-fixa" title="Folga fixa escolhida por você (vazio = a folga gira)"><option value="">Gira</option>${[2, 3, 4, 5].map((d) => `<option value="${d}" ${p.folgaFixa != null && Number(p.folgaFixa) === d ? 'selected' : ''}>${C.DIAS_SEM[d]}</option>`).join('')}</select>`}</td>
      <td><select class="in eq-pref" ${p.podeCobrir !== false ? '' : 'disabled'} title="Loja que essa pessoa vai cobrir primeiro">${`<option value="">${p.podeCobrir !== false ? 'Qualquer' : '—'}</option>`}${C.STORES.filter((x) => x.id !== p.unidade).map((x) => `<option value="${x.id}" ${p.prefereLoja === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></td>
      <td><select class="in eq-nafolga" title="Quando essa pessoa folga (ou sai para cobrir), quem vai para a loja dela">${modo === 'rei' ? `<option value="">Automático</option><option value="-" ${p.naFolga === '-' ? 'selected' : ''}>Ninguém (quem fica faz as duas)</option>${lista.filter((q) => q.id !== p.id && q.nome).map((q) => `<option value="${esc(q.id)}" ${p.naFolga === q.id ? 'selected' : ''}>${esc(nomeCurto(q.nome))}</option>`).join('')}` : '<option value="">Automático</option>'}</select></td>
      <td><select class="in eq-naferias" title="Nas férias ou afastamento, quem vai para a loja dela (vazio = igual à folga)">${modo === 'rei' ? `<option value="">Igual à folga</option><option value="-" ${p.naFerias === '-' ? 'selected' : ''}>Ninguém (quem fica faz as duas)</option>${lista.filter((q) => q.id !== p.id && q.nome).map((q) => `<option value="${esc(q.id)}" ${p.naFerias === q.id ? 'selected' : ''}>${esc(nomeCurto(q.nome))}</option>`).join('')}` : '<option value="">Igual à folga</option>'}</select></td>
      <td class="eq-fr">${p.empId ? `<input class="in eq-fr-ini" type="date" value="${esc(p.feriasReal?.ini || '')}" title="Sai de férias em"><input class="in eq-fr-fim" type="date" value="${esc(p.feriasReal?.fim || '')}" title="Último dia de férias">` : '—'}</td>
      <td><button type="button" class="icon-btn" data-eq-del="${esc(p.id)}" title="Tirar da lista">✕</button></td></tr>`; }).join('');
  const desenha = () => { box.innerHTML = `<div class="table-wrap"><table class="grid x5-eq"><thead><tr><th title="Entra no mês">Mês</th><th>Nome</th><th>Loja</th><th>Função</th><th title="Pode ir a outra loja cobrir folga">Cobre outras lojas</th><th title="Dia fixo de folga escolhido por você; vazio = gira">Folga fixa</th><th title="Loja que essa pessoa cobre primeiro">Prefere cobrir</th><th title="Quando essa pessoa folga, quem vai para a loja dela">Na folga, quem cobre</th><th title="Nas férias ou afastamento, quem vai para a loja dela">Nas férias, quem cobre</th><th title="Se as férias no cadastro estão adiantadas (para não vencer), coloque aqui as datas em que a pessoa sai de verdade — a escala usa estas">Férias de verdade</th><th></th></tr></thead><tbody>${linhas()}</tbody></table></div>
    <button type="button" class="btn sm" data-eq-add="1">＋ Incluir extra</button>`; };
  const ler = () => {
    for (const tr of box.querySelectorAll('tr[data-eq]')) {
      const p = lista.find((x) => x.id === tr.dataset.eq); if (!p) continue;
      p.nome = tr.querySelector('.eq-nome').value.trim(); p.unidade = tr.querySelector('.eq-loja').value; p.funcao = tr.querySelector('.eq-fun').value;
      p.podeCobrir = tr.querySelector('.eq-cobre').checked;
      const ex = tr.querySelector('.eq-extra'); if (ex) p.extra = ex.checked; // v1.48: qualquer um pode ser extra (Thamires)
      const pf = tr.querySelector('.eq-pref').value; p.prefereLoja = p.podeCobrir && pf && pf !== p.unidade ? pf : null;
      const nf = tr.querySelector('.eq-nafolga'); p.naFolga = nf ? nf.value : '';
      const nfe = tr.querySelector('.eq-naferias'); p.naFerias = nfe ? nfe.value : ''; // v1.38
      const fri = tr.querySelector('.eq-fr-ini'), frf = tr.querySelector('.eq-fr-fim'); // v1.38.1: ferias de verdade
      p.feriasReal = fri && frf && fri.value && frf.value && fri.value <= frf.value ? { ini: fri.value, fim: frf.value } : null;
      const fx = tr.querySelector('.eq-fixa').value; p.folgaFixa = fx === '' ? null : Number(fx); // v1.30: quem escolhe é o Marcelo
      if (tr.querySelector('.eq-mes').checked) marcados.add(p.id); else marcados.delete(p.id);
    }
  };
  box.onchange = (ev) => { if (ev.target.closest('.eq-extra')) { ler(); desenha(); return; } const c = ev.target.closest('.eq-cobre'); if (!c) return; const pr = c.closest('tr').querySelector('.eq-pref'); pr.disabled = !c.checked; pr.options[0].textContent = c.checked ? 'Qualquer' : '—'; };
  box.onclick = (ev) => {
    const dx = ev.target.closest('[data-eq-dias]');
    if (dx) { ler(); const p = lista.find((x) => x.id === dx.dataset.eqDias); if (p) abrirDiasExtra(p, () => desenha()); return; }
    const add = ev.target.closest('[data-eq-add]'), del = ev.target.closest('[data-eq-del]');
    if (!add && !del) return;
    ler();
    if (add) { const p = { id: 'x' + uid(), nome: '', unidade: C.STORES[0].id, funcao: 'atendimento', podeCobrir: true, extra: true }; lista.push(p); marcados.add(p.id); desenha(); const ins = box.querySelectorAll('.eq-nome'); ins[ins.length - 1]?.focus(); }
    else { const k = lista.findIndex((x) => x.id === del.dataset.eqDel); if (k >= 0) { marcados.delete(lista[k].id); lista.splice(k, 1); } desenha(); }
  };
  desenha();
  return () => { ler(); return { lista: lista.filter((p) => p.nome), marcados: new Set([...marcados].filter((id) => lista.some((p) => p.id === id && p.nome))) }; };
}
/**
 * v1.48 (Marcelo 30/12): dias em que o EXTRA vem no mes, escolhidos na Equipe — semanais (ex.: todo sabado) valem
 * para os proximos meses; datas avulsas valem so no mes. Ao gerar (ou "Salvar sem refazer"), ele ja entra trabalhando
 * nesses dias e de folga nos outros. diasExtra = { semana: [0..6], datas: { 'AAAA-MM': [iso] }, fora: { 'AAAA-MM': [iso] } }
 */
export function diasDoExtra(dx, mesK, dias) {
  if (!dx) return null;
  const sem = new Set(dx.semana || []), mais = new Set(dx.datas?.[mesK] || []), menos = new Set(dx.fora?.[mesK] || []);
  if (!sem.size && !mais.size) return null;
  return new Set(dias.filter((d) => (sem.has(C.weekday(d)) || mais.has(d)) && !menos.has(d)));
}
function resumoDiasExtra(dx, mesK) {
  const sem = (dx?.semana || []).map((w) => C.DIAS_SEM[w].slice(0, 3).toLowerCase());
  const n = (dx?.datas?.[mesK] || []).length;
  return sem.length || n ? [sem.length ? `todo ${sem.join('/')}` : '', n ? `+${n} dia(s)` : ''].filter(Boolean).join(' ') : 'Dias que vem';
}
function abrirDiasExtra(p, depois) {
  const dias = semanas().flat(); const ini = inicio5x2();
  const dx = JSON.parse(JSON.stringify(p.diasExtra || { semana: [], datas: {}, fora: {} }));
  dx.datas = dx.datas || {}; dx.fora = dx.fora || {}; dx.semana = dx.semana || [];
  const ativos = () => diasDoExtra(dx, mk, dias) || new Set();
  const corpo = () => `<div class="x5-ops">${[2, 3, 4, 5, 6, 0].map((w) => `<label class="inline"><input type="checkbox" data-dxw="${w}" ${dx.semana.includes(w) ? 'checked' : ''}> todo ${esc(C.DIAS_SEM[w].toLowerCase())}</label>`).join('')}</div>
    <div class="dx-cal">${semanas().map((w) => `<div class="dx-sem">${w.map((d) => { const off = (ini && d < ini) || C.weekday(d) === 1 || !!semanaDoVizinho(w[0]); /* semana da virada: marque no mes dela */ return `<label class="dx-d ${ativos().has(d) ? 'on' : ''} ${off ? 'off' : ''}" ${semanaDoVizinho(w[0]) ? `title="Semana de ${esc(C.monthLabel(semanaDoVizinho(w[0])))} — mude lá; o "todo …" já vale"` : ''}><input type="checkbox" data-dxd="${d}" ${ativos().has(d) ? 'checked' : ''} ${off ? 'disabled' : ''}><small>${esc(C.DIAS_SEM[C.weekday(d)].slice(0, 3))}</small> ${esc(C.fmtDM(d))}</label>`; }).join('')}</div>`).join('')}</div>
    <p class="muted small">"Todo …" vale também para os próximos meses. Os dias marcados um a um valem só para ${esc(C.monthLabel(mk))}.</p>`;
  openModal({
    title: `Dias do extra — ${p.nome || 'extra'}`, body: '<div id="dxbox"></div>',
    onMount: (m) => { const box = m.$('#dxbox'); const pinta = () => { box.innerHTML = corpo(); }; pinta();
      box.onchange = (ev) => { const w = ev.target.dataset.dxw, d = ev.target.dataset.dxd;
        if (w != null) { const n = Number(w); dx.semana = ev.target.checked ? [...new Set([...dx.semana, n])] : dx.semana.filter((x) => x !== n);
          if (!ev.target.checked) dx.fora[mk] = (dx.fora[mk] || []).filter((x) => C.weekday(x) !== n); }
        else if (d) { const on = ev.target.checked, sem = dx.semana.includes(C.weekday(d));
          const add = new Set(dx.datas[mk] || []), rem = new Set(dx.fora[mk] || []);
          if (on) { rem.delete(d); if (!sem) add.add(d); } else { add.delete(d); if (sem) rem.add(d); }
          dx.datas[mk] = [...add].sort(); dx.fora[mk] = [...rem].sort(); }
        pinta(); }; },
    actions: [{ label: 'Cancelar' }, { label: 'Usar estes dias', kind: 'primary', onClick: () => { p.diasExtra = dx; depois(); } }],
  });
}
let lerEquipeTela = null;
async function salvaEquipe(lista, marcados) {
  st.cfg = { ...st.cfg, equipe: lista };
  await D.save5x2Cfg(st.cfg);
  return [...marcados];
}
function abrirEquipe() {
  const lista = JSON.parse(JSON.stringify(equipeLista()));
  const marcados = new Set(st.mes?.equipe || []);
  let ler = null;
  openModal({
    title: `Equipe da escala — ${C.monthLabel(mk)}`, wide: true, body: '<div id="eqmodal"></div><p class="muted small">"Salvar sem refazer" guarda os dados e inclui ou tira alguém (como um extra) sem mexer no resto da escala — quem entra vem de folga e você marca os dias de trabalho na grade. "Gerar de novo" refaz o mês inteiro.</p>',
    onMount: (m) => { ler = editorEquipe(m.$('#eqmodal'), lista, marcados); },
    actions: [{ label: 'Cancelar' }, { label: 'Salvar sem refazer a escala', onClick: async () => {
      // v1.38.1 (14/12): mudar quem cobre, ferias de verdade, nome, preferencia... SEM apagar os ajustes a mao do mes
      const r = ler(); const antes = new Set(st.mes?.equipe || []);
      // v1.45 (Marcelo 21/12): incluir um extra (ou tirar alguem) SEM refazer o mes — quem entra vem com folga em todos
      // os dias e ele marca na grade os dias em que trabalha; quem sai some so dele. O resto da escala fica igual.
      const dxAntes = Object.fromEntries(equipeLista().map((x) => [x.id, JSON.stringify(x.diasExtra || null) + (x.extra ? '|x' : '')])); // v1.48 (virar extra tambem conta)
      const ids = await salvaEquipe(r.lista, r.marcados);
      const novos = ids.filter((id) => !antes.has(id)), saiu = [...antes].filter((id) => !r.marcados.has(id));
      const ini = inicio5x2(), dias = semanas().flat().filter((d) => !ini || d >= ini);
      const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
      // v1.48: extra que mudou (dias, virou extra) ou que ainda esta com cara de 5x2 (Thamires) — ajusta sozinho, sem mexer no que ja passou
      const extras = r.lista.filter((x) => x.extra && ids.includes(x.id));
      const ajustar = (doc) => { const fo = { ...(doc?.folgas || {}) }, co = { ...(doc?.cobre || {}) }; const mud = [];
        for (const x of extras) {
          const nv = !antes.has(x.id), vem = diasDoExtra(x.diasExtra, mk, dias), at = fo[x.id];
          const desde = nv ? '' : hoje; const alvo = E.folgasDoExtra({ dias, vem, atual: at, cobre: co[x.id], desde });
          const mudou = JSON.stringify(x.diasExtra || null) + '|x' !== (dxAntes[x.id] ?? 'null');
          const difere = JSON.stringify([...(at || [])].filter((d) => dias.includes(d)).sort()) !== JSON.stringify(alvo.folgas);
          if (nv || mudou || (vem && difere) || (!vem && E.extraPareceCincoPorDois(dias, at))) { if (difere || nv) mud.push(x); fo[x.id] = [...(at || []).filter((d) => !dias.includes(d)), ...alvo.folgas].sort(); co[x.id] = alvo.cobre; }
        }
        for (const id of saiu) { delete fo[id]; delete co[id]; }
        return { fo, co, mud }; };
      if (st.mes?.folgas) {
        const { fo, co, mud } = ajustar(st.mes);
        const vira = mud.length || novos.length || saiu.length;
        if (vira) { st.mes.equipe = ids; await salvar(fo, co); }
        if (versao === 'B' && st.mesA?.folgas && extras.length) { const a = ajustar(st.mesA); if (a.mud.length || saiu.length) { st.mesA = { ...st.mesA, folgas: a.fo, cobre: a.co }; await D.save5x2Mes(mk, st.mesA); } } // a A acompanha os dias do extra
        // semana da virada que e do mes vizinho: grava la (aparece igual nos dois meses)
        let viz = 0;
        for (const w of semanas()) { const dono = semanaDoVizinho(w[0]); if (!dono) continue;
          for (const x of extras) { const vem = diasDoExtra(x.diasExtra, dono, w); const rr = await D.ajustaExtraVizinho(dono, x.id, w, vem ? [...vem] : null, antes.has(x.id) ? hoje : ''); if (rr) viz++; } }
        if (viz) { const v = versao; await render(root, mk); if (v === 'B' && st.mesB) { versao = 'B'; st.mes = st.mesB; } }
        draw();
        if (vira || viz) {
          const nome = (id) => r.lista.find((x) => x.id === id)?.nome || '';
          const comDias = novos.filter((id) => diasDoExtra(r.lista.find((x) => x.id === id)?.diasExtra, mk, dias));
          toast(novos.length ? `${novos.map(nome).join(', ')} ${novos.length > 1 ? 'entraram' : 'entrou'} na escala${comDias.length === novos.length ? ' nos dias escolhidos' : ' — clique nos dias em que vai trabalhar'}.` : mud.length ? `Dias de ${mud.map((x) => x.nome).join(', ')} ajustados (o que já passou ficou igual).` : 'Equipe salva. Só quem saiu foi tirado da escala.');
          return;
        }
      }
      draw(); toast('Equipe salva. A escala do mês não foi refeita.');
    } }, { label: 'Salvar e gerar de novo', kind: 'primary', onClick: async () => {
      const r = ler(); if (!r.marcados.size) { toast('Marque pelo menos uma pessoa.', 'err'); return false; }
      if (st.mes?.folgas && !(await confirmBox('Gerar de novo refaz a escala do mês e apaga os ajustes feitos à mão. Continuar?', { okLabel: 'Gerar de novo' }))) return false;
      const ids = await salvaEquipe(r.lista, r.marcados);
      st.mes = { ...(st.mes || {}), equipe: ids }; await gerar(ids);
    } }],
  });
}

/** Afastamento do funcionario dentro do mes, em texto curto (ex.: "atestado até 10/12"). */
/**
 * v1.38.1 (Marcelo 14/12): ferias "de verdade" na escala. No cadastro as ferias podem estar adiantadas (para nao vencer),
 * mas a pessoa sai em outra data — ex.: Gustavo H. registrado em 30/12, sai de verdade em 11/01. Com feriasReal {ini, fim}
 * na Equipe, a escala usa essas datas e ignora as ferias do cadastro perto delas (45 dias). Atestado/licenca continuam.
 */
function motivoAus(p, d) {
  if (!p?.empId) return '';
  return E.ausenciaReal(awayReason(p.empId, d), d, p.feriasReal);
}
function afastamentoNoMes(id, pessoa = null) {
  const dias = []; for (let d = C.monthStart(mk); d <= C.monthEnd(mk); d = C.isoAddDays(d, 1)) { const w = pessoa ? motivoAus(pessoa, d) : awayReason(id, d); if (w && w !== 'fora do quadro') dias.push([d, w]); }
  if (!dias.length) return '';
  const [d0, w0] = dias[0], dl = dias[dias.length - 1][0];
  return dias.length === C.daysInMonth(mk) ? `${w0} o mês todo` : `${w0} ${C.fmtDM(d0)}${dl !== d0 ? ' a ' + C.fmtDM(dl) : ''}`;
}

/** Passo 2: a escala do mes. */
function telaEscala() {
  const m = modelo();
  const weeks = semanas();
  if (!weeks.length) return `<div class="empty"><p>A escala 5x2 começa em ${esc(C.fmtDMY(inicio5x2()))}.</p></div>`;
  if (!m.folgas) return `<div class="empty"><button class="btn primary" data-act="gerar">Gerar escala de ${esc(C.monthLabel(mk))}</button></div>`;
  const sozinho = modo === 'rei' ? E.coberturaFixa({ weeks, pessoas: m.pessoas, unidades: m.unidades, folgas: (m.folgasLivres || m.folgas), cobre: m.cobre, unavailable: m.unavailable }).sozinho : new Set(); // v1.36
  const perdoa = new Set(sozinho);
  const perdoaGrade = new Set(sozinho); // v1.36.2: a grade perdoa so a primeira funcao com falta na loja/dia (igual ao resumo)
  const faltas = C.faltas5x2({ weeks, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgasLivres || m.folgas, cobre: m.cobre, unavailable: m.unavailable, inicio: m.inicio }).filter((x) => x.date.slice(0, 7) === mk).map((x) => { const k = `${x.unidade}|${x.date}`; if (x.falta !== 1 || !perdoa.has(k)) return x; perdoa.delete(k); return { ...x, falta: 0 }; }).filter((x) => x.falta > 0); // quem fica faz as duas: perdoa 1 pessoa por loja/dia, so onde falta exatamente 1 (igual a grade)
  const dias = []; for (let d = C.monthStart(mk) > weeks[0][0] ? C.monthStart(mk) : weeks[0][0]; d <= C.monthEnd(mk); d = C.isoAddDays(d, 1)) if (d.slice(0, 7) === mk) dias.push(d);
  const avisos = modo === 'rei' ? [] : C.gerar5x2({ weeks, pessoas: m.pessoas, unidades: m.unidades, semFolga: m.semFolga, domingo3: m.domingo3, unavailable: m.unavailable }).avisos;
  const comp = modo === 'rei' && ['comp', 'unico'].includes(m.horasModo);
  const unico = modo === 'rei' && m.horasModo === 'unico';
  const temHorario = Object.values(m.unidades).some((u) => Object.values(u.horario || {}).some((h) => h && h[0] && h[1]));
  // turnos sugeridos: horario da loja do dia + entrada mais cedo para fechar a jornada semanal (42h/40h)
  // turnos do dia: loja longa (ex.: shopping 10h-22h) = abertura + fechamento; ou o "Meu horário" do Marcelo
  const tz = turnosCtx(m, weeks);
  const carga = !temHorario ? null : unico ? E.horarioUnico({ weeks, mk, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, cobre: m.cobre, unavailable: m.unavailable, almoco: m.almoco, jornada: m.jornada, inicio: m.inicio, horasDia: st.mes?.horasDia || {}, igualLoja: modoHorario() === 'loja', diaCedo: modoHorario() === 'dia' ? diaCedoMes(m) : null, domingo3: m.domingo3}) : comp ? E.horasCompensatoria({ weeks, mk, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, cobre: m.cobre, unavailable: m.unavailable, almoco: m.almoco, jornada: m.jornada, inicioMin: m.inicioMin, turnoDe: tz.turnoDe, inicio: m.inicio }) : C.turnos5x2({ weeks, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, cobre: m.cobre, unavailable: m.unavailable, almoco: m.almoco, lanche: m.lanche, jornada: m.jornada, horariosPessoa: m.horariosPessoa, inicioMin: m.inicioMin, turnoDe: tz.turnoDe });
  st._carga = carga; // v1.35: o clique no dia mostra o horario atual
  if (carga && modo === 'rei') E.garanteAbertura({ weeks, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, cobre: m.cobre, unavailable: m.unavailable, carga, almoco: m.almoco });
  // v1.39 (15/12): a escala se confere sozinha — semanas deste mes (as que comecam nele) e domingo no ciclo com o mes anterior
  const minhas = weeks.filter((w) => w[0].slice(0, 7) === mk);
  // m.folgas ja traz a semana que vira o mes atualizada do mes dono; do mes anterior entra o resto (antes dessa semana)
  const fTodas = { ...m.folgas }; for (const [id, l] of Object.entries(st.vizinhos?.ant?.folgas || {})) fTodas[id] = [...new Set([...(l || []).filter((d) => d < weeks[0][0]), ...(m.folgas[id] || [])])];
  // pedido 15/12: puxar tambem a ultima semana do mes anterior (a que vira o mes) — o Aplicar grava na escala dona dela
  const viradas = weeks.filter((w) => w[0].slice(0, 7) !== mk && semanaDoVizinho(w[0]));
  // v1.44: domingo que devia ser de folga (pelo ciclo, contando o mes anterior) e a pessoa trabalha: verde na grade
  const devia = modo === 'rei' ? E.domingosDevidos({ pessoas: m.pessoas, folgasTodas: fTodas, dias: weeks.flat(), unavailable: m.unavailable, unidades: m.unidades, inicio: m.inicio, ciclo: m.ciclo }) : new Set();
  confCache = modo === 'rei' ? [...E.conferirSemanas({ weeks: viradas, pessoas: m.pessoas, unidades: m.unidades, folgas: fTodas, unavailable: m.unavailable, inicio: m.inicio }).map((x) => ({ ...x, dono: semanaDoVizinho(x.semana) })),
    ...E.conferirSemanas({ weeks: minhas, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, unavailable: m.unavailable, inicio: m.inicio }),
    ...E.cicloDomingo({ weeks: minhas, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, folgasTodas: fTodas, unavailable: m.unavailable, inicio: m.inicio, ciclo: m.ciclo })] : [];
  const resumo = resumoConfere(m) + resumoFaltas(faltas, m, avisos) + (carga ? resumoCarga(carga, m) : '') + (carga && modo === 'rei' ? resumoAbertura(carga, m, dias) : '');
  montaSiglas(m.unidades);
  // depois de cada domingo (e no fim do mes) uma coluna com as horas da semana: quanto fez, quanto falta ou passa
  // v1.40 (Marcelo 15/12): a semana que vira o mes aparece INTEIRA (segunda a domingo) nos dois meses — espelho: em dezembro
  // aparecem 01 a 03/01 e em janeiro 28 a 31/12. Mexer em qualquer um dos dois grava na escala dona da semana.
  const diasG = modo === 'rei' ? weeks.flat() : dias; // Outro negocio (FINI) nao tem mes dono da semana: fica como era
  const fimSem = new Set(diasG.filter((d, i) => C.weekday(d) === 0 || i === diasG.length - 1));
  const diasCols = carga ? diasG.flatMap((d) => (fimSem.has(d) ? [d, 'S' + d] : [d])) : diasG;
  const segDe = (d) => C.isoAddDays(d, -((C.weekday(d) + 6) % 7));
  const semCol = (tipo, d, p) => {
    if (tipo === 'th') return `<th class="ws" title="Horas da semana de ${C.fmtDM(segDe(d))} (meta ${C.metaSemanal(segDe(d), m.jornada)}h)"><small>sem.</small>h</th>`;
    const s = tipo === 'p' && carga?.[p.id] ? carga[p.id].semanas.find((x) => x.inicio === segDe(d)) : null;
    if (!s) return '<td class="ws"></td>';
    // v1.29: dias antes do inicio da 5x2 e feriado com a loja fechada nao sao afastamento
    const mot = (weeks.find((w) => w[0] === s.inicio) || []).map((x) => m.unavailable(p.id, x)).filter(Boolean);
    const afReal = mot.some((x) => x !== 'antes da 5x2' && !x.startsWith('feriado'));
    if (afReal && !s.normais) return '<td class="ws af" title="Afastado na semana">A</td>';
    if (!s.dias && !s.especiais) return '<td class="ws">—</td>';
    const dif = Math.round((s.normais - s.meta) * 100) / 100;
    const cls = afReal || s.comp ? 'info' : PASSA(dif) ? 'passa' : FALTA(dif) ? 'falta' : 'ok';
    const tip = `Semana de ${C.fmtDM(s.inicio)}: ${C.fmtH(s.normais)} de ${C.fmtH(s.meta)}${s.comp ? ' · compensatória: o mês fecha a média' : PASSA(dif) || FALTA(dif) ? ` — ${dif < 0 ? 'faltam' : 'passam'} ${C.fmtH(Math.abs(dif))}` : ' ✓'}${s.especiais ? ` · + ${C.fmtH(s.especiais)} em feriado/dia extra (pago à parte)` : ''}${s.dias < 5 ? ` · ${s.dias} dia(s) de trabalho, meta proporcional` : ''}${afReal ? ' · afastado em parte da semana' : mot.includes('antes da 5x2') ? ' · semana em que a 5x2 começa: meta proporcional aos dias' : mot.length ? ' · feriado com a loja fechada: meta proporcional aos dias' : ''}${s.proprio ? ' · horário próprio' : ''}`;
    const sub = s.comp ? '' : cls === 'falta' || cls === 'passa' ? `<small>${dif < 0 ? '−' : '+'}${esc(C.fmtH(Math.abs(dif)))}</small>` : s.especiais ? `<small class="wfer">+${esc(C.fmtH(s.especiais))} fer.</small>` : s.dias < 5 && s.dias > 0 ? `<small class="wfer">${s.dias} dias</small>` : '';
    return `<td class="ws ${cls}" title="${esc(tip)}">${esc(C.fmtH(s.normais))}${sub}</td>`;
  };
  const ajD = extrasAjustes().filter((x) => semanas().some((w) => w.includes(x.date)));
  const coberto = (x) => (x.lojas || []).every((l) => ajD.some((a) => a.date === x.date && a.lojas.includes(l))); // so esconde se os Ajustes cobrem todas as lojas desse dia
  const ext = [...extrasMes().filter((x) => x.date >= C.monthStart(mk) && !coberto(x)), ...extrasViz().filter((x) => semanas().some((w) => w.includes(x.date)) && !coberto(x)).map((x) => ({ ...x, viz: true })), ...ajD].sort((a, b) => a.date.localeCompare(b.date));
  const linhaExtras = ext.length ? `<div class="x5-extras">${ext.map((x) => `<span class="x5-ext ${x.tipo === 'feriado' || x.tipo === 'fechado' ? 'fer' : ''}"><b>${x.tipo === 'feriado' ? 'Feriado' : x.tipo === 'fechado' ? 'Fechada' : x.tipo === 'horario' ? 'Horário' : 'Abre'} ${C.DIAS_SEM[C.weekday(x.date)]} ${C.fmtDM(x.date)}</b> · ${esc((x.lojas || []).map((l) => m.unidades[l]?.nome || l).join(', '))}${x.ini && x.fim ? ` · ${esc(curtoH(x.ini))}–${esc(curtoH(x.fim))}` : ''}${x.minimos && (x.minimos.atendimento || x.minimos.manipulacao) ? ` · mín. ${x.minimos.atendimento ?? '–'} atend. + ${x.minimos.manipulacao ?? '–'} manip.` : ''}${x.obs ? ` · <i>${esc(x.obs)}</i>` : ''} ${x.aj ? ' <small>(Ajustes)</small>' : x.viz ? '' : `<button class="icon-btn" data-act="rmextra" data-id="${esc(x.id)}" title="Tirar">✕</button>`}</span>`).join('')}</div>` : '';
  return `${resumo}${linhaExtras}${carga && unico ? painelPessoas(m, carga) : ''}${temHorario ? painelHorario(m, weeks, ext) : ''}${carga && !unico ? painelLojas(m, weeks, carga) : ''}
    ${Object.entries(m.unidades).map(([u, un]) => {
      const gente = m.pessoas.filter((p) => p.unidade === u).sort((a, b) => ehHib(a) - ehHib(b) || Object.keys(m.funcoes).indexOf(a.funcao) - Object.keys(m.funcoes).indexOf(b.funcao) || a.nome.localeCompare(b.nome));
      if (!gente.length) return '';
      const aD = (d) => C.abreEm(un, d); // aberta na data (dia normal ou abertura extra)
      const nd = (d) => C.unidadesNoDia(m.unidades, d)[u];
      const contaSem = (p) => weeks.map((w) => w.filter((d) => !C.fechadoEm(un, d) && (!aD(d) || (m.folgas[p.id] || []).includes(d) || (m.unavailable(p.id, d) && m.unavailable(p.id, d) !== 'antes da 5x2'))).length);
      return `<section class="store x5"><h2>${esc(un.nome)}</h2><div class="table-wrap"><table class="x5grid"><thead><tr><th class="nm"></th>${diasCols.map((d) => { if (d[0] === 'S') return semCol('th', d.slice(1)); const w = C.weekday(d); const ab = aD(d); const ex = (un.extras || {})[d]; const h = (nd(d).horario || {})[w]; const hTxt = ab && h && h[0] && h[1] ? `${h[0]}–${h[1]}` : '';
        return `<th class="${ab ? '' : 'fech'} ${ex && ex.tipo !== 'horario' ? (ex.tipo === 'extra' ? 'extra' : 'feriado') : ''} ${w === 1 ? 'sem' : ''} ${w === 0 ? 'dom' : ''} ${d.slice(0, 7) !== mk ? 'om' : ''}" title="${d.slice(0, 7) !== mk ? `Espelho de ${esc(C.monthLabel(d.slice(0, 7)))} — a semana que vira o mês aparece inteira nos dois meses. ` : ''}${ab ? `${ex ? (ex.tipo === 'feriado' ? 'Feriado' : ex.tipo === 'horario' ? 'Horário diferente' : 'Abertura extra') : 'Aberta'}${hTxt ? ` ${hTxt}` : ''}${ex?.obs ? ` — ${ex.obs}` : ''}` : ex?.tipo === 'fechado' ? `Feriado — loja fechada${ex.obs ? ` — ${ex.obs}` : ''}` : 'fechado'}"><small>${C.DIAS_SEM[w][0]}</small>${d.slice(8)}</th>`; }).join('')}<th class="tt" title="Folgas no mês (contando o dia em que a loja fecha)">Folgas</th><th class="tt" title="Domingos de folga no mês">Dom.</th>${comp ? '<th class="tt" title="Horas no mês (compensatória: média de 42h por semana)">Mês</th>' : ''}</tr></thead><tbody>
      ${gente.map((p) => { const fs = (m.folgas[p.id] || []).filter((d) => d.slice(0, 7) === mk);
        const ruins = weeks.map((w, i) => ({ w, n: contaSem(p)[i] })).filter((x) => x.n !== 2 && x.w.every((d) => !m.unavailable(p.id, d) || C.fechadoEm(un, d) || m.unavailable(p.id, d) === 'antes da 5x2'));
        const sab = fs.filter((d) => m.semFolga.includes(C.weekday(d)));
        const avisos = p.extra ? [] : [...ruins.map((x) => `semana de ${C.fmtDM(x.w[0])}: ${x.n} folga(s)`), ...sab.map((d) => `folga em ${C.DIAS_SEM_LONGO[C.weekday(d)].toLowerCase()} ${C.fmtDM(d)}`)];
        const cg = carga?.[p.id];
        return `<tr><td class="nm" data-hp="${esc(p.id)}" title="${esc(p.nome)}${carga ? ' — clique para um horário próprio' : ''}">${esc(nomeCurto(p.nome))} <small>${esc(rotulo(p, m))}</small>${p.extra ? ' <span class="badge info" title="Extra: trabalha só nos dias marcados">extra</span>' : ''}${(m.horariosPessoa[p.id] && Object.keys(m.horariosPessoa[p.id]).length) ? ' <small class="x5-hp" title="Tem horário próprio">⏱</small>' : ''}${avisos.length ? ` <span class="x5-av" title="${esc(avisos.join('\n'))}">⚠</span>` : ''}</td>${diasCols.map((d) => { if (d[0] === 'S') return semCol('p', d.slice(1), p); const w = C.weekday(d); const sem = w === 1 ? 'sem' : ''; const dom = w === 0 ? `dom ${devia.has(`${p.id}|${d}`) ? 'devia' : ''}` : '';
        if (C.fechadoEm(un, d)) return `<td class="fech fer ${sem}" title="Feriado — loja fechada (não conta como folga)">Fe</td>`;
        if (!aD(d)) return `<td class="fech ff ${sem}" title="Folga — loja fechada">F</td>`;
        const af = m.unavailable(p.id, d);
        if (af === 'antes da 5x2') return `<td class="pre ${sem} ${dom}" title="Antes do início da 5x2 (${esc(C.fmtDM(m.inicio))})">·</td>`;
        if (af) return `<td class="af ${sem} ${dom}" title="${esc(af)}">Af</td>`;
        const f = (m.folgas[p.id] || []).includes(d);
        const vai = (m.cobre[p.id] || {})[d];
        const tn = cg?.dias[d];
        if (f && m.compradas?.has(`${p.id}|${d}`) && !(vai && m.unidades[vai])) return `<td class="c fcomp ${sem} ${dom}" data-p="${esc(p.id)}" data-d="${d}" title="Folga comprada — trabalha neste dia e recebe; já conta como folga da semana. Clique para mudar">FC</td>`; // v1.46
        if (vai && m.unidades[vai]) return `<td class="c cob ${ljDe(m.unidades[vai].nome)} ${sem} ${dom}" data-p="${esc(p.id)}" data-d="${d}" title="Cobrindo ${esc(m.unidades[vai].nome)}${tn ? ` · ${tn.ini}–${tn.fim} (${C.fmtH(tn.horas)})` : ''} — clique para mudar">${esc(sigla(m.unidades[vai].nome))}</td>`;
        // hibrido trabalhando: mostra se no dia faz atendimento (a) ou manipulacao (m)
        const papel = !f && ehHib(p) ? C.contagem5x2({ pessoas: m.pessoas, unidade: u, unidades: m.unidades, d, folgas: (m.folgasLivres || m.folgas), cobre: m.cobre, unavailable: m.unavailable }).papel[p.id] : '';
        const pTxt = papel ? (m.funcoes[papel] || papel) : '';
        const hd = tn?.horas || 0; const hx = hd > C.MAX_DIARIO;
        const kT = !f ? tz.k(u, d) : 0; const iT = kT > 1 ? (tz.atrib[p.id] || {})[d] ?? 0 : -1;
        if (iT >= 0) return `<td class="c tn t${iT === 0 ? 'a' : iT === kT - 1 ? 'f' : 'm'} ${hx ? 'hx' : ''} ${sem} ${dom}" data-p="${esc(p.id)}" data-d="${d}" title="${esc(C.NOMES_TURNO(kT)[iT])}${tn ? ` ${tn.ini}–${tn.fim} · ${C.fmtH(hd)} de trabalho` : ''}${pTxt ? ` · faz ${esc(pTxt.toLowerCase())}` : ''} — clique para mudar">${esc(C.SIGLA_TURNO(kT)[iT])}</td>`;
        const tTxt = tn && !f ? `${tn.ini}–${tn.fim} · ${C.fmtH(hd)} (almoço ${m.almoco} min)${tn.cedo ? ' · entra mais cedo para fechar a jornada' : ''} · ` : '';
        return `<td class="c ${f ? 'f' : ''} ${hx ? 'hx' : ''} ${sem} ${dom}" data-p="${esc(p.id)}" data-d="${d}" title="${f ? 'Folga — clique para cobrir outra loja ou trabalhar' : esc(tTxt) + (pTxt ? `Faz ${esc(pTxt.toLowerCase())} — ` : '') + 'Clique para dar folga'}">${f ? 'F' : pTxt ? `<span class="x5-pap">${papel === 'manipulacao' ? 'M' : 'A'}</span>` : ''}</td>`; }).join('')}<td class="tt">${fs.length + dias.filter((d) => !aD(d) && !C.fechadoEm(un, d) && (!m.unavailable(p.id, d) || m.unavailable(p.id, d) === 'antes da 5x2')).length}</td><td class="tt">${fs.filter((d) => C.weekday(d) === 0).length}</td>${comp ? `<td class="tt ws-mes" title="${cg?.mes ? `${esc(C.fmtH(cg.mes.min / 60))} de ${esc(C.fmtH(cg.mes.alvo / 60))} no mês` : ''}">${cg?.mes ? esc(C.fmtH(cg.mes.min / 60)) : ''}</td>` : ''}</tr>`; }).join('')}
      ${Object.keys(m.funcoes).filter((f) => gente.some((p) => C.funcoesP(p).includes(f))).map((f) => `<tr class="cont"><td class="nm">${esc(m.funcoes[f])} na loja</td>${diasCols.map((d) => { if (d[0] === 'S') return semCol('v'); const w = C.weekday(d); if (!aD(d)) return `<td class="fech ${w === 1 ? 'sem' : ''}"></td>`; if (m.inicio && d < m.inicio) return `<td class="pre ${w === 0 ? 'dom' : ''}"></td>`;
        const tem = C.naUnidade5x2({ pessoas: m.pessoas, unidade: u, unidades: m.unidades, funcao: f, d, folgas: m.folgasLivres || m.folgas, cobre: m.cobre, unavailable: m.unavailable }); const min = ((nd(d).minimos || {})[f] || [])[w] || 0;
        const vazio = tz.vazio(u, d, m);
        const so = modo === 'rei' && tem === min - 1 && !vazio && perdoaGrade.delete(`${u}|${d}`); // v1.36.2: quem fica faz as duas funcoes — perdoa 1 pessoa por loja/dia
        const bx = (tem < min || vazio) && !so ? (modo === 'rei' ? 'abaixo' : 'baixo') : '';
        return `<td class="cc ${bx} ${w === 0 ? 'dom' : ''}" data-u="${esc(u)}" data-f="${esc(f)}" data-d="${d}" title="${tem} de ${min} no mínimo${modo === 'rei' && tem < min ? ' — abaixo do mínimo: avaliar extra ou ajuste' : ''}${vazio ? ` — ninguém no turno de ${esc(vazio.toLowerCase())}` : ''} — clique para escolher quem vem cobrir">${tem}</td>`; }).join('')}<td></td><td></td>${comp ? '<td></td>' : ''}</tr>`).join('')}
      ${(() => { // quem vem de outra loja cobrir: uma linha com o NOME de cada um e o horario nos dias que vem
        const visit = m.pessoas.filter((p) => p.unidade !== u && diasG.some((d) => (m.cobre[p.id] || {})[d] === u)).sort((a, b) => a.nome.localeCompare(b.nome));
        if (!visit.length) return '';
        return `<tr class="vem-tit"><td class="nm" colspan="${diasCols.length + 1}">Vem cobrir de outra loja</td><td></td><td></td>${comp ? '<td></td>' : ''}</tr>` + visit.map((p) => `<tr class="vem"><td class="nm" title="${esc(p.nome)}">${esc(nomeCurto(p.nome))} <small>de ${esc(m.unidades[p.unidade].nome)} · ${esc(rotulo(p, m))}</small></td>${diasCols.map((d) => { if (d[0] === 'S') return semCol('v'); const w = C.weekday(d); const sem = w === 1 ? 'sem' : ''; const dom = w === 0 ? 'dom' : '';
          if (!aD(d)) return `<td class="fech ${sem}"></td>`;
          if ((m.cobre[p.id] || {})[d] !== u) return `<td class="${sem} ${dom}"></td>`;
          const tn = carga?.[p.id]?.dias[d];
          const pv = C.contagem5x2({ pessoas: m.pessoas, unidade: u, unidades: m.unidades, d, folgas: (m.folgasLivres || m.folgas), cobre: m.cobre, unavailable: m.unavailable }).papel[p.id];
          return `<td class="vem-c ${sem} ${dom}" title="${esc(p.nome)} vem de ${esc(m.unidades[p.unidade].nome)}${pv ? ` · faz ${pv === 'manipulacao' ? 'manipulação' : 'atendimento'}` : ''}${tn ? ` · ${tn.ini}–${tn.fim}` : ''}">${pv === 'manipulacao' ? 'M' : pv ? 'A' : '✓'}</td>`; }).join('')}<td></td><td></td>${comp ? '<td></td>' : ''}</tr>`).join(''); })()}
      </tbody></table></div></section>`; }).join('')}
    <div class="x5-leg"><div class="x5-leg-siglas">${legendaSiglas(m, tz, carga, weeks)}</div><div class="x5-leg-acoes"><span class="muted">Clique no dia da pessoa para escolher <b>trabalha, folga ou cobrir outra loja</b> · clique no número da loja para escolher <b>quem vem cobrir</b>.</span>${carga ? '' : '<a href="#" data-act="ajustes">cadastrar horário (carga horária)</a>'}${modo === 'rei' ? '<a href="#" data-act="refazer">alterar equipe</a>' : ''}<a href="#" data-act="gerar">gerar de novo</a></div></div>`;
}

const minDe = (t) => { const [h, mi] = String(t).split(':').map(Number); return h * 60 + (mi || 0); };
const hDe = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
/** v1.49.1 (30/12): legenda em pares — cada sigla fica junto do seu texto; só o que existe neste negócio. */
function legendaSiglas(m, tz, carga, weeks) {
  const par = (cls, sig, txt) => `<span class="x5-lp"><span class="lg ${cls}">${sig}</span> ${txt}</span>`;
  const uns = Object.values(m.unidades || {});
  const l = [];
  if (modo === 'rei') l.push(par('fcomp', 'FC', 'folga comprada'));
  l.push(par('f', 'F', 'folga'), par('ff', 'F', 'folga (loja fechada)'));
  if (uns.some((un) => Object.values(un.extras || {}).some((x) => x.tipo === 'fechado'))) l.push(par('fe', 'Fe', 'feriado (loja fechada, não conta como folga)'));
  if (tz.temMulti) l.push(par('tna', 'Abre', 'abertura'), par('tnm', 'Meio', 'intermediário'), par('tnf', 'Fecha', 'fechamento'));
  if (uns.length > 1) l.push(`<span class="x5-lp">${uns.map((un) => `<span class="lg cob ${ljDe(un.nome)}">${esc(sigla(un.nome))}</span>`).join(' ')} cobrindo a loja (${uns.map((un) => `${esc(sigla(un.nome))} = ${esc(un.nome)}`).join(', ')})</span>`);
  l.push(par('af', 'Af', 'afastado'));
  if (modo === 'rei') l.push(par('devia', '&nbsp;', `domingo em que devia folgar (${m.ciclo === 4 ? 'trabalha 3, folga 1' : 'trabalha 2, folga 1'})`));
  if ((m.pessoas || []).some(ehHib)) l.push(par('pap', 'A', 'atendimento'), par('pap', 'M', 'manipulação (quem faz as duas)'));
  l.push(par(modo === 'rei' ? 'abaixo' : 'baixo', '2', `abaixo do mínimo${modo === 'rei' ? ' (avaliar extra)' : ''}`));
  if (carga) l.push(`<span class="x5-lp">coluna <b>h</b> = horas da semana (meta ${C.metaSemanal(weeks[0][0], m.jornada)}h): <span class="lg wsf">−2h</span> falta <span class="lg wsp">+1h</span> passa <span class="lg fer">&nbsp;</span> feriado</span>`);
  return l.join('');
}

// ---------- turnos (abertura / fechamento) e "Meu horário" ----------
const ORD7 = [1, 2, 3, 4, 5, 6, 0];
/** Configuracao dos turnos: modo 'auto' (sugestao do sistema) ou 'manual' (Meu horário: {dow: [[ini, fim], ...]}). */
const tcfg = () => { const o = (modo === 'outro' ? st.outro : st.cfg) || {}; return { modo: o.turnosModo === 'manual' ? 'manual' : 'auto', dias: o.turnosDias || {} }; };
async function setTcfg(v) {
  if (modo === 'outro') { st.outro = { ...st.outro, ...v }; await D.save5x2Outro(st.outro); } else { st.cfg = { ...st.cfg, ...v }; await D.save5x2Cfg(st.cfg); }
}
const segDeIso = (d) => C.isoAddDays(d, -((C.weekday(d) + 6) % 7));
/** Turnos sugeridos pelo sistema para um horario de funcionamento [ini, fim]. */
const sugeridos = (h, m, iso) => (h && h[0] && h[1] ? C.turnosDoHorario(h[0], h[1], { meta: C.metaSemanal(iso, m.jornada), almoco: m.almoco, lanche: m.lanche }) : []);
/** Turnos de uma loja numa data (feriado/abertura extra: pelo horario do dia; senao Meu horário ou sugestao). */
function turnosLojaDia(m, u, d) {
  const un0 = m.unidades[u]; if (!un0 || !C.abreEm(un0, d)) return [];
  const w = C.weekday(d), ex = (un0.extras || {})[d];
  const tc = tcfg();
  if (!ex && tc.modo === 'manual' && (tc.dias[w] || []).length) return tc.dias[w];
  return sugeridos((C.unidadesNoDia(m.unidades, d)[u].horario || {})[w], m, segDeIso(d));
}
/** Contexto da escala: turnos por loja/dia, quem faz qual turno (com ajuste a mao) e o turno de cada pessoa no dia. */
function turnosCtx(m, weeks) {
  const cache = {};
  const T = (u, d) => (cache[u + d] = cache[u + d] || turnosLojaDia(m, u, d));
  const manualDia = (u, d) => tcfg().modo === 'manual' && !((m.unidades[u]?.extras || {})[d]) && (tcfg().dias[C.weekday(d)] || []).length > 0;
  const base = m.folgas ? C.atribuiTurnos({ weeks, pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, cobre: m.cobre, unavailable: m.unavailable, turnosDe: T }) : {};
  const atrib = {}; for (const p of m.pessoas) atrib[p.id] = { ...(base[p.id] || {}) };
  for (const [pid, o] of Object.entries(m.turnoMan || {})) for (const [d, i] of Object.entries(o || {})) if (atrib[pid]) atrib[pid][d] = i;
  const turnoDe = (pid, d, u) => {
    const t = T(u, d); if (!t.length) return null;
    // v1.27 (Rei do Gado): o Meu horário é o PONTO DE PARTIDA — a entrada se ajusta para a semana fechar a jornada
    // sem passar (antes era fixo e só avisava "acima da jornada"). No Outro negócio continua fixo.
    const ajusta = modo === 'rei';
    if (t.length === 1) return manualDia(u, d) ? { ini: t[0][0], fim: t[0][1], fixo: !ajusta, idx: 0, k: 1, livre: ajusta } : null;
    const i = Math.min(atrib[pid]?.[d] ?? 0, t.length - 1);
    return { ini: t[i][0], fim: t[i][1], idx: i, k: t.length, lado: i === 0 ? 'fim' : 'ini', fixo: manualDia(u, d) && !ajusta };
  };
  const k = (u, d) => T(u, d).length;
  const temMulti = Object.keys(m.unidades).some((u) => weeks.flat().some((d) => d.slice(0, 7) === mk && k(u, d) > 1));
  /** turno sem ninguem na loja no dia (nome do turno) */
  const vazio = (u, d) => {
    const n = k(u, d); if (n < 2) return '';
    const pres = m.pessoas.filter((p) => !m.unavailable(p.id, d) && !((m.folgasLivres || m.folgas)[p.id] || []).includes(d) && ((m.cobre[p.id] || {})[d] || p.unidade) === u);
    if (pres.length < 1) return '';
    const tg = C.distribuiTurnos(pres.length, n);
    for (let i = 0; i < n; i++) if (tg[i] > 0 && !pres.some((p) => Math.min(atrib[p.id]?.[d] ?? 0, n - 1) === i)) return C.NOMES_TURNO(n)[i];
    return '';
  };
  return { T, atrib, turnoDe, k, temMulti, vazio };
}

/**
 * Quadro "Horário sugerido" (fora da grade). Loja que fecha um dia e cabe num turno so (Rei do Gado): semanas-tipo.
 * Loja longa (shopping 10h-22h) ou "Meu horário": quadro de TURNOS (abertura / fechamento) por dia da semana, com
 * quantas pessoas em cada um pelo minimo cadastrado. O Marcelo pode trocar pela sugestao dele (✏️ Meu horário).
 */
function painelHorario(m, weeks, ext) {
  const lojas = Object.entries(m.unidades).filter(([, x]) => Object.values(x.horario || {}).some((h) => h && h[0] && h[1]));
  if (!lojas.length) return '';
  const grupos = {}; for (const [id, x] of lojas) { const key = JSON.stringify([x.horario, [...(x.abre || [])].sort()]); (grupos[key] = grupos[key] || []).push(id); }
  const tc = modo === 'rei' && m.horasModo === 'unico' ? { ...tcfg(), modo: 'auto' } : tcfg(); // horario unico: sem "Meu horario"
  const iso = weeks[Math.min(1, weeks.length - 1)][0];
  const meta = C.metaSemanal(iso, m.jornada);
  const varios = Object.keys(grupos).length > 1;
  return Object.values(grupos).map((ids) => {
    const un = m.unidades[ids[0]];
    const abre = new Set(un.abre || []);
    const turnosDow = (w) => (!abre.has(w) ? null : tc.modo === 'manual' && (tc.dias[w] || []).length ? tc.dias[w] : sugeridos((un.horario || {})[w], m, iso));
    const multi = ORD7.some((w) => (turnosDow(w) || []).length > 1);
    const cab = `<div class="hs-top"><h3>${tc.modo === 'manual' ? 'Meu horário' : 'Horário sugerido'}${varios || modo === 'outro' ? ` · ${esc(ids.map((i) => m.unidades[i].nome).join(', '))}` : ''}</h3><span>${meta}h por semana · média ${esc(C.fmtH(meta / 5))} por dia · almoço ${m.almoco >= 60 ? C.fmtH(m.almoco / 60) : m.almoco + ' min'}${modo === 'rei' && m.horasModo === 'unico' ? ' · domingo 4h45 (lanche de 15 min)' : ' · lanche de 15 min dentro da jornada'}</span>
      <span class="spacer"></span><div class="seg sm${modo === 'rei' && m.horasModo === 'unico' ? ' hide' : ''}"><button class="${tc.modo === 'auto' ? 'on' : ''}" data-act="tmodo" data-v="auto">Sugestão do sistema</button><button class="${tc.modo === 'manual' ? 'on' : ''}" data-act="tmodo" data-v="manual">✏️ Meu horário</button></div>${tc.modo === 'manual' ? '<button class="btn sm" data-act="meuhorario">Editar</button>' : ''}</div>`;
    if (!multi && tc.modo !== 'manual' && ORD7.some((w) => !abre.has(w))) return painelSemana(m, weeks, ext, un, cab);
    return painelTurnos(m, ext, un, cab, turnosDow, ids);
  }).join('');
}
const H2 = (m, a, b) => { const sp = minDe(b) - minDe(a); return (sp - (sp > 360 ? m.almoco + m.lanche : sp > 240 ? Math.max(15, m.lanche) : 0)) / 60; };
/** Pessoas no dia divididas pelos turnos (minimo cadastrado; sobra vai para o fechamento). */
const divide = (n, k) => { const base = Math.floor(n / k), rem = n % k; return Array.from({ length: k }, (_, t) => base + (t >= k - rem ? 1 : 0)); };
function painelTurnos(m, ext, un, cab, turnosDow, idsU = []) {
  const K = Math.max(1, ...ORD7.map((w) => (turnosDow(w) || []).length));
  const nomes = C.NOMES_TURNO(K);
  const minDia = (w) => Object.values(un.minimos || {}).reduce((a, arr) => a + ((arr || [])[w] || 0), 0);
  const linhas = nomes.map((nome, i) => `<tr><th class="hs-nome">${esc(nome)}${K > 1 ? `<small>${i === 0 ? 'abre a loja' : i === K - 1 ? 'fecha a loja' : 'dia com 3 ou mais pessoas'}</small>` : ''}</th>${ORD7.map((w) => {
    const t = turnosDow(w);
    if (!t) return i === 0 ? `<td class="hs-fech" rowspan="${K}">Fechado</td>` : '';
    if (!t.length) return i === 0 ? `<td rowspan="${K}" class="muted">sem horário</td>` : '';
    if (t.length < K) { if (i > 0) return ''; return `<td rowspan="${K}" class="hs-um">${t.map((x) => `<b>${esc(curtoH(x[0]))} às ${esc(curtoH(x[1]))}</b><small>${esc(C.fmtH(H2(m, x[0], x[1])))} de trabalho</small>`).join('')}<small class="hs-todos">${t.length === 1 ? 'todos no mesmo horário' : ''}</small></td>`; }
    const x = t[i]; const h = H2(m, x[0], x[1]);
    const opc = t.length === 3 && i === 1 && C.distribuiTurnos(minDia(w), 3)[1] === 0; // intermediario so com 3+ pessoas
    return `<td class="${h > 9.5 ? 'hs-alerta' : ''} ${opc ? 'hs-opc' : ''}" ${opc ? 'title="Com o mínimo do dia (2 pessoas) ninguém fica no intermediário; entra quando tiver 3 ou mais"' : ''}><b>${esc(curtoH(x[0]))} às ${esc(curtoH(x[1]))}</b><small>${esc(C.fmtH(h))} de trabalho</small></td>`; }).join('')}</tr>`).join('');
  const pessoas = `<tr class="hs-pes"><th class="hs-nome">Pessoas no dia<small>pelo mínimo cadastrado</small></th>${ORD7.map((w) => { const t = turnosDow(w); if (!t) return '<td></td>'; const n = minDia(w); if (!t.length) return '<td></td>';
    if (t.length < 2) return `<td><b>${n}</b></td>`;
    const dv = C.distribuiTurnos(n, t.length); const falta = n < Math.min(2, t.length);
    return `<td class="${falta ? 'hs-alerta' : ''}" title="${falta ? `Com ${n} pessoa(s) não dá para ter alguém em cada turno` : ''}"><b>${n}</b><small>${dv.map((q, i) => (q ? `${q} ${C.SIGLA_TURNO(t.length)[i].toLowerCase()}` : '')).filter(Boolean).join(' · ')}</small></td>`; }).join('')}</tr>`;
  // quantas pessoas a escala do mes coloca em cada dia da semana (media) e equipe minima para cobrir o minimo
  const diasMes = []; for (let d = C.monthStart(mk); d <= C.monthEnd(mk); d = C.isoAddDays(d, 1)) diasMes.push(d);
  const presentes = (d) => m.pessoas.filter((p) => !m.unavailable(p.id, d) && !((m.folgasLivres || m.folgas)?.[p.id] || []).includes(d) && idsU.includes((m.cobre[p.id] || {})[d] || p.unidade)).length;
  const media = (w) => { const ds = diasMes.filter((d) => C.weekday(d) === w && !(un.extras || {})[d]); return ds.length ? ds.reduce((a, d) => a + presentes(d), 0) / ds.length : 0; };
  const naEscala = m.folgas ? `<tr class="hs-pes hs-real"><th class="hs-nome">Na escala do mês<small>média de pessoas no dia</small></th>${ORD7.map((w) => { if (!turnosDow(w)) return '<td></td>'; const v = media(w), n = minDia(w);
    return `<td class="${v + 1e-9 < n ? 'hs-alerta' : v > n + 0.4 ? 'hs-mais' : ''}"><b>${esc(v.toFixed(1).replace('.', ',').replace(',0', ''))}</b>${v > n + 0.4 ? `<small>+${esc((v - n).toFixed(1).replace('.', ',').replace(',0', ''))} reforço</small>` : ''}</td>`; }).join('')}</tr>` : '';
  const weeksM = semanas();
  const equipe = Object.entries(un.minimos || {}).filter(([, arr]) => (arr || []).some((x) => x > 0)).map(([f]) => {
    const precisa = C.equipeMinima({ weeks: weeksM, unidade: un, funcao: f, semFolga: m.semFolga, domingo3: m.domingo3 });
    const tem = m.pessoas.filter((p) => idsU.includes(p.unidade) && C.funcoesP(p).includes(f) && !diasMes.every((d) => m.unavailable(p.id, d))).length;
    if (precisa == null) return '';
    const dif = tem - precisa;
    return `<span class="hs-eq ${dif < 0 ? 'falta' : ''}"><b>${esc(m.funcoes[f] || f)}:</b> ${precisa} pessoa${precisa > 1 ? 's' : ''} cobrem o mínimo com 2 folgas por semana${m.domingo3 !== false && (un.abre || []).includes(0) ? ` e domingo a cada ${m.ciclo} semanas` : ''} · na equipe: ${tem}${dif > 0 ? ` — ${dif} a mais reforça${dif > 1 ? 'm' : ''} os dias mais cheios` : dif < 0 ? ` — falta${dif < -1 ? 'm' : ''} ${-dif}` : ''}</span>`;
  }).filter(Boolean).join('');
  const fer = ext.filter((x) => x.tipo === 'feriado');
  return `<section class="hs-card">${cab}
    <div class="table-wrap"><table class="hs"><thead><tr><th></th>${ORD7.map((w) => `<th>${C.DIAS_SEM[w]}</th>`).join('')}</tr></thead><tbody>${linhas}${pessoas}${naEscala}</tbody></table></div>
    ${equipe ? `<p class="hs-equipe">${equipe}</p>` : ''}
    <p class="hs-nota">Cada pessoa trabalha 5 dias e folga 2 por semana (dias na escala abaixo).${K > 1 ? ' Abertura e fechamento ficam a semana toda e revezam na seguinte (quem abriu passa a fechar); em dia com 3 ou mais pessoas, quem sobra vai para o intermediário, em rodízio.' : ''}</p>
    ${fer.length ? `<p class="hs-fer">Feriado${fer.length > 1 ? 's' : ''}: ${fer.map((x) => `${C.fmtDM(x.date)} ${esc(curtoH(x.ini))} às ${esc(curtoH(x.fim))}`).join(' · ')} — fora da conta da semana (pago à parte).</p>` : ''}</section>`;
}

/**
 * v1.34.3 (10/12): "Horário de cada um" — no horário único cada pessoa tem UMA entrada fixa no mês. Uma linha por pessoa,
 * por loja: terça a sexta, sábado, domingo, o dia diferente (se houver), domingos trabalhados e as horas do mês.
 */
/** v1.37: modo do horario do mes — 'pessoa' (entrada por pessoa), 'loja' (igual para todos da loja) ou 'dia' (um dia no mes). */
function modoHorario() { return st.mes?.horarioModo || (st.mes?.horarioLoja ? 'loja' : 'pessoa'); }
/** v1.37: terca de entrar mais cedo de cada loja (a escolhida ou, se nao escolheu, a primeira terca normal do mes). */
function diaCedoMes(m) {
  const out = {}; for (const u of Object.keys(m.unidades)) out[u] = (st.mes?.diaCedo || {})[u] || E.primeiraTerca(mk, m.unidades[u], m.inicio); return out;
}

function painelPessoas(m, carga) {
  const lojas = Object.entries(m.unidades).filter(([u]) => m.pessoas.some((p) => p.unidade === u));
  if (!lojas.length) return '';
  const faixa = (h) => (h && h[0] && h[1] ? `${curtoH(h[0])}–${curtoH(h[1])}` : '—');
  const es = (h) => (h && h[0] && h[1] ? `<b>${esc(h[0].replace(/^0/, ''))}</b> às ${esc(h[1].replace(/^0/, ''))}` : '—'); // entrada às saída
  const nomeLoja = (u) => m.unidades[u]?.nome || u;
  const doMes = (p) => Object.entries(carga[p.id]?.dias || {}).filter(([d]) => d.slice(0, 7) === mk);
  const lojaNoDia = (p, d) => (m.cobre[p.id] || {})[d] || p.unidade;
  const dia = (d, t) => `${C.DIAS_SEM[C.weekday(d)]} ${C.fmtDM(d)}${t ? ` ${curtoH(t.ini)}` : ''}`;
  // dias em outra loja, agrupados por loja
  const fora = (p, dias) => { const g = {}; for (const [d] of dias) { const u = lojaNoDia(p, d); if (u !== p.unidade) (g[u] = g[u] || []).push(dia(d)); } return g; };
  const linha = (p, u) => {
    const c = carga[p.id], dias = doMes(p), hor = m.unidades[p.unidade].horario || {};
    if (!dias.length) return `<tr><td class="c-nome">${esc(p.nome)}<small>${esc(rotulo(p, m))}</small></td><td colspan="6" class="muted">fora da escala neste mês</td></tr>`;
    const util = dias.filter(([d, t]) => [2, 3, 4, 5].includes(C.weekday(d)) && !t.diferente).map(([, t]) => t);
    const ini = util.length ? util[0].ini : ((hor[2] || [])[0] || '');
    const dif = dias.filter(([, t]) => t.diferente).map(([d, t]) => `${t.manual ? '✎ ' : ''}${dia(d)} ${t.manual ? `${curtoH(t.ini)}–${curtoH(t.fim)}` : `às ${curtoH(t.ini)}`}`);
    const vai = Object.entries(fora(p, dias)).map(([x, ds]) => `<span class="badge info">${esc(nomeLoja(x))}: ${esc(ds.join(' · '))}</span>`);
    const doms = dias.filter(([d]) => C.weekday(d) === 0).length;
    const mes = c.mes || {}, ok = mes.min >= mes.alvo - 5;
    return `<tr><td class="c-nome">${esc(p.nome)}<small>${esc(rotulo(p, m))}</small></td>
      <td class="hp-ent">${es([ini, (hor[2] || [])[1]])}</td><td>${es(hor[6])}</td><td>${es(hor[0])}</td>
      <td class="hp-obs">${dif.length ? `<span class="badge warn">${esc(dif.join(' · '))}</span>` : ''}${vai.join('')}${!dif.length && !vai.length ? '<span class="muted">—</span>' : ''}</td>
      <td class="num">${doms}</td><td class="num"><b>${esc(C.fmtH((mes.min || 0) / 60))}</b><small class="${ok ? 'muted' : 'bad'}"> de ${esc(C.fmtH((mes.alvo || 0) / 60))}${Math.abs((mes.min || 0) - (mes.alvo || 0)) > 5 ? ` (${(mes.min || 0) > (mes.alvo || 0) ? '+' : '−'}${esc(C.fmtH(Math.abs((mes.min || 0) - (mes.alvo || 0)) / 60))})` : ''}</small></td></tr>`;
  };
  const vem = (u) => m.pessoas.filter((p) => p.unidade !== u).map((p) => ({ p, ds: doMes(p).filter(([d]) => lojaNoDia(p, d) === u) })).filter((x) => x.ds.length)
    .map(({ p, ds }) => `<tr class="hp-vem"><td class="c-nome">${esc(p.nome)}<small>de ${esc(nomeLoja(p.unidade))} · ${esc(rotulo(p, m))}</small></td>
      <td colspan="6">${Object.entries(ds.reduce((g, [d, t]) => { const k = `${t.ini.replace(/^0/, '')} às ${t.fim.replace(/^0/, '')}`; (g[k] = g[k] || []).push(dia(d)); return g; }, {})).map(([k, l]) => `<span class="badge info"><b>${esc(k)}</b> ${esc(l.join(' · '))}</span>`).join('')}</td></tr>`).join('');
  const bloco = ([u, un]) => {
    const gente = m.pessoas.filter((p) => p.unidade === u && carga[p.id]).sort((a, b) => a.nome.localeCompare(b.nome));
    const v = vem(u);
    const dc = modoHorario() === 'dia' ? diaCedoMes(m)[u] : '';
    const escolhe = dc ? `<div class="hp-dia"><span>Dia de entrar mais cedo:</span>${E.tercasDoMes(mk).map((d) => { const un = m.unidades[u]; const nao = (m.inicio && d < m.inicio) || !C.abreEm(un, d) || C.fechadoEm(un, d) || ((un.extras || {})[d] && un.extras[d].tipo !== 'horario'); return `<button class="chip ${d === dc ? 'on' : ''}" ${nao ? 'disabled' : ''} data-act="diacedo" data-u="${esc(u)}" data-d="${d}" title="Todos da loja entram mais cedo nesta terça pelo que falta no mês; quem folga faz no próximo dia que trabalhar">Ter ${esc(C.fmtDM(d))}</button>`; }).join('')}</div>` : '';
    return `<h4 class="hp-loja">${esc(un.nome)}</h4>${escolhe}<div class="table-wrap"><table class="grid hp"><thead><tr><th data-col="nome">Pessoa</th><th>Ter a Sex<small>entrada às saída</small></th><th>Sábado<small>entrada às saída</small></th><th>Domingo<small>entrada às saída</small></th><th>Dia diferente / outra loja</th><th class="num">Domingos</th><th class="num">Mês</th></tr></thead>
      <tbody>${gente.map((p) => linha(p, u)).join('')}${v ? `<tr class="hp-sub"><td colspan="7">Vem cobrir de outra loja</td></tr>${v}` : ''}</tbody></table></div>`;
  };
  const md = modoHorario();
  const dm = E.domingosDoMes(mk, m.inicio, m.ciclo);
  const obs = `<p class="hp-obs-mes ${dm.domingos >= 5 ? 'warn' : ''}"><b>${dm.domingos} domingos no mês${m.inicio && m.inicio.slice(0, 7) === mk ? ' na escala 5x2' : ''}.</b> ${m.ciclo === 4 ? (dm.gruposCom2Folgas === 1 ? 'Trabalha 3 e folga 1: 1 dos 4 grupos folga 2 domingos (horas a mais) e os outros trabalham 4 (devem mais — entram mais cedo).' : 'Trabalha 3 e folga 1: cada um folga 1 domingo e trabalha 3.') : dm.gruposCom2Folgas === 2 ? 'Com a folga de domingo a cada 3 semanas, 2 dos 3 grupos folgam 2 domingos (ficam com horas a mais) e 1 grupo trabalha 4 domingos (fica devendo mais — entra mais cedo).' : dm.gruposCom2Folgas === 1 ? '1 dos 3 grupos folga 2 domingos (fica com horas a mais); os outros trabalham 3 domingos.' : ''}</p>`;
  const txt = md === 'loja' ? 'mesma entrada para todos da loja no mês' : md === 'dia' ? 'horário da loja todo dia; o que falta sai num dia só' : 'mesmo horário o mês inteiro';
  return `<section class="hs-card hp-card"><div class="hs-top"><h3>Horário de cada um</h3><span>${txt}</span><span class="spacer"></span>
    <div class="seg sm"><button class="${md === 'pessoa' ? 'on' : ''}" data-act="hloja" data-v="pessoa" title="Cada pessoa com a entrada que fecha as horas dela no mês">Por pessoa</button><button class="${md === 'loja' ? 'on' : ''}" data-act="hloja" data-v="loja" title="Uma entrada só para todos da loja no mês; o saldo de cada um aparece na coluna Mês">Igual para todos da loja</button><button class="${md === 'dia' ? 'on' : ''}" data-act="hloja" data-v="dia" title="Todo mundo no horário da loja; numa terça do mês cada um entra mais cedo pelo que falta (quem folga, no próximo dia que trabalhar)">Um dia no mês</button></div></div>${obs}${lojas.map(bloco).join('')}</section>`;
}

/**
 * v1.25: "Entradas por loja" — a escala vista pela LOJA (nao pela pessoa): em cada dia, quantas pessoas entram em
 * cada horario (contando quem veio cobrir de outra loja). Vem da mesma conta das horas da semana (teto da jornada).
 */
function painelLojas(m, weeks, carga) {
  const lojas = Object.entries(m.unidades).filter(([u]) => m.pessoas.some((p) => p.unidade === u));
  if (!lojas.length) return '';
  if (!lojaHs || !m.unidades[lojaHs]) lojaHs = lojas[0][0];
  const u = lojaHs, un = m.unidades[u];
  const sem = weeks.filter((w) => w.some((d) => d.slice(0, 7) === mk));
  const cols = ORD7.filter((w) => sem.some((wk) => wk.some((d) => d.slice(0, 7) === mk && C.weekday(d) === w && C.abreEm(un, d))));
  const cel = (d) => {
    const dt = `<span class="hl-dt">${esc(C.fmtDM(d))}</span>`;
    if (d.slice(0, 7) !== mk) return `<td class="hl-fora">${dt}<span class="muted">outro mês</span></td>`;
    if (!C.abreEm(un, d)) return `<td class="hs-fech">${dt}Fechada</td>`;
    const pres = m.pessoas.filter((p) => !m.unavailable(p.id, d) && !((m.folgasLivres || m.folgas)[p.id] || []).includes(d) && ((m.cobre[p.id] || {})[d] || p.unidade) === u);
    const g = {}; for (const p of pres) { const t = carga[p.id]?.dias[d]; if (!t) continue; const k = `${t.ini}|${t.fim}`; (g[k] = g[k] || []).push(p.nome + ((m.cobre[p.id] || {})[d] ? ' ↪' : '')); }
    const it = Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
    if (!it.length) return `<td class="muted">${dt}—</td>`;
    const und = C.unidadesNoDia(m.unidades, d)[u]; const minT = Object.values(und.minimos || {}).reduce((a, arr) => a + ((arr || [])[C.weekday(d)] || 0), 0);
    const mais = pres.length - minT; // gente a mais que o minimo (reforco)
    return `<td>${dt}<div class="hl-dia">${it.map(([k, n]) => { const [a, b] = k.split('|'); return `<span class="hl-it"><b>${esc(curtoH(a))}–${esc(curtoH(b))}</b><span class="hl-nomes">${n.map((x) => esc(x)).join('<br>')}</span></span>`; }).join('')}</div>${mais > 0 ? `<span class="hl-mais" title="${mais} a mais que o mínimo (${minT}) — fica de reforço (cada um já tem as 2 folgas da semana)">+${mais} reforço</span>` : ''}</td>`;
  };
  return `<section class="hs-card hl-card"><div class="hs-top"><h3>Entradas por loja</h3><span>quem entra em cada horário (↪ = veio cobrir de outra loja)</span><span class="spacer"></span>
    <div class="seg sm">${lojas.map(([id, x]) => `<button class="${id === u ? 'on' : ''}" data-act="hsloja" data-u="${esc(id)}">${esc(x.nome)}</button>`).join('')}</div></div>
    <div class="table-wrap"><table class="hs hl"><thead><tr><th></th>${cols.map((w) => `<th>${C.DIAS_SEM[w]}</th>`).join('')}</tr></thead><tbody>
    ${sem.map((wk) => `<tr><th class="hs-nome">Semana<small>${esc(C.fmtDM(wk[0]))}</small></th>${cols.map((w) => cel(wk[(w + 6) % 7])).join('')}</tr>`).join('')}
    </tbody></table></div></section>`;
}

/** ✏️ Meu horário: o Marcelo escreve os turnos de cada dia (até 3); a escala e as horas da semana passam a usar esses. */
function abrirMeuHorario() {
  const m = modelo(); const weeks = semanas();
  const iso = weeks[Math.min(1, weeks.length - 1)][0];
  const un = Object.values(m.unidades).find((x) => Object.values(x.horario || {}).some((h) => h && h[0] && h[1])) || Object.values(m.unidades)[0];
  const abre = new Set(un?.abre || []);
  const tc = tcfg();
  const ini = (w) => ((tc.dias[w] || []).length ? tc.dias[w] : sugeridos((un?.horario || {})[w], m, iso));
  const lin = [0, 1, 2];
  openModal({
    title: 'Meu horário — turnos por dia', wide: true,
    body: `<p class="muted small">Já vem preenchido com a sugestão. Mude o que quiser; deixe a linha vazia para não ter aquele turno no dia. Horário da loja: ${ORD7.filter((w) => abre.has(w)).map((w) => `${C.DIAS_SEM[w]} ${esc(curtoH(((un.horario || {})[w] || [])[0] || ''))}–${esc(curtoH(((un.horario || {})[w] || [])[1] || ''))}`).join(' · ')}</p>
      <div class="table-wrap"><table class="x5-min x5-mh"><thead><tr><th></th>${ORD7.map((w) => `<th>${C.DIAS_SEM[w]}</th>`).join('')}</tr></thead><tbody>
      ${lin.map((i) => `<tr><td>${['Turno 1', 'Turno 2', 'Turno 3'][i]}</td>${ORD7.map((w) => { const x = (ini(w) || [])[i] || ['', '']; const dis = abre.has(w) ? '' : 'disabled';
        return `<td><input class="in" type="time" step="60" data-mh="${w}|${i}|0" value="${esc(x[0])}" ${dis}><input class="in" type="time" step="60" data-mh="${w}|${i}|1" value="${esc(x[1])}" ${dis}><small class="mh-h" data-mhh="${w}|${i}"></small></td>`; }).join('')}</tr>`).join('')}
      ${linhaRepetir()}</tbody></table></div><p class="lack" id="mh_err"></p>`,
    onMount: (md) => {
      const conta = () => { for (const w of ORD7) for (const i of lin) { const a = md.$(`[data-mh="${w}|${i}|0"]`).value, b = md.$(`[data-mh="${w}|${i}|1"]`).value; const el = md.$(`[data-mhh="${w}|${i}"]`); el.textContent = a && b && b > a ? `${C.fmtH(H2(m, a, b))} de trabalho` : ''; } };
      md.el.addEventListener('input', conta); conta();
    },
    actions: [{ label: 'Cancelar' }, { label: 'Voltar para a sugestão do sistema', onClick: async () => { await setTcfg({ turnosModo: 'auto' }); draw(); } },
      { label: 'Salvar e usar', kind: 'primary', onClick: async (md) => {
        const dias = {}; let erro = '';
        for (const w of ORD7) { if (!abre.has(w)) continue; const t = [];
          for (const i of lin) { const a = md.$(`[data-mh="${w}|${i}|0"]`).value, b = md.$(`[data-mh="${w}|${i}|1"]`).value;
            if (!a && !b) continue; if (!a || !b || b <= a) { erro = `${C.DIAS_SEM[w]}, turno ${i + 1}: informe entrada e saída (saída depois da entrada).`; break; } t.push([a, b]); }
          if (erro) break; if (t.length) dias[w] = t.sort((x, y) => x[0].localeCompare(y[0])); }
        if (erro) { md.$('#mh_err').textContent = erro; return false; }
        await setTcfg({ turnosModo: 'manual', turnosDias: dias }); draw(); toast('Meu horário salvo — a escala e as horas da semana já usam esses turnos.');
      } }],
  });
}

/**
 * Horario sugerido (fora da grade): como fica a semana de 42h com o horario das lojas. Sabado e domingo no horario
 * da loja; nos dias de semana todos entram no mesmo horario, mais cedo o necessario para fechar a jornada.
 * Duas semanas-tipo: a que trabalha domingo e a de folga no domingo (a cada 3 semanas).
 */
function painelSemana(m, weeks, ext, u, cab) {
  const hor = u.horario, abre = new Set(u.abre || []);
  const ok = (d) => abre.has(d) && hor[d] && hor[d][0] && hor[d][1];
  const meta = C.metaSemanal(weeks[Math.min(1, weeks.length - 1)][0], m.jornada);
  const H = (a, b) => { const sp = minDe(b) - minDe(a); return (sp - (sp > 360 ? m.almoco + m.lanche : sp > 240 ? Math.max(15, m.lanche) : 0)) / 60; }; // em minutos exatos
  const ORD = [1, 2, 3, 4, 5, 6, 0];
  const fds = [6, 0].filter(ok), uteis = [1, 2, 3, 4, 5].filter(ok);
  const fechados = ORD.filter((d) => !abre.has(d)).length;
  const minIni = minDe(m.inicioMin || '07:00');
  /**
   * Horario dos dias de semana para fechar a meta SEM PASSAR (v1.25): conta em minutos; antecipa a entrada de 5 em
   * 5 min sempre no dia com menos horas e para quando o proximo passo passaria da meta. Os dias ficam iguais ou com
   * 5 min de diferenca (ex.: 3 dias 9h25 e 1 dia 9h30). Retorna {d: {ini, fim, horas}}.
   */
  const util = (trabalha, horasFds) => {
    const alvo = Math.round(meta * 60 - horasFds * 60); const o = {};
    const dias = trabalha.map((d) => ({ d, fim: hor[d][1], ini: minDe(hor[d][0]) }));
    const mins = (x) => Math.round(H(hDe(x.ini), x.fim) * 60);
    const tot = () => dias.reduce((a, x) => a + mins(x), 0);
    for (let g = 0; g < 2000 && tot() < alvo; g++) {
      const c = dias.filter((x) => x.ini - 5 >= minIni && mins({ ...x, ini: x.ini - 5 }) <= 9.5 * 60 && tot() - mins(x) + mins({ ...x, ini: x.ini - 5 }) <= alvo)
        .sort((x, y) => mins(x) - mins(y) || y.ini - x.ini)[0];
      if (!c) break; c.ini -= 5;
    }
    for (let g = 0; g < 2000 && tot() > alvo; g++) { // horario da loja ja passa da meta: entra mais tarde
      const c = dias.filter((x) => x.ini + 5 < minDe(x.fim) - 60).sort((x, y) => mins(y) - mins(x))[0];
      if (!c) break; c.ini += 5;
    }
    for (const d of uteis) { const x = dias.find((y) => y.d === d) || { d, fim: hor[d][1], ini: minDe(hor[d][0]) }; o[d] = { ini: hDe(x.ini), fim: x.fim, horas: mins(x) / 60 }; }
    return o;
  };
  // compensatoria: as semanas ficam no horario da loja; o mes fecha a media (ajuste no mes, nao na semana)
  const comp = modo === 'rei' && ['comp', 'unico'].includes(m.horasModo);
  const unico = modo === 'rei' && m.horasModo === 'unico';
  const fixo = unico ? E.horarioUnicoDias({ horario: hor, abre: [...abre], almoco: m.almoco, jornada: m.jornada, iso: weeks[Math.min(1, weeks.length - 1)][0], domingo3: m.domingo3 }) : null;
  const utilBase = util;
  const utilX = (trabalha, hF, qual = 'com') => (unico ? Object.fromEntries(uteis.map((d) => [d, { ini: fixo[qual][d][0], fim: fixo[qual][d][1], horas: H(fixo[qual][d][0], fixo[qual][d][1]) }]))
    : comp ? Object.fromEntries(uteis.map((d) => [d, { ini: hor[d][0], fim: hor[d][1], horas: H(hor[d][0], hor[d][1]) }])) : utilBase(trabalha, hF));
  const tipos = [];
  const folgasUteisA = Math.max(0, 2 - fechados - (fds.includes(0) ? 0 : 0));
  const nA = uteis.length - folgasUteisA;
  if (nA > 0) {
    const hF = fds.reduce((a, d) => a + H(hor[d][0], hor[d][1]), 0);
    tipos.push({ nome: fds.includes(0) ? 'Semana que trabalha domingo' : 'Semana', nota: '', u: utilX(uteis.slice(folgasUteisA), hF), fdsFolga: [], folgaUtil: uteis.slice(0, folgasUteisA), n: nA, hF });
  }
  if (fds.includes(0) && m.domingo3 !== false) {
    const nB = uteis.length - Math.max(0, folgasUteisA - 1);
    const hF = fds.filter((d) => d !== 0).reduce((a, d) => a + H(hor[d][0], hor[d][1]), 0);
    tipos.push({ nome: 'Semana de folga no domingo', nota: `a cada ${m.ciclo} semanas`, u: utilX(uteis.slice(Math.max(0, folgasUteisA - 1)), hF, 'sem'), fdsFolga: [0], folgaUtil: uteis.slice(0, Math.max(0, folgasUteisA - 1)), n: nB, hF });
  }
  const cel = (t, d) => {
    if (!abre.has(d)) return '<td class="hs-folga">Folga<small>loja fechada</small></td>';
    if (t.fdsFolga.includes(d)) return '<td class="hs-folga">Folga</td>';
    if (t.folgaUtil.includes(d)) return `<td class="hs-folga">Folga<small>1 dia de ${esc(C.DIAS_SEM[uteis[0]].toLowerCase())} a ${esc(C.DIAS_SEM[uteis[uteis.length - 1]].toLowerCase())}</small></td>`;
    const x = t.u[d] || (ok(d) ? { ini: hor[d][0], fim: hor[d][1], horas: H(hor[d][0], hor[d][1]) } : null);
    if (!x) return '<td></td>';
    return `<td><b class="hs-h"><span>${esc(curtoH(x.ini))}</span> <span>às ${esc(curtoH(x.fim))}</span></b><small>${esc(C.fmtH(x.horas))} de trabalho</small></td>`;
  };
  const total = (t) => t.hF + uteis.filter((d) => !t.folgaUtil.includes(d)).reduce((a, d) => a + (t.u[d]?.horas || 0), 0);
  const fer = ext.filter((x) => x.tipo === 'feriado');
  return `<section class="hs-card">${cab}
    <div class="table-wrap"><table class="hs"><thead><tr><th></th>${ORD.map((d) => `<th>${C.DIAS_SEM[d]}</th>`).join('')}<th>Semana</th></tr></thead><tbody>
    ${tipos.map((t) => `<tr><th class="hs-nome">${esc(t.nome)}${t.nota ? `<small>${esc(t.nota)}</small>` : ''}</th>${ORD.map((d) => cel(t, d)).join('')}<td class="hs-tot"><b>${esc(C.fmtH(total(t)))}</b><small>${ORD.filter((d) => abre.has(d) && !t.fdsFolga.includes(d) && !t.folgaUtil.includes(d)).length} dias · 2 folgas</small></td></tr>`).join('')}
    </tbody></table></div>${unico ? `<p class="hs-nota">Exemplo com 3 domingos trabalhados no mês. Cada pessoa tem uma entrada fixa no mês, conforme os domingos da escala dela; se a conta não fechar, 1 dia entra mais cedo.</p>` : comp ? '<p class="hs-nota">Compensatória: as semanas ficam no horário da loja e o mês fecha a média de 42h por semana — a diferença vai na entrada dos dias de semana (coluna Mês na escala).</p>' : ''}${fer.length ? `<p class="hs-fer">Feriado${fer.length > 1 ? 's' : ''}: ${fer.map((x) => `${C.fmtDM(x.date)} ${esc(curtoH(x.ini))} às ${esc(curtoH(x.fim))}`).join(' · ')} — fora da conta da semana (pago à parte).</p>` : ''}</section>`;
}

/** v1.39: quadro "Conferência das folgas" — o que ficou fora da regra depois de mexer na escala, com Aplicar. */
function resumoConfere(m) {
  if (!confCache.length) return '';
  const nome = (id) => nomeCurto(m.pessoas.find((p) => p.id === id)?.nome || id);
  const linhas = confCache.map((x, i) => `<div class="x5-sug"><span class="x5-sug-d"><b>${esc(nome(x.pid))}</b> · semana de ${esc(x.semana.slice(8))}/${esc(x.semana.slice(5, 7))}</span>
    <span class="x5-sug-o">${esc(x.texto)}</span><span class="x5-sug-b">${x.aplica ? `<button class="btn sm" data-act="aplicaconf" data-i="${i}">Aplicar</button>` : ''}</span></div>`);
  return `<div class="x5-abaixo x5-confere"><div><b>Conferência das folgas</b> <small>— mudou algo na escala (ou no mês anterior) e ficou fora da regra: 2 folgas por semana e domingo a cada ${m.ciclo} semanas</small></div>${linhas.join('')}</div>`;
}

function resumoFaltas(faltas, m, avisos = []) {
  if (modo === 'rei') { // v1.26/v1.27: abaixo do minimo = AZUL, com a SUGESTAO do que fazer em cada dia
    sugCache = [];
    if (!faltas.length) return '<div class="x5-ok">✓ Todas as lojas com o mínimo, contando quem vem cobrir.</div>';
    sugCache = E.sugestoesAbaixo({ weeks: semanas(), pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, cobre: m.cobre, unavailable: m.unavailable, abaixo: faltas, semFolga: m.semFolga });
    const linhas = sugCache.map((x, i) => { const o = x.opcoes[0]; const bal = E.balancoDia({ pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas, unavailable: m.unavailable, d: x.date });
      return `<div class="x5-sug"><span class="x5-sug-d"><b>${esc(m.unidades[x.unidade].nome)}</b> · ${esc(m.funcoes[x.funcao])} · ${C.DIAS_SEM[C.weekday(x.date)].toLowerCase()} ${x.date.slice(8)}${bal.trabalham < bal.precisa ? ` <small>(a rede precisa de ${bal.precisa} e trabalham ${bal.trabalham})</small>` : ''}</span>
        <span class="x5-sug-o">Sugestão: ${esc(o.texto)}${o.novos ? ` <small>· deixa ${o.novos} outro${o.novos > 1 ? 's' : ''} abaixo</small>` : ''}</span>
        <span class="x5-sug-b">${o.aplica ? `<button class="btn sm" data-act="aplicasug" data-i="${i}" data-o="0">Aplicar</button>` : ''}${x.opcoes.length > 1 ? `<button class="btn sm" data-act="maissug" data-i="${i}">${x.opcoes.length - 1} opç${x.opcoes.length > 2 ? 'ões' : 'ão'}</button>` : ''}</span></div>`; });
    return `<div class="x5-abaixo"><div><b>Abaixo do mínimo</b> <small>— não é falta de pessoal: veja a sugestão de cada dia</small></div>${linhas.join('')}</div>`;
  }
  const dom = avisos.map((a) => `<div><b>${esc(m.unidades[a.unidade].nome)}</b> · ${esc(m.funcoes[a.funcao])}: com ${a.pessoas} pessoa${a.pessoas > 1 ? 's' : ''} e mínimo de ${a.minDomingo} no domingo, nem todos conseguem folgar um domingo a cada 3 semanas</div>`).join('');
  if (!faltas.length && !dom) return '<div class="x5-ok">✓ Todas as unidades cobertas, com 2 folgas por semana para cada um.</div>';
  const grupos = {};
  for (const x of faltas) { const k = `${x.unidade}|${x.funcao}`; (grupos[k] = grupos[k] || []).push(x); }
  return `<div class="x5-falta">${Object.entries(grupos).map(([k, l]) => { const [u, f] = k.split('|'); const max = Math.max(...l.map((x) => x.falta));
    const porDia = [...new Set(l.map((x) => C.DIAS_SEM_LONGO[C.weekday(x.date)].toLowerCase()))];
    return `<div><b>${esc(m.unidades[u].nome)}</b> · ${esc(m.funcoes[f])}: falta${max > 1 ? 'm' : ''} ${max} pessoa${max > 1 ? 's' : ''} em ${l.length} dia${l.length > 1 ? 's' : ''} (${porDia.join(', ')})</div>`; }).join('')}${dom}</div>`;
}

const curtoH = (t) => String(t).replace(/^0(\d)/, '$1').replace(/:00$/, '');
/** Semana que nao fecha a jornada (sem afastamento). */
/** v1.25: a jornada e TETO — qualquer minuto acima ja e "passa"; abaixo, a partir de 5 min. */
const PASSA = (dif) => dif > 0.5 / 60;
const FALTA = (dif) => dif < -4.5 / 60;
const fora = (x) => !x.comp && !x.afastado && x.dias > 0 && (PASSA(x.normais - x.meta) || FALTA(x.normais - x.meta));
const passou = (x) => !x.comp && !x.afastado && x.dias > 0 && PASSA(x.normais - x.meta);
/** Uma linha por loja quando alguem nao consegue fechar a jornada (horario da loja nao permite) ou passa de 10h. */
function resumoCarga(carga, m) {
  const linhas = [];
  for (const [u, un] of Object.entries(m.unidades)) {
    const gente = m.pessoas.filter((p) => p.unidade === u && carga[p.id]);
    const acima = gente.filter((p) => carga[p.id].semanas.some(passou));
    const ruins = gente.filter((p) => !acima.includes(p) && carga[p.id].semanas.some(fora));
    const dia10 = gente.filter((p) => Object.values(carga[p.id].dias).some((t) => t.horas > C.MAX_DIARIO));
    const mesBaixo = gente.filter((p) => carga[p.id].mes && carga[p.id].mes.min < carga[p.id].mes.alvo - 5);
    if (mesBaixo.length) ruins.push(...mesBaixo.filter((p) => !ruins.includes(p)));
    if (!acima.length && !ruins.length && !dia10.length) continue;
    const partes = [];
    if (acima.length) partes.push(`<span title="${esc(acima.map((p) => p.nome).join('\n'))}">${acima.length} pessoa${acima.length > 1 ? 's' : ''} com semana <b>acima da jornada</b> (horário próprio da pessoa)</span>`);
    if (ruins.length) partes.push(`<span title="${esc(ruins.map((p) => p.nome).join('\n'))}">${ruins.length} pessoa${ruins.length > 1 ? 's' : ''} abaixo da jornada da semana (horário próprio ou limite de entrada)</span>`);
    if (dia10.length) partes.push(`<span title="${esc(dia10.map((p) => p.nome).join('\n'))}">${dia10.length} com dia de mais de 10h</span>`);
    linhas.push(`<div><b>${esc(un.nome)}</b> · carga horária: ${partes.join(', ')}</div>`);
  }
  return linhas.length ? `<div class="x5-falta x5-carga">${linhas.join('')}</div>` : '';
}

/**
 * v1.26: loja sem ninguem na abertura ou no fechamento (alguem entrou mais tarde / saiu mais cedo para nao passar
 * da jornada e ninguem mais estava no horario). Aviso em AZUL, por loja, com os dias.
 */
function resumoAbertura(carga, m, dias) {
  const linhas = [];
  for (const [u, un] of Object.entries(m.unidades)) {
    const probs = [];
    for (const d of dias) {
      if (!C.abreEm(un, d)) continue;
      const h = (C.unidadesNoDia(m.unidades, d)[u].horario || {})[C.weekday(d)]; if (!h || !h[0] || !h[1]) continue;
      const ts = m.pessoas.filter((p) => !m.unavailable(p.id, d) && !(m.folgas[p.id] || []).includes(d) && ((m.cobre[p.id] || {})[d] || p.unidade) === u).map((p) => carga[p.id]?.dias[d]).filter(Boolean);
      if (!ts.length) continue;
      const abre = ts.some((t) => t.ini <= h[0]), fecha = ts.some((t) => t.fim >= h[1]);
      if (!abre || !fecha) probs.push(`${C.DIAS_SEM[C.weekday(d)].toLowerCase()} ${d.slice(8)}${!abre ? ` (ninguém às ${curtoH(h[0])})` : ''}${!fecha ? ` (ninguém até ${curtoH(h[1])})` : ''}`);
    }
    if (probs.length) linhas.push(`<div><b>${esc(un.nome)}</b> · loja descoberta na abertura/fechamento: ${esc(probs.join(', '))} <small>— ajuste o horário de alguém no dia ou use a compensatória</small></div>`);
  }
  return linhas.length ? `<div class="x5-abaixo">${linhas.join('')}</div>` : '';
}

/** Horario proprio da pessoa (quando nao fica o horario inteiro da loja). Vazio = horario da loja. */
function abrirHorarioPessoa(pid) {
  const m = modelo(); const p = m.pessoas.find((x) => x.id === pid); if (!p) return;
  const un = m.unidades[p.unidade]; const meu = m.horariosPessoa[pid] || {};
  openModal({
    title: `Horário de ${nomeCurto(p.nome)}`,
    body: `<p class="muted small">Deixe em branco para usar o horário da loja (${esc(un.nome)}).</p>${tabelaHorario('hp', meu, un.abre || [], un.horario || {})}`,
    actions: [{ label: 'Cancelar' }, { label: 'Salvar', kind: 'primary', onClick: async (md) => {
      const h = lerHorario(md, 'hp'); const todos = { ...m.horariosPessoa };
      if (Object.keys(h).length) todos[pid] = h; else delete todos[pid];
      if (modo === 'rei') { st.cfg = { ...st.cfg, horariosPessoa: todos }; await D.save5x2Cfg(st.cfg); } else { st.outro.horariosPessoa = todos; await D.save5x2Outro(st.outro); }
      draw();
    } }],
  });
}

/** Todas as opções de um dia abaixo do mínimo, cada uma com Aplicar. */
function abrirSugestoes(i) {
  const x = sugCache[i]; if (!x) return; const m = modelo();
  openModal({
    title: `${m.unidades[x.unidade].nome} · ${m.funcoes[x.funcao]} · ${diaTxt(x.date)}`,
    body: `<div class="x5-ops">${x.opcoes.map((o, k) => `<div class="x5-op"><b>${esc(o.texto)}</b>${o.tipo !== 'extra' ? `<small>${o.novos ? `deixa ${o.novos} outro${o.novos > 1 ? 's' : ''} dia/loja abaixo do mínimo` : 'não deixa nada abaixo do mínimo'}</small>` : '<small>use “Equipe → Incluir extra” ou o clique no dia</small>'}${o.aplica ? `<button type="button" class="btn sm" data-ap="${k}">Aplicar</button>` : ''}</div>`).join('')}</div>`,
    onMount: (md) => md.el.addEventListener('click', async (ev) => { const b = ev.target.closest('[data-ap]'); if (!b) return; const o = x.opcoes[+b.dataset.ap]; md.close(); await salvar(o.aplica.folgas, o.aplica.cobre); toast('Sugestão aplicada.'); draw(); }),
    actions: [{ label: 'Fechar' }],
  });
}

// ---------- cobertura manual ----------
/** Modo "eu escolho": o sistema sugere só as folgas; quem cobre outra loja é escolhido à mão. */
const manual = () => !!(modo === 'outro' ? st.outro?.coberturaManual : st.cfg?.coberturaManual);
async function setManual(v) {
  if (modo === 'outro') { st.outro = { ...st.outro, coberturaManual: v }; await D.save5x2Outro(st.outro); }
  else { st.cfg = { ...st.cfg, coberturaManual: v }; await D.save5x2Cfg(st.cfg); }
}
async function trocarCobModo(v) {
  if ((v === 'manual') === manual()) return;
  const m = modelo();
  if (v === 'manual') {
    const tem = Object.values(m.cobre || {}).some((o) => Object.keys(o || {}).length);
    let limpar = false;
    if (tem) limpar = await confirmBox(`Você vai escolher quem cobre quem. Tirar as coberturas automáticas de ${C.monthLabel(mk)} e começar do zero? (As folgas continuam.) Em "Cancelar" elas ficam e você só ajusta.`, { okLabel: 'Tirar e começar do zero', title: 'Cobertura manual' });
    await setManual(true);
    if (limpar) await salvar(m.folgas || {}, {});
  } else {
    if (!(await confirmBox('Voltar para o automático? As coberturas deste mês serão refeitas pelo sistema (as folgas continuam).', { okLabel: 'Refazer automático' }))) return;
    await setManual(false);
    const cobre = (modo === 'rei' ? E.cobrirRei : C.cobrir5x2)({ weeks: semanas(), pessoas: m.pessoas, unidades: m.unidades, folgas: m.folgas || {}, unavailable: m.unavailable, aprendido: modo === 'rei' ? E.aprendizadoCobertura(st.vizinhos?.ant?.cobre) : undefined });
    await salvar(m.folgas || {}, cobre);
  }
  draw();
}
const situacao = (m, u, f, d) => {
  const tem = C.naUnidade5x2({ pessoas: m.pessoas, unidade: u, unidades: m.unidades, funcao: f, d, folgas: m.folgasLivres || m.folgas, cobre: m.cobre, unavailable: m.unavailable });
  const min = ((C.unidadesNoDia(m.unidades, d)[u]?.minimos || {})[f] || [])[C.weekday(d)] || 0;
  return { tem, min };
};
const diaTxt = (d) => `${C.DIAS_SEM_LONGO[C.weekday(d)].toLowerCase()} ${C.fmtDM(d)}`;
/** Clique no dia de uma pessoa: escolher trabalhar na própria loja, folga ou cobrir uma loja (mostra o que falta em cada uma). */
function abrirDia(pid, d) {
  const dono = semanaDoVizinho(d); // v1.38: a semana e do mes vizinho — a mudanca vai para a escala dele (antes bloqueava)
  const m = modelo();
  const p = m.pessoas.find((x) => x.id === pid); if (!p) return;
  const folga = (m.folgas[pid] || []).includes(d), vai = (m.cobre[pid] || {})[d];
  const comp = folga && m.compradas?.has(`${pid}|${d}`); // v1.46
  const atual = vai || (comp ? 'FC' : folga ? 'F' : 'T');
  const fs = C.funcoesP(p);
  const info = (u) => fs.map((f) => { const s = situacao(m, u, f, d); return `<span class="${s.tem < s.min ? 'x5-falta-t' : ''}">${esc(m.funcoes[f] || f)} ${s.tem} de ${s.min}</span>`; }).join(' · ');
  const outras = Object.entries(m.unidades).filter(([u, un]) => u !== p.unidade && C.abreEm(un, d));
  const op = (k, titulo, sub) => `<button type="button" class="x5-op ${atual === k ? 'on' : ''}" data-op="${esc(k)}"><b>${titulo}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
  const tz = turnosCtx(m, semanas()); const tl = tz.T(p.unidade, d); const iAt = tl.length > 1 && atual === 'T' ? Math.min(tz.atrib[pid]?.[d] ?? 0, tl.length - 1) : -1;
  const hd = modo === 'rei' && m.horasModo === 'unico' && atual !== 'F' ? (st._carga?.[pid]?.dias || {})[d] || null : null; // v1.35: horario do dia
  const opT = tl.length > 1 ? tl.map((x, i) => `<button type="button" class="x5-op ${iAt === i ? 'on' : ''}" data-op="T" data-tn="${i}"><b>${esc(C.NOMES_TURNO(tl.length)[i])} em ${esc(m.unidades[p.unidade].nome)} · ${esc(curtoH(x[0]))} às ${esc(curtoH(x[1]))}</b><small>${info(p.unidade)}</small></button>`).join('') : '';
  openModal({
    title: `${nomeCurto(p.nome)} · ${diaTxt(d)}`,
    body: `<div class="x5-ops">${opT || op('T', `Trabalha em ${esc(m.unidades[p.unidade].nome)}`, info(p.unidade))}${op('F', 'Folga', '')}${folga && modo === 'rei' && !m.pessoas.find((x) => x.id === pid)?.extra ? op('FC', 'Folga comprada', 'Trabalha neste dia e recebe; já conta como a folga da semana') : ''}
      ${outras.map(([u, un]) => op(u, `Cobrir ${esc(un.nome)}`, info(u))).join('')}</div>
      ${p.podeCobrir === false && outras.length ? '<p class="muted small">Na equipe está marcado que não cobre outras lojas.</p>' : ''}
      ${hd ? `<div class="x5-hd"><h4>Horário deste dia</h4><div class="x5-hd-l"><label>Entrada <input class="in" type="time" step="300" data-hd="ini" value="${esc(hd.ini)}"></label><label>Saída <input class="in" type="time" step="300" data-hd="fim" value="${esc(hd.fim)}"></label>
        <button type="button" class="btn primary sm" data-hdsalva="1">Salvar horário</button>${hd.manual ? '<button type="button" class="btn sm" data-hdvolta="1">Voltar ao normal</button>' : ''}</div>
        <p class="muted small">Só para ${esc(nomeCurto(p.nome))} neste dia.</p></div>` : ''}`,
    onMount: (md) => md.el.addEventListener('click', async (ev) => {
      const hs = ev.target.closest('[data-hdsalva],[data-hdvolta]');
      if (hs) {
        const ini = md.el.querySelector('[data-hd=ini]').value, fim = md.el.querySelector('[data-hd=fim]').value;
        if (hs.dataset.hdsalva && !(ini && fim && ini < fim)) { toast('Confira a entrada e a saída.'); return; }
        const hdia = { ...(st.mes.horasDia || {}) }; const meu = { ...(hdia[pid] || {}) };
        if (hs.dataset.hdsalva) meu[d] = [ini, fim]; else delete meu[d];
        hdia[pid] = meu; st.mes = { ...st.mes, horasDia: hdia }; md.close();
        await salvaMes(st.mes); draw(); return;
      }
      const b = ev.target.closest('[data-op]'); if (!b) return;
      const k = b.dataset.op; md.close();
      if (dono) { await salvaDiaVizinho(dono, pid, d, k); return; }
      if (k === 'FC' || comp) { // v1.46: so liga/desliga a marca de comprada no dia de folga (o resto da escala fica igual)
        const cp = { ...(st.mes.compradas || {}) }; const l = new Set(cp[pid] || []); k === 'FC' ? l.add(d) : l.delete(d); cp[pid] = [...l].sort();
        st.mes = { ...st.mes, compradas: cp };
        if (k === 'FC' || k === 'F') { await salvaMes(st.mes); draw(); return; }
      }
      const fl = new Set(m.folgas[pid] || []); k === 'F' ? fl.add(d) : fl.delete(d);
      if (k === 'F' && modo === 'rei') { // v1.39 (15/12): marcou folga e a semana ficou com 3 -> tira a outra (o domingo, se a nova nao for domingo) e avisa
        const week = semanas().find((w) => w.includes(d)); const p = m.pessoas.find((x) => x.id === pid);
        const corta = week && p && E.folgaParaCortar({ week, p, unidades: m.unidades, folgas: { ...m.folgas, [pid]: [...fl] }, d });
        if (corta) { fl.delete(corta); toast(`Tirei a folga de ${C.DIAS_SEM[C.weekday(corta)].toLowerCase()} ${C.fmtDM(corta)} — a semana ficaria com 3 folgas.`); }
      }
      const cb = { ...(m.cobre[pid] || {}) }; if (k !== 'T' && k !== 'F') cb[d] = k; else delete cb[d];
      const tira = k === 'T' && autoFerias.has(`${pid}|${d}`); // v1.38: tirar a cobertura de ferias = fica na loja dele (guardado)
      if (tira || autoFerias.has(`${pid}|${d}`)) await marcaSemAuto(pid, d, tira);
      if (b.dataset.tn !== undefined) await salvaTurno(pid, d, +b.dataset.tn);
      await salvar({ ...m.folgas, [pid]: [...fl].sort() }, { ...m.cobre, [pid]: cb }, [`${pid}|${d}`]);
      draw();
    }),
    actions: [{ label: 'Fechar' }],
  });
}
/** Clique no número da loja: escolher QUEM vem cobrir (gente de outras lojas trabalhando no dia, com o efeito na loja dela). */
function abrirCobrir(u, f, d) {
  const m = modelo();
  const un = m.unidades[u]; if (!un) return;
  const s = situacao(m, u, f, d);
  const livre = (p) => C.abreEm(m.unidades[p.unidade], d) && !((m.folgasLivres || m.folgas)[p.id] || []).includes(d) && !m.unavailable(p.id, d);
  const vindo = m.pessoas.filter((p) => (m.cobre[p.id] || {})[d] === u && C.funcoesP(p).includes(f)); // v1.39 (15/12): no Atendimento nao mostra quem veio cobrir a Manipulacao
  const cands = m.pessoas.filter((p) => p.unidade !== u && C.funcoesP(p).includes(f) && livre(p) && (m.cobre[p.id] || {})[d] !== u)
    .map((p) => { const ja = (m.cobre[p.id] || {})[d]; const casa = situacao(m, p.unidade, f, d); return { p, ja, casa, fica: casa.tem - (ja ? 0 : 1) }; })
    .sort((a, b) => (a.p.podeCobrir === false) - (b.p.podeCobrir === false) || (b.fica - b.casa.min) - (a.fica - a.casa.min) || a.p.nome.localeCompare(b.p.nome));
  const linha = (c) => `<button type="button" class="x5-op ${c.p.podeCobrir === false ? 'nao' : ''}" data-vem="${esc(c.p.id)}"><b>${esc(nomeCurto(c.p.nome))}</b><small>de ${esc(m.unidades[c.p.unidade].nome)} · ${esc(rotulo(c.p, m))}${c.ja ? ` · hoje cobrindo ${esc(m.unidades[c.ja].nome)}` : ` · ${esc(m.unidades[c.p.unidade].nome)} fica com <span class="${c.fica < c.casa.min ? 'x5-falta-t' : ''}">${c.fica} de ${c.casa.min}</span>`}${c.p.podeCobrir === false ? ' · marcado que não cobre' : ''}</small></button>`;
  openModal({
    title: `${un.nome} · ${m.funcoes[f] || f} · ${diaTxt(d)}`,
    body: `<p class="x5-sit ${s.tem < s.min ? 'falta' : 'ok'}">${s.tem} de ${s.min} no mínimo${s.tem < s.min ? ` — falta${s.min - s.tem > 1 ? 'm' : ''} ${s.min - s.tem}` : ' ✓'}</p>
      ${vindo.length ? `<p class="muted small">Já vem cobrir</p><div class="x5-ops">${vindo.map((p) => `<div class="x5-op on"><b>${esc(nomeCurto(p.nome))}</b><small>de ${esc(m.unidades[p.unidade].nome)}</small><button type="button" class="btn sm" data-tira="${esc(p.id)}">Tirar</button></div>`).join('')}</div>` : ''}
      <p class="muted small">Quem pode vir (trabalhando nesse dia em outra loja)</p>
      <div class="x5-ops">${cands.map(linha).join('') || '<p class="muted">Ninguém de outra loja com essa função trabalhando nesse dia.</p>'}</div>`,
    onMount: (md) => md.el.addEventListener('click', async (ev) => {
      const v = ev.target.closest('[data-vem]'), t = ev.target.closest('[data-tira]'); if (!v && !t) return;
      const pid = (v || t).dataset[v ? 'vem' : 'tira']; md.close();
      const dono = semanaDoVizinho(d); if (dono) { await salvaDiaVizinho(dono, pid, d, v ? u : 'T'); return; } // v1.38
      const cb = { ...(m.cobre[pid] || {}) }; if (v) cb[d] = u; else delete cb[d];
      if (autoFerias.has(`${pid}|${d}`)) await marcaSemAuto(pid, d, !v); // v1.38: tirou a cobertura de ferias — fica guardado
      await salvar(m.folgas, { ...m.cobre, [pid]: cb }, [`${pid}|${d}`]);
      draw();
    }),
    actions: [{ label: 'Fechar' }],
  });
}

// ---------- acoes ----------
let wiredRoot = null;
function wire() {
  if (wiredRoot === root) return; wiredRoot = root;
  root.addEventListener('click', async (ev) => {
    const cel = ev.target.closest('td.c[data-p]');
    if (cel) { abrirDia(cel.dataset.p, cel.dataset.d); return; }
    const cc = ev.target.closest('td.cc[data-u]');
    if (cc) { abrirCobrir(cc.dataset.u, cc.dataset.f, cc.dataset.d); return; }
    const nmc = ev.target.closest('td.nm[data-hp]');
    if (nmc) { abrirHorarioPessoa(nmc.dataset.hp); return; }
    const b = ev.target.closest('[data-act]'); if (!b) return;
    ev.preventDefault();
    try {
      const act = b.dataset.act;
      if (act === 'modo') { modo = b.dataset.m; try { sessionStorage.setItem('5x2modo', modo); } catch (e) { /* ok */ } await render(root, mk); }
      else if (act === 'gerar') { const fx = modo === 'rei' ? st.mes?.folgas : modelo().folgas; if (!fx || !Object.keys(fx).length) await gerar(); else if (modo === 'rei') abrirGerarPeriodo(); else if (await confirmBox('Gerar a escala do mês de novo? As folgas e coberturas ajustadas à mão serão refeitas.', { okLabel: 'Gerar de novo' })) await gerar(); }
      else if (act === 'cobmodo') await trocarCobModo(b.dataset.v);
      else if (act === 'tmodo') { if (b.dataset.v === 'manual') abrirMeuHorario(); else { await setTcfg({ turnosModo: 'auto' }); draw(); } }
      else if (act === 'meuhorario') abrirMeuHorario();
      else if (act === 'hsloja') { lojaHs = b.dataset.u; draw(); }
      else if (act === 'versao') { await trocaVersao(b.dataset.v); }
      else if (act === 'usarB') { if (await confirmBox('Usar a versão B como a escala oficial do mês? A versão A atual passa a ser a versão B (nada é apagado).', { okLabel: 'Usar a B' })) { const a0 = versao === 'A' ? st.mes : st.mesA, b0 = versao === 'B' ? st.mes : st.mesB; if (a0) await D.save5x2MesB(mk, a0); await D.save5x2Mes(mk, b0); /* v1.45.1: B antes, para a A ficar a mais nova; depois le de volta (datas de quem gravou) */ const nv = await D.load5x2(mk); st = { ...nv, mesA: nv.mes }; versao = 'A'; st.mes = st.mesA; toast('A versão B agora é a oficial.'); draw(); } }
      else if (act === 'hloja' && st.mes) { st.mes = { ...st.mes, horarioModo: b.dataset.v, horarioLoja: b.dataset.v === 'loja' }; await salvaMes(st.mes); draw(); }
      else if (act === 'diacedo' && st.mes) { st.mes = { ...st.mes, diaCedo: { ...(st.mes.diaCedo || {}), [b.dataset.u]: b.dataset.d } }; await salvaMes(st.mes); draw(); }
      else if (act === 'aplicaconf') { const x = confCache[+b.dataset.i]; if (x?.aplica) {
        if (x.dono) { // semana do mes anterior: grava dia a dia na escala dona
          const vz = [st.vizinhos?.ant, st.vizinhos?.prox].find((v) => v && v.mk === x.dono);
          const antes = new Set((vz?.folgas || {})[x.pid] || []), depois = new Set(x.aplica[x.pid] || []); // so o mes dono (a copia em janeiro pode estar velha)
          const sem = C.semanasDoMes(x.dono).find((w) => w.includes(x.semana)) || [];
          let r = null; for (const d of sem) if (antes.has(d) !== depois.has(d)) r = (await D.editaDiaVizinho(x.dono, x.pid, d, depois.has(d) ? 'F' : 'T')) || r;
          if (r && vz) { vz.folgas = r.folgas; vz.cobre = r.cobre; }
          if (!r) { toast(`Não gravei: a escala de ${C.monthLabel(x.dono)} não está confirmada ou já está assim.`, 'err'); draw(); return; }
        } else await salvar(x.aplica, st.mes?.cobre || {});
        toast('Ajuste aplicado.'); draw(); } }
      else if (act === 'aplicasug') { const sg = sugCache[+b.dataset.i]; const o = sg?.opcoes[+(b.dataset.o || 0)]; if (o?.aplica) { await salvar(o.aplica.folgas, o.aplica.cobre); toast('Sugestão aplicada.'); draw(); } }
      else if (act === 'maissug') abrirSugestoes(+b.dataset.i);
      else if (act === 'refazer' && versao === 'B') { toast('Para alterar a equipe, volte para a versão A (oficial).', 'err'); }
      else if (act === 'refazer') { if (await confirmBox('Voltar para a confirmação da equipe? A escala deste mês será refeita.', { okLabel: 'Alterar equipe' })) { const extras = extrasMes(); const hs = D.horarioDoMes(st.mes || st.horarioSalvo); await D.save5x2Mes(mk, { extras, confirmado: false, ...hs }); st.extrasSalvos = extras; st.horarioSalvo = hs; st.mes = null; draw(); } } // v1.34.9: alterar equipe NAO apaga os feriados do mes
      else if (act === 'ajustes') (modo === 'outro' ? abrirCadastro() : abrirAjustes());
      else if (act === 'extra') abrirExtra();
      else if (act === 'equipe') abrirEquipe();
      else if (act === 'rmextra') { if (await confirmBox('Tirar este dia especial? A escala não é refeita; confira as folgas desse dia.', { okLabel: 'Tirar' })) { await gravaExtras(extrasMes().filter((x) => x.id !== b.dataset.id)); draw(); } }
      else if (act === 'comprada') abrirComprada(); // v1.46
      else if (act === 'print') { if (modo === 'rei') abrirFolha(); else { document.body.classList.add('print-5x2'); window.print(); setTimeout(() => document.body.classList.remove('print-5x2'), 500); } }
    } catch (e) { toast(e.message, 'err'); }
  });
}

/** v1.36: troca entre a escala oficial (A) e a versao B; a B nasce gerada com a mesma equipe e os mesmos feriados. */
async function trocaVersao(v) {
  if (v === versao) return;
  if (versao === 'A') st.mesA = st.mes; else st.mesB = st.mes;
  versao = v;
  if (v === 'B' && !st.mesB) {
    if (!st.mesA) { versao = 'A'; return toast('Gere a escala oficial primeiro.', 'err'); }
    // v1.49 (Marcelo 30/12): a B nasce IGUAL a A (com tudo o que ele ja ajustou) e o sistema so sugere as semanas escolhidas
    const copia = JSON.parse(JSON.stringify(st.mesA)); delete copia.id; delete copia.sessao; copia.alteradaB = false;
    st.mes = copia; gerandoB = true; try { await salvaMes(st.mes); } finally { gerandoB = false; } st.mesB = st.mes;
    draw(); abrirGerarPeriodo(true);
    return;
  }
  st.mes = v === 'B' ? st.mesB : st.mesA;
  draw();
}
const barraVersao = () => (modo === 'rei' && st.mesA ? `<div class="x5-versao"><span>Escala:</span><div class="seg sm"><button class="${versao === 'A' ? 'on' : ''}" data-act="versao" data-v="A">Versão A (oficial)</button><button class="${versao === 'B' ? 'on' : ''}" data-act="versao" data-v="B">${st.mesB ? 'Versão B' : '＋ Criar versão B (a partir da A)'}</button></div>${versao === 'B' ? '<button class="btn sm" data-act="usarB">Usar a B como oficial</button>' : ''}${infoAlteracao()}</div>` : '');
/** v1.45: quem alterou por ultimo e se a B esta mais nova que a oficial (a equipe ve a oficial). */
const quando = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às'); } catch { return ''; } };
function infoAlteracao() {
  const a = st.mesA, b = st.mesB, x = st.mes;
  const ult = x?.updatedAt ? `<span class="x5-alt">Alterada por ${esc(x.updatedBy || '—')} em ${quando(x.updatedAt)}</span>` : '';
  const aviso = versao === 'B' ? '<span class="badge warn" title="Os outros logins abrem a versão A">Os outros logins veem a versão A (oficial)</span>'
    : b?.alteradaB !== false && b?.updatedAt && a?.updatedAt && Date.parse(b.updatedAt) > Date.parse(a.updatedAt) ? '<span class="badge warn" title="Abra a B e use &quot;Usar a B como oficial&quot; para a equipe ver">A versão B foi alterada depois da oficial</span>' : '';
  return ult + aviso;
}
/**
 * v1.43 (Marcelo 16/12): gerar de novo SO num periodo — "essa coisa de ficar gerando tudo mata o que ja tinha feito".
 * O periodo vira semanas inteiras (segunda a domingo); fora delas folgas e coberturas ficam como estao.
 */
function abrirGerarPeriodo(paraB = false) {
  const ws = semanas().filter((w) => w[0].slice(0, 7) === mk);
  const op = ws.map((w, i) => `<label class="inline gp-sem"><input type="checkbox" class="gp-w" value="${i}"> ${C.fmtDM(w[0])} a ${C.fmtDM(w[6])}</label>`).join('');
  openModal({
    title: paraB ? 'Versão B — o que o sistema sugere de novo' : 'Gerar de novo — escolha o período',
    body: `${paraB ? '<p class="x5-bnova">A versão B começou <b>igual à A</b>, com tudo o que você já fez. Marque as semanas que o sistema deve sugerir de novo — ele parte do que já está feito (folgas de domingo e quem cobre quem). Se fechar sem marcar, a B fica igual à A.</p>' : ''}<p class="muted small">Marque só as semanas que quer refazer (segunda a domingo). As outras semanas ficam como estão, com os seus ajustes à mão. Depois confira o quadro "Conferência das folgas", que avisa se algum domingo ficou fora do ciclo.</p>
      <div class="gp-lista">${op}</div><label class="inline"><input type="checkbox" class="gp-todas"> Mês inteiro (refaz tudo)</label>`,
    onMount: (md) => md.el.addEventListener('change', (e) => { if (e.target.classList.contains('gp-todas')) md.$$('.gp-w').forEach((c) => { c.checked = e.target.checked; }); }),
    actions: [{ label: paraB ? 'Deixar igual à A' : 'Cancelar', onClick: paraB ? () => toast('Versão B criada igual à A. Mude o que quiser — a A (oficial) continua igual.') : undefined }, { label: paraB ? 'Sugerir estas semanas' : 'Gerar', kind: 'primary', onClick: async (md) => {
      const sel = md.$$('.gp-w:checked').map((c) => ws[+c.value]);
      if (!sel.length) { toast('Marque pelo menos uma semana.', 'err'); return false; }
      if (sel.length === ws.length) { if (!(await confirmBox('Refazer o mês inteiro? As folgas e coberturas ajustadas à mão serão refeitas.', { okLabel: 'Refazer tudo' }))) return false; await gerar(); return; }
      // v1.49 (revisão): semanas não seguidas = refaz bloco a bloco, cada bloco continua o domingo da semana mantida antes dele
      const idx = md.$$('.gp-w:checked').map((c) => +c.value), blocos = [];
      for (const i of idx) { const b = blocos[blocos.length - 1]; if (b && b.at(-1) === i - 1) b.push(i); else blocos.push([i]); }
      for (const b of blocos) await gerar(null, new Set(b.flatMap((i) => ws[i])));
    } }],
  });
}

async function gerar(ids = null, soDias = null) {
  const antes = soDias && st.mes ? { folgas: st.mes.folgas || {}, cobre: st.mes.cobre || {}, plano: st.mes.plano } : null; // v1.43: periodo
  const velhas = st.mes?.folgas || {}, velhoCo = st.mes?.cobre || {}; // v1.45: dias do extra marcados a mao (antes de zerar o mes)
  if (modo === 'rei') {
    let equipe = ids || st.mes?.equipe || [];
    if (!ids && lerEquipeTela) { const r = lerEquipeTela(); if (!r.lista.length) return toast('Inclua pelo menos uma pessoa.', 'err'); equipe = await salvaEquipe(r.lista, r.marcados); }
    if (!equipe.length) return toast('Marque pelo menos uma pessoa.', 'err');
    st.mes = antes ? { ...st.mes } : { equipe, confirmado: true, folgas: {}, turnos: {}, extras: extrasMes(), ...D.horarioDoMes(st.mes || st.horarioSalvo || {}) }; // v1.37.1: mantem modo, terca e horarios a mao
  }
  const m = modelo();
  if (modo === 'rei') { // v1.26: regras de 24/11 (folga fixa / solta, mesma pessoa cobre, compensatoria)
    // v1.34.5: grupos do domingo continuam da Escala de domingo antiga (mes atual e anterior); mes vizinho da 5x2 vale mais
    const escDom = [];
    for (const k of [C.addMonths(mk, -1), mk]) { try { escDom.push(await D.loadSundays(k)); } catch { /* sem escala de domingo */ } }
    // v1.38.2: com a 5x2 do mes anterior confirmada, os domingos seguem dela (ultimo domingo de folga de cada um) e a
    // Escala de domingo antiga nao manda mais neste mes
    const ant5x2 = st.vizinhos?.ant && st.vizinhos.ant.folgas ? st.vizinhos.ant : null;
    const gruposAntes = ant5x2
      ? { ...gruposViz(), ...E.gruposDaFolga5x2(ant5x2.folgas, m.ciclo) } // sem domingo de folga no mes anterior: fica o grupo do plano (Igor/Jeferson -> 17/01)
      : { ...E.gruposDaEscalaDomingo({ escalas: escDom, pessoas: m.pessoas, unavailable: m.unavailable, ciclo: m.ciclo }), ...gruposViz() };
    const domingosFixos = ant5x2 ? {} : E.domingosDecididos({ escalas: escDom, pessoas: m.pessoas, inicio: m.inicio });
    // v1.49 (Marcelo 30/12): "a B tem que aprender com a A" — ao refazer so algumas semanas, as outras (o que ele ja fez)
    // viram ponto de partida: coberturas dele contam no aprendizado e o domingo continua do ultimo domingo de folga ja feito
    const mantidos = antes ? semanas().flat().filter((d) => !soDias.has(d) && (!m.inicio || d >= m.inicio)) : [];
    const aprendido = E.aprendizadoCobertura(st.vizinhos?.ant?.cobre); // coberturas do mes anterior, com os ajustes a mao
    if (antes) for (const [id, c] of Object.entries(antes.cobre || {})) for (const [d, u] of Object.entries(c || {})) if (u && mantidos.includes(d)) { (aprendido[id] = aprendido[id] || {})[u] = (aprendido[id][u] || 0) + 2; } // o que ele fez vale mais
    const diasG = semanas().flat().filter((d) => !m.inicio || d >= m.inicio);
    const eqL = equipeLista(); const vemExtra = Object.fromEntries(m.pessoas.filter((p) => p.extra).map((p) => [p.id, diasDoExtra(eqL.find((x) => x.id === p.id)?.diasExtra, mk, diasG)]).filter(([, v]) => v)); // v1.48
    const semDiasExtra = [];
    const fixosExtra = new Set(m.pessoas.filter((p) => p.extra).map((p) => p.id)); // v1.45/v1.48: extra nunca entra na 5x2 (Thamires aparecia o mes todo)
    let decid = decididasViz(), grAntes = gruposAntes;
    if (antes && mantidos.length) {
      const fm = Object.fromEntries(Object.entries(antes.folgas || {}).map(([id, l]) => [id, (l || []).filter((d) => mantidos.includes(d))]));
      decid = { dias: [...new Set([...(decid?.dias || []), ...mantidos])], folgas: Object.fromEntries([...new Set([...Object.keys(decid?.folgas || {}), ...Object.keys(fm)])].map((id) => [id, [...(decid?.folgas?.[id] || []), ...(fm[id] || [])]])) };
      const antesDoPeriodo = Object.fromEntries(Object.entries(fm).map(([id, l]) => [id, l.filter((d) => d < [...soDias].sort()[0])]));
      grAntes = { ...gruposAntes, ...E.gruposDaFolga5x2(antesDoPeriodo, m.ciclo) }; // domingo segue o ultimo domingo de folga que ele ja deu
    }
    const args = { weeks: semanas(), pessoas: m.pessoas.filter((p) => !fixosExtra.has(p.id)), unidades: m.unidades, semFolga: m.semFolga, unavailable: m.unavailable, inicio: m.inicio, decididas: decid, gruposAntes: grAntes, domingosFixos, aprendido, ciclo: m.ciclo };
    const r = E.gerarRei(args);
    // v1.45: gerar de novo nao refaz o extra — ele fica com os dias marcados a mao (so entra quem ainda nao tinha dias)
    for (const p of m.pessoas) if (fixosExtra.has(p.id)) { const vem = vemExtra[p.id]; const trab = velhas[p.id] ? diasG.filter((d) => !velhas[p.id].includes(d)).length : 0;
      // v1.48: extra sem dias escolhidos e com cara de 5x2 (antes da v1.48 ele entrava no gerador — Thamires) fica de folga ate marcar
      if (vem || !velhas[p.id] || trab > diasG.length * 0.45) { r.folgas[p.id] = vem ? diasG.filter((d) => !vem.has(d)) : [...diasG]; r.cobre[p.id] = vem ? Object.fromEntries(Object.entries(velhoCo[p.id] || {}).filter(([d]) => vem.has(d))) : {}; if (!vem) semDiasExtra.push(p.nome); continue; } r.folgas[p.id] = [...velhas[p.id]]; r.cobre[p.id] = { ...(velhoCo[p.id] || {}) }; } // v1.30: folga fixa só a escolhida na Equipe; o resto gira
    if (antes) { // v1.43: so as semanas escolhidas mudam
      const fo = {}, co = {};
      for (const id of new Set([...Object.keys(antes.folgas), ...Object.keys(r.folgas)])) fo[id] = [...(antes.folgas[id] || []).filter((d) => !soDias.has(d)), ...(r.folgas[id] || []).filter((d) => soDias.has(d))].sort();
      const novo = manual() ? {} : r.cobre;
      for (const id of new Set([...Object.keys(antes.cobre), ...Object.keys(novo)])) co[id] = { ...Object.fromEntries(Object.entries(antes.cobre[id] || {}).filter(([d]) => !soDias.has(d))), ...Object.fromEntries(Object.entries(novo[id] || {}).filter(([d]) => soDias.has(d))) };
      if (!antes.plano) st.mes.cicloDom = m.ciclo;
      st.mes.plano = antes.plano || r.plano;
      if (st.mes.compradas) st.mes.compradas = Object.fromEntries(Object.entries(st.mes.compradas).map(([id, l]) => [id, (l || []).filter((d) => !soDias.has(d))])); // v1.46: semanas refeitas perdem a FC
      await salvar(fo, co);
      await D.log('escala_5x2_gerada_periodo', mk);
      toast('Semanas escolhidas refeitas. O resto ficou como estava.' + (semDiasExtra.length ? ` ${semDiasExtra.join(', ')} (extra) está sem dias — marque em 👥 Equipe → 📅 Dias que vem.` : ''));
      return draw();
    }
    st.mes.plano = r.plano; st.mes.cicloDom = m.ciclo; // v1.44: o plano guarda o ciclo em que foi feito
    st.mes.compradas = {}; // v1.46: escala nova = sem folga comprada (marca de novo se precisar)
    await salvar(r.folgas, manual() ? {} : r.cobre);
    if (semDiasExtra.length) setTimeout(() => toast(`${semDiasExtra.join(', ')} (extra) está sem dias — ficou de folga. Marque em 👥 Equipe → 📅 Dias que vem.`, 'err', 8000), 600);
    await D.log('escala_5x2_gerada', mk);
    // v1.48: extras na semana da virada que e do mes vizinho — grava la tambem (Thamires: 28/12 a 03/01)
    const hojeG = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); let vz = 0;
    for (const w of semanas()) { const dono = semanaDoVizinho(w[0]); if (!dono) continue;
      for (const p of m.pessoas.filter((x) => x.extra)) { const vem = diasDoExtra(eqL.find((x) => x.id === p.id)?.diasExtra, dono, w); if (await D.ajustaExtraVizinho(dono, p.id, w, vem ? [...vem] : null, hojeG)) vz++; } }
    if (vz) { const v = versao; await render(root, mk); if (v === 'B' && st.mesB) { versao = 'B'; st.mes = st.mesB; } }
    return draw();
  }
  const r = C.gerar5x2({ weeks: semanas(), pessoas: m.pessoas, unidades: m.unidades, semFolga: m.semFolga, domingo3: m.domingo3, unavailable: m.unavailable });
  if (modo === 'outro' && st.outro.meses?.[mk]) st.outro.meses[mk] = { ...st.outro.meses[mk], turnos: {} };
  const cobre = manual() ? {} : C.cobrir5x2({ weeks: semanas(), pessoas: m.pessoas, unidades: m.unidades, folgas: r.folgas, unavailable: m.unavailable });
  await salvar(r.folgas, cobre);
  if (modo === 'rei') await D.log('escala_5x2_gerada', mk);
  draw();
}

/** Turno escolhido a mão para a pessoa no dia (abertura/fechamento). */
async function salvaTurno(pid, d, i) {
  if (modo === 'rei') { const t = { ...(st.mes.turnos || {}) }; t[pid] = { ...(t[pid] || {}), [d]: i }; st.mes.turnos = t; }
  else { const mm = st.outro.meses?.[mk] || {}; const t = { ...(mm.turnos || {}) }; t[pid] = { ...(t[pid] || {}), [d]: i }; st.outro.meses = { ...(st.outro.meses || {}), [mk]: { ...mm, turnos: t } }; }
}
/** v1.38: grava o dia na escala do mes dono da semana e atualiza a tela (sem recarregar a pagina). */
async function salvaDiaVizinho(dono, pid, d, k) {
  let r = await D.editaDiaVizinho(dono, pid, d, k);
  if (r && k === 'F' && modo === 'rei') { // v1.39: mesma regra das 3 folgas na semana do mes vizinho
    const mm = modelo(); const week = C.semanasDoMes(dono).find((w) => w.includes(d)); const p = mm.pessoas.find((x) => x.id === pid);
    const corta = week && p && E.folgaParaCortar({ week, p, unidades: mm.unidades, folgas: r.folgas, d });
    if (corta) { r = await D.editaDiaVizinho(dono, pid, corta, 'T'); toast(`Tirei a folga de ${C.DIAS_SEM[C.weekday(corta)].toLowerCase()} ${C.fmtDM(corta)} — a semana ficaria com 3 folgas.`); }
  }
  if (!r) { toast(`A escala de ${C.monthLabel(dono)} não está confirmada — mude por lá.`, 'err'); return; }
  for (const x of [st.vizinhos?.ant, st.vizinhos?.prox]) if (x && x.mk === dono) { x.folgas = r.folgas; x.cobre = r.cobre; if (r.compradas) x.compradas = r.compradas; }
  toast(`Salvo na escala de ${C.monthLabel(dono)} (a semana é de lá).`); draw();
}

/** v1.38: coberturas de ferias calculadas na tela (nao sao gravadas: continuam se ajustando sozinhas se as ferias mudarem). */
let autoFerias = new Map();
const semAutoFerias = (cobre, manter = []) => {
  const fica = new Set(manter); const out = {};
  for (const [id, mm] of Object.entries(cobre || {})) out[id] = Object.fromEntries(Object.entries(mm || {}).filter(([d, u]) => fica.has(`${id}|${d}`) || autoFerias.get(`${id}|${d}`) !== u));
  return out;
};

/** v1.38: a cobertura de ferias que o Marcelo tirou a mao nao volta sozinha (st.mes.semAuto = ['pessoa|data']). */
async function marcaSemAuto(pid, d, bloquear) {
  const s = new Set(st.mes?.semAuto || []); const k = `${pid}|${d}`; if (bloquear) s.add(k); else s.delete(k);
  st.mes = { ...st.mes, semAuto: [...s] };
}

/**
 * v1.46 (Marcelo 29/12): "Folga comprada" em lote — escolhe a semana e as lojas; as folgas dos dias em que a loja abre
 * viram FC (a pessoa trabalha e recebe, mas a folga da semana continua contada). Ex.: 28/12 a 03/01, todo mundo.
 */
function abrirComprada() {
  const m = modelo(); if (!m.folgas) return;
  const ws = semanas();
  const nomeW = (w) => `${C.fmtDM(w[0])} a ${C.fmtDM(w[w.length - 1])}`;
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); // AAAA-MM-DD no horario do Brasil
  const iH = Math.max(0, ws.findIndex((w) => w.includes(hoje)));
  const lojas = Object.entries(m.unidades);
  const pares = (w, us) => m.pessoas.filter((p) => !p.extra && us.includes(p.unidade)).flatMap((p) => w.filter((d) => (m.folgas[p.id] || []).includes(d)
    && C.abreEm(m.unidades[p.unidade], d) && !C.fechadoEm(m.unidades[p.unidade], d) && !m.unavailable(p.id, d)).map((d) => [p.id, d]));
  openModal({
    title: 'Folga comprada',
    body: `<label class="inline">Semana <select class="in" id="fc-sem">${ws.map((w, i) => `<option value="${i}" ${i === iH ? 'selected' : ''}>${esc(nomeW(w))}</option>`).join('')}</select></label>
      <div class="x5-ops">${lojas.map(([u, un]) => `<label class="inline"><input type="checkbox" data-fcl="${esc(u)}" checked> ${esc(un.nome)}</label>`).join('')}</div>
      <p class="muted small" id="fc-conta"></p>`,
    onMount: (md) => {
      const conta = () => { const w = ws[+md.el.querySelector('#fc-sem').value]; const us = [...md.el.querySelectorAll('[data-fcl]:checked')].map((x) => x.dataset.fcl);
        const pr = pares(w, us); const ja = pr.filter(([id, d]) => m.compradas.has(`${id}|${d}`)).length;
        md.el.querySelector('#fc-conta').textContent = `${pr.length} folga(s) nesta semana${ja ? ` · ${ja} já comprada(s)` : ''}.`; };
      md.el.addEventListener('change', conta); conta();
    },
    actions: [{ label: 'Cancelar' },
      { label: 'Desfazer', onClick: async (md) => { await aplicaComprada(md, false); } },
      { label: 'Marcar folga comprada', kind: 'primary', onClick: async (md) => { await aplicaComprada(md, true); } }],
  });
  async function aplicaComprada(md, on) {
    const w = ws[+md.el.querySelector('#fc-sem').value]; const us = [...md.el.querySelectorAll('[data-fcl]:checked')].map((x) => x.dataset.fcl);
    const pr = pares(w, us); if (!pr.length) { toast('Nenhuma folga nessa semana para essas lojas.'); return false; }
    const dono = semanaDoVizinho(w[0]);
    if (dono) await D.compraVizinho(dono, pr, on); // semana da virada: grava na escala dona (aparece igual nos dois meses)
    else {
      const cp = { ...(st.mes.compradas || {}) };
      for (const [id, d] of pr) { const l = new Set(cp[id] || []); on ? l.add(d) : l.delete(d); cp[id] = [...l].sort(); }
      st.mes = { ...st.mes, compradas: cp }; await salvaMes(st.mes);
    }
    if (dono) { const v = versao; await render(root, mk); if (v === 'B' && st.mesB) { versao = 'B'; st.mes = st.mesB; draw(); } } else draw();
    toast(on ? `Folga comprada marcada: ${pr.length} dia(s) em ${nomeW(w)}.` : `Folga comprada desfeita em ${nomeW(w)}.`);
  }
}
/**
 * v1.41 (Marcelo 15/12): "Escala para a equipe" — uma folha so (A4 deitada), todas as lojas ou uma, para imprimir
 * ou mandar no WhatsApp como imagem (no celular abre o compartilhar direto; no computador baixa a imagem e abre o WhatsApp).
 */
/** v1.50: A4 deitada (277 x 190 mm uteis) — equipe grande encolhe a folha para caber numa pagina so. */
function encaixaA4(el) {
  const f = el.querySelector('.folha'); if (!f) return; f.style.zoom = '';
  // mede fora da tela, na largura da folha (na tela o #folha-print fica escondido)
  const mm = 96 / 25.4, larg = 277 * mm, alt = 180 * mm;
  const ant = el.getAttribute('style') || '';
  el.style.cssText = `display:block;position:absolute;left:-10000px;top:0;width:${larg}px`;
  document.body.classList.add('fl-medindo');
  const w = f.scrollWidth, h = f.scrollHeight;
  document.body.classList.remove('fl-medindo'); el.setAttribute('style', ant);
  if (!w || !h) return;
  const z = Math.min(1.25, larg / w, alt / h); // pouca gente: aumenta a letra; muita gente: encolhe para caber numa folha
  if (Math.abs(z - 1) > 0.02) f.style.zoom = String(Math.floor(z * 100) / 100);
}
function abrirFolha() {
  const m = modelo(); const dias = semanas().flat(); let loja = '';
  const dados = () => montarFolha({ m, dias, carga: st._carga, sigla, mk, loja, nomeCurto, rotulo, versao: versao === 'B' ? 'versão B' : '' });
  const chips = () => `<div class="fl-chips">${['', ...Object.keys(m.unidades)].map((u) => `<button class="chip ${u === loja ? 'on' : ''}" data-fl="${esc(u)}">${u ? esc(m.unidades[u].nome) : 'Todas as lojas'}</button>`).join('')}</div>`;
  const nomeArq = () => `escala-${mk}${loja ? '-' + loja : ''}.png`;
  const imagem = () => new Promise((ok) => desenharFolha(dados()).toBlob((b) => ok(new File([b], nomeArq(), { type: 'image/png' })), 'image/png'));
  const baixar = (f) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const desenha = (md) => { md.$('#flchips').innerHTML = chips(); md.$('#flprev').innerHTML = htmlFolha(dados()); };
  openModal({
    title: 'Escala para a equipe', wide: true,
    body: '<div id="flchips"></div><div id="flprev" class="fl-prev"></div><p class="muted small">Uma folha só. No celular, "WhatsApp" abre o compartilhar com a imagem pronta; no computador, a imagem é baixada e o WhatsApp abre para você anexar.</p>',
    onMount: (md) => { desenha(md); md.el.addEventListener('click', (e) => { const b = e.target.closest('[data-fl]'); if (b) { loja = b.dataset.fl; desenha(md); } }); },
    actions: [
      { label: 'Fechar' },
      { label: '⬇ Baixar imagem', keepOpen: true, onClick: async () => { baixar(await imagem()); } },
      { label: '🖨 Imprimir (1 folha)', keepOpen: true, onClick: async () => {
        let el = document.getElementById('folha-print'); if (!el) { el = document.createElement('div'); el.id = 'folha-print'; document.body.appendChild(el); }
        el.innerHTML = htmlFolha(dados()); document.body.classList.add('print-folha'); encaixaA4(el); window.print(); setTimeout(() => document.body.classList.remove('print-folha'), 500);
      } },
      { label: '📲 WhatsApp', kind: 'primary', keepOpen: true, onClick: async () => {
        const f = await imagem(); const txt = `Escala de ${C.monthLabel(mk)}${loja ? ' — ' + m.unidades[loja].nome : ''} (Rei do Gado)`;
        if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: txt, text: txt }); } catch { /* cancelou */ } return; }
        baixar(f); window.open(`https://wa.me/?text=${encodeURIComponent(txt + ' — imagem em anexo')}`, '_blank'); toast('Imagem baixada. Anexe no WhatsApp que abriu.');
      } },
    ],
  });
}

async function salvar(folgas, cobre, manter = null) {
  // v1.38: so nas edicoes de UM dia (abrirDia/abrirCobrir passam 'manter') tira a cobertura de ferias calculada na tela;
  // gerar, refazer e sugestoes gravam o que calcularam inteiro (a cobertura de ferias de la foi feita com as folgas certas)
  if (modo === 'rei' && manter) cobre = semAutoFerias(cobre, manter);
  if (modo === 'rei') { st.mes.folgas = folgas; st.mes.cobre = cobre; await salvaMes(st.mes); if (versao === 'B') st.mesB = st.mes; else st.mesA = st.mes; }
  else { st.outro.meses = { ...(st.outro.meses || {}), [mk]: { ...(st.outro.meses?.[mk] || {}), folgas, cobre } }; await D.save5x2Outro(st.outro); }
}

async function gravaExtras(lista) {
  if (modo === 'rei') { // v1.36: feriados valem para as duas versoes
    st.mes = st.mes ? { ...st.mes, extras: lista } : null; st.extrasSalvos = lista;
    const a0 = versao === 'A' ? st.mes : st.mesA, b0 = versao === 'B' ? st.mes : st.mesB;
    await D.save5x2Mes(mk, a0 ? { ...a0, extras: lista } : { extras: lista, confirmado: false }); if (a0) st.mesA = { ...a0, extras: lista };
    if (b0) { await D.save5x2MesB(mk, { ...b0, extras: lista }); st.mesB = { ...b0, extras: lista }; }
  }
  else { st.outro.meses = { ...(st.outro.meses || {}), [mk]: { ...(st.outro.meses?.[mk] || {}), extras: lista } }; await D.save5x2Outro(st.outro); }
}

/**
 * Feriado / dia especial: marca o dia nas lojas escolhidas com horario proprio (feriado padrao 9h as 14h), minimo de
 * pessoas do dia (pode precisar de mais gente) e observacao. Tambem abre loja num dia em que ela fecha (ex.: segunda).
 */
function abrirExtra() {
  const m = modelo();
  const y = +mk.slice(0, 4);
  const ateW = modo !== 'rei' ? C.monthEnd(mk) : (() => { const w = semanas(); return w.length ? w[w.length - 1][w[w.length - 1].length - 1] : C.monthEnd(mk); })();
  const feriados = [...C.feriadosNacionais(y), ...C.feriadosNacionais(y + 1)].filter((f) => f.date >= C.monthStart(mk) && f.date <= ateW); // inclui 01/01 na escala de dezembro
  const ja = new Set([...extrasMes(), ...extrasViz()].map((x) => x.date));
  // feriado: horario de domingo da loja (shopping 11h-21h; Rei do Gado 9h-14h); sem domingo, 9h-14h
  const hDom = (Object.values(m.unidades).find((u) => (u.abre || []).includes(0) && (u.horario || {})[0]?.[0]) || {}).horario?.[0] || ['09:00', '14:00'];
  const ferIni = hDom[0], ferFim = hDom[1];
  const minNormal = (d, f) => { const u = Object.values(m.unidades)[0]; const w = C.weekday(d); const ref = (u.abre || []).includes(w) ? w : 2; return ((u.minimos || {})[f] || [])[ref] ?? ''; };
  openModal({
    title: 'Feriado / dia especial',
    body: `${feriados.length ? `<p class="muted small">Feriados nacionais do mês</p><div class="x5-fer">${feriados.map((f) => `<button type="button" class="chip" data-fer="${f.date}" data-nome="${esc(f.nome)}">${C.fmtDM(f.date)} ${esc(f.nome)}${ja.has(f.date) ? ' ✓' : ''}</button>`).join('')}</div>` : ''}
      <div class="grid2"><label>Dia<input class="in" type="date" id="ex_d" min="${C.monthStart(mk)}" max="${ateW}"></label>
      <label>Tipo<select class="in" id="ex_t">${modo === 'rei' ? '<option value="horario">Horário diferente (dia normal)</option>' : ''}<option value="feriado">Feriado (horário diferente)</option>${modo === 'rei' ? '<option value="fechado">Loja fechada (ninguém trabalha)</option>' : ''}<option value="extra">Abrir num dia que fecha (ex.: segunda)</option></select></label>
      <label>Abre<input class="in" type="time" step="900" id="ex_i" value="${ferIni}"></label><label>Fecha<input class="in" type="time" step="900" id="ex_f" value="${ferFim}"></label>
      <label>Mínimo de atendimento por loja<input class="in" type="number" min="0" max="20" id="ex_ma"></label><label>Mínimo de manipulação por loja<input class="in" type="number" min="0" max="20" id="ex_mm"></label></div>
      <p class="muted small">Lojas</p><div class="x5-dias" id="ex_l">${Object.entries(m.unidades).map(([id, un]) => `<label><input type="checkbox" value="${esc(id)}" checked><span>${esc(un.nome)}</span></label>`).join('')}</div>
      <label>Observação<input class="in" id="ex_o" maxlength="80" placeholder="ex.: Proclamação da República"></label>
      <p class="lack" id="ex_err"></p>`,
    onMount: (md) => {
      const preenche = () => { const d = md.$('#ex_d').value; if (!d) return; const w = C.weekday(d);
        const fecha = Object.values(m.unidades).every((u) => !(u.abre || []).includes(w));
        if (fecha && md.$('#ex_t').value === 'feriado') md.$('#ex_t').value = 'extra';
        if (!md.$('#ex_ma').value) md.$('#ex_ma').value = minNormal(d, 'atendimento');
        if (!md.$('#ex_mm').value) md.$('#ex_mm').value = minNormal(d, 'manipulacao'); };
      md.$('#ex_d').addEventListener('change', preenche);
      md.el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-fer]'); if (!b) return;
        md.$('#ex_d').value = b.dataset.fer; md.$('#ex_o').value = b.dataset.nome; md.$('#ex_t').value = 'feriado'; md.$('#ex_i').value = ferIni; md.$('#ex_f').value = ferFim; md.$('#ex_ma').value = ''; md.$('#ex_mm').value = ''; preenche(); });
      md.$('#ex_t').addEventListener('change', () => { if (md.$('#ex_t').value === 'extra') { const h = (Object.values(m.unidades)[0]?.horario || {})[2] || []; if (h[0]) { md.$('#ex_i').value = h[0]; md.$('#ex_f').value = h[1]; } } else { md.$('#ex_i').value = ferIni; md.$('#ex_f').value = ferFim; } });
    },
    actions: [{ label: 'Cancelar' }, { label: 'Salvar', kind: 'primary', onClick: async (md) => {
      const date = md.$('#ex_d').value, lojas = md.$$('#ex_l input:checked').map((i) => i.value), tipo = md.$('#ex_t').value;
      const ini = md.$('#ex_i').value, fim = md.$('#ex_f').value;
      const abertas = new Set(Object.entries(m.unidades).filter(([, u]) => date && (u.abre || []).includes(C.weekday(date))).map(([id]) => id));
      const erro = !date ? 'Escolha o dia.' : semanaDoVizinho(date) ? `Essa semana é da escala de ${C.monthLabel(semanaDoVizinho(date))} — marque o dia lá.` : !lojas.length ? 'Marque pelo menos uma loja.' : tipo !== 'fechado' && (!ini || !fim) ? 'Informe o horário.' : (tipo === 'fechado' && lojas.some((l) => !abertas.has(l))) ? 'Essa loja já não abre nesse dia.' : (tipo === 'extra' && lojas.some((l) => abertas.has(l))) ? 'Essa loja já abre nesse dia — use o tipo Feriado para mudar o horário.' : '';
      if (!erro && tipo === 'horario' && lojas.some((l) => !abertas.has(l))) { md.$('#ex_err').textContent = 'Essa loja não abre nesse dia — use "Abrir num dia que fecha".'; return false; }
      if (erro) { md.$('#ex_err').textContent = erro; return false; }
      const num = (v) => (v === '' ? null : Math.max(0, Math.floor(+v || 0)));
      const novo = tipo === 'fechado' ? { id: uid(), date, lojas, tipo, obs: md.$('#ex_o').value.trim() } : { id: uid(), date, lojas, ini, fim, tipo, minimos: { atendimento: num(md.$('#ex_ma').value), manipulacao: num(md.$('#ex_mm').value) }, obs: md.$('#ex_o').value.trim() };
      await gravaExtras([...extrasMes().filter((x) => !(x.date === date && x.lojas.some((l) => lojas.includes(l)))), novo]);
      // v1.35 (10/12): marcar o dia NAO refaz mais a escala do mes (apagava os ajustes feitos a mao). So o dia muda;
      // quem tinha folga num dia que virou loja fechada aparece no aviso para trocar a folga a mao.
      const presos = tipo === 'fechado' ? modelo().pessoas.filter((p) => lojas.includes(p.unidade) && ((st.mes?.folgas || {})[p.id] || []).includes(date)) : [];
      draw();
      toast(`${tipo === 'feriado' ? 'Feriado' : tipo === 'fechado' ? 'Loja fechada' : tipo === 'horario' ? 'Horário diferente' : 'Abertura'} de ${C.fmtDM(date)} marcado. A escala não foi refeita${presos.length ? ` — troque a folga de ${presos.map((p) => nomeCurto(p.nome)).join(', ')} nesse dia` : ''}.`);
    } }],
  });
}

// ---------- ajustes (Rei do Gado) ----------
const chipsDias = (name, sel) => `<div class="x5-dias">${ORDEM_DIAS.map((d) => `<label><input type="checkbox" name="${name}" value="${d}" ${sel.includes(d) ? 'checked' : ''}><span>${C.DIAS_SEM[d]}</span></label>`).join('')}</div>`;
const linhaRepetir = (n = ORDEM_DIAS.length) => `<tr class="x5-rep"><td></td>${ORDEM_DIAS.slice(0, n).map((d) => `<td><button type="button" class="x5-repbtn" data-rep="${d}" title="Copiar ${C.DIAS_SEM[d]} para os outros dias abertos">⇉ repetir</button></td>`).join('')}</tr>`;
const tabelaMin = (prefix, funcoes, minimos, abre) => `<table class="x5-min"><thead><tr><th></th>${ORDEM_DIAS.map((d) => `<th>${C.DIAS_SEM[d]}</th>`).join('')}</tr></thead><tbody>${Object.entries(funcoes).map(([f, nome]) => `<tr><td>${esc(nome)}</td>${ORDEM_DIAS.map((d) => `<td><input class="in" type="number" min="0" max="30" data-min="${esc(prefix)}|${esc(f)}|${d}" value="${(minimos[f] || [])[d] ?? 1}" ${abre.includes(d) ? '' : 'disabled'}></td>`).join('')}</tr>`).join('')}${linhaRepetir()}</tbody></table>`;
/** Botao "⇉ repetir": copia os campos daquele dia (na mesma tabela) para os outros dias que estao liberados. */
if (typeof document !== 'undefined' && !window.__x5rep) {
  window.__x5rep = true;
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-rep]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    const tab = b.closest('table'), d = b.dataset.rep;
    const campos = [...tab.querySelectorAll('input[data-min], input[data-hor], input[data-mh]')];
    const chave = (i) => { if (i.dataset.min) { const [pre, f, dd] = i.dataset.min.split('|'); return [`${pre}|${f}`, dd]; } if (i.dataset.hor) { const [pre, dd, k] = i.dataset.hor.split('|'); return [`${pre}|${k}`, dd]; } const [dd, t, k] = i.dataset.mh.split('|'); return [`${t}|${k}`, dd]; };
    const fonte = {}; for (const i of campos) { const [k, dd] = chave(i); if (dd === d) fonte[k] = i.value; }
    for (const i of campos) { const [k, dd] = chave(i); if (dd !== d && !i.disabled && k in fonte) { i.value = fonte[k]; i.dispatchEvent(new Event('input', { bubbles: true })); } }
    b.textContent = '✓ copiado'; setTimeout(() => { b.textContent = '⇉ repetir'; }, 1200);
  }, true);
}
/** Horario de funcionamento: linha Abre e Fecha por dia da semana (placeholder = valor da loja, quando houver). */
const tabelaHorario = (prefix, horario, abre, base = null) => `<table class="x5-min x5-hor"><thead><tr><th></th>${ORDEM_DIAS.map((d) => `<th>${C.DIAS_SEM[d]}</th>`).join('')}</tr></thead><tbody>${[['Abre', 0], ['Fecha', 1]].map(([lab, k]) => `<tr><td>${lab}</td>${ORDEM_DIAS.map((d) => `<td><input class="in" type="time" step="900" data-hor="${esc(prefix)}|${d}|${k}" value="${esc((horario[d] || [])[k] || '')}" ${base ? `placeholder="${esc(((base[d] || [])[k]) || '')}"` : ''} ${abre.includes(d) ? '' : 'disabled'}></td>`).join('')}</tr>`).join('')}${linhaRepetir()}</tbody></table>`;
const lerHorario = (m, prefix) => { const o = {}; m.$$(`input[data-hor^="${prefix}|"]`).forEach((i) => { const [, d, k] = i.dataset.hor.split('|'); if (i.disabled || !i.value) return; (o[d] = o[d] || ['', ''])[+k] = i.value; }); for (const d of Object.keys(o)) if (!o[d][0] || !o[d][1]) delete o[d]; return o; };
const lerDias = (m, name) => m.$$(`input[name="${name}"]:checked`).map((i) => +i.value);
const lerMin = (m, prefix, funcoes) => { const o = {}; for (const f of Object.keys(funcoes)) o[f] = [0, 0, 0, 0, 0, 0, 0]; m.$$(`input[data-min^="${prefix}|"]`).forEach((i) => { const [, f, d] = i.dataset.min.split('|'); if (o[f]) o[f][+d] = Math.max(0, Math.floor(+i.value || 0)); }); return o; };
const ligaAbre = (m) => m.el.addEventListener('change', (ev) => { const i = ev.target; if (!i.name?.startsWith('abre-')) return; const pre = i.name.slice(5); m.$$(`input[data-min^="${pre}|"]`).forEach((x) => { if (x.dataset.min.endsWith('|' + i.value)) x.disabled = !i.checked; }); m.$$(`input[data-hor^="${pre}|${i.value}|"]`).forEach((x) => { x.disabled = !i.checked; }); });
const campoIntervalo = (c) => { const k = cargaCfg(c || {}); return `<div class="x5-carga-cfg"><label class="inline">Almoço <input class="in" type="number" id="intervalo" min="0" max="180" step="15" value="${k.almoco}" style="width:70px"> min</label>
  <span class="muted small">Lanche de 15 min dentro da jornada</span>
  <label class="inline">Jornada semanal <input class="in" type="number" id="jornada" min="20" max="44" step="1" value="${k.jornada || ''}" placeholder="${C.metaSemanal(C.monthStart(mk))}" style="width:70px"> h</label>
  <label class="inline">Entrar no máximo a partir de <input class="in" type="time" step="900" id="inicioMin" value="${esc(k.inicioMin)}"></label></div>
  <p class="muted small">Jornada vazia = ${C.metaSemanal('2027-01-01')}h na transição e ${C.metaSemanal('2028-01-01')}h a partir de 16/12/2027. A escala sugere entrar mais cedo quando o horário da loja não fecha a jornada.</p>`; };
const lerCarga = (m) => ({ almocoOk: true, almoco: Math.max(0, +m.$('#intervalo').value || 0), intervalo: Math.max(0, +m.$('#intervalo').value || 0), lanche: 0, jornada: Math.max(0, +m.$('#jornada').value || 0), inicioMin: m.$('#inicioMin').value || '07:00' });

function abrirAjustes() {
  const c = st.cfg;
  openModal({
    title: 'Ajustes da escala 5x2', wide: true,
    body: `${C.STORES.map((s) => `<div class="x5-aj"><h3>${esc(s.nome)}</h3><p class="muted small">Dias que abre</p>${chipsDias('abre-' + s.id, c.lojas[s.id].abre)}<p class="muted small">Mínimo de pessoas por dia</p>${tabelaMin(s.id, FUN_REI, c.lojas[s.id].minimos, c.lojas[s.id].abre)}</div>`).join('')}
      <div class="x5-aj"><h3>Folgas</h3><p class="muted small">Dias em que ninguém folga</p>${chipsDias('semfolga', c.semFolga || [6])}
      <label class="inline"><input type="checkbox" id="dom3" ${c.domingo3 !== false ? 'checked' : ''}> Rodízio de folga no domingo</label>
      <label class="inline">Regra do domingo <select class="in" id="ciclodom"><option value="4" ${cicloDom(c) === 4 ? 'selected' : ''}>Trabalha 3 domingos e folga 1 (a cada 4 semanas)</option><option value="3" ${cicloDom(c) === 3 ? 'selected' : ''}>Trabalha 2 domingos e folga 1 (a cada 3 semanas — mínimo da Lei 10.101/2000)</option></select></label>
      <p class="muted small">A Lei 10.101/2000 (art. 6º) pede que a folga caia no domingo pelo menos 1 vez a cada 3 semanas no comércio — confirme com a contabilidade/convenção antes de usar 3 + 1.</p></div>
      <div class="x5-aj"><h3>Horário de funcionamento (todas as lojas)</h3>${tabelaHorario('todas', horarioRei(c, mk), ORDEM_DIAS)}<label class="inline">Vale a partir de <input class="in" type="month" id="hor_desde" value="${esc(mk)}"></label><p class="muted small">Os meses antes continuam com o horário que já tinham. Um dia com outro horário (ou abrir numa segunda): "Dias com horário diferente", logo abaixo. Feriado com a loja fechada: botão “Feriado / dia especial” na escala do mês.</p></div>
      <div class="x5-aj"><h3>Dias com horário diferente</h3><p class="muted small">Um dia certo em que a loja abre e fecha em outro horário (ex.: 24/12 das 9h às 16h) ou abre num dia que normalmente fecha. Vale para a escala, a folha da equipe e as horas.</p><div id="diashor"></div><button type="button" class="btn sm" data-dh-add>＋ dia</button></div>
      <div class="x5-aj"><h3>Carga horária</h3>${campoIntervalo(c)}</div>`,
    actions: [{ label: 'Cancelar' }, { label: 'Salvar', kind: 'primary', onClick: async (m) => {
      const lojas = {}; for (const s of C.STORES) lojas[s.id] = { abre: lerDias(m, 'abre-' + s.id), minimos: lerMin(m, s.id, FUN_REI) };
      const hN = lerHorario(m, 'todas'), desde = m.$('#hor_desde').value || mk;
      const mudouH = JSON.stringify(hN) !== JSON.stringify(horarioRei(c, desde));
      const horarios = mudouH ? { ...(c.horarios || {}), [desde]: hN } : (c.horarios || {}); // so grava se mudou
      // v1.38.1: em 14/12 o horario de janeiro foi salvo com "a partir de" dezembro (mes aberto) e mudou dezembro sem querer — confirma
      if (mudouH && desde <= new Date().toISOString().slice(0, 7) && !(await confirmBox(`O horário novo vai valer a partir de ${C.monthLabel(desde)}, que já está em andamento (muda a escala desse mês). Para valer só depois, troque o "Vale a partir de". Salvar assim mesmo?`, { okLabel: 'Salvar assim mesmo' }))) return false;
      const diasHorario = lerDiasHor(m); if (diasHorario === null) return false;
      st.cfg = { ...c, lojas, horarios, diasHorario, semFolga: lerDias(m, 'semfolga'), domingo3: m.$('#dom3').checked, cicloDom: Number(m.$('#ciclodom').value) === 3 ? 3 : 4, ...lerCarga(m) }; // v1.42: o inicio da 5x2 saiu dos Ajustes (fica como esta)
      await D.save5x2Cfg(st.cfg);
      draw(); // v1.35: salvar os Ajustes nao refaz mais a escala (apagava os ajustes a mao) — use "gerar de novo" se quiser
      toast(st.mes ? 'Ajustes salvos. A escala não foi refeita — use "gerar de novo" se quiser refazer.' : 'Ajustes salvos.');
    } }],
    onMount: (m) => { ligaAbre(m); montaDiasHor(m, (c.diasHorario || []).map((x) => ({ ...x }))); },
  });
}

/** v1.42: linhas de "Dias com horário diferente" nos Ajustes. */
function montaDiasHor(m, lista) {
  const box = m.$('#diashor');
  const linha = (x, i) => `<div class="dh-lin" data-dh="${i}"><input class="in dh-d" type="date" value="${esc(x.date || '')}" aria-label="Dia"><input class="in dh-i" type="time" value="${esc(x.ini || '')}" aria-label="Abre"><span>às</span><input class="in dh-f" type="time" value="${esc(x.fim || '')}" aria-label="Fecha">
    <span class="dh-lj">${C.STORES.map((s) => `<label class="inline"><input type="checkbox" class="dh-l" value="${s.id}" ${!x.lojas || !x.lojas.length || x.lojas.includes(s.id) ? 'checked' : ''}> ${esc(s.nome)}</label>`).join('')}</span>
    <input class="in dh-o" placeholder="Obs. (ex.: véspera de Natal)" value="${esc(x.obs || '')}"><button type="button" class="icon-btn" data-dh-del="${i}" title="Tirar">✕</button></div>`;
  const desenha = () => { box.innerHTML = lista.length ? lista.map(linha).join('') : '<p class="muted small">Nenhum dia.</p>'; };
  const le = () => { lista = [...box.querySelectorAll('.dh-lin')].map((el) => ({ id: lista[+el.dataset.dh]?.id || uid(), date: el.querySelector('.dh-d').value, ini: el.querySelector('.dh-i').value, fim: el.querySelector('.dh-f').value, obs: el.querySelector('.dh-o').value.trim(), lojas: [...el.querySelectorAll('.dh-l:checked')].map((c) => c.value) })); };
  desenha();
  m.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-dh-add]')) { le(); lista.push({ id: uid(), date: '', ini: '09:00', fim: '19:00', lojas: [] }); desenha(); }
    const d = e.target.closest('[data-dh-del]'); if (d) { le(); lista.splice(+d.dataset.dhDel, 1); desenha(); }
  });
  m._lerDH = () => { le(); return lista; };
}
function lerDiasHor(m) {
  const l = (m._lerDH ? m._lerDH() : []).filter((x) => x.date || x.obs);
  for (const x of l) {
    if (!x.date || !x.ini || !x.fim || x.ini >= x.fim) { toast('Em "Dias com horário diferente", preencha dia, abre e fecha (fecha depois de abrir).', 'err'); return null; }
    if (!x.lojas.length) { toast(`Marque pelo menos uma loja no dia ${C.fmtDM(x.date)}.`, 'err'); return null; }
  }
  return l.map((x) => ({ ...x, lojas: x.lojas.length === C.STORES.length ? [] : x.lojas })).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- cadastro (Outro negocio) ----------
function abrirCadastro() {
  const o = JSON.parse(JSON.stringify(st.outro));
  if (!o.unidades.length) o.unidades.push({ id: uid(), nome: 'Unidade 1', abre: [1, 2, 3, 4, 5, 6, 0], minimos: {} });
  if (!o.funcoes.length) o.funcoes.push({ id: uid(), nome: 'Atendimento' });
  const corpo = () => `
    <div class="x5-aj"><h3>Funções</h3><div class="x5-lista">${o.funcoes.map((f) => `<span class="x5-item"><input class="in" data-fn="${f.id}" value="${esc(f.nome)}"><button type="button" class="icon-btn" data-del-fn="${f.id}" title="Remover">✕</button></span>`).join('')}<button type="button" class="btn sm" data-add="fn">＋ função</button></div></div>
    <div class="x5-aj"><h3>Pessoas</h3><table class="x5-pes"><tbody>${o.pessoas.map((p) => `<tr><td><input class="in" data-pn="${p.id}" value="${esc(p.nome)}" placeholder="Nome"></td><td><select class="in" data-pf="${p.id}">${o.funcoes.map((f) => `<option value="${f.id}" ${p.funcao === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}<option value="*" ${p.funcao === '*' ? 'selected' : ''}>Qualquer função (híbrido)</option></select></td><td><select class="in" data-pu="${p.id}">${o.unidades.map((u) => `<option value="${u.id}" ${p.unidade === u.id ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></td><td><button type="button" class="icon-btn" data-del-p="${p.id}" title="Remover">✕</button></td></tr>`).join('')}</tbody></table><button type="button" class="btn sm" data-add="p">＋ pessoa</button></div>
    ${o.unidades.map((u) => `<div class="x5-aj"><h3><input class="in x5-un" data-un="${u.id}" value="${esc(u.nome)}">${o.unidades.length > 1 ? `<button type="button" class="icon-btn" data-del-un="${u.id}" title="Remover">✕</button>` : ''}</h3><p class="muted small">Dias que abre</p>${chipsDias('abre-' + u.id, u.abre)}<p class="muted small">Horário de funcionamento</p>${tabelaHorario(u.id, u.horario || {}, u.abre)}<p class="muted small">Mínimo de pessoas por dia</p>${tabelaMin(u.id, Object.fromEntries(o.funcoes.map((f) => [f.id, f.nome])), u.minimos || {}, u.abre)}</div>`).join('')}
    <button type="button" class="btn sm" data-add="un">＋ unidade</button>
    <div class="x5-aj"><h3>Folgas</h3><p class="muted small">Dias em que ninguém folga</p>${chipsDias('semfolga', o.semFolga || [6])}<label class="inline"><input type="checkbox" id="dom3" ${o.domingo3 !== false ? 'checked' : ''}> Folga no domingo a cada 3 semanas</label></div>
    <div class="x5-aj"><h3>Carga horária</h3>${campoIntervalo(o)}</div>`;
  const ler = (m) => {
    o.funcoes.forEach((f) => { const i = m.$(`[data-fn="${f.id}"]`); if (i) f.nome = i.value.trim() || f.nome; });
    const fnMap = Object.fromEntries(o.funcoes.map((f) => [f.id, f.nome]));
    o.unidades.forEach((u) => { const i = m.$(`[data-un="${u.id}"]`); if (i) u.nome = i.value.trim() || u.nome; u.abre = lerDias(m, 'abre-' + u.id); u.minimos = lerMin(m, u.id, fnMap); u.horario = lerHorario(m, u.id); });
    o.pessoas.forEach((p) => { const n = m.$(`[data-pn="${p.id}"]`), f = m.$(`[data-pf="${p.id}"]`), u = m.$(`[data-pu="${p.id}"]`); if (n) p.nome = n.value.trim(); if (f) p.funcao = f.value; if (u) p.unidade = u.value; });
    o.semFolga = lerDias(m, 'semfolga'); const d3 = m.$('#dom3'); if (d3) o.domingo3 = d3.checked;
    if (m.$('#intervalo')) Object.assign(o, lerCarga(m));
  };
  const modal = openModal({
    title: 'Cadastro do negócio', wide: true, body: `<div id="cad">${corpo()}</div>`,
    actions: [{ label: 'Cancelar' }, { label: 'Salvar', kind: 'primary', onClick: async (m) => {
      ler(m); o.pessoas = o.pessoas.filter((p) => p.nome);
      st.outro = o; await D.save5x2Outro(o);
      if (o.meses?.[mk]?.folgas) await gerar(); else draw();
      toast('Cadastro salvo.');
    } }],
    onMount: ligaAbre,
  });
  modal.el.addEventListener('click', (ev) => {
    const t = ev.target.closest('button'); if (!t || t.dataset.i !== undefined) return;
    ler(modal);
    if (t.dataset.add === 'fn') o.funcoes.push({ id: uid(), nome: `Função ${o.funcoes.length + 1}` });
    else if (t.dataset.add === 'un') o.unidades.push({ id: uid(), nome: `Unidade ${o.unidades.length + 1}`, abre: [1, 2, 3, 4, 5, 6, 0], minimos: {} });
    else if (t.dataset.add === 'p') o.pessoas.push({ id: uid(), nome: '', funcao: o.funcoes[0]?.id, unidade: o.unidades[0]?.id });
    else if (t.dataset.delFn) { o.funcoes = o.funcoes.filter((f) => f.id !== t.dataset.delFn); }
    else if (t.dataset.delUn) { o.unidades = o.unidades.filter((u) => u.id !== t.dataset.delUn); }
    else if (t.dataset.delP) { o.pessoas = o.pessoas.filter((p) => p.id !== t.dataset.delP); }
    else return;
    modal.$('#cad').innerHTML = corpo();
    const nova = modal.$$('[data-pn]').pop(); if (t.dataset.add === 'p' && nova) nova.focus();
  });
}
