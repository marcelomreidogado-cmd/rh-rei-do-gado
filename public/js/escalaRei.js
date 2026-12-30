// Escala 5x2 do Rei do Gado (v1.26) — regras aprovadas pelo Marcelo em 24/11/2026 (claude/ESCALA-5x2-REGRAS.md).
// Funcoes puras (sem tela, sem banco):
//  - gerarRei: folgas (segunda fechada + 1 folga de ter a sex; domingo a cada 3 semanas), folga FIXA de quem e fixo
//    da loja (sugerida pelo sistema, ajustavel), folga SOLTA de quem cobre outras lojas (gira para encaixar as
//    coberturas) e cobertura entre lojas com preferencia pela MESMA pessoa na mesma loja.
//  - horasCompensatoria: segue o horario da loja e fecha o MES na media de 42h por semana (42h x dias do mes / 7).
import * as C from './calc.js';

const UTEIS = [2, 3, 4, 5]; // a folga da semana cai de terca a sexta
const minimosDia = (u, dow) => { const o = {}; for (const [f, arr] of Object.entries((u && u.minimos) || {})) o[f] = (arr || [])[dow] || 0; return o; };
const somaMin = (u, dow) => Object.values(minimosDia(u, dow)).reduce((a, n) => a + n, 0);
export const ehVolante = (p) => p.podeCobrir !== false;

/** Dias de folga da semana possiveis para uma loja (abre, nao e dia sem folga, de terca a sexta). */
const candidatos = (un, semFolga) => UTEIS.filter((d) => (un.abre || []).includes(d) && !semFolga.includes(d));

/**
 * Gera a escala do mes.
 * pessoas: [{id, nome, unidade, funcao, funcoes, podeCobrir, folgaFixa?}] · unidades: {id: {abre, minimos, horario, extras}}
 * Retorna { folgas: {id: [datas]}, cobre: {id: {data: loja}}, abaixo: [{date, unidade, funcao, falta}], plano: {id: {grupoDomingo, fixa, volante}} }
 */
