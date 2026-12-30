// v1.47 (Marcelo 30/12/2026): importar a listagem de consumo da loja — arquivo FICTÍCIO em tests/fixtures
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as CO from '../public/js/consumo.js';
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/vendor/sheetjs/xlsx.full.min.js', import.meta.url), 'utf8'), ctx); const XLSX = ctx.XLSX;
const ler = () => { const wb = XLSX.read(new Uint8Array(fs.readFileSync(new URL('./fixtures/consumo-ficticio.xls', import.meta.url))), { type: 'array' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }); };

test('lê o .xls, ignora o rodapé e soma por nome', () => {
  const g = CO.agrupar(CO.lerLinhas(ler()));
  assert.equal(g.total, 142.25);
  assert.equal(g.de, '2026-12-02'); assert.equal(g.ate, '2026-12-28');
  assert.deepEqual(g.grupos.map((x) => [CO.nomeLimpo(x.nome), x.qtd, x.total]), [['ANA', 2, 15], ['BRUNO MANIPULADOR', 1, 20], ['GUSTAVO', 1, 7.25], ['MARCELO', 1, 100]]);
});

test('sugere destino: único pelo 1º nome, função desempata, ambíguo pergunta, escolha salva vale', () => {
  const d = [{ tipo: 'nf', id: 'm', nome: 'Marcelo' }, { tipo: 'nf', id: 'ig', nome: 'Igor' }, { tipo: 'emp', id: 'e1', nome: 'Ana Silva', funcao: 'Atendente' },
    { tipo: 'emp', id: 'e2', nome: 'Igor Souza', funcao: 'Manipulador' }, { tipo: 'emp', id: 'g1', nome: 'Gustavo H.' }, { tipo: 'emp', id: 'g2', nome: 'Gustavo F.' }];
  assert.deepEqual(CO.sugerir('ANA LOJA CONSUMO', d), { tipo: 'emp', id: 'e1' });
  assert.deepEqual(CO.sugerir('MARCELO LOJA CONSUMO', d), { tipo: 'nf', id: 'm' });
  assert.deepEqual(CO.sugerir('IGOR MANIPULADOR LOJA CONSUMO', d), { tipo: 'emp', id: 'e2' });
  assert.equal(CO.sugerir('IGOR LOJA CONSUMO', d), null);
  assert.equal(CO.sugerir('GUSTAVO LOJA CONSUMO', d), null);
  assert.deepEqual(CO.sugerir('GUSTAVO LOJA CONSUMO', d, { 'GUSTAVO LOJA CONSUMO': { tipo: 'emp', id: 'g2' } }), { tipo: 'emp', id: 'g2' });
  assert.deepEqual(CO.sugerir('IGOR LOJA CONSUMO', d, { 'IGOR LOJA CONSUMO': { tipo: 'ignorar' } }), { tipo: 'ignorar' });
});

test('soma por destino e separa Nota Fácil, funcionários e não lançado', () => {
  const grupos = [{ nome: 'A', total: 10 }, { nome: 'B', total: 5.5 }, { nome: 'C', total: 100 }, { nome: 'D', total: 1 }];
  const r = CO.somarPorDestino(grupos, { A: { tipo: 'emp', id: 'e1' }, B: { tipo: 'emp', id: 'e1' }, C: { tipo: 'nf', id: 'm' }, D: { tipo: 'ignorar' } });
  assert.deepEqual(r, { emp: { e1: 15.5 }, nf: { m: 100 }, ignorado: 1, totalEmp: 15.5, totalNf: 100 });
});

test('célula numérica (1.234,56), data do Excel em número, canceladas e conferência com o rodapé', () => {
  const cab = ['Status', 'Emissão', 'Cliente/Fornecedor', 'Total', 'Operação (Nome)', 'Situação'];
  const aoa = [cab, ['NF Pendente', 46357, 'ANA LOJA CONSUMO', 1234.56, 'VENDA PARA FUNCIONARIOS', ''], ['NF Pendente', '03/12/2026', 'ANA LOJA CONSUMO', '10,44', 'VENDA PARA FUNCIONARIOS', 'Cancelada'],
    ['', '', '', 1245, '', '']];
  const l = CO.lerLinhas(aoa); const g = CO.agrupar(l);
  assert.equal(g.total, 1234.56); assert.equal(g.fora, 10.44); assert.equal(g.rodape, 1245); assert.equal(g.confere, true);
  assert.equal(g.de, '2026-12-01');
  const g2 = CO.agrupar(CO.lerLinhas([cab, ['NF Pendente', '01/12/2026', 'ANA LOJA CONSUMO', 50, 'VENDA PARA FUNCIONARIOS', ''], ['', '', '', 60, '', '']]));
  assert.equal(g2.confere, false);
});

test('tela: "Não lançar" não fica guardado; Nota Fácil fora do arquivo só zera se escolher', () => {
  const v = fs.readFileSync(new URL('../public/js/views/folha.js', import.meta.url), 'utf8');
  assert.match(v, /v && v\.tipo !== 'ignorar'/);
  assert.match(v, /const nfNovo = \{ \.\.\.\(atual\.valores \|\| \{\}\), \.\.\.r\.nf \};/);
  assert.match(v, /\['Cancelar importação', 'Manter o que está', 'Zerar'\]/);
});
