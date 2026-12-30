// v1.47 (Marcelo 30/12/2026): importar o relatório de consumo da loja (listagem do sistema da loja, .xls/.xlsx/.csv)
// e lançar sozinho o "Consumo loja" de cada funcionário e o "Consumo Nota Fácil" (Marcelo, Igor, Ary).
// Tudo puro (sem tela) para poder testar: lerLinhas -> agrupar -> sugerir.

const sem = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const valor = (v) => {
  if (typeof v === 'number') return Math.round(v * 100) / 100;
  const t = String(v ?? '').replace(/[R$\s]/g, '');
  if (!t) return 0;
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};
const dataBR = (v) => {
  if (typeof v === 'number' && v > 30000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return d.toISOString().slice(0, 10); } // data do Excel em numero
  const m = String(v ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };

/** Linhas da planilha (array de arrays, 1a linha com cabecalho) -> [{nome, total, data, loja}] so das vendas para funcionarios. */
export function lerLinhas(aoa) {
  const iCab = aoa.findIndex((r) => (r || []).some((c) => /cliente/i.test(String(c))) && (r || []).some((c) => /^total$/i.test(String(c).trim())));
  if (iCab < 0) throw new Error('Não achei as colunas "Cliente/Fornecedor" e "Total" no arquivo.');
  const cab = aoa[iCab].map((c) => sem(c));
  const col = (re) => cab.findIndex((c) => re.test(c));
  const cCli = col(/CLIENTE/), cTot = col(/^TOTAL$/), cEm = col(/EMISSAO/), cOp = col(/OPERACAO \(NOME\)/), cSt = col(/^STATUS$/), cSi = col(/^SITUACAO$/), cUs = col(/USUARIO/);
  const out = []; out.rodape = null; out.fora = 0;
  for (const r of aoa.slice(iCab + 1)) {
    const nome = sem(r?.[cCli]);
    if (!nome) { const v = valor(r?.[cTot]); if (v) out.rodape = v; continue; } // rodape com o total do arquivo
    if ((cSt >= 0 && /CANCEL/.test(sem(r[cSt]))) || (cSi >= 0 && /CANCEL/.test(sem(r[cSi])))) { out.fora = Math.round((out.fora + valor(r[cTot])) * 100) / 100; continue; }
    const op = cOp >= 0 ? sem(r[cOp]) : '';
    if (op && !/FUNCIONARIO|CONSUMO/.test(op) && !/CONSUMO/.test(nome)) { out.fora = Math.round((out.fora + valor(r[cTot])) * 100) / 100; continue; }
    out.push({ nome, total: valor(r[cTot]), data: cEm >= 0 ? dataBR(r[cEm]) : '', loja: cUs >= 0 ? sem(r[cUs]) : '' });
  }
  return out;
}

/** Junta por nome do cliente: [{nome, qtd, total}] + periodo (primeira e ultima data) e total geral. */
export function agrupar(linhas) {
  const m = new Map();
  for (const l of linhas) { const g = m.get(l.nome) || { nome: l.nome, qtd: 0, total: 0 }; g.qtd++; g.total = Math.round((g.total + l.total) * 100) / 100; m.set(l.nome, g); }
  const datas = linhas.map((l) => l.data).filter(Boolean).sort();
  const grupos = [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  const total = Math.round(grupos.reduce((a, g) => a + g.total, 0) * 100) / 100;
  // confere com o rodape do arquivo (o que ficou de fora: canceladas ou outra operacao)
  return { grupos, de: datas[0] || '', ate: datas[datas.length - 1] || '', total, rodape: linhas.rodape ?? null, fora: linhas.fora || 0, confere: linhas.rodape == null || Math.abs(linhas.rodape - total - (linhas.fora || 0)) < 0.005 || Math.abs(linhas.rodape - total) < 0.005 };
}

/** "IGOR MANIPULADOR LOJA CONSUMO" -> "IGOR MANIPULADOR" (tira as palavras do sistema da loja). */
export const nomeLimpo = (n) => sem(n).replace(/\b(LOJA|CONSUMO|FUNCIONARIOS?)\b/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Sugere o destino de cada nome do arquivo. destinos = [{tipo:'emp'|'nf', id, nome}]. mapa = escolhas salvas antes.
 * Devolve {tipo, id} ou null (ambiguo/nao achou: o Marcelo escolhe e fica salvo para os proximos meses).
 */
export function sugerir(nomeArq, destinos, mapa = {}) {
  const salvo = mapa[nomeArq];
  if (salvo && (salvo.tipo === 'ignorar' || destinos.some((d) => d.tipo === salvo.tipo && d.id === salvo.id))) return salvo;
  const pal = nomeLimpo(nomeArq).split(' ').filter(Boolean);
  if (!pal.length) return null;
  const toks = (d) => sem(d.nome).split(' ');
  let cand = destinos.filter((d) => toks(d)[0] === pal[0]);
  if (cand.length > 1 && pal.length > 1) {
    let c2 = cand.filter((d) => pal.slice(1).some((p) => toks(d).includes(p))); // sobrenome/inicial
    if (!c2.length) c2 = cand.filter((d) => d.tipo === 'emp' && pal.slice(1).some((p) => p.length >= 5 && sem(d.funcao).startsWith(p.slice(0, 5)))); // "MANIPULADOR" -> funcao
    if (c2.length) cand = c2;
  }
  return cand.length === 1 ? { tipo: cand[0].tipo, id: cand[0].id } : null;
}

/** Soma por destino (dois nomes do arquivo podem ir para a mesma pessoa). escolhas = {nomeArq: {tipo,id}}. */
export function somarPorDestino(grupos, escolhas) {
  const emp = {}, nf = {}; let ignorado = 0;
  for (const g of grupos) {
    const e = escolhas[g.nome];
    if (!e || e.tipo === 'ignorar') { ignorado = Math.round((ignorado + g.total) * 100) / 100; continue; }
    const alvo = e.tipo === 'nf' ? nf : emp; alvo[e.id] = Math.round(((alvo[e.id] || 0) + g.total) * 100) / 100;
  }
  const soma = (o) => Math.round(Object.values(o).reduce((a, b) => a + b, 0) * 100) / 100;
  return { emp, nf, ignorado, totalEmp: soma(emp), totalNf: soma(nf) };
}

/** Le o arquivo no navegador com o SheetJS (vendor, carregado so quando precisa). */
export async function lerArquivo(file) {
  if (!window.XLSX) await new Promise((ok, erro) => { const s = document.createElement('script'); s.src = 'vendor/sheetjs/xlsx.full.min.js'; s.onload = ok; s.onerror = () => erro(new Error('Não consegui abrir o leitor de planilhas.')); document.head.appendChild(s); });
  const buf = await file.arrayBuffer();
  const wb = window.XLSX.read(buf, { type: 'array', raw: false, cellDates: false });
  const sh = wb.Sheets[wb.SheetNames[0]];
  return window.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true, defval: '' }); // raw: numero vem como numero (1234.56), sem formatacao
}
