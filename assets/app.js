/* =====================================================================
   ESCOLA BE SMART · aplicação do aluno
   Sem framework e sem etapa de build: edite e publique.
   Todo dado persistente vive no Supabase, protegido por RLS.
   ===================================================================== */
(function () {
'use strict';

const CFG = window.ESCOLA_CONFIG || {};
const $app = document.getElementById('app');
const NOT_CONFIGURED = !CFG.supabaseUrl || !CFG.supabaseAnonKey || /COLE_AQUI/.test(CFG.supabaseUrl + CFG.supabaseAnonKey);
const sb = NOT_CONFIGURED ? null : window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'escola-besmart-auth' }
});
const LINK_SEC = (CFG.validadeLinkMin || 60) * 60;

/* ---------------------------------------------------------- utilidades */
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtMin = (sec) => { sec = Math.round(sec || 0); if (!sec) return ''; const m = Math.floor(sec / 60), s = sec % 60; return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
const fmtWork = (min) => !min ? 'A definir' : min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}` : `${min} min`;
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('pt-BR') : '';
const fmtDateTime = (d) => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const pad2 = (n) => String(n).padStart(2, '0');
const firstName = (n) => (n || '').trim().split(/\s+/)[0] || '';
const initials = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};

function toast(msg, ms = 3200) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
const ERR = {
  EMAIL_NAO_AUTORIZADO: 'Este e-mail não está cadastrado na Escola. Fale com a administração.',
  LIMITE_TENTATIVAS: 'O limite de tentativas desta avaliação foi atingido.',
  SEM_ACESSO: 'Este conteúdo não está liberado para o seu perfil.',
  SEM_PERMISSAO: 'Ação permitida apenas para administradores.',
  TENTATIVA_ENCERRADA: 'Esta tentativa já foi enviada.',
  QUIZ_SEM_QUESTOES: 'Esta avaliação ainda não tem questões.',
  NAO_PODE_REMOVER_PROPRIO_ADMIN: 'Não é possível remover o próprio acesso de administrador.',
  EMAIL_INVALIDO: 'E-mail inválido.'
};
function errMsg(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e || 'Erro inesperado');
  for (const k in ERR) if (m.includes(k)) return ERR[k];
  if (/Database error saving new user/i.test(m)) return ERR.EMAIL_NAO_AUTORIZADO;
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(m)) return 'Confirme o e-mail pelo link enviado antes de entrar.';
  if (/User already registered/i.test(m)) return 'Este e-mail já tem acesso. Use "Entrar" ou "Esqueci a senha".';
  if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (/rate limit/i.test(m)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet.';
  return m;
}
async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}
async function rpc(fn, args) { return q(sb.rpc(fn, args || {})); }

function modal(html, opts = {}) {
  const m = document.getElementById('modal');
  const card = m.querySelector('.modal-card');
  card.className = 'modal-card' + (opts.wide ? ' wide' : '');
  card.innerHTML = html;
  m.hidden = false;
  const close = () => { m.hidden = true; card.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  m.onclick = (e) => { if (e.target === m) close(); };
  card.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
  const first = card.querySelector('input,select,textarea,button');
  if (first) setTimeout(() => first.focus(), 30);
  return { card, close };
}
function confirmBox(text, okLabel = 'Confirmar') {
  return new Promise(res => {
    const { card, close } = modal(`<div class="modal-head"><div class="h2">${esc(text)}</div></div>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="mOk">${esc(okLabel)}</button></div>`);
    card.querySelector('#mOk').onclick = () => { close(); res(true); };
    card.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => res(false)));
  });
}

/* ---------------------------------------------------------- tema */
function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); store.set('escola-tema', t); }
applyTheme(store.get('escola-tema') || 'light');
document.getElementById('btnTheme').onclick = () => applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');

/* ---------------------------------------------------------- estado */
const S = { session: null, profile: null, groups: [], cat: null, catAt: 0, sid: null, hb: null };
window.Escola = { S, sb, esc, q, rpc, toast, modal, confirmBox, errMsg, fmtDate, fmtDateTime, fmtMin, fmtWork, pad2, uuid, render: () => route(), loadCatalog: () => loadCatalog(), invalidate: () => { S.cat = null; }, LINK_SEC };

/* ---------------------------------------------------------- sessão única */
async function startSessionGuard(isNewLogin) {
  let sid = store.get('escola-sid');
  if (isNewLogin || !sid) { sid = uuid(); store.set('escola-sid', sid); await rpc('claim_session', { p_sid: sid }).catch(() => { }); }
  S.sid = sid;
  clearInterval(S.hb);
  S.hb = setInterval(checkSession, 60000);
}
async function checkSession() {
  if (!S.session || !S.sid) return;
  try {
    const st = await rpc('check_session', { p_sid: S.sid });
    if (st === 'outra_sessao') { await forceLogout('Sua conta foi aberta em outro dispositivo. Por segurança, esta sessão foi encerrada.'); }
    else if (st === 'inativo') { await forceLogout('Seu acesso à Escola está desativado. Fale com a administração.'); }
  } catch (e) { /* sem rede: tenta de novo no próximo ciclo */ }
}
async function forceLogout(msg) {
  clearInterval(S.hb);
  store.del('escola-sid');
  await sb.auth.signOut().catch(() => { });
  S.session = null; S.profile = null; S.cat = null;
  store.set('escola-aviso', msg);
  location.hash = '#/entrar';
}

/* ---------------------------------------------------------- catálogo e progresso do usuário */
async function loadCatalog(force) {
  if (S.cat && !force && Date.now() - S.catAt < 60000) return S.cat;
  const uid = S.profile.id;
  const [courses, modules, lessons, quizzes, trails, trailCourses, progress, enroll, attempts, certs, libs] = await Promise.all([
    q(sb.from('courses').select('*').order('sort')),
    q(sb.from('modules').select('*').order('sort')),
    q(sb.from('lessons').select('id,module_id,course_id,title,description,duration_sec,sort,video_path').order('sort')),
    q(sb.from('quizzes').select('*').order('sort')),
    q(sb.from('trails').select('*').order('sort')),
    q(sb.from('trail_courses').select('*').order('sort')),
    q(sb.from('lesson_progress').select('*').eq('user_id', uid)),
    q(sb.from('enrollments').select('*').eq('user_id', uid)),
    q(sb.from('quiz_attempts').select('id,quiz_id,course_id,started_at,finished_at,score_pct,passed,correct_count,total').eq('user_id', uid).order('started_at')),
    q(sb.from('certificates').select('*').eq('user_id', uid)),
    q(sb.from('library_pages').select('id,slug,section,title,summary,status,related_course_id,sort').order('sort'))
  ]);
  const cat = { courses, modules, lessons, quizzes, trails, trailCourses, progress, enroll, attempts, certs, libs };
  cat.byCourse = {};
  courses.forEach(c => {
    const mods = modules.filter(m => m.course_id === c.id).sort((a, b) => a.sort - b.sort);
    const items = [];
    mods.forEach(m => {
      const ls = lessons.filter(l => l.module_id === m.id).sort((a, b) => a.sort - b.sort);
      ls.forEach(l => {
        items.push({ type: 'aula', id: l.id, ref: l, module: m });
        quizzes.filter(z => z.lesson_id === l.id).forEach(z => items.push({ type: 'quiz', id: z.id, ref: z, module: m }));
      });
      quizzes.filter(z => z.module_id === m.id && !z.lesson_id && z.kind !== 'final').sort((a, b) => a.sort - b.sort)
        .forEach(z => items.push({ type: 'quiz', id: z.id, ref: z, module: m }));
    });
    quizzes.filter(z => z.course_id === c.id && z.kind === 'final').forEach(z => items.push({ type: 'quiz', id: z.id, ref: z, module: null, final: true }));
    items.forEach(it => { it.done = isDone(cat, it); });
    const counted = items.filter(it => it.type === 'aula' || it.ref.required);
    const done = counted.filter(it => it.done).length;
    const en = enroll.find(e => e.course_id === c.id);
    const secs = progress.filter(p => p.course_id === c.id).reduce((a, p) => a + (p.time_spent_sec || 0), 0);
    const totalDur = lessons.filter(l => l.course_id === c.id).reduce((a, l) => a + (l.duration_sec || 0), 0);
    cat.byCourse[c.id] = { course: c, modules: mods, items, done, total: counted.length, pct: counted.length ? Math.round(done * 100 / counted.length) : 0, enroll: en, secs, totalDur, cert: certs.find(x => x.course_id === c.id) };
  });
  S.cat = cat; S.catAt = Date.now();
  return cat;
}
function isDone(cat, it) {
  if (it.type === 'aula') return !!cat.progress.find(p => p.lesson_id === it.id && p.completed);
  return !!cat.attempts.find(a => a.quiz_id === it.id && a.passed);
}
function nextItem(info) {
  const items = info.items;
  if (!items.length) return null;
  const en = info.enroll;
  if (en && en.last_lesson_id) {
    const i = items.findIndex(x => x.id === en.last_lesson_id);
    if (i >= 0 && !items[i].done && !isLocked(info, items[i])) return items[i];
    const after = items.slice(Math.max(i, 0)).find(x => !x.done && !isLocked(info, x));
    if (after) return after;
  }
  return items.find(x => !x.done && !isLocked(info, x)) || items.find(x => !x.done) || items[0];
}
function itemHref(courseId, it) { return it.type === 'aula' ? `#/aula/${courseId}/${it.id}` : `#/quiz/${it.id}`; }
// Módulo com data: devolve quando abre (texto) ou null se já está aberto
function moduleWait(info, m) {
  if (!m) return null;
  let at = m.abre_em ? new Date(m.abre_em).getTime() : 0;
  if (m.abre_apos_dias) {
    if (!info.enroll || !info.enroll.started_at) return `abre ${m.abre_apos_dias} dia(s) depois que você começar o curso`;
    const d = new Date(info.enroll.started_at); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + m.abre_apos_dias);
    at = Math.max(at, d.getTime());
  }
  return at > Date.now() ? `abre em ${fmtDateTime(at)}` : null;
}
const lockMsg = (info, it) => { const w = moduleWait(info, it.module); return w ? `Este módulo ${w}.` : 'Conclua as etapas anteriores para liberar.'; };
function isLocked(info, it) {
  if (S.profile.role === 'admin') return false;
  if (moduleWait(info, it.module)) return true;
  if (!info.course.sequential) return false;
  const i = info.items.indexOf(it);
  return info.items.slice(0, i).some(x => !x.done && (x.type === 'aula' || x.ref.required));
}
function courseStatus(info) {
  if (info.enroll && info.enroll.completed_at) return 'concluido';
  if (info.enroll || info.done > 0) return 'andamento';
  return 'novo';
}

