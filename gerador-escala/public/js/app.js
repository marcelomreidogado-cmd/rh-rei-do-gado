// Gerador de escala 5x2 — telas. Site próprio (gerador-escala-5x2.web.app), separado da folha do RH.
import { firebaseConfig, APP_VERSION } from './config.js';
import { COL, ADMIN_ID, firestoreStore, memoryStore, firebaseAuth, memoryAuth } from './store.js';
import * as M from './motor.js';

// Versão de TESTE (prévia gerador-escala-5x2--....web.app) e ?demo no computador: dados fictícios na memória, nada vai para o Firebase.
const PREVIA = /^gerador-escala-5x2--/.test(location.hostname);
const DEMO = PREVIA || (new URLSearchParams(location.search).has('demo') && ['localhost', '127.0.0.1'].includes(location.hostname));

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = () => $('#app');
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomeMes = (mk) => `${MESES[+mk.slice(5, 7) - 1]}/${mk.slice(0, 4)}`;
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const proximoMes = () => M.addMeses(hoje(), new Date().getDate() >= 15 ? 1 : 0);
const FUNCOES_PADRAO = ['Cozinheiro', 'Auxiliar de cozinha', 'Atendente'];
const novaUnidade = (nome, uid) => ({
  nome, negocio: '', membros: [uid], meses: [], almocoMin: 60, compensacao: 'mes', semFolga: [6], fechados: [], funcoes: FUNCOES_PADRAO.slice(), grupos: ['Par 1', 'Par 2'], equipe: [],
  horario: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { abre: '11:00', fecha: '23:00', fechado: false }])),
});

let store, auth;
const S = { user: null, perfil: null, unidades: [], un: null, escala: null, anterior: null, mk: proximoMes() };
const admin = () => S.perfil && S.perfil.papel === 'admin';

// ---------- utilidades de tela ----------
function toast(msg, err = false) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(t._h); t._h = setTimeout(() => { t.className = 'toast'; }, 3200);
}
function modal(titulo, corpo, botoes = []) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h3>${esc(titulo)}</h3><button class="icon-btn" data-x aria-label="Fechar">✕</button></div><div class="modal-body">${corpo}</div><div class="modal-foot"></div></div>`;
  const foot = $('.modal-foot', ov), fechar = () => ov.remove();
  for (const b of botoes) { const el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.textContent = b.txt; el.onclick = async () => { if ((await b.fn(ov)) !== false) fechar(); }; foot.appendChild(el); }
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-x]')) fechar(); });
  document.body.appendChild(ov);
  const f = $('input,select,textarea', ov); if (f) f.focus();
  return ov;
}
const confirmar = (titulo, texto, ok = 'Confirmar') => new Promise((res) => { const ov = modal(titulo, `<p>${texto}</p>`, [{ txt: 'Cancelar', fn: () => res(false) }, { txt: ok, cls: 'primary', fn: () => res(true) }]); ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-x]')) res(false); }); });
const salvando = (() => { const timers = {}; return (chave, fn, ms = 500) => { clearTimeout(timers[chave]); timers[chave] = setTimeout(async () => { try { await fn(); } catch (e) { toast('Não foi possível salvar: ' + e.message, true); } }, ms); }; })();
function carimbo() { return { atualizadoEm: new Date().toISOString(), atualizadoPor: S.user.id }; }

// ---------- início ----------
async function boot() {
  if (DEMO) { store = memoryStore(seedDemo()); auth = memoryAuth(); }
  else {
    firebase.initializeApp(firebaseConfig);
    store = firestoreStore(firebase); auth = firebaseAuth(firebase);
  }
  await auth.init();
  auth.onChange(async (u) => {
    S.user = u;
    if (!u) return telaLogin();
    try {
      let p = await store.get(COL.usuarios, u.uid);
      if (!p && u.id === ADMIN_ID) { p = { login: u.id, nome: 'Administrador', papel: 'admin', ...carimbo() }; await store.set(COL.usuarios, u.uid, p); }
      if (!p) return telaSemAcesso();
      S.perfil = p;
      await carregarUnidades();
      casca(); rota();
    } catch (e) { app().innerHTML = `<div class="login"><div class="card"><h2>Não foi possível abrir</h2><p class="muted">${esc(e.message)}</p><button class="btn" id="sair">Sair</button></div></div>`; $('#sair').onclick = () => auth.signOut(); }
  });
}

function telaLogin() {
  app().innerHTML = `<div class="login"><form class="card" id="flogin" autocomplete="on">
    <div class="brand big"><span class="logo">5x2</span><div><h1>Gerador de Escala</h1><small>Escala 5x2 por unidade</small></div></div>
    <label>ID<input class="in" id="lid" autocomplete="username" required></label>
    <label>Senha<input class="in" id="lpw" type="password" autocomplete="current-password" required></label>
    <button class="btn primary block" id="lgo">Entrar</button>
    <p class="lerr" id="lerr" role="alert"></p>
    ${DEMO ? `<p class="muted small">${PREVIA ? 'Versão de teste' : 'Demonstração'}: dados fictícios, nada vai para o banco. Entre com <b>admin / admin</b> (ou gerente / gerente).</p>` : ''}
  </form></div>`;
  $('#flogin').onsubmit = async (e) => {
    e.preventDefault(); const b = $('#lgo'); b.disabled = true; $('#lerr').textContent = '';
    try { await auth.signIn($('#lid').value, $('#lpw').value); } catch (err) { $('#lerr').textContent = err.message; b.disabled = false; }
  };
}
function telaSemAcesso() {
  app().innerHTML = `<div class="login"><div class="card"><h2>Acesso ainda não liberado</h2><p class="muted">O ID <b>${esc(S.user.id)}</b> entrou, mas ainda não tem unidade liberada. Peça ao administrador.</p><button class="btn" id="sair">Sair</button></div></div>`;
  $('#sair').onclick = () => auth.signOut();
}

async function carregarUnidades() {
  const l = admin() ? await store.list(COL.unidades) : await store.listContem(COL.unidades, 'membros', S.user.uid);
  S.unidades = l.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
}

function casca() {
  app().innerHTML = `<header class="top"><a class="brand" href="#unidades"><span class="logo">5x2</span><div><b>Gerador de Escala</b><small id="subt">Unidades</small></div></a>
    <nav id="nav"></nav><div class="user"><span>${esc(S.perfil.nome || S.user.id)}</span>${admin() ? '<a class="btn sm" href="#usuarios">Usuários</a>' : ''}<button class="btn sm" id="sair">Sair</button></div></header>
    <main id="main"></main><footer class="foot">v${APP_VERSION} · ${PREVIA ? 'VERSÃO DE TESTE · dados fictícios, nada vai para o banco' : DEMO ? 'DEMONSTRAÇÃO (memória)' : 'dados protegidos por login'}</footer>`;
  $('#sair').onclick = () => auth.signOut();
  window.onhashchange = rota;
}

async function rota() {
  if (!S.perfil) return;
  const [v, id, aba, mk] = location.hash.replace(/^#/, '').split('/');
  const main = $('#main'); main.onclick = null; main.innerHTML = '<p class="boot">Carregando…</p>';
  try {
    if (v === 'usuarios' && admin()) return await telaUsuarios();
    if (v === 'u' && id) {
      S.un = await store.get(COL.unidades, id);
      if (!S.un) { location.hash = '#unidades'; return; }
      $('#subt').textContent = S.un.nome;
      const a = ['escala', 'equipe', 'config'].includes(aba) ? aba : 'escala';
      if (/^\d{4}-\d{2}$/.test(mk || '')) S.mk = mk;
      $('#nav').innerHTML = [['escala', 'Escala'], ['equipe', 'Equipe'], ['config', 'Configurar']].map(([k, l]) => `<a href="#u/${id}/${k}${k === 'escala' ? '/' + S.mk : ''}" class="${k === a ? 'on' : ''}">${l}</a>`).join('');
      if (a === 'equipe') return telaEquipe();
      if (a === 'config') return await telaConfig();
      return await telaEscala();
    }
    $('#nav').innerHTML = ''; $('#subt').textContent = 'Unidades';
    await carregarUnidades();
    telaUnidades();
  } catch (e) { main.innerHTML = `<div class="warn-box">Não foi possível abrir: ${esc(e.message)}</div>`; }
}

// ---------- unidades ----------
function telaUnidades() {
  const main = $('#main');
  main.innerHTML = `<div class="toolbar"><h2>Unidades</h2><span class="spacer"></span>${S.unidades.length ? '<button class="btn" id="bkp" title="Baixa um arquivo com todas as unidades, equipes e escalas">Baixar cópia</button>' : ''}${admin() ? '<label class="btn" title="Volta os dados de um arquivo de cópia">Restaurar cópia<input type="file" id="rest" accept=".json,application/json" hidden></label>' : ''}<button class="btn primary" id="nova">＋ Nova unidade</button></div>
    ${S.unidades.length ? `<div class="cards">${S.unidades.map((u) => `<a class="ucard" href="#u/${u.id}/escala/${S.mk}"><b>${esc(u.nome)}</b><small>${esc(u.negocio || '')}</small><span class="muted small">${M.ativos(u).length} pessoa${M.ativos(u).length === 1 ? '' : 's'} · ${(u.meses || []).length} escala${(u.meses || []).length === 1 ? '' : 's'}</span></a>`).join('')}</div>`
    : '<div class="empty"><p>Nenhuma unidade ainda.</p><p class="muted small">Crie a unidade (ex.: Restaurante Centro), cadastre a equipe e gere a escala.</p></div>'}`;
  if ($('#bkp')) $('#bkp').onclick = baixarCopia;
  if ($('#rest')) $('#rest').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restaurarCopia(f); };
  $('#nova').onclick = () => modal('Nova unidade', '<label>Nome da unidade<input class="in" id="nnome" placeholder="Ex.: Restaurante Centro" maxlength="60"></label><label>Negócio (opcional)<input class="in" id="nneg" placeholder="Ex.: Restaurante, Hamburgueria" maxlength="60"></label>', [
    { txt: 'Cancelar' },
    { txt: 'Criar', cls: 'primary', fn: async (ov) => {
      const nome = $('#nnome', ov).value.trim(); if (!nome) { toast('Dê um nome para a unidade.', true); return false; }
      const id = store.novoId(COL.unidades), u = { ...novaUnidade(nome, S.user.uid), negocio: $('#nneg', ov).value.trim(), criadoPor: S.user.id, ...carimbo() };
      await store.set(COL.unidades, id, u);
      location.hash = `#u/${id}/equipe`;
    } },
  ]);
}

