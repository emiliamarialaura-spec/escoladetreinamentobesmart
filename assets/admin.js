/* =====================================================================
   ESCOLA BE SMART · painel administrativo
   Todas as ações passam pelas regras do banco: só perfis "admin" ativos
   conseguem ler relatórios e alterar conteúdo, mesmo chamando a API direto.
   ===================================================================== */
(function () {
'use strict';
const E = window.Escola;
const { sb, esc, q, rpc, toast, modal, confirmBox, errMsg, fmtDate, fmtDateTime, fmtWork, fmtMin, pad2, uuid } = E;
const $app = document.getElementById('app');
const ADM = { admin: true };

const NAV = [['#/admin', 'Painel'], ['#/admin/colaboradores', 'Colaboradores'], ['#/admin/lote', 'Matrícula em lote'], ['#/admin/grupos', 'Grupos'], ['#/admin/lideres', 'Líderes'], ['#/admin/encontros', 'Encontros'], ['#/admin/avisos', 'Avisos'], ['#/admin/duvidas', 'Dúvidas'], ['#/admin/cursos', 'Cursos'],
  ['#/admin/trilhas', 'Trilhas'], ['#/admin/relatorios', 'Relatórios'], ['#/admin/desempenho', 'Questões e aulas'], ['#/admin/ranking', 'Ranking'], ['#/admin/quiz-voz', 'Quiz por voz'], ['#/admin/biblioteca', 'Biblioteca'], ['#/admin/acessos', 'Acessos'], ['#/admin/historico', 'Histórico de ações'], ['#/admin/importar', 'Importar conteúdo']];
function shell(title, kicker, body) {
  const cur = location.hash;
  const on = (h) => h === '#/admin' ? cur === '#/admin' : cur.startsWith(h);
  $app.innerHTML = `<div class="wrap"><div class="admin-layout"><nav class="admin-nav" aria-label="Administração">${NAV.map(([h, t]) => `<a href="${h}" class="${on(h) ? 'on' : ''}">${t}</a>`).join('')}</nav>
    <div><span class="kicker">${esc(kicker || 'Administração')}</span><h1 class="h1" style="margin-top:8px">${esc(title)}</h1><hr class="rule"><div id="adm">${body || ''}</div></div></div></div>`;
  return document.getElementById('adm');
}
E.adminShell = shell; E.loadXlsx = () => loadXlsx();
const csvCell = (v) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function downloadCsv(name, header, rows) {
  const csv = '﻿' + [header.join(';')].concat(rows.map(r => r.map(csvCell).join(';'))).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
E.downloadCsv = downloadCsv;
const cpfOk = (v) => { const d = String(v || '').replace(/\D/g, ''); if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10]; };
const fmtCpf = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d; };
const pctOf = (r) => { const t = r.lessons_total + r.quizzes_total; return t ? Math.round((r.lessons_done + r.quizzes_passed) * 100 / t) : 0; };
const statusOf = (r) => r.completed_at ? 'Concluído' : (r.started_at || r.lessons_done || r.attempts) ? 'Em andamento' : 'Não iniciou';
const num = (v) => v == null ? '' : String(v).replace('.', ',');

/* ---------------------------------------------------------- PAINEL */
E.on('/admin', async () => {
  const box = shell('Visão geral da Escola', 'Administração');
  const [ov, rows, log] = await Promise.all([rpc('admin_overview'), rpc('admin_progress'), q(sb.from('access_log').select('*, profiles(full_name,email)').in('event', ['tentativa_captura', 'sessao_derrubada', 'login']).order('created_at', { ascending: false }).limit(200))]);
  const active = rows.filter(r => r.active);
  const byCourse = {};
  active.forEach(r => { const b = byCourse[r.course_id] = byCourse[r.course_id] || { title: r.course_title, total: 0, done: 0, going: 0, none: 0 }; b.total++; const s = statusOf(r); if (s === 'Concluído') b.done++; else if (s === 'Em andamento') b.going++; else b.none++; });
  const people = {};
  active.forEach(r => { const p = people[r.user_id] = people[r.user_id] || { name: r.full_name, email: r.email, done: 0, pctSum: 0, n: 0, scores: [], pend: 0 }; p.n++; p.pctSum += pctOf(r); if (r.completed_at) p.done++; else p.pend++; if (r.final_score != null) p.scores.push(+r.final_score); });
  const rank = Object.values(people).map(p => Object.assign(p, { avg: p.n ? Math.round(p.pctSum / p.n) : 0, score: p.scores.length ? (p.scores.reduce((a, b) => a + b, 0) / p.scores.length) : null }))
    .sort((a, b) => b.done - a.done || b.avg - a.avg || (b.score || 0) - (a.score || 0));
  const totalPairs = active.length, donePairs = active.filter(r => r.completed_at).length;
  const pend = rank.filter(p => p.pend > 0).sort((a, b) => a.avg - b.avg).slice(0, 10);
  const alerts = log.filter(l => l.event !== 'login' && (l.event === 'tentativa_captura' || (l.detail && l.detail.derrubou_outra_sessao) || l.event === 'sessao_derrubada')).slice(0, 8);
  const shared = log.filter(l => l.event === 'login' && l.detail && l.detail.derrubou_outra_sessao).slice(0, 8);
  box.innerHTML = (ov.cursos === 0 ? `<div class="notice" style="margin-bottom:24px"><b>A Escola ainda está vazia.</b> Comece importando os cursos e a Biblioteca do Playbook. <a href="#/admin/importar">Importar conteúdo inicial</a></div>` : '') + `<div class="grid g4">
    ${[[ov.colaboradores, 'colaboradores ativos'], [ov.cursos, 'cursos publicados'], [ov.em_andamento, 'cursos em andamento'], [ov.concluidos, 'cursos concluídos'],
       [(totalPairs ? Math.round(donePairs * 100 / totalPairs) : 0) + '%', 'taxa de conclusão'], [ov.media_avaliacoes == null ? '·' : num(ov.media_avaliacoes) + '%', 'média nas avaliações'],
       [rank.filter(p => p.pend > 0).length, 'colaboradores com pendências'], [num(ov.horas_estudo), 'horas de estudo']].map(([n, l]) => `<div class="card soft stat"><div class="n">${n}</div><div class="l">${l}</div></div>`).join('')}</div>
    <p class="mini" style="margin-top:8px">${ov.convites_pendentes} convite(s) ainda sem primeiro acesso · ${ov.acessos_7d} pessoa(s) entraram nos últimos 7 dias · ${ov.alertas_7d} alerta(s) de segurança nos últimos 7 dias.</p>
    <div class="grid g2 section" style="margin-top:48px">
      <div class="card"><span class="kicker">Conclusão por curso</span><div style="margin-top:16px">${Object.values(byCourse).map(b => `<div class="hbar"><span class="meta" style="color:var(--fg)">${esc(b.title)}</span><div class="bar"><span style="width:${b.total ? Math.round(b.done * 100 / b.total) : 0}%"></span></div><span class="mini num">${b.total ? Math.round(b.done * 100 / b.total) : 0}%</span></div><div class="mini" style="margin:-4px 0 8px">${b.done} concluíram · ${b.going} em andamento · ${b.none} não iniciaram</div>`).join('') || '<p class="muted">Sem dados.</p>'}</div></div>
      <div class="card"><span class="kicker">Ranking de aprendizagem</span><ol class="numlist" style="margin-top:8px">${rank.slice(0, 10).map(p => `<li><span style="flex:1"><a href="#/admin/colaborador/${encodeURIComponent(p.email)}">${esc(p.name)}</a></span><span class="mini">${p.done} concl. · ${p.avg}%${p.score != null ? ' · nota ' + num(p.score.toFixed(1)) : ''}</span></li>`).join('') || '<li>Sem dados.</li>'}</ol></div>
      <div class="card"><span class="kicker">Mais pendências</span><ul class="list-plain" style="margin-top:8px">${pend.map(p => `<li class="row" style="justify-content:space-between"><a href="#/admin/colaborador/${encodeURIComponent(p.email)}">${esc(p.name)}</a><span class="mini">${p.pend} curso(s) pendente(s) · ${p.avg}% médio</span></li>`).join('') || '<li>Ninguém com pendências.</li>'}</ul><p style="margin-top:16px"><a href="#/admin/relatorios">Ver relatório completo</a></p></div>
      <div class="card"><span class="kicker">Alertas de segurança</span><ul class="list-plain" style="margin-top:8px">${alerts.concat(shared).slice(0, 8).map(l => `<li><b>${esc(l.profiles ? l.profiles.full_name : 'Usuário')}</b> <span class="mini">· ${l.event === 'tentativa_captura' ? 'tecla Print Screen na aula' : 'login derrubou outra sessão aberta'} · ${fmtDateTime(l.created_at)}</span></li>`).join('') || '<li>Nenhum alerta recente.</li>'}</ul><p style="margin-top:16px"><a href="#/admin/acessos">Ver registro de acessos</a></p></div>
    </div>`;
}, ADM);

/* ---------------------------------------------------------- COLABORADORES */
async function loadMembers() {
  const [allowed, profiles, groups, pg] = await Promise.all([
    q(sb.from('allowed_emails').select('*').order('full_name')), q(sb.from('profiles').select('*')),
    q(sb.from('groups').select('*').order('name')), q(sb.from('profile_groups').select('*'))]);
  const gname = Object.fromEntries(groups.map(g => [g.id, g.name]));
  const map = {};
  allowed.forEach(a => map[a.email] = { email: a.email, name: a.full_name, role: a.role, groups: a.group_names || [], active: a.active, kind: a.kind || 'aluno', phone: a.phone || '', cpf: a.cpf || '', profile: null });
  profiles.forEach(p => { const m = map[p.email] = map[p.email] || { email: p.email, name: p.full_name, role: p.role, groups: [], active: p.active, kind: 'aluno', phone: '', cpf: '' }; m.profile = p; m.name = p.full_name || m.name; m.role = p.role; m.active = p.active; m.groups = pg.filter(x => x.profile_id === p.id).map(x => gname[x.group_id]).filter(Boolean); });
  return { list: Object.values(map).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)), groups };
}
function memberForm(m, groups, title) {
  m = m || { email: '', name: '', role: 'aluno', groups: [], active: true, kind: 'aluno', phone: '', cpf: '' };
  return new Promise(res => {
    const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Colaborador</span><div class="h2">${esc(title)}</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div><div id="mErr"></div>
      <div class="field"><label>Nome completo</label><input class="input" id="mName" value="${esc(m.name)}"></div>
      <div class="field"><label>E-mail corporativo</label><input class="input" id="mEmail" type="email" value="${esc(m.email)}" ${m.email ? 'readonly' : ''}></div>
      <div class="field"><label>Perfil</label><select class="input" id="mRole"><option value="aluno" ${m.role === 'aluno' ? 'selected' : ''}>Colaborador (aluno)</option><option value="admin" ${m.role === 'admin' ? 'selected' : ''}>Administração</option></select></div>
      <div class="grid g3"><div class="field"><label>Tipo</label><select class="input" id="mKind"><option value="aluno" ${m.kind !== 'convidado' ? 'selected' : ''}>Aluno</option><option value="convidado" ${m.kind === 'convidado' ? 'selected' : ''}>Convidado</option></select></div>
        <div class="field"><label>Telefone</label><input class="input" id="mPhone" value="${esc(m.phone || '')}"></div><div class="field"><label>CPF</label><input class="input" id="mCpf" value="${esc(fmtCpf(m.cpf))}"></div></div>
      <div class="field"><label>Grupos</label><div class="grid g2" style="gap:8px">${groups.map(g => `<label class="check"><input type="checkbox" value="${esc(g.name)}" ${m.groups.includes(g.name) ? 'checked' : ''}>${esc(g.name)}</label>`).join('')}</div>
        <input class="input" id="mNewG" placeholder="Novo grupo (opcional)" style="margin-top:8px"></div>
      <label class="check"><input type="checkbox" id="mActive" ${m.active ? 'checked' : ''}>Acesso ativo</label>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="mSave">Salvar</button></div>`);
    card.querySelector('#mSave').onclick = async () => {
      const gs = Array.from(card.querySelectorAll('.grid input:checked')).map(x => x.value);
      const ng = card.querySelector('#mNewG').value.trim(); if (ng) gs.push(ng);
      try {
        const em = card.querySelector('#mEmail').value.trim().toLowerCase(), cpf = card.querySelector('#mCpf').value.replace(/\D/g, '');
        if (cpf && !cpfOk(cpf)) throw new Error('CPF inválido.');
        await rpc('admin_upsert_member', { p_email: em, p_full_name: card.querySelector('#mName').value.trim(), p_role: card.querySelector('#mRole').value, p_groups: gs, p_active: card.querySelector('#mActive').checked });
        await q(sb.from('allowed_emails').update({ kind: card.querySelector('#mKind').value, phone: card.querySelector('#mPhone').value.replace(/[^0-9+]/g, ''), cpf }).eq('email', em));
        close(); res(true);
      } catch (e) { card.querySelector('#mErr').innerHTML = `<div class="form-error">${esc(errMsg(e))}</div>`; }
    };
  });
}
E.on('/admin/colaboradores', async () => {
  const box = shell('Colaboradores', 'Administração · pessoas');
  const draw = async () => {
    const { list, groups } = await loadMembers();
    box.innerHTML = `<div class="notice" style="margin-bottom:24px">Cadastre o e-mail aqui e envie o link da Escola. No primeiro acesso, a pessoa clica em <b>Primeiro acesso</b> e cria a própria senha. E-mails fora desta lista não conseguem entrar.</div>
      <div class="toolbar"><div class="field" style="flex:1"><label>Buscar</label><input class="input" id="fq" placeholder="Nome ou e-mail"></div>
      <div class="field"><label>Grupo</label><select class="input" id="fg"><option value="">Todos</option>${groups.map(g => `<option>${esc(g.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Situação</label><select class="input" id="fs"><option value="">Todas</option><option value="ativo">Ativos</option><option value="convite">Convite pendente</option><option value="inativo">Desativados</option></select></div>
      <div class="field"><label>Tipo</label><select class="input" id="fk"><option value="">Todos</option><option value="aluno">Aluno</option><option value="convidado">Convidado</option></select></div>
      <button class="btn btn-primary" id="add">Cadastrar colaborador</button><button class="btn btn-secondary" id="imp">Importar lista</button><button class="btn btn-ghost" id="exp">Exportar CSV</button></div>
      <div class="table-wrap"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Tipo</th><th>Grupos</th><th>Situação</th><th>Último acesso</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
    const sit = (m) => !m.active ? 'inativo' : m.profile ? 'ativo' : 'convite';
    const lbl = { ativo: '<span class="chip">Ativo</span>', convite: '<span class="chip ink">Convite pendente</span>', inativo: '<span class="chip ink">Desativado</span>' };
    const paint = () => {
      const t = box.querySelector('#fq').value.toLowerCase(), g = box.querySelector('#fg').value, s = box.querySelector('#fs').value, k = box.querySelector('#fk').value;
      const rows = list.filter(m => (!t || (m.name + ' ' + m.email).toLowerCase().includes(t)) && (!g || m.groups.includes(g)) && (!s || sit(m) === s) && (!k || (m.kind || 'aluno') === k));
      box.querySelector('#tb').innerHTML = rows.map(m => `<tr><td><a href="#/admin/colaborador/${encodeURIComponent(m.email)}">${esc(m.name || '·')}</a></td><td>${esc(m.email)}</td><td>${m.role === 'admin' ? 'Administração' : 'Colaborador'}</td><td>${m.kind === 'convidado' ? 'Convidado' : 'Aluno'}</td><td>${esc(m.groups.join(', '))}</td><td>${lbl[sit(m)]}</td><td>${m.profile ? fmtDateTime(m.profile.last_seen_at) : ''}</td>
        <td style="white-space:nowrap"><button class="link-btn" data-ed="${esc(m.email)}">Editar</button> · <button class="link-btn" data-tg="${esc(m.email)}">${m.active ? 'Desativar' : 'Reativar'}</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Ninguém encontrado.</td></tr>';
      box.querySelectorAll('[data-ed]').forEach(b => b.onclick = async () => { if (await memberForm(list.find(x => x.email === b.dataset.ed), groups, 'Editar colaborador')) { toast('Colaborador atualizado'); draw(); } });
      box.querySelectorAll('[data-tg]').forEach(b => b.onclick = async () => {
        const m = list.find(x => x.email === b.dataset.tg);
        if (!(await confirmBox(m.active ? `Desativar o acesso de ${m.name || m.email}? A sessão é encerrada e o histórico fica guardado.` : `Reativar o acesso de ${m.name || m.email}?`, m.active ? 'Desativar' : 'Reativar'))) return;
        try { await rpc('admin_upsert_member', { p_email: m.email, p_full_name: m.name, p_role: m.role, p_groups: m.groups, p_active: !m.active }); toast('Feito'); draw(); } catch (e) { toast(errMsg(e)); }
      });
    };
    ['fq', 'fg', 'fs', 'fk'].forEach(id => box.querySelector('#' + id).addEventListener('input', paint));
    box.querySelector('#add').onclick = async () => { if (await memberForm(null, groups, 'Cadastrar colaborador')) { toast('Colaborador cadastrado. Envie o link da Escola para o primeiro acesso.', 5000); draw(); } };
    box.querySelector('#exp').onclick = () => downloadCsv('colaboradores.csv', ['Nome', 'E-mail', 'Perfil', 'Tipo', 'Telefone', 'CPF', 'Grupos', 'Situação', 'Último acesso'], list.map(m => [m.name, m.email, m.role, m.kind === 'convidado' ? 'CONVIDADO' : 'ALUNO', m.phone, fmtCpf(m.cpf), m.groups.join(', '), sit(m), m.profile ? fmtDateTime(m.profile.last_seen_at) : '']));
    box.querySelector('#imp').onclick = () => {
      const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Importar</span><div class="h2">Cadastrar vários colaboradores</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div>
        <p class="muted">Uma pessoa por linha, no formato <b>Nome; e-mail; grupo1, grupo2</b>. Pode colar direto de uma planilha.</p>
        <textarea class="input" id="imT" rows="10" style="margin-top:16px" placeholder="Ana Souza; ana.souza@besmart.com.br; Comercial B2C"></textarea><div id="imR" style="margin-top:12px"></div>
        <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="imGo">Importar</button></div>`);
      card.querySelector('#imGo').onclick = async () => {
        const lines = card.querySelector('#imT').value.split('\n').map(l => l.trim()).filter(Boolean);
        let ok = 0; const fails = [];
        for (const l of lines) {
          const p = l.split(/[;\t]/).map(x => x.trim());
          const [name, email, gs] = p.length >= 2 && p[1].includes('@') ? p : [p[1] || '', p[0], p[2]];
          try { await rpc('admin_upsert_member', { p_email: email, p_full_name: name, p_role: 'aluno', p_groups: (gs || '').split(',').map(x => x.trim()).filter(Boolean), p_active: true }); ok++; }
          catch (e) { fails.push(`${l} · ${errMsg(e)}`); }
        }
        card.querySelector('#imR').innerHTML = `<div class="notice">${ok} cadastrado(s).${fails.length ? `<br>${fails.length} com problema:<br>${fails.map(esc).join('<br>')}` : ''}</div>`;
        if (!fails.length) { setTimeout(() => { close(); draw(); }, 900); } else draw();
      };
    };
    paint();
  };
  await draw();
}, ADM);

E.on('/admin/colaborador/:email', async (email) => {
  const box = shell('Colaborador', 'Administração · pessoas');
  const prof = await q(sb.from('profiles').select('*').eq('email', email).maybeSingle());
  const allowed = await q(sb.from('allowed_emails').select('*').eq('email', email).maybeSingle());
  if (!prof) { box.innerHTML = `<div class="card"><div class="h2">${esc(allowed ? allowed.full_name : email)}</div><p class="muted" style="margin-top:8px">${esc(email)} · ainda não fez o primeiro acesso.</p></div>`; return; }
  const [rows, atts, prog, log, quizzes, lessons] = await Promise.all([
    rpc('admin_progress').then(r => r.filter(x => x.user_id === prof.id)),
    q(sb.from('quiz_attempts').select('*').eq('user_id', prof.id).order('started_at', { ascending: false })),
    q(sb.from('lesson_progress').select('*').eq('user_id', prof.id).order('updated_at', { ascending: false })),
    q(sb.from('access_log').select('*').eq('user_id', prof.id).order('created_at', { ascending: false }).limit(50)),
    q(sb.from('quizzes').select('id,title')), q(sb.from('lessons').select('id,title'))]);
  const qn = Object.fromEntries(quizzes.map(z => [z.id, z.title])), ln = Object.fromEntries(lessons.map(l => [l.id, l.title]));
  box.parentElement.querySelector('.h1').textContent = prof.full_name;
  box.innerHTML = `<p class="muted">${esc(prof.email)} · ${prof.role === 'admin' ? 'Administração' : 'Colaborador'} · ${prof.active ? 'Ativo' : 'Desativado'} · último acesso ${fmtDateTime(prof.last_seen_at) || 'sem registro'}</p>
    <div class="section" style="margin-top:32px"><span class="kicker">Cursos</span><div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>Curso</th><th>Situação</th><th>Progresso</th><th class="num">Aulas</th><th class="num">Quizzes</th><th class="num">Nota final</th><th class="num">Tentativas</th><th class="num">Tempo</th><th>Início</th><th>Conclusão</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(r.course_title)}</td><td>${statusOf(r)}</td><td><div class="bar"><span style="width:${pctOf(r)}%"></span></div><span class="mini">${pctOf(r)}%</span></td><td class="num">${r.lessons_done}/${r.lessons_total}</td><td class="num">${r.quizzes_passed}/${r.quizzes_total}</td><td class="num">${r.final_score == null ? '' : num(r.final_score) + '%'}</td><td class="num">${r.attempts}</td><td class="num">${r.time_spent_min} min</td><td>${fmtDate(r.started_at)}</td><td>${fmtDate(r.completed_at)}</td>
      <td><button class="link-btn" data-reset="${r.course_id}">Zerar</button></td></tr>`).join('')}</tbody></table></div></div>
    <div class="section" style="margin-top:48px"><span class="kicker">Avaliações</span><div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>Avaliação</th><th>Início</th><th>Envio</th><th class="num">Certas</th><th class="num">Erradas</th><th class="num">Nota</th><th>Situação</th><th></th></tr></thead><tbody>
    ${atts.map(a => `<tr><td>${esc(qn[a.quiz_id] || '')}</td><td>${fmtDateTime(a.started_at)}</td><td>${fmtDateTime(a.finished_at) || 'em aberto'}</td><td class="num">${a.correct_count ?? ''}</td><td class="num">${a.total != null ? a.total - a.correct_count : ''}</td><td class="num">${a.score_pct == null ? '' : num(a.score_pct) + '%'}</td><td>${a.finished_at ? (a.passed ? 'Aprovado' : 'Não aprovado') : ''}</td><td><button class="link-btn" data-del="${a.id}">Liberar nova tentativa</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Nenhuma avaliação.</td></tr>'}</tbody></table></div></div>
    <div class="section" style="margin-top:48px"><span class="kicker">Histórico de aulas</span><div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>Aula</th><th>Situação</th><th class="num">Assistido</th><th class="num">Tempo</th><th>Primeiro acesso</th><th>Conclusão</th></tr></thead><tbody>
    ${prog.map(p => `<tr><td>${esc(ln[p.lesson_id] || '')}</td><td>${p.completed ? 'Concluída' : 'Iniciada'}</td><td class="num">${fmtMin(p.watched_sec) || '0:00'}</td><td class="num">${fmtMin(p.time_spent_sec) || '0:00'}</td><td>${fmtDateTime(p.first_seen_at)}</td><td>${fmtDateTime(p.completed_at)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhuma aula iniciada.</td></tr>'}</tbody></table></div></div>
    <div class="section" style="margin-top:48px"><span class="kicker">Últimos acessos</span><div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>Quando</th><th>Evento</th><th>Detalhe</th></tr></thead><tbody>
    ${log.map(l => `<tr><td>${fmtDateTime(l.created_at)}</td><td>${esc(l.event)}</td><td class="mini">${esc(JSON.stringify(l.detail))}</td></tr>`).join('')}</tbody></table></div></div>`;
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!(await confirmBox('Apagar esta tentativa? A pessoa ganha uma tentativa a mais.', 'Apagar'))) return; try { await q(sb.from('quiz_attempts').delete().eq('id', b.dataset.del)); toast('Tentativa removida'); E.render(); } catch (e) { toast(errMsg(e)); } });
  box.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => {
    if (!(await confirmBox('Zerar todo o progresso desta pessoa neste curso (aulas, tentativas e matrícula)? O certificado já emitido é mantido.', 'Zerar'))) return;
    try { await Promise.all([q(sb.from('lesson_progress').delete().eq('user_id', prof.id).eq('course_id', b.dataset.reset)), q(sb.from('quiz_attempts').delete().eq('user_id', prof.id).eq('course_id', b.dataset.reset)), q(sb.from('enrollments').delete().eq('user_id', prof.id).eq('course_id', b.dataset.reset))]); toast('Progresso zerado'); E.render(); } catch (e) { toast(errMsg(e)); }
  });
}, ADM);