/* ---------------------------------------------------------- arquivos protegidos */
const urlCache = {};
async function signedUrl(path, opts) {
  const key = path + JSON.stringify(opts || {});
  const c = urlCache[key];
  if (c && c.exp > Date.now() + 60000) return c.url;
  const { data, error } = await sb.storage.from('conteudo').createSignedUrl(path, LINK_SEC, opts);
  if (error) throw error;
  urlCache[key] = { url: data.signedUrl, exp: Date.now() + LINK_SEC * 1000 };
  return data.signedUrl;
}
window.Escola.signedUrl = signedUrl;
async function downloadFile(path, name, detail) {
  try {
    const url = await signedUrl(path, { download: name || true });
    rpc('log_event', { p_event: 'baixou_material', p_detail: Object.assign({ arquivo: path }, detail || {}) }).catch(() => { });
    const a = document.createElement('a'); a.href = url; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { toast(errMsg(e)); }
}
window.Escola.downloadFile = downloadFile;
window.Escola.showResult = (...a) => showResult(...a);

/* ---------------------------------------------------------- navegação */
const NAV = [
  ['#/', 'Início'], ['#/cursos', 'Cursos'], ['#/trilhas', 'Trilhas'], ['#/encontros', 'Encontros'], ['#/biblioteca', 'Biblioteca'], ['#/aprendizado', 'Meu aprendizado']
];
function renderChrome() {
  const top = document.getElementById('topbar');
  const logged = !!(S.session && S.profile);
  top.hidden = !logged;
  if (!logged) return;
  const nav = NAV.concat(S.profile.role === 'admin' || S.rk ? [['#/ranking', 'Ranking']] : [], S.lidera ? [['#/equipe', 'Minha equipe']] : [], S.profile.role === 'admin' ? [['#/admin', 'Administração']] : []);
  const cur = location.hash || '#/';
  const isOn = (h) => h === '#/' ? (cur === '#/' || cur === '' || cur === '#') : cur.startsWith(h);
  document.getElementById('mainnav').innerHTML = nav.map(([h, t]) => `<a href="${h}" class="${isOn(h) ? 'on' : ''}">${t}</a>`).join('');
  document.getElementById('drawer').innerHTML = `<span class="kicker">Escola be.smart</span>` + nav.map(([h, t]) => `<a href="${h}" class="${isOn(h) ? 'on' : ''}">${t}</a>`).join('') +
    `<span class="kicker">Conta</span><a href="#/perfil">Meu perfil</a><a href="#/sair">Sair</a>`;
  document.getElementById('avatar').textContent = initials(S.profile.full_name);
  document.getElementById('userName').textContent = firstName(S.profile.full_name);
}
const drawer = document.getElementById('drawer'), drawerBg = document.getElementById('drawerBg');
document.getElementById('btnMenu').onclick = () => { drawer.hidden = false; drawerBg.hidden = false; };
const closeDrawer = () => { drawer.hidden = true; drawerBg.hidden = true; };
drawerBg.onclick = closeDrawer; document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); }); drawer.addEventListener('click', e => { if (e.target.closest('a')) closeDrawer(); });
const userDrop = document.getElementById('userDrop');
document.getElementById('btnUser').onclick = (e) => { e.stopPropagation(); userDrop.hidden = !userDrop.hidden; };
document.addEventListener('click', () => { userDrop.hidden = true; });
document.getElementById('btnLogout').onclick = () => { location.hash = '#/sair'; };

let leaveHook = null;   // chamado ao sair da tela atual (ex.: salvar progresso do vídeo)
window.Escola.onLeave = (fn) => { leaveHook = fn; };

const ROUTES = [];
function on(pattern, fn, opts = {}) { ROUTES.push({ re: new RegExp('^' + pattern.replace(/:\w+/g, '([^/]+)') + '$'), fn, opts }); }
window.Escola.on = on;

