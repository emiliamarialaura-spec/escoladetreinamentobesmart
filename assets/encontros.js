/* =====================================================================
   ESCOLA BE SMART · Encontros, avisos, dúvidas e Minha equipe (aluno e líder)
   Banco: supabase/encontros-avisos-duvidas.sql
   ===================================================================== */
(function () {
'use strict';
const E = window.Escola;
const { S, sb, esc, q, rpc, toast, modal, errMsg, fmtDate, fmtDateTime } = E;
const $app = document.getElementById('app');
const MIN = 60000, DIA = 86400000;

const fmtQuando = (e) => {
  const a = new Date(e.inicio), b = new Date(e.fim), h = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${a.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}, ${h(a)} às ${h(b)}`;
};
const checkinAberto = (e) => !e.cancelado && Date.now() >= new Date(e.inicio) - 30 * MIN && Date.now() <= +new Date(e.fim) + 30 * MIN;
const linkHtml = (u, t) => u ? `<a href="${esc(u)}" ${u.startsWith('#') ? '' : 'target="_blank" rel="noopener noreferrer"'}>${esc(t)}</a>` : '';
E.fmtQuando = fmtQuando; E.linkHtml = linkHtml;
const ERROS = { PESQUISA_INDISPONIVEL: 'A pesquisa só abre para quem esteve presente e ainda não respondeu.', PESQUISA_FECHADA: 'A pesquisa deste encontro está fechada.', ENCONTRO_ENCERRADO: 'Este encontro já terminou ou foi cancelado.' };
const erro = (e) => { const m = errMsg(e); for (const k in ERROS) if (m.includes(k)) return ERROS[k]; return m; };

async function meusEncontros() {
  const [enc, pres] = await Promise.all([q(sb.from('encontros').select('*').order('inicio')), q(sb.from('encontro_presencas').select('*').eq('user_id', S.profile.id))]);
  const P = Object.fromEntries(pres.map((p) => [p.encontro_id, p]));
  return enc.map((e) => ({ ...e, p: P[e.id] || {} }));
}
const pesquisaPendente = (e) => e.pesquisa && !e.cancelado && e.p.presente && !e.p.respondeu;

/* ---------------------------------------------------------- ENCONTROS */
E.on('/encontros', async () => {
  const enc = await meusEncontros();
  const agora = Date.now();
  const prox = enc.filter((e) => +new Date(e.fim) + 30 * MIN >= agora), pass = enc.filter((e) => +new Date(e.fim) + 30 * MIN < agora).reverse();
  const validos = pass.filter((e) => !e.cancelado && new Date(e.fim) > new Date(S.profile.created_at));
  const fui = validos.filter((e) => e.p.presente).length;
  const card = (e, futuro) => `<div class="card enc">
    <div class="enc-data"><b>${new Date(e.inicio).getDate()}</b><span>${esc(new Date(e.inicio).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''))}</span></div>
    <div class="enc-info"><div class="h3" style="margin:0">${esc(e.titulo)}</div><div class="meta">${esc(fmtQuando(e))}</div>
      <p class="meta">${[e.especialista && 'Com ' + esc(e.especialista), esc(e.local)].filter(Boolean).join(' · ')}${futuro && e.link && !e.cancelado ? ` ${linkHtml(e.link, 'Entrar na sala')}` : ''}</p>
      ${e.descricao ? `<p style="margin-top:8px;white-space:pre-line">${esc(e.descricao)}</p>` : ''}
      <div class="row" style="margin-top:12px">${e.cancelado ? '<span class="chip ink">Cancelado</span>' : e.p.presente ? '<span class="chip solid">Presença registrada</span>' : futuro ? '' : '<span class="chip ink">Sem presença</span>'}
        ${futuro && !e.cancelado && !e.p.presente && new Date(e.fim) > agora ? `<button class="btn btn-sm ${e.p.vai === true ? 'btn-primary' : 'btn-secondary'}" data-vai="${e.id}" aria-pressed="${e.p.vai === true}">Vou</button><button class="btn btn-sm ${e.p.vai === false ? 'btn-primary' : 'btn-ghost'}" data-nvai="${e.id}" aria-pressed="${e.p.vai === false}">Não vou</button>` : ''}
        ${checkinAberto(e) && !e.p.presente ? `<form class="row" data-ck="${e.id}" style="gap:8px"><input class="input" style="width:150px;min-height:36px" maxlength="10" autocomplete="off" placeholder="Código da sala" aria-label="Código do check-in"><button class="btn btn-primary btn-sm">Fazer check-in</button></form>` : ''}
        ${pesquisaPendente(e) ? `<button class="btn btn-primary btn-sm" data-pq="${e.id}">Avaliar encontro</button>` : e.p.respondeu ? '<span class="mini">Avaliação enviada</span>' : ''}</div></div></div>`;
  $app.innerHTML = `<div class="wrap"><span class="kicker">Agenda da Escola</span><h1 class="h1" style="margin-top:8px">Encontros</h1><hr class="rule">
    ${validos.length ? `<p class="lead">Você esteve em <b>${fui} de ${validos.length}</b> encontros (${Math.round(fui * 100 / validos.length)}%).</p>` : '<p class="lead">Confirme se vai, faça o check-in com o código mostrado na sala e avalie no final.</p>'}
    <div class="section" style="margin-top:32px"><span class="kicker">Próximos</span><div class="enc-lista">${prox.map((e) => card(e, true)).join('') || '<div class="empty">Nenhum encontro marcado.</div>'}</div></div>
    ${pass.length ? `<div class="section" style="margin-top:48px"><span class="kicker">Realizados</span><div class="enc-lista">${pass.map((e) => card(e, false)).join('')}</div></div>` : ''}</div>`;
  const conf = async (id, vai) => { try { await rpc('encontro_confirmar', { p_encontro: id, p_vai: vai }); toast(vai ? 'Presença confirmada' : 'Combinado, avisamos que você não vai'); E.render(); } catch (e) { toast(erro(e)); } };
  $app.querySelectorAll('[data-vai]').forEach((b) => b.onclick = () => conf(b.dataset.vai, true));
  $app.querySelectorAll('[data-nvai]').forEach((b) => b.onclick = () => conf(b.dataset.nvai, false));
  $app.querySelectorAll('[data-pq]').forEach((b) => b.onclick = () => pesquisa(enc.find((e) => e.id === b.dataset.pq)));
  $app.querySelectorAll('[data-ck]').forEach((f) => f.onsubmit = async (ev) => {
    ev.preventDefault(); const cod = f.querySelector('input').value.trim(); if (!cod) return;
    try {
      const r = await rpc('encontro_checkin', { p_encontro: f.dataset.ck, p_codigo: cod });
      if (r !== 'ok') return toast({ codigo_errado: 'Código errado. Confira na tela da sala.', fora_do_horario: 'O check-in abre 30 minutos antes e fecha 30 minutos depois do encontro.', bloqueado: 'Muitas tentativas. Peça para a administração marcar sua presença.' }[r] || r, 5000);
      toast('Check-in feito. Bom encontro!'); sinoAt = 0; E.render();
    } catch (e) { toast(erro(e)); }
  });
});

function pesquisa(e) {
  const escala = (nome, rot) => `<fieldset class="nps"><legend>${rot}</legend><div class="nps-op">${Array.from({ length: 11 }, (_, i) => `<label><input type="radio" name="${nome}" value="${i}"><span>${i}</span></label>`).join('')}</div></fieldset>`;
  const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Avaliação</span><div class="h2">${esc(e.titulo)}</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div>
    <p class="muted">Sua resposta é anônima. A administração vê as notas e os comentários, sem o seu nome.</p><div id="pqE"></div>
    ${escala('nps', 'De 0 a 10, quanto você recomendaria este encontro a um colega?')}
    ${e.especialista ? escala('esp', `Nota para ${esc(e.especialista)}`) : ''}${e.facilitador ? escala('fac', `Nota para ${esc(e.facilitador)}, na parte comercial`) : ''}
    <div class="field" style="margin-top:16px"><label for="pqC">O que ajudou ou faltou? (opcional)</label><textarea class="input" id="pqC" rows="3" maxlength="1000"></textarea></div>
    <div class="modal-actions"><button class="btn btn-primary" id="pqS">Enviar avaliação</button></div>`);
  const v = (n) => { const i = card.querySelector(`input[name=${n}]:checked`); return i ? +i.value : null; };
  card.querySelector('#pqS').onclick = async (ev) => {
    const falta = v('nps') == null || (e.especialista && v('esp') == null) || (e.facilitador && v('fac') == null);
    if (falta) { card.querySelector('#pqE').innerHTML = '<div class="form-error" style="margin-top:12px">Marque uma nota em cada pergunta.</div>'; return; }
    ev.target.disabled = true;
    try { await rpc('encontro_responder', { p_encontro: e.id, p_nps: v('nps'), p_especialista: v('esp'), p_facilitador: v('fac'), p_comentario: card.querySelector('#pqC').value }); close(); toast('Obrigado pela avaliação'); sinoAt = 0; E.render(); }
    catch (err) { ev.target.disabled = false; card.querySelector('#pqE').innerHTML = `<div class="form-error" style="margin-top:12px">${esc(erro(err))}</div>`; }
  };
}