/* ---------------------------------------------------------- MATRÍCULA E DESMATRÍCULA EM LOTE */
let xlsxLoading;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return xlsxLoading = xlsxLoading || new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.mini.min.js'; s.onload = () => res(window.XLSX); s.onerror = () => rej(new Error('Não consegui carregar o leitor de planilhas.')); document.head.appendChild(s); });
}
const normKey = (k) => String(k || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const LOTE = {
  matricula: {
    titulo: 'Matricular', arquivo: 'modelo-matricula-em-lote.xlsx',
    colunas: ['Nome', 'E-mail', 'Tipo', 'Telefone', 'Envia e-mail', 'CPF', 'Grupo'],
    exemplo: [['Ana Souza', 'ana.souza@besmart.com.br', 'ALUNO', '(21) 99999-0000', 'S', '', 'Comercial B2C'], ['Carlos Lima', 'carlos.lima@parceiro.com.br', 'CONVIDADO', '', 'N', '', 'Franqueados, Parceiros Comerciais']],
    ajuda: `<b>Obrigatórios:</b> Nome, E-mail e Tipo. <b>Tipo:</b> ALUNO ou CONVIDADO. <b>Envia e-mail:</b> S ou N. <b>Grupo:</b> é o grupo que libera os cursos (para mais de um, separe por vírgula). Quem já está cadastrado é atualizado e reativado, e os grupos novos são somados aos que a pessoa já tem.`,
    mapa: { nome: 'nome', email: 'email', tipo: 'tipo', telefone: 'telefone', celular: 'telefone', enviaemail: 'envia_email', enviaremail: 'envia_email', cpf: 'cpf', grupo: 'grupo', grupos: 'grupo' },
  },
  desmatricula: {
    titulo: 'Desmatricular', arquivo: 'modelo-desmatricula-em-lote.xlsx',
    colunas: ['E-mail', 'Grupo'],
    exemplo: [['ana.souza@besmart.com.br', 'Comercial B2C'], ['carlos.lima@parceiro.com.br', '']],
    ajuda: `<b>Obrigatório:</b> E-mail. <b>Com grupo:</b> a pessoa sai só daquele grupo e perde os cursos dele. <b>Sem grupo:</b> o acesso é desativado. Nada é apagado: o histórico fica guardado e dá para reativar depois.`,
    mapa: { email: 'email', grupo: 'grupo' },
  },
};
async function readSheet(file) {
  const X = await loadXlsx();
  const wb = X.read(await file.arrayBuffer(), { type: 'array', raw: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return X.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false });
}
function parseRows(modo, aoa, gruposExistentes) {
  const cfg = LOTE[modo];
  const head = (aoa[0] || []).map(h => cfg.mapa[normKey(h)] || null);
  const faltam = modo === 'matricula' ? ['nome', 'email', 'tipo'] : ['email'];
  const semColuna = faltam.filter(c => !head.includes(c));
  if (semColuna.length) return { erroGeral: `A planilha precisa ter as colunas: ${faltam.map(c => ({ nome: 'Nome', email: 'E-mail', tipo: 'Tipo' })[c]).join(', ')}. Use o modelo.` };
  const gl = new Set(gruposExistentes.map(g => g.toLowerCase()));
  const vistos = {};
  const linhas = aoa.slice(1).map((r, k) => {
    const o = { linha: k + 2 }; head.forEach((c, j) => { if (c) o[c] = String(r[j] == null ? '' : r[j]).trim(); });
    if (!Object.values(o).some(v => v && typeof v === 'string')) return null;
    const erros = [], avisos = [];
    o.email = (o.email || '').toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) erros.push('E-mail inválido');
    else if (vistos[o.email]) erros.push(`E-mail repetido (linha ${vistos[o.email]})`); else vistos[o.email] = o.linha;
    const grupos = (o.grupo || '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
    if (modo === 'matricula') {
      if (!o.nome) erros.push('Nome em branco');
      const tp = (o.tipo || '').toUpperCase();
      if (!tp) erros.push('Tipo em branco'); else if (tp !== 'ALUNO' && tp !== 'CONVIDADO') erros.push('Tipo deve ser ALUNO ou CONVIDADO');
      const en = (o.envia_email || 'N').toUpperCase();
      if (en !== 'S' && en !== 'N') erros.push('Envia e-mail deve ser S ou N');
      if (o.cpf && !cpfOk(o.cpf)) erros.push('CPF inválido');
      grupos.filter(g => !gl.has(g.toLowerCase())).forEach(g => avisos.push(`Grupo novo será criado: ${g}`));
      if (!grupos.length) avisos.push('Sem grupo: verá só os cursos abertos a todos');
      return { linha: o.linha, erros, avisos, dados: { linha: o.linha, nome: o.nome, email: o.email, tipo: tp.toLowerCase(), telefone: o.telefone || '', envia_email: en, cpf: (o.cpf || '').replace(/\D/g, ''), grupos } };
    }
    if (grupos.length > 1) erros.push('Use um grupo por linha');
    if (grupos[0] && !gl.has(grupos[0].toLowerCase())) erros.push(`Grupo não existe: ${grupos[0]}`);
    return { linha: o.linha, erros, avisos, dados: { linha: o.linha, email: o.email, grupo: grupos[0] || '' } };
  }).filter(Boolean);
  return { linhas };
}
E.on('/admin/lote', async () => {
  const box = shell('Matrícula em lote', 'Administração · pessoas');
  const st = { modo: (location.hash.split('?modo=')[1] || 'matricula') === 'desmatricula' ? 'desmatricula' : 'matricula', parsed: null };
  const groups = (await q(sb.from('groups').select('name').order('name'))).map(g => g.name);
  const draw = () => {
    const cfg = LOTE[st.modo];
    box.innerHTML = `<div class="row" style="gap:8px;margin-bottom:24px">${Object.entries(LOTE).map(([k, v]) => `<button class="btn ${st.modo === k ? 'btn-primary' : 'btn-ghost'} btn-sm" data-modo="${k}">${v.titulo}</button>`).join('')}</div>
      <div class="notice">${cfg.ajuda}</div>
      <div class="card" style="margin-top:24px"><span class="kicker">01 · Baixe o modelo e preencha</span>
        <p class="mini" style="margin-top:8px">Colunas: ${cfg.colunas.map(c => `<b>${esc(c)}</b>`).join(' · ')}. A primeira linha da planilha precisa ser a dos títulos.</p>
        <button class="btn btn-secondary btn-sm" id="lModelo" style="margin-top:12px">Baixar planilha modelo</button></div>
      <div class="card" style="margin-top:16px"><span class="kicker">02 · Envie a planilha preenchida</span>
        <div class="field" style="margin-top:12px"><input type="file" id="lFile" accept=".xlsx,.xls,.csv"><span class="mini">Excel (.xlsx) ou CSV. Até 1.000 linhas por envio.</span></div></div>
      <div id="lPrev" style="margin-top:24px"></div>`;
    box.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { st.modo = b.dataset.modo; st.parsed = null; draw(); });
    box.querySelector('#lModelo').onclick = async () => {
      try { const X = await loadXlsx(); const wb = X.utils.book_new(); const ws = X.utils.aoa_to_sheet([cfg.colunas].concat(cfg.exemplo)); ws['!cols'] = cfg.colunas.map(c => ({ wch: Math.max(16, c.length + 4) }));
        X.utils.book_append_sheet(wb, ws, st.modo === 'matricula' ? 'Matrícula' : 'Desmatrícula');
        if (st.modo === 'matricula') X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Grupos que já existem na Escola'], ...groups.map(g => [g])]), 'Grupos');
        X.writeFile(wb, cfg.arquivo); } catch (e) { toast(errMsg(e)); }
    };
    box.querySelector('#lFile').onchange = async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      try { st.parsed = parseRows(st.modo, await readSheet(f), groups); st.nome = f.name; preview(); } catch (e) { toast('Não consegui ler a planilha: ' + errMsg(e)); }
    };
  };
  const preview = () => {
    const out = box.querySelector('#lPrev'), p = st.parsed;
    if (p.erroGeral) { out.innerHTML = `<div class="form-error">${esc(p.erroGeral)}</div>`; return; }
    const ok = p.linhas.filter(l => !l.erros.length), bad = p.linhas.filter(l => l.erros.length);
    const mat = st.modo === 'matricula';
    out.innerHTML = `<div class="card"><span class="kicker">03 · Confira antes de confirmar</span>
      <p style="margin-top:8px"><b>${p.linhas.length}</b> linha(s) em ${esc(st.nome)} · <b>${ok.length}</b> prontas · <b>${bad.length}</b> com erro${bad.length ? ' (essas não serão enviadas)' : ''}</p>
      <div class="table-wrap" style="margin-top:12px;max-height:420px;overflow:auto"><table><thead><tr><th>Linha</th>${mat ? '<th>Nome</th>' : ''}<th>E-mail</th>${mat ? '<th>Tipo</th><th>Envia e-mail</th>' : ''}<th>Grupo</th><th>Situação</th></tr></thead><tbody>
      ${p.linhas.map(l => `<tr><td>${l.linha}</td>${mat ? `<td>${esc(l.dados.nome)}</td>` : ''}<td>${esc(l.dados.email)}</td>${mat ? `<td>${esc(l.dados.tipo.toUpperCase())}</td><td>${esc(l.dados.envia_email)}</td>` : ''}<td class="mini">${esc(mat ? l.dados.grupos.join(', ') : (l.dados.grupo || 'Sem grupo: desativa o acesso'))}</td>
        <td class="mini">${l.erros.length ? `<span class="chip solid">Erro</span> ${esc(l.erros.join(' · '))}` : `<span class="chip">Pronta</span>${l.avisos.length ? ' ' + esc(l.avisos.join(' · ')) : ''}`}</td></tr>`).join('')}</tbody></table></div>
      <div class="row" style="margin-top:16px"><button class="btn btn-primary" id="lGo" ${ok.length ? '' : 'disabled'}>${mat ? `Matricular ${ok.length} pessoa(s)` : `Desmatricular ${ok.length} pessoa(s)`}</button>${bad.length ? '<button class="btn btn-ghost btn-sm" id="lErr">Baixar linhas com erro</button>' : ''}</div><div id="lRes" style="margin-top:16px"></div></div>`;
    if (bad.length) out.querySelector('#lErr').onclick = () => downloadCsv('linhas-com-erro.csv', ['Linha', 'E-mail', 'Erro'], bad.map(l => [l.linha, l.dados.email, l.erros.join(' · ')]));
    out.querySelector('#lGo').onclick = async () => {
      const btn = out.querySelector('#lGo');
      if (!(await confirmBox(mat ? `Matricular ${ok.length} pessoa(s)?` : `Desmatricular ${ok.length} pessoa(s)? Quem não tiver grupo na planilha terá o acesso desativado.`, mat ? 'Matricular' : 'Desmatricular'))) return;
      btn.disabled = true; btn.textContent = 'Processando...';
      const res = [];
      try {
        for (let i = 0; i < ok.length; i += 200) {
          const part = await rpc(mat ? 'admin_bulk_enroll' : 'admin_bulk_unenroll', { p_rows: ok.slice(i, i + 200).map(l => l.dados) });
          res.push(...part); btn.textContent = `Processando ${Math.min(i + 200, ok.length)}/${ok.length}`;
        }
      } catch (e) { out.querySelector('#lRes').innerHTML = `<div class="form-error">${esc(errMsg(e))}${/admin_bulk|function|schema cache/i.test(errMsg(e)) ? ' · Falta rodar o arquivo 05_etapa2_matricula_em_lote.sql no Supabase.' : ''}</div>`; btn.disabled = false; btn.textContent = 'Tentar de novo'; return; }
      const cont = {}; res.forEach(r => cont[r.resultado] = (cont[r.resultado] || 0) + 1);
      out.querySelector('#lRes').innerHTML = `<div class="notice"><b>Concluído.</b> ${Object.entries(cont).map(([k, v]) => `${v} ${esc(k)}`).join(' · ')}${mat && res.some(r => /fila/.test(r.mensagem)) ? '<br>Os e-mails marcados com S ficaram na fila e serão enviados quando a etapa de e-mails estiver ativa. Até lá, mande o link da Escola para a pessoa fazer o Primeiro acesso.' : ''}</div>
        <div class="row" style="margin-top:12px"><button class="btn btn-secondary btn-sm" id="lRx">Baixar resultado</button><a class="btn btn-ghost btn-sm" href="#/admin/colaboradores">Ver colaboradores</a></div>`;
      out.querySelector('#lRx').onclick = () => downloadCsv(`resultado-${st.modo}.csv`, ['Linha', 'E-mail', 'Resultado', 'Mensagem'], res.map(r => [r.linha, r.email, r.resultado, r.mensagem]).concat(bad.map(l => [l.linha, l.dados.email, 'erro', l.erros.join(' · ')])));
      btn.textContent = 'Feito';
    };
  };
  draw();
}, ADM);