async function route() {
  if (leaveHook) { try { await leaveHook(); } catch (e) { } leaveHook = null; }
  const hash = (location.hash || '#/').replace(/^#/, '') || '/';
  const path = hash.split('?')[0];
  if (NOT_CONFIGURED) return viewSetup();
  const pub = ['/entrar', '/primeiro-acesso', '/recuperar', '/nova-senha'];
  if (!S.session && !pub.includes(path)) { location.hash = '#/entrar'; return; }
  if (S.session && !S.profile && path !== '/sair' && path !== '/nova-senha') {
    await loadProfile();
    if (!S.profile) return;
  }
  renderChrome();
  for (const r of ROUTES) {
    const m = path.match(r.re);
    if (m) {
      if (r.opts.admin && S.profile.role !== 'admin') { location.hash = '#/'; return; }
      window.scrollTo(0, 0);
      $app.classList.add('is-loading');
      try { await r.fn(...m.slice(1).map(decodeURIComponent)); }
      catch (e) { console.error(e); $app.innerHTML = `<div class="wrap"><div class="empty"><div class="h2">Não foi possível carregar esta página</div><p class="muted" style="margin-top:8px">${esc(errMsg(e))}</p><p style="margin-top:16px"><a class="btn btn-secondary" href="#/">Voltar ao início</a></p></div></div>`; }
      $app.classList.remove('is-loading');
      $app.focus({ preventScroll: true });
      if (window.Escola.sino) window.Escola.sino();
      return;
    }
  }
  location.hash = '#/';
}
window.addEventListener('hashchange', route);

async function loadProfile() {
  const uid = S.session.user.id;
  const { data, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle();
  if (error || !data) { await forceLogout('Não encontramos seu cadastro na Escola. Fale com a administração.'); return; }
  if (!data.active) { await forceLogout('Seu acesso à Escola está desativado. Fale com a administração.'); return; }
  S.profile = data;
  const gs = await q(sb.from('profile_groups').select('group_id, groups(name)').eq('profile_id', uid)).catch(() => []);
  S.groups = gs.map(g => g.groups && g.groups.name).filter(Boolean);
  // Vínculo com o Ranking dos comerciais (null se a pessoa não estiver no ranking)
  S.rk = await q(sb.from('ranking_vinculos').select('nome,papel').eq('profile_id', uid).maybeSingle()).catch(() => null);
  // Lidera algum grupo? (mostra Minha equipe)
  S.lidera = (await q(sb.from('lideres').select('group_id').eq('profile_id', uid)).catch(() => [])).length > 0;
}

/* ---------------------------------------------------------- telas sem login */
function viewSetup() {
  document.getElementById('topbar').hidden = true;
  $app.innerHTML = `<div class="wrap" style="max-width:760px"><span class="kicker">Configuração pendente</span>
  <h1 class="h1" style="margin-top:8px">Falta conectar a Escola ao Supabase</h1><hr class="rule">
  <p class="lead">Abra o arquivo <b>config.js</b> e preencha a URL do projeto e a chave <b>anon</b> (Supabase, Settings, API). Depois publique o site de novo.</p></div>`;
}
function authShell(inner) {
  document.getElementById('topbar').hidden = true;
  $app.innerHTML = `<div class="auth"><section class="auth-side"><img src="assets/logo-branca.png" alt="be.smart">
    <div><span class="kicker">Escola be.smart</span><div class="display">Aprender, praticar, vender melhor.</div><hr class="rule"><p>A escola corporativa da Be Smart: cursos, trilhas, avaliações e o Playbook em um só lugar.</p></div>
    <span class="foot">Uso interno · Rede Be Smart</span></section>
    <section class="auth-main"><div class="auth-box">${inner}</div></section></div>`;
}
on('/entrar', async () => {
  if (S.session) { location.hash = '#/'; return; }
  const aviso = store.get('escola-aviso'); store.del('escola-aviso');
  authShell(`<span class="kicker">Acesso do colaborador</span><h1 class="h1">Entrar</h1>
    ${aviso ? `<div class="form-error">${esc(aviso)}</div>` : ''}<div id="err"></div>
    <form id="f" novalidate><div class="field"><label for="em">E-mail</label><input class="input" id="em" type="email" autocomplete="username" required></div>
    <div class="field"><label for="pw">Senha</label><input class="input" id="pw" type="password" autocomplete="current-password" required></div>
    <button class="btn btn-primary btn-block" type="submit">Entrar</button></form>
    <div class="auth-links"><a href="#/primeiro-acesso">Primeiro acesso</a><a href="#/recuperar">Esqueci a senha</a></div>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email: document.getElementById('em').value.trim().toLowerCase(), password: document.getElementById('pw').value });
      if (error) throw error;
      S.session = data.session; S.profile = null; S.cat = null;
      await loadProfile();
      if (!S.profile) return;
      await startSessionGuard(true);
      location.hash = '#/';
    } catch (err) { document.getElementById('err').innerHTML = `<div class="form-error">${esc(errMsg(err))}</div>`; btn.disabled = false; }
  };
});
on('/primeiro-acesso', async () => {
  authShell(`<span class="kicker">Primeiro acesso</span><h1 class="h1">Criar senha</h1>
    <p class="muted" style="margin:-8px 0 24px">Use o e-mail que a administração cadastrou na Escola.</p><div id="err"></div>
    <form id="f" novalidate><div class="field"><label for="em">E-mail corporativo</label><input class="input" id="em" type="email" autocomplete="username" required></div>
    <div class="field"><label for="pw">Senha (mínimo 8 caracteres)</label><input class="input" id="pw" type="password" autocomplete="new-password" minlength="8" required></div>
    <div class="field"><label for="pw2">Repita a senha</label><input class="input" id="pw2" type="password" autocomplete="new-password" required></div>
    <button class="btn btn-primary btn-block" type="submit">Criar acesso</button></form>
    <div class="auth-links"><a href="#/entrar">Já tenho acesso</a></div>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    const em = document.getElementById('em').value.trim().toLowerCase(), pw = document.getElementById('pw').value;
    const show = (m) => document.getElementById('err').innerHTML = `<div class="form-error">${esc(m)}</div>`;
    if (pw.length < 8) return show('A senha precisa ter pelo menos 8 caracteres.');
    if (pw !== document.getElementById('pw2').value) return show('As senhas não conferem.');
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try {
      const { data, error } = await sb.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('User already registered');
      if (!data.session) {
        authShell(`<span class="kicker">Quase lá</span><h1 class="h1">Confirme seu e-mail</h1><p class="lead">Enviamos um link para <b>${esc(em)}</b>. Abra o link para ativar o acesso e depois entre com sua senha.</p><div class="auth-links"><a href="#/entrar">Ir para o login</a></div>`);
        return;
      }
      S.session = data.session; S.profile = null;
      await loadProfile(); if (!S.profile) return;
      await startSessionGuard(true);
      location.hash = '#/';
    } catch (err) { show(errMsg(err)); btn.disabled = false; }
  };
});
on('/recuperar', async () => {
  authShell(`<span class="kicker">Recuperar acesso</span><h1 class="h1">Esqueci a senha</h1><div id="err"></div>
    <form id="f"><div class="field"><label for="em">E-mail</label><input class="input" id="em" type="email" required></div>
    <button class="btn btn-primary btn-block" type="submit">Enviar link</button></form><div class="auth-links"><a href="#/entrar">Voltar</a></div>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await q(sb.auth.resetPasswordForEmail(document.getElementById('em').value.trim().toLowerCase(), { redirectTo: location.origin + location.pathname }));
      document.getElementById('err').innerHTML = `<div class="notice" style="margin-bottom:16px">Se o e-mail estiver cadastrado, o link chega em alguns minutos.</div>`;
    } catch (err) { document.getElementById('err').innerHTML = `<div class="form-error">${esc(errMsg(err))}</div>`; }
  };
});
on('/nova-senha', async () => {
  authShell(`<span class="kicker">Recuperar acesso</span><h1 class="h1">Nova senha</h1><div id="err"></div>
    <form id="f"><div class="field"><label for="pw">Nova senha</label><input class="input" id="pw" type="password" minlength="8" autocomplete="new-password" required></div>
    <button class="btn btn-primary btn-block" type="submit">Salvar senha</button></form>`);
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault();
    const pw = document.getElementById('pw').value;
    if (pw.length < 8) { document.getElementById('err').innerHTML = `<div class="form-error">A senha precisa ter pelo menos 8 caracteres.</div>`; return; }
    try { await q(sb.auth.updateUser({ password: pw })); toast('Senha atualizada'); S.profile = null; await loadProfile(); if (S.profile) { await startSessionGuard(true); location.hash = '#/'; } }
    catch (err) { document.getElementById('err').innerHTML = `<div class="form-error">${esc(errMsg(err))}</div>`; }
  };
});
on('/sair', async () => {
  rpc('log_event', { p_event: 'logout' }).catch(() => { });
  clearInterval(S.hb); store.del('escola-sid');
  await sb.auth.signOut().catch(() => { });
  S.session = null; S.profile = null; S.cat = null;
  location.hash = '#/entrar';
});

/* ---------------------------------------------------------- componentes */
function coverHtml(info, idx) {
  const c = info.course;
  const style = idx % 2 === 0 ? 'tinta' : 'claro';
  const photo = c.cover_path ? `<img class="photo" data-cover="${esc(c.cover_path)}" alt="">` : '';
  return `<div class="cover ${style}">${photo}<span class="num">${pad2(idx + 1)}</span><span class="cat">${esc(c.category || 'Curso')}</span>
    ${photo ? '' : `<img class="sym" src="assets/simbolo.png" alt="">`}</div>`;
}
function hydrateCovers(root) {
  (root || document).querySelectorAll('img[data-cover]').forEach(async img => {
    try { img.src = await signedUrl(img.dataset.cover); } catch (e) { img.remove(); }
  });
}
function courseCard(info, idx) {
  const c = info.course, st = courseStatus(info);
  const lbl = st === 'concluido' ? '<span class="chip solid">Concluído</span>' : st === 'andamento' ? '<span class="chip">Em andamento</span>' : '<span class="chip ink">Novo</span>';
  const nl = info.items.filter(i => i.type === 'aula').length;
  return `<a class="course-card" href="#/curso/${c.id}">${coverHtml(info, idx)}
    <div class="course-body"><div class="row" style="gap:8px">${lbl}${!c.published ? '<span class="chip ink">Rascunho</span>' : ''}</div>
    <div class="h3">${esc(c.title)}</div><p>${esc(c.subtitle || '')}</p>
    <div class="course-foot"><div class="row" style="gap:0"><span class="pill">${nl} aulas</span><span class="pill">${fmtWork(c.workload_minutes)}</span></div>
    <div class="bar" aria-label="Progresso ${info.pct}%"><span style="width:${info.pct}%"></span></div><span class="meta">${info.pct}% concluído</span></div></div></a>`;
}
function courseIndex(cat, id) { return cat.courses.findIndex(c => c.id === id); }

/* ---------------------------------------------------------- INÍCIO */
on('/', async () => {
  const cat = await loadCatalog(true);
  const infos = cat.courses.map(c => cat.byCourse[c.id]);
  const going = infos.filter(i => courseStatus(i) === 'andamento');
  const doneC = infos.filter(i => courseStatus(i) === 'concluido');
  const last = cat.enroll.slice().sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).map(e => cat.byCourse[e.course_id]).find(i => i && courseStatus(i) !== 'concluido');
  const hours = (cat.progress.reduce((a, p) => a + (p.time_spent_sec || 0), 0) / 3600);
  const nx = last && nextItem(last);
  const secs = {};
  cat.libs.forEach(l => (secs[l.section] = secs[l.section] || []).push(l));
  $app.innerHTML = `<div class="wrap">
    <section class="hero"><div><span class="kicker">Escola be.smart</span>
      <h1 class="display">Olá, ${esc(firstName(S.profile.full_name))}</h1>
      <p>${last ? 'Seu próximo passo está pronto. Continue de onde parou.' : 'Escolha um curso e comece. Seu progresso fica salvo na sua conta.'}</p>
      <div class="row" style="margin-top:24px">${nx ? `<a class="btn btn-primary" href="${itemHref(last.course.id, nx)}">Continuar curso</a>` : `<a class="btn btn-primary" href="#/cursos">Ver cursos</a>`}<a class="btn btn-secondary" href="#/biblioteca">Abrir Biblioteca</a></div></div>
    </section>
    <section class="section"><div class="grid g4">
      <div class="card soft stat"><div class="n">${going.length}</div><div class="l">cursos em andamento</div></div>
      <div class="card soft stat"><div class="n">${doneC.length}</div><div class="l">cursos concluídos</div></div>
      <div class="card soft stat"><div class="n">${cat.certs.length}</div><div class="l">certificados</div></div>
      <div class="card soft stat"><div class="n">${hours.toFixed(1).replace('.', ',')}</div><div class="l">horas de estudo</div></div></div></section>
    ${last && nx ? `<section class="section"><span class="kicker">01 · Continue de onde parou</span>
      <div class="card continue" style="margin-top:16px"><div class="ring" style="--p:${last.pct}"><div><b>${last.pct}%</b><small>concluído</small></div></div>
      <div><div class="meta">${esc(last.course.title)}</div><div class="h2" style="margin-top:4px">${esc(nx.ref.title)}</div><div class="muted">${nx.module ? esc(nx.module.title) : 'Avaliação final'}</div></div>
      <a class="btn btn-primary" href="${itemHref(last.course.id, nx)}">Continuar</a></div></section>` : ''}
    <section class="section"><div class="section-head"><div><span class="kicker">${last ? '02' : '01'} · Cursos</span><h2 class="h1" style="margin-top:8px">Cursos disponíveis</h2></div><a href="#/cursos">Ver catálogo</a></div>
      <div class="grid gauto">${infos.map((i, k) => courseCard(i, k)).join('') || '<div class="empty">Nenhum curso liberado para o seu perfil ainda.</div>'}</div></section>
    ${cat.trails.length ? `<section class="section"><div class="section-head"><div><span class="kicker">${last ? '03' : '02'} · Trilhas</span><h2 class="h1" style="margin-top:8px">Trilhas de aprendizagem</h2></div><a href="#/trilhas">Ver trilhas</a></div>
      <div class="grid g2">${cat.trails.map(t => trailCard(cat, t)).join('')}</div></section>` : ''}
    <section class="section"><div class="section-head"><div><span class="kicker">Playbook</span><h2 class="h1" style="margin-top:8px">Biblioteca</h2></div><a href="#/biblioteca">Ver tudo</a></div>
      <div class="grid g3">${Object.keys(secs).slice(0, 6).map(s => `<div class="card"><span class="kicker">${esc(s)}</span><ul class="list-plain" style="margin-top:8px">${secs[s].map(l => `<li><a href="#/biblioteca/${l.slug}">${esc(l.title)}</a> <span class="mini">· ${esc(l.status)}</span></li>`).join('')}</ul></div>`).join('')}</div></section>
  </div>`;
  hydrateCovers($app);
});

function trailCard(cat, t) {
  const cs = cat.trailCourses.filter(x => x.trail_id === t.id).sort((a, b) => a.sort - b.sort).map(x => cat.byCourse[x.course_id]).filter(Boolean);
  const tot = cs.reduce((a, i) => a + i.total, 0), dn = cs.reduce((a, i) => a + i.done, 0);
  const pct = tot ? Math.round(dn * 100 / tot) : 0;
  return `<div class="card"><span class="kicker">Trilha · ${cs.length} cursos</span><div class="h2" style="margin-top:8px">${esc(t.name)}</div><p style="margin-top:8px">${esc(t.description)}</p>
    <ol class="numlist" style="margin-top:16px">${cs.map(i => `<li><span style="flex:1"><a href="#/curso/${i.course.id}">${esc(i.course.title)}</a></span><span class="mini">${i.pct}%</span></li>`).join('')}</ol>
    <div class="bar" style="margin-top:16px"><span style="width:${pct}%"></span></div><div class="meta" style="margin-top:8px">${pct}% da trilha concluída</div></div>`;
}

/* ---------------------------------------------------------- CATÁLOGO */
on('/cursos', async () => {
  const cat = await loadCatalog();
  const cats = [...new Set(cat.courses.map(c => c.category).filter(Boolean))];
  $app.innerHTML = `<div class="wrap"><span class="kicker">Catálogo</span><h1 class="h1" style="margin-top:8px">Todos os cursos</h1><hr class="rule">
    <div class="toolbar"><div class="field" style="flex:1"><label for="fq">Buscar</label><input class="input" id="fq" placeholder="Nome do curso ou assunto"></div>
    <div class="field"><label for="fc">Categoria</label><select class="input" id="fc"><option value="">Todas</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
    <div class="field"><label for="fs">Situação</label><select class="input" id="fs"><option value="">Todas</option><option value="novo">Não iniciados</option><option value="andamento">Em andamento</option><option value="concluido">Concluídos</option></select></div></div>
    <div class="grid gauto" id="list"></div></div>`;
  const draw = () => {
    const t = document.getElementById('fq').value.toLowerCase(), c = document.getElementById('fc').value, s = document.getElementById('fs').value;
    const html = cat.courses.map((co, k) => [co, k]).filter(([co]) => {
      const i = cat.byCourse[co.id];
      return (!t || (co.title + ' ' + co.description + ' ' + co.category).toLowerCase().includes(t)) && (!c || co.category === c) && (!s || courseStatus(i) === s);
    }).map(([co, k]) => courseCard(cat.byCourse[co.id], k)).join('');
    document.getElementById('list').innerHTML = html || '<div class="empty">Nenhum curso encontrado.</div>';
    hydrateCovers(document.getElementById('list'));
  };
  ['fq', 'fc', 'fs'].forEach(id => document.getElementById(id).addEventListener('input', draw));
  draw();
});

on('/trilhas', async () => {
  const cat = await loadCatalog();
  $app.innerHTML = `<div class="wrap"><span class="kicker">Trilhas</span><h1 class="h1" style="margin-top:8px">Trilhas de aprendizagem</h1><hr class="rule">
    <p class="lead">Sequências de cursos pensadas por função. Faça na ordem para aproveitar melhor.</p>
    <div class="grid g2" style="margin-top:32px">${cat.trails.map(t => trailCard(cat, t)).join('') || '<div class="empty">Nenhuma trilha cadastrada.</div>'}</div></div>`;
});

/* ---------------------------------------------------------- CURSO */
on('/curso/:id', async (id) => {
  const cat = await loadCatalog(true);
  const info = cat.byCourse[id];
  if (!info) { $app.innerHTML = `<div class="wrap"><div class="empty">Curso não encontrado ou não liberado para o seu perfil.</div></div>`; return; }
  const c = info.course, nx = nextItem(info), st = courseStatus(info);
  const mats = await q(sb.from('materials').select('*').eq('course_id', id).is('lesson_id', null).order('created_at')).catch(() => []);
  const lib = cat.libs.find(l => l.related_course_id === id);
  const finals = info.items.filter(i => i.final);
  const cta = st === 'concluido' ? 'Rever curso' : st === 'andamento' ? 'Continuar curso' : 'Começar curso';
  $app.innerHTML = `<div class="wrap">
    <a href="#/cursos" class="meta">Cursos</a><span class="meta dot-sep">${esc(c.category)}</span>
    <section class="hero" style="margin-top:16px"><div><span class="kicker">${esc(c.category || 'Curso')} · ${esc(c.level)}</span>
      <h1 class="h1">${esc(c.title)}</h1><p>${esc(c.subtitle)}</p>
      <div class="row" style="margin-top:16px;gap:0"><span class="pill">${info.items.filter(i => i.type === 'aula').length} aulas</span><span class="pill">${info.modules.length} módulos</span><span class="pill">Carga horária: ${fmtWork(c.workload_minutes)}</span>${c.specialist ? `<span class="pill">${esc(c.specialist)}</span>` : ''}</div>
      <div class="row" style="margin-top:24px">${nx ? `<a class="btn btn-primary" href="${itemHref(id, nx)}">${cta}</a>` : ''}${info.cert ? `<a class="btn btn-secondary" href="#/certificado/${info.cert.id}">Ver certificado</a>` : ''}</div></div>
      <div class="ring" style="--p:${info.pct}"><div><b>${info.pct}%</b><small>concluído</small></div></div></section>
    <div class="course-layout"><div>
      <span class="kicker">01 · Sobre o curso</span><p class="lead" style="margin-top:16px">${esc(c.description)}</p>
      ${c.objectives && c.objectives.length ? `<div class="section" style="margin-top:48px"><span class="kicker">02 · Objetivos de aprendizagem</span><ol class="numlist" style="margin-top:16px">${c.objectives.map(o => `<li>${esc(o)}</li>`).join('')}</ol></div>` : ''}
      <div class="section" style="margin-top:48px"><span class="kicker">03 · Conteúdo</span><div style="margin-top:16px">${modulesHtml(info, null, true)}</div></div>
    </div>
    <aside><div class="side-box">
      <div class="card"><span class="kicker">Especialista</span><div class="h3">${esc(c.specialist || 'A definir')}</div><p class="meta">${esc(c.specialist_role || '')}</p></div>
      <div class="card"><span class="kicker">Seu progresso</span><div class="bar" style="margin-top:12px"><span style="width:${info.pct}%"></span></div>
        <p class="meta" style="margin-top:8px">${info.done} de ${info.total} etapas${info.enroll ? ` · início em ${fmtDate(info.enroll.started_at)}` : ''}${info.enroll && info.enroll.completed_at ? ` · concluído em ${fmtDate(info.enroll.completed_at)}` : ''}</p></div>
      ${finals.length ? `<div class="card"><span class="kicker">Avaliação final</span>${finals.map(f => `<div class="h3">${esc(f.ref.title)}</div><p class="meta">Nota mínima ${f.ref.pass_pct}%${f.ref.max_attempts ? ` · até ${f.ref.max_attempts} tentativas` : ''}${f.ref.time_limit_min ? ` · ${f.ref.time_limit_min} min` : ''}</p><p style="margin-top:12px"><a class="btn btn-secondary btn-sm" href="#/quiz/${f.id}">${f.done ? 'Ver resultado' : 'Abrir avaliação'}</a></p>`).join('')}</div>` : ''}
      ${mats.length ? `<div class="card"><span class="kicker">Materiais de apoio</span><ul class="list-plain" style="margin-top:8px">${mats.map(m => `<li><button class="link-btn" data-dl="${esc(m.file_path)}" data-name="${esc(m.title)}">${esc(m.title)}</button></li>`).join('')}</ul></div>` : ''}
      ${lib ? `<div class="card soft"><span class="kicker">No Playbook</span><p style="margin-top:8px">O capítulo original continua disponível para consulta rápida.</p><p style="margin-top:12px"><a href="#/biblioteca/${lib.slug}">Abrir ${esc(lib.title)}</a></p></div>` : ''}
    </div></aside></div></div>`;
  bindModules($app);
  $app.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => downloadFile(b.dataset.dl, b.dataset.name, { curso: id }));
});

function modulesHtml(info, currentId, openAll) {
  const cid = info.course.id;
  const blocks = info.modules.map((m, k) => {
    const its = info.items.filter(i => i.module && i.module.id === m.id);
    const dn = its.filter(i => i.done).length;
    const open = openAll ? k === 0 || its.some(i => i.id === currentId) : its.some(i => i.id === currentId);
    return `<div class="module ${open ? 'open' : ''}"><button class="module-head" type="button" aria-expanded="${open}"><span class="n">${pad2(k + 1)}</span><span class="t">${esc(m.title)}${moduleWait(info, m) ? `<small class="mini" style="display:block">${esc(moduleWait(info, m))}</small>` : ''}</span><span class="c">${dn}/${its.length}</span>
      <svg class="chev" width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 5l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
      <div class="module-items">${its.map(it => itemHtml(info, it, currentId)).join('')}</div></div>`;
  });
  const fin = info.items.filter(i => i.final);
  if (fin.length) blocks.push(`<div class="module open"><div class="module-head"><span class="n">${pad2(info.modules.length + 1)}</span><span class="t">Avaliação final</span></div><div class="module-items">${fin.map(it => itemHtml(info, it, currentId)).join('')}</div></div>`);
  return blocks.join('') || '<div class="empty">Este curso ainda não tem aulas.</div>';
}
function itemHtml(info, it, currentId) {
  const locked = isLocked(info, it);
  const kind = it.type === 'aula' ? (it.ref.video_path ? 'Vídeo' : 'Aula') : (it.final ? 'Avaliação final' : 'Quiz');
  const dur = it.type === 'aula' ? fmtMin(it.ref.duration_sec) : (it.ref.time_limit_min ? it.ref.time_limit_min + ' min' : '');
  return `<a class="item ${it.done ? 'done' : ''} ${it.id === currentId ? 'cur' : ''} ${locked ? 'locked' : ''}" href="${itemHref(info.course.id, it)}">
    <span class="ic"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 6.5L4.5 9L10 3" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    <span class="tt">${esc(it.ref.title)}<small>${kind}${locked ? ' · bloqueado' : ''}</small></span><span class="d">${dur}</span></a>`;
}
function bindModules(root) {
  root.querySelectorAll('button.module-head').forEach(b => b.onclick = () => { const m = b.closest('.module'); m.classList.toggle('open'); b.setAttribute('aria-expanded', m.classList.contains('open')); });
}

/* ---------------------------------------------------------- AULA */
on('/aula/:cid/:lid', async (cid, lid) => {
  const cat = await loadCatalog(true);
  const info = cat.byCourse[cid];
  if (!info) { $app.innerHTML = `<div class="wrap"><div class="empty">Aula não liberada para o seu perfil.</div></div>`; return; }
  const idx = info.items.findIndex(i => i.id === lid);
  const it = info.items[idx];
  if (!it) { location.hash = `#/curso/${cid}`; return; }
  if (isLocked(info, it)) { toast(lockMsg(info, it), 5000); location.hash = `#/curso/${cid}`; return; }
  const lesson = await q(sb.from('lessons').select('id,module_id,course_id,title,description,key_points,video_path,duration_sec,content_html,complete_pct,sort').eq('id', lid).single());
  const [mats, noteRow, rateRow] = await Promise.all([
    q(sb.from('materials').select('*').eq('lesson_id', lid)).catch(() => []),
    q(sb.from('notes').select('*').eq('lesson_id', lid).eq('user_id', S.profile.id).maybeSingle()).catch(() => null),
    q(sb.from('lesson_ratings').select('*').eq('lesson_id', lid).eq('user_id', S.profile.id).maybeSingle()).catch(() => null)
  ]);
  const prog = cat.progress.find(p => p.lesson_id === lid);
  const prev = info.items[idx - 1], next = info.items[idx + 1];
  rpc('log_event', { p_event: 'abriu_aula', p_detail: { aula: lid, curso: cid } }).catch(() => { });

  let media = '';
  if (lesson.video_path) {
    media = `<div class="player" id="player"><video id="vid" playsinline preload="metadata" controls controlsList="nodownload nofullscreen noremoteplayback" disablePictureInPicture></video>
      <div class="wm-tile" id="wmTile"></div><div class="wm" id="wm"></div><button class="fs-btn" id="fsBtn" type="button">Tela cheia</button></div>`;
  } else if (!(lesson.content_html || '').trim()) {
    media = `<div class="player-ext"><span class="kicker">Vídeo da aula</span><div class="h2" style="color:#fff">Vídeo em preparação</div>
      <p>O vídeo desta aula está sendo publicado na Escola. Enquanto isso, estude os pontos-chave abaixo e marque a aula como concluída.</p></div>`;
  }
  const hasText = (lesson.content_html || '').trim().length > 0;
  const kp = lesson.key_points || [];
  $app.innerHTML = `<div class="lesson-layout"><div class="lesson-main">
    <div class="meta"><a href="#/curso/${cid}">${esc(info.course.title)}</a><span class="dot-sep">${esc(it.module ? it.module.title : '')}</span></div>
    <h1 class="h1" style="margin:8px 0 24px">${esc(lesson.title)}</h1>
    ${media}
    ${lesson.description ? `<p class="lead" style="margin-top:24px">${esc(lesson.description)}</p>` : ''}
    <div class="tabs" role="tablist"><button role="tab" data-tab="t1" aria-selected="true">${hasText ? 'Conteúdo' : 'Resumo'}</button><button role="tab" data-tab="t2" aria-selected="false">Materiais${mats.length ? ` (${mats.length})` : ''}</button><button role="tab" data-tab="t3" aria-selected="false">Anotações</button><button role="tab" data-tab="t4" aria-selected="false">Dúvidas</button></div>
    <div data-panel="t1">${hasText ? `<div class="lesson-text">${lesson.content_html}</div>` : ''}
      ${kp.length ? `<span class="kicker" style="margin:${hasText ? '32px' : '0'} 0 16px">${kp.length} pontos-chave</span><ol class="keypoints">${kp.map(k => `<li>${esc(k)}</li>`).join('')}</ol>` : ''}
      ${!hasText && !kp.length ? '<p class="muted">Esta aula não tem resumo em texto.</p>' : ''}</div>
    <div data-panel="t2" hidden>${mats.length ? `<ul class="list-plain">${mats.map(m => `<li><button class="link-btn" data-dl="${esc(m.file_path)}" data-name="${esc(m.title)}">${esc(m.title)}</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum material de apoio nesta aula.</p>'}</div>
    <div data-panel="t3" hidden><div class="field"><label for="note">Suas anotações (só você vê)</label><textarea class="input" id="note" rows="6">${esc(noteRow ? noteRow.body : '')}</textarea></div><button class="btn btn-secondary btn-sm" id="saveNote">Salvar anotação</button> <span class="mini" id="noteSt"></span></div>
    <div data-panel="t4" hidden id="duvidas"></div>
    <div class="row" style="margin-top:32px;justify-content:space-between">
      <div class="rate"><span class="meta">A aula ajudou?</span><button data-rate="1" class="${rateRow && rateRow.value === 1 ? 'on' : ''}">Sim</button><button data-rate="-1" class="${rateRow && rateRow.value === -1 ? 'on' : ''}">Pode melhorar</button></div>
      <div id="doneBox"></div></div>
    <div class="lesson-nav">${prev ? `<a class="btn btn-ghost" href="${itemHref(cid, prev)}">Anterior</a>` : '<span></span>'}${next ? `<a class="btn btn-primary" id="nextBtn" href="${itemHref(cid, next)}">Próxima etapa</a>` : `<a class="btn btn-primary" href="#/curso/${cid}">Voltar ao curso</a>`}</div>
  </div>
  <aside class="lesson-side"><div class="side-head"><span class="kicker">Progresso do curso</span><div class="bar" style="margin-top:12px"><span id="cbar" style="width:${info.pct}%"></span></div><div class="meta" style="margin-top:8px" id="cpct">${info.pct}% · ${info.done} de ${info.total} etapas</div></div>
    ${modulesHtml(info, lid, false)}</aside></div>`;
  bindModules($app);
  $app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    $app.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === b));
    $app.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== b.dataset.tab);
  });
  $app.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => downloadFile(b.dataset.dl, b.dataset.name, { aula: lid }));
  if (window.Escola.montarDuvidas) window.Escola.montarDuvidas(document.getElementById('duvidas'), lid);
  const saveNote = async () => {
    const body = document.getElementById('note').value;
    try { await q(sb.from('notes').upsert({ user_id: S.profile.id, lesson_id: lid, body, updated_at: new Date().toISOString() })); document.getElementById('noteSt').textContent = 'Salvo ' + new Date().toLocaleTimeString('pt-BR', { timeStyle: 'short' }); }
    catch (e) { toast(errMsg(e)); }
  };
  document.getElementById('saveNote').onclick = saveNote;
  document.getElementById('note').addEventListener('blur', saveNote);
  $app.querySelectorAll('[data-rate]').forEach(b => b.onclick = async () => {
    try { await q(sb.from('lesson_ratings').upsert({ user_id: S.profile.id, lesson_id: lid, value: +b.dataset.rate })); $app.querySelectorAll('[data-rate]').forEach(x => x.classList.toggle('on', x === b)); toast('Obrigado pela avaliação'); }
    catch (e) { toast(errMsg(e)); }
  });
  bindChecklists($app);

  const doneBox = document.getElementById('doneBox');
  let completed = !!(prog && prog.completed);
  const paintDone = () => {
    if (completed) doneBox.innerHTML = '<span class="chip solid">Aula concluída</span>';
    else if (lesson.video_path) doneBox.innerHTML = `<span class="meta">Assista pelo menos ${lesson.complete_pct}% para concluir</span>`;
    else doneBox.innerHTML = `<button class="btn btn-secondary btn-sm" id="markDone">Marcar como concluída</button>`;
    const md = document.getElementById('markDone');
    if (md) md.onclick = async () => {
      try { const r = await rpc('track_lesson', { p_lesson: lid, p_position: 0, p_delta: 0, p_duration: 0, p_mark_complete: true }); completed = r.completed; afterProgress(); }
      catch (e) { toast(errMsg(e)); }
    };
  };
  const afterProgress = async () => {
    paintDone();
    if (completed) {
      const c2 = await loadCatalog(true); const i2 = c2.byCourse[cid];
      document.getElementById('cbar').style.width = i2.pct + '%';
      document.getElementById('cpct').textContent = `${i2.pct}% · ${i2.done} de ${i2.total} etapas`;
      const el = $app.querySelector(`.lesson-side .item.cur`); if (el) el.classList.add('done');
      toast('Aula concluída');
    }
  };
  // registra a abertura (cria matrícula e "último ponto")
  rpc('track_lesson', { p_lesson: lid, p_position: prog ? prog.position_sec : 0, p_delta: 0, p_duration: 0, p_mark_complete: false }).catch(() => { });
  paintDone();
  if (lesson.video_path) await setupPlayer(lesson, prog, (r) => { if (r && r.completed && !completed) { completed = true; afterProgress(); } });
});

