/* =====================================================================
   ESCOLA BE SMART · Ranking dos comerciais (aba do colaborador)
   Mesmas regras e telas do site do Ranking, com o login da Escola.
   ===================================================================== */
(function () {
'use strict';
const E = window.Escola, R = window.Ranking;
const { S, sb, esc, q } = E;
const $app = document.getElementById('app');

const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf3 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const p1 = (v) => nf2.format(v);
const reais = (v) => 'R$ ' + nf0.format(Math.round(v));
const reaisK = (v) => v >= 1000 ? 'R$ ' + (Math.round(v) % 1000 === 0 ? nf0.format(v / 1000) : nf1.format(v / 1000)) + ' mil' : reais(v);
const MESES = { jan: 'janeiro', fev: 'fevereiro', mar: 'março', abr: 'abril', mai: 'maio', jun: 'junho', jul: 'julho', ago: 'agosto', set: 'setembro', out: 'outubro', nov: 'novembro', dez: 'dezembro' };
const mesNome = (m) => MESES[(m || '').toLowerCase().slice(0, 3)] || '';
const plural = (n, um, varios) => nf0.format(n) + ' ' + (n === 1 ? um : varios);
const kicker = (n, t) => `<span class="kicker">${n} · ${t}</span>`;
const guardar = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };

// Premiação (deck "Como funciona o Ranking de Comerciais")
const PREMIOS = [3450, 3220, 2990, 2760, 2530, 2070, 1840, 1610, 1380, 1150];
const VIAGENS = 5;
const ABAS = [['desempenho', 'Meu desempenho'], ['proxima', 'Próxima posição'], ['simulador', 'Simulador de vendas'], ['ranking', 'Ranking geral'], ['como', 'Como funciona']];

let base, cfg, calc, eu, papel, euLider, ocultos, aba = 'desempenho', vendas;
const $ = (id) => document.getElementById(id);
const meu = () => calc.lista.find((c) => c.nome === eu);

// Tira os nomes ocultos das listas e renumera as posições. Os pontos não mudam.
function semOcultos(c) {
  const visivel = (x) => x.nome === eu || !ocultos.has(x.nome);
  const ordenada = c.ordenada.filter(visivel);
  let pos = 0, posE = 0, ant = null, antE = null;
  ordenada.forEach((x, i) => { if (ant === null || Math.abs(x.total - ant) > 1e-9) pos = i + 1; ant = x.total; x.pos = pos; });
  ordenada.filter((x) => x.elegivel).forEach((x, i) => { if (antE === null || Math.abs(x.total - antE) > 1e-9) posE = i + 1; antE = x.total; x.posEleg = posE; });
  return { ...c, ordenada, lista: c.lista.filter(visivel) };
}

function vazio(titulo, texto) {
  $app.innerHTML = `<div class="wrap"><span class="kicker">Comercial</span><h1 class="h1" style="margin-top:8px">Ranking dos comerciais</h1><hr class="rule">
    <div class="empty"><div class="h2">${esc(titulo)}</div><p class="muted" style="margin-top:8px">${esc(texto)}</p></div></div>`;
}

E.on('/ranking', async () => {
  const admin = S.profile.role === 'admin';
  if (!admin && !S.rk) return vazio('Seu acesso ao Ranking ainda não foi liberado', 'Fale com a sua liderança para vincular seu nome ao Ranking.');
  const [b, c] = await Promise.all([q(sb.from('ranking_base').select('*').eq('id', 1).maybeSingle()), q(sb.from('ranking_config').select('*').eq('id', 1).maybeSingle())]);
  base = b; cfg = c || {};
  if (!base || !(base.comerciais || []).length) return vazio('Base ainda não publicada', 'Assim que a primeira atualização for publicada, os números aparecem aqui.');
  R.configurar({ minimos: cfg.minimos, tabela: cfg.tabela });
  ocultos = new Set(cfg.ocultos || []);
  papel = admin && !(S.rk && S.rk.papel === 'comercial') ? 'lider' : (S.rk ? S.rk.papel : 'comercial');
  euLider = S.rk ? S.rk.nome : '';
  vendas = [{ prod: 'consorcio', valor: '', novo: false }];
  aba = papel === 'lider' ? 'ranking' : 'desempenho';
  const visiveis = R.calcular(base.comerciais).ordenada.filter((x) => !ocultos.has(x.nome));
  if (papel === 'lider') {
    eu = guardar.get('rk_ver') || '';
    const equipe = visiveis.filter((x) => x.lider === euLider);
    if (!visiveis.some((x) => x.nome === eu)) eu = (equipe[0] || visiveis[0] || {}).nome || '';
  } else {
    eu = S.rk.nome;
    if (!base.comerciais.some((x) => x.nome === eu)) return vazio('Seu nome não está na base deste mês', 'Fale com a sua liderança para conferir.');
  }
  calc = semOcultos(R.calcular(base.comerciais));
  desenharTela(visiveis);
});

function desenharTela(visiveis) {
  const m = mesNome(base.mes);
  let verComo = '';
  if (papel === 'lider') {
    const equipe = visiveis.filter((x) => x.lider === euLider), outros = visiveis.filter((x) => x.lider !== euLider);
    const opt = (x) => `<option value="${esc(x.nome)}" ${x.nome === eu ? 'selected' : ''}>${esc(x.nome)}</option>`;
    verComo = `<div class="field" style="min-width:260px"><label for="rkVer">Ver o painel de</label><select class="input" id="rkVer">${equipe.length ? `<optgroup label="Minha equipe">${equipe.map(opt).join('')}</optgroup>` : ''}${outros.length ? `<optgroup label="${equipe.length ? 'Outras equipes' : 'Comerciais'}">${outros.map(opt).join('')}</optgroup>` : ''}</select></div>`;
  }
  $app.innerHTML = `<div class="wrap rk">
    <div class="section-head" style="align-items:flex-end"><div><span class="kicker">Comercial${m ? ` · ${m} ${esc(base.ano || '')}` : ''}</span><h1 class="h1" style="margin-top:8px">Ranking dos comerciais</h1></div>${verComo}</div>
    <div class="rk-status" id="rkStatus"></div>
    <div class="notice" id="rkPendente" hidden></div>
    <div class="tabs" role="tablist" style="margin-top:24px">${ABAS.map(([k, t]) => `<button data-aba="${k}" aria-selected="${k === aba}">${t}</button>`).join('')}</div>
    ${ABAS.map(([k]) => `<div data-sec="${k}" id="sec_${k}" ${k === aba ? '' : 'hidden'}></div>`).join('')}
  </div>`;
  $app.querySelectorAll('[data-aba]').forEach((b) => b.onclick = () => abrirAba(b.dataset.aba));
  $app.querySelector('.rk').addEventListener('click', (e) => { const a = e.target.closest('[data-ir]'); if (a) { e.preventDefault(); abrirAba(a.dataset.ir.split('|')[0], a.dataset.ir.split('|')[1]); } });
  if ($('rkVer')) $('rkVer').onchange = () => { eu = $('rkVer').value; guardar.set('rk_ver', eu); calc = semOcultos(R.calcular(base.comerciais)); render(); };
  render();
}
function abrirAba(nome, ancora) {
  aba = nome;
  $app.querySelectorAll('[data-aba]').forEach((b) => b.setAttribute('aria-selected', b.dataset.aba === nome));
  $app.querySelectorAll('[data-sec]').forEach((s) => (s.hidden = s.dataset.sec !== nome));
  const alvo = ancora && $(ancora);
  if (alvo) setTimeout(() => alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
}
function render() { renderStatus(); renderDesempenho(); renderProxima(); renderSimulador(); renderRanking(); renderComo(); }

/* ---------- status (dias úteis, horário de Brasília) ---------- */
const diaUtil = (d) => d.getDay() !== 0 && d.getDay() !== 6;
function horaDe(hhmm, dia) { const [h, m] = hhmm.split(':').map(Number); const d = new Date(dia); d.setHours(h, m || 0, 0, 0); return d; }
function fmtHora(d) { return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':00', 'h').replace(':', 'h'); }
function fmtDia(d) {
  const hoje = new Date(), ontem = new Date(); ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return 'hoje';
  if (d.toDateString() === ontem.toDateString()) return 'ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
function renderStatus() {
  const horarios = (cfg.horarios && cfg.horarios.length) ? cfg.horarios : ['14:00'];
  const agora = new Date(), atual = new Date(base.atualizado_em);
  let prox = null;
  for (let i = 0; i < 8 && !prox; i++) { const dia = new Date(agora); dia.setDate(agora.getDate() + i); if (diaUtil(dia)) prox = horarios.map((h) => horaDe(h, dia)).find((x) => x > agora) || null; }
  const amanha = new Date(agora); amanha.setDate(agora.getDate() + 1);
  const nomeDia = (d) => d.toDateString() === agora.toDateString() ? 'hoje' : d.toDateString() === amanha.toDateString() ? 'amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  $('rkStatus').innerHTML = `<span>Atualização em dias úteis · <b>${horarios.map((h) => fmtHora(horaDe(h, agora))).join(' e ')}</b></span>
    <span>Última · <b>${fmtDia(atual)} às ${atual.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b></span>
    ${prox ? `<span>Próxima · <b>${nomeDia(prox)} às ${fmtHora(prox)}</b></span>` : ''}`;
  let ultimoSlot = null, atrasado = false;
  if (diaUtil(agora)) {
    ultimoSlot = horarios.map((h) => horaDe(h, agora)).reverse().find((s) => s.getTime() + 20 * 60000 < agora.getTime());
    atrasado = !!ultimoSlot && atual.getTime() < ultimoSlot.getTime() - 60 * 60000;
  }
  $('rkPendente').hidden = !atrasado;
  if (atrasado) $('rkPendente').textContent = `A atualização das ${fmtHora(ultimoSlot)} ainda não entrou. Os números podem estar desatualizados.`;
}

/* ---------- 01 · Meu desempenho ---------- */
function linhaReq(rot, valor, meta, txtValor, txtMeta, falta, txtFalta) {
  const pct = meta > 0 ? Math.min(100, (valor / meta) * 100) : 100;
  return `<div><div class="rk-linha"><span class="rk-rot">${rot}</span><span>${txtValor} de ${txtMeta} ${falta ? `<span class="muted">· faltam ${txtFalta}</span>` : `<span class="chip">Atingido</span>`}</span></div>
    <div class="rk-trilho ${falta ? '' : 'ok'}"><i style="width:${pct}%"></i></div></div>`;
}
function pontoLinha(rot, pts, teto, valor, ref) {
  return `<div><div class="rk-linha"><span class="rk-rot">${rot}</span><span><b>${p1(pts)}</b> de ${teto}</span></div>
    <div class="rk-trilho"><i style="width:${(pts / teto) * 100}%"></i></div><div class="meta" style="margin-top:6px">${valor} · ${ref}</div></div>`;
}
function renderDesempenho() {
  const m = meu(), f = m.falta, M = R.MINIMOS;
  const nFalta = [f.prod, f.fat, f.neg].filter(Boolean).length;
  const eleg = calc.lista.filter((c) => c.elegivel).length;
  const premio = m.elegivel && m.posEleg <= PREMIOS.length ? PREMIOS[m.posEleg - 1] : 0;
  $('sec_desempenho').innerHTML = `
  <section class="section">${kicker('01', 'Meu desempenho')}
    <div class="rk-quem"><span class="h2">${esc(m.nome)}</span><span class="muted">Liderança · ${esc(m.lider)}</span></div>
    <div class="card"><div class="rk-posicao"><div class="rk-num">${m.pos}º</div>
      <div><div class="h2">${p1(m.total)} pontos</div><p class="muted" style="margin:4px 0 8px">no ranking geral, entre ${calc.lista.length} comerciais</p>
      <p>${m.elegivel ? `<span class="chip solid">Elegível</span> ${m.posEleg}º entre os ${eleg} elegíveis${premio ? ` · premiação de <b>${reais(premio)}</b>` : ''}` : `<span class="chip ink">Não elegível</span> ${nFalta === 1 ? 'falta 1 critério' : `faltam ${nFalta} critérios`}`}</p></div></div></div>
  </section>
  <section class="section">${kicker('02', 'Elegibilidade')}
    <h2 class="h2" style="margin-top:8px">Critérios de elegibilidade</h2><p class="muted" style="margin:4px 0 16px">Os três precisam ser batidos no mesmo mês.</p>
    <div class="card"><div class="rk-req">
      ${linhaReq('Produtos diferentes', m.prod, M.prod, m.prod, M.prod, f.prod, plural(f.prod, 'produto', 'produtos'))}
      ${linhaReq('Faturamento estimado', m.fat, M.fat, reaisK(m.fat), reaisK(M.fat), f.fat, reaisK(f.fat))}
      ${linhaReq('Negócios fechados', m.neg, M.neg, m.neg, M.neg, f.neg, plural(f.neg, 'negócio', 'negócios'))}
    </div><button class="link-btn" style="margin-top:16px" data-ir="como|como-02">Entenda os critérios</button></div>
  </section>
  <section class="section">${kicker('03', 'Pontuação')}
    <h2 class="h2" style="margin-top:8px">Composição da pontuação</h2><p class="muted" style="margin:4px 0 16px">Cada critério comparado com o maior e o menor resultado do time.</p>
    <div class="card"><div class="rk-req">
      ${pontoLinha('Faturamento estimado', m.p.fat, R.PESOS.fat * 100, reais(m.fat), 'maior do time ' + reais(calc.mm.fat.max))}
      ${pontoLinha('Negócios fechados', m.p.neg, R.PESOS.neg * 100, plural(m.neg, 'negócio', 'negócios'), 'maior do time ' + nf0.format(calc.mm.neg.max))}
      ${pontoLinha('Reuniões realizadas', m.p.reun, R.PESOS.reun * 100, plural(m.reun, 'reunião', 'reuniões'), 'maior do time ' + nf0.format(calc.mm.reun.max))}
    </div><button class="link-btn" style="margin-top:16px" data-ir="como|como-05">Ver a minha conta, passo a passo</button></div>
  </section>`;
}

/* ---------- Próxima posição ---------- */
function renderProxima() {
  const m = meu();
  const acima = calc.ordenada.filter((c) => c.total > m.total + 1e-9);
  const box = $('sec_proxima');
  if (!acima.length) { box.innerHTML = `<section class="section">${kicker('01', 'Próxima posição')}<h2 class="h2" style="margin-top:8px">${papel === 'lider' ? `${esc(m.nome.split(' ')[0])} está em 1º lugar` : 'Você está em 1º lugar'}</h2><p class="muted" style="margin-top:4px">Ninguém está à frente. Veja no Ranking geral quem vem logo atrás.</p></section>`; return; }
  const sel = $('rkAlvo') ? $('rkAlvo').value : acima[acima.length - 1].nome;
  const alvoNome = acima.some((a) => a.nome === sel) ? sel : acima[acima.length - 1].nome;
  box.innerHTML = `
  <section class="section">${kicker('01', 'Próxima posição')}
    <h2 class="h2" style="margin-top:8px">Distância para a próxima posição</h2><p class="muted" style="margin:4px 0 8px">Escolha quem ultrapassar. A conta considera que os números dos outros não mudam.</p>
    <p class="muted" style="margin:0 0 16px">A pontuação é relativa: cada critério compara você com o maior resultado do time. Quando a meta exige passar quem lidera aquele critério, a régua muda e o valor necessário sobe bastante.</p>
    <div class="card"><div class="field" style="max-width:520px"><label for="rkAlvo">Ultrapassar</label><select class="input" id="rkAlvo">
      ${acima.map((a) => `<option value="${esc(a.nome)}" ${a.nome === alvoNome ? 'selected' : ''}>${a.pos}º ${esc(a.nome)} · ${p1(a.total)} pontos${a.elegivel ? '' : ' · não elegível'}</option>`).join('')}
    </select></div><div id="rkCaminhos"></div></div>
  </section>
  ${m.elegivel ? '' : `<section class="section"><div class="notice"><b>Importante.</b> Ultrapassar em pontos não garante premiação. Os três critérios de elegibilidade também precisam ser batidos.</div></section>`}`;
  const desenhar = () => {
    const a = calc.lista.find((c) => c.nome === $('rkAlvo').value);
    const v = { fat: R.quantoFalta(base.comerciais, eu, a.nome, 'fat'), neg: R.quantoFalta(base.comerciais, eu, a.nome, 'neg'), reun: R.quantoFalta(base.comerciais, eu, a.nome, 'reun') };
    // Leitura do resultado: normal, precisa passar o líder do critério, ou acima de 2x o maior do time (inviável)
    const NOME_CRIT = { fat: 'faturamento', neg: 'negócios fechados', reun: 'reuniões realizadas' };
    const NOME_CURTO = { fat: 'faturamento', neg: 'negócios', reun: 'reuniões' };
    const linha = (rot, crit, x, fmt, fmtTotal) => {
      if (x == null) return `<div class="rk-caminho"><span>${rot}</span><span class="muted">Não alcança só com este critério</span></div>`;
      const total = (meu()[crit] || 0) + x, max = calc.mm[crit].max;
      const nota = (t) => `<div class="meta" style="flex-basis:100%;margin-top:-6px">${t}</div>`;
      if (total > 2 * max) return `<div class="rk-caminho" style="flex-wrap:wrap"><span>${rot}</span><span class="muted">Não alcança na prática</span>${nota(`Só com ${NOME_CURTO[crit]}, seriam ${fmtTotal(total)} no mês, um número fora da realidade. Por isso não dá para chegar só com este critério. O caminho real é somar faturamento, negócios e reuniões. Teste essa combinação no <button class="link-btn" data-ir="simulador">Simulador de vendas</button>.`)}</div>`;
      if (total > max) {
        const lider = calc.lista.find((c) => c.nome !== eu && (c[crit] || 0) === max);
        const quem = lider ? `superar ${esc(lider.nome)}, que hoje tem o maior resultado do time em ${NOME_CRIT[crit]}` : `superar o maior resultado do time em ${NOME_CRIT[crit]}`;
        return `<div class="rk-caminho" style="flex-wrap:wrap"><span>${rot}</span><b>+${fmt(x)}</b>${nota(`Valor alto porque seria preciso ${quem}. Ao passar essa marca, a régua muda e a conta deixa de ser proporcional.`)}</div>`;
      }
      return `<div class="rk-caminho"><span>${rot}</span><b>+${fmt(x)}</b></div>`;
    };
    $('rkCaminhos').innerHTML = `<p class="muted" style="margin:16px 0 8px">Diferença hoje · <b>${p1(a.total - meu().total)} pontos</b>. Três caminhos possíveis:</p>
      ${linha('Só com faturamento', 'fat', v.fat, (x) => reaisK(Math.ceil(x / 1000) * 1000), (t) => reaisK(Math.ceil(t / 1000) * 1000))}
      ${linha('Só com negócios fechados', 'neg', v.neg, (x) => plural(x, 'negócio', 'negócios'), (t) => nf0.format(t))}
      ${linha('Só com reuniões realizadas', 'reun', v.reun, (x) => plural(x, 'reunião', 'reuniões'), (t) => nf0.format(t))}`;
  };
  $('rkAlvo').onchange = desenhar; desenhar();
}

/* ---------- Simulador de vendas ---------- */
// Valor com separador de milhar enquanto digita (ex.: 150.000 ou 1.250,50)
const fmtMil = (s) => { s = String(s || '').replace(/[^\d,]/g, ''); const [i, ...d] = s.split(','); const int = i.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return d.length ? int + ',' + d.join('').slice(0, 2) : int; };
const numMil = (s) => +String(s || '').replace(/\./g, '').replace(',', '.') || 0;
function mascarar(el) {
  const antes = el.value.slice(0, el.selectionStart).replace(/[^\d,]/g, '').length;
  el.value = fmtMil(el.value);
  let p = 0, n = 0; while (p < el.value.length && n < antes) { if (/[\d,]/.test(el.value[p])) n++; p++; }
  try { el.setSelectionRange(p, p); } catch (e) { }
}
function renderSimulador() {
  const opcoes = (sel) => R.TABELA.map((t) => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${t.nome}</option>`).join('');
  const reunV = $('rkReun') ? $('rkReun').value : '';
  const cons = R.TABELA.find((t) => t.id === 'consorcio');
  $('sec_simulador').innerHTML = `
  <section class="section">${kicker('01', 'Simulador de vendas')}
    <h2 class="h2" style="margin-top:8px">Simule novas vendas</h2><p class="muted" style="margin:4px 0 16px">Lance as vendas que ainda podem ser fechadas. Cada venda conta como 1 negócio.</p>
    <div class="card"><div id="rkVendas">${vendas.map((v, i) => {
      const t = R.TABELA.find((x) => x.id === v.prod);
      return `<div class="rk-venda" data-i="${i}"><div class="rk-venda-campos">
        <div class="field"><label>Produto</label><select class="input" data-c="prod">${opcoes(v.prod)}</select></div>
        <div class="field"><label>${esc(t.unidade)}</label><input class="input" type="text" inputmode="decimal" autocomplete="off" data-c="valor" value="${esc(fmtMil(v.valor))}" placeholder="0"></div>
        <button class="btn btn-ghost btn-sm" data-rem="${i}">Remover</button></div>
        <label class="rk-marcar"><input type="checkbox" data-c="novo" ${v.novo ? 'checked' : ''}> Ainda não vendi ${esc(t.nome)} este mês · conta como produto novo</label></div>`; }).join('')}</div>
      <button class="btn btn-secondary btn-sm" id="rkMais" style="margin-top:16px">Adicionar venda</button>
      <div class="field" style="margin-top:24px;max-width:280px"><label for="rkReun">Reuniões a mais</label><input class="input" id="rkReun" type="number" min="0" step="1" value="${esc(reunV)}" placeholder="0"></div>
    </div>
  </section>
  <section class="section">${kicker('02', 'Resultado')}<div class="card" id="rkResultado" style="margin-top:8px"></div>
    <p class="meta" style="margin-top:16px">O faturamento das vendas simuladas usa a tabela de faturamento estimado (consórcio · ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(cons.pct)}% do crédito). É uma estimativa. O oficial é calculado pelo sistema.</p></section>`;
  const sinc = () => $app.querySelectorAll('#rkVendas [data-i]').forEach((el) => {
    const i = +el.dataset.i; vendas[i].prod = el.querySelector('[data-c=prod]').value; vendas[i].valor = el.querySelector('[data-c=valor]').value; vendas[i].novo = el.querySelector('[data-c=novo]').checked;
  });
  const lv = $('rkVendas');
  lv.addEventListener('change', (e) => { sinc(); if (e.target.dataset.c === 'prod') renderSimulador(); else resultado(); });
  lv.addEventListener('input', (e) => { if (e.target.dataset.c === 'valor') mascarar(e.target); sinc(); resultado(); });
  lv.addEventListener('click', (e) => { const b = e.target.closest('[data-rem]'); if (!b) return; sinc(); vendas.splice(+b.dataset.rem, 1); if (!vendas.length) vendas.push({ prod: 'consorcio', valor: '', novo: false }); renderSimulador(); });
  $('rkMais').onclick = () => { sinc(); vendas.push({ prod: 'consorcio', valor: '', novo: false }); renderSimulador(); };
  $('rkReun').oninput = resultado;
  resultado();
}
function resultado() {
  const validas = vendas.filter((v) => numMil(v.valor) > 0);
  const fat = validas.reduce((s, v) => s + numMil(v.valor) * R.TABELA.find((t) => t.id === v.prod).pct / 100, 0);
  const novos = new Set(validas.filter((v) => v.novo).map((v) => v.prod)).size;
  const d = { fat, neg: validas.length, reun: Math.max(0, Math.floor(+$('rkReun').value || 0)), prod: novos };
  const box = $('rkResultado');
  if (!d.fat && !d.neg && !d.reun) { box.innerHTML = `<div class="h3">Resultado da simulação</div><p class="muted" style="margin-top:4px">Lance pelo menos uma venda ou reunião para ver o efeito.</p>`; return; }
  const antes = meu();
  const novo = semOcultos(R.calcular(R.comAjuste(base.comerciais, eu, d)));
  const depois = novo.lista.find((c) => c.nome === eu);
  const perdem = novo.lista.filter((c) => c.nome !== eu).map((c) => ({ c, dif: calc.lista.find((x) => x.nome === c.nome).total - c.total })).filter((x) => x.dif > 0.05).sort((a, b) => b.dif - a.dif).slice(0, 3);
  const passou = calc.lista.filter((c) => c.nome !== eu && c.total > antes.total + 1e-9 && novo.lista.find((x) => x.nome === c.nome).total < depois.total - 1e-9);
  const ef = depois.falta;
  const resta = [ef.prod && plural(ef.prod, 'produto', 'produtos'), ef.fat && reaisK(ef.fat) + ' de faturamento', ef.neg && plural(ef.neg, 'negócio', 'negócios')].filter(Boolean);
  box.innerHTML = `<div class="h3">Resultado da simulação</div>
    <div class="rk-antes-depois"><div><div class="rk-v">${antes.pos}º</div><div class="meta">hoje · ${p1(antes.total)} pontos</div></div><span class="muted">para</span>
    <div><div class="rk-v rk-novo">${depois.pos}º</div><div class="meta">com a simulação · ${p1(depois.total)} pontos</div></div></div>
    <ul class="list-plain rk-lista">
      <li>Faturamento estimado · <b>${reaisK(antes.fat)}</b> para <b>${reaisK(depois.fat)}</b> (+${reais(fat)})</li>
      ${novos ? `<li>Produtos diferentes · <b>${antes.prod}</b> para <b>${depois.prod}</b></li>` : ''}
      <li>${depois.elegivel ? `<span class="chip solid">Elegível</span> ficaria em <b>${depois.posEleg}º entre os ${novo.lista.filter((c) => c.elegivel).length} elegíveis</b>` : `<span class="chip ink">Não elegível</span> ainda faltaria ${resta.join(', ')}`}</li>
      ${passou.length ? `<li>Ultrapassaria · ${passou.map((c) => esc(c.nome)).join(', ')}</li>` : ''}
      ${perdem.length ? `<li>Perdem pontos porque o maior do time mudou · ${perdem.map((x) => `${esc(x.c.nome)} (−${p1(x.dif)})`).join(', ')}</li>` : ''}
    </ul>`;
}

/* ---------- Ranking geral ---------- */
function renderRanking() {
  const lideres = [...new Set(calc.lista.map((c) => c.lider).filter(Boolean))].sort();
  const sel = $('rkLider') ? $('rkLider').value : (papel === 'lider' && lideres.includes(euLider) ? euLider : '');
  $('sec_ranking').innerHTML = `<section class="section">${kicker('01', 'Ranking geral')}
    <h2 class="h2" style="margin-top:8px">Ranking de ${mesNome(base.mes)}</h2><p class="muted" style="margin:4px 0 16px">${papel === 'lider' ? 'A linha do painel selecionado fica destacada.' : 'Sua linha fica destacada.'}</p>
    <div class="field" style="max-width:280px;margin-bottom:16px"><label for="rkLider">Liderança</label><select class="input" id="rkLider"><option value="">Todas</option>${lideres.map((l) => `<option ${l === sel ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    <div class="table-wrap"><table><thead><tr><th>Pos.</th><th>Comercial</th><th>Situação</th><th class="num">Pontos</th><th class="num">Faturamento</th><th class="num">Negócios</th><th class="num">Reuniões</th><th class="num">Produtos</th></tr></thead><tbody>
    ${calc.ordenada.filter((c) => !sel || c.lider === sel).map((c) => `<tr class="${c.nome === eu ? 'rk-eu' : ''}"><td><b>${c.pos}º</b></td><td>${esc(c.nome)}</td>
      <td>${c.elegivel ? '<span class="chip solid">Elegível</span>' : '<span class="muted">Não elegível</span>'}</td><td class="num"><b>${p1(c.total)}</b></td><td class="num">${reais(c.fat)}</td><td class="num">${c.neg}</td><td class="num">${c.reun}</td><td class="num">${c.prod}</td></tr>`).join('')}
    </tbody></table></div></section>`;
  $('rkLider').onchange = renderRanking;
}

/* ---------- Como funciona (com os números do próprio comercial) ---------- */
function renderComo() {
  const m = meu(), M = R.MINIMOS, mm = calc.mm;
  const maiorDe = (k) => calc.lista.filter((c) => c[k] === mm[k].max).map((c) => c.nome.split(' ')[0]).join(', ');
  const zero = ['fat', 'neg', 'reun'].every((k) => mm[k].min === 0);
  const passoCard = (k, rot) => {
    const peso = R.PESOS[k] * 100, mn = mm[k].min, mx = mm[k].max, v = m[k];
    const razao = mx - mn > 0 ? (v - mn) / (mx - mn) : 0;
    const conta = mn === 0 ? `${nf0.format(v)} ÷ ${nf0.format(mx)} = ${nf3.format(razao)}` : `(${nf0.format(v)} − ${nf0.format(mn)}) ÷ (${nf0.format(mx)} − ${nf0.format(mn)}) = ${nf3.format(razao)}`;
    return `<div class="card soft"><div class="h3">${rot}</div>
      <div class="rk-passo">Passo 1</div><div>${conta}</div>
      <div class="rk-passo">Passo 2</div><div>× 100 = ${p1(razao * 100)}</div>
      <div class="rk-passo">Passo 3</div><div>× ${peso}% = <b class="rk-destaque">${p1(m.p[k])} pontos</b></div></div>`;
  };
  const vale = (k) => mm[k].max - mm[k].min > 0 ? (1 / (mm[k].max - mm[k].min)) * 100 * R.PESOS[k] : 0;
  const premios = PREMIOS.map((v, i) => `<div class="rk-premio ${i === 0 ? 'p1' : ''}"><span>${i + 1}º lugar</span><b>${reais(v)}</b></div>`);
  const tit = (t, s) => `<h2 class="h2" style="margin-top:8px">${t}</h2>${s ? `<p class="muted" style="margin:4px 0 16px">${s}</p>` : '<div style="height:16px"></div>'}`;
  $('sec_como').innerHTML = `
  <section class="section" id="como-01">${kicker('01', 'Premiação')}${tit('O que está em jogo todo mês', `Premiação mensal · ${PREMIOS.length} lugares premiados.`)}
    <div class="grid g2">${[premios.slice(0, 5), premios.slice(5)].map((c) => `<div class="card">${c.join('')}</div>`).join('')}</div>
    <div class="notice" style="margin-top:16px">Só recebe quem bate os 3 critérios. Se só duas pessoas baterem, só duas recebem.</div>
    <div class="card rk-escuro" style="margin-top:16px"><span class="kicker">Premiação trimestral</span><div class="h3" style="margin-top:8px">A cada trimestre, os ${VIAGENS} primeiros ganham uma viagem</div>
      <p style="margin-top:4px">O ranking trimestral é a soma da pontuação dos três rankings mensais · <b>mês 1 + mês 2 + mês 3 = trimestre</b>.</p></div>
    <p class="meta" style="margin-top:16px">Premiações sujeitas a revisão trimestral. O recebimento está condicionado à permanência no quadro da empresa no momento do pagamento.</p>
  </section>
  <section class="section" id="como-02">${kicker('02', 'Elegibilidade')}${tit('Primeiro passo: bater os 3 critérios', 'Os três no mesmo mês. Faltou um, o comercial aparece na pontuação, mas não recebe premiação.')}
    <div class="grid g3">
      <div class="card soft"><div class="rk-grande">${M.prod}</div><div class="h3">Produtos diferentes</div><p class="muted" style="margin-top:4px">Vender pelo menos ${M.prod} produtos distintos no mês.</p></div>
      <div class="card soft"><div class="rk-grande">${reaisK(M.fat)}</div><div class="h3">Faturamento estimado</div><p class="muted" style="margin-top:4px">Cada produto vira faturamento pela tabela de faturamento estimado.</p></div>
      <div class="card soft"><div class="rk-grande">${M.neg}</div><div class="h3">Negócios fechados</div><p class="muted" style="margin-top:4px">Cada venda concluída conta como um negócio.</p></div>
    </div>
  </section>
  <section class="section" id="como-03">${kicker('03', 'Pontuação')}${tit('Dinâmica de pontos', 'Cada critério vira uma nota de 0 a 100, comparando o comercial com o restante do time. A maior performance recebe 100, a menor recebe 0, e quem está no meio recebe uma nota proporcional. Depois, a nota de cada critério é multiplicada pelo peso dele.')}
    <div class="grid g3">
      <div class="card soft"><span class="kicker">Faturamento estimado</span><div class="rk-grande">${R.PESOS.fat * 100}%</div><p class="muted">vale até ${R.PESOS.fat * 100} pontos</p></div>
      <div class="card soft"><span class="kicker">Negócios fechados</span><div class="rk-grande">${R.PESOS.neg * 100}%</div><p class="muted">vale até ${R.PESOS.neg * 100} pontos</p></div>
      <div class="card soft"><span class="kicker">Reuniões realizadas</span><div class="rk-grande">${R.PESOS.reun * 100}%</div><p class="muted">vale até ${R.PESOS.reun * 100} pontos</p></div>
    </div>
    <div class="card rk-escuro" style="margin-top:16px">Pontuação geral = soma dos 3 critérios já com peso · <b>máximo de 100 pontos</b></div>
  </section>
  <section class="section" id="como-04">${kicker('04', 'Fórmula')}${tit('A fórmula oficial')}
    <div class="card rk-formula"><span class="rk-fracao"><span>seu valor − menor valor do time</span><span>maior valor do time − menor valor do time</span></span><span class="h3">× 100 × peso</span></div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card soft"><span class="kicker">Por que dá para simplificar</span><p style="margin-top:8px">Quase sempre tem alguém do time zerado no mês, então o menor valor é zero. Na prática, basta dividir pelo maior.</p></div>
      <div class="notice"><b>Atenção.</b> O maior do time considera <b>todos os comerciais ativos</b>, inclusive quem não está elegível.</div>
    </div>
  </section>
  <section class="section" id="como-05">${kicker('05', 'A conta')}${tit('A conta, passo a passo', `Com os números de ${esc(m.nome.split(' ')[0])} em ${mesNome(base.mes)}${zero ? '' : '. Este mês ninguém está zerado em algum critério, por isso a conta usa a fórmula completa'}.`)}
    <span class="kicker">Maior do time em cada critério</span>
    <div class="grid g3" style="margin:8px 0 24px">
      <div class="card"><span class="kicker">Faturamento</span><div class="rk-grande">${reais(mm.fat.max)}</div><p class="muted">${esc(maiorDe('fat'))}</p></div>
      <div class="card"><span class="kicker">Negócios</span><div class="rk-grande">${nf0.format(mm.neg.max)}</div><p class="muted">${esc(maiorDe('neg'))}</p></div>
      <div class="card"><span class="kicker">Reuniões</span><div class="rk-grande">${nf0.format(mm.reun.max)}</div><p class="muted">${esc(maiorDe('reun'))}</p></div>
    </div>
    <div class="grid g3">${passoCard('fat', 'Faturamento')}${passoCard('neg', 'Negócios')}${passoCard('reun', 'Reuniões')}</div>
    <div class="card rk-escuro rk-total" style="margin-top:16px"><span>Total · ${p1(m.p.fat)} + ${p1(m.p.neg)} + ${p1(m.p.reun)}</span><span class="h2">= ${p1(m.total)} pontos</span></div>
  </section>
  <section class="section" id="como-06">${kicker('06', 'Quanto vale')}${tit('Quanto vale cada coisa este mês', 'Esses valores mudam todo mês, porque dependem do maior do time.')}
    <div class="card">
      <div class="rk-caminho"><span>1 reunião<br><span class="meta">1 ÷ ${nf0.format(mm.reun.max - mm.reun.min)} × 100 × 30%</span></span><b>${p1(vale('reun'))} ${vale('reun') >= 2 ? 'pontos' : 'ponto'}</b></div>
      <div class="rk-caminho"><span>1 negócio<br><span class="meta">1 ÷ ${nf0.format(mm.neg.max - mm.neg.min)} × 100 × 30%</span></span><b>${p1(vale('neg'))} ${vale('neg') >= 2 ? 'pontos' : 'ponto'}</b></div>
      <div class="rk-caminho" style="border-bottom:0"><span>R$ 10.000 de faturamento<br><span class="meta">10.000 ÷ ${nf0.format(mm.fat.max - mm.fat.min)} × 100 × 40%</span></span><b>${p1(vale('fat') * 10000)} ${vale('fat') * 10000 >= 2 ? 'pontos' : 'ponto'}</b></div>
    </div>
  </section>
  <section class="section" id="como-07">${kicker('07', 'Estratégias')}${tit('Estratégias para subir no ranking')}
    ${[['Primeiro, entre na premiação', 'Sem os 3 critérios, pontuação não vira premiação.'],
      ['Saiba quanto vale cada coisa no mês', 'Compare o valor de uma reunião, um negócio e R$ 10 mil de faturamento antes de escolher onde focar.'],
      ['Procure a ação que resolve duas coisas', 'Os mesmos negócios que dão pontos também garantem a elegibilidade.'],
      ['Reunião depende só de você', 'É o critério que você controla mais diretamente.'],
      ['Virar o maior do time muda a régua para todos', 'Quando alguém passa a ter o maior resultado de um critério, todo o time passa a ser comparado com essa pessoa, e os pontos dos outros caem sem eles terem feito nada diferente.']]
      .map(([t, d], i) => `<div class="rk-estrategia"><span class="rk-n">${i + 1}</span><div><div class="h3">${t}</div><p class="muted" style="margin-top:4px">${d}</p></div></div>`).join('')}
    <p style="margin-top:24px">Use o <button class="link-btn" data-ir="simulador">Simulador de vendas</button> para testar cada caminho sem calculadora.</p>
  </section>`;
}
})();
