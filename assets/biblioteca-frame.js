/* Roda dentro do capítulo da Biblioteca (iframe isolado, sem acesso à conta).
   Conversa com a página principal só por mensagens. */
(function () {
  var parentWin = window.parent;
  var post = function (m) { parentWin.postMessage(m, '*'); };
  var CAP = { cap1: 'visao-be-smart', cap2: 'bitrix', cap3: 'seguro-de-vida', cap12: 'ramos-elementares', cap4: 'consorcio', cap14: 'financiamento',
    cap5: 'comercial', cap13: 'ranking-de-comerciais', cap6: 'botmaker', cap7: 'hubsmart', cap8: 'whatsapp-e-canais', cap9: 'ferramentas-e-acessos', cap10: 'playbooks-por-situacao', cap11: 'governanca' };

  // altura automática
  var sendH = function () { post({ type: 'height', h: document.documentElement.scrollHeight }); };
  if (window.ResizeObserver) new ResizeObserver(sendH).observe(document.body);
  window.addEventListener('load', sendH); setTimeout(sendH, 300); setTimeout(sendH, 1500);

  // marca d'água discreta com o nome de quem está lendo
  var wm = document.body.getAttribute('data-wm');
  if (wm) {
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='460' height='220'><text x='20' y='120' fill='%236B6B72' fill-opacity='0.10' font-family='Arial' font-size='14' transform='rotate(-20 230 110)'>" + wm.replace(/[<>&'"#]/g, '') + "</text></svg>";
    var d = document.createElement('div');
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;z-index:50;background-image:url("data:image/svg+xml;utf8,' + svg + '")';
    document.body.style.position = 'relative'; document.body.appendChild(d);
  }

  // abas (ex.: Seguro de Vida / MAG)
  function showTab(id) {
    document.querySelectorAll('.tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === id ? 'true' : 'false'); });
    document.querySelectorAll('.tab-panel').forEach(function (p) { p.hidden = (p.id !== id); });
    sendH();
  }
  function scrollToEl(el) {
    var p = el.closest && el.closest('.tab-panel'); if (p && p.hidden) showTab(p.id);
    setTimeout(function () { post({ type: 'scroll', y: el.getBoundingClientRect().top + window.scrollY }); }, 30);
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tab],[data-tab-open]');
    if (t) { e.preventDefault(); showTab(t.getAttribute('data-tab') || t.getAttribute('data-tab-open')); return; }
    var a = e.target.closest('a[href^="#"], a[data-target]');
    if (a) {
      e.preventDefault();
      var target = a.getAttribute('data-target') || a.getAttribute('href').slice(1);
      if (CAP[target]) { post({ type: 'nav', slug: CAP[target] }); return; }
      var el = document.getElementById(target); if (el) scrollToEl(el);
    }
  });

  // checklist salvo na conta do colaborador
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.chk input[type=checkbox]'));
  if (boxes.length) {
    var KEY = 'mag-checklist', state = {};
    var out = document.getElementById('chkCount');
    var paint = function () { var n = 0; boxes.forEach(function (b, i) { b.checked = !!state[i]; b.closest('li').classList.toggle('done', b.checked); if (b.checked) n++; }); if (out) out.textContent = n + ' de ' + boxes.length + ' itens marcados'; };
    boxes.forEach(function (b, i) { b.addEventListener('change', function () { state[i] = b.checked ? 1 : 0; paint(); post({ type: 'chk-save', key: KEY, data: state }); }); });
    var clr = document.getElementById('chkClear');
    if (clr) clr.addEventListener('click', function () { state = {}; paint(); post({ type: 'chk-save', key: KEY, data: state }); });
    window.addEventListener('message', function (e) { if (e.source === parentWin && e.data && e.data.type === 'chk-state' && e.data.key === KEY) { state = e.data.data || {}; paint(); } });
    post({ type: 'chk-load', key: KEY }); paint();
  }

  // slides do Ranking
  var data = document.getElementById('rkData');
  var main = document.getElementById('rkMain');
  if (data && main) {
    var dd = JSON.parse(data.textContent), cur = document.getElementById('rkCur'), box = document.getElementById('rkThumbs'), i = 0;
    var show = function (n) { i = (n + dd.full.length) % dd.full.length; main.src = 'data:image/webp;base64,' + dd.full[i]; main.alt = 'Slide ' + (i + 1) + ' de ' + dd.full.length; if (cur) cur.textContent = i + 1; box.querySelectorAll('button').forEach(function (b, k) { b.classList.toggle('on', k === i); }); };
    dd.thumb.forEach(function (t, k) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Ir para o slide ' + (k + 1)); b.innerHTML = '<img alt="" src="data:image/webp;base64,' + t + '">'; b.addEventListener('click', function () { show(k); }); box.appendChild(b); });
    document.getElementById('rkPrev').addEventListener('click', function () { show(i - 1); });
    document.getElementById('rkNext').addEventListener('click', function () { show(i + 1); });
    var v = document.getElementById('rkViewer'); if (v) v.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); });
    show(0);
  }
  // downloads (o arquivo fica protegido no servidor; a página principal gera o link temporário)
  document.querySelectorAll('.dlbtn').forEach(function (b) {
    b.hidden = false;
    b.addEventListener('click', function () { post({ type: 'download', file: b.getAttribute('data-file') }); });
  });
  document.addEventListener('contextmenu', function (e) { if (e.target.tagName === 'IMG') e.preventDefault(); });
})();