async function setupPlayer(lesson, prog, onTrack) {
  const v = document.getElementById('vid'), wrap = document.getElementById('player');
  wrap.addEventListener('contextmenu', (e) => e.preventDefault());
  try { v.src = await signedUrl(lesson.video_path); }
  catch (e) { wrap.innerHTML = `<div class="player-ext"><span class="kicker">Vídeo indisponível</span><p>${esc(errMsg(e))}</p></div>`; return; }
  // marca d'água dinâmica com nome, e-mail e data
  const tag = `${S.profile.full_name} · ${S.profile.email} · ${new Date().toLocaleDateString('pt-BR')}`;
  const wm = document.getElementById('wm'); wm.textContent = tag;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='160'><text x='10' y='90' fill='white' font-family='Arial' font-size='14' transform='rotate(-18 210 80)'>${tag.replace(/[<&'"]/g, '')}</text></svg>`;
  document.getElementById('wmTile').style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  const moveWm = () => { wm.style.left = (5 + Math.random() * 55) + '%'; wm.style.top = (8 + Math.random() * 78) + '%'; };
  moveWm(); const wmT = setInterval(moveWm, 7000);
  document.getElementById('fsBtn').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else wrap.requestFullscreen && wrap.requestFullscreen(); };
  v.addEventListener('dblclick', (e) => { e.preventDefault(); document.getElementById('fsBtn').click(); });
  // retoma de onde parou
  v.addEventListener('loadedmetadata', () => { if (prog && prog.position_sec > 5 && prog.position_sec < v.duration - 5) v.currentTime = prog.position_sec; }, { once: true });
  // se o link expirar durante a aula, gera outro e continua do mesmo ponto
  v.addEventListener('error', async () => {
    const t = v.currentTime; delete urlCache[lesson.video_path + '{}'];
    try { v.src = await signedUrl(lesson.video_path); v.currentTime = t; } catch (e) { }
  });
  // contabiliza só o tempo realmente assistido
  let acc = 0, lastT = null;
  v.addEventListener('timeupdate', () => {
    const t = v.currentTime;
    if (lastT != null && !v.paused) { const d = t - lastT; if (d > 0 && d < 1.6) acc += d; }
    lastT = t;
  });
  v.addEventListener('seeking', () => { lastT = null; });
  const flush = async (final) => {
    const delta = Math.floor(acc); if (delta < 1 && !final) return;
    acc -= delta;
    try { const r = await rpc('track_lesson', { p_lesson: lesson.id, p_position: Math.floor(v.currentTime || 0), p_delta: delta, p_duration: Math.floor(v.duration || 0), p_mark_complete: !!final && v.ended }); onTrack(r); }
    catch (e) { acc += delta; }
  };
  const iv = setInterval(() => flush(false), 15000);
  v.addEventListener('pause', () => flush(false));
  v.addEventListener('ended', () => flush(true));
  const onVis = () => { if (document.hidden) { flush(false); } };
  document.addEventListener('visibilitychange', onVis);
  // tecla Print Screen: registra e esconde o vídeo por um instante (efeito limitado, ver documentação)
  const onKey = (e) => { if (e.key === 'PrintScreen') { document.body.classList.add('blur-guard'); setTimeout(() => document.body.classList.remove('blur-guard'), 1500); rpc('log_event', { p_event: 'tentativa_captura', p_detail: { aula: lesson.id } }).catch(() => { }); } };
  document.addEventListener('keyup', onKey);
  window.Escola.onLeave(async () => {
    clearInterval(iv); clearInterval(wmT); document.removeEventListener('visibilitychange', onVis); document.removeEventListener('keyup', onKey);
    v.pause(); await flush(false); v.removeAttribute('src'); v.load();
  });
}

/* checklists dentro das aulas (ex.: checklist da venda MAG), salvos na conta */
function bindChecklists(root) {
  root.querySelectorAll('[data-checklist]').forEach(async box => {
    const key = box.dataset.checklist;
    const inputs = Array.from(box.querySelectorAll('input[type=checkbox]'));
    let state = {};
    try { const row = await q(sb.from('checklist_state').select('data').eq('user_id', S.profile.id).eq('key', key).maybeSingle()); state = (row && row.data) || {}; } catch (e) { }
    const count = box.querySelector('.chk-count');
    const paint = () => { let n = 0; inputs.forEach((b, i) => { b.checked = !!state[i]; b.closest('li').classList.toggle('done', b.checked); if (b.checked) n++; }); if (count) count.textContent = `${n} de ${inputs.length} itens marcados`; };
    let t = null;
    const save = () => { clearTimeout(t); t = setTimeout(() => sb.from('checklist_state').upsert({ user_id: S.profile.id, key, data: state, updated_at: new Date().toISOString() }).then(() => { }), 500); };
    inputs.forEach((b, i) => b.addEventListener('change', () => { state[i] = b.checked ? 1 : 0; paint(); save(); }));
    const clr = box.querySelector('.chk-clear'); if (clr) clr.onclick = () => { state = {}; paint(); save(); };
    paint();
  });
}
window.Escola.bindChecklists = bindChecklists;

/* ---------------------------------------------------------- QUIZ */
on('/quiz/:id', async (id) => {
  const cat = await loadCatalog(true);
  const z = cat.quizzes.find(x => x.id === id);
  if (!z) { $app.innerHTML = `<div class="wrap"><div class="empty">Avaliação não encontrada ou não liberada.</div></div>`; return; }
  const info = cat.byCourse[z.course_id];
  const it = info.items.find(i => i.id === id);
  if (it && isLocked(info, it)) { toast(lockMsg(info, it), 5000); location.hash = `#/curso/${z.course_id}`; return; }
  const atts = cat.attempts.filter(a => a.quiz_id === id && a.finished_at);
  const open = cat.attempts.find(a => a.quiz_id === id && !a.finished_at);
  const best = atts.length ? Math.max(...atts.map(a => +a.score_pct)) : null;
  const last = atts.length ? atts[atts.length - 1] : null;
  const used = atts.length;
  const left = z.max_attempts ? Math.max(z.max_attempts - used, 0) : null;
  const passed = atts.some(a => a.passed);
  const idx = info.items.findIndex(i => i.id === id);
  const next = info.items[idx + 1];
  $app.innerHTML = `<div class="wrap"><div class="quiz-box">
    <div class="meta"><a href="#/curso/${info.course.id}">${esc(info.course.title)}</a><span class="dot-sep">${z.kind === 'final' ? 'Avaliação final' : 'Quiz'}</span></div>
    <h1 class="h1" style="margin-top:8px">${esc(z.title)}</h1><hr class="rule">
    ${z.description ? `<p class="lead">${esc(z.description)}</p>` : ''}
    ${z.modo_voz ? `<div class="notice" style="margin-top:24px"><b>Quiz por voz.</b> A IA lê cada pergunta, você responde falando e ela diz na hora se acertou. Sem alternativas. Use o Chrome, deixe o microfone liberado e fique nesta tela: o tempo de resposta e as saídas da tela ficam registrados.</div>` : ''}
    <div class="grid g4" style="margin-top:24px">
      <div class="card soft stat"><div class="n">${z.pass_pct}%</div><div class="l">nota mínima</div></div>
      <div class="card soft stat"><div class="n">${z.num_questions || '·'}</div><div class="l">${z.num_questions ? 'questões sorteadas' : 'questões do banco'}</div></div>
      <div class="card soft stat"><div class="n">${z.time_limit_min ? z.time_limit_min + "'" : 'Livre'}</div><div class="l">tempo</div></div>
      <div class="card soft stat"><div class="n">${left == null ? used : left}</div><div class="l">${left == null ? 'tentativas feitas' : 'tentativas restantes'}</div></div></div>
    ${best != null ? `<div class="notice" style="margin-top:24px"><b>${passed ? 'Aprovado.' : 'Ainda não aprovado.'}</b> Melhor nota: ${String(best).replace('.', ',')}%. ${z.keep_best ? 'Vale a melhor nota.' : 'Vale a última nota.'}</div>` : ''}
    <div class="row" style="margin-top:32px">
      ${(left === null || left > 0 || open) ? `<button class="btn btn-primary" id="startQ">${open ? 'Retomar tentativa' : used ? 'Fazer nova tentativa' : 'Começar'}</button>` : '<span class="chip ink">Limite de tentativas atingido</span>'}
      ${next && passed ? `<a class="btn btn-secondary" href="${itemHref(info.course.id, next)}">Próxima etapa</a>` : ''}
      <a class="btn btn-ghost" href="#/curso/${info.course.id}">Voltar ao curso</a></div>
    ${atts.length ? `<div class="section" style="margin-top:48px"><span class="kicker">Histórico de tentativas</span><div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>#</th><th>Data</th><th class="num">Acertos</th><th class="num">Nota</th><th>Situação</th></tr></thead><tbody>
      ${atts.map((a, k) => `<tr><td>${k + 1}</td><td>${fmtDateTime(a.finished_at)}</td><td class="num">${a.correct_count}/${a.total}</td><td class="num">${String(a.score_pct).replace('.', ',')}%</td><td>${a.passed ? '<span class="chip">Aprovado</span>' : '<span class="chip ink">Não aprovado</span>'}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  </div></div>`;
  const sb2 = document.getElementById('startQ');
  if (sb2) sb2.onclick = async () => {
    sb2.disabled = true;
    if (z.modo_voz) {
      if (!window.Escola.vozSuportada || !window.Escola.vozSuportada()) { toast('O quiz por voz funciona no Google Chrome ou no Microsoft Edge. Abra a Escola em um deles.', 6000); sb2.disabled = false; return; }
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); }
      catch (e) { toast('Libere o microfone para fazer o quiz por voz (cadeado ao lado do endereço do site).', 6000); sb2.disabled = false; return; }
    }
    try { const data = await rpc('start_quiz', { p_quiz: id }); (z.modo_voz ? window.Escola.runQuizVoz : runQuiz)(z, info, data, next); }
    catch (e) { toast(errMsg(e)); sb2.disabled = false; }
  };
});

function runQuiz(z, info, data, next) {
  const qs = data.questions || [];
  const key = 'escola-quiz-' + data.attempt_id;
  let ans = {}; try { ans = JSON.parse(store.get(key) || '{}'); } catch (e) { }
  let i = 0, timer = null, sent = false;
  const deadline = data.deadline_at ? new Date(data.deadline_at).getTime() - 30000 : null;
  const L = 'ABCDEFGH';
  const draw = () => {
    const qq = qs[i];
    $app.innerHTML = `<div class="wrap"><div class="quiz-box">
      <div class="qtop"><span class="kicker">${esc(z.title)}</span>${deadline ? `<span class="timer" id="timer"></span>` : ''}</div>
      <div class="bar" style="margin-top:16px"><span style="width:${Math.round((i + 1) * 100 / qs.length)}%"></span></div>
      <div class="meta" style="margin-top:8px">Questão ${i + 1} de ${qs.length}</div>
      ${qq.case_text ? `<div class="qcase"><span class="kicker">Case</span>${esc(qq.case_text)}</div>` : ''}
      <div class="qprompt">${esc(qq.prompt)}</div>
      <div role="radiogroup">${(qq.options || []).map((o, k) => `<button type="button" role="radio" aria-checked="${ans[qq.id] === o.id}" class="opt ${ans[qq.id] === o.id ? 'sel' : ''}" data-o="${o.id}"><span class="l">${L[k]}</span><span>${esc(o.text)}</span></button>`).join('')}</div>
      <div class="lesson-nav"><button class="btn btn-ghost" id="qPrev" ${i === 0 ? 'disabled' : ''}>Anterior</button>
        ${i < qs.length - 1 ? `<button class="btn btn-primary" id="qNext">Próxima</button>` : `<button class="btn btn-primary" id="qSend">Enviar respostas</button>`}</div>
      <div class="qdots">${qs.map((x, k) => `<button class="${ans[x.id] ? 'ans' : ''} ${k === i ? 'cur' : ''}" data-go="${k}" aria-label="Questão ${k + 1}">${k + 1}</button>`).join('')}</div>
    </div></div>`;
    $app.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { ans[qq.id] = b.dataset.o; store.set(key, JSON.stringify(ans)); draw(); });
    $app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { i = +b.dataset.go; draw(); });
    const p = document.getElementById('qPrev'); if (p) p.onclick = () => { i--; draw(); };
    const n = document.getElementById('qNext'); if (n) n.onclick = () => { i++; draw(); };
    const s = document.getElementById('qSend'); if (s) s.onclick = async () => {
      const miss = qs.filter(x => !ans[x.id]).length;
      if (miss && !(await confirmBox(`${miss} questão(ões) sem resposta. Enviar mesmo assim?`, 'Enviar'))) return;
      send();
    };
    tick();
  };
  const tick = () => {
    if (!deadline) return;
    const el = document.getElementById('timer'); if (!el) return;
    const rem = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
    el.textContent = `${pad2(Math.floor(rem / 60))}:${pad2(rem % 60)}`;
    el.classList.toggle('low', rem < 60);
    if (rem <= 0 && !sent) { toast('Tempo esgotado. Enviando respostas.'); send(); }
  };
  if (deadline) timer = setInterval(tick, 1000);
  window.Escola.onLeave(() => { clearInterval(timer); });
  async function send() {
    if (sent) return; sent = true; clearInterval(timer);
    try {
      const r = await rpc('submit_quiz', { p_attempt: data.attempt_id, p_answers: ans });
      store.del(key); S.cat = null;
      showResult(z, info, r, next);
    } catch (e) { sent = false; toast(errMsg(e)); }
  }
  draw();
}

