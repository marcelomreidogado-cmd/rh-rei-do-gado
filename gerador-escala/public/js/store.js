// Gerador de escala 5x2 — gravação. Só as coleções esc_* (o Firebase motoboy-ddefa é dividido com RH, Caixa e Compras).
export const COL = { usuarios: 'esc_usuarios', unidades: 'esc_unidades', escalas: 'esc_escalas' };
export const DOMINIO = 'escala.reidogado.app';
export const ADMIN_ID = 'admin';
// O Firebase exige 6+ caracteres; o Marcelo quer "admin" para todos (02/12/2026). O texto digitado ganha um
// complemento fixo antes de ir para o Firebase — igual no login e no cadastro.
const comp = (s) => `${String(s)}#5x2`;
export const idToEmail = (id) => `${String(id).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '')}@${DOMINIO}`;

const clean = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));

export function firestoreStore(fb) {
  const db = fb.firestore();
  const ref = (col, id) => db.collection(col).doc(id);
  return {
    kind: 'firestore',
    novoId: (col) => db.collection(col).doc().id,
    async list(col) { const s = await db.collection(col).get(); return s.docs.map((d) => ({ id: d.id, ...d.data() })); },
    async listContem(col, campo, val) { const s = await db.collection(col).where(campo, 'array-contains', val).get(); return s.docs.map((d) => ({ id: d.id, ...d.data() })); },
    async get(col, id) { const d = await ref(col, id).get(); return d.exists ? { id: d.id, ...d.data() } : null; },
    async set(col, id, data, merge = false) { await ref(col, id).set(clean(data), { merge }); },
    async del(col, id) { await ref(col, id).delete(); },
  };
}

export function memoryStore(seed = {}) {
  const cols = new Map();
  const c = (n) => { if (!cols.has(n)) cols.set(n, new Map()); return cols.get(n); };
  for (const [n, docs] of Object.entries(seed)) for (const [id, d] of Object.entries(docs)) c(n).set(id, clean(d));
  const out = (id, d) => ({ id, ...clean(d) });
  const semListaEmLista = (v, onde, dentro = false) => {
    if (Array.isArray(v)) { if (dentro) throw new Error(`Nested arrays are not supported (found in document ${onde})`); v.forEach((x) => semListaEmLista(x, onde, true)); }
    else if (v && typeof v === 'object') Object.values(v).forEach((x) => semListaEmLista(x, onde, false));
  };
  let n = 0;
  return {
    kind: 'memory',
    novoId: () => 'm' + Date.now().toString(36) + (n++),
    async list(col) { return [...c(col)].map(([id, d]) => out(id, d)); },
    async listContem(col, campo, val) { return [...c(col)].filter(([, d]) => (d[campo] || []).includes(val)).map(([id, d]) => out(id, d)); },
    async get(col, id) { return c(col).has(id) ? out(id, c(col).get(id)) : null; },
    async set(col, id, data, merge = false) { semListaEmLista(data, `${col}/${id}`); c(col).set(id, merge ? { ...(c(col).get(id) || {}), ...clean(data) } : clean(data)); },
    async del(col, id) { c(col).delete(id); },
  };
}

const MSG = { 'auth/wrong-password': 'ID ou senha incorretos.', 'auth/user-not-found': 'ID ou senha incorretos.', 'auth/invalid-credential': 'ID ou senha incorretos.', 'auth/invalid-login-credentials': 'ID ou senha incorretos.', 'auth/invalid-email': 'ID inválido (use letras, números, ponto ou traço).', 'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.', 'auth/network-request-failed': 'Sem conexão com a internet.', 'auth/user-disabled': 'Usuário desativado.', 'auth/weak-password': 'Senha fraca: use pelo menos 6 caracteres.', 'auth/email-already-in-use': 'Esse ID já existe.', 'auth/operation-not-allowed': 'Login por e-mail/senha desativado no Firebase.' };
const erro = (e) => new Error(MSG[e.code] || 'Não foi possível (' + (e.code || e.message) + ').');

export function firebaseAuth(fb) {
  const auth = fb.auth();
  return {
    async init() { try { await auth.setPersistence(fb.auth.Auth.Persistence.LOCAL); } catch (e) { /* segue */ } },
    async signIn(id, pass) {
      try { await auth.signInWithEmailAndPassword(idToEmail(id), comp(pass)); }
      catch (e) {
        // 1º acesso do administrador: a conta "admin" ainda não existe → cria com o que foi digitado
        if (String(id).trim().toLowerCase() === ADMIN_ID && ['auth/user-not-found', 'auth/invalid-credential', 'auth/invalid-login-credentials'].includes(e.code)) {
          try { await auth.createUserWithEmailAndPassword(idToEmail(id), comp(pass)); return; }
          catch (e2) { if (e2.code !== 'auth/email-already-in-use') throw erro(e2); }
        }
        throw erro(e);
      }
    },
    signOut() { return auth.signOut(); },
    onChange(cb) { return auth.onAuthStateChanged((u) => cb(u ? { uid: u.uid, id: (u.email || '').split('@')[0] } : null)); },
    /** Cria o login de um gerente sem derrubar a sessão atual. Se o ID já existe e a senha confere, devolve o uid (reativação). */
    async criarUsuario(id, pass) {
      const app2 = fb.apps.find((a) => a.name === 'cadastro') || fb.initializeApp(fb.app().options, 'cadastro');
      const a2 = app2.auth();
      try { await a2.setPersistence(fb.auth.Auth.Persistence.NONE); } catch (e) { /* segue */ }
      try { const r = await a2.createUserWithEmailAndPassword(idToEmail(id), comp(pass)); const uid = r.user.uid; await a2.signOut(); return uid; }
      catch (e) {
        if (e.code === 'auth/email-already-in-use') {
          try { const r = await a2.signInWithEmailAndPassword(idToEmail(id), comp(pass)); const uid = r.user.uid; await a2.signOut(); return uid; }
          catch (e2) { throw new Error('Esse ID já existe com outra senha. Use outro ID.'); }
        }
        throw erro(e);
      }
    },
  };
}

export function memoryAuth() {
  let cb = () => {}, cur = null;
  const users = { admin: { pass: 'admin', uid: 'demo-admin' }, gerente: { pass: 'gerente', uid: 'demo-gerente' } };
  return {
    async init() {},
    async signIn(id, pass) { const k = String(id).trim().toLowerCase(), u = users[k]; if (u && u.pass === pass) { cur = { uid: u.uid, id: k }; cb(cur); return; } throw new Error('ID ou senha incorretos.'); },
    async criarUsuario(id, pass) { const k = String(id).trim().toLowerCase(); if (users[k]) { if (users[k].pass === pass) return users[k].uid; throw new Error('Esse ID já existe com outra senha. Use outro ID.'); } users[k] = { pass, uid: 'demo-' + k }; return users[k].uid; },
    async signOut() { cur = null; cb(null); },
    onChange(f) { cb = f; setTimeout(() => f(cur), 0); },
  };
}
