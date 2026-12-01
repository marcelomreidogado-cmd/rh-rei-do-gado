// Gera public/demo-seed.json com dados FICTÍCIOS — só na publicação da versão de TESTE (prévia do ramo `teste`).
// Nunca entra no repositório nem na versão oficial (está no .gitignore e o job oficial não roda este script).
import fs from 'node:fs';
import { seedFicticio } from '../tests/helpers/seed-ficticio.js';
fs.writeFileSync(new URL('../public/demo-seed.json', import.meta.url), JSON.stringify(seedFicticio()));
console.log('public/demo-seed.json gerado (dados fictícios)');