export function gerarRei({ weeks, pessoas, unidades, semFolga = [6], unavailable = () => '', todasFixas = false, inicio = '', decididas = null, gruposAntes = {}, domingosFixos = {}, aprendido = {}, ciclo = 3 }) {
  // v1.44 (Marcelo 16/12): ciclo do domingo — 3 = trabalha 2 e folga 1 (a cada 3 semanas, minimo da Lei 10.101); 4 = trabalha 3 e folga 1
  const N = ciclo === 4 ? 4 : 3, GS = [...Array(N).keys()];
  // v1.34.6: domingosFixos = {data: {id: 'folga'|'trabalha'}} — domingos ja decididos (escala de domingo antiga) que
  // valem mesmo fora do grupo; aprendido = {id: {loja: vezes}} — coberturas do mes anterior (a mesma pessoa cobre a
  // mesma loja de novo).
  // v1.29: decididas = {dias: [datas], folgas: {id: [datas]}} — dias da semana que vira o mes que JA estao na escala do
  // mes vizinho (nao mudam aqui; se a pessoa ja tem a folga da semana la, nao ganha outra). gruposAntes = {id: grupo do
  // domingo no mes vizinho}: a pessoa fica no mesmo grupo e o domingo a cada 3 semanas continua certo entre os meses.
  const decSet = new Set((decididas && decididas.dias) || []);
  // so vale para quem esta na escala do mes vizinho (quem entrou agora ganha a folga normal na semana da virada)
  const decP = (p, d) => decSet.has(d) && !!(decididas && decididas.folgas && decididas.folgas[p.id]);
  // v1.29: a folga da semana nao cai antes do inicio da 5x2 nem num feriado com a loja fechada (feriado nao e folga
  // semanal: a semana continua com as 2 folgas). Afastamento segue como antes.
  const indisp = (p, d) => !d || (inicio && d < inicio) || decP(p, d) || C.fechadoEm(unidades[p.unidade], d);
  // v1.30 (29/11, Marcelo): "folga fixa — quem escolhe sou eu". Folga FIXA so de quem tem o dia escolhido na Equipe
  // (qualquer pessoa, cobrindo outras lojas ou nao); quem nao tem dia escolhido fica com a folga que GIRA.
  // O sistema nao sugere mais dia fixo (todasFixas foi aposentado e e ignorado).
  void todasFixas;
  const fixoFolga = (p) => p.folgaFixa != null && p.folgaFixa !== '' && candidatos(unidades[p.unidade] || {}, semFolga).includes(Number(p.folgaFixa));
  const dias = weeks.flat();
  // v1.38.2 (14/12): so fica de fora do mes inteiro quem esta afastado o mes TODO. Antes bastava metade do mes — o Gustavo H.
  // (ferias de 11/01 a 30/01) ficava sem folga na semana de 04 a 10/01 e trabalhava 6 dias.
  const fora0 = new Set(pessoas.filter((p) => dias.every((d) => unavailable(p.id, d))).map((p) => p.id));
  const ativos = pessoas.filter((p) => !fora0.has(p.id) && unidades[p.unidade]);
  const rede = (dow, fora, d = null) => C.simulaDia({ pessoas, unidades: d ? C.unidadesNoDia(unidades, d) : unidades, dow, fora }).total;
  const ordem = [...ativos].sort((a, b) => a.unidade.localeCompare(b.unidade) || ehVolante(a) - ehVolante(b) || C.funcoesP(a).length - C.funcoesP(b).length || a.funcao.localeCompare(b.funcao) || a.nome.localeCompare(b.nome));
  const plano = {};

  // 1) grupo do domingo de folga (a cada 3 semanas): espalha cada loja/funcao pelos 3 grupos, com a rede coberta
  const grupos = GS.map(() => new Set(fora0));
  const vistos = {};
  for (const p of ordem) {
    const un = unidades[p.unidade];
    let g = null;
    if ((un.abre || []).includes(0) && !semFolga.includes(0) && GS.includes(gruposAntes[p.id])) {
      g = gruposAntes[p.id]; grupos[g].add(p.id);
    } else if ((un.abre || []).includes(0) && !semFolga.includes(0)) {
      const k = p.unidade + '|' + (C.funcoesP(p).length > 1 ? '*' : p.funcao); const i = vistos[k] = (vistos[k] ?? -1) + 1;
      const mesmo = (gi) => [...grupos[gi]].filter((id) => { const o = pessoas.find((x) => x.id === id); return o && o.unidade === p.unidade && o.funcao === p.funcao; }).length;
      // v1.28: espalha as FUNCOES pela rede (nao deixa 3 manipuladores folgando no mesmo domingo): conta quem, no
      // grupo, faz alguma funcao que a pessoa faz (hibrido conta nas duas), relativo a quantos fazem aquela funcao
      const capaz = (gi) => C.funcoesP(p).reduce((s, f) => { const tot = ativos.filter((o) => C.funcoesP(o).includes(f)).length || 1;
        return s + [...grupos[gi]].filter((id) => { const o = pessoas.find((x) => x.id === id); return o && !fora0.has(id) && C.funcoesP(o).includes(f); }).length / tot; }, 0);
      const nota = (gi) => rede(0, new Set([...grupos[gi], p.id])) * 1000 + capaz(gi) * 3000 + mesmo(gi) * 10 + grupos[gi].size + ((gi - i + 30) % N) * 0.01;
      g = [...GS].sort((a, b) => nota(a) - nota(b))[0];
      grupos[g].add(p.id);
    }
    plano[p.id] = { grupoDomingo: g, volante: !fixoFolga(p), fixa: null };
  }
  // v1.28: melhora os grupos trocando pessoas entre eles — rede coberta primeiro, depois as funcoes bem espalhadas
  // (quantos de cada funcao folgam juntos o mais perto possivel de 1/3 de quem faz aquela funcao)
  const funcs = [...new Set(ativos.flatMap((p) => C.funcoesP(p)))];
  const custoG = (set) => { const ids = [...set].filter((id) => !fora0.has(id));
    let bal = 0; for (const f of funcs) { const tot = ativos.filter((o) => C.funcoesP(o).includes(f)).length; const n = ids.filter((id) => C.funcoesP(pessoas.find((x) => x.id === id)).includes(f)).length; bal += (n - tot / N) ** 2; }
    const porLoja = {}; for (const id of ids) { const u = pessoas.find((x) => x.id === id).unidade; porLoja[u] = (porLoja[u] || 0) + 1; }
    const mesmaLoja = Object.values(porLoja).reduce((a, n) => a + n * n, 0); // a loja nao fica toda de folga junta
    return rede(0, set) * 1000 + bal * 100 + mesmaLoja * 30 + (ids.length - ativos.length / N) ** 2; };
  const comDom = ativos.filter((p) => plano[p.id]?.grupoDomingo != null && !GS.includes(gruposAntes[p.id])); // quem veio do mes vizinho nao troca
  for (let volta = 0, mudou = true; mudou && volta < 20; volta++) {
    mudou = false;
    for (const a of comDom) for (const b of comDom) {
      const ga = plano[a.id].grupoDomingo, gb = plano[b.id].grupoDomingo;
      if (ga === gb || a.id >= b.id) continue;
      const antes = custoG(grupos[ga]) + custoG(grupos[gb]);
      grupos[ga].delete(a.id); grupos[gb].delete(b.id); grupos[ga].add(b.id); grupos[gb].add(a.id);
      if (custoG(grupos[ga]) + custoG(grupos[gb]) < antes - 1e-9) { plano[a.id].grupoDomingo = gb; plano[b.id].grupoDomingo = ga; mudou = true; }
      else { grupos[ga].delete(b.id); grupos[gb].delete(a.id); grupos[ga].add(a.id); grupos[gb].add(b.id); }
    }
  }

  // 2) folga FIXA de quem e fixo da loja: a escolhida na Equipe; senao o sistema sugere o dia em que a rede fica
  // mais coberta (com as coberturas), espalhando a mesma loja/funcao por dias diferentes
  const fixaDia = {}; for (const d of UTEIS) fixaDia[d] = new Set(fora0);
  for (const p of ordem.filter(fixoFolga)) {
    const cands = candidatos(unidades[p.unidade], semFolga);
    if (!cands.length) continue;
    const d = Number(p.folgaFixa); // escolhida pelo Marcelo na Equipe
    fixaDia[d].add(p.id); plano[p.id].fixa = d;
  }

  // 3) semana a semana: domingo de folga (grupo), folga fixa e folga solta dos volantes (onde a rede fica coberta)
  const folgas = {}; for (const p of pessoas) folgas[p.id] = [];
  const anterior = {};
  weeks.forEach((week, w) => {
    const data = (dow) => week[(dow + 6) % 7];
    const foraSem = {}; for (let dow = 0; dow < 7; dow++) foraSem[dow] = new Set([...fora0, ...pessoas.filter((p) => unavailable(p.id, data(dow))).map((p) => p.id)]);
    const domOff = (p) => plano[p.id]?.grupoDomingo != null && (C.semanaCorrida(week[0]) + plano[p.id].grupoDomingo) % N === 0;
    const dele = {};
    // domingo de folga do grupo — se a loja estiver fechada nesse domingo (feriado), a folga vai para outro dia
    const domFolga = (p) => { const f = (domingosFixos[data(0)] || {})[p.id]; if (f === 'trabalha') return false; if (f === 'folga') return !indisp(p, data(0)); return domOff(p) && !indisp(p, data(0)); };
    const feito = new Set();
    for (const p of ativos) {
      dele[p.id] = [];
      // v1.38.2: semana com ferias/afastamento em parte: so ganha folga se ainda trabalharia mais de 5 dias (5x2)
      const afast = [2, 3, 4, 5, 6, 0].filter((dw) => C.ehAfastamento(unavailable(p.id, data(dw)))).length;
      if (afast && 6 - afast <= 5) { feito.add(p.id); continue; }
      // semana que vira o mes: a parte do mes vizinho ja esta decidida; se a folga da semana (fora a segunda) ja
      // caiu la, a pessoa nao ganha outra aqui
      const ja = ((decididas && decididas.folgas && decididas.folgas[p.id]) || []).filter((d) => week.includes(d) && decP(p, d));
      for (const d of ja) { folgas[p.id].push(d); foraSem[C.weekday(d)].add(p.id); }
      if (ja.some((d) => C.weekday(d) !== 1)) { feito.add(p.id); continue; }
      if (domFolga(p)) { dele[p.id].push(0); foraSem[0].add(p.id); continue; }
      if (fixoFolga(p) && plano[p.id].fixa != null && !feito.has(p.id)) {
        let dw = plano[p.id].fixa;
        if (indisp(p, data(dw))) { // dia da folga fixa caiu num feriado/antes do inicio: vai para o melhor outro dia
          const alt = candidatos(unidades[p.unidade], semFolga).filter((x) => x !== dw && !indisp(p, data(x)));
          dw = alt.length ? alt.sort((a, b) => rede(a, new Set([...foraSem[a], p.id]), data(a)) - rede(b, new Set([...foraSem[b], p.id]), data(b)) || a - b)[0] : null;
        }
        if (dw != null) { dele[p.id].push(dw); foraSem[dw].add(p.id); }
      }
    }
    // volantes: quem tem menos opcao escolhe primeiro; a ordem gira a cada semana
    const vol = ativos.filter((p) => !feito.has(p.id) && !fixoFolga(p) && !domFolga(p)).map((p, k) => ({ p, k }))
      .sort((x, y) => candidatos(unidades[x.p.unidade], semFolga).length - candidatos(unidades[y.p.unidade], semFolga).length || ((x.k + w) % 97) - ((y.k + w) % 97)).map((x) => x.p);
    for (const p of vol) {
      const cands = candidatos(unidades[p.unidade], semFolga).filter((x) => !indisp(p, data(x)));
      if (!cands.length) continue;
      const sobra = (dow, fora) => { const un = unidades[p.unidade]; const min = somaMin(un, dow); return (pessoas.filter((o) => o.unidade === p.unidade && !fora.has(o.id)).length - min) / Math.max(1, min); };
      const nota = (dow) => { const fora = new Set([...foraSem[dow], p.id]); return rede(dow, fora, data(dow)) * 1000 - sobra(dow, fora) * 10 + (anterior[p.id] === dow ? 3 : 0) + ((cands.indexOf(dow) + w) % cands.length) * 0.01; };
      const d = [...cands].sort((a, b) => nota(a) - nota(b))[0];
      dele[p.id].push(d); foraSem[d].add(p.id); anterior[p.id] = d;
    }
    for (const [id, l] of Object.entries(dele)) for (const dow of l) folgas[id].push(data(dow));
  });
  for (const id of Object.keys(folgas)) folgas[id] = [...new Set(folgas[id])].sort();
  // v1.30: revisao semana a semana — quem tem folga que GIRA troca o dia da folga (ter-sex) se a rede ficar mais
  // coberta (com as coberturas). Folga fixa escolhida pelo Marcelo, domingo do grupo e dias ja decididos nao mudam.
  const foraNo = (d) => new Set([...fora0, ...pessoas.filter((o) => unavailable(o.id, d) || (folgas[o.id] || []).includes(d)).map((o) => o.id)]);
  const custoDia = (d) => rede(C.weekday(d), foraNo(d), d);
  for (const week of weeks) {
    const data = (dow) => week[(dow + 6) % 7];
    for (let volta = 0, melhorou = true; melhorou && volta < 6; volta++) {
      melhorou = false;
      for (const p of ativos) {
        if (fixoFolga(p)) continue;
        for (const d of folgas[p.id].filter((x) => week.includes(x) && UTEIS.includes(C.weekday(x)) && !decP(p, x))) {
          const alts = candidatos(unidades[p.unidade], semFolga).map(data).filter((x) => x !== d && !indisp(p, x) && !folgas[p.id].includes(x) && !unavailable(p.id, x));
          for (const x of alts) {
            const antes = custoDia(d) + custoDia(x);
            folgas[p.id] = folgas[p.id].filter((y) => y !== d).concat(x);
            if (custoDia(d) + custoDia(x) < antes - 1e-9) { melhorou = true; break; }
            folgas[p.id] = folgas[p.id].filter((y) => y !== x).concat(d);
          }
        }
        folgas[p.id].sort();
      }
    }
  }
  C.aplicaExtras({ weeks, pessoas, unidades, folgas, semFolga, unavailable });

  const cobre = cobrirRei({ weeks, pessoas, unidades, folgas, unavailable, aprendido });
  const abaixo = C.faltas5x2({ weeks, pessoas, unidades, folgas, cobre, unavailable, inicio });
  return { folgas, cobre, abaixo, plano };
}

/**
 * Cobertura entre lojas: onde a loja fica abaixo do minimo, vem alguem que COBRE OUTRAS LOJAS, trabalhando no dia,
 * cuja loja nao fica pior sem ele. Prefere quem ja cobriu AQUELA loja (mesma pessoa), depois quem cobriu menos.
 * Coberturas ja lancadas (inicial) ficam. Retorna {pessoaId: {data: loja}}.
 */
/**
 * v1.36 (Marcelo 13/12): COBERTURA FIXA de cada loja, escolhida na Equipe ("Na folga, quem cobre"):
 *  p.naFolga = '' automatico · '-' ninguem (quem fica na loja faz as duas funcoes, ex.: Bruno folga -> Jeferson sozinho)
 *            · id de outra pessoa (ex.: Jeferson folga -> Igor vai para o Bingen).
 * Vale em cadeia: Vanderlei folga -> Gustavo H. vai para Correas -> a Coronel fica sem um atendente -> Jeferson vai
 * para a Coronel -> Igor vai para o Bingen. Devolve {cobre, sozinho: Set('loja|data')} — nos dias "sozinho" ninguem
 * e mandado para a loja e o dia nao aparece como abaixo do minimo (a pessoa que fica faz as duas funcoes).
 */
