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
export function montarFolha({ m, dias, carga, sigla, mk, loja = '', nomeCurto = (s) => s, rotulo = () => '' }) {
  const lojas = Object.keys(m.unidades).filter((u) => !loja || u === loja);
  const cel = (p, d) => {
    const un = m.unidades[p.unidade]; const w = C.weekday(d);
    const aus = m.unavailable(p.id, d);
    if (aus === 'antes da 5x2') return { t: '', k: 'pre' };
    if (aus && !String(aus).startsWith('feriado')) return { t: /f[eé]rias/i.test(aus) ? 'Fé' : 'Af', k: 'af' };
    if (C.fechadoEm(un, d)) return { t: 'Fe', k: 'fe' };
    if (!(un.abre || []).includes(w)) return { t: '', k: 'fc' };
    if ((m.folgas[p.id] || []).includes(d)) return { t: 'F', k: 'f' };
    const vai = (m.cobre[p.id] || {})[d];
    if (vai && vai !== p.unidade && m.unidades[vai]) return { t: sigla(m.unidades[vai].nome), k: 'cob' };
    return { t: '', k: 't' };
  };
  const horario = (p) => {
    const cg = carga?.[p.id]; if (!cg) return '';
    const fixa = Object.entries(cg.dias || {}).find(([d, t]) => d.slice(0, 7) === mk && [2, 3, 4, 5].includes(C.weekday(d)) && !t.diferente && !t.manual && t.ini);
    const base = fixa ? `${fixa[1].ini}–${fixa[1].fim}` : '';
    const dif = Object.entries(cg.dias || {}).filter(([d, t]) => d.slice(0, 7) === mk && (t.diferente || t.manual) && t.ini)
      .map(([d, t]) => `${d.slice(8)}/${d.slice(5, 7)} ${t.ini}`);
    return [base && `Ter–Sex ${base}`, dif.length && `entra mais cedo: ${dif.join(' · ')}`].filter(Boolean).join(' · ');
  };
  const grupos = lojas.map((u) => {
    const da = m.pessoas.filter((p) => p.unidade === u).sort((a, b) => a.nome.localeCompare(b.nome));
    const vem = loja ? m.pessoas.filter((p) => p.unidade !== u && dias.some((d) => (m.cobre[p.id] || {})[d] === u)) : [];
    return {
      loja: m.unidades[u].nome,
      pessoas: da.map((p) => ({ nome: nomeCurto(p.nome), funcao: rotulo(p, m), horario: horario(p), cel: dias.map((d) => cel(p, d)) })),
      vem: vem.map((p) => ({ nome: nomeCurto(p.nome), de: m.unidades[p.unidade].nome, cel: dias.map((d) => ((m.cobre[p.id] || {})[d] === u ? { t: 'vem', k: 'cob' } : { t: '', k: 't' })) })),
    };
  });
  const un0 = Object.values(m.unidades)[0] || {}; const h = (un0.horario && Object.keys(un0.horario).length ? un0.horario : null) || {};
  const hTxt = (w) => (h[w] && h[w][0] && h[w][1] ? `${h[w][0]}–${h[w][1]}` : '');
  return {
    titulo: `Escala ${C.monthLabel(mk)}${loja ? ` · ${m.unidades[loja].nome}` : ''}`,
    sub: ['Rei do Gado', hTxt(2) && `Ter a Sáb ${hTxt(2)}`, hTxt(0) && `Dom ${hTxt(0)}`, 'segunda fechada'].filter(Boolean).join(' · '),
    dias: dias.map((d) => ({ d, dia: d.slice(8), sem: DS[C.weekday(d)], om: d.slice(0, 7) !== mk, dom: C.weekday(d) === 0, seg: C.weekday(d) === 1 })),
    grupos,
    legenda: 'F folga · sigla = vai cobrir essa loja · Fe feriado (loja fechada) · Fé férias · em branco = trabalha na loja dele',
    siglas: Object.values(m.unidades).map((x) => `${sigla(x.nome)} = ${x.nome}`).join(' · '),
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** HTML da folha (pre-visualizacao e impressao). */
export function htmlFolha(f) {
  const th = f.dias.map((x) => `<th class="${x.dom ? 'dom' : ''} ${x.seg ? 'seg' : ''} ${x.om ? 'om' : ''}"><small>${x.sem}</small>${x.dia}</th>`).join('');
  const linha = (p, extra = '') => `<tr><td class="fl-nm"><b>${esc(p.nome)}</b> <small>${esc(p.funcao || extra)}</small>${p.horario ? `<div class="fl-h">${esc(p.horario)}</div>` : ''}</td>${p.cel.map((c, i) => `<td class="fl-${c.k} ${f.dias[i].dom ? 'dom' : ''} ${f.dias[i].seg ? 'seg' : ''}">${esc(c.t)}</td>`).join('')}</tr>`;
  const grupos = f.grupos.map((g) => `<tr class="fl-loja"><td colspan="${f.dias.length + 1}">${esc(g.loja)}</td></tr>${g.pessoas.map((p) => linha(p)).join('')}${g.vem.length ? `<tr class="fl-vem"><td colspan="${f.dias.length + 1}">Vem cobrir de outra loja</td></tr>${g.vem.map((p) => linha(p, `de ${p.de}`)).join('')}` : ''}`).join('');
  return `<div class="folha"><div class="fl-top"><h2>${esc(f.titulo)}</h2><span>${esc(f.sub)}</span></div>
    <table class="fl-grid"><thead><tr><th class="fl-nm"></th>${th}</tr></thead><tbody>${grupos}</tbody></table>
    <p class="fl-leg">${esc(f.legenda)}<br>${esc(f.siglas)}</p></div>`;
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
  const H = topo + 34 + linhas.reduce((a, l) => a + alt(l), 0) + 60;
  const cv = document.createElement('canvas'); cv.width = W * escala; cv.height = H * escala;
  const g = cv.getContext('2d'); g.scale(escala, escala);
  const css = getComputedStyle(document.documentElement);
  const cor = (v, d) => (css.getPropertyValue(v) || '').trim() || d;
  const ink = cor('--ink', 'black'), muted = cor('--muted', 'gray'), linhaC = cor('--line', 'lightgray');
  const verm = cor('--red', 'firebrick'), vermBg = cor('--erro-bg', 'mistyrose'), azul = cor('--blue', 'royalblue'), azulBg = cor('--info-bg', 'aliceblue');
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
    g.fillStyle = ink; g.font = 'bold 13px system-ui, sans-serif'; g.fillText(x.dia, cx + celW / 2, y + 25);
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
    if (l.p.horario) { g.fillStyle = muted; g.font = '11px system-ui, sans-serif'; g.fillText(l.p.horario.slice(0, 48), pad, y + 33); }
    l.p.cel.forEach((c, i) => {
      const cx = pad + nomeW + i * celW;
      const bg = c.k === 'f' ? vermBg : c.k === 'cob' ? azulBg : c.k === 'af' || c.k === 'fe' ? cinza : c.k === 'fc' || c.k === 'pre' ? cinza : f.dias[i].dom ? amarBg : null;
      if (bg) { g.fillStyle = bg; g.fillRect(cx + 1, y + 1, celW - 2, h - 2); }
      if (c.t) {
        g.fillStyle = c.k === 'f' ? verm : c.k === 'cob' ? azul : muted; g.textAlign = 'center';
        g.font = `bold ${c.t.length > 2 ? 10 : 13}px system-ui, sans-serif`; g.fillText(c.t, cx + celW / 2, y + h / 2); g.textAlign = 'left';
      }
    });
    y += h;
  }
  g.fillStyle = muted; g.font = '12px system-ui, sans-serif';
  g.fillText(f.legenda, pad, y + 20); g.fillText(f.siglas, pad, y + 40);
  return cv;
}
