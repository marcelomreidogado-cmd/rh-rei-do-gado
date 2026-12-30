// Utilitarios de interface (sem framework)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let toastTimer;
export function toast(msg, type = 'ok', ms = 4200) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
  t.className = `toast ${type} show`;
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** Abre um modal. body: string HTML. Devolve { el, close }. */
export function openModal({ title, body, actions = [], wide = false, onMount, closable = true }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h3>${esc(title)}</h3>${closable ? '<button class="icon-btn" data-close aria-label="Fechar">✕</button>' : ''}</div>
    <div class="modal-body">${body}</div>
    <div class="modal-foot">${actions.map((a, i) => `<button class="btn ${a.kind || ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div></div>`;
  document.body.appendChild(ov);
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape' && closable) close(); };
  document.addEventListener('keydown', onKey);
  const api = { el: ov, close, $: (s) => $(s, ov), $$: (s) => $$(s, ov) };
  ov.addEventListener('click', async (e) => {
    if (e.target === ov && closable) return close();
    if (e.target.closest('[data-close]')) return close();
    const b = e.target.closest('button[data-i]');
    if (b) {
      const a = actions[+b.dataset.i];
      b.disabled = true;
      const lento = setTimeout(() => b.classList.add('loading'), 250); // só mostra "carregando" se demorar
      try { const r = await a.onClick?.(api); if (r !== false && !a.keepOpen) close(); } catch (err) { toast(err.message || String(err), 'err'); }
      clearTimeout(lento); b.classList.remove('loading');
      b.disabled = false;
    }
  });
  onMount?.(api);
  const first = ov.querySelector('input,select,textarea,button.btn');
  first?.focus();
  return api;
}

export function confirmBox(message, { okLabel = 'Confirmar', danger = false, title = 'Confirmação' } = {}) {
  return new Promise((res) => {
    let done = false;
    const m = openModal({
      title, body: `<p class="pre">${esc(message)}</p>`,
      actions: [{ label: 'Cancelar', onClick: () => { done = true; res(false); } }, { label: okLabel, kind: danger ? 'danger' : 'primary', onClick: () => { done = true; res(true); } }],
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); if (!done) res(false); } });
    obs.observe(document.body, { childList: true });
  });
}

/** Copia HTML + texto para a area de transferencia (cola como tabela no e-mail). */
export async function copyRich(html, text) {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      return true;
    }
  } catch (e) { /* tenta o metodo antigo */ }
  const div = document.createElement('div');
  div.contentEditable = 'true';
  div.style.cssText = 'position:fixed;left:-9999px;top:0;background:#fff;';
  div.innerHTML = html;
  document.body.appendChild(div);
  const r = document.createRange();
  r.selectNodeContents(div);
  const s = getSelection();
  s.removeAllRanges(); s.addRange(r);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  s.removeAllRanges(); div.remove();
  return ok;
}

/** Copia uma imagem (dataURL) como PNG - o navegador so aceita PNG na area de transferencia. */
export async function copyImageDataUrl(dataUrl) {
  if (!(navigator.clipboard && window.ClipboardItem)) return false;
  try {
    const png = new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); c.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'); };
      im.onerror = rej; im.src = dataUrl;
    });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch (e) { return false; }
}

export const dataUrlToBlob = (u) => { const [h, b] = u.split(','); const mime = h.match(/:(.*?);/)[1]; const bin = atob(b); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: mime }); };