function showResult(z, info, r, next) {
  const pct = String(r.score_pct).replace('.', ',');
  $app.innerHTML = `<div class="wrap"><div class="quiz-box">
    <span class="kicker">${esc(z.title)} · Resultado</span>
    <div class="row" style="margin-top:16px;gap:32px"><div class="ring" style="--p:${r.score_pct}"><div><b>${pct}%</b><small>de acerto</small></div></div>
    <div><div class="h1">${r.passed ? 'Aprovado' : 'Ainda não foi desta vez'}</div><p class="lead" style="margin-top:8px">${r.correct} de ${r.total} questões certas. Nota mínima: ${r.pass_pct}%.${r.late ? ' A tentativa passou do tempo limite e foi zerada.' : ''}</p></div></div>
    <div class="row" style="margin-top:32px">${r.passed && next ? `<a class="btn btn-primary" href="${itemHref(info.course.id, next)}">Próxima etapa</a>` : ''}<a class="btn ${r.passed && next ? 'btn-secondary' : 'btn-primary'}" href="#/quiz/${z.id}">${r.passed ? 'Ver histórico' : 'Ver tentativas'}</a><a class="btn btn-ghost" href="#/curso/${info.course.id}">Voltar ao curso</a></div>
    ${r.review ? `<div class="section" style="margin-top:48px"><span class="kicker">Correção</span><div style="margin-top:16px">${r.review.map((x, k) => `<div class="review ${x.is_correct ? 'ok' : 'no'}"><span class="verdict">${pad2(k + 1)} · ${x.is_correct ? 'Correta' : 'Incorreta'}</span><div class="h3" style="margin-top:8px">${esc(x.prompt)}</div><div class="ans"><b>Resposta certa:</b> ${esc(x.correct_text)}</div>${x.explanation ? `<div class="exp">${esc(x.explanation)}</div>` : ''}</div>`).join('')}</div></div>` : ''}
  </div></div>`;
}

