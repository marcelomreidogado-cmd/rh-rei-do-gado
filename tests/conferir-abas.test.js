// Mede TODAS as abas do RH com dados FICTÍCIOS (modo demonstração, sem Firebase), em 390 px (celular) e 1440 px:
//   - erro de JavaScript na tela;
//   - página passando da largura da tela (e qual elemento passou);
//   - tempo para desenhar a aba.
// Tira a foto de cada aba em tests/fotos/ (fora do git). Roda no `npm test` (se houver Chromium) e no GitHub Actions.
//   node --test tests/conferir-abas.test.js          (CHROME_BIN=<chrome> se o Chromium não estiver em /opt/pw-browsers)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { startServer } from './e2e/server.js';
import { ABAS } from '../public/js/data.js';
import { seedFicticio } from './helpers/seed-ficticio.js';

const pwChrome = () => { try { for (const d of fs.readdirSync('/opt/pw-browsers').filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) for (const s of ['chrome-linux64/chrome', 'chrome-linux/chrome']) { const p = `/opt/pw-browsers/${d}/${s}`; if (fs.existsSync(p)) return p; } } catch (e) { /* sem pasta */ } return null; };
const CHROME = [process.env.CHROME_BIN, pwChrome()].find((p) => p && fs.existsSync(p));
const FOTOS = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'fotos');
const LARGURAS = [390, 1440];
const LENTA_MS = 1500;

test('Abas: todas abrem sem erro e sem passar da largura da tela (390 e 1440 px, dados fictícios)', { skip: !CHROME, timeout: 240000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-abas-')), seed = path.join(tmp, 'seed.json');
  fs.writeFileSync(seed, JSON.stringify(seedFicticio()));
  fs.mkdirSync(FOTOS, { recursive: true });
  const { srv, url } = await startServer(seed);
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const linhas = [], problemas = [];
  try {
    for (const w of LARGURAS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, locale: 'pt-BR' });
      const page = await ctx.newPage();
      let erros = [];
      page.on('pageerror', (e) => erros.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) erros.push(m.text()); });
      await page.route('**/*', (r) => (/gstatic\.com|googleapis\.com|firebaseio/.test(r.request().url()) ? r.abort() : r.continue()));
      await page.goto(url + '/?demo#folha');
      await page.waitForSelector('#lid');
      await page.fill('#lid', 'admin'); await page.fill('#lpw', 'admin'); await page.click('#lgo');
      await page.waitForSelector('#nav');
      for (const [aba, titulo] of ABAS) {
        erros = [];
        const t0 = Date.now();
        await page.evaluate((a) => { location.hash = '#' + a; }, aba);
        await page.waitForFunction((a) => document.querySelector(`#nav a[data-v="${a}"]`)?.classList.contains('on') || location.hash.startsWith('#' + a), aba);
        const ms = Date.now() - t0;
        await page.waitForTimeout(350);
        const m = await page.evaluate(() => {
          window.scrollTo(0, 0);
          const W = window.innerWidth, sw = document.documentElement.scrollWidth;
          let culpado = '';
          if (sw > W + 1) {
            const desliza = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
            let pior = null;
            document.querySelectorAll('#app *').forEach((el) => { const r = el.getBoundingClientRect(); if (r.right > W + 1 && r.width > 0 && !desliza(el) && (!pior || r.right > pior.r)) pior = { el, r: r.right }; });
            if (pior) culpado = `${pior.el.tagName.toLowerCase()}${pior.el.id ? '#' + pior.el.id : ''}${typeof pior.el.className === 'string' && pior.el.className.trim() ? '.' + pior.el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''} (até ${Math.round(pior.r)} px)`;
          }
          // v1.48.1 (Marcelo 30/12): tabelas que se repetem por loja tem que ficar com as colunas alinhadas
          const g = new Map(); for (const t of document.querySelectorAll('#app table')) { if (!t.className || !t.tHead || (t.classList.contains('cards-m') && W <= 600)) continue; const k = `${t.className}|${t.tHead.rows[0]?.cells.length || 0}`; (g.get(k) || g.set(k, []).get(k)).push(t); }
          const desal = [...g].filter(([, T]) => T.length > 1).map(([k, T]) => { const P = T.map((t) => [...t.tHead.rows[0].cells].map((c) => c.getBoundingClientRect().left - t.getBoundingClientRect().left));
            if (!P.every((p) => p.length === P[0].length)) return null; const d = Math.max(...P[0].map((x, i) => Math.max(...P.map((p) => p[i])) - Math.min(...P.map((p) => p[i])))); return d > 1 ? `${k} (${Math.round(d)} px)` : null; }).filter(Boolean);
          // e o alinhamento nao pode cortar texto (celulas sem campo/botao)
          const cortes = [...document.querySelectorAll('#app table td, #app table th')].filter((c) => c.colSpan === 1 && !c.querySelector('input,select,button,textarea') && c.getClientRects().length && c.scrollWidth > c.clientWidth + 2 && getComputedStyle(c).overflow !== 'hidden' && getComputedStyle(c).textOverflow !== 'ellipsis').slice(0, 3).map((c) => `${c.closest('table').className}: "${c.textContent.trim().slice(0, 30)}"`);
          return { W, sw, culpado, desal, cortes };
        });
        await page.screenshot({ path: path.join(FOTOS, `rh_${aba}_${w}.png`) });
        const passou = m.sw > m.W + 1;
        linhas.push(`${String(w).padStart(5)} ${aba.padEnd(14)} ${String(ms).padStart(5)} ms  ${passou ? `PASSA DA TELA ${m.sw} > ${m.W} — ${m.culpado}` : erros.length ? 'ERRO: ' + erros.join('; ') : ms > LENTA_MS ? 'lenta' : 'ok'}`);
        if (passou) problemas.push(`${titulo} em ${w} px passa da tela (${m.sw} > ${m.W}) — ${m.culpado}`);
        if (erros.length) problemas.push(`${titulo} em ${w} px: ${erros.slice(0, 2).join('; ')}`);
        if (m.cortes.length) problemas.push(`${titulo} em ${w} px: texto cortado em ${m.cortes.join(', ')}`);
        if (m.desal.length) problemas.push(`${titulo} em ${w} px: colunas desalinhadas entre as lojas — ${m.desal.join(', ')}`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close(); srv.close();
    console.log(' tela aba               tempo  situação\n' + linhas.join('\n'));
  }
  assert.deepEqual(problemas, [], problemas.join('\n'));
});
