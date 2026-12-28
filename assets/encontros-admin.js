/* =====================================================================
   ESCOLA BE SMART · Administração de encontros, avisos, dúvidas, líderes e questões
   ===================================================================== */
(function () {
'use strict';
const E = window.Escola;
const { S, sb, esc, q, rpc, toast, modal, confirmBox, errMsg, fmtDate, fmtDateTime, linkHtml, downloadCsv } = E;
const ADM = { admin: true };
const META = 75, DIA = 86400000;
const media = (l) => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
const n1 = (v) => v == null ? '·' : v.toFixed(1).replace('.', ',');
const nps = (l) => l.length ? Math.round((l.filter((x) => x.nps >= 9).length - l.filter((x) => x.nps <= 6).length) * 100 / l.length) : null;
const pct = (a, b) => b ? Math.round(a * 100 / b) : null;
const nR = (n) => n + (n === 1 ? ' resposta' : ' respostas');
const P = (v) => v == null ? '·' : v + '%';
const stat = (n, l) => `<div class="card soft stat"><div class="n">${n}</div><div class="l">${l}</div></div>`;
const local = (d) => { d = new Date(d); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const novoCodigo = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), (x) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join('');
const chkGrupos = (groups, sel) => `<div class="field"><label>Para quem</label><div class="grid g2" style="gap:8px">${groups.map((g) => `<label class="check"><input type="checkbox" class="gsel" value="${esc(g.id)}" ${sel.includes(g.id) ? 'checked' : ''}>${esc(g.name)}</label>`).join('')}</div><span class="mini">Nenhum marcado = todos.</span></div>`;
const gMarcados = (c) => Array.from(c.querySelectorAll('.gsel:checked')).map((x) => x.value);

async function dados() {
  const [enc, eg, pres, resp, profs, groups, pg] = await Promise.all([q(sb.from('encontros').select('*').order('inicio', { ascending: false })), q(sb.from('encontro_grupos').select('*')), q(sb.from('encontro_presencas').select('*').limit(10000)), q(sb.from('encontro_respostas').select('*').limit(10000)),
    q(sb.from('profiles').select('id,full_name,email,role,active,created_at')), q(sb.from('groups').select('*').order('name')), q(sb.from('profile_groups').select('*'))]);
  const D = { enc, groups, profs };
  D.gruposDe = (uid) => pg.filter((x) => x.profile_id === uid).map((x) => (groups.find((g) => g.id === x.group_id) || {}).name).filter(Boolean);
  enc.forEach((e) => {
    e.gs = eg.filter((x) => x.encontro_id === e.id).map((x) => x.group_id);
    e.pres = pres.filter((x) => x.encontro_id === e.id); e.resp = resp.filter((x) => x.encontro_id === e.id);
    const foi = new Set(e.pres.filter((x) => x.presente).map((x) => x.user_id));
    e.lista = profs.filter((p) => foi.has(p.id) || (p.active && p.role !== 'admin' && new Date(p.created_at) < new Date(e.fim) && (!e.gs.length || pg.some((x) => x.profile_id === p.id && e.gs.includes(x.group_id)))))
      .map((p) => ({ ...p, grupos: D.gruposDe(p.id), r: e.pres.find((x) => x.user_id === p.id) || {} })).sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
    e.foram = foi.size; e.pct = pct(foi.size, e.lista.length);
  });
  return D;
}
function form(e, D) {
  const novo = !e || !e.id; const ini = new Date(); ini.setDate(ini.getDate() + 1); ini.setHours(9, 0, 0, 0);
  e = Object.assign({ titulo: '', descricao: '', inicio: ini, fim: new Date(+ini + 90 * 60000), local: '', link: '', especialista: '', facilitador: (S.profile.full_name || '').split(' ')[0], pesquisa: true, cancelado: false, gs: [] }, e || {});
  return new Promise((res) => {
    const { card, close } = modal(`<div class="modal-head"><div><span class="kicker">Encontro</span><div class="h2">${novo ? 'Novo encontro' : 'Editar encontro'}</div></div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div><div id="eE"></div>
      <div class="field"><label for="eT">Título</label><input class="input" id="eT" value="${esc(e.titulo)}" placeholder="Ex.: Formação de Autoridade: Previdência"></div>
      <div class="grid g2"><div class="field"><label for="eI">Início</label><input class="input" type="datetime-local" id="eI" value="${local(e.inicio)}"></div><div class="field"><label for="eF">Fim</label><input class="input" type="datetime-local" id="eF" value="${local(e.fim)}"></div>
      <div class="field"><label for="eS">Especialista (opcional)</label><input class="input" id="eS" value="${esc(e.especialista)}"></div><div class="field"><label for="eQ">Quem conduz a parte comercial</label><input class="input" id="eQ" value="${esc(e.facilitador)}"></div>
      <div class="field"><label for="eL">Local</label><input class="input" id="eL" value="${esc(e.local)}" placeholder="Sala, cidade ou Remoto"></div><div class="field"><label for="eK">Link da sala (https)</label><input class="input" id="eK" value="${esc(e.link)}"></div></div>
      <div class="field"><label for="eD">Resumo ou pauta</label><textarea class="input" id="eD" rows="3">${esc(e.descricao)}</textarea></div>${chkGrupos(D.groups, e.gs)}
      <label class="check"><input type="checkbox" id="eP" ${e.pesquisa ? 'checked' : ''}>Abrir avaliação (NPS) para quem fizer check-in</label>${novo ? '' : `<label class="check" style="margin-top:8px"><input type="checkbox" id="eC" ${e.cancelado ? 'checked' : ''}>Encontro cancelado</label>`}
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="eOk">Salvar</button></div>`, { wide: true });
    const $ = (i) => card.querySelector('#' + i);
    $('eOk').onclick = async () => {
      const falha = (m) => { $('eE').innerHTML = `<div class="form-error">${esc(m)}</div>`; $('eOk').disabled = false; };
      const row = { titulo: $('eT').value.trim(), descricao: $('eD').value.trim(), local: $('eL').value.trim(), link: $('eK').value.trim(), especialista: $('eS').value.trim(), facilitador: $('eQ').value.trim(), pesquisa: $('eP').checked, cancelado: !novo && $('eC').checked };
      if (!row.titulo) return falha('Informe o título.');
      if (!$('eI').value || !$('eF').value || $('eF').value <= $('eI').value) return falha('O fim precisa ser depois do início.');
      if (row.link && !/^https:\/\//i.test(row.link)) return falha('O link precisa começar com https://');
      row.inicio = new Date($('eI').value).toISOString(); row.fim = new Date($('eF').value).toISOString();
      $('eOk').disabled = true;
      try {
        let id = e.id;
        if (novo) { id = (await q(sb.from('encontros').insert(row).select().single())).id; await q(sb.from('encontro_codigos').insert({ encontro_id: id, codigo: novoCodigo() })); }
        else { await q(sb.from('encontros').update(row).eq('id', id)); await q(sb.from('encontro_grupos').delete().eq('encontro_id', id)); }
        const gs = gMarcados(card); if (gs.length) await q(sb.from('encontro_grupos').insert(gs.map((g) => ({ encontro_id: id, group_id: g }))));
        close(); toast('Encontro salvo'); res(id);
      } catch (err) { falha(errMsg(err)); }
    };
  });
}

E.on('/admin/encontros', async () => {
  const box = E.adminShell('Encontros', 'Administração · agenda'); const D = await dados(); const agora = Date.now();
  const feitos = D.enc.filter((e) => !e.cancelado && new Date(e.fim) < agora && (e.lista.length || e.foram));
  const presenca = (l) => pct(l.reduce((a, e) => a + e.foram, 0), l.reduce((a, e) => a + e.lista.length, 0));
  const seg = new Date(); seg.setHours(0, 0, 0, 0); seg.setDate(seg.getDate() - (seg.getDay() + 6) % 7);
  const semAnt = new Date(seg); semAnt.setDate(semAnt.getDate() - 7);
  const s1 = presenca(feitos.filter((e) => new Date(e.inicio) >= seg)), s0 = presenca(feitos.filter((e) => new Date(e.inicio) >= semAnt && new Date(e.inicio) < seg));
  const R = feitos.flatMap((e) => e.resp); const esp = {};
  feitos.forEach((e) => e.especialista && e.resp.forEach((r) => r.nota_especialista != null && (esp[e.especialista] = esp[e.especialista] || []).push(r.nota_especialista)));
  const fac = {}; feitos.forEach((e) => e.facilitador && e.resp.forEach((r) => r.nota_facilitador != null && (fac[e.facilitador] = fac[e.facilitador] || []).push(r.nota_facilitador)));
  const linhas = (o) => Object.entries(o).map(([k, v]) => `<li class="row" style="justify-content:space-between"><span>${esc(k)}</span><span><b>${n1(media(v))}</b> <span class="mini">${nR(v.length)}</span></span></li>`).join('') || '<li class="muted">Sem avaliações ainda.</li>';
  box.innerHTML = `<div class="grid g4">${stat(P(presenca(feitos)), `presença média (meta ${META}%)`)}${stat(P(s1), `presença nesta semana · anterior ${P(s0)}`)}${stat(nps(R) == null ? '·' : nps(R), `NPS geral · ${nR(R.length)}`)}${stat(feitos.length, 'encontros realizados')}</div>
    <div class="row" style="margin:24px 0"><button class="btn btn-primary" id="nv">Novo encontro</button><button class="btn btn-ghost" id="xp">Exportar CSV</button></div>
    <div class="table-wrap"><table><thead><tr><th>Quando</th><th>Encontro</th><th>Para quem</th><th class="num">Confirmados</th><th class="num">Presença</th><th class="num">NPS</th><th></th></tr></thead><tbody>${D.enc.map((e) => `<tr><td style="white-space:nowrap">${fmtDateTime(e.inicio)}</td><td><a href="#/admin/encontro/${e.id}">${esc(e.titulo)}</a>${e.cancelado ? ' <span class="chip ink">Cancelado</span>' : ''}<div class="mini">${esc([e.especialista, e.local].filter(Boolean).join(' · '))}</div></td><td class="mini">${esc(e.gs.map((g) => (D.groups.find((x) => x.id === g) || {}).name).join(', ') || 'Todos')}</td>
      <td class="num">${e.pres.filter((x) => x.vai).length}</td><td class="num">${new Date(e.inicio) > agora ? '·' : `${e.foram}/${e.lista.length} · ${P(e.pct)}`}</td><td class="num">${nps(e.resp) == null ? '·' : nps(e.resp)}</td><td><button class="link-btn" data-dup="${e.id}">Duplicar</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nenhum encontro ainda. Crie o primeiro.</td></tr>'}</tbody></table></div>
    <div class="grid g2" style="margin-top:32px"><div class="card"><span class="kicker">Nota por especialista</span><ul class="list-plain">${linhas(esp)}</ul></div><div class="card"><span class="kicker">Nota da parte comercial</span><ul class="list-plain">${linhas(fac)}</ul></div></div>
    <p class="mini" style="margin-top:16px">NPS = % de notas 9 e 10 menos % de notas 0 a 6, só da pergunta "recomendaria a um colega". Vai de -100 a 100. A presença conta quem já tem acesso ativo na Escola, sem contar a administração.</p>`;
  const abrir = (id) => { if (id) location.hash = '#/admin/encontro/' + id; };
  box.querySelector('#nv').onclick = () => form(null, D).then(abrir);
  box.querySelectorAll('[data-dup]').forEach((b) => b.onclick = () => { const e = D.enc.find((x) => x.id === b.dataset.dup), m = 7 * DIA; form({ titulo: e.titulo, descricao: e.descricao, local: e.local, link: e.link, especialista: e.especialista, facilitador: e.facilitador, pesquisa: e.pesquisa, gs: e.gs, inicio: new Date(+new Date(e.inicio) + m), fim: new Date(+new Date(e.fim) + m) }, D).then(abrir); });
  box.querySelector('#xp').onclick = () => downloadCsv('escola-encontros.csv', ['Início', 'Encontro', 'Especialista', 'Local', 'Esperados', 'Presentes', 'Presença %', 'Respostas', 'NPS', 'Nota especialista', 'Nota parte comercial'], D.enc.map((e) => [fmtDateTime(e.inicio), e.titulo, e.especialista, e.local, e.lista.length, e.foram, e.pct, e.resp.length, nps(e.resp), n1(media(e.resp.map((r) => r.nota_especialista).filter((x) => x != null))), n1(media(e.resp.map((r) => r.nota_facilitador).filter((x) => x != null)))]));
}, ADM);

E.on('/admin/encontro/:id', async (id) => {
  const box = E.adminShell('Encontro', 'Administração · agenda');
  const draw = async () => {
    const [D, cod] = await Promise.all([dados(), q(sb.from('encontro_codigos').select('codigo').eq('encontro_id', id).maybeSingle())]);
    const e = D.enc.find((x) => x.id === id); if (!e) { box.innerHTML = '<div class="empty">Encontro não encontrado.</div>'; return; }
    box.parentElement.querySelector('.h1').textContent = e.titulo;
    const nE = media(e.resp.map((r) => r.nota_especialista).filter((x) => x != null)), nF = media(e.resp.map((r) => r.nota_facilitador).filter((x) => x != null)), com = e.resp.filter((r) => r.comentario);
    const porG = {}; e.lista.forEach((p) => (p.grupos.length ? p.grupos : ['Sem grupo']).forEach((g) => { const x = porG[g] = porG[g] || [0, 0]; x[1]++; if (p.r.presente) x[0]++; }));
    box.innerHTML = `<p class="muted">${esc(E.fmtQuando(e))}${e.local ? ' · ' + esc(e.local) : ''}${e.especialista ? ' · com ' + esc(e.especialista) : ''} ${linkHtml(e.link, 'Abrir sala')} ${e.cancelado ? '<span class="chip ink">Cancelado</span>' : ''}</p>
      <div class="row" style="margin:16px 0 24px"><button class="btn btn-primary" id="tela">Mostrar código na sala</button><button class="btn btn-secondary" id="ed">Editar</button><button class="btn btn-ghost" id="cp">Copiar resumo</button><button class="btn btn-ghost" id="xp">Exportar presença</button><span class="spacer"></span><button class="link-btn" id="rm">Excluir</button></div>
      <div class="grid g4">${stat(`${e.foram}/${e.lista.length}`, `presença · ${P(e.pct)} (meta ${META}%)`)}${stat(nps(e.resp) == null ? '·' : nps(e.resp), `NPS · ${nR(e.resp.length)}`)}${stat(n1(nE), 'nota do especialista')}${stat(n1(nF), `nota de ${esc(e.facilitador || 'parte comercial')}`)}</div>
      <p class="meta" style="margin-top:12px">${Object.entries(porG).map(([g, [a, b]]) => `${esc(g)}: ${a}/${b} (${pct(a, b)}%)`).join(' · ')}</p>
      <div class="section" style="margin-top:32px"><span class="kicker">Lista de presença</span><div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Pessoa</th><th>Grupo</th><th>Confirmou</th><th>Presente</th><th>Registro</th></tr></thead><tbody>${e.lista.map((p) => `<tr><td>${esc(p.full_name)}</td><td class="mini">${esc(p.grupos.join(', '))}</td><td>${p.r.vai === true ? 'Vai' : p.r.vai === false ? 'Não vai' : '·'}</td><td><label class="check"><input type="checkbox" data-p="${p.id}" ${p.r.presente ? 'checked' : ''} aria-label="Presença de ${esc(p.full_name)}"></label></td><td class="mini">${p.r.presente ? (p.r.origem === 'admin' ? 'Marcado pela administração' : 'Check-in ' + fmtDateTime(p.r.checkin_em)) : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Ninguém com acesso ativo neste público. Quem está com convite pendente aparece aqui depois do primeiro acesso.</td></tr>'}</tbody></table></div></div>
      <div class="section" style="margin-top:32px"><span class="kicker">Comentários (anônimos)</span><ul class="list-plain" style="margin-top:8px">${com.map((r) => `<li>${esc(r.comentario)} <span class="mini">· recomendaria: ${r.nps}</span></li>`).join('') || '<li class="muted">Nenhum comentário ainda.</li>'}</ul></div>`;
    const $ = (i) => box.querySelector('#' + i);
    $('tela').onclick = () => modal(`<div style="text-align:center;padding:24px"><span class="kicker">Check-in · Escola be.smart</span><div class="enc-codigo">${esc(cod ? cod.codigo : '·')}</div><p class="lead" style="margin:0 auto">Entre na Escola, abra <b>Encontros</b> e digite este código.</p><p style="margin-top:24px"><button class="btn btn-ghost" data-close>Fechar</button></p></div>`, { wide: true });
    $('ed').onclick = () => form(e, D).then(draw);
    $('rm').onclick = async () => { if (!(await confirmBox('Excluir este encontro com a lista de presença e as avaliações? Não dá para desfazer. Para manter o histórico, prefira marcar como cancelado.', 'Excluir'))) return; try { await q(sb.from('encontros').delete().eq('id', id)); location.hash = '#/admin/encontros'; } catch (x) { toast(errMsg(x)); } };
    $('xp').onclick = () => downloadCsv('escola-presenca.csv', ['Encontro', 'Data', 'Nome', 'E-mail', 'Grupos', 'Confirmou', 'Presente', 'Registro'], e.lista.map((p) => [e.titulo, fmtDateTime(e.inicio), p.full_name, p.email, p.grupos.join(', '), p.r.vai == null ? '' : p.r.vai ? 'sim' : 'não', p.r.presente ? 'sim' : 'não', p.r.presente ? (p.r.origem === 'admin' ? 'administração' : fmtDateTime(p.r.checkin_em)) : '']));
    $('cp').onclick = async () => {
      const faltou = e.lista.filter((p) => !p.r.presente).map((p) => p.full_name);
      const t = [`${e.titulo}`, E.fmtQuando(e), `Presença: ${e.foram} de ${e.lista.length} (${P(e.pct)}, meta ${META}%)`, ...Object.entries(porG).map(([g, [a, b]]) => `  ${g}: ${a} de ${b}`), `NPS: ${nps(e.resp) == null ? 'sem respostas' : nps(e.resp)} (${nR(e.resp.length)})`, e.especialista && `Especialista ${e.especialista}: ${n1(nE)}`, e.facilitador && `Parte comercial, ${e.facilitador}: ${n1(nF)}`, faltou.length && `Ausentes: ${faltou.join(', ')}`, com.length && `Comentários:\n${com.map((r) => '  ' + r.comentario).join('\n')}`, e.descricao && `Resumo: ${e.descricao}`].filter(Boolean).join('\n');
      try { await navigator.clipboard.writeText(t); toast('Resumo copiado'); } catch (x) { modal(`<div class="modal-head"><div class="h2">Resumo</div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div><textarea class="input" rows="14">${esc(t)}</textarea>`); }
    };
    box.querySelectorAll('[data-p]').forEach((c) => c.onchange = async () => {
      try { await q(sb.from('encontro_presencas').upsert({ encontro_id: id, user_id: c.dataset.p, presente: c.checked, origem: c.checked ? 'admin' : null, checkin_em: c.checked ? new Date().toISOString() : null }, { onConflict: 'encontro_id,user_id' })); await draw(); }
      catch (x) { c.checked = !c.checked; toast(errMsg(x)); }
    });
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- AVISOS */
E.on('/admin/avisos', async () => {
  const box = E.adminShell('Avisos', 'Administração · comunicação');
  const draw = async () => {
    const [av, ag, lidos, groups, prog] = await Promise.all([q(sb.from('avisos').select('*').order('publica_em', { ascending: false })), q(sb.from('aviso_grupos').select('*')), q(sb.from('aviso_lidos').select('aviso_id')), q(sb.from('groups').select('*').order('name')), rpc('admin_progress')]);
    const parados = prog.filter((r) => r.active && !r.completed_at && r.last_activity && Date.now() - new Date(r.last_activity) > 7 * DIA).sort((a, b) => new Date(a.last_activity) - new Date(b.last_activity));
    box.innerHTML = `<div class="notice" style="margin-bottom:24px">Os avisos aparecem no sino, no topo da Escola. A Escola também avisa sozinha: encontro chegando, check-in aberto, avaliação pendente e curso parado há mais de 7 dias.</div>
      <button class="btn btn-primary" id="nv">Novo aviso</button>
      <div class="table-wrap" style="margin-top:16px"><table><thead><tr><th>Aviso</th><th>Para quem</th><th>Publica em</th><th>Sai do ar</th><th class="num">Lidos</th><th></th></tr></thead><tbody>${av.map((a) => `<tr><td><b>${esc(a.titulo)}</b><div class="mini">${esc(a.texto)}</div></td><td class="mini">${esc(ag.filter((x) => x.aviso_id === a.id).map((x) => (groups.find((g) => g.id === x.group_id) || {}).name).join(', ') || 'Todos')}</td><td>${fmtDateTime(a.publica_em)}</td><td>${fmtDateTime(a.expira_em) || '·'}</td><td class="num">${lidos.filter((l) => l.aviso_id === a.id).length}</td><td><button class="link-btn" data-rm="${a.id}">Excluir</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhum aviso.</td></tr>'}</tbody></table></div>
      <div class="section" style="margin-top:48px"><span class="kicker">Parados há mais de 7 dias</span><div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Pessoa</th><th>Curso</th><th>Última atividade</th><th></th></tr></thead><tbody>${parados.map((r, i) => `<tr><td>${esc(r.full_name)}</td><td>${esc(r.course_title)}</td><td>${fmtDate(r.last_activity)}</td><td><button class="link-btn" data-msg="${i}">Copiar mensagem</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Ninguém parado.</td></tr>'}</tbody></table></div></div>`;
    box.querySelectorAll('[data-msg]').forEach((b) => b.onclick = async () => { const r = parados[+b.dataset.msg]; try { await navigator.clipboard.writeText(`Oi, ${(r.full_name || '').split(' ')[0]}! Vi que o curso ${r.course_title} ficou parado desde ${fmtDate(r.last_activity)}. Consegue retomar esta semana? É só entrar na Escola e clicar em Continuar curso: ${location.origin}`); toast('Mensagem copiada'); } catch (e) { toast('Não consegui copiar.'); } });
    box.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => { if (!(await confirmBox('Excluir este aviso?', 'Excluir'))) return; try { await q(sb.from('avisos').delete().eq('id', b.dataset.rm)); draw(); } catch (e) { toast(errMsg(e)); } });
    box.querySelector('#nv').onclick = () => {
      const { card, close } = modal(`<div class="modal-head"><div class="h2">Novo aviso</div><button class="btn btn-ghost btn-sm" data-close>Fechar</button></div><div id="aE"></div>
        <div class="field"><label for="aT">Título</label><input class="input" id="aT" maxlength="120"></div><div class="field"><label for="aX">Texto</label><textarea class="input" id="aX" rows="3"></textarea></div>
        <div class="field"><label for="aL">Link (opcional)</label><input class="input" id="aL" placeholder="https://... ou #/cursos"></div>
        <div class="grid g2"><div class="field"><label for="aP">Publicar em</label><input class="input" type="datetime-local" id="aP" value="${local(new Date())}"></div><div class="field"><label for="aV">Tirar do ar em (opcional)</label><input class="input" type="datetime-local" id="aV"></div></div>${chkGrupos(groups, [])}
        <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="aS">Publicar</button></div>`);
      const $ = (i) => card.querySelector('#' + i);
      $('aS').onclick = async () => {
        const falha = (m) => { $('aE').innerHTML = `<div class="form-error">${esc(m)}</div>`; $('aS').disabled = false; };
        const row = { titulo: $('aT').value.trim(), texto: $('aX').value.trim(), link: $('aL').value.trim(), publica_em: $('aP').value ? new Date($('aP').value).toISOString() : new Date().toISOString(), expira_em: $('aV').value ? new Date($('aV').value).toISOString() : null };
        if (!row.titulo) return falha('Informe o título.'); if (row.link && !/^(https:\/\/|#\/)/i.test(row.link)) return falha('O link precisa começar com https:// ou #/');
        $('aS').disabled = true; const gs = gMarcados(card), id = E.uuid();
        try {
          // com grupo: nasce agendado para bem depois e só entra no ar com o público já definido
          await q(sb.from('avisos').insert(Object.assign({ id }, row, gs.length ? { publica_em: '2999-01-01T00:00:00Z' } : {})));
          if (gs.length) { await q(sb.from('aviso_grupos').insert(gs.map((g) => ({ aviso_id: id, group_id: g })))); await q(sb.from('avisos').update({ publica_em: row.publica_em }).eq('id', id)); }
          close(); toast('Aviso salvo'); draw(); if (E.sino) E.sino(true);
        } catch (e) { falha(errMsg(e)); }
      };
    };
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- DÚVIDAS */
E.on('/admin/duvidas', async () => {
  const box = E.adminShell('Dúvidas dos alunos', 'Administração · comunicação'); let filtro = 'pendente';
  const draw = async () => {
    const [dv, les, prof] = await Promise.all([q(sb.from('duvidas').select('*').order('criado_em', { ascending: false })), q(sb.from('lessons').select('id,title,course_id')), q(sb.from('profiles').select('id,full_name'))]);
    const l = dv.filter((d) => !filtro || (filtro === 'pendente' ? !d.resposta && d.situacao !== 'oculta' : d.situacao === filtro));
    box.innerHTML = `<div class="toolbar"><div class="field"><label for="df">Mostrar</label><select class="input" id="df">${[['pendente', 'Sem resposta'], ['publicada', 'Publicadas'], ['oculta', 'Ocultas'], ['', 'Todas']].map(([v, t]) => `<option value="${v}" ${v === filtro ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      ${l.map((d) => { const a = les.find((x) => x.id === d.lesson_id) || {}; return `<div class="editor-block"><div class="meta">${esc((prof.find((p) => p.id === d.user_id) || {}).full_name)} · ${fmtDateTime(d.criado_em)} · <a href="#/aula/${a.course_id}/${a.id}">${esc(a.title)}</a></div><p style="margin:8px 0">${esc(d.texto)}</p>
        <div class="field"><label for="r${d.id}">Resposta</label><textarea class="input" id="r${d.id}" rows="2">${esc(d.resposta)}</textarea></div><div class="row"><button class="btn btn-primary btn-sm" data-a="publicada" data-i="${d.id}">Responder para todos</button><button class="btn btn-secondary btn-sm" data-a="pendente" data-i="${d.id}">Responder só para a pessoa</button><button class="btn btn-ghost btn-sm" data-a="oculta" data-i="${d.id}">Ocultar</button></div></div>`; }).join('') || '<div class="empty">Nenhuma dúvida aqui.</div>'}`;
    box.querySelector('#df').onchange = (e) => { filtro = e.target.value; draw(); };
    box.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
      const r = box.querySelector('#r' + CSS.escape(b.dataset.i)).value.trim(); if (b.dataset.a !== 'oculta' && !r) return toast('Escreva a resposta.');
      try { await q(sb.from('duvidas').update({ resposta: r, situacao: b.dataset.a, respondida_em: r ? new Date().toISOString() : null }).eq('id', b.dataset.i)); toast('Feito'); draw(); } catch (e) { toast(errMsg(e)); }
    });
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- LÍDERES */
E.on('/admin/lideres', async () => {
  const box = E.adminShell('Líderes', 'Administração · pessoas');
  const draw = async () => {
    const [ld, prof, groups] = await Promise.all([q(sb.from('lideres').select('*')), q(sb.from('profiles').select('id,full_name,active').order('full_name')), q(sb.from('groups').select('*').order('name'))]);
    const nome = (l, id, k) => (l.find((x) => x.id === id) || {})[k] || '';
    box.innerHTML = `<div class="notice" style="margin-bottom:24px">O líder ganha a tela <b>Minha equipe</b>, só para consulta: aulas, cursos concluídos e presença das pessoas do grupo dele. Ele não vê notas, não edita nada e não entra na administração.</div>
      <div class="toolbar"><div class="field"><label for="lp">Pessoa</label><select class="input" id="lp">${prof.filter((p) => p.active).map((p) => `<option value="${p.id}">${esc(p.full_name)}</option>`).join('')}</select></div><div class="field"><label for="lg">Grupo que ela lidera</label><select class="input" id="lg">${groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select></div><button class="btn btn-primary" id="la">Adicionar líder</button></div>
      <div class="table-wrap"><table><thead><tr><th>Líder</th><th>Grupo</th><th></th></tr></thead><tbody>${ld.map((l, i) => `<tr><td>${esc(nome(prof, l.profile_id, 'full_name'))}</td><td>${esc(nome(groups, l.group_id, 'name'))}</td><td><button class="link-btn" data-rm="${i}">Remover</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nenhum líder cadastrado.</td></tr>'}</tbody></table></div>`;
    box.querySelector('#la').onclick = async () => { try { await q(sb.from('lideres').upsert({ profile_id: box.querySelector('#lp').value, group_id: box.querySelector('#lg').value }, { onConflict: 'profile_id,group_id' })); toast('Líder adicionado'); draw(); } catch (e) { toast(errMsg(e)); } };
    box.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => { const l = ld[+b.dataset.rm]; try { await q(sb.from('lideres').delete().eq('profile_id', l.profile_id).eq('group_id', l.group_id)); draw(); } catch (e) { toast(errMsg(e)); } });
  };
  await draw();
}, ADM);

/* ---------------------------------------------------------- QUESTÕES E AULAS */
E.on('/admin/desempenho', async () => {
  const box = E.adminShell('Questões e aulas', 'Administração · acompanhamento');
  const [qs, ops, zs, cs, att, les, lp, rat] = await Promise.all([q(sb.from('questions').select('*').order('sort')), q(sb.from('options').select('*').order('sort')), q(sb.from('quizzes').select('id,title,course_id')), q(sb.from('courses').select('id,title').order('sort')),
    q(sb.from('quiz_attempts').select('answers,question_ids').not('finished_at', 'is', null)), q(sb.from('lessons').select('id,title,course_id')), q(sb.from('lesson_progress').select('lesson_id,completed')), q(sb.from('lesson_ratings').select('lesson_id,value'))]);
  const Z = Object.fromEntries(zs.map((z) => [z.id, z])), C = Object.fromEntries(cs.map((c) => [c.id, c.title])), certa = Object.fromEntries(ops.filter((o) => o.is_correct).map((o) => [o.question_id, o.id])), st = {};
  att.forEach((a) => (a.question_ids || []).forEach((i) => { const s = st[i] = st[i] || { n: 0, ok: 0 }; s.n++; if (a.answers && a.answers[i] === certa[i]) s.ok++; }));
  const Q = qs.map((x) => ({ ...x, z: Z[x.quiz_id] || {}, s: st[x.id], p: st[x.id] ? pct(st[x.id].ok, st[x.id].n) : null })).sort((a, b) => (a.p == null) - (b.p == null) || a.p - b.p);
  const A = les.map((l) => ({ ...l, ab: lp.filter((x) => x.lesson_id === l.id).length, ok: lp.filter((x) => x.lesson_id === l.id && x.completed).length, sim: rat.filter((r) => r.lesson_id === l.id && r.value === 1).length, nao: rat.filter((r) => r.lesson_id === l.id && r.value === -1).length })).sort((a, b) => b.ab - a.ab);
  box.innerHTML = `<div class="toolbar"><div class="field"><label for="fc">Curso</label><select class="input" id="fc"><option value="">Todos</option>${cs.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select></div><div class="field" style="flex:1"><label for="fq">Buscar questão ou aula</label><input class="input" id="fq"></div></div>
    <span class="kicker">Banco de questões · as mais erradas primeiro</span><div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Questão</th><th>Quiz</th><th class="num">Respostas</th><th class="num">Acerto</th><th></th></tr></thead><tbody id="tq"></tbody></table></div>
    <div class="section" style="margin-top:48px"><span class="kicker">Ranking das aulas · as mais abertas primeiro</span><div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Aula</th><th>Curso</th><th class="num">Abriram</th><th class="num">Concluíram</th><th class="num">Ajudou</th><th class="num">Pode melhorar</th></tr></thead><tbody id="ta"></tbody></table></div></div>`;
  const $ = (i) => box.querySelector('#' + i);
  const paint = () => {
    const c = $('fc').value, t = $('fq').value.toLowerCase();
    $('tq').innerHTML = Q.filter((x) => (!c || x.z.course_id === c) && (!t || x.prompt.toLowerCase().includes(t))).map((x) => `<tr><td>${esc(x.prompt)}</td><td><a href="#/admin/quiz/${x.quiz_id}">${esc(x.z.title)}</a><div class="mini">${esc(C[x.z.course_id])}</div></td><td class="num">${x.s ? x.s.n : 0}</td><td class="num">${P(x.p)}</td><td><button class="link-btn" data-cp="${x.id}">Copiar para outro quiz</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nenhuma questão.</td></tr>';
    $('ta').innerHTML = A.filter((x) => (!c || x.course_id === c) && (!t || x.title.toLowerCase().includes(t))).map((x) => `<tr><td><a href="#/aula/${x.course_id}/${x.id}">${esc(x.title)}</a></td><td class="mini">${esc(C[x.course_id])}</td><td class="num">${x.ab}</td><td class="num">${x.ok}</td><td class="num">${x.sim}</td><td class="num">${x.nao}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhuma aula.</td></tr>';
    box.querySelectorAll('[data-cp]').forEach((b) => b.onclick = () => {
      const x = qs.find((y) => y.id === b.dataset.cp);
      const { card, close } = modal(`<div class="modal-head"><div class="h2">Copiar questão</div></div><p>${esc(x.prompt)}</p><div class="field" style="margin-top:16px"><label for="cz">Para o quiz</label><select class="input" id="cz">${zs.filter((z) => z.id !== x.quiz_id).map((z) => `<option value="${z.id}">${esc(C[z.course_id])}: ${esc(z.title)}</option>`).join('')}</select></div><div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="cs">Copiar</button></div>`);
      card.querySelector('#cs').onclick = async (ev) => {
        ev.target.disabled = true;
        try { const z = card.querySelector('#cz').value; const nq = await q(sb.from('questions').insert({ quiz_id: z, case_text: x.case_text, prompt: x.prompt, explanation: x.explanation, sort: qs.filter((y) => y.quiz_id === z).length + 1 }).select().single());
          await q(sb.from('options').insert(ops.filter((o) => o.question_id === x.id).map((o) => ({ question_id: nq.id, text: o.text, is_correct: o.is_correct, sort: o.sort })))); close(); toast('Questão copiada'); E.render(); }
        catch (e) { ev.target.disabled = false; toast(errMsg(e)); }
      };
    });
  };
  ['fc', 'fq'].forEach((i) => $(i).addEventListener('input', paint)); paint();
}, ADM);
})();