/* ---------------------------------------------------------- MEU APRENDIZADO */
on('/aprendizado', async () => {
  const cat = await loadCatalog(true);
  const infos = cat.courses.map(c => cat.byCourse[c.id]);
  const going = infos.filter(i => courseStatus(i) === 'andamento'), doneC = infos.filter(i => courseStatus(i) === 'concluido');
  const qn = (id) => (cat.quizzes.find(z => z.id === id) || {}).title || 'Avaliação';
  const cn = (id) => (cat.courses.find(c => c.id === id) || {}).title || '';
  const hist = cat.progress.slice().sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 30);
  const ln = (id) => (cat.lessons.find(l => l.id === id) || {}).title || 'Aula';
  $app.innerHTML = `<div class="wrap"><span class="kicker">Meu aprendizado</span><h1 class="h1" style="margin-top:8px">${esc(S.profile.full_name)}</h1><hr class="rule">
    <div class="grid g4"><div class="card soft stat"><div class="n">${going.length}</div><div class="l">em andamento</div></div><div class="card soft stat"><div class="n">${doneC.length}</div><div class="l">concluídos</div></div>
    <div class="card soft stat"><div class="n">${cat.progress.filter(p => p.completed).length}</div><div class="l">aulas assistidas</div></div><div class="card soft stat"><div class="n">${(cat.progress.reduce((a, p) => a + p.time_spent_sec, 0) / 3600).toFixed(1).replace('.', ',')}</div><div class="l">horas de estudo</div></div></div>
    <div class="tabs" role="tablist"><button data-tab="a" aria-selected="true">Em andamento</button><button data-tab="b" aria-selected="false">Concluídos</button><button data-tab="c" aria-selected="false">Certificados</button><button data-tab="d" aria-selected="false">Avaliações</button><button data-tab="e" aria-selected="false">Histórico</button></div>
    <div data-panel="a"><div class="grid gauto">${going.map(i => courseCard(i, courseIndex(cat, i.course.id))).join('') || '<div class="empty">Nenhum curso em andamento.</div>'}</div></div>
    <div data-panel="b" hidden><div class="grid gauto">${doneC.map(i => courseCard(i, courseIndex(cat, i.course.id))).join('') || '<div class="empty">Nenhum curso concluído ainda.</div>'}</div></div>
    <div data-panel="c" hidden>${cat.certs.length ? `<div class="grid g3">${cat.certs.map(c => `<div class="card"><span class="kicker">Certificado</span><div class="h3">${esc(cn(c.course_id))}</div><p class="meta">Emitido em ${fmtDate(c.issued_at)} · código ${esc(c.code)}</p><p style="margin-top:16px"><a class="btn btn-secondary btn-sm" href="#/certificado/${c.id}">Abrir</a></p></div>`).join('')}</div>` : '<div class="empty">Conclua um curso para receber o certificado.</div>'}</div>
    <div data-panel="d" hidden>${cat.attempts.filter(a => a.finished_at).length ? `<div class="table-wrap"><table><thead><tr><th>Avaliação</th><th>Curso</th><th>Data</th><th class="num">Acertos</th><th class="num">Nota</th><th>Situação</th></tr></thead><tbody>${cat.attempts.filter(a => a.finished_at).reverse().map(a => `<tr><td><a href="#/quiz/${a.quiz_id}">${esc(qn(a.quiz_id))}</a></td><td>${esc(cn(a.course_id))}</td><td>${fmtDateTime(a.finished_at)}</td><td class="num">${a.correct_count}/${a.total}</td><td class="num">${String(a.score_pct).replace('.', ',')}%</td><td>${a.passed ? '<span class="chip">Aprovado</span>' : '<span class="chip ink">Não aprovado</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nenhuma avaliação feita ainda.</div>'}</div>
    <div data-panel="e" hidden>${hist.length ? `<div class="table-wrap"><table><thead><tr><th>Aula</th><th>Curso</th><th>Situação</th><th class="num">Tempo</th><th>Último acesso</th></tr></thead><tbody>${hist.map(p => `<tr><td><a href="#/aula/${p.course_id}/${p.lesson_id}">${esc(ln(p.lesson_id))}</a></td><td>${esc(cn(p.course_id))}</td><td>${p.completed ? '<span class="chip">Concluída</span>' : '<span class="chip ink">Iniciada</span>'}</td><td class="num">${fmtMin(p.time_spent_sec) || '0:00'}</td><td>${fmtDateTime(p.updated_at)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nenhuma aula iniciada ainda.</div>'}</div>
  </div>`;
  $app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { $app.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === b)); $app.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== b.dataset.tab); });
  hydrateCovers($app);
});