export function coberturaFixa({ weeks, pessoas, unidades, folgas, cobre: inicial = {}, unavailable = () => '', ausente = null, soAusentes = false, bloqueado = new Set() }) {
  const cobre = JSON.parse(JSON.stringify(inicial || {}));
  const sozinho = new Set();
  const porId = Object.fromEntries(pessoas.map((p) => [p.id, p]));
  if (!pessoas.some((p) => p.naFolga || p.naFerias)) return { cobre, sozinho };
  // v1.38 (Marcelo 14/12): nas ferias/afastamento vale a regra "Nas ferias, quem cobre" (vazio = a mesma da folga).
  // soAusentes: so parte de quem esta de ferias/afastado (usado na tela para preencher sozinho a cobertura das ferias).
  const estaAusente = ausente || unavailable;
  for (const week of weeks) for (const d of week) {
    const un = C.unidadesNoDia(unidades, d);
    const abre = (u) => !!un[u] && (un[u].abre || []).includes(C.weekday(d)) && !C.fechadoEm(unidades[u], d);
    const fora = (p) => unavailable(p.id, d) || (folgas[p.id] || []).includes(d);
    const ondeEsta = (p) => (fora(p) ? null : (cobre[p.id] || {})[d] || p.unidade);
    const fila = soAusentes ? pessoas.filter((p) => estaAusente(p.id, d) && abre(p.unidade))
      : pessoas.filter((p) => fora(p) && abre(p.unidade)).concat(pessoas.filter((p) => !fora(p) && (cobre[p.id] || {})[d] && (cobre[p.id] || {})[d] !== p.unidade && abre(p.unidade)));
    const visto = new Set();
    while (fila.length) {
      const a = fila.shift(); if (visto.has(a.id)) continue; visto.add(a.id);
      const r = (a.naFerias && estaAusente(a.id, d)) ? a.naFerias : a.naFolga;
      if (!r) continue;
      if (r === '-') { sozinho.add(`${a.unidade}|${d}`); continue; }
      const c = porId[r];
      if (!c || fora(c) || c.unidade === a.unidade || ondeEsta(c) !== c.unidade || !abre(c.unidade)) continue; // quem cobre nao esta disponivel: fica no automatico
      if (soAusentes && (bloqueado.has(`${c.id}|${d}`) || pessoas.some((q) => (inicial[q.id] || {})[d] === a.unidade))) continue; // v1.38: tirado a mao / ja tem alguem cobrindo // v1.38: ja tem alguem cobrindo essa loja no dia (a mao) — nao mexe
      (cobre[c.id] = cobre[c.id] || {})[d] = a.unidade;
      fila.push(c); // saiu da loja dela: a regra dela vale tambem (cadeia)
    }
    // "sozinho" so vale se quem ficou na loja faz as duas funcoes
    for (const k of [...sozinho].filter((x) => x.endsWith(`|${d}`))) {
      const u = k.split('|')[0];
      const ficam = pessoas.filter((p) => ondeEsta(p) === u);
      if (!ficam.some((p) => (p.funcoes || [p.funcao]).length > 1)) sozinho.delete(k);
    }
  }
  return { cobre, sozinho };
}

export function cobrirRei({ weeks, pessoas, unidades, folgas, cobre: inicial = {}, unavailable = () => '', aprendido = {} }) {
  const fixa = coberturaFixa({ weeks, pessoas, unidades, folgas, cobre: inicial, unavailable });
  const cobre = fixa.cobre;
  const vezes = {}, afin = JSON.parse(JSON.stringify(aprendido || {})); // v1.34.6: comeca com o que foi feito no mes anterior
  const conta = (id, u) => { vezes[id] = (vezes[id] || 0) + 1; (afin[id] = afin[id] || {})[u] = (afin[id][u] || 0) + 1; };
  for (const [id, m] of Object.entries(cobre)) for (const u of Object.values(m)) conta(id, u);
  // v1.28: a loja que o Marcelo marcou na Equipe ("Prefere cobrir") vem antes; depois quem ja cobriu aquela loja
  const pref = (p, u) => (p.prefereLoja === u ? 1000 : 0) + ((afin[p.id] || {})[u] || 0);
  for (const week of weeks) for (const d of week) {
    const fora = new Set(pessoas.filter((p) => unavailable(p.id, d) || (folgas[p.id] || []).includes(d)).map((p) => p.id));
    const fixo = {}; for (const [id, m] of Object.entries(cobre)) if (m && m[d]) fixo[id] = m[d];
    const r = C.simulaDia({ pessoas, unidades: C.unidadesNoDia(unidades, d), dow: C.weekday(d), fora, cobre: fixo, vezes, pref });
    for (const [id, u] of Object.entries(r.cobre)) if (!(cobre[id] || {})[d] && !fixa.sozinho.has(`${u}|${d}`)) { (cobre[id] = cobre[id] || {})[d] = u; conta(id, u); }
  }
  return cobre;
}

/**
 * Horas na sugestao COMPENSATORIA: cada dia no horario da loja onde a pessoa esta; o MES fecha a media da jornada
 * (42h x dias do mes / 7, sem os dias de afastamento). A diferenca vai nos dias de semana (ter-sex) de 5 em 5 min,
 * sempre no dia com menos horas (falta: entra mais cedo, nunca antes de inicioMin e no maximo maxDia de trabalho)
 * ou com mais horas (sobra: entra mais tarde). Nunca passa da meta do mes. Feriado/abertura extra: fixo e fora da
 * conta. Mesmo formato de C.turnos5x2 + mes: {min, alvo}.
 */
