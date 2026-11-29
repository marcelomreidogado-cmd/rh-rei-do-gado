#!/usr/bin/env node
// Sobe a versão do RH (APP_VERSION em public/js/config.js, mostrada no rodapé).
//   node ferramentas/versao.mjs          → 1.28.0 → 1.28.1
//   node ferramentas/versao.mjs 1.29.0   → usa essa versão (mudança maior, nova função)
import fs from 'node:fs';
const arq = new URL('../public/js/config.js', import.meta.url);
const src = fs.readFileSync(arq, 'utf8');
const atual = (src.match(/APP_VERSION = '(\d+\.\d+\.\d+)'/) || [])[1];
if (!atual) { console.error('Não achei APP_VERSION em public/js/config.js'); process.exit(1); }
const pedida = process.argv.slice(2).find((a) => /^\d+\.\d+\.\d+$/.test(a));
const nova = pedida || atual.replace(/(\d+)$/, (n) => String(Number(n) + 1));
fs.writeFileSync(arq, src.replace(`APP_VERSION = '${atual}'`, `APP_VERSION = '${nova}'`));
console.log(`Versão ${atual} → ${nova}`);