/* ---------------------------------------------------------- CERTIFICADO */
on('/certificado/:id', async (id) => {
  const cert = await q(sb.from('certificates').select('*').eq('id', id).maybeSingle());
  if (!cert) { $app.innerHTML = `<div class="wrap"><div class="empty">Certificado não encontrado.</div></div>`; return; }
  const [course, prof] = await Promise.all([q(sb.from('courses').select('*').eq('id', cert.course_id).single()), q(sb.from('profiles').select('full_name').eq('id', cert.user_id).single())]);
  rpc('log_event', { p_event: 'certificado', p_detail: { certificado: id } }).catch(() => { });
  $app.innerHTML = `<div class="wrap"><div class="row no-print" style="margin-bottom:24px;justify-content:space-between"><a href="#/aprendizado">Meu aprendizado</a><button class="btn btn-primary" id="printBtn">Imprimir ou salvar em PDF</button></div>
    <div class="cert"><div class="cert-side"><img src="assets/logo-branca.png" alt="be.smart"><div><span class="kicker">Escola be.smart</span><p style="margin-top:8px;color:rgba(255,255,255,.8)">Educação corporativa da rede Be Smart</p></div></div>
    <div class="cert-main"><span class="kicker">Certificado de conclusão</span><div class="name">${esc(prof.full_name)}</div><p>concluiu o curso</p><div class="course" style="margin-top:8px">${esc(course.title)}</div>
    <p style="margin-top:16px">Carga horária: ${fmtWork(course.workload_minutes)}${course.specialist ? ` · Especialista: ${esc(course.specialist)}` : ''}</p>
    <div class="cert-foot"><span>Emitido em ${fmtDate(cert.issued_at)}</span><span>Código de verificação ${esc(cert.code)}</span></div></div></div></div>`;
  document.getElementById('printBtn').onclick = () => window.print();
});

