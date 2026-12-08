/* =====================================================================
   ESCOLA BE SMART · Relatório do quiz por voz (administração)
   ===================================================================== */
(function () {
'use strict';
const E = window.Escola;
const { sb, esc, q, fmtDateTime } = E;
const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String((s || 0) % 60).padStart(2, '0')}`;
const ALERTA = { demorou: '<span class="chip">Demorou</span>', possivel_consulta: '<span class="chip solid">Possível consulta</span>' };

E.on('/admin/quiz-voz', async () => {
  const box = E.adminShell('Quiz por voz', 'Administração · avaliações');
  const [voz, perfis, quizzes, attempts] = await Promise.all([
    q(sb.from('quiz_voz').select('*').order('criado_em')),
    q(sb.from('profiles').select('id,full_name,email')),
    q(sb.from('quizzes').select('id,title,modo_voz')),
    q(sb.from('quiz_attempts').select('id,score_pct,passed,finished_at,correct_count,total')),
  ]);
  const qids = [...new Set(voz.map((v) => v.question_id))];
  const perguntas = qids.length ? await q(sb.from('questions').select('id,prompt').in('id', qids)) : [];
  const nomeP = (id) => (perfis.find((p) => p.id === id) || {}).full_name || 'Sem nome';
  const nomeQ = (id) => (quizzes.find((z) => z.id === id) || {}).title || 'Quiz';
  const pergunta = (id) => (perguntas.find((p) => p.id === id) || {}).prompt || '';
  const tent = {};
  voz.forEach((v) => { (tent[v.attempt_id] = tent[v.attempt_id] || { id: v.attempt_id, user: v.user_id, quiz: v.quiz_id, linhas: [] }).linhas.push(v); });
  const lista = Object.values(tent).map((t) => {
    const a = attempts.find((x) => x.id === t.id) || {};
    return { ...t, a, data: t.linhas[0].criado_em, acertos: t.linhas.filter((l) => l.correta).length,
      tempoMedio: Math.round(t.linhas.reduce((s, l) => s + l.segundos, 0) / t.linhas.length),
      amarelos: t.linhas.filter((l) => l.alerta === 'demorou').length, vermelhos: t.linhas.filter((l) => l.alerta === 'possivel_consulta').length,
      saidas: t.linhas.reduce((s, l) => s + l.saidas_tela, 0) };
  }).sort((x, y) => new Date(y.data) - new Date(x.data));
  const ligados = quizzes.filter((z) => z.modo_voz);

  box.innerHTML = `<div class="notice" style="margin-bottom:24px">Cada linha é uma tentativa. <b>Demorou</b> = mais de 1 minuto para responder. <b>Possível consulta</b> = mais de 2 minutos (a pergunta conta como erro). Saídas da tela = vezes que a pessoa trocou de aba ou de janela durante as perguntas.
    ${ligados.length ? `<br>Quizzes com voz ligada: ${ligados.map((z) => esc(z.title)).join(', ')}.` : '<br>Nenhum quiz com voz ligada ainda. Ligue em Cursos › quiz › Quiz por voz.'}</div>
    <div class="toolbar"><div class="field"><label>Quiz</label><select class="input" id="fz"><option value="">Todos</option>${[...new Set(lista.map((t) => t.quiz))].map((id) => `<option value="${id}">${esc(nomeQ(id))}</option>`).join('')}</select></div>
    <div class="field" style="flex:1"><label>Buscar pessoa</label><input class="input" id="fp" placeholder="Nome"></div>
    <div class="field"><label>Alertas</label><select class="input" id="fa"><option value="">Todos</option><option value="1">Só com alerta</option></select></div>
    <button class="btn btn-ghost" id="exp">Exportar CSV</button></div>
    <div class="table-wrap"><table><thead><tr><th>Pessoa</th><th>Quiz</th><th>Data</th><th class="num">Acertos</th><th class="num">Nota</th><th>Situação</th><th class="num">Tempo médio</th><th class="num">Saídas da tela</th><th>Alertas</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
  const $ = (id) => box.querySelector('#' + id);
  const filtrados = () => {
    const z = $('fz').value, p = $('fp').value.toLowerCase(), a = $('fa').value;
    return lista.filter((t) => (!z || t.quiz === z) && (!p || nomeP(t.user).toLowerCase().includes(p)) && (!a || t.amarelos || t.vermelhos || t.saidas));
  };
  const pintar = () => {
    $('tb').innerHTML = filtrados().map((t) => `<tr><td>${esc(nomeP(t.user))}</td><td>${esc(nomeQ(t.quiz))}</td><td>${fmtDateTime(t.data)}</td><td class="num">${t.acertos}/${t.linhas.length}</td>
      <td class="num">${t.a.score_pct != null ? String(t.a.score_pct).replace('.', ',') + '%' : '·'}</td><td>${t.a.finished_at ? (t.a.passed ? '<span class="chip">Aprovado</span>' : '<span class="chip ink">Não aprovado</span>') : '<span class="chip ink">Em andamento</span>'}</td>
      <td class="num">${mmss(t.tempoMedio)}</td><td class="num">${t.saidas}</td><td>${t.vermelhos ? `${t.vermelhos} ${ALERTA.possivel_consulta}` : ''} ${t.amarelos ? `${t.amarelos} ${ALERTA.demorou}` : ''}</td>
      <td><button class="link-btn" data-ver="${t.id}">Ver respostas</button></td></tr>
      <tr data-det="${t.id}" hidden><td colspan="10"><div class="table-wrap"><table><thead><tr><th>#</th><th>Pergunta</th><th>Resultado</th><th class="num">Tempo</th><th class="num">Saídas</th><th>Alerta</th><th>O que a pessoa falou</th></tr></thead><tbody>
        ${t.linhas.map((l, k) => `<tr><td>${k + 1}</td><td>${esc(pergunta(l.question_id))}</td><td>${l.correta ? '<span class="chip">Acertou</span>' : '<span class="chip ink">Errou</span>'}</td><td class="num">${mmss(l.segundos)}</td><td class="num">${l.saidas_tela}</td><td>${ALERTA[l.alerta] || ''}</td><td class="muted">${esc(l.transcricao || '(sem resposta)')}</td></tr>`).join('')}
      </tbody></table></div></td></tr>`).join('') || '<tr><td colspan="10" class="muted">Nenhuma tentativa por voz ainda.</td></tr>';
    box.querySelectorAll('[data-ver]').forEach((b) => b.onclick = () => { const d = box.querySelector(`[data-det="${b.dataset.ver}"]`); d.hidden = !d.hidden; b.textContent = d.hidden ? 'Ver respostas' : 'Esconder'; });
  };
  ['fz', 'fp', 'fa'].forEach((id) => $(id).addEventListener('input', pintar));
  $('exp').onclick = () => {
    const cel = (v) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const linhas = [['Pessoa', 'Quiz', 'Data', 'Pergunta', 'Resultado', 'Tempo (s)', 'Saídas da tela', 'Alerta', 'Fala transcrita', 'Nota da tentativa', 'Aprovado']];
    filtrados().forEach((t) => t.linhas.forEach((l) => linhas.push([nomeP(t.user), nomeQ(t.quiz), fmtDateTime(l.criado_em), pergunta(l.question_id), l.correta ? 'Acertou' : 'Errou', l.segundos, l.saidas_tela,
      l.alerta === 'demorou' ? 'Demorou' : l.alerta === 'possivel_consulta' ? 'Possível consulta' : '', l.transcricao, t.a.score_pct, t.a.passed ? 'Sim' : 'Não'])));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + linhas.map((r) => r.map(cel).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'quiz-por-voz.csv'; document.body.appendChild(a); a.click(); a.remove();
  };
  pintar();
}, { admin: true });
})();
