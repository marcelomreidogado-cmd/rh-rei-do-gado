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

const pwChrome = () => { try { for (const d of fs.readdirSync('/opt/pw-browsers').filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) for (const s of ['chrome-linux64/chrome', 'chrome-linux/chrome']) { const p = `/opt/pw-browsers/${d}/${s}`; if (fs.existsSync(p)) return p; } } catch (e) { /* sem pasta */ } return null; };
const CHROME = [process.env.CHROME_BIN, pwChrome()].find((p) => p && fs.existsSync(p));
const FOTOS = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'fotos');
const LARGURAS = [390, 1440];
const LENTA_MS = 1500;

/** Seed fictício no mesmo formato de scripts/seed_from_xlsx.py (nenhum dado real). */
function seedFicticio() {
  const hoje = new Date(), pad = (n) => String(n).padStart(2, '0');
  const mk = (k) => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const pessoas = [
    ['ana-teste', 'ANA TESTE', 'ATENDENTE', 'bingen', 'atendimento'], ['bruno-exemplo', 'BRUNO EXEMPLO', 'ACOUGUEIRO', 'bingen', 'manipulacao'],
    ['carla-ficticia', 'CARLA FICTICIA', 'CAIXA', 'bingen', 'atendimento'], ['diego-modelo', 'DIEGO MODELO', 'ACOUGUEIRO', 'correas', 'manipulacao'],
    ['elisa-demo', 'ELISA DEMO', 'ATENDENTE', 'correas', 'atendimento'], ['fabio-teste', 'FABIO TESTE', 'ACOUGUEIRO', 'correas', 'manipulacao'],
    ['gabi-exemplo', 'GABI EXEMPLO', 'ATENDENTE', 'coronel', 'atendimento'], ['hugo-ficticio', 'HUGO FICTICIO', 'ACOUGUEIRO', 'coronel', 'manipulacao'],
    ['iris-modelo', 'IRIS MODELO', 'CAIXA', 'coronel', 'atendimento'], ['joao-demo', 'JOAO DEMO', 'MOTOFRETISTA', 'coronel', 'nenhum'],
  ];
  const employees = pessoas.map(([id, nome, funcao, loja, categoria], i) => ({ id, nome, funcao, loja, categoria, admissao: `2025-0${(i % 9) + 1}-10`, entrada: null,
    salarioBase: 1900 + i * 50, cpf: '', nascimento: null, telefone: '', ativo: true, matricula: '' }));
  const months = {};
  [2, 1, 0].forEach((k) => {
    months[mk(k)] = { status: k ? 'closed' : 'open', consumoPeriodo: '', note: '', entries: employees.map((e) => ({ month: mk(k), empId: e.id, salario: e.salarioBase,
      consumo: 0, horaExtra: 0, feriado: 0, assiduidade: 90, adiantamento: 400, premio: 0, descAdic: 0, descAdicNota: '', dias: 25, vt: 11.8, faltaTxt: '', atestadoTxt: '', excluded: false })) };
  });
  return { version: 1, geradoEm: new Date().toISOString(), employees, months, leaves: [] };
}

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
          return { W, sw, culpado };
        });
        await page.screenshot({ path: path.join(FOTOS, `rh_${aba}_${w}.png`) });
        const passou = m.sw > m.W + 1;
        linhas.push(`${String(w).padStart(5)} ${aba.padEnd(14)} ${String(ms).padStart(5)} ms  ${passou ? `PASSA DA TELA ${m.sw} > ${m.W} — ${m.culpado}` : erros.length ? 'ERRO: ' + erros.join('; ') : ms > LENTA_MS ? 'lenta' : 'ok'}`);
        if (passou) problemas.push(`${titulo} em ${w} px passa da tela (${m.sw} > ${m.W}) — ${m.culpado}`);
        if (erros.length) problemas.push(`${titulo} em ${w} px: ${erros.slice(0, 2).join('; ')}`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close(); srv.close();
    console.log(' tela aba               tempo  situação\n' + linhas.join('\n'));
  }
  assert.deepEqual(problemas, [], problemas.join('\n'));
});