async function salvarUnidade(campos) {
  Object.assign(S.un, campos);
  const { id, ...dados } = S.un;
  await store.set(COL.unidades, S.un.id, { ...dados, ...carimbo() });
}

// ---------- escala ----------
const docEscala = (mk) => `${S.un.id}_${mk}`;
async function telaEscala() {
  const mk = S.mk;
  [S.escala, S.anterior] = await Promise.all([store.get(COL.escalas, docEscala(mk)), store.get(COL.escalas, docEscala(M.addMeses(mk, -1)))]);
  desenharEscala();
}

function desenharEscala() {
  const un = S.un, mk = S.mk, pessoas = ordenar(M.ativos(un)), main = $('#main');
  const barra = `<div class="toolbar"><div class="mesnav"><button class="btn sm" id="ant" aria-label="Mês anterior">‹</button><b>${nomeMes(mk)}</b><button class="btn sm" id="prox" aria-label="Próximo mês">›</button></div><span class="spacer"></span>
    ${S.escala ? '<button class="btn" id="copiar">Copiar para WhatsApp</button><button class="btn" id="planilha" title="Salva a escala no computador (abre no Excel)">Baixar planilha</button><button class="btn" id="imprimir" title="Imprimir ou salvar em PDF">Imprimir / PDF</button><button class="btn" id="gerar">Gerar de novo</button>' : ''}</div>`;
  if (!pessoas.length) { main.innerHTML = barra + `<div class="empty"><p>Cadastre a equipe antes de gerar a escala.</p><a class="btn primary" href="#u/${un.id}/equipe">Cadastrar equipe</a></div>`; return ligarMes(); }
  if (!S.escala) { main.innerHTML = barra + `<div class="empty"><p>Ainda não tem escala de ${nomeMes(mk)}.</p><button class="btn primary" id="gerar1">Gerar escala de ${nomeMes(mk)}</button><p class="muted small">${pessoas.length} pessoas · 5 dias de trabalho e 2 folgas por semana${S.anterior ? ' · continua o rodízio de ' + nomeMes(M.addMeses(mk, -1)) : ''}.</p></div>`; $('#gerar1').onclick = gerarEscala; return ligarMes(); }

  const folgas = S.escala.folgas || {}, dias = M.diasDoMes(mk), semanas = M.semanasDoMes(mk);
  const checs = M.conferir(un, mk, folgas), erros = checs.filter((c) => c.tipo === 'erro'), avisos = checs.filter((c) => c.tipo === 'aviso');
  const conflito = new Set();
  for (const d of dias) { const g = {}; for (const p of pessoas) if (p.grupo && (folgas[p.id] || []).includes(d)) (g[p.grupo] ||= []).push(p.id); for (const ids of Object.values(g)) if (ids.length > 1) ids.forEach((id) => conflito.add(id + '|' + d)); }
  const cab = dias.map((d) => `<th class="${M.dow(d) === 1 ? 'ini' : ''}${M.fechadoNoDia(un, d) ? ' fe' : ''}"><span>${+d.slice(8)}</span><small>${M.DIAS[M.dow(d)].slice(0, 3)}</small></th>`).join('');
  let grupoAtual = null;
  const linhas = pessoas.map((p) => {
    const set = new Set(folgas[p.id] || []);
    const sep = p.funcao !== grupoAtual ? `<tr class="sep"><td class="c-nome">${esc(p.funcao || 'Sem função')}</td><td colspan="${dias.length}"></td></tr>` : '';
    grupoAtual = p.funcao;
    return sep + `<tr><td class="c-nome" title="${esc([p.funcao, p.grupo, `${p.entrada || '?'} às ${p.saida || '?'}`].filter(Boolean).join(' · '))}">${esc(p.nome)}${p.grupo ? `<small>${esc(p.grupo)}</small>` : ''}</td>${dias.map((d) => {
      const ini = M.dow(d) === 1 ? ' ini' : '';
      if (M.fechadoNoDia(un, d)) return `<td class="d fe${ini}">Fe</td>`;
      const f = set.has(d);
      return `<td class="d${f ? ' f' : ''}${ini}${conflito.has(p.id + '|' + d) || (f && !M.podeFolgar(un, d)) ? ' bad' : ''}" data-p="${p.id}" data-d="${d}" title="${M.DIAS[M.dow(d)]} ${M.ddmm(d)} — clique para ${f ? 'trabalhar' : 'folgar'}">${f ? 'F' : ''}</td>`;
    }).join('')}</tr>`;
  }).join('');
  const offPorDia = dias.map((d) => (M.fechadoNoDia(un, d) ? `<td class="d fe${M.dow(d) === 1 ? ' ini' : ''}"></td>` : `<td class="d tot${M.dow(d) === 1 ? ' ini' : ''}">${pessoas.filter((p) => !(folgas[p.id] || []).includes(d)).length}</td>`)).join('');
  const horas = pessoas.map((p) => `<tr><td class="c-nome">${esc(p.nome)}<small>${esc(p.entrada || '?')}–${esc(p.saida || '?')}</small></td>${M.horasSemanas(un, mk, p, folgas[p.id]).map((s) => `<td class="num ${un.compensacao === 'mes' ? 'hx-neutro' : s.minutos > s.meta ? 'hx-mais' : s.minutos < s.meta ? 'hx-menos' : 'hx-ok'}" title="${s.trabalhados} dias · jornada ${M.fmtMin(s.meta)}">${M.fmtMin(s.minutos)}${un.compensacao !== 'mes' && s.minutos !== s.meta ? `<small class="dif">${s.minutos > s.meta ? '+' : '−'}${M.fmtMin(Math.abs(s.minutos - s.meta))}</small>` : ''}</td>`).join('')}${(() => { const m = M.horasMes(un, mk, p, folgas[p.id]); return `<td class="num mes ${Math.abs(m.minutos - m.meta) <= 120 ? 'hx-ok' : un.compensacao === 'mes' ? 'hx-menos' : m.minutos > m.meta ? 'hx-mais' : 'hx-menos'}" title="jornada do mês ${M.fmtMin(m.meta)}">${M.fmtMin(m.minutos)}${m.minutos !== m.meta ? `<small class="dif">${m.minutos > m.meta ? '+' : '−'}${M.fmtMin(Math.abs(m.minutos - m.meta))}</small>` : ''}</td>`; })()}</tr>`).join('');
  const lista = (l, cls) => l.map((c) => `<li class="${cls}">${esc(c.texto)}</li>`).join('');
  main.innerHTML = barra + `<div class="print-head"><b>Escala 5x2 — ${esc(un.nome)}</b><span>${nomeMes(mk)} · jornada 8h24 por dia · F = folga · Fe = fechado</span></div>
    ${erros.length || avisos.length ? `<details class="conf ${erros.length ? 'tem-erro' : ''}" ${erros.length ? 'open' : ''}><summary>${erros.length ? `<b>${erros.length} regra${erros.length === 1 ? '' : 's'} quebrada${erros.length === 1 ? '' : 's'}</b>` : '<b>Regras OK</b>'}${avisos.length ? ` · ${avisos.length} aviso${avisos.length === 1 ? '' : 's'}` : ''}</summary><ul>${lista(erros, 'e')}${lista(avisos, 'a')}</ul></details>` : '<p class="ok-line">✓ Todas as regras conferidas: 2 folgas por semana, pares em dias diferentes, horários dentro da jornada.</p>'}
    <div class="table-wrap"><table class="grid esc"><thead><tr><th class="c-nome">${pessoas.length} pessoas</th>${cab}</tr></thead><tbody>${linhas}<tr class="tot-l"><td class="c-nome">Trabalhando</td>${offPorDia}</tr></tbody></table></div>
    <p class="legenda small"><span class="lg f">F</span> folga <span class="lg fe">Fe</span> unidade fechada <span class="lg bad">F</span> par folgando junto ou folga em dia sem folga (${M.diasSemFolga(un).map((x) => M.DIAS[x]).join(', ') || 'nenhum'}) · clique num dia para trocar trabalho/folga.</p>
    <h3 class="sub">Horas por semana</h3>
    <div class="table-wrap fit"><table class="grid horas"><thead><tr><th class="c-nome">Pessoa</th>${semanas.map((s) => `<th class="num">${M.ddmm(s[0])}</th>`).join('')}<th class="num mes">Mês</th></tr></thead><tbody>${horas}</tbody></table></div>
    <p class="muted small">Jornada: 8h24 por dia (42h por semana) · compensação ${un.compensacao === 'mes' ? '<b>no mês</b> (vale o total do mês; dia curto compensado nos outros dias; até 2h de diferença fica verde e passa para o mês seguinte (banco de horas))' : '<b>na semana</b>'}; semana com dia fechado tem jornada proporcional. Verde = fecha a jornada · laranja = falta${un.compensacao === 'mes' ? ' ou sobra (vai para o banco de horas)' : ''} · vermelho = passa.</p>`;
  ligarMes();
  $('#gerar').onclick = async () => { if (await confirmar('Gerar de novo?', `A escala de ${nomeMes(mk)} será refeita do zero e as trocas feitas à mão serão perdidas.`, 'Gerar de novo')) gerarEscala(); };
  $('#imprimir').onclick = () => window.print();
  $('#planilha').onclick = () => baixar(`escala-${nomeArquivo(un.nome)}-${mk}.csv`, '\ufeff' + M.planilha(un, mk, folgas), 'text/csv;charset=utf-8');
  $('#copiar').onclick = () => copiar(M.textoWhatsapp(un, mk, folgas));
  $('table.esc').onclick = (e) => { const td = e.target.closest('td[data-p]'); if (td) trocarDia(td.dataset.p, td.dataset.d); };
}