/* ---------------------------------------------------------- GRUPOS */
E.on('/admin/grupos', async () => {
  const box = shell('Grupos', 'Administração · pessoas');
  const draw = async () => {
    const [groups, pg, cg, courses] = await Promise.all([q(sb.from('groups').select('*').order('name')), q(sb.from('profile_groups').select('*')), q(sb.from('course_groups').select('*')), q(sb.from('courses').select('id,title'))]);
    box.innerHTML = `<p class="muted">Grupos definem quem vê cada curso. Curso sem grupo fica liberado para todos. Para liberar, abra o curso em <a href="#/admin/cursos">Cursos</a>.</p>
      <div class="toolbar" style="margin-top:24px"><div class="field" style="flex:1"><label>Novo grupo</label><input class="input" id="gn" placeholder="Ex.: Franqueados SP"></div><button class="btn btn-primary" id="gadd">Criar grupo</button></div>
      <div class="table-wrap"><table><thead><tr><th>Grupo</th><th class="num">Pessoas</th><th>Cursos liberados</th><th></th></tr></thead><tbody>${groups.map(g => `<tr><td>${esc(g.name)}</td><td class="num">${pg.filter(x => x.group_id === g.id).length}</td><td class="mini">${esc(cg.filter(x => x.group_id === g.id).map(x => (courses.find(c => c.id === x.course_id) || {}).title).join(', ') || 'Cursos abertos a todos')}</td><td style="white-space:nowrap"><button class="link-btn" data-rn="${g.id}">Renomear</button> · <button class="link-btn" data-rm="${g.id}">Excluir</button></td></tr>`).join('')}</tbody></table></div>`;
    box.querySelector('#gadd').onclick = async () => { const n = box.querySelector('#gn').value.trim(); if (!n) return; try { await q(sb.from('groups').insert({ name: n })); toast('Grupo criado'); draw(); } catch (e) { toast(errMsg(e)); } };
    box.querySelectorAll('[data-rn]').forEach(b => b.onclick = async () => { const g = groups.find(x => x.id === b.dataset.rn); const n = prompt('Novo nome do grupo', g.name); if (!n || n === g.name) return; try { await q(sb.from('groups').update({ name: n.trim() }).eq('id', g.id)); const al = await q(sb.from('allowed_emails').select('email,group_names').contains('group_names', [g.name])); for (const a of al) await q(sb.from('allowed_emails').update({ group_names: a.group_names.map(x => x === g.name ? n.trim() : x) }).eq('email', a.email)); draw(); } catch (e) { toast(errMsg(e)); } });
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const g = groups.find(x => x.id === b.dataset.rm); if (!(await confirmBox(`Excluir o grupo ${g.name}? As pessoas continuam cadastradas, só saem do grupo.`, 'Excluir'))) return; try { await q(sb.from('groups').delete().eq('id', g.id)); draw(); } catch (e) { toast(errMsg(e)); } });
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- CURSOS */
E.on('/admin/cursos', async () => {
  const box = shell('Cursos', 'Administração · conteúdo');
  const [courses, lessons, quizzes, rows] = await Promise.all([q(sb.from('courses').select('*').order('sort')), q(sb.from('lessons').select('id,course_id,title,video_path,video_external_url,duration_sec')), q(sb.from('quizzes').select('id,course_id')), rpc('admin_progress')]);
  box.innerHTML = `<div class="toolbar"><button class="btn btn-primary" id="newC">Criar curso</button><button class="btn btn-secondary" id="reDur">Reavaliar tempo dos vídeos</button></div>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>Curso</th><th>Situação</th><th class="num">Aulas</th><th class="num">Carga horária</th><th class="num">Vídeos na Escola</th><th class="num">Quizzes</th><th class="num">Alunos</th><th class="num">Concluíram</th><th></th></tr></thead><tbody>
    ${courses.map((c, k) => { const ls = lessons.filter(l => l.course_id === c.id); const rs = rows.filter(r => r.course_id === c.id && r.active); return `<tr><td>${pad2(k + 1)}</td><td><a href="#/admin/curso/${c.id}">${esc(c.title)}</a><div class="mini">${esc(c.category)} · ${fmtWork(c.workload_minutes)}</div></td><td>${c.published ? '<span class="chip">Publicado</span>' : '<span class="chip ink">Rascunho</span>'}</td><td class="num">${ls.length}</td><td class="num">${fmtWork(c.workload_minutes)}${ls.some(l => !l.duration_sec) ? `<div class="mini">${ls.filter(l => !l.duration_sec).length} sem tempo</div>` : ''}</td><td class="num">${ls.filter(l => l.video_path).length}/${ls.length}</td><td class="num">${quizzes.filter(z => z.course_id === c.id).length}</td><td class="num">${rs.length}</td><td class="num">${rs.filter(r => r.completed_at).length}</td><td><a href="#/admin/curso/${c.id}">Editar</a> · <a href="#/curso/${c.id}">Ver</a></td></tr>`; }).join('')}</tbody></table></div>
    <p class="mini" style="margin-top:12px">"Vídeos na Escola" mostra quantas aulas já têm vídeo protegido. As demais mostram "Vídeo em preparação" até o envio.<br>A carga horária é a soma do tempo das aulas e se atualiza sozinha. "Reavaliar tempo dos vídeos" mede de novo cada vídeo enviado e corrige o que estiver diferente.</p>`;
  box.querySelector('#reDur').onclick = () => reavaliarDuracoes(lessons, courses);
  box.querySelector('#newC').onclick = async () => {
    const title = prompt('Nome do novo curso'); if (!title) return;
    const slug = title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.random().toString(36).slice(2, 6);
    try { const c = await q(sb.from('courses').insert({ title, slug, sort: courses.length + 1, published: false }).select().single()); location.hash = '#/admin/curso/' + c.id; } catch (e) { toast(errMsg(e)); }
  };
}, ADM);

function uploadWithProgress(path, file, onProg) {
  // envio com porcentagem real (até 50 MB por arquivo no plano gratuito)
  return sb.auth.getSession().then(({ data }) => new Promise((resolve, reject) => {
    const token = data && data.session && data.session.access_token;
    const cfg = window.ESCOLA_CONFIG;
    const url = `${cfg.supabaseUrl}/storage/v1/object/conteudo/${path.split('/').map(encodeURIComponent).join('/')}`;
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.setRequestHeader('apikey', cfg.supabaseAnonKey);
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('cache-control', 'max-age=3600');
    if (file.type) xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProg) onProg(Math.max(2, Math.round(e.loaded * 100 / e.total))); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProg && onProg(100); resolve(path); }
      else { let m = xhr.responseText; try { const j = JSON.parse(m); m = j.message || j.error || m; } catch (e) { } reject(new Error(/exceeded|too large|413/i.test(m + xhr.status) ? 'O arquivo passa do limite de 50 MB do plano gratuito.' : m || ('Erro ' + xhr.status))); }
    };
    xhr.onerror = () => reject(new Error('A conexão caiu durante o envio. Tente de novo.'));
    xhr.send(file);
  }));
}
function videoDuration(file) {
  return new Promise(res => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => { res(Math.round(v.duration || 0)); URL.revokeObjectURL(v.src); }; v.onerror = () => res(0); v.src = URL.createObjectURL(file); });
}
function urlDuration(url) {
  return new Promise(res => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; const t = setTimeout(() => { v.src = ''; res(0); }, 30000);
    v.onloadedmetadata = () => { clearTimeout(t); const d = Math.round(v.duration || 0); v.src = ''; res(isFinite(d) ? d : 0); }; v.onerror = () => { clearTimeout(t); res(0); }; v.src = url; });
}
async function reavaliarDuracoes(lessons, courses) {
  const cname = Object.fromEntries(courses.map(c => [c.id, c.title]));
  const comVideo = lessons.filter(l => l.video_path), semVideo = lessons.filter(l => !l.video_path && !l.duration_sec);
  const { card } = modal(`<div class="modal-head"><div><span class="kicker">Cursos</span><div class="h2">Reavaliar tempo dos vídeos</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div>
    <p class="muted">Medindo ${comVideo.length} vídeo(s) enviados à Escola. Não feche esta janela.</p><div class="bar" style="margin-top:16px"><span id="rdBar" style="width:0%"></span></div><div id="rdOut" style="margin-top:16px"></div>`, { wide: true });
  const upd = [], ok = [], fail = [];
  let done = 0;
  const queue = comVideo.slice();
  const worker = async () => {
    while (queue.length) {
      const l = queue.shift();
      try {
        const d = await urlDuration(await E.signedUrl(l.video_path));
        if (!d) fail.push(l);
        else if (Math.abs(d - (l.duration_sec || 0)) > 1) { await rpc('admin_set_lesson_duration', { p_lesson: l.id, p_sec: d }); upd.push([l, d]); }
        else ok.push(l);
      } catch (e) { fail.push(l); }
      done++; card.querySelector('#rdBar').style.width = Math.round(done * 100 / (comVideo.length || 1)) + '%';
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  card.querySelector('#rdBar').style.width = '100%';
  const li = (l, extra) => `<li>${esc(l.title)} <span class="mini">· ${esc(cname[l.course_id] || '')}${extra || ''}</span></li>`;
  card.querySelector('#rdOut').innerHTML = `<div class="notice"><b>${upd.length}</b> aula(s) corrigida(s) · <b>${ok.length}</b> já estavam certas${fail.length ? ` · <b>${fail.length}</b> não deu para medir` : ''}. A carga horária dos cursos foi recalculada.</div>
    ${upd.length ? `<p class="kicker" style="margin-top:16px">Corrigidas</p><ul class="list-plain">${upd.map(([l, d]) => li(l, ` · ${fmtMin(l.duration_sec) || '0:00'} → ${fmtMin(d)}`)).join('')}</ul>` : ''}
    ${fail.length ? `<p class="kicker" style="margin-top:16px">Não deu para medir (confira o arquivo)</p><ul class="list-plain">${fail.map(l => li(l)).join('')}</ul>` : ''}
    ${semVideo.length ? `<p class="kicker" style="margin-top:16px">Sem vídeo na Escola e sem tempo (${semVideo.length})</p><p class="mini">Essas aulas ainda usam o link do Bitrix ou são de leitura. Envie o vídeo ou digite a duração em Editar aula, senão o curso fica com carga horária menor que a real.</p><ul class="list-plain">${semVideo.map(l => li(l)).join('')}</ul>` : ''}`;
  E.invalidate();
  card.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => E.render()));
}
const safeName = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(-80);

