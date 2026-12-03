// Gerador de escala 5x2 (site próprio): abre todas as telas em modo demonstração (dados fictícios, sem Firebase),
// em 390 e 1440 px — sem erro de JavaScript e sem passar da largura da tela — e testa o fluxo principal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './e2e/server.js';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(aqui, '../gerador-escala/public');
const FOTOS = path.join(aqui, 'fotos');
const pwChrome = () => { try { for (const d of fs.readdirSync('/opt/pw-browsers').filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) for (const s of ['chrome-linux64/chrome', 'chrome-linux/chrome']) { const p = `/opt/pw-browsers/${d}/${s}`; if (fs.existsSync(p)) return p; } } catch (e) { /* sem pasta */ } return null; };
const CHROME = [process.env.CHROME_BIN, pwChrome()].find((p) => p && fs.existsSync(p));

async function largura(page) {
  return page.evaluate(() => {
    const W = window.innerWidth, sw = document.documentElement.scrollWidth;
    if (sw <= W + 1) return '';
    const desliza = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
    let pior = null;
    document.querySelectorAll('#app *').forEach((el) => { const r = el.getBoundingClientRect(); if (r.right > W + 1 && r.width > 0 && !desliza(el) && (!pior || r.right > pior.r)) pior = { el, r: r.right }; });
    return `passou da tela: ${sw}px > ${W}px ${pior ? pior.el.tagName + '.' + pior.el.className : ''}`;
  });
}

test('Gerador 5x2: telas sem erro e sem passar da tela; gerar, trocar folga, equipe, usuários e gerente', { skip: !CHROME, timeout: 180000 }, async () => {
  fs.mkdirSync(FOTOS, { recursive: true });
  const { srv, url } = await startServer(null, RAIZ);
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const problemas = [];
  try {
    for (const w of [390, 1440]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, locale: 'pt-BR' });
      const page = await ctx.newPage();
      const erros = [];
      page.on('pageerror', (e) => erros.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) erros.push(m.text()); });
      await page.route('**/*', (r) => (/gstatic\.com|googleapis\.com|firebaseio/.test(r.request().url()) ? r.abort() : r.continue()));
      const foto = async (nome) => { const l = await largura(page); if (l) problemas.push(`${w}px ${nome}: ${l}`); await page.screenshot({ path: path.join(FOTOS, `gerador-${nome}-${w}.png`), fullPage: true }); };

      await page.goto(url + '/?demo');
      await page.waitForSelector('#lid'); await foto('login');
      await page.fill('#lid', 'admin'); await page.fill('#lpw', 'admin'); await page.click('#lgo');
      await page.waitForSelector('.ucard'); await foto('unidades');

      await page.click('.ucard');
      await page.waitForSelector('#gerar1');
      await page.click('#gerar1');
      await page.waitForSelector('table.esc td.d.f');
      await foto('escala');
      assert.equal(await page.locator('.conf.tem-erro').count(), 0, 'escala gerada sem regra quebrada');
      // trocar uma folga à mão: aparece regra quebrada (3 folgas ou par junto)
      const cel = page.locator('table.esc td.d:not(.f):not(.fe)').first();
      await cel.click();
      await page.waitForSelector('.conf.tem-erro');
      await page.locator('table.esc td.d.f').first().waitFor();

      // salvar no computador: planilha da escala
      const [pl] = await Promise.all([page.waitForEvent('download'), page.click('#planilha')]);
      assert.match(pl.suggestedFilename(), /^escala-restaurante-exemplo-\d{4}-\d{2}\.csv$/);
      const txt = fs.readFileSync(await pl.path(), 'utf8');
      assert.match(txt, /Nome;Função;Par\/grupo;/); assert.match(txt, /Cozinheiro 1;Cozinheiro;Par 1;/);
      await page.click('#nav a:nth-child(2)');
      await page.waitForSelector('table.eq'); await foto('equipe');
      await page.click('#add');
      await page.waitForFunction(() => document.querySelectorAll('table.eq tbody tr').length === 8);
      await page.locator('table.eq tbody tr').last().locator('[data-k=nome]').fill('Atendente 4');
      await page.locator('table.eq tbody tr').last().locator('[data-k=nome]').press('Tab');
      await page.locator('table.eq tbody tr').last().locator('[data-k=entrada]').fill('09:00');
      await page.locator('table.eq tbody tr').last().locator('[data-k=entrada]').dispatchEvent('change');
      assert.equal(await page.locator('table.eq tbody tr').last().locator('[data-k=saida]').inputValue(), '18:24');

      await page.click('#nav a:nth-child(3)');
      await page.waitForSelector('table.hor'); await foto('configurar');

      // cópia de segurança (todas as unidades e escalas)
      await page.click('a.brand');
      await page.waitForSelector('#bkp');
      const [bk] = await Promise.all([page.waitForEvent('download'), page.click('#bkp')]);
      const copia = JSON.parse(fs.readFileSync(await bk.path(), 'utf8'));
      assert.equal(copia.tipo, 'gerador-escala-5x2');
      assert.equal(Object.keys(copia.escalas).length, 1);
      assert.ok(Object.keys(copia.usuarios).length >= 2);
      await foto('unidades-copia');
      await page.click('a[href="#usuarios"]');
      await page.waitForSelector('#ucriar'); await foto('usuarios');
      await page.fill('#unome', 'Gerente Burger'); await page.fill('#ulogin', 'burger.centro'); await page.fill('#usenha', 'senha123');
      await page.click('#ucriar');
      await page.waitForFunction(() => document.body.innerText.includes('burger.centro'));

      // gerente vê só a unidade liberada
      await page.click('#sair');
      await page.waitForSelector('#lid');
      await page.fill('#lid', 'gerente'); await page.fill('#lpw', 'gerente'); await page.click('#lgo');
      await page.waitForSelector('.ucard');
      assert.equal(await page.locator('a[href="#usuarios"]').count(), 0, 'gerente não vê Usuários');
      assert.equal(await page.locator('.ucard').count(), 1);

      assert.deepEqual(erros, [], `${w}px: erros de JavaScript`);
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
  assert.deepEqual(problemas, []);
});