function ordenar(l) {
  const ordemF = (S.un.funcoes || []);
  const idx = (f) => { const i = ordemF.indexOf(f); return i < 0 ? 99 : i; };
  return l.slice().sort((a, b) => idx(a.funcao) - idx(b.funcao) || String(a.funcao || '').localeCompare(String(b.funcao || '')) || String(a.grupo || 'zz').localeCompare(String(b.grupo || 'zz')) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
}

function ligarMes() {
  const ir = (n) => { location.hash = `#u/${S.un.id}/escala/${M.addMeses(S.mk, n)}`; };
  $('#ant').onclick = () => ir(-1); $('#prox').onclick = () => ir(1);
}

async function gerarEscala() {
  const mk = S.mk;
  const folgas = M.gerar(S.un, mk, { anterior: S.anterior && S.anterior.folgas });
  S.escala = { unidade: S.un.id, mes: mk, membros: S.un.membros || [], folgas, geradoEm: new Date().toISOString(), ...carimbo() };
  await store.set(COL.escalas, docEscala(mk), S.escala);
  if (!(S.un.meses || []).includes(mk)) await salvarUnidade({ meses: [...(S.un.meses || []), mk].sort() });
  toast(`Escala de ${nomeMes(mk)} gerada.`);
  desenharEscala();
}

function trocarDia(pid, d) {
  const f = S.escala.folgas || (S.escala.folgas = {});
  const l = new Set(f[pid] || []);
  if (l.has(d)) l.delete(d); else l.add(d);
  f[pid] = [...l].sort();
  const y = window.scrollY, wrap = $('.table-wrap'), x = wrap ? wrap.scrollLeft : 0;
  desenharEscala();
  window.scrollTo(0, y); if ($('.table-wrap')) $('.table-wrap').scrollLeft = x;
  salvando('escala', () => store.set(COL.escalas, docEscala(S.mk), { ...S.escala, ...carimbo() }));
}

async function copiar(txt) {
  try { await navigator.clipboard.writeText(txt); toast('Escala copiada. Cole no WhatsApp.'); }
  catch (e) { modal('Copiar escala', `<textarea class="in txt" readonly>${esc(txt)}</textarea>`, [{ txt: 'Fechar' }]); }
}

// ---------- equipe ----------
const opcoesFolga = (v, un) => { const bloq = M.diasSemFolga(un); return `<option value="gira"${!v || v === 'gira' ? ' selected' : ''}>Gira</option>${M.ORDEM_SEMANA.map((d) => `<option value="${d}"${String(v) === String(d) ? ' selected' : ''}${bloq.includes(d) && String(v) !== String(d) ? ' disabled' : ''}>${M.DIAS[d]}${bloq.includes(d) ? ' (sem folga)' : ''}</option>`).join('')}`; };
const opcoes = (lista, v, vazio) => `${vazio != null ? `<option value="">${vazio}</option>` : ''}${lista.map((x) => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}${v && !lista.includes(v) ? `<option selected>${esc(v)}</option>` : ''}`;
const TURNO = { abertura: 'abertura', fechamento: 'fechamento', intermediario: 'intermediário' };
const temDias = (p) => Object.values(p.horarios || {}).some((h) => h && h.entrada && h.saida);

/** Horários sugeridos pelo funcionamento: atualiza quem está no automático (ou todos). */
async function aplicarSugestao(todos = false) {
  const seg = M.semanasDoMes(S.mk)[1][0];
  await salvarUnidade({ equipe: M.sugerirHorarios(S.un, seg, todos) });
}

function telaEquipe() {
  const un = S.un, eq = un.equipe || [];
  const seg = M.semanasDoMes(S.mk)[1][0];
  $('#main').innerHTML = `<div class="toolbar"><h2>Equipe</h2><span class="muted small">Jornada 8h24 por dia. Pares/grupos nunca folgam no mesmo dia. Folga fixa: escolha o dia; "Gira" muda toda semana.</span><span class="spacer"></span><button class="btn" id="sugall" title="Refaz o horário de todos pelo horário de funcionamento">Sugerir horários</button><button class="btn primary" id="add">＋ Pessoa</button></div>
    ${eq.length ? `<div class="table-wrap"><table class="grid eq"><thead><tr><th class="c-nome">Nome</th><th>Função</th><th>Par / grupo</th><th>Folga 1</th><th>Folga 2</th><th>Entrada</th><th>Saída</th><th class="num">Por dia</th><th>Ativo</th><th></th></tr></thead><tbody>
    ${eq.map((p, i) => `<tr data-i="${i}" class="${p.ativo === false ? 'off' : ''}"><td class="c-nome"><input class="in" data-k="nome" value="${esc(p.nome)}" placeholder="Nome" maxlength="40"></td>
      <td><select class="in" data-k="funcao">${opcoes(un.funcoes || [], p.funcao)}</select></td>
      <td><select class="in" data-k="grupo">${opcoes(un.grupos || [], p.grupo, '—')}</select></td>
      <td><select class="in" data-k="folga1">${opcoesFolga(p.folga1, un)}</select></td>
      <td><select class="in" data-k="folga2">${opcoesFolga(p.folga2, un)}</select></td>
      <td><input class="in hr" type="time" data-k="entrada" value="${esc(p.entrada || '')}"></td>
      <td class="nw"><input class="in hr" type="time" data-k="saida" value="${esc(p.saida || '')}"><button class="btn sm sug${temDias(p) ? ' has' : ''}" data-dias title="Horário de cada dia da semana${temDias(p) ? ' (tem dia diferente)' : ''}">Dias</button></td>
      <td class="num">${M.horasDia(p, un) ? M.fmtMin(M.horasDia(p, un)) : '—'}${p.horarioAuto !== false && p.turno ? `<small class="tn">${TURNO[p.turno] || ''}</small>` : ''}</td>
      <td><input type="checkbox" data-k="ativo" ${p.ativo === false ? '' : 'checked'} aria-label="Ativo"></td>
      <td><button class="row-x" data-del title="Remover">✕</button></td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty"><p>Nenhuma pessoa cadastrada.</p><p class="muted small">Ex.: Cozinheiro 1 e Auxiliar 1 no "Par 1", Cozinheiro 2 e Auxiliar 2 no "Par 2", atendentes sem par.</p></div>'}
    <p class="muted small">O horário de cada pessoa é sugerido pelo horário de funcionamento (abertura, fechamento e intermediário em cada função) e muda sozinho quando o funcionamento muda — até você mexer no horário dela à mão. Funções e pares em <a href="#u/${un.id}/config">Configurar</a>. Mudou a equipe? Gere a escala do mês de novo.</p>`;
  $('#sugall').onclick = async () => { if (await confirmar('Sugerir horários?', 'O horário de todos (inclusive os ajustados à mão) será refeito pelo horário de funcionamento, com 8h24 por dia.', 'Sugerir')) { await aplicarSugestao(true); telaEquipe(); toast('Horários sugeridos.'); } };
  $('#add').onclick = async () => {
    eq.push({ id: store.novoId(COL.unidades), nome: '', funcao: (un.funcoes || [])[0] || '', grupo: '', folga1: 'gira', folga2: 'gira', entrada: '', saida: '', ativo: true, horarioAuto: true });
    await salvarUnidade({ equipe: eq }); telaEquipe();
    const ins = document.querySelectorAll('table.eq [data-k=nome]'); if (ins.length) ins[ins.length - 1].focus();
  };
  const tab = $('table.eq'); if (!tab) return;
  tab.addEventListener('change', async (e) => {
    const tr = e.target.closest('tr[data-i]'), k = e.target.dataset.k; if (!tr || !k) return;
    const p = eq[+tr.dataset.i];
    p[k] = k === 'ativo' ? e.target.checked : e.target.value;
    if (k === 'entrada' || k === 'saida') { p.horarioAuto = false; p.turno = null; if (k === 'entrada' && p.entrada) { p.saida = M.sugerirSaida(p.entrada, un, seg); $('[data-k=saida]', tr).value = p.saida; } }
    // nome novo, função ou ativo mudaram → quem está no automático ganha o horário sugerido
    if (['nome', 'funcao', 'ativo', 'folga1', 'folga2'].includes(k) && p.horarioAuto !== false) { await aplicarSugestao(); return telaEquipe(); }
    tr.cells[7].firstChild.textContent = M.horasDia(p, un) ? M.fmtMin(M.horasDia(p, un)) : '—';
    tr.classList.toggle('off', p.ativo === false);
    salvando('equipe', () => salvarUnidade({ equipe: eq }), 300);
  });
  tab.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const i = +tr.dataset.i, p = eq[i];
    if (e.target.closest('[data-dias]')) return horarioDias(p);
    if (e.target.closest('[data-del]')) { if (await confirmar('Remover pessoa?', `${esc(p.nome || 'Sem nome')} sai da equipe. As escalas já geradas continuam como estão. Para só tirar das próximas, desmarque "Ativo".`, 'Remover')) { eq.splice(i, 1); await salvarUnidade({ equipe: eq }); telaEquipe(); } }
  });
}

/** Horário de cada dia da semana da pessoa (para compensar dentro da semana ou do mês). */
function horarioDias(p) {
  const un = S.un, h = p.horarios || {};
  const linhas = M.ORDEM_SEMANA.map((d) => { const x = h[d] || {}, fech = un.horario && un.horario[d] && un.horario[d].fechado; return `<tr data-d="${d}" class="${fech ? 'off' : ''}"><td>${M.DIAS[d]}${fech ? ' <small>fechado</small>' : ''}</td><td><input class="in hr" type="time" data-k="entrada" value="${esc(x.entrada || '')}" placeholder="${esc(p.entrada || '')}"></td><td><input class="in hr" type="time" data-k="saida" value="${esc(x.saida || '')}"></td><td class="num" data-h></td></tr>`; }).join('');
  const ov = modal(`Horário por dia — ${p.nome || 'sem nome'}`, `<p class="muted small">Vazio = horário padrão (${esc(p.entrada || '?')} às ${esc(p.saida || '?')}). Use para compensar: um dia mais longo, outro mais curto (máximo 10h por dia).</p>
    <table class="mini hor"><thead><tr><th>Dia</th><th>Entrada</th><th>Saída</th><th class="num">Horas</th></tr></thead><tbody>${linhas}</tbody></table>`, [
    { txt: 'Limpar dias', fn: async () => { p.horarios = {}; p.horarioAuto = false; await salvarUnidade({ equipe: S.un.equipe }); telaEquipe(); } },
    { txt: 'Salvar', cls: 'primary', fn: async (o) => {
      const novo = {};
      o.querySelectorAll('tr[data-d]').forEach((tr) => { const e = $('[data-k=entrada]', tr).value, s2 = $('[data-k=saida]', tr).value; if (e && s2) novo[tr.dataset.d] = { entrada: e, saida: s2 }; });
      p.horarios = novo; p.horarioAuto = false; p.turno = null;
      await salvarUnidade({ equipe: S.un.equipe }); telaEquipe(); toast('Horário por dia salvo.');
    } },
  ]);
  const conta = () => ov.querySelectorAll('tr[data-d]').forEach((tr) => { const e = $('[data-k=entrada]', tr).value, s2 = $('[data-k=saida]', tr).value; const m = M.horasDia({ entrada: e || p.entrada, saida: s2 || p.saida }, un); $('[data-h]', tr).textContent = m ? M.fmtMin(m) : '—'; $('[data-h]', tr).className = 'num' + (m > 600 ? ' hx-mais' : ''); });
  ov.addEventListener('input', conta); conta();
}

// ---------- configurar ----------
async function telaConfig() {
  const un = S.un, h = un.horario || {};
  const usuarios = admin() ? (await store.list(COL.usuarios)).filter((u) => u.papel !== 'admin') : [];
  const chips = (lista, k) => (lista || []).map((x, i) => `<span class="chip">${esc(x)}<button class="chip-x" data-rm="${k}" data-i="${i}" aria-label="Remover ${esc(x)}">✕</button></span>`).join('');
  $('#main').innerHTML = `<div class="cfg">
    <section class="card"><h3>Unidade</h3><div class="grid2"><label>Nome<input class="in" id="cnome" value="${esc(un.nome)}" maxlength="60"></label><label>Negócio<input class="in" id="cneg" value="${esc(un.negocio || '')}" maxlength="60" placeholder="Ex.: Restaurante"></label></div></section>
    <section class="card"><h3>Horário de funcionamento</h3><table class="mini hor"><thead><tr><th>Dia</th><th>Abre</th><th>Fecha</th><th>Fechado</th></tr></thead><tbody>
      ${M.ORDEM_SEMANA.map((d) => { const x = h[d] || {}; return `<tr data-d="${d}"><td>${M.DIAS[d]}</td><td><input class="in hr" type="time" data-k="abre" value="${esc(x.abre || '')}" ${x.fechado ? 'disabled' : ''}></td><td><input class="in hr" type="time" data-k="fecha" value="${esc(x.fecha || '')}" ${x.fechado ? 'disabled' : ''}></td><td><input type="checkbox" data-k="fechado" ${x.fechado ? 'checked' : ''} aria-label="Fechado ${M.DIAS[d]}"></td></tr>`; }).join('')}
    </tbody></table><p class="muted small">Mudou o funcionamento? O horário sugerido da equipe muda junto (menos de quem foi ajustado à mão).</p><p class="row wrap"><button class="btn sm" id="rep" title="Copiar o horário de segunda para os outros dias abertos">⇉ repetir o horário de segunda</button><span class="muted small">Dia fechado conta como uma das 2 folgas da semana.</span></p>
    <div class="row wrap"><label class="grow">Datas fechadas (feriados)<span class="row"><input class="in" type="date" id="fdata"><button class="btn" id="fadd">Adicionar</button></span></label></div>
    <div class="chips-row">${(un.fechados || []).slice().sort().map((d, i) => `<span class="chip">${M.ddmm(d)}/${d.slice(0, 4)}<button class="chip-x" data-rmdata="${esc(d)}" aria-label="Remover ${M.ddmm(d)}">✕</button></span>`).join('') || '<span class="muted small">nenhuma</span>'}</div></section>
    <section class="card"><h3>Jornada</h3><p class="muted small">Jornada única: <b>8h24 por dia</b> (42h por semana) em todas as escalas.</p><div class="grid2"><label>Compensação de horas<select class="in" id="ccomp"><option value="semana"${un.compensacao !== 'mes' ? ' selected' : ''}>Na semana — cada semana fecha 42h</option><option value="mes"${un.compensacao === 'mes' ? ' selected' : ''}>No mês — dia curto (ex.: domingo) compensado nos outros dias</option></select></label>
      <label>Almoço (minutos, turno acima de 6h)<input class="in" type="number" min="0" max="120" step="5" id="calm" value="${un.almocoMin != null ? un.almocoMin : 60}"></label></div></section>
    <section class="card"><h3>Dias sem folga</h3><p class="muted small">Ninguém folga nesses dias: a escala gerada não coloca folga neles e a conferência aponta se alguém ficar de folga.</p><div class="checklist dias-sf">${M.ORDEM_SEMANA.map((d) => `<label><input type="checkbox" data-sf="${d}" ${M.diasSemFolga(un).includes(d) ? 'checked' : ''}> ${M.DIAS[d]}</label>`).join('')}</div></section>
    <section class="card"><h3>Funções</h3><div class="chips-row">${chips(un.funcoes, 'funcoes')}</div><div class="row"><input class="in" id="nfun" placeholder="Nova função (ex.: Chapeiro)" maxlength="30"><button class="btn" id="afun">Adicionar</button></div></section>
    <section class="card"><h3>Pares e grupos</h3><p class="muted small">Quem está no mesmo par/grupo nunca folga no mesmo dia (ex.: cozinheiro e auxiliar do mesmo par).</p><div class="chips-row">${chips(un.grupos, 'grupos')}</div><div class="row"><input class="in" id="ngru" placeholder="Novo par/grupo (ex.: Par 3)" maxlength="30"><button class="btn" id="agru">Adicionar</button></div></section>
    ${admin() ? `<section class="card"><h3>Quem acessa esta unidade</h3>${usuarios.length ? `<div class="checklist">${usuarios.map((u) => `<label><input type="checkbox" data-uid="${esc(u.id)}" ${(un.membros || []).includes(u.id) ? 'checked' : ''}> ${esc(u.nome || u.login)} <small>(${esc(u.login)})</small></label>`).join('')}</div>` : '<p class="muted small">Nenhum gerente cadastrado. Crie em <a href="#usuarios">Usuários</a>.</p>'}</section>
    <section class="card danger-zone"><h3>Excluir unidade</h3><p class="muted small">Apaga a unidade, a equipe e todas as escalas dela.</p><button class="btn danger" id="cdel">Excluir unidade</button></section>` : ''}
  </div>`;
  const salvarH = () => salvando('cfg', async () => { await salvarUnidade({ horario: h }); await aplicarSugestao(); }, 400);
  $('#cnome').onchange = (e) => { const v = e.target.value.trim(); if (v) { salvarUnidade({ nome: v }); $('#subt').textContent = v; } };
  $('#cneg').onchange = (e) => salvarUnidade({ negocio: e.target.value.trim() });
  document.querySelectorAll('[data-sf]').forEach((cb) => { cb.onchange = () => {
    const l = [...document.querySelectorAll('[data-sf]:checked')].map((x) => Number(x.dataset.sf));
    if (l.length > 4) { cb.checked = false; return toast('Precisa sobrar pelo menos 3 dias para as folgas.', true); }
    salvarUnidade({ semFolga: l.sort() }).then(() => aplicarSugestao());
  }; });
  $('#ccomp').onchange = async (e) => { await salvarUnidade({ compensacao: e.target.value === 'mes' ? 'mes' : 'semana' }); await aplicarSugestao(); toast('Horários da equipe atualizados.'); };
  $('#calm').onchange = async (e) => { await salvarUnidade({ almocoMin: Math.max(0, Math.min(120, Number(e.target.value) || 0)) }); await aplicarSugestao(); };
  $('table.hor').addEventListener('change', (e) => {
    const tr = e.target.closest('tr[data-d]'), k = e.target.dataset.k; if (!tr || !k) return;
    const d = tr.dataset.d, x = (h[d] ||= {});
    x[k] = k === 'fechado' ? e.target.checked : e.target.value;
    if (k === 'fechado') tr.querySelectorAll('input[type=time]').forEach((i) => { i.disabled = e.target.checked; });
    salvarH();
  });
  $('#rep').onclick = () => { const s = h[1] || {}; for (const d of [2, 3, 4, 5, 6, 0]) if (!(h[d] || {}).fechado) h[d] = { ...(h[d] || {}), abre: s.abre, fecha: s.fecha }; salvarUnidade({ horario: h }).then(() => aplicarSugestao()).then(telaConfig); };
  $('#fadd').onclick = () => { const v = $('#fdata').value; if (!v) return; const l = new Set(un.fechados || []); l.add(v); salvarUnidade({ fechados: [...l].sort() }).then(telaConfig); };
  const addChip = (inp, k) => { const v = $(inp).value.trim(); if (!v) return; const l = un[k] || []; if (!l.includes(v)) l.push(v); salvarUnidade({ [k]: l }).then(telaConfig); };
  $('#afun').onclick = () => addChip('#nfun', 'funcoes'); $('#agru').onclick = () => addChip('#ngru', 'grupos');
  $('#nfun').onkeydown = (e) => { if (e.key === 'Enter') addChip('#nfun', 'funcoes'); }; $('#ngru').onkeydown = (e) => { if (e.key === 'Enter') addChip('#ngru', 'grupos'); };
  $('#main').onclick = async (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { const k = rm.dataset.rm, l = un[k] || [], v = l[+rm.dataset.i], usando = (un.equipe || []).filter((p) => (k === 'funcoes' ? p.funcao : p.grupo) === v).length; if (usando && !(await confirmar('Remover?', `${usando} pessoa(s) usam "${esc(v)}". Elas ficam sem ${k === 'funcoes' ? 'função' : 'par/grupo'} até você escolher outro.`, 'Remover'))) return; l.splice(+rm.dataset.i, 1); return salvarUnidade({ [k]: l }).then(telaConfig); }
    const rd = e.target.closest('[data-rmdata]');
    if (rd) return salvarUnidade({ fechados: (un.fechados || []).filter((d) => d !== rd.dataset.rmdata) }).then(telaConfig);
  };
  if (!admin()) return;
  document.querySelectorAll('[data-uid]').forEach((c) => { c.onchange = async () => { const l = new Set(un.membros || []); if (c.checked) l.add(c.dataset.uid); else l.delete(c.dataset.uid); await mudarMembros(un, [...l]); toast('Acesso atualizado.'); }; });
  $('#cdel').onclick = () => modal('Excluir unidade', `<p>Isso apaga <b>${esc(un.nome)}</b>, a equipe e ${(un.meses || []).length} escala(s). Não dá para desfazer.</p><label>Digite o nome da unidade para confirmar<input class="in" id="dnome"></label>`, [{ txt: 'Cancelar' }, { txt: 'Excluir', cls: 'danger', fn: async (ov) => {
    if ($('#dnome', ov).value.trim() !== un.nome) { toast('O nome não confere.', true); return false; }
    for (const mk of un.meses || []) await store.del(COL.escalas, docEscala(mk));
    await store.del(COL.unidades, un.id); toast('Unidade excluída.'); location.hash = '#unidades';
  } }]);
}

/** Muda quem acessa a unidade e repassa para as escalas dela (as regras de acesso conferem por escala). */
async function mudarMembros(un, membros) {
  await store.set(COL.unidades, un.id, { membros, ...carimbo() }, true); un.membros = membros;
  for (const mk of un.meses || []) await store.set(COL.escalas, `${un.id}_${mk}`, { membros }, true);
}

// ---------- usuários (só administrador) ----------
async function telaUsuarios() {
  $('#nav').innerHTML = ''; $('#subt').textContent = 'Usuários';
  const [usuarios] = await Promise.all([store.list(COL.usuarios), carregarUnidades()]);
  const nomesUn = (uid) => S.unidades.filter((u) => (u.membros || []).includes(uid)).map((u) => u.nome).join(', ') || '—';
  $('#main').innerHTML = `<div class="toolbar"><h2>Usuários</h2><span class="muted small">Cada gerente entra com o próprio ID e senha e vê só as unidades liberadas.</span></div>
    <section class="card"><h3>Novo gerente</h3><div class="grid3"><label>Nome<input class="in" id="unome" maxlength="40" placeholder="Ex.: Ana (gerente)"></label><label>ID de acesso<input class="in" id="ulogin" maxlength="30" placeholder="Ex.: ana.centro" autocomplete="off"></label><label>Senha<input class="in" id="usenha" value="admin" autocomplete="off"></label></div>
      ${S.unidades.length ? `<p class="small">Unidades que ele acessa:</p><div class="checklist">${S.unidades.map((u) => `<label><input type="checkbox" data-un="${u.id}"> ${esc(u.nome)}</label>`).join('')}</div>` : ''}
      <button class="btn primary" id="ucriar">Criar acesso</button></section>
    <div class="table-wrap"><table class="grid"><thead><tr><th class="c-nome">Nome</th><th>ID</th><th>Perfil</th><th>Unidades</th><th></th></tr></thead><tbody>
      ${usuarios.map((u) => `<tr><td class="c-nome">${esc(u.nome || '')}</td><td>${esc(u.login || u.id)}</td><td>${u.papel === 'admin' ? 'Administrador' : 'Gerente'}</td><td>${u.papel === 'admin' ? 'todas' : esc(nomesUn(u.id))}</td><td>${u.papel === 'admin' ? '' : `<button class="btn sm danger" data-tirar="${esc(u.id)}">Tirar acesso</button>`}</td></tr>`).join('')}
    </tbody></table></div>`;
  $('#ucriar').onclick = async () => {
    const nome = $('#unome').value.trim(), login = $('#ulogin').value.trim().toLowerCase(), senha = $('#usenha').value;
    if (!nome || !login) return toast('Preencha nome e ID.', true);
    if (!/^[a-z0-9._-]{3,30}$/.test(login)) return toast('ID: de 3 a 30 letras, números, ponto ou traço, sem espaço.', true);
    if (login === ADMIN_ID) return toast('Esse ID é do administrador.', true);
    const b = $('#ucriar'); b.disabled = true;
    try {
      const uid = await auth.criarUsuario(login, senha);
      await store.set(COL.usuarios, uid, { login, nome, papel: 'gerente', ...carimbo() });
      for (const c of document.querySelectorAll('[data-un]:checked')) { const un = S.unidades.find((u) => u.id === c.dataset.un); await mudarMembros(un, [...new Set([...(un.membros || []), uid])]); }
      toast(`Acesso criado: ${login}`); telaUsuarios();
    } catch (e) { toast(e.message, true); b.disabled = false; }
  };
  document.querySelectorAll('[data-tirar]').forEach((b) => { b.onclick = async () => {
    const u = usuarios.find((x) => x.id === b.dataset.tirar);
    if (!(await confirmar('Tirar acesso?', `${esc(u.nome || u.login)} deixa de ver as unidades. As escalas continuam salvas.`, 'Tirar acesso'))) return;
    for (const un of S.unidades.filter((x) => (x.membros || []).includes(u.id))) await mudarMembros(un, un.membros.filter((m) => m !== u.id));
    await store.del(COL.usuarios, u.id); toast('Acesso retirado.'); telaUsuarios();
  }; });
}

// ---------- cópia de segurança e arquivos ----------
const nomeArquivo = (t) => String(t || 'unidade').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'unidade';
function baixar(nome, conteudo, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Baixa tudo o que o usuário enxerga: unidades (com equipe), escalas de todos os meses e, para o admin, os usuários. */
async function baixarCopia() {
  const b = $('#bkp'); if (b) b.disabled = true;
  try {
    await carregarUnidades();
    const escalas = {};
    for (const u of S.unidades) for (const mk of u.meses || []) { const e = await store.get(COL.escalas, `${u.id}_${mk}`); if (e) { const { id, ...d } = e; escalas[id] = d; } }
    const dados = {
      tipo: 'gerador-escala-5x2', versao: 1, geradoEm: new Date().toISOString(), geradoPor: S.user.id,
      unidades: Object.fromEntries(S.unidades.map(({ id, ...d }) => [id, d])), escalas,
      usuarios: admin() ? Object.fromEntries((await store.list(COL.usuarios)).map(({ id, ...d }) => [id, d])) : {},
    };
    const d = new Date(), hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    baixar(`copia-escalas-${hoje}.json`, JSON.stringify(dados, null, 1));
    toast(`Cópia baixada: ${S.unidades.length} unidade(s), ${Object.keys(escalas).length} escala(s).`);
  } catch (e) { toast('Não foi possível gerar a cópia: ' + e.message, true); }
  if (b) b.disabled = false;
}

/** Volta os dados de um arquivo de cópia (só admin). Regrava unidades, escalas e usuários do arquivo; não apaga o que não está nele. */
async function restaurarCopia(arquivo) {
  let dados;
  try { dados = JSON.parse(await arquivo.text()); } catch (e) { return toast('Arquivo inválido.', true); }
  if (!dados || dados.tipo !== 'gerador-escala-5x2') return toast('Esse arquivo não é uma cópia do Gerador de Escala.', true);
  const nU = Object.keys(dados.unidades || {}).length, nE = Object.keys(dados.escalas || {}).length, nP = Object.keys(dados.usuarios || {}).length;
  if (!(await confirmar('Restaurar cópia?', `Cópia de ${esc(String(dados.geradoEm || '').slice(0, 10).split('-').reverse().join('/'))}: ${nU} unidade(s), ${nE} escala(s) e ${nP} usuário(s). O que estiver no arquivo volta como estava nele (substitui a versão atual dessas unidades e escalas). O resto não muda.`, 'Restaurar'))) return;
  try {
    for (const [id, d] of Object.entries(dados.usuarios || {})) await store.set(COL.usuarios, id, d);
    for (const [id, d] of Object.entries(dados.unidades || {})) await store.set(COL.unidades, id, d);
    for (const [id, d] of Object.entries(dados.escalas || {})) await store.set(COL.escalas, id, d);
    toast('Cópia restaurada.'); await carregarUnidades(); telaUnidades();
  } catch (e) { toast('Parou no meio: ' + e.message, true); }
}

// ---------- demonstração (dados fictícios) ----------
function seedDemo() {
  const un = novaUnidade('Restaurante Exemplo', 'demo-admin');
  un.membros = ['demo-admin', 'demo-gerente']; un.negocio = 'Restaurante';
  un.horario[1] = { abre: '', fecha: '', fechado: true };
  un.horario[0] = { abre: '11:00', fecha: '17:00', fechado: false };
  un.equipe = [
    ['Cozinheiro 1', 'Cozinheiro', 'Par 1', '10:00', '19:24'], ['Auxiliar 1', 'Auxiliar de cozinha', 'Par 1', '10:00', '19:24'],
    ['Cozinheiro 2', 'Cozinheiro', 'Par 2', '14:00', '23:24'], ['Auxiliar 2', 'Auxiliar de cozinha', 'Par 2', '14:00', '23:24'],
    ['Atendente 1', 'Atendente', '', '10:30', '19:54'], ['Atendente 2', 'Atendente', '', '14:00', '23:24'], ['Atendente 3', 'Atendente', '', '14:00', '23:24'],
  ].map(([nome, funcao, grupo, entrada, saida], i) => ({ id: 'p' + (i + 1), nome, funcao, grupo, entrada, saida, folga1: 'gira', folga2: 'gira', ativo: true }));
  un.equipe = M.sugerirHorarios(un, '2027-01-04', true);
  return {
    [COL.usuarios]: { 'demo-admin': { login: 'admin', nome: 'Administrador', papel: 'admin' }, 'demo-gerente': { login: 'gerente', nome: 'Gerente do restaurante', papel: 'gerente' } },
    [COL.unidades]: { 'un-demo': un },
  };
}

window.addEventListener('DOMContentLoaded', boot);