E.on('/admin/curso/:id', async (id) => {
  const box = shell('Editar curso', 'Administração · conteúdo');
  const load = () => Promise.all([q(sb.from('courses').select('*').eq('id', id).single()), q(sb.from('modules').select('*').eq('course_id', id).order('sort')), q(sb.from('lessons').select('*').eq('course_id', id).order('sort')),
    q(sb.from('quizzes').select('*').eq('course_id', id).order('sort')), q(sb.from('materials').select('*').eq('course_id', id).order('created_at')), q(sb.from('groups').select('*').order('name')), q(sb.from('course_groups').select('*').eq('course_id', id))]);
  const draw = async () => {
    const [c, mods, lessons, quizzes, mats, groups, cg] = await load();
    box.parentElement.querySelector('.h1').textContent = c.title;
    box.innerHTML = `<div class="row" style="margin-bottom:24px"><a class="btn btn-secondary btn-sm" href="#/curso/${id}">Ver como aluno</a><a class="btn btn-ghost btn-sm" href="#/admin/cursos">Todos os cursos</a></div>
    <div class="editor-block"><span class="kicker">01 · Dados do curso</span><div class="grid g2" style="margin-top:16px">
      <div class="field"><label>Nome</label><input class="input" id="cTitle" value="${esc(c.title)}"></div><div class="field"><label>Subtítulo</label><input class="input" id="cSub" value="${esc(c.subtitle)}"></div>
      <div class="field"><label>Especialista responsável</label><input class="input" id="cSpec" value="${esc(c.specialist)}"></div><div class="field"><label>Área do especialista</label><input class="input" id="cRole" value="${esc(c.specialist_role)}"></div>
      <div class="field"><label>Categoria</label><input class="input" id="cCat" value="${esc(c.category)}"></div><div class="field"><label>Nível</label><input class="input" id="cLvl" value="${esc(c.level)}"></div>
      <div class="field"><label>Carga horária (minutos)</label><input class="input" id="cWork" type="number" min="0" value="${c.workload_minutes}" ${c.workload_auto !== false ? 'readonly' : ''}>
        <label class="check" style="margin-top:6px"><input type="checkbox" id="cWAuto" ${c.workload_auto !== false ? 'checked' : ''}>Calcular sozinho pela soma do tempo das aulas</label>
        <span class="mini" id="cWInfo">${c.workload_auto !== false ? `Soma das aulas: ${fmtWork(Math.ceil(lessons.reduce((a, l) => a + (l.duration_sec || 0), 0) / 60))}${lessons.some(l => !l.duration_sec) ? ` · ${lessons.filter(l => !l.duration_sec).length} aula(s) sem tempo` : ''}` : 'Valor digitado manualmente.'}</span></div><div class="field"><label>Ordem no catálogo</label><input class="input" id="cSort" type="number" value="${c.sort}"></div></div>
      <div class="field"><label>Descrição</label><textarea class="input" id="cDesc" rows="4">${esc(c.description)}</textarea></div>
      <div class="field"><label>Objetivos de aprendizagem (um por linha)</label><textarea class="input" id="cObj" rows="4">${esc((c.objectives || []).join('\n'))}</textarea></div>
      <div class="field"><label>Imagem de apresentação (opcional)</label><div class="row"><input type="file" id="cCover" accept="image/png,image/jpeg,image/webp"><span class="mini">${c.cover_path ? 'Imagem enviada' : 'Sem imagem: usa a capa padrão da marca'}</span>${c.cover_path ? '<button class="link-btn" id="cCoverRm">Remover imagem</button>' : ''}</div></div>
      <label class="check"><input type="checkbox" id="cSeq" ${c.sequential ? 'checked' : ''}>Exigir as aulas na ordem (libera a próxima só depois de concluir a anterior)</label>
      <label class="check" style="margin-top:8px"><input type="checkbox" id="cPub" ${c.published ? 'checked' : ''}>Publicado (visível para os colaboradores)</label>
      <div class="field" style="margin-top:16px"><label>Liberar para os grupos</label><div class="grid g3" style="gap:8px">${groups.map(g => `<label class="check"><input type="checkbox" class="cg" value="${g.id}" ${cg.some(x => x.group_id === g.id) ? 'checked' : ''}>${esc(g.name)}</label>`).join('')}</div><span class="mini">Nenhum marcado = liberado para todos.</span></div>
      <div class="row" style="margin-top:16px"><button class="btn btn-primary" id="cSave">Salvar dados do curso</button><span class="spacer"></span><button class="link-btn" id="cDel">Excluir curso</button></div></div>

    <div class="editor-block"><div class="row" style="justify-content:space-between"><span class="kicker">02 · Módulos e aulas</span><button class="btn btn-secondary btn-sm" id="addMod">Adicionar módulo</button></div>
      ${mods.map((m, k) => `<div style="margin-top:24px"><div class="row"><b style="color:var(--accent)">${pad2(k + 1)}</b><span class="h3" style="flex:1">${esc(m.title)}${m.abre_em || m.abre_apos_dias ? `<span class="mini" style="display:block">${[m.abre_em && `Abre em ${fmtDateTime(m.abre_em)}`, m.abre_apos_dias && `Abre ${m.abre_apos_dias} dia(s) depois do início do curso`].filter(Boolean).join(' · ')}</span>` : ''}</span><button class="link-btn" data-mup="${m.id}">Subir</button>·<button class="link-btn" data-med="${m.id}">Renomear</button>·<button class="link-btn" data-mab="${m.id}">Abertura</button>·<button class="link-btn" data-mdel="${m.id}">Excluir</button></div>
        ${lessons.filter(l => l.module_id === m.id).map((l, j, arr) => `<div class="editor-row"><span class="mini">${pad2(j + 1)}</span><span class="t">${esc(l.title)}<div class="mini">${l.video_path ? 'Vídeo protegido na Escola' : l.content_html ? 'Leitura' : 'Vídeo em preparação'}${l.duration_sec ? ' · ' + fmtMin(l.duration_sec) : ''}</div></span>
          <button class="link-btn" data-lup="${l.id}" ${j === 0 ? 'disabled' : ''}>Subir</button>·<button class="link-btn" data-led="${l.id}">Editar</button>·<button class="link-btn" data-ldel="${l.id}">Excluir</button></div>`).join('')}
        <div style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-ladd="${m.id}">Adicionar aula</button></div></div>`).join('') || '<p class="muted" style="margin-top:16px">Nenhum módulo ainda.</p>'}</div>

    <div class="editor-block"><div class="row" style="justify-content:space-between"><span class="kicker">03 · Quizzes e avaliação final</span><button class="btn btn-secondary btn-sm" id="addQuiz">Criar quiz</button></div>
      ${quizzes.map(z => `<div class="editor-row"><span class="t">${esc(z.title)}<div class="mini">${z.kind === 'final' ? 'Avaliação final' : z.kind === 'aula' ? 'Quiz da aula' : 'Quiz do módulo'} · nota mínima ${z.pass_pct}% · ${z.max_attempts ? z.max_attempts + ' tentativas' : 'tentativas ilimitadas'}${z.time_limit_min ? ' · ' + z.time_limit_min + ' min' : ''}${z.num_questions ? ' · sorteia ' + z.num_questions : ''}</div></span><a href="#/admin/quiz/${z.id}">Editar questões e regras</a></div>`).join('') || '<p class="muted" style="margin-top:16px">Nenhum quiz.</p>'}</div>

    <div class="editor-block"><span class="kicker">04 · Materiais de apoio</span>
      ${mats.map(m => `<div class="editor-row"><span class="t">${esc(m.title)}<div class="mini">${m.lesson_id ? 'Na aula: ' + esc((lessons.find(l => l.id === m.lesson_id) || {}).title || '') : 'No curso'}</div></span><button class="link-btn" data-mdl="${esc(m.file_path)}">Baixar</button>·<button class="link-btn" data-matdel="${m.id}">Excluir</button></div>`).join('') || '<p class="muted" style="margin-top:8px">Nenhum material.</p>'}
      <div class="grid g3" style="margin-top:16px;align-items:end"><div class="field"><label>Título</label><input class="input" id="matT"></div><div class="field"><label>Onde</label><select class="input" id="matL"><option value="">No curso</option>${lessons.map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('')}</select></div><div class="field"><label>Arquivo (até 50 MB)</label><input type="file" id="matF"></div></div>
      <button class="btn btn-secondary btn-sm" id="matAdd">Enviar material</button></div>`;

    const $ = (s) => box.querySelector(s);
    $('#cSave').onclick = async () => {
      try {
        await q(sb.from('courses').update({ title: $('#cTitle').value.trim(), subtitle: $('#cSub').value.trim(), specialist: $('#cSpec').value.trim(), specialist_role: $('#cRole').value.trim(), category: $('#cCat').value.trim(), level: $('#cLvl').value.trim(),
          workload_minutes: +$('#cWork').value || 0, workload_auto: $('#cWAuto').checked, sort: +$('#cSort').value || 0, description: $('#cDesc').value.trim(), objectives: $('#cObj').value.split('\n').map(x => x.trim()).filter(Boolean),
          sequential: $('#cSeq').checked, published: $('#cPub').checked, updated_at: new Date().toISOString() }).eq('id', id));
        const sel = Array.from(box.querySelectorAll('.cg:checked')).map(x => x.value);
        await q(sb.from('course_groups').delete().eq('course_id', id));
        if (sel.length) await q(sb.from('course_groups').insert(sel.map(g => ({ course_id: id, group_id: g }))));
        const f = $('#cCover').files[0];
        if (f) { const p = `capas/${id}-${Date.now()}-${safeName(f.name)}`; await uploadWithProgress(p, f); await q(sb.from('courses').update({ cover_path: p }).eq('id', id)); }
        E.invalidate(); toast('Curso salvo'); draw();
      } catch (e) { toast(errMsg(e)); }
    };
    $('#cWAuto').onchange = () => { $('#cWork').readOnly = $('#cWAuto').checked; $('#cWInfo').textContent = $('#cWAuto').checked ? 'Será recalculado ao salvar.' : 'Digite a carga horária em minutos.'; };
    if ($('#cCoverRm')) $('#cCoverRm').onclick = async () => { await q(sb.from('courses').update({ cover_path: null }).eq('id', id)); draw(); };
    $('#cDel').onclick = async () => { if (!(await confirmBox(`Excluir o curso "${c.title}" com todas as aulas, quizzes e o progresso dos alunos? Não dá para desfazer.`, 'Excluir curso'))) return; try { await q(sb.from('courses').delete().eq('id', id)); E.invalidate(); location.hash = '#/admin/cursos'; } catch (e) { toast(errMsg(e)); } };
    $('#addMod').onclick = async () => { const t = prompt('Nome do módulo'); if (!t) return; await q(sb.from('modules').insert({ course_id: id, title: t, sort: mods.length + 1 })); draw(); };
    box.querySelectorAll('[data-med]').forEach(b => b.onclick = async () => { const m = mods.find(x => x.id === b.dataset.med); const t = prompt('Nome do módulo', m.title); if (!t) return; await q(sb.from('modules').update({ title: t }).eq('id', m.id)); draw(); });
    box.querySelectorAll('[data-mab]').forEach(b => b.onclick = () => {
      const m = mods.find(x => x.id === b.dataset.mab), d = m.abre_em && new Date(m.abre_em);
      const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Abertura do módulo</span><div class="h2">${esc(m.title)}</div></div></div>
        <div class="field"><label for="abE">Abrir numa data (igual para todos)</label><input class="input" type="datetime-local" id="abE" value="${d ? new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}"></div>
        <div class="field"><label for="abD">Ou abrir quantos dias depois que a pessoa começar</label><input class="input" type="number" min="0" max="365" id="abD" value="${m.abre_apos_dias || ''}"><span class="mini">Conta dias corridos, incluindo fim de semana. No primeiro módulo, deixe vazio. Os dois campos vazios = sempre aberto.</span></div>
        <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="abS">Salvar</button></div>`);
      card.querySelector('#abS').onclick = async () => { const e = card.querySelector('#abE').value, n = +card.querySelector('#abD').value || null; try { await q(sb.from('modules').update({ abre_em: e ? new Date(e).toISOString() : null, abre_apos_dias: n }).eq('id', m.id)); E.invalidate(); close(); toast('Abertura salva'); draw(); } catch (x) { toast(errMsg(x)); } };
    });
    box.querySelectorAll('[data-mdel]').forEach(b => b.onclick = async () => { if (!(await confirmBox('Excluir o módulo com todas as suas aulas?', 'Excluir'))) return; await q(sb.from('modules').delete().eq('id', b.dataset.mdel)); draw(); });
    box.querySelectorAll('[data-mup]').forEach(b => b.onclick = () => swapSort('modules', mods, b.dataset.mup).then(draw));
    box.querySelectorAll('[data-lup]').forEach(b => b.onclick = () => { const l = lessons.find(x => x.id === b.dataset.lup); swapSort('lessons', lessons.filter(x => x.module_id === l.module_id), l.id).then(draw); });
    box.querySelectorAll('[data-ldel]').forEach(b => b.onclick = async () => { if (!(await confirmBox('Excluir esta aula e o progresso dos alunos nela?', 'Excluir'))) return; await q(sb.from('lessons').delete().eq('id', b.dataset.ldel)); draw(); });
    box.querySelectorAll('[data-ladd]').forEach(b => b.onclick = () => lessonForm(c, null, b.dataset.ladd, lessons.filter(l => l.module_id === b.dataset.ladd).length + 1).then(ok => ok && draw()));
    box.querySelectorAll('[data-led]').forEach(b => b.onclick = () => lessonForm(c, lessons.find(l => l.id === b.dataset.led)).then(ok => ok && draw()));
    $('#addQuiz').onclick = () => quizSettings({ course_id: id, kind: 'modulo', title: '', pass_pct: 70, shuffle_questions: true, shuffle_options: true, show_answers: true, keep_best: true, required: true, sort: quizzes.length + 1 }, mods, lessons).then(z => { if (z) location.hash = '#/admin/quiz/' + z.id; });
    box.querySelectorAll('[data-mdl]').forEach(b => b.onclick = () => E.downloadFile(b.dataset.mdl));
    box.querySelectorAll('[data-matdel]').forEach(b => b.onclick = async () => { const m = mats.find(x => x.id === b.dataset.matdel); if (!(await confirmBox('Excluir este material?', 'Excluir'))) return; await sb.storage.from('conteudo').remove([m.file_path]); await q(sb.from('materials').delete().eq('id', m.id)); draw(); });
    $('#matAdd').onclick = async () => {
      const f = $('#matF').files[0], t = $('#matT').value.trim() || (f && f.name);
      if (!f) return toast('Escolha um arquivo.');
      try { const p = `cursos/${id}/materiais/${Date.now()}-${safeName(f.name)}`; await uploadWithProgress(p, f, (v) => toast(`Enviando material ${v}%`, 60000)); await q(sb.from('materials').insert({ course_id: id, lesson_id: $('#matL').value || null, title: t, file_path: p })); toast('Material enviado'); draw(); }
      catch (e) { toast(errMsg(e)); }
    };
  };
  await draw();
}, ADM);

async function swapSort(table, list, id) {
  const sorted = list.slice().sort((a, b) => a.sort - b.sort);
  const i = sorted.findIndex(x => x.id === id); if (i <= 0) return;
  const a = sorted[i], b = sorted[i - 1];
  const sa = b.sort === a.sort ? a.sort - 1 : b.sort;
  await q(sb.from(table).update({ sort: sa }).eq('id', a.id));
  await q(sb.from(table).update({ sort: a.sort }).eq('id', b.id));
}

function lessonForm(course, l, moduleId, sort) {
  const isNew = !l;
  l = l || { title: '', description: '', key_points: [], video_external_url: '', content_html: '', complete_pct: 90, duration_sec: 0 };
  return new Promise(res => {
    const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Aula</span><div class="h2">${isNew ? 'Nova aula' : 'Editar aula'}</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div><div id="lErr"></div>
      <div class="field"><label>Título</label><input class="input" id="lT" value="${esc(l.title)}"></div>
      <div class="field"><label>Descrição</label><textarea class="input" id="lD" rows="3">${esc(l.description)}</textarea></div>
      <div class="field"><label>Vídeo protegido (MP4, até 50 MB no plano gratuito)</label><input type="file" id="lV" accept="video/mp4,video/webm,video/quicktime"><span class="mini">${l.video_path ? 'Já existe um vídeo enviado. Envie outro para substituir.' : 'Nenhum vídeo enviado ainda.'}</span>${l.video_path ? '<button class="link-btn" id="lVrm" style="align-self:flex-start">Remover vídeo enviado</button>' : ''}<div class="bar" id="lVp" hidden><span style="width:0%"></span></div></div>
      <div class="grid g2"><div class="field"><label>Duração (segundos)</label><input class="input" type="number" id="lDur" value="${l.duration_sec || 0}"></div><div class="field"><label>% do vídeo para concluir</label><input class="input" type="number" id="lPct" min="10" max="100" value="${l.complete_pct}"></div></div>
      <div class="field"><label>Pontos-chave (um por linha)</label><textarea class="input" id="lK" rows="5">${esc((l.key_points || []).join('\n'))}</textarea></div>
      <div class="field"><label>Conteúdo em texto (HTML, opcional)</label><textarea class="input" id="lH" rows="6" style="font-family:monospace;font-size:13px">${esc(l.content_html || '')}</textarea></div>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="lSave">Salvar aula</button></div>`, { wide: true });
    const $ = (s) => card.querySelector(s);
    if ($('#lVrm')) $('#lVrm').onclick = async () => { if (!(await confirmBox('Remover o vídeo enviado desta aula?', 'Remover'))) return; await sb.storage.from('conteudo').remove([l.video_path]); await q(sb.from('lessons').update({ video_path: null }).eq('id', l.id)); close(); res(true); };
    $('#lV').onchange = async () => { const f = $('#lV').files[0]; if (f) { const d = await videoDuration(f); if (d) $('#lDur').value = d; if (f.size > 50 * 1024 * 1024) $('#lErr').innerHTML = '<div class="form-error">O arquivo passa de 50 MB, limite do plano gratuito do Supabase. Comprima o vídeo ou use o plano Pro.</div>'; } };
    $('#lSave').onclick = async () => {
      const btn = $('#lSave'); btn.disabled = true;
      try {
        const row = { title: $('#lT').value.trim(), description: $('#lD').value.trim(), duration_sec: +$('#lDur').value || 0,
          complete_pct: Math.min(100, Math.max(10, +$('#lPct').value || 90)), key_points: $('#lK').value.split('\n').map(x => x.trim()).filter(Boolean), content_html: $('#lH').value };
        if (!row.title) throw new Error('Informe o título da aula.');
        let id = l.id;
        if (isNew) { const ins = await q(sb.from('lessons').insert(Object.assign(row, { course_id: course.id, module_id: moduleId, sort })).select().single()); id = ins.id; }
        else await q(sb.from('lessons').update(row).eq('id', id));
        const f = $('#lV').files[0];
        if (f) {
          $('#lVp').hidden = false; $('#lVp span').style.width = '2%';
          btn.textContent = 'Enviando vídeo 0%';
          $('#lErr').innerHTML = '<div class="notice">Enviando o vídeo. Não feche esta janela até terminar.</div>';
          const p = `cursos/${course.id}/videos/${id}-${Date.now()}-${safeName(f.name)}`;
          await uploadWithProgress(p, f, (v) => { $('#lVp span').style.width = v + '%'; btn.textContent = v < 100 ? `Enviando vídeo ${v}%` : 'Finalizando...'; });
          if (l.video_path) await sb.storage.from('conteudo').remove([l.video_path]);
          await q(sb.from('lessons').update({ video_path: p }).eq('id', id));
        }
        E.invalidate(); toast('Aula salva'); close(); res(true);
      } catch (e) { $('#lErr').innerHTML = `<div class="form-error">${esc(errMsg(e))}</div>`; btn.disabled = false; btn.textContent = 'Salvar aula'; }
    };
  });
}

function quizSettings(z, mods, lessons) {
  const isNew = !z.id;
  return new Promise(res => {
    const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Quiz</span><div class="h2">${isNew ? 'Criar quiz' : 'Regras do quiz'}</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div><div id="zErr"></div>
      <div class="field"><label>Título</label><input class="input" id="zT" value="${esc(z.title)}"></div>
      <div class="field"><label>Descrição (opcional)</label><textarea class="input" id="zD" rows="2">${esc(z.description || '')}</textarea></div>
      <div class="grid g2"><div class="field"><label>Tipo</label><select class="input" id="zK"><option value="modulo" ${z.kind === 'modulo' ? 'selected' : ''}>Quiz do módulo</option><option value="aula" ${z.kind === 'aula' ? 'selected' : ''}>Quiz da aula</option><option value="final" ${z.kind === 'final' ? 'selected' : ''}>Avaliação final</option></select></div>
        <div class="field"><label>Ligado a</label><select class="input" id="zRef"></select></div>
        <div class="field"><label>Nota mínima (%)</label><input class="input" type="number" id="zP" min="0" max="100" value="${z.pass_pct}"></div>
        <div class="field"><label>Máximo de tentativas (vazio = ilimitado)</label><input class="input" type="number" id="zA" min="1" value="${z.max_attempts || ''}"></div>
        <div class="field"><label>Tempo limite em minutos (vazio = livre)</label><input class="input" type="number" id="zM" min="1" value="${z.time_limit_min || ''}"></div>
        <div class="field"><label>Sortear quantas questões (vazio = todas)</label><input class="input" type="number" id="zN" min="1" value="${z.num_questions || ''}"></div></div>
      <label class="check"><input type="checkbox" id="zSq" ${z.shuffle_questions ? 'checked' : ''}>Embaralhar a ordem das questões</label>
      <label class="check"><input type="checkbox" id="zSo" ${z.shuffle_options ? 'checked' : ''}>Embaralhar as alternativas</label>
      <label class="check"><input type="checkbox" id="zSa" ${z.show_answers ? 'checked' : ''}>Mostrar correção e explicação depois do envio</label>
      <label class="check"><input type="checkbox" id="zKb" ${z.keep_best ? 'checked' : ''}>Vale a melhor nota (desmarcado: vale a última)</label>
      <label class="check"><input type="checkbox" id="zRq" ${z.required ? 'checked' : ''}>Obrigatório para concluir o curso e emitir o certificado</label>
      <div class="modal-actions">${!isNew ? '<button class="link-btn" id="zDel" style="margin-right:auto">Excluir quiz</button>' : ''}<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="zSave">Salvar</button></div>`);
    const $ = (s) => card.querySelector(s);
    const fillRef = () => { const k = $('#zK').value; $('#zRef').innerHTML = k === 'final' ? '<option value="">Fim do curso</option>' : k === 'aula' ? lessons.map(l => `<option value="${l.id}" ${z.lesson_id === l.id ? 'selected' : ''}>${esc(l.title)}</option>`).join('') : mods.map(m => `<option value="${m.id}" ${z.module_id === m.id ? 'selected' : ''}>${esc(m.title)}</option>`).join(''); };
    $('#zK').onchange = fillRef; fillRef();
    if ($('#zDel')) $('#zDel').onclick = async () => { if (!(await confirmBox('Excluir este quiz, as questões e o histórico de tentativas?', 'Excluir'))) return; await q(sb.from('quizzes').delete().eq('id', z.id)); close(); res('deleted'); };
    $('#zSave').onclick = async () => {
      const k = $('#zK').value, ref = $('#zRef').value || null;
      const lessonRef = k === 'aula' ? lessons.find(l => l.id === ref) : null;
      const row = { course_id: z.course_id, title: $('#zT').value.trim(), description: $('#zD').value.trim(), kind: k, module_id: k === 'modulo' ? ref : (lessonRef ? lessonRef.module_id : null), lesson_id: k === 'aula' ? ref : null,
        pass_pct: +$('#zP').value || 0, max_attempts: +$('#zA').value || null, time_limit_min: +$('#zM').value || null, num_questions: +$('#zN').value || null,
        shuffle_questions: $('#zSq').checked, shuffle_options: $('#zSo').checked, show_answers: $('#zSa').checked, keep_best: $('#zKb').checked, required: $('#zRq').checked };
      if (!row.title) { $('#zErr').innerHTML = '<div class="form-error">Informe o título.</div>'; return; }
      try { const out = isNew ? await q(sb.from('quizzes').insert(Object.assign(row, { sort: z.sort })).select().single()) : await q(sb.from('quizzes').update(row).eq('id', z.id).select().single()); E.invalidate(); close(); res(out); }
      catch (e) { $('#zErr').innerHTML = `<div class="form-error">${esc(errMsg(e))}</div>`; }
    };
  });
}

E.on('/admin/quiz/:id', async (id) => {
  const box = shell('Editar quiz', 'Administração · avaliações');
  const draw = async () => {
    const z = await q(sb.from('quizzes').select('*').eq('id', id).single());
    const [c, mods, lessons, qs, opts, atts] = await Promise.all([q(sb.from('courses').select('id,title').eq('id', z.course_id).single()), q(sb.from('modules').select('*').eq('course_id', z.course_id).order('sort')), q(sb.from('lessons').select('id,title,module_id').eq('course_id', z.course_id).order('sort')),
      q(sb.from('questions').select('*').eq('quiz_id', id).order('sort')), q(sb.from('options').select('*').order('sort')), q(sb.from('quiz_attempts').select('answers,question_ids,finished_at').eq('quiz_id', id).not('finished_at', 'is', null))]);
    box.parentElement.querySelector('.h1').textContent = z.title;
    // índice de acerto por questão
    const stat = {}; atts.forEach(a => (a.question_ids || []).forEach(qid => { const s = stat[qid] = stat[qid] || { n: 0, ok: 0 }; s.n++; const right = opts.find(o => o.question_id === qid && o.is_correct); if (right && a.answers && a.answers[qid] === right.id) s.ok++; }));
    box.innerHTML = `<div class="row" style="margin-bottom:24px"><a class="btn btn-ghost btn-sm" href="#/admin/curso/${c.id}">${esc(c.title)}</a><button class="btn btn-secondary btn-sm" id="zCfg">Regras do quiz</button><button class="btn ${z.modo_voz ? 'btn-primary' : 'btn-secondary'} btn-sm" id="zVoz">Quiz por voz · ${z.modo_voz ? 'ligado' : 'desligado'}</button><a class="btn btn-ghost btn-sm" href="#/quiz/${id}">Ver como aluno</a></div>
      <p class="muted">${z.kind === 'final' ? 'Avaliação final' : 'Quiz'} · nota mínima ${z.pass_pct}% · ${z.max_attempts ? z.max_attempts + ' tentativas' : 'tentativas ilimitadas'}${z.time_limit_min ? ' · ' + z.time_limit_min + ' min' : ''}${z.num_questions ? ' · sorteia ' + z.num_questions + ' de ' + qs.length : ' · ' + qs.length + ' questões'} · ${atts.length} tentativa(s) enviada(s)</p>
      <div style="margin-top:24px">${qs.map((x, k) => { const os = opts.filter(o => o.question_id === x.id); const s = stat[x.id]; return `<div class="editor-block"><div class="row" style="justify-content:space-between"><span class="kicker">Questão ${pad2(k + 1)}${s ? ` · ${Math.round(s.ok * 100 / s.n)}% de acerto em ${s.n}` : ''}</span><span><button class="link-btn" data-qed="${x.id}">Editar</button> · <button class="link-btn" data-qdel="${x.id}">Excluir</button></span></div>
        ${x.case_text ? `<div class="qcase" style="margin:12px 0"><span class="kicker">Case</span>${esc(x.case_text)}</div>` : ''}<div class="h3" style="margin-top:8px">${esc(x.prompt)}</div>
        <ul class="list-plain" style="margin-top:8px">${os.map(o => `<li>${o.is_correct ? '<span class="chip solid">Certa</span> ' : ''}${esc(o.text)}</li>`).join('')}</ul>${x.explanation ? `<p class="mini" style="margin-top:8px">Explicação: ${esc(x.explanation)}</p>` : ''}</div>`; }).join('') || '<div class="empty">Nenhuma questão ainda.</div>'}</div>
      <button class="btn btn-primary" id="qAdd" style="margin-top:16px">Adicionar questão</button>`;
    box.querySelector('#zVoz').onclick = async () => {
      const liga = !z.modo_voz;
      if (!(await confirmBox(liga ? 'Ligar o quiz por voz? A IA lê as perguntas sem as alternativas e o comercial responde falando. A nota mínima e as tentativas continuam as mesmas.' : 'Desligar o quiz por voz? O quiz volta a ser de múltipla escolha.', liga ? 'Ligar' : 'Desligar'))) return;
      try { await q(sb.from('quizzes').update({ modo_voz: liga }).eq('id', id)); E.invalidate(); toast(liga ? 'Quiz por voz ligado' : 'Quiz por voz desligado'); draw(); } catch (e) { toast(errMsg(e)); }
    };
    box.querySelector('#zCfg').onclick = () => quizSettings(z, mods, lessons).then(r => { if (r === 'deleted') location.hash = '#/admin/curso/' + c.id; else if (r) draw(); });
    box.querySelector('#qAdd').onclick = () => questionForm(id, null, [], qs.length + 1).then(ok => ok && draw());
    box.querySelectorAll('[data-qed]').forEach(b => b.onclick = () => questionForm(id, qs.find(x => x.id === b.dataset.qed), opts.filter(o => o.question_id === b.dataset.qed)).then(ok => ok && draw()));
    box.querySelectorAll('[data-qdel]').forEach(b => b.onclick = async () => { if (!(await confirmBox('Excluir esta questão?', 'Excluir'))) return; await q(sb.from('questions').delete().eq('id', b.dataset.qdel)); draw(); });
  };
  await draw();
}, ADM);

function questionForm(quizId, x, opts, sort) {
  const isNew = !x;
  x = x || { case_text: '', prompt: '', explanation: '' };
  let list = opts.length ? opts.map(o => ({ text: o.text, ok: o.is_correct })) : [{ text: '', ok: true }, { text: '', ok: false }, { text: '', ok: false }, { text: '', ok: false }];
  return new Promise(res => {
    const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Questão</span><div class="h2">${isNew ? 'Nova questão' : 'Editar questão'}</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div><div id="qErr"></div>
      <div class="field"><label>Case ou situação (opcional)</label><textarea class="input" id="qC" rows="2" placeholder="Ex.: O cliente quer pagar no cartão numa venda por videochamada.">${esc(x.case_text)}</textarea></div>
      <div class="field"><label>Pergunta</label><textarea class="input" id="qP" rows="2">${esc(x.prompt)}</textarea></div>
      <div class="field"><label>Alternativas (marque a certa)</label><div id="qO"></div><button class="link-btn" id="qOadd" style="align-self:flex-start">Adicionar alternativa</button></div>
      <div class="field"><label>Explicação mostrada depois da resposta</label><textarea class="input" id="qE" rows="2">${esc(x.explanation)}</textarea></div>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="qSave">Salvar questão</button></div>`, { wide: true });
    const $ = (s) => card.querySelector(s);
    const paint = () => {
      $('#qO').innerHTML = list.map((o, k) => `<div class="opt-edit"><input type="radio" name="ok" ${o.ok ? 'checked' : ''} data-ok="${k}" aria-label="Alternativa certa" style="width:18px;height:18px;accent-color:var(--accent)"><input class="input" data-t="${k}" value="${esc(o.text)}" placeholder="Alternativa ${k + 1}">${list.length > 2 ? `<button class="link-btn" data-rm="${k}">Remover</button>` : ''}</div>`).join('');
      $('#qO').querySelectorAll('[data-t]').forEach(i => i.oninput = () => list[+i.dataset.t].text = i.value);
      $('#qO').querySelectorAll('[data-ok]').forEach(i => i.onchange = () => list.forEach((o, k) => o.ok = k === +i.dataset.ok));
      $('#qO').querySelectorAll('[data-rm]').forEach(i => i.onclick = () => { list.splice(+i.dataset.rm, 1); if (!list.some(o => o.ok)) list[0].ok = true; paint(); });
    };
    $('#qOadd').onclick = () => { list.push({ text: '', ok: false }); paint(); };
    paint();
    $('#qSave').onclick = async () => {
      const clean = list.filter(o => o.text.trim());
      if (!$('#qP').value.trim()) return $('#qErr').innerHTML = '<div class="form-error">Escreva a pergunta.</div>';
      if (clean.length < 2 || clean.filter(o => o.ok).length !== 1) return $('#qErr').innerHTML = '<div class="form-error">Preencha pelo menos 2 alternativas e marque exatamente 1 certa.</div>';
      try {
        const row = { case_text: $('#qC').value.trim(), prompt: $('#qP').value.trim(), explanation: $('#qE').value.trim() };
        let qid = x.id;
        if (isNew) qid = (await q(sb.from('questions').insert(Object.assign(row, { quiz_id: quizId, sort })).select().single())).id;
        else { await q(sb.from('questions').update(row).eq('id', qid)); await q(sb.from('options').delete().eq('question_id', qid)); }
        await q(sb.from('options').insert(clean.map((o, k) => ({ question_id: qid, text: o.text.trim(), is_correct: o.ok, sort: k + 1 }))));
        close(); res(true);
      } catch (e) { $('#qErr').innerHTML = `<div class="form-error">${esc(errMsg(e))}</div>`; }
    };
  });
}

