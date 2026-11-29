// O Firebase motoboy-ddefa é dividido com o Caixa e o Compras. O RH só pode gravar nas coleções rh_*,
// e só pelo store.js (que limpa os dados e trata o modo demonstração). Este teste falha se alguém:
// - criar uma coleção fora do padrão rh_*; - acessar o Firestore direto fora do store.js;
// - passar um nome de coleção escrito à mão (sem COL) que não comece com rh_.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { COL } from '../public/js/data.js';

const pasta = new URL('../public/js/', import.meta.url);
const arquivos = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? arquivos(path.join(dir, d.name)) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []));
const todos = arquivos(pasta.pathname).map((f) => [path.relative(pasta.pathname, f), fs.readFileSync(f, 'utf8')]);
const linha = (src, i) => src.slice(0, i).split('\n').length;

test('todas as coleções do RH começam com rh_', () => {
  const fora = Object.entries(COL).filter(([, v]) => !String(v).startsWith('rh_'));
  assert.deepEqual(fora, [], `coleções fora de rh_*: ${fora.map(([k, v]) => `${k}=${v}`).join(', ')} — o Firebase é dividido com o Caixa e o Compras`);
});

test('Firestore só é acessado pelo store.js', () => {
  const achados = [];
  for (const [nome, src] of todos) {
    if (nome === 'store.js') continue;
    for (const m of src.matchAll(/\b(?:db|firestore\(\))\s*\.\s*(collection|batch|runTransaction|doc)\s*\(/g)) achados.push(`${nome}:${linha(src, m.index)} → ${m[0]}`);
  }
  assert.deepEqual(achados, [], `acesso direto ao Firestore fora do store.js (use S.store.set/del/batch):\n  ${achados.join('\n  ')}`);
});

test('nome de coleção escrito à mão também começa com rh_', () => {
  const achados = [];
  for (const [nome, src] of todos) for (const m of src.matchAll(/store\.(?:set|del|get|query|list)\(\s*['"`]([\w-]+)['"`]/g)) if (!m[1].startsWith('rh_')) achados.push(`${nome}:${linha(src, m.index)} → ${m[1]}`);
  for (const [nome, src] of todos) for (const m of src.matchAll(/\bcol\s*:\s*['"`]([\w-]+)['"`]/g)) if (!m[1].startsWith('rh_')) achados.push(`${nome}:${linha(src, m.index)} → ${m[1]}`);
  assert.deepEqual(achados, [], `coleção fora de rh_*:\n  ${achados.join('\n  ')}`);
});
