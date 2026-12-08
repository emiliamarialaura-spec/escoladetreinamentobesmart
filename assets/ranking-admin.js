/* =====================================================================
   ESCOLA BE SMART · Administração do Ranking dos comerciais
   Mesmas partes do admin do site do Ranking. O acesso é o da Escola:
   quem é admin aqui administra o Ranking, sem senha separada.
   ===================================================================== */
(function () {
'use strict';
const E = window.Escola, R = window.Ranking;
const { S, sb, esc, q, toast, confirmBox, errMsg, fmtDateTime } = E;
const MESES = { jan: 'janeiro', fev: 'fevereiro', mar: 'março', abr: 'abril', mai: 'maio', jun: 'junho', jul: 'julho', ago: 'agosto', set: 'setembro', out: 'outubro', nov: 'novembro', dez: 'dezembro' };
const mesNome = (m) => MESES[(m || '').toLowerCase().slice(0, 3)] || '';
const normal = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ok = (el, txt, bom) => { el.innerHTML = `<p class="${bom ? 'meta' : 'form-error'}" style="margin-top:8px">${esc(txt)}</p>`; };

async function carregar() {
  const [base, cfg, fonte, vinc, perfis] = await Promise.all([
    q(sb.from('ranking_base').select('*').eq('id', 1).maybeSingle()),
    q(sb.from('ranking_config').select('*').eq('id', 1).maybeSingle()),
    q(sb.from('ranking_fonte').select('*').eq('id', 1).maybeSingle()),
    q(sb.from('ranking_vinculos').select('*')),
    q(sb.from('profiles').select('id,full_name,email,role').order('full_name')),
  ]);
  return { base, cfg: cfg || { horarios: ['14:00'], minimos: {}, tabela: {}, ocultos: [] }, fonte: fonte || {}, vinc, perfis };
}

// Liga sozinho quem tem o nome igual na Escola e na base (só quando há uma única pessoa com aquele nome)
async function vincularPeloNome(base, vinc, perfis) {
  if (!base) return 0;
  const usados = new Set(vinc.map((v) => v.profile_id)), nomes = new Set(vinc.map((v) => normal(v.nome)));
  const alvos = [...new Set(base.comerciais.map((c) => c.lider).filter(Boolean))].map((n) => ({ nome: n, papel: 'lider' }))
    .concat(base.comerciais.map((c) => ({ nome: c.nome, papel: 'comercial' })));
  const novos = [];
  for (const a of alvos) {
    if (nomes.has(normal(a.nome))) continue;
    const achou = perfis.filter((p) => !usados.has(p.id) && normal(p.full_name) === normal(a.nome));
    if (achou.length === 1) { novos.push({ profile_id: achou[0].id, nome: a.nome, papel: a.papel }); usados.add(achou[0].id); nomes.add(normal(a.nome)); }
  }
  if (novos.length) await q(sb.from('ranking_vinculos').insert(novos));
  return novos.length;
}

E.on('/admin/ranking', async () => {
  const box = E.adminShell('Ranking dos comerciais', 'Administração · comercial');
  let D = await carregar();
  const auto = await vincularPeloNome(D.base, D.vinc, D.perfis).catch(() => 0);
  if (auto) { D = await carregar(); toast(`${auto} pessoa(s) vinculada(s) automaticamente pelo nome`, 4000); }
  R.configurar({ minimos: D.cfg.minimos, tabela: D.cfg.tabela });

  box.innerHTML = `
  <section class="card"><span class="kicker">Atualização</span><div class="h2" style="margin-top:8px">Planilha conectada</div>
    <p class="muted" style="margin:8px 0 16px">Nos horários de atualização, a Escola busca esta planilha sozinha. Para atualizar, substitua o conteúdo da mesma planilha no Google Sheets (Arquivo › Importar › Substituir planilha), sem trocar o link.</p>
    <div class="field"><label for="rkUrl">Link da planilha publicada</label><input class="input" id="rkUrl" type="url" placeholder="https://docs.google.com/spreadsheets/..." value="${esc(D.fonte.planilha_url || '')}"></div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn btn-secondary" id="rkSalvarUrl">Salvar link</button><button class="btn btn-primary" id="rkBuscar">Buscar agora</button></div>
    <div id="rkMsgUrl"></div>
    <p class="meta" style="margin-top:16px" id="rkUltima"></p>
    <p class="meta" id="rkBaseAtual"></p>
  </section>

  <section class="card" style="margin-top:24px"><span class="kicker">Plano B</span><div class="h2" style="margin-top:8px">Subir o arquivo</div>
    <p class="muted" style="margin:8px 0 16px">Use quando a planilha não estiver disponível. Suba a exportação do ranking do BI (.xlsx).</p>
    <input class="input" type="file" id="rkArquivo" accept=".xlsx,.xls,.csv">
    <div id="rkPrevia" style="margin-top:12px"></div>
    <button class="btn btn-primary" id="rkPublicar" style="margin-top:12px" hidden>Publicar base</button><div id="rkMsgBase"></div>
  </section>

  <section class="card" style="margin-top:24px"><span class="kicker">Pessoas</span><div class="h2" style="margin-top:8px">Acessos dos comerciais</div>
    <p class="muted" style="margin:8px 0 16px">Cada nome do ranking fica ligado ao usuário dele na Escola. Quem tem o nome igual nos dois é ligado sozinho. Quem ficou sem vínculo, escolha o usuário certo uma vez.</p>
    <div id="rkAcessos"></div><div id="rkMsgAcessos"></div>
  </section>

  <section class="card" style="margin-top:24px"><span class="kicker">Pessoas</span><div class="h2" style="margin-top:8px">Adicionar novo nome</div>
    <p class="muted" style="margin:8px 0 16px">Para quem ainda não aparece na base, como uma liderança nova.</p>
    <div class="grid g3"><div class="field"><label for="rkNovoNome">Nome e sobrenome</label><input class="input" id="rkNovoNome" placeholder="Igual ao nome no BI"></div>
      <div class="field"><label for="rkNovoTipo">Tipo</label><select class="input" id="rkNovoTipo"><option value="comercial">Comercial</option><option value="lider">Liderança</option></select></div>
      <div class="field"><label for="rkNovoUser">Usuário da Escola</label><select class="input" id="rkNovoUser"></select></div></div>
    <button class="btn btn-primary" id="rkCriar">Adicionar</button><div id="rkMsgNovo"></div>
  </section>

  <section class="card" style="margin-top:24px"><span class="kicker">Atualização</span><div class="h2" style="margin-top:8px">Horário de atualização</div>
    <p class="muted" style="margin:8px 0 16px">Dias úteis, horário de Brasília.</p>
    <div class="field" style="max-width:200px"><label for="rkHora">Horário</label><input class="input" id="rkHora" type="time" value="${esc((D.cfg.horarios || ['14:00'])[0] || '14:00')}"></div>
    <button class="btn btn-secondary" id="rkSalvarHora">Salvar horário</button><div id="rkMsgHora"></div>
  </section>

  <section class="card" style="margin-top:24px"><span class="kicker">Regras</span><div class="h2" style="margin-top:8px">Critérios de elegibilidade</div>
    <div class="grid g3" style="margin-top:16px">
      <div class="field"><label for="rkMProd">Produtos diferentes</label><input class="input" id="rkMProd" type="number" min="0" value="${R.MINIMOS.prod}"></div>
      <div class="field"><label for="rkMFat">Faturamento estimado (R$)</label><input class="input" id="rkMFat" type="number" min="0" value="${R.MINIMOS.fat}"></div>
      <div class="field"><label for="rkMNeg">Negócios fechados</label><input class="input" id="rkMNeg" type="number" min="0" value="${R.MINIMOS.neg}"></div></div>
    <div class="h3" style="margin-top:16px">Tabela de faturamento estimado</div>
    <div class="rk-pct" style="margin-top:12px">${R.TABELA.map((t) => `<label for="rkPct_${t.id}">${esc(t.nome)} <span class="muted">· % sobre ${esc(t.unidade.replace(' (R$)', '').toLowerCase())}</span></label><input class="input" id="rkPct_${t.id}" type="number" min="0" step="0.1" value="${t.pct}">`).join('')}</div>
    <button class="btn btn-secondary" id="rkSalvarRegras" style="margin-top:16px">Salvar regras</button><div id="rkMsgRegras"></div>
  </section>`;

  const $ = (id) => box.querySelector('#' + id);
  const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const pintarTopo = () => {
    const b = D.fonte.ultima_busca;
    $('rkUltima').textContent = b ? `Última busca · ${quando(b.em)} · ${b.msg}` : 'A planilha ainda não foi buscada.';
    $('rkBaseAtual').textContent = D.base ? `Base publicada · ${mesNome(D.base.mes)} ${D.base.ano || ''} · ${D.base.comerciais.length} comerciais · ${D.base.fonte === 'planilha' ? 'pela planilha' : 'por upload'} em ${quando(D.base.atualizado_em)}.` : 'Nenhuma base publicada ainda.';
  };
  const salvarCfg = (patch) => q(sb.from('ranking_config').upsert({ id: 1, ...patch, atualizado_em: new Date().toISOString() }));
  const recarregar = async () => { D = await carregar(); R.configurar({ minimos: D.cfg.minimos, tabela: D.cfg.tabela }); pintarTopo(); pintarAcessos(); pintarUsuarios(); };

  /* ---------- planilha ---------- */
  $('rkSalvarUrl').onclick = async () => {
    const url = $('rkUrl').value.trim();
    if (url && !/^https:\/\/docs\.google\.com\/spreadsheets\//.test(url)) return ok($('rkMsgUrl'), 'Use o link do Google Sheets.', false);
    try { await q(sb.from('ranking_fonte').upsert({ id: 1, planilha_url: url || null })); ok($('rkMsgUrl'), url ? 'Link salvo. Clique em Buscar agora para testar.' : 'Planilha desconectada. A base passa a ser só por upload.', true); }
    catch (e) { ok($('rkMsgUrl'), errMsg(e), false); }
  };
  $('rkBuscar').onclick = async () => {
    const b = $('rkBuscar'); b.disabled = true; ok($('rkMsgUrl'), 'Buscando a planilha...', true);
    try {
      const r = await fetch('/api/ranking/buscar', { method: 'POST', headers: { authorization: 'Bearer ' + S.session.access_token } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.erro || 'Não consegui buscar a planilha.');
      ok($('rkMsgUrl'), d.busca.msg, d.busca.ok); await recarregar();
    } catch (e) { ok($('rkMsgUrl'), e.message, false); }
    finally { b.disabled = false; }
  };

  /* ---------- plano B ---------- */
  let leitura = null;
  $('rkArquivo').onchange = async (e) => {
    const f = e.target.files[0]; leitura = null; $('rkPublicar').hidden = true; $('rkMsgBase').innerHTML = ''; $('rkPrevia').innerHTML = '';
    if (!f) return;
    try {
      const X = await E.loadXlsx();
      const wb = X.read(await f.arrayBuffer(), { type: 'array' });
      leitura = R.lerExportacao(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null }));
      const c = R.calcular(leitura.comerciais).lista;
      $('rkPrevia').innerHTML = `<div class="notice">Li <b>${leitura.comerciais.length} comerciais</b> de ${mesNome(leitura.mes) || 'mês não identificado'} ${esc(leitura.ano)}, com <b>${c.filter((x) => x.elegivel).length} elegíveis</b>.<br>` +
        (leitura.divergencias.length ? `<span class="form-error">${leitura.divergencias.length} pontuação(ões) não batem com o BI (${leitura.divergencias.map((d) => esc(d.nome)).join(', ')}). Confira a planilha antes de publicar.</span>` : 'Todas as pontuações batem com o BI.') + '</div>';
      $('rkPublicar').hidden = false;
    } catch (err) { $('rkPrevia').innerHTML = `<p class="form-error">${esc(err.message)}</p>`; }
  };
  $('rkPublicar').onclick = async () => {
    if (!leitura) return;
    try {
      const agora = new Date().toISOString();
      await q(sb.from('ranking_base').upsert({ id: 1, mes: leitura.mes, ano: leitura.ano, comerciais: leitura.comerciais, fonte: 'upload', atualizado_em: agora }));
      D = await carregar(); const n = await vincularPeloNome(D.base, D.vinc, D.perfis).catch(() => 0);
      ok($('rkMsgBase'), `Base publicada às ${new Date(agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.${n ? ` ${n} vínculo(s) automático(s).` : ''}`, true);
      $('rkPublicar').hidden = true; $('rkArquivo').value = ''; $('rkPrevia').innerHTML = ''; leitura = null; await recarregar();
    } catch (e) { ok($('rkMsgBase'), errMsg(e), false); }
  };

  /* ---------- acessos ---------- */
  const nomeUser = (p) => p ? `${p.full_name || 'Sem nome'}${p.email ? ' · ' + p.email : ''}` : '';
  const opcoesUser = (livres) => `<option value="">Escolher usuário da Escola</option>` + livres.map((p) => `<option value="${p.id}">${esc(nomeUser(p))}</option>`).join('');
  function pintarAcessos() {
    const ocultos = new Set(D.cfg.ocultos || []);
    const porNome = new Map(D.vinc.map((v) => [normal(v.nome), v]));
    const perfil = (id) => D.perfis.find((p) => p.id === id);
    const usados = new Set(D.vinc.map((v) => v.profile_id));
    const livres = D.perfis.filter((p) => !usados.has(p.id));
    const nomesBase = D.base ? D.base.comerciais : [];
    const lideres = [...new Set([...nomesBase.map((c) => c.lider).filter(Boolean), ...D.vinc.filter((v) => v.papel === 'lider').map((v) => v.nome)])].sort((a, b) => a.localeCompare(b));
    const comerciais = [...nomesBase.map((c) => ({ nome: c.nome, lider: c.lider })),
      ...D.vinc.filter((v) => v.papel === 'comercial' && !nomesBase.some((c) => normal(c.nome) === normal(v.nome))).map((v) => ({ nome: v.nome, lider: 'fora da base atual' }))]
      .sort((a, b) => a.nome.localeCompare(b.nome));
    const linha = (nome, sub, papelL) => {
      const v = porNome.get(normal(nome));
      const status = v ? `<span class="chip">Vinculado</span> ${esc(nomeUser(perfil(v.profile_id)))}` : '<span class="chip ink">Sem vínculo</span>';
      const acoes = v ? `<button class="btn btn-ghost btn-sm" data-desv="${esc(v.profile_id)}">Desvincular</button>`
        : `<select class="input" data-sel="${esc(nome)}">${opcoesUser(livres)}</select><button class="btn btn-secondary btn-sm" data-vinc="${esc(nome)}" data-papel="${papelL ? 'lider' : 'comercial'}">Vincular</button>`;
      const oc = papelL ? '' : `<button class="btn btn-ghost btn-sm" data-ocultar="1" data-nome="${esc(nome)}">Ocultar</button>`;
      return `<div class="rk-acesso"><div><b>${esc(nome)}</b><div class="meta">${esc(sub)} · ${status}</div></div><div class="acoes">${acoes}${oc}</div></div>`;
    };
    const semVinc = comerciais.filter((c) => !ocultos.has(c.nome) && !porNome.has(normal(c.nome))).length;
    const escondidos = [...ocultos].sort((a, b) => a.localeCompare(b));
    $('rkAcessos').innerHTML = (!nomesBase.length && !D.vinc.length) ? '<p class="muted">Publique uma base para ver a lista de comerciais.</p>' :
      `${semVinc ? `<div class="notice" style="margin-bottom:16px">${semVinc} comercial(is) sem vínculo. Enquanto não estiver vinculado, a pessoa não vê o Ranking.</div>` : ''}
      <span class="kicker">Lideranças · veem o ranking e o painel de qualquer comercial</span>
      ${lideres.map((n) => linha(n, 'Liderança', true)).join('') || '<p class="muted">Nenhuma liderança na base.</p>'}
      <div style="height:24px"></div><span class="kicker">Comerciais</span>
      ${comerciais.filter((c) => !ocultos.has(c.nome)).map((c) => linha(c.nome, c.lider || 'Sem liderança', false)).join('')}
      ${escondidos.length ? `<details style="margin-top:24px"><summary class="kicker" style="cursor:pointer">Ocultos · ${escondidos.length}</summary>
        <p class="muted" style="margin-top:8px">Não aparecem nas listas nem no Ranking geral. Continuam no cálculo dos pontos, igual ao BI.</p>
        ${escondidos.map((n) => `<div class="rk-acesso"><div><b>${esc(n)}</b></div><div class="acoes"><button class="btn btn-ghost btn-sm" data-ocultar="0" data-nome="${esc(n)}">Mostrar de novo</button></div></div>`).join('')}</details>` : ''}`;
  }
  function pintarUsuarios() {
    const usados = new Set(D.vinc.map((v) => v.profile_id));
    $('rkNovoUser').innerHTML = opcoesUser(D.perfis.filter((p) => !usados.has(p.id)));
  }
  $('rkAcessos').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.vinc) {
        const sel = [...box.querySelectorAll('[data-sel]')].find((s) => s.dataset.sel === b.dataset.vinc);
        if (!sel || !sel.value) return ok($('rkMsgAcessos'), 'Escolha o usuário da Escola antes de vincular.', false);
        b.disabled = true;
        await q(sb.from('ranking_vinculos').insert({ profile_id: sel.value, nome: b.dataset.vinc, papel: b.dataset.papel }));
        toast('Vinculado'); await recarregar();
      } else if (b.dataset.desv) {
        if (!(await confirmBox('Desvincular esta pessoa? Ela deixa de ver o Ranking até ser vinculada de novo.', 'Desvincular'))) return;
        await q(sb.from('ranking_vinculos').delete().eq('profile_id', b.dataset.desv));
        toast('Desvinculado'); await recarregar();
      } else if (b.dataset.ocultar) {
        const oc = new Set(D.cfg.ocultos || []);
        if (b.dataset.ocultar === '1') oc.add(b.dataset.nome); else oc.delete(b.dataset.nome);
        await salvarCfg({ ocultos: [...oc] }); await recarregar();
      }
      $('rkMsgAcessos').innerHTML = '';
    } catch (err) { ok($('rkMsgAcessos'), errMsg(err), false); b.disabled = false; }
  });
  $('rkCriar').onclick = async () => {
    const nome = $('rkNovoNome').value.trim().replace(/\s+/g, ' ');
    if (nome.split(' ').length < 2) return ok($('rkMsgNovo'), 'Digite nome e sobrenome.', false);
    if (!$('rkNovoUser').value) return ok($('rkMsgNovo'), 'Escolha o usuário da Escola.', false);
    try {
      await q(sb.from('ranking_vinculos').insert({ profile_id: $('rkNovoUser').value, nome, papel: $('rkNovoTipo').value }));
      $('rkNovoNome').value = ''; ok($('rkMsgNovo'), 'Adicionado.', true); await recarregar();
    } catch (e) { ok($('rkMsgNovo'), errMsg(e), false); }
  };

  /* ---------- horário e regras ---------- */
  $('rkSalvarHora').onclick = async () => {
    const h = $('rkHora').value;
    if (!/^\d{2}:\d{2}$/.test(h)) return ok($('rkMsgHora'), 'Escolha um horário.', false);
    try { await salvarCfg({ horarios: [h] }); ok($('rkMsgHora'), 'Horário salvo · ' + h, true); } catch (e) { ok($('rkMsgHora'), errMsg(e), false); }
  };
  $('rkSalvarRegras').onclick = async () => {
    const minimos = { prod: +$('rkMProd').value, fat: +$('rkMFat').value, neg: +$('rkMNeg').value };
    const tabela = Object.fromEntries(R.TABELA.map((t) => [t.id, +$('rkPct_' + t.id).value]));
    if (Object.values(minimos).concat(Object.values(tabela)).some((v) => !(v >= 0))) return ok($('rkMsgRegras'), 'Confira os números: nenhum pode ficar vazio ou negativo.', false);
    try { await salvarCfg({ minimos, tabela }); R.configurar({ minimos, tabela }); ok($('rkMsgRegras'), 'Regras salvas.', true); } catch (e) { ok($('rkMsgRegras'), errMsg(e), false); }
  };

  pintarTopo(); pintarAcessos(); pintarUsuarios();
}, { admin: true });
})();