/* ---------------------------------------------------------- TRILHAS */
E.on('/admin/trilhas', async () => {
  const box = shell('Trilhas', 'Administração · conteúdo');
  const draw = async () => {
    const [trails, tc, courses] = await Promise.all([q(sb.from('trails').select('*').order('sort')), q(sb.from('trail_courses').select('*').order('sort')), q(sb.from('courses').select('id,title').order('sort'))]);
    box.innerHTML = `<button class="btn btn-primary" id="tAdd" style="margin-bottom:24px">Criar trilha</button>${trails.map(t => `<div class="editor-block"><div class="row" style="justify-content:space-between"><span class="h3">${esc(t.name)}</span><span><button class="link-btn" data-ted="${t.id}">Editar</button> · <button class="link-btn" data-tdel="${t.id}">Excluir</button></span></div><p class="mini">${esc(t.description)}</p>
      <ol class="numlist">${tc.filter(x => x.trail_id === t.id).map(x => `<li>${esc((courses.find(c => c.id === x.course_id) || {}).title || '')}</li>`).join('')}</ol></div>`).join('') || '<div class="empty">Nenhuma trilha.</div>'}`;
    const form = (t) => {
      t = t || { name: '', description: '' };
      const sel = tc.filter(x => x.trail_id === t.id).map(x => x.course_id);
      const { card, close } = modal(`<div class="modal-head"><div class="h2">${t.id ? 'Editar trilha' : 'Nova trilha'}</div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div>
        <div class="field"><label>Nome</label><input class="input" id="tN" value="${esc(t.name)}"></div><div class="field"><label>Descrição</label><textarea class="input" id="tD" rows="3">${esc(t.description)}</textarea></div>
        <div class="field"><label>Cursos (na ordem em que forem marcados)</label>${courses.map(c => `<label class="check"><input type="checkbox" value="${c.id}" ${sel.includes(c.id) ? 'checked' : ''}>${esc(c.title)}</label>`).join('')}</div>
        <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="tS">Salvar</button></div>`);
      const order = sel.slice();
      card.querySelectorAll('.check input').forEach(i => i.onchange = () => { const k = order.indexOf(i.value); if (i.checked && k < 0) order.push(i.value); if (!i.checked && k >= 0) order.splice(k, 1); });
      card.querySelector('#tS').onclick = async () => {
        try {
          const row = { name: card.querySelector('#tN').value.trim(), description: card.querySelector('#tD').value.trim() };
          const tid = t.id ? (await q(sb.from('trails').update(row).eq('id', t.id).select().single())).id : (await q(sb.from('trails').insert(Object.assign(row, { sort: trails.length + 1 })).select().single())).id;
          await q(sb.from('trail_courses').delete().eq('trail_id', tid));
          if (order.length) await q(sb.from('trail_courses').insert(order.map((cid, k) => ({ trail_id: tid, course_id: cid, sort: k + 1 }))));
          E.invalidate(); close(); draw();
        } catch (e) { toast(errMsg(e)); }
      };
    };
    box.querySelector('#tAdd').onclick = () => form(null);
    box.querySelectorAll('[data-ted]').forEach(b => b.onclick = () => form(trails.find(t => t.id === b.dataset.ted)));
    box.querySelectorAll('[data-tdel]').forEach(b => b.onclick = async () => { if (!(await confirmBox('Excluir esta trilha? Os cursos continuam existindo.', 'Excluir'))) return; await q(sb.from('trails').delete().eq('id', b.dataset.tdel)); E.invalidate(); draw(); });
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- RELATÓRIOS */
E.on('/admin/relatorios', async () => {
  const box = shell('Relatórios', 'Administração · acompanhamento');
  const [rows, groups, courses] = await Promise.all([rpc('admin_progress'), q(sb.from('groups').select('name').order('name')), q(sb.from('courses').select('id,title').order('sort'))]);
  box.innerHTML = `<div class="toolbar"><div class="field"><label>Curso</label><select class="input" id="rc"><option value="">Todos</option>${courses.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select></div>
    <div class="field"><label>Grupo</label><select class="input" id="rg"><option value="">Todos</option>${groups.map(g => `<option>${esc(g.name)}</option>`).join('')}</select></div>
    <div class="field"><label>Situação</label><select class="input" id="rs"><option value="">Todas</option><option>Não iniciou</option><option>Em andamento</option><option>Concluído</option></select></div>
    <div class="field" style="flex:1"><label>Buscar pessoa</label><input class="input" id="rq"></div><label class="check" style="align-self:center"><input type="checkbox" id="ri">Incluir desativados</label></div>
    <div class="row" style="margin-bottom:16px"><button class="btn btn-primary btn-sm" id="rx">Exportar progresso (CSV)</button><button class="btn btn-secondary btn-sm" id="ra">Exportar tentativas de avaliação</button><button class="btn btn-ghost btn-sm" id="rr">Exportar avaliações das aulas</button><span class="spacer"></span><span class="meta" id="rn"></span></div>
    <div class="table-wrap"><table><thead><tr><th>Colaborador</th><th>Grupos</th><th>Curso</th><th>Situação</th><th>Progresso</th><th class="num">Aulas</th><th class="num">Quizzes</th><th class="num">Nota final</th><th class="num">Tentativas</th><th class="num">Certas</th><th class="num">Erradas</th><th class="num">Tempo</th><th>Início</th><th>Conclusão</th><th>Última atividade</th></tr></thead><tbody id="rt"></tbody></table></div>`;
  const $ = (s) => box.querySelector(s);
  let shown = [];
  const paint = () => {
    const c = $('#rc').value, g = $('#rg').value, s = $('#rs').value, t = $('#rq').value.toLowerCase(), inact = $('#ri').checked;
    shown = rows.filter(r => (inact || r.active) && (!c || r.course_id === c) && (!g || (r.groups || '').split(', ').includes(g)) && (!s || statusOf(r) === s) && (!t || (r.full_name + r.email).toLowerCase().includes(t)));
    $('#rn').textContent = `${shown.length} linha(s)`;
    $('#rt').innerHTML = shown.map(r => `<tr><td><a href="#/admin/colaborador/${encodeURIComponent(r.email)}">${esc(r.full_name)}</a><div class="mini">${esc(r.email)}</div></td><td class="mini">${esc(r.groups)}</td><td>${esc(r.course_title)}</td><td>${statusOf(r)}</td><td><div class="bar"><span style="width:${pctOf(r)}%"></span></div><span class="mini">${pctOf(r)}%</span></td><td class="num">${r.lessons_done}/${r.lessons_total}</td><td class="num">${r.quizzes_passed}/${r.quizzes_total}</td><td class="num">${r.final_score == null ? '' : num(r.final_score) + '%'}</td><td class="num">${r.attempts}</td><td class="num">${r.right_answers}</td><td class="num">${r.wrong_answers}</td><td class="num">${r.time_spent_min} min</td><td>${fmtDate(r.started_at)}</td><td>${fmtDate(r.completed_at)}</td><td>${fmtDateTime(r.last_activity)}</td></tr>`).join('') || '<tr><td colspan="15" class="muted">Nada encontrado.</td></tr>';
  };
  ['rc', 'rg', 'rs', 'rq', 'ri'].forEach(id => $('#' + id).addEventListener('input', paint));
  $('#rx').onclick = () => downloadCsv('escola-progresso.csv', ['Nome', 'E-mail', 'Ativo', 'Grupos', 'Curso', 'Situação', 'Progresso %', 'Aulas concluídas', 'Aulas total', 'Quizzes aprovados', 'Quizzes total', 'Nota final', 'Tentativas', 'Questões certas', 'Questões erradas', 'Tempo (min)', 'Início', 'Conclusão', 'Última atividade'],
    shown.map(r => [r.full_name, r.email, r.active ? 'sim' : 'não', r.groups, r.course_title, statusOf(r), pctOf(r), r.lessons_done, r.lessons_total, r.quizzes_passed, r.quizzes_total, num(r.final_score), r.attempts, r.right_answers, r.wrong_answers, r.time_spent_min, fmtDate(r.started_at), fmtDate(r.completed_at), fmtDateTime(r.last_activity)]));
  $('#ra').onclick = async () => {
    const [a, p, z, c] = await Promise.all([q(sb.from('quiz_attempts').select('*').order('started_at')), q(sb.from('profiles').select('id,full_name,email')), q(sb.from('quizzes').select('id,title,kind')), q(sb.from('courses').select('id,title'))]);
    const P = Object.fromEntries(p.map(x => [x.id, x])), Z = Object.fromEntries(z.map(x => [x.id, x])), C = Object.fromEntries(c.map(x => [x.id, x.title]));
    downloadCsv('escola-tentativas.csv', ['Nome', 'E-mail', 'Curso', 'Avaliação', 'Tipo', 'Início', 'Envio', 'Questões', 'Certas', 'Erradas', 'Nota %', 'Aprovado'],
      a.map(x => [P[x.user_id] && P[x.user_id].full_name, P[x.user_id] && P[x.user_id].email, C[x.course_id], Z[x.quiz_id] && Z[x.quiz_id].title, Z[x.quiz_id] && Z[x.quiz_id].kind, fmtDateTime(x.started_at), fmtDateTime(x.finished_at), x.total, x.correct_count, x.total != null ? x.total - x.correct_count : '', num(x.score_pct), x.passed == null ? '' : x.passed ? 'sim' : 'não']));
  };
  $('#rr').onclick = async () => {
    const [r, l, p] = await Promise.all([q(sb.from('lesson_ratings').select('*')), q(sb.from('lessons').select('id,title')), q(sb.from('profiles').select('id,full_name'))]);
    const L = Object.fromEntries(l.map(x => [x.id, x.title])), P = Object.fromEntries(p.map(x => [x.id, x.full_name]));
    downloadCsv('escola-avaliacao-aulas.csv', ['Aula', 'Colaborador', 'Avaliação', 'Data'], r.map(x => [L[x.lesson_id], P[x.user_id], x.value === 1 ? 'Ajudou' : 'Pode melhorar', fmtDateTime(x.created_at)]));
  };
  paint();
}, ADM);

/* ---------------------------------------------------------- BIBLIOTECA */
E.on('/admin/biblioteca', async () => {
  const box = shell('Biblioteca', 'Administração · conteúdo');
  const draw = async () => {
    const [pages, files] = await Promise.all([q(sb.from('library_pages').select('id,slug,section,title,summary,status,sort').order('sort')), sb.storage.from('conteudo').list('biblioteca', { limit: 100 }).then(r => r.data || [])]);
    const pdf = 'Como-funciona-o-Ranking-de-Comerciais.pdf';
    box.innerHTML = `<div class="notice" style="margin-bottom:24px"><b>Arquivo pendente:</b> o PDF do Ranking que estava embutido no Playbook precisa ser enviado uma vez para a pasta protegida. ${files.some(f => f.name === pdf) ? 'Já enviado.' : 'Ainda não enviado.'}<div class="row" style="margin-top:12px"><input type="file" id="pdfF" accept="application/pdf"><button class="btn btn-secondary btn-sm" id="pdfUp">Enviar PDF do Ranking</button></div></div>
      <div class="table-wrap"><table><thead><tr><th>#</th><th>Capítulo</th><th>Seção</th><th>Situação</th><th></th></tr></thead><tbody>${pages.map((p, k) => `<tr><td>${pad2(k + 1)}</td><td><a href="#/biblioteca/${p.slug}">${esc(p.title)}</a><div class="mini">${esc(p.summary)}</div></td><td>${esc(p.section)}</td><td>${esc(p.status)}</td><td><button class="link-btn" data-ed="${p.id}">Editar</button></td></tr>`).join('')}</tbody></table></div>
      <button class="btn btn-ghost btn-sm" id="newP" style="margin-top:16px">Novo capítulo</button>`;
    box.querySelector('#pdfUp').onclick = async () => { const f = box.querySelector('#pdfF').files[0]; if (!f) return toast('Escolha o PDF.'); try { await uploadWithProgress('biblioteca/' + pdf, f); toast('PDF enviado'); draw(); } catch (e) { toast(errMsg(e)); } };
    const form = async (id) => {
      const p = id ? await q(sb.from('library_pages').select('*').eq('id', id).single()) : { title: '', slug: '', section: '', status: 'Em construção', summary: '', html: '<div class="view chapter" id="novo">\n  <span class="kicker">Seção</span>\n  <h2 class="chapter-title">Título</h2>\n  <div class="chapter-sub">Resumo.</div>\n  <h3>Primeiro tópico</h3>\n  <p>Texto.</p>\n</div>', sort: pages.length + 1 };
      const { card, close } = modal(`<div class="modal-head"><div class="h2">${id ? 'Editar capítulo' : 'Novo capítulo'}</div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div>
        <div class="grid g2"><div class="field"><label>Título</label><input class="input" id="pT" value="${esc(p.title)}"></div><div class="field"><label>Endereço (sem espaços)</label><input class="input" id="pS" value="${esc(p.slug)}" ${id ? 'readonly' : ''}></div>
        <div class="field"><label>Seção</label><input class="input" id="pSe" value="${esc(p.section)}"></div><div class="field"><label>Situação</label><select class="input" id="pSt">${['Em construção', 'Primeira versão', 'Pronto'].map(s => `<option ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div></div>
        <div class="field"><label>Resumo</label><input class="input" id="pSu" value="${esc(p.summary)}"></div>
        <div class="field"><label>Conteúdo (HTML do Playbook)</label><textarea class="input" id="pH" rows="16" style="font-family:monospace;font-size:12px">${esc(p.html)}</textarea><span class="mini">O conteúdo roda isolado, sem acesso à conta. Scripts não são executados.</span></div>
        <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="pSave">Salvar</button></div>`, { wide: true });
      card.querySelector('#pSave').onclick = async () => {
        const row = { title: card.querySelector('#pT').value.trim(), section: card.querySelector('#pSe').value.trim(), status: card.querySelector('#pSt').value, summary: card.querySelector('#pSu').value.trim(), html: card.querySelector('#pH').value.replace(/<script[\s\S]*?<\/script>/gi, ''), updated_at: new Date().toISOString() };
        try { if (id) await q(sb.from('library_pages').update(row).eq('id', id)); else await q(sb.from('library_pages').insert(Object.assign(row, { slug: card.querySelector('#pS').value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'), sort: p.sort }))); E.invalidate(); close(); draw(); }
        catch (e) { toast(errMsg(e)); }
      };
    };
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => form(b.dataset.ed));
    box.querySelector('#newP').onclick = () => form(null);
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- ACESSOS */
E.on('/admin/acessos', async () => {
  const box = shell('Registro de acessos', 'Administração · segurança');
  const LBL = { login: 'Entrou', logout: 'Saiu', cadastro: 'Primeiro acesso', abriu_aula: 'Abriu aula', abriu_biblioteca: 'Abriu capítulo', baixou_material: 'Baixou material', tentativa_captura: 'Print Screen na aula', sessao_derrubada: 'Sessão encerrada por outro login', certificado: 'Abriu certificado', admin_colaborador: 'Alterou colaborador', saiu_aba: 'Saiu da aba' };
  const draw = async () => {
    const ev = box.querySelector('#le') ? box.querySelector('#le').value : '';
    let qy = sb.from('access_log').select('*, profiles(full_name,email)').order('created_at', { ascending: false }).limit(500);
    if (ev === 'alertas') qy = qy.in('event', ['tentativa_captura', 'sessao_derrubada']); else if (ev) qy = qy.eq('event', ev);
    const log = await q(qy);
    box.innerHTML = `<div class="toolbar"><div class="field"><label>Evento</label><select class="input" id="le"><option value="">Todos</option><option value="alertas" ${ev === 'alertas' ? 'selected' : ''}>Só alertas</option>${Object.keys(LBL).map(k => `<option value="${k}" ${ev === k ? 'selected' : ''}>${LBL[k]}</option>`).join('')}</select></div><button class="btn btn-ghost btn-sm" id="lx">Exportar CSV</button></div>
      <div class="table-wrap"><table><thead><tr><th>Quando</th><th>Colaborador</th><th>Evento</th><th>Detalhe</th><th>Navegador</th></tr></thead><tbody>${log.map(l => { const alert = l.event === 'tentativa_captura' || (l.detail && l.detail.derrubou_outra_sessao); return `<tr><td>${fmtDateTime(l.created_at)}</td><td>${esc(l.profiles ? l.profiles.full_name : '')}</td><td>${alert ? '<span class="chip solid">Alerta</span> ' : ''}${esc(LBL[l.event] || l.event)}${l.detail && l.detail.derrubou_outra_sessao ? ' · derrubou outra sessão' : ''}</td><td class="mini">${esc(JSON.stringify(l.detail || {}))}</td><td class="mini">${esc((l.user_agent || '').slice(0, 60))}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">Sem registros.</td></tr>'}</tbody></table></div>
      <p class="mini" style="margin-top:12px">Mostra os 500 registros mais recentes. Login que derruba outra sessão aberta pode indicar senha compartilhada.</p>`;
    box.querySelector('#le').onchange = draw;
    box.querySelector('#lx').onclick = () => downloadCsv('escola-acessos.csv', ['Quando', 'Nome', 'E-mail', 'Evento', 'Detalhe'], log.map(l => [fmtDateTime(l.created_at), l.profiles && l.profiles.full_name, l.profiles && l.profiles.email, LBL[l.event] || l.event, JSON.stringify(l.detail || {})]));
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- HISTÓRICO DE AÇÕES */
E.on('/admin/historico', async () => {
  const box = shell('Histórico de ações', 'Administração · segurança');
  const ACT = { criar: 'Criar', modificar: 'Modificar', excluir: 'Excluir', ativar: 'Ativar', desativar: 'Desativar' };
  const ENT = { courses: 'Cursos', modules: 'Módulos', lessons: 'Aulas', quizzes: 'Quizzes', questions: 'Questões', trails: 'Trilhas', groups: 'Grupos', allowed_emails: 'Colaboradores', library_pages: 'Biblioteca', materials: 'Materiais', course_groups: 'Liberação de cursos', quiz_attempts: 'Tentativas', enrollments: 'Matrículas' };
  const FIELD = { title: 'nome', subtitle: 'subtítulo', description: 'descrição', published: 'publicado', active: 'ativo', full_name: 'nome', role: 'perfil', group_names: 'grupos', duration_sec: 'duração (s)', sort: 'ordem', workload_auto: 'carga automática', pass_pct: 'nota mínima', max_attempts: 'tentativas', video_path: 'vídeo', name: 'nome', status: 'situação', sequential: 'aulas em ordem', category: 'categoria', specialist: 'especialista' };
  const st = { a: '', e: '', t: '', n: 100 };
  const fmtDetail = (d) => Object.entries(d || {}).map(([k, v]) => `${FIELD[k] || k}: ${v && typeof v === 'object' && 'antes' in v ? `${JSON.stringify(v.antes)} → ${JSON.stringify(v.depois)}` : JSON.stringify(v)}`).join(' · ');
  const draw = async () => {
    let qy = sb.from('admin_audit').select('*').order('created_at', { ascending: false }).limit(st.n);
    if (st.a) qy = qy.eq('action', st.a);
    if (st.e) qy = qy.eq('entity', st.e);
    if (st.t) qy = qy.or(`message.ilike.%${st.t.replace(/[%,()]/g, ' ')}%,user_email.ilike.%${st.t.replace(/[%,()]/g, ' ')}%`);
    let rows;
    try { rows = await q(qy); } catch (e) { box.innerHTML = `<div class="notice"><b>Falta atualizar o banco.</b> Rode o arquivo <b>04_etapa1_tempo_e_historico.sql</b> no SQL Editor do Supabase e recarregue a página.</div>`; return; }
    box.innerHTML = `<p class="muted">Tudo o que as pessoas da administração criaram, alteraram, excluíram, ativaram ou desativaram na Escola.</p>
      <div class="toolbar" style="margin-top:24px"><div class="field"><label>Ação</label><select class="input" id="ha"><option value="">Todas as ações</option>${Object.entries(ACT).map(([k, v]) => `<option value="${k}" ${st.a === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label>Área</label><select class="input" id="he"><option value="">Todas</option>${Object.entries(ENT).map(([k, v]) => `<option value="${k}" ${st.e === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field" style="flex:1"><label>Buscar</label><input class="input" id="ht" value="${esc(st.t)}" placeholder="Nome, curso ou e-mail de quem fez"></div>
      <div class="field"><label>Mostrar</label><select class="input" id="hn">${[100, 500, 2000].map(n => `<option ${st.n === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <button class="btn btn-ghost btn-sm" id="hx">Exportar CSV</button></div>
      <div class="table-wrap"><table><thead><tr><th>Quando</th><th>Quem fez</th><th>Ação</th><th>O que aconteceu</th><th>Detalhe</th><th>IP</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td style="white-space:nowrap">${fmtDateTime(r.created_at)}</td><td>${esc(r.user_email)}</td><td><span class="chip ${r.action === 'excluir' || r.action === 'desativar' ? 'solid' : ''}">${ACT[r.action] || r.action}</span></td><td>${esc(r.message)}</td><td class="mini">${esc(fmtDetail(r.detail).slice(0, 300))}</td><td class="mini">${esc(r.ip || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhuma ação registrada ainda.</td></tr>'}</tbody></table></div>
      <p class="mini" style="margin-top:12px">${rows.length} registro(s). O histórico começa a contar a partir da instalação desta atualização.</p>`;
    const $ = (s) => box.querySelector(s);
    $('#ha').onchange = () => { st.a = $('#ha').value; draw(); };
    $('#he').onchange = () => { st.e = $('#he').value; draw(); };
    $('#hn').onchange = () => { st.n = +$('#hn').value; draw(); };
    let tm; $('#ht').oninput = () => { clearTimeout(tm); tm = setTimeout(() => { st.t = $('#ht').value.trim(); draw().then(() => { const i = $('#ht'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 400); };
    $('#hx').onclick = () => downloadCsv('escola-historico-acoes.csv', ['Quando', 'Quem fez', 'IP', 'Ação', 'Área', 'O que aconteceu', 'Detalhe'], rows.map(r => [fmtDateTime(r.created_at), r.user_email, r.ip, ACT[r.action] || r.action, ENT[r.entity] || r.entity, r.message, fmtDetail(r.detail)]));
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- IMPORTAR CONTEÚDO INICIAL */
E.on('/admin/importar', async () => {
  const box = shell('Importar conteúdo', 'Administração · instalação');
  box.innerHTML = `<p class="lead">Carrega os cursos, quizzes, trilhas e os 14 capítulos do Playbook a partir do arquivo <b>conteudo-inicial-escola.json</b> (pasta materiais do pacote).</p>
    <div class="notice" style="margin-top:24px">Pode importar de novo sem medo: os itens são atualizados pelo mesmo identificador, sem duplicar e sem apagar o progresso dos alunos.</div>
    <div class="card" style="margin-top:24px"><div class="field"><label for="impF">Arquivo de conteúdo</label><input type="file" id="impF" accept="application/json,.json"></div>
    <button class="btn btn-primary" id="impGo">Importar</button><div id="impLog" style="margin-top:24px"></div></div>`;
  const log = (t) => { box.querySelector('#impLog').insertAdjacentHTML('beforeend', `<div class="meta" style="color:var(--fg)">${esc(t)}</div>`); };
  box.querySelector('#impGo').onclick = async () => {
    const f = box.querySelector('#impF').files[0];
    if (!f) return toast('Escolha o arquivo conteudo-inicial-escola.json');
    const btn = box.querySelector('#impGo'); btn.disabled = true; box.querySelector('#impLog').innerHTML = '';
    try {
      const data = JSON.parse(await f.text());
      const T = data.tabelas || {};
      const order = [['groups', 'name', 50], ['courses', 'id', 50], ['trails', 'id', 50], ['modules', 'id', 100], ['lessons', 'id', 20], ['trail_courses', 'trail_id,course_id', 100],
        ['quizzes', 'id', 100], ['questions', 'id', 100], ['options', 'id', 200], ['library_pages', 'slug', 2], ['library_assets', 'key', 1]];
      const NAMES = { groups: 'Grupos', courses: 'Cursos', trails: 'Trilhas', modules: 'Módulos', lessons: 'Aulas', trail_courses: 'Cursos das trilhas', quizzes: 'Quizzes', questions: 'Questões', options: 'Alternativas', library_pages: 'Capítulos da Biblioteca', library_assets: 'Imagens da Biblioteca' };
      for (const [t, conflict, size] of order) {
        const rows = T[t] || [];
        for (let i = 0; i < rows.length; i += size) await q(sb.from(t).upsert(rows.slice(i, i + size), { onConflict: conflict }));
        log(`${NAMES[t]}: ${rows.length} ok`);
      }
      E.invalidate();
      log('Importação concluída.');
      toast('Conteúdo importado');
    } catch (e) { log('Erro: ' + errMsg(e)); }
    btn.disabled = false;
  };
}, ADM);
})();
