// Se algo em public/ mudou em relação à base (origin/main, ou BASE_REF no GitHub Actions),
// a APP_VERSION precisa ter mudado — é ela que aparece no rodapé e mostra ao Marcelo que a versão nova chegou.
// Para corrigir: node ferramentas/versao.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const sh = (c) => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return null; } };
const versao = (src) => (String(src || '').match(/APP_VERSION = '(\d+\.\d+\.\d+)'/) || [])[1];

test('APP_VERSION existe e está no formato x.y.z', () => {
  assert.ok(versao(fs.readFileSync(new URL('../public/js/config.js', import.meta.url), 'utf8')), 'APP_VERSION ausente em public/js/config.js');
});

test('mudou algo em public/ → APP_VERSION mudou', (t) => {
  const base = process.env.BASE_REF || 'origin/main';
  const baseCfg = sh(`git show ${base}:public/js/config.js`);
  if (baseCfg == null || /^0+$/.test(base)) return t.skip(`sem ${base} para comparar`);
  const mudados = [...(sh(`git diff --name-only ${base}...HEAD`) || '').split('\n'), ...(sh('git diff --name-only HEAD') || '').split('\n')]
    .filter((f) => f.startsWith('public/'));
  if (!mudados.length) return;
  const agora = versao(fs.readFileSync(new URL('../public/js/config.js', import.meta.url), 'utf8')), antes = versao(baseCfg);
  assert.notEqual(agora, antes, `public/ mudou (${mudados.slice(0, 4).join(', ')}${mudados.length > 4 ? '…' : ''}) mas a APP_VERSION continua ${agora}. Rode: node ferramentas/versao.mjs`);
});