/* ---------------------------------------------------------- SINO DE AVISOS */
let sinoAt = 0;
const btn = document.getElementById('btnSino'), pop = document.getElementById('sinoPop');
async function sino(force) {
  if (!S.profile || (!force && Date.now() - sinoAt < 60000)) return;
  sinoAt = Date.now();
  try {
    const [avisos, lidos, enc, cat] = await Promise.all([q(sb.from('avisos').select('*').order('publica_em', { ascending: false }).limit(30)), q(sb.from('aviso_lidos').select('aviso_id').eq('user_id', S.profile.id)), meusEncontros(), E.loadCatalog()]);
    const L = new Set(lidos.map((l) => l.aviso_id)), agora = Date.now(), itens = [];
    enc.filter((e) => checkinAberto(e) && !e.p.presente).forEach((e) => itens.push({ t: 'Check-in aberto', x: e.titulo, h: '#/encontros', n: 1 }));
    enc.filter((e) => pesquisaPendente(e) && new Date(e.inicio) > agora - 7 * DIA).forEach((e) => itens.push({ t: 'Avalie o encontro', x: e.titulo, h: '#/encontros', n: 1 }));
    enc.filter((e) => !e.cancelado && new Date(e.inicio) - agora > 30 * MIN && new Date(e.inicio) - agora < 2 * DIA && e.p.vai !== false).forEach((e) => itens.push({ t: 'Encontro chegando', x: `${e.titulo} · ${fmtQuando(e)}`, h: '#/encontros', n: e.p.vai == null }));
    avisos.forEach((a) => itens.push({ t: a.titulo, x: a.texto, h: a.link, n: !L.has(a.id), av: a.id, d: a.publica_em }));
    cat.enroll.filter((e) => !e.completed_at && agora - new Date(e.updated_at) > 7 * DIA && cat.byCourse[e.course_id]).slice(0, 3)
      .forEach((e) => itens.push({ t: 'Continue de onde parou', x: `${cat.byCourse[e.course_id].course.title}: sem acesso há ${Math.floor((agora - new Date(e.updated_at)) / DIA)} dias`, h: '#/curso/' + e.course_id, n: 1 }));
    const novos = itens.filter((i) => i.n).length;
    document.getElementById('sinoN').textContent = novos > 9 ? '9+' : novos; document.getElementById('sinoN').hidden = !novos;
    btn.setAttribute('aria-label', novos ? `Avisos, ${novos} novos` : 'Avisos');
    pop.innerHTML = `<span class="kicker">Avisos</span>${itens.map((i) => `<div class="sino-item ${i.n ? 'novo' : ''}"><b>${i.h ? linkHtml(i.h, i.t) : esc(i.t)}</b><p>${esc(i.x)}</p>${i.d ? `<span class="mini">${fmtDate(i.d)}</span>` : ''}</div>`).join('') || '<p class="muted" style="padding:12px">Nenhum aviso por aqui.</p>'}`;
    pop.dataset.novos = JSON.stringify(itens.filter((i) => i.av && i.n).map((i) => i.av));
    btn.hidden = false;
  } catch (e) { btn.hidden = true; console.warn('avisos:', errMsg(e)); }
}
E.sino = sino;
btn.onclick = async (ev) => {
  ev.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', !pop.hidden);
  const ids = JSON.parse(pop.dataset.novos || '[]');
  if (!pop.hidden && ids.length) { pop.dataset.novos = '[]'; await sb.from('aviso_lidos').upsert(ids.map((id) => ({ aviso_id: id, user_id: S.profile.id })), { onConflict: 'aviso_id,user_id', ignoreDuplicates: true }); sinoAt = 0; }
};
const fechar = () => { if (!pop.hidden) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); sino(); } };
pop.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('a')) fechar(); });
document.addEventListener('click', fechar); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });

/* ---------------------------------------------------------- DÚVIDAS NA AULA */
E.montarDuvidas = async (el, lid) => {
  const draw = async () => {
    let l; try { l = await q(sb.from('duvidas').select('*').eq('lesson_id', lid).order('criado_em', { ascending: false })); }
    catch (e) { el.innerHTML = `<p class="muted">${esc(errMsg(e))}</p>`; return; }
    if (S.profile.role !== 'admin') l = l.filter((d) => d.user_id === S.profile.id || d.situacao === 'publicada');
    el.innerHTML = `<div class="field"><label for="dvT">Sua dúvida sobre esta aula</label><textarea class="input" id="dvT" rows="3" maxlength="1000"></textarea><span class="mini">A administração responde. Se for publicada, os colegas veem a pergunta com o seu primeiro nome.</span></div><button class="btn btn-secondary btn-sm" id="dvS">Enviar dúvida</button>
      <div style="margin-top:24px">${l.map((d) => `<div class="duvida"><b>${esc(d.autor)}</b> <span class="mini">· ${fmtDate(d.criado_em)}</span>${d.situacao !== 'publicada' ? ` <span class="chip ink">${d.resposta ? 'Só você vê' : 'Aguardando resposta'}</span>` : ''}<p>${esc(d.texto)}</p>${d.resposta ? `<div class="notice" style="margin-top:8px"><b>Resposta da Escola</b><br>${esc(d.resposta)}</div>` : ''}</div>`).join('') || '<p class="muted">Nenhuma dúvida nesta aula ainda.</p>'}</div>`;
    el.querySelector('#dvS').onclick = async (ev) => {
      const t = el.querySelector('#dvT').value.trim(); if (t.length < 3) return toast('Escreva sua dúvida.');
      ev.target.disabled = true;
      try { await q(sb.from('duvidas').insert({ lesson_id: lid, user_id: S.profile.id, texto: t })); toast('Dúvida enviada'); draw(); } catch (e) { ev.target.disabled = false; toast(errMsg(e)); }
    };
  };
  await draw();
};