export function horasCompensatoria({ weeks, mk, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', almoco = 60, jornada = 0, inicioMin = '07:00', maxDia = 10, turnoDe = null, inicio = '' }) {
  const out = {};
  const hm = (t) => { const m = /^(\d{1,2}):?(\d{2})?$/.exec(String(t || '').trim()); return m ? +m[1] * 60 + +(m[2] || 0) : null; };
  const hhmm = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  const ini0 = hm(inicioMin) ?? 420;
  const trab = (t) => { let dur = t.b - t.a; if (dur > 360) dur -= almoco; else if (dur > 240) dur -= 15; return dur; };
  const noMes = (d) => d.slice(0, 7) === mk;
  for (const p of pessoas) {
    const lista = [];
    // dias do mes fora da conta: afastamento, feriado com a loja fechada e antes do inicio da 5x2 (v1.29)
    let afastadoDias = 0;
    for (let d = C.monthStart(mk); d <= C.monthEnd(mk); d = C.isoAddDays(d, 1)) if ((inicio && d < inicio) || unavailable(p.id, d) || C.fechadoEm(unidades[p.unidade], d)) afastadoDias++;
    for (const week of weeks) for (const d of week) {
      if ((inicio && d < inicio) || unavailable(p.id, d)) continue;
      if ((folgas[p.id] || []).includes(d)) continue;
      const u = (cobre[p.id] || {})[d] || p.unidade;
      const un = C.unidadesNoDia(unidades, d)[u];
      if (!un || !(un.abre || []).includes(C.weekday(d))) continue;
      const tt = turnoDe && !(unidades[u]?.extras || {})[d] ? turnoDe(p.id, d, u) : null; // Meu horário como ponto de partida
      const h = tt ? [tt.ini, tt.fim] : (un.horario || {})[C.weekday(d)] || [];
      const a = hm(h[0]), b = hm(h[1]); if (a === null || b === null) continue;
      const especial = !!(unidades[u]?.extras || {})[d];
      lista.push({ d, a, b, abre: a, especial, ajusta: !especial && noMes(d) && UTEIS.includes(C.weekday(d)) });
    }
    const dm = C.daysInMonth(mk);
    const alvo = Math.round(C.metaSemanal(C.monthStart(mk), jornada) * 60 * (dm - afastadoDias) / 7);
    const doMes = lista.filter((t) => noMes(t.d) && !t.especial);
    const soma = () => doMes.reduce((s, t) => s + trab(t), 0);
    const aj = lista.filter((t) => t.ajusta);
    for (let g = 0; g < 4000 && soma() < alvo; g++) {
      const c = aj.filter((t) => t.a - 5 >= ini0 && trab({ ...t, a: t.a - 5 }) <= maxDia * 60 && soma() - trab(t) + trab({ ...t, a: t.a - 5 }) <= alvo)
        .sort((x, y) => trab(x) - trab(y) || x.d.localeCompare(y.d))[0];
      if (!c) break; c.a -= 5;
    }
    for (let g = 0; g < 4000 && soma() > alvo; g++) {
      const c = aj.filter((t) => t.a + 5 < t.b - 60 && trab({ ...t, a: t.a + 5 }) > 360).sort((x, y) => trab(y) - trab(x) || x.d.localeCompare(y.d))[0];
      if (!c) break; c.a += 5;
    }
    const dias = {};
    for (const t of lista) dias[t.d] = { ini: hhmm(t.a), fim: hhmm(t.b), horas: trab(t) / 60, cedo: t.a < t.abre, tarde: t.a > t.abre };
    const semanas = weeks.map((week) => {
      const ts = lista.filter((t) => week.includes(t.d));
      const norm = ts.filter((t) => !t.especial).reduce((s, t) => s + trab(t), 0), esp = ts.filter((t) => t.especial).reduce((s, t) => s + trab(t), 0);
      const n = ts.filter((t) => !t.especial).length;
      return { inicio: week[0], horas: (norm + esp) / 60, normais: norm / 60, especiais: esp / 60, meta: C.metaSemanal(week[0], jornada) * Math.min(n, 5) / 5, metaCheia: C.metaSemanal(week[0], jornada), afastado: week.some((d) => unavailable(p.id, d)), dias: n, proprio: false, comp: true };
    });
    out[p.id] = { dias, semanas, mes: { min: soma(), alvo } };
  }
  return out;
}

/**
 * v1.34.5 (Marcelo 10/12): aproveita a ESCALA DE DOMINGO antiga (aba Escala) para os grupos do domingo da 5x2.
 * A 5x2 comecou no meio do mes e as folgas de domingo ja tinham sido dadas: o ultimo domingo de folga de cada pessoa
 * na escala antiga define o grupo dela, e o domingo a cada 3 semanas continua dali.
 * `escalas` = [{assignments: {'AAAA-MM-DD': {loja: [ids que trabalham]}}}] (meses em qualquer ordem).
 * Devolve {id: grupo 0..2} no mesmo formato de `gruposAntes` do gerarRei.
 */
export function gruposDaEscalaDomingo({ escalas = [], pessoas = [], unavailable = () => '', ciclo = 3 }) {
  const N = ciclo === 4 ? 4 : 3;
  const ultimo = {};
  // so conta quem aparece trabalhando em algum domingo da escala antiga (quem nao esta nela nao ganha grupo daqui)
  const naEscala = new Set(escalas.flatMap((x) => Object.values(x?.assignments || {}).flatMap((porLoja) => Object.values(porLoja || {}).flat())));
  for (const esc of escalas) for (const [d, porLoja] of Object.entries(esc?.assignments || {})) {
    if (C.weekday(d) !== 0) continue;
    const lista = Object.values(porLoja || {}).flat();
    if (!lista.length) continue; // domingo sem escala feita
    const trab = new Set(lista);
    for (const p of pessoas) if (naEscala.has(p.id) && !trab.has(p.id) && !C.ehAfastamento(unavailable(p.id, d)) && (!ultimo[p.id] || d > ultimo[p.id])) ultimo[p.id] = d;
  }
  const out = {};
  for (const [id, d] of Object.entries(ultimo)) out[id] = (N - (C.semanaCorrida(C.isoAddDays(d, -6)) % N)) % N;
  return out;
}

/**
 * v1.34.6: domingos da escala de domingo antiga JA decididos a partir do inicio da 5x2 (ex.: 27/12) — quem trabalha
 * nesse domingo continua trabalhando, quem folga continua folgando. So para quem aparece na escala antiga.
 * Devolve {data: {id: 'folga'|'trabalha'}} para o gerarRei (domingosFixos).
 */
export function domingosDecididos({ escalas = [], pessoas = [], inicio = '' }) {
  const naEscala = new Set(escalas.flatMap((x) => Object.values(x?.assignments || {}).flatMap((porLoja) => Object.values(porLoja || {}).flat())));
  const out = {};
  for (const esc of escalas) for (const [d, porLoja] of Object.entries(esc?.assignments || {})) {
    if (C.weekday(d) !== 0 || (inicio && d < inicio)) continue;
    const trab = new Set(Object.values(porLoja || {}).flat());
    if (!trab.size) continue;
    out[d] = {};
    for (const p of pessoas) if (naEscala.has(p.id)) out[d][p.id] = trab.has(p.id) ? 'trabalha' : 'folga';
  }
  return out;
}

/**
 * v1.38.2 (Marcelo 14/12): o grupo do domingo continua da 5x2 do mes anterior (o ultimo domingo de folga de cada um la,
 * mais a semana que vira o mes) — nao mais da Escala de domingo antiga, que em janeiro deixava o Igor e o Jeferson sem
 * nenhum domingo e o Bruno e a Thais com 03 e 10/01. Quem nao folgou domingo no mes anterior fica sem grupo (o gerador
 * escolhe, espalhando por loja/funcao).
 */
export function gruposDaFolga5x2(folgasAnteriores = {}, ciclo = 3) {
  const N = ciclo === 4 ? 4 : 3;
  const out = {};
  for (const [id, l] of Object.entries(folgasAnteriores || {})) {
    const doms = (l || []).filter((d) => C.weekday(d) === 0).sort();
    if (!doms.length) continue;
    const seg = C.isoAddDays(doms[doms.length - 1], -6);
    out[id] = ((-C.semanaCorrida(seg)) % N + N) % N;
  }
  return out;
}

/** v1.34.6: coberturas do mes anterior (com os ajustes a mao) -> {id: {loja: vezes}}, para o mes novo repetir. */
export function aprendizadoCobertura(cobreAnterior = {}) {
  const out = {};
  for (const [id, m] of Object.entries(cobreAnterior || {})) for (const u of Object.values(m || {})) if (u) (out[id] = out[id] || {})[u] = (out[id][u] || 0) + 1;
  return out;
}

/**
 * HORARIO UNICO (v1.34, regra do Marcelo em 10/12/2026):
 * - todos no horario da loja, 5 dias por semana; dia normal = 8h24 de trabalho + 1h de almoco;
 * - domingo 9h-14h = 4h45 de trabalho (lanche de 15 min) -> cada domingo trabalhado deixa 3h39 a pagar;
 * - cada pessoa CUMPRE a media de 42h no mes: o que falta e pago entrando mais cedo de terca a sexta (antes de a loja
 *   abrir, fazendo outras tarefas). Ninguem sai antes do fechamento nem entra depois da abertura.
 * - ENTRADA FIXA NO MES por pessoa (a mesma nas semanas com e sem domingo), em passos de 5 min:
 *   arredonda para cima se passar no maximo 15 min no mes (ex.: 3 domingos + 1 folga = 9:05, +10 min);
 *   senao arredonda para baixo e 1 dia (ou 2, se faltar mais de 30 min) entra mais cedo para fechar
 *   (ex.: 2 domingos + 2 folgas = 9:25 e 1 dia 9:05).
 */
const UNICO_UTEIS = [2, 3, 4, 5];
const hmU = (t) => { const m = /^(\d{1,2}):?(\d{2})?$/.exec(String(t || '').trim()); return m ? +m[1] * 60 + +(m[2] || 0) : null; };
const hhmmU = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
const trabU = (a, b, almoco) => { const d = b - a; return d > 360 ? d - almoco : d > 240 ? d - 15 : d; };
const MAX_CEDO = 120, SOBRA_OK = 15, EXTRA_DIA = 30, DIVIDE_ACIMA = 60, MAX_DIA_TRAB = 600; // v1.37.2: "um dia no mes" acima de 1h vai em 2 tercas

/** Entrada fixa do mes: {fixa, extras:[min a mais em cada dia diferente]} para pagar `falta` minutos em `n` dias. */
export function entradaDoMes(falta, n) {
  if (!(falta > 0) || !(n > 0)) return { fixa: 0, extras: [] };
  const cima = Math.ceil(falta / n / 5) * 5;
  if (cima * n - falta <= SOBRA_OK || cima >= MAX_CEDO) return { fixa: Math.min(MAX_CEDO, cima), extras: [] };
  const fixa = Math.floor(falta / n / 5) * 5, resto = falta - fixa * n;
  const k = Math.min(n, 2, Math.ceil(resto / EXTRA_DIA)), cada = Math.ceil(resto / k / 5) * 5; // no maximo 2 dias diferentes
  return { fixa, extras: Array(k).fill(cada) };
}

/** Quadro "Horario sugerido": mes tipico de 4 semanas (3 domingos trabalhados + 1 de folga). Mesma entrada nas duas semanas. */
export function horarioUnicoDias({ horario = {}, abre = [], almoco = 60, jornada = 0, iso = '2026-12-14', domingo3 = true }) {
  const ok = (w) => abre.includes(w) && horario[w] && hmU(horario[w][0]) !== null && hmU(horario[w][1]) !== null;
  const base = {}; for (const w of [0, 1, 2, 3, 4, 5, 6]) if (ok(w)) base[w] = [horario[w][0], horario[w][1]];
  const uteis = UNICO_UTEIS.filter(ok), W = uteis.length;
  const t = (w) => (ok(w) ? trabU(hmU(horario[w][0]), hmU(horario[w][1]), almoco) : 0);
  const ut = W ? uteis.reduce((a, w) => a + t(w), 0) / W : 0;
  const meta = C.metaSemanal(iso, jornada) * 60;
  const comDom = (W - 1) * ut + t(6) + t(0), semDom = W * ut + t(6);
  const [s, f] = ok(0) ? (domingo3 ? [3, 1] : [4, 0]) : [0, 4];
  const n = s * (W - 1) + f * W, falta = (s + f) * meta - (s * comDom + f * semDom);
  const { fixa } = entradaDoMes(falta, n);
  const mapa = { ...base }; for (const w of uteis) mapa[w] = [hhmmU(hmU(horario[w][0]) - fixa), horario[w][1]];
  return { com: mapa, sem: mapa, cedo: fixa, semanas: { com: (comDom + (W - 1) * fixa) / 60, sem: (semDom + W * fixa) / 60 } };
}

/** Carga do mes no HORARIO UNICO, por pessoa: horario da loja + entrada fixa do mes (e 1-2 dias diferentes se precisar). */
export function horarioUnico(args) {
  // v1.35 (Marcelo 10/12): "igual para todos da loja" — uma entrada so por loja no mes (media do que cada um precisa,
  // de 5 em 5 min), sem dia diferente e sem passar diferenca para o mes seguinte: o saldo de cada um aparece na coluna Mes.
  if (args.diaCedo) return horarioUnicoPessoa({ ...args, igualLoja: false }); // v1.37: "um dia no mes"
  if (!args.igualLoja) return horarioUnicoPessoa(args);
  const r0 = horarioUnicoPessoa(args), fixaDe = {};
  const lojas = [...new Set(args.pessoas.map((p) => p.unidade))];
  for (const u of lojas) {
    const ps = args.pessoas.filter((p) => p.unidade === u && r0[p.id] && r0[p.id].n > 0);
    const media = ps.length ? ps.reduce((s, p) => s + Math.max(0, r0[p.id].precisa), 0) / ps.length : 0;
    const f = Math.min(MAX_CEDO, Math.round(media / 5) * 5);
    for (const p of args.pessoas) if (p.unidade === u) fixaDe[p.id] = f;
  }
  return horarioUnicoPessoa({ ...args, fixaDe });
}

/** v1.37: primeira terca do mes em que a loja abre normalmente (sem feriado/dia especial), a partir do inicio da 5x2. */
export function primeiraTerca(mk, un, inicio = '') {
  const [y, mo] = mk.split('-').map(Number); const fim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  let primeira = '';
  for (let d = 1; d <= fim; d++) {
    const iso = `${mk}-${String(d).padStart(2, '0')}`;
    if (C.weekday(iso) !== 2) continue;
    if (!primeira) primeira = iso;
    if ((inicio && iso < inicio) || !un || !(un.abre || []).includes(2) || C.fechadoEm(un, iso) || ((un.extras || {})[iso] && un.extras[iso].tipo !== 'horario')) continue;
    return iso;
  }
  return primeira;
}

/** v1.38.1: motivo de ausencia na escala com as ferias "de verdade" (fr = {ini, fim}) no lugar das do cadastro (ate 45 dias delas). */
export function ausenciaReal(w, d, fr) {
  if (fr && fr.ini && fr.fim) {
    if (d >= fr.ini && d <= fr.fim) return 'férias';
    if (w === 'férias' && Math.abs(Date.parse(d) - Date.parse(fr.ini)) / 864e5 <= 45) return '';
  }
  return w;
}

/** v1.37.2: horario das lojas que vale no mes — o de maior 'AAAA-MM' <= mes; sem nenhum, o horario base. */
export function horarioVigente(horarios = {}, mes = '', base = {}) {
  const ks = Object.keys(horarios || {}).filter((k) => !mes || k <= mes).sort();
  return ks.length ? horarios[ks[ks.length - 1]] : base;
}

/** v1.37: tercas do mes (para escolher o dia de entrar mais cedo). */
export function tercasDoMes(mk) {
  const [y, mo] = mk.split('-').map(Number); const fim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const out = []; for (let d = 1; d <= fim; d++) { const iso = `${mk}-${String(d).padStart(2, '0')}`; if (C.weekday(iso) === 2) out.push(iso); }
  return out;
}

/** v1.37: domingos do mes no calendario e quantos cada grupo folga (ciclo de 3 semanas) — observacao da escala. */
export function domingosDoMes(mk, inicio = '', ciclo = 3) {
  const [y, mo] = mk.split('-').map(Number); const fim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  let n = 0; for (let d = 1; d <= fim; d++) { const iso = `${mk}-${String(d).padStart(2, '0')}`; if (C.weekday(iso) === 0 && !(inicio && iso < inicio)) n++; }
  // grupos que folgam 2 domingos no mes: com ciclo 3, 2 grupos em mes de 5 e 1 em mes de 4; com ciclo 4, 1 grupo so em mes de 5
  return { domingos: n, ciclo, gruposCom2Folgas: ciclo === 4 ? (n >= 5 ? 1 : 0) : (n >= 5 ? 2 : n === 4 ? 1 : 0) };
}

function horarioUnicoPessoa({ weeks, mk, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', almoco = 60, jornada = 0, inicio = '', horasDia = {}, fixaDe = null, diaCedo = null }) {
  const noMes = (d) => d.slice(0, 7) === mk;
  const out = {};
  for (const p of pessoas) {
    const lista = [];
    for (const week of weeks) {
      const ok = (d) => !((inicio && d < inicio) || unavailable(p.id, d) || (folgas[p.id] || []).includes(d));
      const domingo = week.find((d) => C.weekday(d) === 0);
      const lojaDom = domingo && C.unidadesNoDia(unidades, domingo)[p.unidade];
      const comDom = !!(domingo && ok(domingo) && lojaDom && (lojaDom.abre || []).includes(0) && !C.fechadoEm(unidades[p.unidade], domingo));
      for (const d of week) {
        if (!ok(d)) continue;
        const u = (cobre[p.id] || {})[d] || p.unidade;
        const un = C.unidadesNoDia(unidades, d)[u];
        if (!un || !(un.abre || []).includes(C.weekday(d)) || C.fechadoEm(unidades[u], d)) continue;
        const loja = (un.horario || {})[C.weekday(d)] || [];
        const mao = ((horasDia || {})[p.id] || {})[d]; // v1.35: horario do dia escolhido a mao na pagina
        const h = mao && mao[0] && mao[1] ? mao : loja; const a = hmU(h[0]), b = hmU(h[1]); if (a === null || b === null) continue;
        lista.push({ d, a, b, abre: hmU(loja[0]) ?? a, fim: h[1], comDom, manual: !!(mao && mao[0] && mao[1]), especial: !!(unidades[u]?.extras || {})[d] && (unidades[u].extras[d].tipo !== 'horario') });
      }
    }
    const util = (t) => !t.especial && !t.manual && UNICO_UTEIS.includes(C.weekday(t.d));
    // v1.34.8: meta = 8h24 (42h / 5) por DIA TRABALHADO no mes — semana que vira o mes, feriado fechado e afastamento
    // nao distorcem a conta (antes era pelos dias do calendario e a semana que vira o mes jogava a entrada para 7:30)
    const alvo = Math.round(C.metaSemanal(C.monthStart(mk), jornada) * 60 / 5) * lista.filter((t) => noMes(t.d) && !t.especial).length;
    const base = lista.filter((t) => noMes(t.d) && !t.especial).reduce((s, t) => s + trabU(t.a, t.b, almoco), 0);
    const diasMes = lista.filter((t) => noMes(t.d) && util(t));
    let fixa, extras, extraDe;
    if (diaCedo) {
      // v1.37 (Marcelo 14/12): "um dia no mes" — todo mundo entra no horario da loja e o que falta no mes sai num dia so
      // (a terca escolhida para a loja); quem folga nesse dia faz no proximo dia que trabalhar. No maximo 2h por dia;
      // o que passar vai para o proximo dia trabalhado. Quem tem sobra no mes nao entra mais cedo.
      fixa = 0;
      const dia = diaCedo[p.unidade] || primeiraTerca(mk, unidades[p.unidade], inicio);
      const falta = Math.max(0, Math.ceil((alvo - base) / 5) * 5);
      const ord = [...diasMes].sort((x, y) => x.d.localeCompare(y.d));
      // v1.37.2 (Marcelo 14/12): passou de 1h, divide em DUAS tercas (a escolhida e a seguinte; se for a ultima, a anterior)
      const ts = tercasDoMes(mk), i = ts.indexOf(dia), dia2 = ts[i + 1] || ts[i - 1];
      const partes = falta > DIVIDE_ACIMA && dia2 ? [[dia, Math.ceil(falta / 2 / 5) * 5], [dia2, falta - Math.ceil(falta / 2 / 5) * 5]] : [[dia, falta]];
      // v1.38.4 (14/12): nunca passar de 10h de trabalho no dia (com a loja 9-19 = 9h, entra no maximo 1h mais cedo; o resto vai para outro dia)
      const cabe = (t) => Math.max(0, Math.floor((MAX_DIA_TRAB - trabU(t.a, t.b, almoco)) / 5) * 5);
      extraDe = new Map(); let sobra = 0;
      for (const [alvoDia, q0] of partes) {
        let r = q0;
        const fila = [...ord.filter((t) => t.d >= alvoDia), ...ord.filter((t) => t.d < alvoDia).reverse()];
        for (const t of fila) { if (r <= 0) break; if (extraDe.has(t.d)) continue; const q = Math.min(MAX_CEDO, cabe(t), r); if (q <= 0) continue; extraDe.set(t.d, q); r -= q; }
        sobra += r;
      }
      for (const t of ord) { if (sobra <= 0) break; const ja = extraDe.get(t.d) || 0; const q = Math.min(MAX_CEDO - ja, cabe(t) - ja, sobra); if (q > 0) { extraDe.set(t.d, ja + q); sobra -= q; } }
      extras = [...extraDe.values()];
    } else {
      ({ fixa, extras } = fixaDe && fixaDe[p.id] != null ? { fixa: fixaDe[p.id], extras: [] } : entradaDoMes(alvo - base, diasMes.length));
      // o dia diferente: primeira terca (ou primeiro dia util) de uma semana com domingo
      const ordem = [...diasMes].sort((x, y) => (y.comDom - x.comDom) || (C.weekday(x.d) - C.weekday(y.d)) || x.d.localeCompare(y.d));
      extraDe = new Map(ordem.slice(0, extras.length).map((t, i) => [t.d, extras[i]]));
    }
    const dias = {};
    for (const t of lista) {
      if (util(t)) t.a -= fixa + (extraDe.get(t.d) || 0);
      t.min = trabU(t.a, t.b, almoco);
      dias[t.d] = { ini: hhmmU(t.a), fim: t.fim, horas: t.min / 60, cedo: t.a < t.abre, tarde: false, diferente: extraDe.has(t.d) || t.manual, manual: t.manual, fixo: t.manual || undefined };
    }
    const min = lista.filter((t) => noMes(t.d) && !t.especial).reduce((s, t) => s + t.min, 0);
    const semanas = weeks.map((week) => {
      const ts = lista.filter((t) => week.includes(t.d));
      const norm = ts.filter((t) => !t.especial).reduce((s, t) => s + t.min, 0), esp = ts.filter((t) => t.especial).reduce((s, t) => s + t.min, 0);
      const n = ts.filter((t) => !t.especial).length;
      return { inicio: week[0], horas: (norm + esp) / 60, normais: norm / 60, especiais: esp / 60, meta: C.metaSemanal(week[0], jornada) * Math.min(n, 5) / 5, metaCheia: C.metaSemanal(week[0], jornada), afastado: week.some((d) => unavailable(p.id, d)), dias: n, proprio: false, comp: true };
    });
    out[p.id] = { dias, semanas, mes: { min, alvo }, fixa, extras, n: diasMes.length, precisa: diasMes.length ? (alvo - base) / diasMes.length : 0 };
  }
  return out;
}

/**
 * Sugestoes para cada dia ABAIXO DO MINIMO (v1.27): o que fazer, em ordem — 1) TROCAR A FOLGA de quem esta de folga
 * no dia (para outro dia da mesma semana em que nada fica abaixo); 2) alguem de OUTRA LOJA vir cobrir, mostrando como
 * a loja dele fica; 3) chamar EXTRA. Cada opcao traz `aplica` ({folgas, cobre} novos) e `novos` (dias que passam a
 * ficar abaixo). Retorna [{date, unidade, funcao, falta, opcoes: [...]}].
 */
export function sugestoesAbaixo({ weeks, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', abaixo, semFolga = [6] }) {
  const out = [];
  const chave = (x) => `${x.date}|${x.unidade}|${x.funcao}`;
  const base = new Set(abaixo.map(chave));
  const conta = (f, c, dias) => C.faltas5x2({ weeks: [dias], pessoas, unidades, folgas: f, cobre: c, unavailable }).filter((x) => dias.includes(x.date));
  const nomeLoja = (u) => unidades[u]?.nome || u;
  for (const ab of abaixo) {
    const d = ab.date, dow = C.weekday(d);
    const week = weeks.find((w) => w.includes(d)) || [d];
    const antes = conta(folgas, cobre, week);
    const pior = (f, c) => { const depois = conta(f, c, week); const ainda = depois.some((x) => chave(x) === chave(ab)); return { ainda, novos: depois.filter((x) => !base.has(chave(x))).length, total: depois.reduce((a, x) => a + x.falta, 0) }; };
    const opcoes = [];
    const fazFuncao = (p) => C.funcoesP(p).includes(ab.funcao);
    // 1) trocar a folga: quem faz a funcao e esta de folga no dia (da propria loja, ou de outra loja que pode cobrir)
    // o domingo de folga NAO se troca: e o domingo do ciclo de 3 semanas (Lei 10.101/2000, art. 6o, par. unico)
    for (const p of pessoas.filter((x) => dow !== 0 && fazFuncao(x) && (folgas[x.id] || []).includes(d) && !unavailable(x.id, d))) {
      const daLoja = p.unidade === ab.unidade;
      if (!daLoja && !ehVolante(p)) continue;
      for (const d2 of week) {
        const w2 = C.weekday(d2);
        if (d2 === d || !UTEIS.includes(w2) || semFolga.includes(w2) || (folgas[p.id] || []).includes(d2) || unavailable(p.id, d2) || !(unidades[p.unidade].abre || []).includes(w2)) continue;
        const f = { ...folgas, [p.id]: [...(folgas[p.id] || []).filter((x) => x !== d), d2].sort() };
        const c = daLoja ? cobre : { ...cobre, [p.id]: { ...(cobre[p.id] || {}), [d]: ab.unidade } };
        const r = pior(f, c);
        if (r.ainda && ab.falta === 1) continue;
        opcoes.push({ tipo: 'folga', pid: p.id, de: d, para: d2, domingo: dow === 0, novos: r.novos, total: r.total,
          texto: `${p.nome}: folga de ${C.DIAS_SEM[dow].toLowerCase()} ${d.slice(8)} passa para ${C.DIAS_SEM[w2].toLowerCase()} ${d2.slice(8)}${daLoja ? '' : ` e vem para ${nomeLoja(ab.unidade)}`}`,
          aplica: { folgas: f, cobre: c } });
      }
    }
    // 2) vem de outra loja (trabalhando no dia), mesmo que a loja dele fique abaixo — mostra o efeito
    // (v1.28: tambem quem faz a outra funcao, quando a loja tem hibrido que passa para a funcao que falta)
    for (const p of pessoas.filter((x) => x.unidade !== ab.unidade && !(folgas[x.id] || []).includes(d) && !unavailable(x.id, d) && !(cobre[x.id] || {})[d] && (unidades[x.unidade].abre || []).includes(dow))) {
      const c = { ...cobre, [p.id]: { ...(cobre[p.id] || {}), [d]: ab.unidade } };
      const r = pior(folgas, c);
      if (r.ainda && !fazFuncao(p)) continue;
      const fica = conta(folgas, c, [d]).filter((x) => x.unidade === p.unidade);
      opcoes.push({ tipo: 'cobrir', pid: p.id, de: p.unidade, novos: r.novos, total: r.total,
        texto: `${p.nome} vem de ${nomeLoja(p.unidade)}${fazFuncao(p) ? '' : ` (o híbrido da loja passa para ${ab.funcao === 'manipulacao' ? 'a manipulação' : 'o atendimento'})`}${fica.length ? ` (${nomeLoja(p.unidade)} fica abaixo em ${fica.map((x) => x.funcao === 'manipulacao' ? 'manipulação' : 'atendimento').join(' e ')})` : ''}${ehVolante(p) ? '' : ' — marcado que não cobre outras lojas'}`,
        aplica: { folgas, cobre: c } });
    }
    // uma opcao de troca de folga por pessoa (o melhor dia)
    const vistos = new Set();
    opcoes.sort((a, b) => a.novos - b.novos || a.total - b.total || (a.tipo === 'folga' ? 0 : 1) - (b.tipo === 'folga' ? 0 : 1) || a.texto.localeCompare(b.texto));
    const unicas = opcoes.filter((o) => { const k = o.tipo + '|' + o.pid; if (vistos.has(k)) return false; vistos.add(k); return true; });
    const extra = { tipo: 'extra', texto: 'Chamar um extra nesse dia', novos: 0 };
    // se toda troca deixa outro dia/loja abaixo, a melhor saida e o extra
    const lista = unicas.some((o) => o.novos === 0) ? [...unicas, extra] : [extra, ...unicas];
    out.push({ ...ab, antes: antes.length, opcoes: lista });
  }
  return out;
}

/** Resumo de quantas pessoas o dia precisa x quantas trabalham na rede (ex.: domingo 7 x 6). */
export function balancoDia({ pessoas, unidades, folgas, unavailable = () => '', d }) {
  const dow = C.weekday(d); const und = C.unidadesNoDia(unidades, d);
  const precisa = Object.values(und).filter((u) => (u.abre || []).includes(dow)).reduce((a, u) => a + somaMin(u, dow), 0);
  const trabalham = pessoas.filter((p) => und[p.unidade] && (und[p.unidade].abre || []).includes(dow) && !(folgas[p.id] || []).includes(d) && !unavailable(p.id, d)).length;
  return { precisa, trabalham };
}

/**
 * v1.27: a loja NUNCA abre descoberta. Depois do calculo das horas (qualquer sugestao), em cada loja/dia em que
 * ninguem entra na abertura, a pessoa que entra mais perto passa a abrir; a diferenca sai em outro dia de semana
 * dela na mesma semana (entra mais tarde), so onde aquela loja continua com alguem na abertura. Se nao houver como
 * compensar, nao mexe (a semana nao pode passar da jornada) e a tela continua avisando. Altera `carga` no lugar.
 */
export function garanteAbertura({ weeks, pessoas, unidades, folgas, cobre = {}, unavailable = () => '', carga, almoco = 60 }) {
  const hm = (t) => { const m = /^(\d{1,2}):?(\d{2})?$/.exec(String(t || '').trim()); return m ? +m[1] * 60 + +(m[2] || 0) : null; };
  const hhmm = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  const trab = (a, b) => { let dur = b - a; if (dur > 360) dur -= almoco; else if (dur > 240) dur -= 15; return dur; };
  const onde = (p, d) => (unavailable(p.id, d) || (folgas[p.id] || []).includes(d) ? null : (cobre[p.id] || {})[d] || p.unidade);
  const abertura = (u, d) => { const un = C.unidadesNoDia(unidades, d)[u]; const h = un && (un.horario || {})[C.weekday(d)]; return h && h[0] ? hm(h[0]) : null; };
  const presentes = (u, d) => pessoas.filter((p) => onde(p, d) === u && carga[p.id]?.dias[d]);
  const coberta = (u, d, sem = null, novo = null) => presentes(u, d).some((p) => (p.id === sem ? novo : hm(carga[p.id].dias[d].ini)) <= abertura(u, d));
  const set = (p, d, a) => { const t = carga[p.id].dias[d]; const b = hm(t.fim); const antes = trab(hm(t.ini), b); t.ini = hhmm(a); t.horas = trab(a, b) / 60; return trab(a, b) - antes; };
  let mexeu = 0;
  for (let passo = 0; passo < 4; passo++) for (const week of weeks) for (const d of week) for (const u of Object.keys(unidades)) {
    const h0 = abertura(u, d); if (h0 == null) continue;
    const ps = presentes(u, d); if (!ps.length || coberta(u, d)) continue;
    const cand = ps.filter((p) => !carga[p.id].dias[d].fixo).map((p) => ({ p, a: hm(carga[p.id].dias[d].ini) })).sort((x, y) => x.a - y.a); // v1.35: horario escolhido a mao nao muda
    for (const { p, a } of cand) {
      const delta = a - h0; // minutos a mais se abrir
      // outro dia de semana da mesma semana em que essa pessoa pode entrar delta minutos mais tarde sem descobrir a loja
      const d2 = week.find((x) => x !== d && UTEIS.includes(C.weekday(x)) && carga[p.id].dias[x] && !carga[p.id].dias[x].fixo && (() => {
        const u2 = onde(p, x); if (!u2) return false; const t = carga[p.id].dias[x]; const novo = hm(t.ini) + delta;
        if (novo + 240 >= hm(t.fim)) return false;
        // compensa onde a loja continua coberta, ou num dia ainda descoberto em que outra pessoa pode abrir (revezamento)
        return coberta(u2, x, p.id, novo) || (!coberta(u2, x) && presentes(u2, x).some((q) => q.id !== p.id));
      })());
      if (!d2) continue;
      set(p, d, h0); set(p, d2, hm(carga[p.id].dias[d2].ini) + delta);
      mexeu++; break;
    }
  }
  // recalcula as semanas (normais) pela soma dos dias
  if (mexeu) for (const p of pessoas) { const c = carga[p.id]; if (!c) continue; for (const s of c.semanas) { const ds = weeks.find((w) => w[0] === s.inicio) || []; const esp = s.especiais || 0; const tot = ds.reduce((a, x) => a + (c.dias[x] ? c.dias[x].horas : 0), 0); s.normais = Math.round((tot - esp) * 10000) / 10000; s.horas = Math.round(tot * 10000) / 10000; } }
  return mexeu;
}

// ---------------------------------------------------------------------------------------------------------------
// v1.39 (Marcelo 15/12): a escala se confere sozinha quando ele mexe — semana com folga a mais/a menos e domingo
// fora do ciclo de 3 semanas (inclusive entre dezembro e janeiro). Ela nunca troca nada sozinha, a nao ser cortar a
// folga a mais na hora em que ele marca uma folga (avisando qual tirou); o resto aparece como sugestao com Aplicar.
// ---------------------------------------------------------------------------------------------------------------
const lojaFechadaNoDia = (un, d) => !!un && !(un.abre || []).includes(C.weekday(d)) && !C.fechadoEm(un, d);

/** Folgas da pessoa na semana: dia de loja fechada (segunda) + folgas marcadas. Feriado com a loja fechada nao conta. */
export function folgasNaSemana({ week, p, unidades, folgas }) {
  const un = unidades[p.unidade]; const fl = new Set(folgas[p.id] || []);
  return week.filter((d) => !C.fechadoEm(un, d) && (lojaFechadaNoDia(un, d) || fl.has(d)));
}

/** Ao marcar folga em d: se a semana ficar com mais de 2 folgas, qual folga tirar (o domingo, se a nova nao for domingo; senao a outra). */
export function folgaParaCortar({ week, p, unidades, folgas, d }) {
  if (p?.extra) return null; // v1.45: extra pode ficar de folga quantos dias for preciso
  const todas = folgasNaSemana({ week, p, unidades, folgas });
  if (todas.length <= 2) return null;
  const un = unidades[p.unidade];
  const outras = todas.filter((x) => x !== d && !lojaFechadaNoDia(un, x));
  if (!outras.length) return null;
  const dom = outras.find((x) => C.weekday(x) === 0);
  return C.weekday(d) !== 0 && dom ? dom : outras[outras.length - 1];
}

/** Melhor dia de terca a sexta para uma folga: onde a loja/funcao da pessoa tem mais gente trabalhando. */
function melhorDiaFolga({ week, p, pessoas, unidades, folgas, unavailable, evitar = [] }) {
  const un = unidades[p.unidade];
  const cands = week.filter((d) => [2, 3, 4, 5].includes(C.weekday(d)) && (un.abre || []).includes(C.weekday(d)) && !C.fechadoEm(un, d)
    && !unavailable(p.id, d) && !(folgas[p.id] || []).includes(d) && !evitar.includes(d));
  const nTrab = (d) => pessoas.filter((q) => q.id !== p.id && q.unidade === p.unidade && (q.funcao === p.funcao || q.funcao === 'hibrido')
    && !unavailable(q.id, d) && !(folgas[q.id] || []).includes(d)).length;
  return cands.sort((a, b) => nTrab(b) - nTrab(a) || a.localeCompare(b))[0] || null;
}

/** Semana com folga a mais (mais de 2) ou a menos (trabalharia mais de 5 dias). Devolve problemas com sugestao (folgas novas). */
export function conferirSemanas({ weeks, pessoas, unidades, folgas, unavailable = () => '', inicio = '' }) {
  const out = [];
  for (const week of weeks) {
    for (const p of pessoas) {
      if (p.extra) continue; // v1.45: extra trabalha so nos dias marcados, fora da regra 5x2
      const un = unidades[p.unidade]; if (!un) continue;
      const fl = folgasNaSemana({ week, p, unidades, folgas });
      const disp = week.filter((d) => !(inicio && d < inicio) && !unavailable(p.id, d));
      if (fl.length > 2 && disp.length === week.length) {
        const tira = fl.filter((x) => !lojaFechadaNoDia(un, x));
        const tiraD = tira.find((x) => C.weekday(x) === 0) || tira[tira.length - 1];
        if (!tiraD) continue;
        out.push({ tipo: 'mais', pid: p.id, semana: week[0], dias: fl, texto: `${fl.length} folgas na semana — tirar a folga de ${C.DIAS_SEM[C.weekday(tiraD)].toLowerCase()} ${tiraD.slice(8)}/${tiraD.slice(5, 7)}`,
          aplica: { ...folgas, [p.id]: (folgas[p.id] || []).filter((x) => x !== tiraD) } });
        continue;
      }
      if (disp.length !== week.length) continue; // semana com ferias/afastamento ou antes do inicio: nao cobra folga
      const trab = week.filter((d) => (un.abre || []).includes(C.weekday(d)) && !C.fechadoEm(un, d) && !(folgas[p.id] || []).includes(d)).length;
      if (trab > 5) {
        const nova = melhorDiaFolga({ week, p, pessoas, unidades, folgas, unavailable });
        out.push({ tipo: 'menos', pid: p.id, semana: week[0], texto: nova ? `trabalha ${trab} dias na semana — dar folga ${C.DIAS_SEM[C.weekday(nova)].toLowerCase()} ${nova.slice(8)}/${nova.slice(5, 7)}` : `trabalha ${trab} dias na semana`,
          aplica: nova ? { ...folgas, [p.id]: [...(folgas[p.id] || []), nova].sort() } : null });
      }
    }
  }
  return out;
}

/**
 * Domingo fora do ciclo (folga de domingo a cada 3 semanas, contando o mes anterior). folgasTodas = folgas deste mes
 * juntas com as do mes anterior; donos = datas que este mes pode mudar. Sugestao: trocar o domingo de folga para o certo
 * (na semana que perde o domingo entra uma folga de terca a sexta; na semana que ganha, sai a folga de terca a sabado).
 */
export function cicloDomingo({ weeks, pessoas, unidades, folgas, folgasTodas, unavailable = () => '', inicio = '', ciclo = 3 }) {
  const N = ciclo === 4 ? 4 : 3;
  const out = [];
  const doms = weeks.map((w) => w.find((d) => C.weekday(d) === 0)).filter(Boolean);
  const semanaDe = (d) => weeks.find((w) => w.includes(d));
  for (const p of pessoas) {
    if (p.extra) continue; // v1.45: extra fora do ciclo do domingo
    const un = unidades[p.unidade]; if (!un || !(un.abre || []).includes(0)) continue;
    const todos = (folgasTodas[p.id] || []).filter((d) => C.weekday(d) === 0 && !(inicio && d < inicio)).sort();
    const antes = todos.filter((d) => d < doms[0]);
    if (!antes.length) continue; // sem domingo de folga anterior na 5x2: o gerador ja escolhe o grupo
    let ultimo = antes[antes.length - 1];
    for (const s of doms) {
      const esperado = C.isoAddDays(ultimo, 7 * N);
      const folgou = (folgas[p.id] || []).includes(s);
      if (s < esperado) { if (folgou) { out.push(trocaDomingo({ p, de: s, para: doms.find((x) => x >= esperado && !unavailable(p.id, x)) || null, semanaDe, pessoas, unidades, folgas, unavailable, motivo: `folga domingo ${s.slice(8)}/${s.slice(5, 7)}, mas o último foi ${ultimo.slice(8)}/${ultimo.slice(5, 7)} (antes de ${N} semanas)` })); break; } continue; }
      if (s >= esperado) { // >= : se o certo ja passou (mes anterior), vale o primeiro domingo daqui
        if (folgou) { ultimo = s; continue; }
        if (unavailable(p.id, s) || C.fechadoEm(un, s) || (semanaDe(s) || []).some((d) => C.ehAfastamento(unavailable(p.id, d)))) { ultimo = s; continue; } // ferias/feriado no domingo certo (ou na semana dele): o ciclo segue
        const de = doms.find((x) => x > s && (folgas[p.id] || []).includes(x)) || null;
        out.push(trocaDomingo({ p, de, para: s, semanaDe, pessoas, unidades, folgas, unavailable, motivo: s === esperado ? `o domingo de folga devia ser ${s.slice(8)}/${s.slice(5, 7)} (${N} semanas depois de ${ultimo.slice(8)}/${ultimo.slice(5, 7)})` : `mais de ${N} semanas sem folga de domingo (a última foi ${ultimo.slice(8)}/${ultimo.slice(5, 7)})` }));
        break;
      }
    }
  }
  return out.filter(Boolean);
}

function trocaDomingo({ p, de, para, semanaDe, pessoas, unidades, folgas, unavailable, motivo }) {
  let fl = [...(folgas[p.id] || [])];
  const partes = [];
  if (de) {
    fl = fl.filter((x) => x !== de);
    const w = semanaDe(de); const nova = w && melhorDiaFolga({ week: w, p, pessoas, unidades, folgas: { ...folgas, [p.id]: fl }, unavailable });
    if (nova) fl.push(nova);
    partes.push(`trabalha dom ${de.slice(8)}/${de.slice(5, 7)}${nova ? ` e folga ${C.DIAS_SEM[C.weekday(nova)].toLowerCase()} ${nova.slice(8)}` : ''}`);
  }
  if (para) {
    const w = semanaDe(para);
    const sai = w && fl.find((x) => w.includes(x) && x !== para && [2, 3, 4, 5, 6].includes(C.weekday(x)));
    if (sai) fl = fl.filter((x) => x !== sai);
    fl.push(para);
    partes.push(`folga dom ${para.slice(8)}/${para.slice(5, 7)}${sai ? ` e trabalha ${C.DIAS_SEM[C.weekday(sai)].toLowerCase()} ${sai.slice(8)}` : ''}`);
  }
  if (!partes.length) return null;
  return { tipo: 'domingo', pid: p.id, semana: para || de, texto: `${motivo} — sugestão: ${partes.join('; ')}`, aplica: { ...folgas, [p.id]: [...new Set(fl)].sort() } };
}

/**
 * v1.44 (Marcelo 16/12): domingo em que a pessoa TRABALHA mas, pelo ciclo, devia folgar (ja passou N semanas desde o
 * ultimo domingo de folga, contando o mes anterior). Vai em verde na escala. Devolve Set('pid|data').
 */
export function domingosDevidos({ pessoas, folgasTodas, dias, unavailable = () => '', unidades, inicio = '', ciclo = 3 }) {
  const N = ciclo === 4 ? 4 : 3; const out = new Set();
  const doms = [...new Set(dias)].filter((d) => C.weekday(d) === 0).sort();
  for (const p of pessoas) {
    if (p.extra) continue; // v1.45: extra fora do ciclo do domingo
    const un = unidades[p.unidade]; if (!un || !(un.abre || []).includes(0)) continue;
    const fl = new Set(folgasTodas[p.id] || []);
    const meus = [...fl].filter((d) => C.weekday(d) === 0 && !(inicio && d < inicio)).sort();
    let ultimo = meus.filter((d) => d < (doms[0] || '')).pop() || null;
    for (const s of doms) {
      if (fl.has(s)) { ultimo = s; continue; }
      if (!ultimo || (inicio && s < inicio)) continue;
      if (C.ehAfastamento(unavailable(p.id, s)) || C.fechadoEm(un, s)) { ultimo = s; continue; } // ferias/feriado: o ciclo segue
      if ((Date.parse(s) - Date.parse(ultimo)) / 864e5 >= 7 * N) out.add(`${p.id}|${s}`);
    }
  }
  return out;
}

// v1.44: o grupo do plano vizinho foi feito no ciclo DELE (antes da v1.44 = 3). Se o ciclo mudou, mantem a DATA que o
// plano prometia neste mes (ex.: Igor/Jeferson folgam 17/01) e o ciclo novo continua dali. primeiro: vizinho anterior.
export function grupoNoCiclo(g, mkAlvo, cicloViz, ciclo, primeiro = true) {
  const Nv = cicloViz === 4 ? 4 : 3, N = ciclo === 4 ? 4 : 3;
  if (!(g >= 0 && g < Nv)) return null;
  if (Nv === N) return g;
  const doms = C.semanasDoMes(mkAlvo).flat().filter((d) => d.startsWith(mkAlvo) && C.weekday(d) === 0 && (C.semanaCorrida(C.isoAddDays(d, -6)) + g) % Nv === 0);
  if (!doms.length) return null;
  return gruposDaFolga5x2({ x: [primeiro ? doms[0] : doms[doms.length - 1]] }, N).x;
}

/**
 * v1.48 (30/12): folgas de um EXTRA num conjunto de dias. vem = Set dos dias em que ele vem (null = nenhum).
 * desde: dias antes dessa data ficam como estao (ja passaram). Devolve {folgas, cobre} so desses dias.
 */
export function folgasDoExtra({ dias, vem, atual = [], cobre = {}, desde = '' }) {
  const at = new Set(atual);
  const folgas = dias.filter((d) => (desde && d < desde ? at.has(d) : !(vem && vem.has(d))));
  const co = Object.fromEntries(Object.entries(cobre || {}).filter(([d]) => !dias.includes(d) || (desde && d < desde) || (vem && vem.has(d))));
  return { folgas, cobre: co };
}
/** Extra "parece 5x2" (gravado antes da v1.48, quando o gerador o tratava como funcionario): trabalha > 45% dos dias. */
export const extraPareceCincoPorDois = (dias, atual) => !!atual && dias.filter((d) => !atual.includes(d)).length > dias.length * 0.45;