/* ---------------------------------------------------------- PERFIL */
on('/perfil', async () => {
  $app.innerHTML = `<div class="wrap" style="max-width:760px"><span class="kicker">Meu perfil</span><h1 class="h1" style="margin-top:8px">${esc(S.profile.full_name)}</h1><hr class="rule">
    <div class="card"><div class="grid g2"><div><span class="label">E-mail</span><p>${esc(S.profile.email)}</p></div><div><span class="label">Perfil</span><p>${S.profile.role === 'admin' ? 'Administração' : 'Colaborador'}</p></div>
    <div><span class="label">Grupos</span><p>${esc(S.groups.join(', ') || 'Nenhum')}</p></div><div><span class="label">Desde</span><p>${fmtDate(S.profile.created_at)}</p></div></div>
    <p class="mini" style="margin-top:16px">Nome e grupos são mantidos pela administração da Escola.</p></div>
    <div class="card" style="margin-top:24px"><span class="kicker">Trocar senha</span><div id="err" style="margin-top:16px"></div>
    <form id="f"><div class="field"><label for="pw">Nova senha</label><input class="input" id="pw" type="password" minlength="8" autocomplete="new-password"></div><button class="btn btn-primary" type="submit">Salvar senha</button></form></div></div>`;
  document.getElementById('f').onsubmit = async (e) => {
    e.preventDefault(); const pw = document.getElementById('pw').value;
    if (pw.length < 8) { document.getElementById('err').innerHTML = '<div class="form-error">A senha precisa ter pelo menos 8 caracteres.</div>'; return; }
    try { await q(sb.auth.updateUser({ password: pw })); document.getElementById('pw').value = ''; toast('Senha atualizada'); } catch (err) { document.getElementById('err').innerHTML = `<div class="form-error">${esc(errMsg(err))}</div>`; }
  };
});

/* ---------------------------------------------------------- BIBLIOTECA (capítulos do Playbook) */
on('/biblioteca', async () => {
  const cat = await loadCatalog();
  const secs = {}; cat.libs.forEach(l => (secs[l.section] = secs[l.section] || []).push(l));
  const ready = cat.libs.filter(l => l.status !== 'Em construção').length;
  $app.innerHTML = `<div class="wrap"><span class="kicker">Playbook Escola be.smart</span><h1 class="h1" style="margin-top:8px">Biblioteca</h1><hr class="rule">
    <p class="lead">Como a Be Smart vende, atende e opera. Todo o conteúdo do Playbook, para consulta rápida.</p>
    <div class="row" style="margin-top:16px;gap:8px">${[['https://besmart.com.br/', 'Site oficial'], ['https://www.instagram.com/be.smart.is', 'Instagram be.smart'], ['https://www.instagram.com/investsmart.xp', 'Instagram InvestSmart XP'], ['https://www.instagram.com/investsmart_ai', 'Comunicação Interna']].map(([u, t]) => `<a class="chip" href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`).join('')}</div>
    <div class="row" style="margin-top:24px"><div class="bar" style="flex:1;max-width:320px"><span style="width:${Math.round(ready * 100 / Math.max(cat.libs.length, 1))}%"></span></div><span class="meta">${ready} de ${cat.libs.length} capítulos com conteúdo</span></div>
    <div class="toolbar" style="margin-top:32px"><div class="field" style="flex:1"><label for="lq">Buscar capítulo</label><input class="input" id="lq" placeholder="Ex.: Botmaker, ranking, MAG"></div></div>
    <div id="libs"></div></div>`;
  const draw = () => {
    const t = document.getElementById('lq').value.toLowerCase();
    document.getElementById('libs').innerHTML = Object.keys(secs).map((s, k) => {
      const ls = secs[s].filter(l => !t || (l.title + ' ' + l.summary).toLowerCase().includes(t));
      if (!ls.length) return '';
      return `<div class="section" style="margin-top:48px"><span class="kicker">${pad2(k + 1)} · ${esc(s)}</span><div class="grid g3" style="margin-top:16px">${ls.map(l => `<a class="card course-card" style="padding:24px" href="#/biblioteca/${l.slug}"><span class="chip ${l.status === 'Em construção' ? 'ink' : ''}" style="align-self:flex-start">${esc(l.status)}</span><div class="h3" style="margin-top:12px">${esc(l.title)}</div><p class="meta" style="margin-top:4px">${esc(l.summary || '')}</p>${l.related_course_id ? '<span class="mini" style="margin-top:12px">Também disponível como curso</span>' : ''}</a>`).join('')}</div></div>`;
    }).join('') || '<div class="empty" style="margin-top:32px">Nenhum capítulo encontrado.</div>';
  };
  document.getElementById('lq').addEventListener('input', draw); draw();
});

let libCssCache = null, frameJsCache = null;
on('/biblioteca/:slug', async (slug) => {
  const cat = await loadCatalog();
  const page = await q(sb.from('library_pages').select('*').eq('slug', slug).maybeSingle());
  if (!page) { $app.innerHTML = `<div class="wrap"><div class="empty">Capítulo não encontrado.</div></div>`; return; }
  rpc('log_event', { p_event: 'abriu_biblioteca', p_detail: { pagina: slug } }).catch(() => { });
  const needsSlides = page.html.includes('id="rkData"') || page.html.includes('rkViewer');
  const [css, js, sprites, slides] = await Promise.all([
    libCssCache || fetch('assets/biblioteca.css').then(r => r.text()).then(t => (libCssCache = t)),
    frameJsCache || fetch('assets/biblioteca-frame.js').then(r => r.text()).then(t => (frameJsCache = t)),
    q(sb.from('library_assets').select('data').eq('key', 'sprites').maybeSingle()).then(r => r ? r.data : '').catch(() => ''),
    needsSlides ? q(sb.from('library_assets').select('data').eq('key', 'ranking_slides').maybeSingle()).then(r => r ? r.data : null).catch(() => null) : null
  ]);
  const course = page.related_course_id && cat.byCourse[page.related_course_id];
  const idx = cat.libs.findIndex(l => l.slug === slug);
  const prev = cat.libs[idx - 1], next = cat.libs[idx + 1];
  $app.innerHTML = `<div class="wrap" style="padding-bottom:32px">
    <div class="meta"><a href="#/biblioteca">Biblioteca</a><span class="dot-sep">${esc(page.section)}</span></div>
    ${course ? `<div class="notice row" style="margin-top:16px;justify-content:space-between"><span><b>Este capítulo também é um curso.</b> Faça as aulas, os quizzes e ganhe o certificado.</span><a class="btn btn-primary btn-sm" href="#/curso/${course.course.id}">Ir para o curso</a></div>` : ''}
    <iframe class="lib-frame" id="libFrame" title="${esc(page.title)}" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe>
    <div class="lesson-nav">${prev ? `<a class="btn btn-ghost" href="#/biblioteca/${prev.slug}">${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="btn btn-secondary" href="#/biblioteca/${next.slug}">${esc(next.title)}</a>` : ''}</div></div>`;
  const theme = document.documentElement.getAttribute('data-theme');
  const html = page.html.replace('class="view chapter"', 'class="view chapter active"');
  const wmText = `${S.profile.full_name} · ${S.profile.email}`.replace(/[<>&"']/g, '');
  const doc = `<!DOCTYPE html><html lang="pt-BR" data-theme="${theme}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@300;500;600&display=swap" rel="stylesheet"><style>${css}</style></head>
    <body class="in-escola" data-wm="${esc(wmText)}">${typeof sprites === 'string' ? sprites : ''}<main class="main">${html}</main>
    ${slides ? `<script type="application/json" id="rkData">${JSON.stringify(slides).replace(/</g, '\\u003c')}</script>` : ''}
    <script>${js}</script></body></html>`;
  const frame = document.getElementById('libFrame');
  frame.srcdoc = doc;
  const onMsg = async (e) => {
    if (e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return;
    const m = e.data;
    if (m.type === 'height') frame.style.height = Math.max(400, Math.ceil(m.h) + 8) + 'px';
    else if (m.type === 'nav' && m.slug) {
      const asCourse = { 'seguro-de-vida': 'seguro-de-vida-mag', 'ramos-elementares': 'ramos-elementares', 'financiamento': 'financiamento-bricker', 'botmaker': 'botmaker' }[m.slug];
      const c = asCourse && cat.courses.find(x => x.slug === asCourse);
      location.hash = c ? '#/curso/' + c.id : '#/biblioteca/' + m.slug;
    }
    else if (m.type === 'download' && m.file) downloadFile('biblioteca/' + m.file.replace(/[^\w.-]/g, ''), m.file, { pagina: slug });
    else if (m.type === 'scroll') window.scrollTo({ top: frame.getBoundingClientRect().top + window.scrollY + m.y - 80, behavior: 'smooth' });
    else if (m.type === 'chk-load') {
      const row = await q(sb.from('checklist_state').select('data').eq('user_id', S.profile.id).eq('key', m.key).maybeSingle()).catch(() => null);
      frame.contentWindow.postMessage({ type: 'chk-state', key: m.key, data: (row && row.data) || {} }, '*');
    } else if (m.type === 'chk-save') {
      sb.from('checklist_state').upsert({ user_id: S.profile.id, key: m.key, data: m.data || {}, updated_at: new Date().toISOString() }).then(() => { });
    }
  };
  window.addEventListener('message', onMsg);
  window.Escola.onLeave(() => window.removeEventListener('message', onMsg));
});

/* ---------------------------------------------------------- início da aplicação */
async function boot() {
  if (NOT_CONFIGURED) return route();
  const { data } = await sb.auth.getSession();
  S.session = data.session;
  sb.auth.onAuthStateChange((ev, session) => {
    S.session = session;
    if (ev === 'PASSWORD_RECOVERY') { location.hash = '#/nova-senha'; }
    if (ev === 'SIGNED_OUT') { S.profile = null; S.cat = null; }
  });
  if (S.session) {
    await loadProfile();
    if (S.profile) await startSessionGuard(false);
  }
  if (/access_token|type=recovery/.test(location.hash)) location.hash = '#/nova-senha';
  await route();
}
window.addEventListener('load', () => { boot().catch(e => { console.error(e); $app.innerHTML = `<div class="wrap"><div class="empty">${esc(errMsg(e))}</div></div>`; }); });
})();