/* ---------------------------------------------------------- MINHA EQUIPE (líder) */
E.on('/equipe', async () => {
  const [rows, pres] = await Promise.all([rpc('lider_equipe'), rpc('lider_presenca')]);
  const G = {}, PR = Object.fromEntries(pres.map((p) => [p.user_id, p]));
  rows.forEach((r) => { const k = r.grupo + r.user_id, p = G[k] = G[k] || { nome: r.nome, grupo: r.grupo, id: r.user_id, f: 0, t: 0, ok: 0, n: 0, ult: null, cursos: [] }; p.f += +r.aulas_feitas; p.t += +r.aulas_total; p.n++; if (r.concluido_em) p.ok++; if (r.ultima_atividade && (!p.ult || r.ultima_atividade > p.ult)) p.ult = r.ultima_atividade; p.cursos.push(r); });
  const l = Object.values(G), pct = (a, b) => b ? Math.round(a * 100 / b) + '%' : '·';
  $app.innerHTML = `<div class="wrap"><span class="kicker">Liderança</span><h1 class="h1" style="margin-top:8px">Minha equipe</h1><hr class="rule"><p class="lead">Andamento nos cursos e presença nos encontros das pessoas do seu grupo.</p>
    <div class="table-wrap" style="margin-top:32px"><table><thead><tr><th>Pessoa</th><th>Grupo</th><th class="num">Aulas</th><th class="num">Cursos concluídos</th><th class="num">Presença</th><th>Última atividade</th><th></th></tr></thead><tbody>
    ${l.map((p, i) => { const x = PR[p.id]; return `<tr><td>${esc(p.nome)}</td><td>${esc(p.grupo)}</td><td class="num">${p.f}/${p.t} · ${pct(p.f, p.t)}</td><td class="num">${p.ok}/${p.n}</td><td class="num">${x ? `${x.presencas}/${x.encontros} · ${pct(+x.presencas, +x.encontros)}` : '·'}</td><td>${fmtDateTime(p.ult) || 'Não começou'}</td><td><button class="link-btn" data-c="${i}">Ver cursos</button></td></tr>
      <tr data-d="${i}" hidden><td colspan="7">${p.cursos.map((c) => `<div class="row mini" style="justify-content:space-between"><span>${esc(c.curso)}</span><span>${c.aulas_feitas}/${c.aulas_total} aulas${c.concluido_em ? ` · concluído em ${fmtDate(c.concluido_em)}` : ''}</span></div>`).join('')}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Ainda não há pessoas com acesso ativo no seu grupo.</td></tr>'}</tbody></table></div></div>`;
  $app.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { const d = $app.querySelector(`[data-d="${b.dataset.c}"]`); d.hidden = !d.hidden; b.textContent = d.hidden ? 'Ver cursos' : 'Esconder'; });
});
})();
