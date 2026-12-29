// v1.41 (Marcelo 15/12): "folha da equipe" — a escala do mês numa página só (A4 deitada), por loja ou todas,
// para imprimir ou mandar no WhatsApp como imagem. Cada pessoa vê os dias dela: F folga, sigla da loja quando vai
// cobrir outra loja, Fe feriado, Fé férias, e o horário (com os dias de entrar mais cedo).
import * as C from '../calc.js';

const DS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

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
    if ((m.folgas[p.id] || []).includes(d)) { const vc = (m.cobre[p.id] || {})[d]; if (m.compradas?.has?.(`${p.id}|${d}`)) return vc && vc !== p.unidade && m.unidades[vc] ? { t: sigla(m.unidades[vc].nome), k: 'cob' } : { t: 'FC', k: 'comp' }; return { t: 'F', k: 'f' }; } // v1.46: folga comprada (trabalha)
    const vai = (m.cobre[p.id] || {})[d];
    if (vai && vai !== p.unidade && m.unidades[vai]) return { t: sigla(m.unidades[vai].nome), k: 'cob' };
    return { t: '', k: 't' };
  };
  const horario = (p) => {
    const cg = carga?.[p.id]; if (!cg) return '';
    const fixa = Object.entries(cg.dias || {}).find(([d, t]) => d.slice(0, 7) === mk && [2, 3, 4, 5].includes(C.weekday(d)) && !t.diferente && !t.manual && t.ini);
    const base = fixa ? `${fixa[1].ini}–${fixa[1].fim}` : '';
    const dif = Object.entries(cg.dias || {}).filter(([d, t]) => d.slice(0, 7) === mk && (t.diferente || t.manual) && t.ini)
      .map(([d, t]) => `${d.slice(8)}/${d.slice(5, 7)} ${t.ini}–${t.fim}`);
    return [base && `Ter–Sex ${base}`, dif.length && `dias diferentes: ${dif.join(' · ')}`].filter(Boolean).join(' · ');
  };
  const grupos = lojas.map((u) => {
    const da = m.pessoas.filter((p) => p.unidade === u).sort((a, b) => a.nome.localeCompare(b.nome));
    const vem = loja ? m.pessoas.filter((p) => p.unidade !== u && dias.some((d) => (m.cobre[p.id] || {})[d] === u)) : [];
    return {
      loja: m.unidades[u].nome,
      pessoas: da.map((p) => ({ nome: nomeCurto(p.nome), funcao: p.extra ? `${rotulo(p, m)} · extra`.replace(/^ · /, '') : rotulo(p, m), horario: horario(p), cel: dias.map((d) => cel(p, d)) })),
      vem: vem.map((p) => ({ nome: nomeCurto(p.nome), de: m.unidades[p.unidade].nome, cel: dias.map((d) => ((m.cobre[p.id] || {})[d] === u ? { t: 'vem', k: 'cob' } : { t: '', k: 't' })) })),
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
    legenda: 'F folga · FC folga comprada (trabalha) · sigla = vai cobrir essa loja · Fe feriado (loja fechada) · Fé férias · Af atestado/afastado · * dia especial · em branco = trabalha na loja dele',
    siglas: Object.values(m.unidades).map((x) => `${sigla(x.nome)} = ${x.nome}`).join(' · '),
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** HTML da folha (pre-visualizacao e impressao). */
export function htmlFolha(f) {
  const th = f.dias.map((x) => `<th class="${x.dom ? 'dom' : ''} ${x.seg ? 'seg' : ''} ${x.om ? 'om' : ''} ${x.esp ? 'esp' : ''}"><small>${x.sem}</small>${x.dia}${x.esp ? '*' : ''}</th>`).join('');
  const linha = (p, extra = '') => `<tr><td class="fl-nm"><b>${esc(p.nome)}</b> <small>${esc(p.funcao || extra)}</small>${p.horario ? `<div class="fl-h">${esc(p.horario)}</div>` : ''}</td>${p.cel.map((c, i) => `<td class="fl-${c.k} ${f.dias[i].dom ? 'dom' : ''} ${f.dias[i].seg ? 'seg' : ''}">${esc(c.t)}</td>`).join('')}</tr>`;
  const grupos = f.grupos.map((g) => `<tr class="fl-loja"><td colspan="${f.dias.length + 1}">${esc(g.loja)}</td></tr>${g.pessoas.map((p) => linha(p)).join('')}${g.vem.length ? `<tr class="fl-vem"><td colspan="${f.dias.length + 1}">Vem cobrir de outra loja</td></tr>${g.vem.map((p) => linha(p, `de ${p.de}`)).join('')}` : ''}`).join('');
  return `<div class="folha"><div class="fl-top"><h2>${esc(f.titulo)}</h2><span>${esc(f.sub)}</span></div>
    <table class="fl-grid"><thead><tr><th class="fl-nm"></th>${th}</tr></thead><tbody>${grupos}</tbody></table>
    <p class="fl-leg">${f.especiais ? `<b>${esc(f.especiais)}</b><br>` : ''}${esc(f.legenda)}<br>${esc(f.siglas)}</p></div>`;
}

/** Desenha a folha num canvas (imagem para o WhatsApp). Sem bibliotecas: tudo com a API do canvas. */
export function desenharFolha(f, { escala = 2 } = {}) {
  const nomeW = 230, celW = 30, linhaH = 30, linhaH2 = 44, topo = 78, pad = 16;
  const linhas = [];
  for (const g of f.grupos) {
    linhas.push({ tipo: 'loja', txt: g.loja });
    for (const p of g.pessoas) linhas.push({ tipo: 'p', p });
    if (g.vem.length) { linhas.push({ tipo: 'vem', txt: 'Vem cobrir de outra loja' }); for (const p of g.vem) linhas.push({ tipo: 'p', p, de: p.de }); }
  }
  const alt = (l) => (l.tipo === 'p' ? (l.p.horario ? linhaH2 : linhaH) : 26);
  const W = pad * 2 + nomeW + celW * f.dias.length;
  // rodape quebrado pela largura (dezembro tem poucas colunas e a legenda e comprida)
  const med = document.createElement('canvas').getContext('2d');
  const quebra = (txt, font) => { med.font = font; const out = []; let cur = ''; for (const w of String(txt).split(' ')) { const t = cur ? cur + ' ' + w : w; if (med.measureText(t).width > W - pad * 2 && cur) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); return out; };
  const rod = [...(f.especiais ? quebra(f.especiais, 'bold 12px system-ui, sans-serif').map((t) => ({ t, esp: true })) : []), ...quebra(f.legenda, '12px system-ui, sans-serif').map((t) => ({ t })), ...quebra(f.siglas, '12px system-ui, sans-serif').map((t) => ({ t }))];
  const H = topo + 34 + linhas.reduce((a, l) => a + alt(l), 0) + 20 + rod.length * 20;
  const cv = document.createElement('canvas'); cv.width = W * escala; cv.height = H * escala;
  const g = cv.getContext('2d'); g.scale(escala, escala);
  const css = getComputedStyle(document.documentElement);
  const cor = (v, d) => (css.getPropertyValue(v) || '').trim() || d;
  const ink = cor('--ink', 'black'), muted = cor('--muted', 'gray'), linhaC = cor('--line', 'lightgray');
  const verm = cor('--red', 'firebrick'), vermBg = cor('--erro-bg', 'mistyrose'), azul = cor('--blue', 'royalblue'), azulBg = cor('--info-bg', 'aliceblue'), teal = cor('--indigo', 'indigo'), tealBg = cor('--indigo-bg', 'lavender');
  const amarBg = cor('--aviso-claro', 'lemonchiffon'), cinza = cor('--soft2', 'whitesmoke');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = ink; g.font = 'bold 22px system-ui, -apple-system, Segoe UI, sans-serif'; g.textBaseline = 'middle';
  g.fillText(f.titulo, pad, 28);
  g.fillStyle = muted; g.font = '14px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillText(f.sub, pad, 54);
  let y = topo;
  // cabecalho dos dias
  f.dias.forEach((x, i) => {
    const cx = pad + nomeW + i * celW;
    if (x.dom) { g.fillStyle = amarBg; g.fillRect(cx, y, celW, 34); }
    if (x.om) { g.fillStyle = azulBg; g.fillRect(cx, y, celW, 34); }
    g.fillStyle = muted; g.textAlign = 'center'; g.font = '11px system-ui, sans-serif'; g.fillText(x.sem, cx + celW / 2, y + 10);
    g.fillStyle = x.esp ? verm : ink; g.font = 'bold 13px system-ui, sans-serif'; g.fillText(x.dia + (x.esp ? '*' : ''), cx + celW / 2, y + 25);
  });
  g.textAlign = 'left'; y += 34;
  for (const l of linhas) {
    const h = alt(l);
    if (l.tipo !== 'p') {
      g.fillStyle = l.tipo === 'loja' ? ink : azul; g.font = `bold ${l.tipo === 'loja' ? 15 : 12}px system-ui, sans-serif`;
      g.fillText(l.txt, pad, y + h / 2 + 2); y += h; continue;
    }
    g.strokeStyle = linhaC; g.beginPath(); g.moveTo(pad, y); g.lineTo(W - pad, y); g.stroke();
    g.fillStyle = l.de ? azul : ink; g.font = 'bold 14px system-ui, sans-serif'; g.fillText(l.p.nome, pad, y + 15);
    g.fillStyle = muted; g.font = '11px system-ui, sans-serif';
    g.fillText(l.de ? `de ${l.de}` : (l.p.funcao || ''), pad + 8 + g.measureText(l.p.nome).width * 1.15, y + 15);
    if (l.p.horario) { g.fillStyle = muted; g.font = '11px system-ui, sans-serif'; let t = l.p.horario; while (t.length > 4 && g.measureText(t).width > nomeW - 6) t = t.slice(0, -2); g.fillText(t === l.p.horario ? t : t.trimEnd() + '…', pad, y + 33); }
    l.p.cel.forEach((c, i) => {
      const cx = pad + nomeW + i * celW;
      const bg = c.k === 'f' ? vermBg : c.k === 'comp' ? tealBg : c.k === 'cob' ? azulBg : c.k === 'af' || c.k === 'fe' ? cinza : c.k === 'fc' || c.k === 'pre' ? cinza : f.dias[i].dom ? amarBg : null;
      if (bg) { g.fillStyle = bg; g.fillRect(cx + 1, y + 1, celW - 2, h - 2); }
      if (c.t) {
        g.fillStyle = c.k === 'f' ? verm : c.k === 'comp' ? teal : c.k === 'cob' ? azul : muted; g.textAlign = 'center';
        g.font = `bold ${c.t.length > 2 ? 10 : 13}px system-ui, sans-serif`; g.fillText(c.t, cx + celW / 2, y + h / 2); g.textAlign = 'left';
      }
    });
    y += h;
  }
  rod.forEach((r, i) => { g.fillStyle = r.esp ? verm : muted; g.font = `${r.esp ? 'bold ' : ''}12px system-ui, sans-serif`; g.fillText(r.t, pad, y + 20 + i * 20); });
  return cv;
}
