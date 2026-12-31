// v1.41 (Marcelo 15/12): "folha da equipe" — a escala do mês numa página só (A4 deitada), por loja ou todas,
// para imprimir ou mandar no WhatsApp como imagem. Cada pessoa vê os dias dela: F folga, sigla da loja quando vai
// cobrir outra loja, Fe feriado, Fé férias, e o horário (com os dias de entrar mais cedo).
import * as C from '../calc.js';

const DS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** v1.50 (Marcelo 30/12): cor de cada loja — Bin amarelo (Bingen), Cor verde (Correas), Corn azul (Coronel). */
export function ljDe(nome) {
  const n = String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return n.includes('bingen') ? 'lj-bin' : n.includes('correas') ? 'lj-cor' : n.includes('coronel') ? 'lj-corn' : '';
}

/**
 * Monta os dados da folha. loja = id da loja ou '' (todas).
 * m: modelo da escala; dias: datas (mes + espelho da semana que vira); carga: horario unico por pessoa (ou null);
 * sigla(nomeLoja): sigla curta; mk: 'AAAA-MM'.
 */
export function montarFolha({ m, dias, carga, sigla, mk, loja = '', nomeCurto = (s) => s, rotulo = () => '', versao = '' }) {
  const lojas = Object.keys(m.unidades).filter((u) => !loja || u === loja);
  const cel = (p, d) => {
    const un = m.unidades[p.unidade]; const w = C.weekday(d);
    const aus = m.unavailable(p.id, d);
    if (aus === 'antes da 5x2') return { t: '', k: 'pre' };
    if (aus && !String(aus).startsWith('feriado')) return { t: /f[eé]rias/i.test(aus) ? 'Fé' : 'Af', k: 'af' };
    if (C.fechadoEm(un, d)) return { t: 'Fe', k: 'fe' };
    if (!C.abreEm(un, d)) return { t: '', k: 'fc' }; void w; // abertura extra conta como aberta
    if ((m.folgas[p.id] || []).includes(d)) { const vc = (m.cobre[p.id] || {})[d]; if (m.compradas?.has?.(`${p.id}|${d}`)) return vc && vc !== p.unidade && m.unidades[vc] ? { t: sigla(m.unidades[vc].nome), k: 'cob', lj: ljDe(m.unidades[vc].nome) } : { t: 'FC', k: 'comp' }; return { t: 'F', k: 'f' }; } // v1.46: folga comprada (trabalha)
    const vai = (m.cobre[p.id] || {})[d];
    if (vai && vai !== p.unidade && m.unidades[vai]) return { t: sigla(m.unidades[vai].nome), k: 'cob', lj: ljDe(m.unidades[vai].nome), dif: difDe(p, d) };
    return { t: '', k: 't', dif: difDe(p, d) };
  };
  // v1.50: na linha so o horario de sempre; dia com horario diferente ganha um ponto na celula e vai para a lista embaixo
  const difDe = (p, d) => { const t = carga?.[p.id]?.dias?.[d]; return !!(t && (t.diferente || t.manual) && t.ini && d.slice(0, 7) === mk); };
  const NOMEW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const trabalha = (p, d) => !(m.folgas[p.id] || []).includes(d) || m.compradas?.has?.(`${p.id}|${d}`);
  const horario = (p) => {
    const cg = carga?.[p.id]; if (!cg) return '';
    const ok = Object.entries(cg.dias || {}).filter(([d, t]) => d.slice(0, 7) === mk && !t.diferente && !t.manual && t.ini && trabalha(p, d)).sort(([a], [b]) => a.localeCompare(b));
    if (p.extra) { // v1.50: extra mostra os dias que vem — dia da semana que repete e os dias avulsos
      const porDow = {}; for (const [d, t] of ok) (porDow[C.weekday(d)] = porDow[C.weekday(d)] || []).push([d, t]);
      const rep = Object.entries(porDow).filter(([, l]) => l.length > 1).map(([w, l]) => `${NOMEW[w]} ${l[0][1].ini}–${l[0][1].fim}`);
      const avulsos = Object.values(porDow).filter((l) => l.length === 1).map(([[d]]) => `${NOMEW[C.weekday(d)]} ${d.slice(8)}/${d.slice(5, 7)}`);
      return [...rep, ...avulsos].join(' · ');
    }
    const fixa = ok.find(([d]) => [2, 3, 4, 5].includes(C.weekday(d)));
    if (fixa) return `Ter–Sex ${fixa[1].ini}–${fixa[1].fim}`;
    const outro = ok[0]; return outro ? `${NOMEW[C.weekday(outro[0])]} ${outro[1].ini}–${outro[1].fim}` : ''; // extra que so vem no sabado
  };
  const difs = (p) => Object.entries(carga?.[p.id]?.dias || {}).filter(([d, t]) => d.slice(0, 7) === mk && (t.diferente || t.manual) && t.ini).sort(([a], [b]) => a.localeCompare(b))
    .map(([d, t]) => { const vai = (m.cobre[p.id] || {})[d]; return `${d.slice(8)}/${d.slice(5, 7)} ${t.ini}–${t.fim}${vai && vai !== p.unidade && m.unidades[vai] ? ` em ${sigla(m.unidades[vai].nome)}` : ''}`; });
  const grupos = lojas.map((u) => {
    const da = m.pessoas.filter((p) => p.unidade === u).sort((a, b) => a.nome.localeCompare(b.nome));
    const vem = loja ? m.pessoas.filter((p) => p.unidade !== u && dias.some((d) => (m.cobre[p.id] || {})[d] === u)) : [];
    return {
      loja: m.unidades[u].nome, lj: ljDe(m.unidades[u].nome), sigla: sigla(m.unidades[u].nome),
      difs: da.map((p) => ({ nome: nomeCurto(p.nome), dias: difs(p) })).filter((x) => x.dias.length),
      pessoas: da.map((p) => ({ nome: nomeCurto(p.nome), funcao: p.extra ? `${rotulo(p, m)} · extra`.replace(/^ · /, '') : rotulo(p, m), horario: horario(p), cel: dias.map((d) => cel(p, d)) })),
      vem: vem.map((p) => ({ nome: nomeCurto(p.nome), de: m.unidades[p.unidade].nome, cel: dias.map((d) => (C.fechadoEm(m.unidades[u], d) ? { t: 'Fe', k: 'fe' } : (m.cobre[p.id] || {})[d] === u && !m.unavailable(p.id, d) ? { t: sigla(m.unidades[u].nome), k: 'cob', lj: ljDe(m.unidades[u].nome) } : { t: '', k: 't' })) })),
    };
  });
  const un0 = (loja ? m.unidades[loja] : Object.values(m.unidades)[0]) || {}; const h = un0.horario || {};
  const hTxt = (w) => (h[w] && h[w][0] && h[w][1] ? `${h[w][0]}–${h[w][1]}` : '');
  // horario por dia da semana de verdade, juntando dias seguidos com o mesmo horario (ex.: Ter a Sex 9:30–19:00 · Sáb 9:00–19:30)
  const NOME = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const blocos = []; for (const w of [2, 3, 4, 5, 6, 0]) { const t = hTxt(w); if (!t || !(un0.abre || []).includes(w)) continue; const b = blocos[blocos.length - 1]; if (b && b.t === t && b.fim === (w === 0 ? 6 : w - 1)) b.fim = w; else blocos.push({ ini: w, fim: w, t }); }
  const horLoja = blocos.map((b) => `${NOME[b.ini]}${b.fim !== b.ini ? ` a ${NOME[b.fim]}` : ''} ${b.t}`);
  // dias especiais do periodo (feriado, horario diferente, abertura extra), de qualquer loja da folha
  const esp = []; for (const d of dias) { const ls = lojas.map((u) => [m.unidades[u], (m.unidades[u].extras || {})[d]]).filter(([, e]) => e); if (!ls.length) continue;
    const [u1, e] = ls[0]; const hh = (C.unidadesNoDia({ x: u1 }, d).x?.horario || {})[C.weekday(d)];
    esp.push({ d, txt: `${d.slice(8)}/${d.slice(5, 7)} ${e.tipo === 'fechado' ? 'fechado' : hh && hh[0] ? `${hh[0]}–${hh[1]}` : 'aberto'}${e.obs ? ` (${e.obs})` : ''}${ls.length < lojas.length ? ` — ${ls.map(([x]) => x.nome).join(', ')}` : ''}` }); }
  const espSet = new Set(esp.map((x) => x.d));
  return {
    titulo: `Escala ${C.monthLabel(mk)}${loja ? ` · ${m.unidades[loja].nome}` : ''}${versao ? ` (${versao})` : ''}`,
    sub: ['Rei do Gado', ...horLoja, 'segunda fechada'].join(' · '),
    especiais: esp.length ? `Dias especiais: ${esp.map((x) => x.txt).join(' · ')}` : '',
    dias: dias.map((d) => ({ d, dia: d.slice(8), sem: DS[C.weekday(d)], om: d.slice(0, 7) !== mk, dom: C.weekday(d) === 0, seg: C.weekday(d) === 1, esp: espSet.has(d) })),
    grupos,
    legenda: 'F folga · FC folga comprada (trabalha) · sigla colorida = vai cobrir essa loja · • horário diferente nesse dia (veja a lista «Horário diferente») · Fe feriado (loja fechada) · Fé férias · Af atestado/afastado · * dia especial · em branco = trabalha na loja dele',
    siglas: Object.values(m.unidades).map((x) => `${sigla(x.nome)} = ${x.nome}`).join(' · '),
    lojasLeg: Object.values(m.unidades).map((x) => ({ sigla: sigla(x.nome), nome: x.nome, lj: ljDe(x.nome) })),
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** HTML da folha (pre-visualizacao e impressao). */
export function htmlFolha(f) {
  const cls = (x) => `${x.dom ? 'dom' : ''} ${x.seg ? 'fl-seg' : ''}`;
  const th = f.dias.map((x) => `<th class="${cls(x)} ${x.om ? 'om' : ''} ${x.esp ? 'esp' : ''}"><small>${x.sem}</small>${x.dia}${x.esp ? '*' : ''}</th>`).join('');
  const linha = (p, extra = '') => `<tr><td class="fl-nm"><b>${esc(p.nome)}</b> <small>${esc(p.funcao || extra)}</small>${p.horario ? `<div class="fl-h">${esc(p.horario)}</div>` : ''}</td>${p.cel.map((c, i) => `<td class="fl-${c.k} ${c.lj || ''} ${c.dif ? 'fl-dif' : ''} ${(c.t || '').length > 3 ? 'fl-4' : ''} ${cls(f.dias[i])}">${esc(c.t)}</td>`).join('')}</tr>`;
  const n = f.dias.length + 1;
  const grupos = f.grupos.map((g) => `<tbody class="fl-gr"><tr class="fl-loja ${g.lj}"><td colspan="${n}"><span class="fl-sg ${g.lj}">${esc(g.sigla)}</span> ${esc(g.loja)}</td></tr>${g.pessoas.map((p) => linha(p)).join('')}${g.vem.length ? `<tr class="fl-vem"><td colspan="${n}">Vem cobrir de outra loja</td></tr>${g.vem.map((p) => linha(p, `de ${p.de}`)).join('')}` : ''}</tbody>`).join('');
  const difs = f.grupos.flatMap((g) => g.difs.map((x) => `<li><b>${esc(x.nome)}</b> <span class="fl-sg ${g.lj}">${esc(g.sigla)}</span> ${esc(x.dias.join(' · '))}</li>`)).join('');
  const lojas = (f.lojasLeg || []).map((x) => `<span class="fl-sg ${x.lj}">${esc(x.sigla)}</span> ${esc(x.nome)}`).join(' &nbsp; ');
  return `<div class="folha"><div class="fl-top"><h2>${esc(f.titulo)}</h2><span>${esc(f.sub)}</span></div>
    <table class="fl-grid"><thead><tr><th class="fl-nm"></th>${th}</tr></thead>${grupos}</table>
    ${difs ? `<div class="fl-difs"><b>• Horário diferente</b><ul>${difs}</ul></div>` : ''}
    <p class="fl-leg">${f.especiais ? `<b>${esc(f.especiais)}</b><br>` : ''}${lojas}<br>${esc(f.legenda)}</p></div>`;
}

/** Desenha a folha num canvas (imagem para o WhatsApp). Sem bibliotecas: tudo com a API do canvas.
 * v1.50 (Marcelo 30/12): lojas separadas por faixa colorida, semanas separadas por linha, cobertura na cor da loja,
 * horario diferente com ponto na celula e lista embaixo. */
export function desenharFolha(f, { escala = 2 } = {}) {
  const nomeW = 190, celW = 30, linhaH = 30, linhaH2 = 42, topo = 78, pad = 16, faixaH = 30, vaoH = 10;
  const linhas = [];
  for (const g of f.grupos) {
    linhas.push({ tipo: 'loja', txt: g.loja, g });
    for (const p of g.pessoas) linhas.push({ tipo: 'p', p });
    if (g.vem.length) { linhas.push({ tipo: 'vem', txt: 'Vem cobrir de outra loja' }); for (const p of g.vem) linhas.push({ tipo: 'p', p, de: p.de }); }
    linhas.push({ tipo: 'vao' });
  }
  const medN = document.createElement('canvas').getContext('2d');
  for (const l of linhas) if (l.tipo === 'p') { medN.font = 'bold 14px system-ui, sans-serif'; const nw = medN.measureText(l.p.nome).width; medN.font = '11px system-ui, sans-serif';
    const fu0 = l.de ? `de ${l.de}` : (l.p.funcao || ''); const cabe = medN.measureText(fu0).width <= nomeW - nw - 18;
    l.linha2 = cabe ? l.p.horario || '' : [fu0, l.p.horario].filter(Boolean).join(' · ');
    if (l.linha2) { medN.font = '11px system-ui, sans-serif'; const pal = l.linha2.split(' '); const ls = ['']; for (const w of pal) { const t = ls[ls.length - 1] ? ls[ls.length - 1] + ' ' + w : w; if (medN.measureText(t).width > nomeW - 10 && ls[ls.length - 1]) ls.push(w); else ls[ls.length - 1] = t; } l.l2 = ls.slice(0, 2); } }
  const alt = (l) => (l.tipo === 'p' ? (l.l2?.length > 1 ? linhaH2 + 14 : l.linha2 ? linhaH2 : linhaH) : l.tipo === 'loja' ? faixaH : l.tipo === 'vao' ? vaoH : 22);
  const W = pad * 2 + nomeW + celW * f.dias.length;
  const med = document.createElement('canvas').getContext('2d');
  const quebra = (txt, font, larg = W - pad * 2) => { med.font = font; const out = []; let cur = ''; for (const w of String(txt).split(' ')) { const t = cur ? cur + ' ' + w : w; if (med.measureText(t).width > larg && cur) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); return out; };
  const F12 = '12px system-ui, sans-serif', F12b = 'bold 12px system-ui, sans-serif';
  const difs = f.grupos.flatMap((g) => g.difs.map((x) => ({ g, x })));
  const rod = [
    ...(f.especiais ? quebra(f.especiais, F12b).map((t) => ({ t, esp: true })) : []),
    { lojas: true },
    ...quebra(f.legenda, F12).map((t) => ({ t })),
  ];
  const difLinhas = difs.flatMap(({ g, x }) => quebra(x.dias.join(' · '), F12, W - pad * 2 - 230).map((t, i) => ({ t, g, nome: i ? '' : x.nome })));
  const H = topo + 34 + linhas.reduce((a, l) => a + alt(l), 0) + (difLinhas.length ? 28 + difLinhas.length * 20 : 0) + 14 + rod.length * 20;
  const cv = document.createElement('canvas'); cv.width = W * escala; cv.height = H * escala;
  const g = cv.getContext('2d'); g.scale(escala, escala);
  const css = getComputedStyle(document.documentElement);
  const cor = (v, d) => (css.getPropertyValue(v) || '').trim() || d;
  const ink = cor('--ink', 'black'), muted = cor('--muted', 'gray'), linhaC = cor('--line', 'lightgray'), linha2 = cor('--line2', 'silver');
  const verm = cor('--red', 'firebrick'), vermBg = cor('--erro-bg', 'mistyrose'), azul = cor('--blue', 'royalblue'), teal = cor('--indigo', 'indigo'), tealBg = cor('--indigo-bg', 'lavender');
  const amarBg = cor('--aviso-claro', 'lemonchiffon'), cinza = cor('--soft2', 'whitesmoke'), azulBg = cor('--info-claro', 'aliceblue');
  const LJ = { 'lj-bin': [cor('--loja-bin', 'gold'), cor('--loja-bin-claro', 'lightyellow')], 'lj-cor': [cor('--loja-cor', 'lightgreen'), cor('--loja-cor-claro', 'honeydew')], 'lj-corn': [cor('--loja-corn', 'lightblue'), cor('--loja-corn-claro', 'aliceblue')] };
  const ljForte = (lj) => (LJ[lj] || [cor('--info-bg', 'lightblue')])[0], ljClaro = (lj) => (LJ[lj] || [, cor('--soft2', 'whitesmoke')])[1];
  const chip = (x, y, txt, lj) => { g.font = 'bold 11px system-ui, sans-serif'; const w = g.measureText(txt).width + 10; g.fillStyle = ljForte(lj); g.beginPath(); g.roundRect ? g.roundRect(x, y - 9, w, 18, 4) : g.rect(x, y - 9, w, 18); g.fill(); g.fillStyle = ink; g.textAlign = 'left'; g.fillText(txt, x + 5, y + 1); return w; };
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = ink; g.font = 'bold 22px system-ui, -apple-system, Segoe UI, sans-serif'; g.textBaseline = 'middle';
  g.fillText(f.titulo, pad, 28);
  g.fillStyle = muted; g.font = '14px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillText(f.sub, pad, 54);
  let y = topo;
  const x0 = pad + nomeW;
  f.dias.forEach((x, i) => {
    const cx = x0 + i * celW;
    if (x.dom) { g.fillStyle = amarBg; g.fillRect(cx, y, celW, 34); }
    if (x.om) { g.fillStyle = azulBg; g.fillRect(cx, y, celW, 34); }
    g.fillStyle = muted; g.textAlign = 'center'; g.font = '11px system-ui, sans-serif'; g.fillText(x.sem, cx + celW / 2, y + 10);
    g.fillStyle = x.esp ? verm : ink; g.font = 'bold 13px system-ui, sans-serif'; g.fillText(x.dia + (x.esp ? '*' : ''), cx + celW / 2, y + 25);
  });
  g.textAlign = 'left'; y += 34;
  const yGrade = y;
  for (const l of linhas) {
    const h = alt(l);
    if (l.tipo === 'vao') { y += h; continue; }
    if (l.tipo === 'loja') { // faixa da loja na cor dela
      g.fillStyle = ljClaro(l.g.lj); g.fillRect(pad, y, W - pad * 2, h); g.fillStyle = ljForte(l.g.lj); g.fillRect(pad, y, 5, h);
      const w = chip(pad + 12, y + h / 2, l.g.sigla, l.g.lj);
      g.fillStyle = ink; g.font = 'bold 15px system-ui, sans-serif'; g.fillText(l.txt, pad + 20 + w, y + h / 2 + 1); y += h; continue;
    }
    if (l.tipo === 'vem') { g.fillStyle = azul; g.font = 'bold 12px system-ui, sans-serif'; g.fillText(l.txt, pad, y + h / 2 + 1); y += h; continue; }
    g.strokeStyle = linhaC; g.lineWidth = 1; g.beginPath(); g.moveTo(pad, y); g.lineTo(W - pad, y); g.stroke();
    g.fillStyle = l.de ? azul : ink; g.font = 'bold 14px system-ui, sans-serif'; g.fillText(l.p.nome, pad + 6, y + 15);
    const nw = g.measureText(l.p.nome).width;
    g.fillStyle = muted; g.font = '11px system-ui, sans-serif';
    const fu0 = l.de ? `de ${l.de}` : (l.p.funcao || ''); const cabe = g.measureText(fu0).width <= nomeW - nw - 18;
    if (cabe) g.fillText(fu0, pad + 12 + nw, y + 15);
    if (l.l2) { g.fillStyle = cabe ? ink : muted; g.font = '11px system-ui, sans-serif'; l.l2.forEach((t, k) => g.fillText(t, pad + 6, y + 32 + k * 14)); }
    l.p.cel.forEach((c, i) => {
      const cx = x0 + i * celW;
      const bg = c.k === 'f' ? vermBg : c.k === 'comp' ? tealBg : c.k === 'cob' ? ljForte(c.lj) : c.k === 'af' || c.k === 'fe' || c.k === 'fc' || c.k === 'pre' ? cinza : f.dias[i].dom ? amarBg : null;
      if (bg) { g.fillStyle = bg; g.fillRect(cx + 1, y + 1, celW - 2, h - 2); }
      if (c.t) {
        g.fillStyle = c.k === 'f' ? verm : c.k === 'comp' ? teal : c.k === 'cob' ? ink : muted; g.textAlign = 'center';
        g.font = `bold ${c.t.length > 3 ? 10 : c.t.length > 2 ? 11 : 13}px system-ui, sans-serif`; g.fillText(c.t, cx + celW / 2, y + h / 2 + 1); g.textAlign = 'left';
      }
      if (c.dif) { g.fillStyle = azul; g.beginPath(); g.arc(cx + celW - 5, y + 5, 2.5, 0, Math.PI * 2); g.fill(); }
    });
    y += h;
  }
  // semanas separadas: linha antes de cada segunda
  g.strokeStyle = linha2; g.lineWidth = 2;
  f.dias.forEach((x, i) => { if (x.seg && i) { const cx = x0 + i * celW; g.beginPath(); g.moveTo(cx, topo); g.lineTo(cx, y); g.stroke(); } });
  g.lineWidth = 1; void yGrade;
  y += 6;
  if (difLinhas.length) {
    g.fillStyle = ink; g.font = 'bold 13px system-ui, sans-serif'; g.fillText('• Horário diferente', pad, y + 12); y += 28;
    g.font = F12b; const xS = pad + 12 + Math.max(0, ...difLinhas.map((r) => g.measureText(r.nome).width)); const xT = xS + 50;
    for (const r of difLinhas) { if (r.nome) { g.fillStyle = ink; g.font = F12b; g.fillText(r.nome, pad, y); chip(xS, y, r.g.sigla, r.g.lj); } g.fillStyle = ink; g.font = F12; g.fillText(r.t, xT, y); y += 20; }
  }
  y += 8;
  for (const r of rod) {
    if (r.lojas) { let x = pad; for (const lj of f.lojasLeg || []) { x += chip(x, y, lj.sigla, lj.lj) + 6; g.fillStyle = ink; g.font = F12; g.fillText(lj.nome, x, y + 1); x += g.measureText(lj.nome).width + 18; } y += 20; continue; }
    g.fillStyle = r.esp ? verm : muted; g.font = r.esp ? F12b : F12; g.fillText(r.t, pad, y); y += 20;
  }
  return cv;
}
