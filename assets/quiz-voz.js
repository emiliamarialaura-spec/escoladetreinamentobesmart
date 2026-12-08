/* =====================================================================
   ESCOLA BE SMART · Quiz por voz
   A IA lê a pergunta, o comercial responde falando, a IA diz se acertou
   e segue para a próxima. A nota final usa a mesma regra do quiz.
   ===================================================================== */
(function () {
'use strict';
const E = window.Escola;
const { S, esc, rpc, toast, errMsg } = E;
const $app = document.getElementById('app');
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
const LIMITE = 120, AMARELO = 60, SILENCIO = 3000;

E.vozSuportada = () => !!(Rec && window.speechSynthesis);

function vozPt() {
  const vs = speechSynthesis.getVoices();
  return vs.find((v) => /pt-BR/i.test(v.lang) && /google|natural|online/i.test(v.name)) || vs.find((v) => /pt-BR/i.test(v.lang)) || vs.find((v) => /^pt/i.test(v.lang)) || null;
}
function falar(texto) {
  return new Promise((res) => {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = 'pt-BR'; u.rate = 1.05; const v = vozPt(); if (v) u.voice = v;
      let feito = false; const fim = () => { if (!feito) { feito = true; res(); } };
      u.onend = fim; u.onerror = fim;
      setTimeout(fim, Math.max(4000, texto.length * 90)); // garantia se o navegador não avisar o fim
      speechSynthesis.speak(u);
    } catch (e) { res(); }
  });
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

E.runQuizVoz = async function (z, info, data, next) {
  const qs = data.questions || [];
  const nome = String(S.profile.full_name || '').split(' ')[0];
  const ans = {};
  let i = 0, acertos = 0, ativo = true;
  if (speechSynthesis.getVoices().length === 0) await new Promise((r) => { speechSynthesis.onvoiceschanged = r; setTimeout(r, 1500); });
  E.onLeave(() => { ativo = false; try { speechSynthesis.cancel(); } catch (e) { } });

  async function questao() {
    if (!ativo) return;
    const qq = qs[i];
    let rec = null, timer = null, silencio = null, inicio = 0, saidas = 0, fala = '', parcial = '', encerrada = false, ouvindo = false;
    $app.innerHTML = `<div class="wrap"><div class="quiz-box">
      <div class="qtop"><span class="kicker">${esc(z.title)} · por voz</span><span class="timer" id="vzTempo">0:00</span></div>
      <div class="bar" style="margin-top:16px"><span style="width:${Math.round((i + 1) * 100 / qs.length)}%"></span></div>
      <div class="meta" style="margin-top:8px">Questão ${i + 1} de ${qs.length}</div>
      ${qq.case_text ? `<div class="qcase"><span class="kicker">Case</span>${esc(qq.case_text)}</div>` : ''}
      <div class="qprompt">${esc(qq.prompt)}</div>
      <div class="vz-mic" id="vzMic"><span class="vz-dot"></span><span id="vzStatus">Ouça a pergunta...</span></div>
      <div class="vz-fala" id="vzFala"></div>
      <div id="vzRetorno"></div>
      <div class="lesson-nav"><button class="btn btn-ghost" id="vzRepetir">Repetir pergunta</button><button class="btn btn-primary" id="vzPronto" disabled>Terminei de responder</button></div>
    </div></div>`;
    const el = (id) => document.getElementById(id);
    const status = (t, cls) => { el('vzStatus').textContent = t; el('vzMic').className = 'vz-mic ' + (cls || ''); };
    const onVis = () => { if (document.hidden && ouvindo) saidas++; };
    const onBlur = () => { if (ouvindo) saidas++; };
    document.addEventListener('visibilitychange', onVis); window.addEventListener('blur', onBlur);
    const limpar = () => { clearInterval(timer); clearTimeout(silencio); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('blur', onBlur); try { rec && rec.abort(); } catch (e) { } };
    E.onLeave(() => { ativo = false; limpar(); try { speechSynthesis.cancel(); } catch (e) { } });

    function ouvir() {
      if (encerrada || !ativo) return;
      ouvindo = true; status('Pode responder, estou ouvindo', 'on'); el('vzPronto').disabled = false;
      if (!inicio) {
        inicio = Date.now();
        timer = setInterval(() => {
          const s = Math.floor((Date.now() - inicio) / 1000);
          const t = el('vzTempo'); if (!t) return;
          t.textContent = mmss(s); t.classList.toggle('low', s >= AMARELO);
          if (s >= LIMITE) encerrar(true);
        }, 250);
      }
      rec = new Rec(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = true;
      rec.onresult = (ev) => {
        parcial = '';
        for (let k = ev.resultIndex; k < ev.results.length; k++) {
          if (ev.results[k].isFinal) fala += ' ' + ev.results[k][0].transcript; else parcial += ev.results[k][0].transcript;
        }
        el('vzFala').textContent = (fala + ' ' + parcial).trim();
        clearTimeout(silencio);
        silencio = setTimeout(() => { if ((fala + parcial).trim()) encerrar(false); }, SILENCIO);
      };
      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { status('O microfone está bloqueado. Libere o microfone no cadeado ao lado do endereço do site e recarregue a página.', 'erro'); ouvindo = false; }
      };
      rec.onend = () => { if (!encerrada && ouvindo) { if ((fala + parcial).trim()) encerrar(false); else { try { rec.start(); } catch (e) { } } } };
      try { rec.start(); } catch (e) { }
    }

    async function encerrar(esgotou) {
      if (encerrada) return; encerrada = true; ouvindo = false;
      const segundos = inicio ? Math.round((Date.now() - inicio) / 1000) : 0;
      fala = (fala + ' ' + parcial).trim();
      limpar();
      el('vzPronto').disabled = true; el('vzRepetir').disabled = true;
      status(esgotou ? 'Tempo esgotado' : 'Corrigindo sua resposta...', '');
      const enviar = async () => {
        try {
          const r = await fetch('/api/quiz-voz/avaliar', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + S.session.access_token },
            body: JSON.stringify({ attempt_id: data.attempt_id, question_id: qq.id, fala, segundos, saidas, esgotou }) });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(d.erro || 'Não consegui corrigir agora.');
          return d;
        } catch (e) {
          el('vzRetorno').innerHTML = `<div class="notice" style="margin-top:16px">${esc(e.message)} <button class="link-btn" id="vzDeNovo">Tentar de novo</button></div>`;
          status('Não consegui corrigir', 'erro');
          return new Promise((res) => { el('vzDeNovo').onclick = async () => { el('vzRetorno').innerHTML = ''; status('Corrigindo sua resposta...', ''); res(await enviar()); }; });
        }
      };
      const d = await enviar();
      if (!ativo) return;
      if (d.option_id) ans[qq.id] = d.option_id;
      if (d.correta) acertos++;
      el('vzRetorno').innerHTML = `<div class="vz-retorno ${d.correta ? 'ok' : 'no'}"><b>${d.correta ? 'Acertou' : 'Errou'}</b><p>${esc(d.comentario || '')}</p></div>`;
      status(d.correta ? 'Resposta certa' : 'Resposta errada', d.correta ? 'ok' : 'erro');
      await falar(`${d.correta ? `Isso mesmo, ${nome}!` : 'Não foi dessa vez.'} ${d.comentario || ''}`);
      if (!ativo) return;
      i++;
      if (i < qs.length) { await falar('Próxima pergunta.'); questao(); } else finalizar();
    }

    el('vzPronto').onclick = () => encerrar(false);
    el('vzRepetir').onclick = async () => { if (encerrada) return; try { rec && rec.abort(); } catch (e) { } ouvindo = false; status('Ouça a pergunta...', ''); await falar((qq.case_text ? qq.case_text + '. ' : '') + qq.prompt); ouvir(); };
    await falar(`Pergunta ${i + 1}. ${qq.case_text ? qq.case_text + '. ' : ''}${qq.prompt}`);
    ouvir();
  }

  async function finalizar() {
    $app.innerHTML = `<div class="wrap"><div class="quiz-box"><div class="empty"><div class="h2">Calculando sua nota...</div></div></div></div>`;
    try {
      const r = await rpc('submit_quiz', { p_attempt: data.attempt_id, p_answers: ans });
      S.cat = null;
      const nota = r && r.score_pct != null ? Math.round(+r.score_pct) : Math.round(acertos * 100 / qs.length);
      const passou = r && r.passed != null ? r.passed : nota >= (z.pass_pct || 70);
      E.showResult(z, info, r, next);
      falar(`Você acertou ${acertos} de ${qs.length}. Nota ${nota}. ${passou ? 'Aprovado! O próximo módulo está liberado.' : 'Ainda não foi desta vez. Revise as aulas do módulo e tente de novo.'}`);
    } catch (e) { toast(errMsg(e)); $app.innerHTML = `<div class="wrap"><div class="empty"><div class="h2">Não consegui enviar a nota</div><p class="muted">${esc(errMsg(e))}</p><p style="margin-top:16px"><button class="btn btn-primary" id="vzEnviar">Tentar de novo</button></p></div></div>`; document.getElementById('vzEnviar').onclick = finalizar; }
  }

  questao();
};
})();