export function downloadText(name, text, mime = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/** Tabelas com a classe "cards-m" viram cartões no celular: cada célula ganha o nome da coluna (data-l) para o CSS. */
export function rotularCartoes(root = document) {
  for (const t of root.querySelectorAll('table.cards-m')) {
    const cab = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    for (const tr of t.tBodies[0] ? t.tBodies[0].rows : []) [...tr.cells].forEach((td, i) => { if (!td.dataset.l && cab[i] && td.colSpan === 1) td.dataset.l = cab[i]; });
  }
}
/**
 * v1.48.1 (Marcelo 30/12): "manter o mesmo alinhamento" — tabelas que se repetem por loja (mesma classe e mesmo numero de
 * colunas, fora de janelas) ficam com as colunas na mesma posicao: cada coluna recebe a maior largura entre as lojas.
 * No celular, tabelas que viram cartoes (cards-m) ficam de fora.
 */
export function alinharTabelas(root = document) {
  const grupos = new Map();
  const limpa = (t) => { t.style.tableLayout = ''; for (const c of t.tHead?.rows[0]?.cells || []) { c.style.width = ''; c.style.minWidth = ''; } };
  for (const t of root.querySelectorAll('table')) {
    if (!t.className || !t.tHead || t.closest('.modal')) continue;
    if (t.classList.contains('cards-m') && window.innerWidth <= 600) { limpa(t); continue; }
    const k = `${t.className}|${t.tHead.rows[0]?.cells.length || 0}`; // mesma classe e mesmo numero de colunas
    (grupos.get(k) || grupos.set(k, []).get(k)).push(t);
  }
  for (const tabs of grupos.values()) {
    if (tabs.length < 2) continue;
    const heads = tabs.map((t) => [...(t.tHead.rows[0]?.cells || [])]);
    if (heads.some((h) => h.some((c) => c.colSpan > 1))) continue;
    tabs.forEach(limpa);
    const n = heads[0].length;
    const larg = [...Array(n).keys()].map((i) => Math.max(...heads.map((h) => h[i].getBoundingClientRect().width)));
    const soma = larg.reduce((x, y) => x + y, 0);
    const cabem = tabs.every((t) => t.getBoundingClientRect().width <= (t.parentElement?.clientWidth || 0) + 1);
    if (cabem) { // tabela que cabe na tela (100%): mesma proporcao em todas, sem criar rolagem
      tabs.forEach((t) => { t.style.tableLayout = 'fixed'; });
      const pct = larg.map((l) => l / soma);
      const aplica = () => heads.forEach((h) => h.forEach((c, i) => { c.style.width = `${pct[i] * 100}%`; }));
      aplica();
      // nenhum texto pode ficar cortado: a coluna que precisa de mais espaco tira da coluna mais larga (a que quebra linha)
      const W = tabs[0].getBoundingClientRect().width || 1;
      const falta = [...Array(n).keys()].map((i) => Math.max(0, ...tabs.flatMap((t) => [...t.rows].map((r) => r.cells[i]).filter((c) => c && c.colSpan === 1 && !c.querySelector('input,select,button')).map((c) => c.scrollWidth - c.clientWidth))));
      const tot = falta.reduce((x, y) => x + y, 0);
      if (tot > 0) {
        const doador = pct.indexOf(Math.max(...pct.filter((_, i) => !falta[i])));
        if (doador >= 0 && pct[doador] * W - tot > 60) { falta.forEach((f, i) => { if (f) { pct[i] += (f + 2) / W; pct[doador] -= (f + 2) / W; } }); aplica(); }
        else { tabs.forEach(limpa); heads.forEach((h) => h.forEach((c, i) => { c.style.width = `${larg[i]}px`; c.style.minWidth = `${larg[i]}px`; })); }
      }
    } else heads.forEach((h) => h.forEach((c, i) => { c.style.width = `${larg[i]}px`; c.style.minWidth = `${larg[i]}px`; })); // tabela que ja desliza (escala)
  }
}
if (typeof window !== 'undefined') window.addEventListener('beforeprint', () => document.querySelectorAll('table').forEach((t) => { t.style.tableLayout = ''; for (const c of t.tHead?.rows[0]?.cells || []) { c.style.width = ''; c.style.minWidth = ''; } }));
if (typeof window !== 'undefined') window.addEventListener('afterprint', () => alinharTabelas());
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  let pend = false;
  new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; rotularCartoes(); alinharTabelas(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', debounce(() => alinharTabelas(), 200));
}

/** Botão de ação demorada (enviar, importar, salvar): mostra "carregando" e impede o clique duplo. */
export async function comCarregando(btn, fn) {
  if (!btn || btn.disabled) return fn();
  btn.disabled = true; const t = setTimeout(() => btn.classList.add('loading'), 250);
  try { return await fn(); } finally { clearTimeout(t); btn.classList.remove('loading'); btn.disabled = false; }
}
/** Campo com erro: borda vermelha + mensagem embaixo (some ao digitar). */
export function marcarErro(input, msg) {
  if (!input) return;
  input.setAttribute('aria-invalid', 'true');
  let m = input.parentElement.querySelector('.campo-erro');
  if (!m) { m = document.createElement('small'); m.className = 'campo-erro'; input.insertAdjacentElement('afterend', m); }
  m.textContent = msg;
  input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); m.remove(); }, { once: true });
  input.focus();
}
