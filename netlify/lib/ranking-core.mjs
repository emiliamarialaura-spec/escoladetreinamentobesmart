// Busca a planilha do ranking, lê a exportação do BI e publica a base no Supabase.
// Usado pela atualização automática (ranking-agendado) e pelo botão "Buscar agora" (ranking-buscar).

const URL_SB = process.env.SUPABASE_URL || "https://sbcarrqtdssfedpgvhmh.supabase.co";
const CHAVE = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export function configurado() { return !!CHAVE; }

export async function sb(caminho, opcoes = {}) {
  const r = await fetch(URL_SB + "/rest/v1/" + caminho, {
    ...opcoes,
    headers: { apikey: CHAVE, "content-type": "application/json", prefer: "return=representation", ...(opcoes.headers || {}) },
  });
  const t = await r.text();
  if (!r.ok) throw new Error("Supabase " + r.status + ": " + t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}

export async function usuarioDoToken(token) {
  const r = await fetch(URL_SB + "/auth/v1/user", { headers: { apikey: CHAVE, authorization: "Bearer " + token } });
  if (!r.ok) return null;
  return r.json();
}

/* ---------- leitura da exportação (mesma regra do site do ranking) ---------- */
export function normal(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function num(v) {
  if (v == null || v === "") return 0;
  if (typeof v === "number") return v;
  let s = String(v).replace(/R\$/g, "").replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}
export function lerExportacao(linhas) {
  const iCab = linhas.findIndex((l) => normal(l && l[0]) === "comercial");
  if (iCab < 0) throw new Error('Não encontrei a linha de cabeçalho que começa com "Comercial". Confira se é a exportação do ranking do BI.');
  const cab = linhas[iCab].map(normal);
  const col = (k) => cab.indexOf(k);
  const C = { nome: col("comercial"), lider: col("liderbs"), biTotal: col("pontuacaogeral"), neg: col("negociosfechados"),
    fat: col("fatestimadoconcluido"), reun: col("reunioesrealizadas"), prod: col("produtosvendidos"), ptsFat: col("pontosfatestimado") };
  const faltando = Object.entries(C).filter(([k, i]) => i < 0 && k !== "biTotal" && k !== "ptsFat").map(([k]) => k);
  if (faltando.length) throw new Error("Colunas não encontradas na planilha: " + faltando.join(", "));
  const fatDe = (l) => {
    const bruto = l[C.fat];
    if (typeof bruto === "number") return bruto;
    const txt = String(bruto == null ? "" : bruto);
    if (C.ptsFat >= 0 && (/#/.test(txt) || txt === "")) { const p = num(l[C.ptsFat]); if (p) return p * 1000; }
    return num(bruto);
  };
  const comerciais = [];
  for (let i = iCab + 1; i < linhas.length; i++) {
    const l = linhas[i] || [];
    const nome = String(l[C.nome] == null ? "" : l[C.nome]).trim();
    if (!nome) continue;
    comerciais.push({ nome, lider: String(l[C.lider] || "").trim(), neg: num(l[C.neg]), fat: fatDe(l), reun: num(l[C.reun]), prod: num(l[C.prod]),
      biTotal: C.biTotal >= 0 ? num(l[C.biTotal]) : null });
  }
  if (!comerciais.length) throw new Error("A planilha não tem nenhum comercial abaixo do cabeçalho.");
  const filtro = linhas.slice(0, iCab).map((l) => (l || []).join(" ")).join(" ");
  const mes = (filtro.match(/mes_abreviado\s+é\s+(\w+)/i) || [])[1] || "";
  const ano = (filtro.match(/ano\s+é\s+(\d{4})/i) || [])[1] || "";
  return { mes, ano, comerciais };
}

/* ---------- planilha ---------- */
export function linkCsv(url) {
  let u;
  try { u = new URL(String(url).trim()); } catch (e) { throw new Error("O link da planilha não é válido."); }
  if (!/docs\.google\.com$/.test(u.hostname)) throw new Error("Use um link do Google Sheets.");
  const gid = u.searchParams.get("gid") || (u.hash.match(/gid=(\d+)/) || [])[1];
  if (/\/spreadsheets\/d\/e\//.test(u.pathname)) {
    const base = u.pathname.replace(/\/pubhtml.*$/, "/pub").replace(/\/pub.*$/, "/pub");
    return `https://docs.google.com${base}?output=csv${gid ? "&gid=" + gid : ""}&single=true`;
  }
  const id = (u.pathname.match(/\/spreadsheets\/d\/([^/]+)/) || [])[1];
  if (!id) throw new Error("Não reconheci o link da planilha.");
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? "&gid=" + gid : ""}`;
}
function lerCsv(txt) {
  const linhas = []; let l = [], c = "", aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (aspas) {
      if (ch === '"') { if (txt[i + 1] === '"') { c += '"'; i++; } else aspas = false; }
      else c += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === ",") { l.push(c); c = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && txt[i + 1] === "\n") i++; l.push(c); linhas.push(l); l = []; c = ""; }
    else c += ch;
  }
  if (c !== "" || l.length) { l.push(c); linhas.push(l); }
  return linhas.map((x) => x.map((v) => (v === "" ? null : v)));
}
export async function baixarPlanilha(url) {
  const r = await fetch(linkCsv(url), { redirect: "follow" });
  if (!r.ok) throw new Error("A planilha não abriu (" + r.status + "). Confira se ela está publicada na web.");
  const txt = await r.text();
  if (/^\s*<!DOCTYPE|<html/i.test(txt)) throw new Error("A planilha pediu login. Publique na web (Arquivo › Compartilhar › Publicar na web).");
  return lerExportacao(lerCsv(txt));
}

/* ---------- vínculo automático pelo nome ---------- */
export async function vincularAutomatico(base) {
  const [perfis, vinc] = await Promise.all([sb("profiles?select=id,full_name"), sb("ranking_vinculos?select=profile_id,nome")]);
  const usados = new Set(vinc.map((v) => v.profile_id)), nomesUsados = new Set(vinc.map((v) => normal(v.nome)));
  const comerciais = base.comerciais.map((c) => ({ nome: c.nome, papel: "comercial" }));
  const lideres = [...new Set(base.comerciais.map((c) => c.lider).filter(Boolean))].map((n) => ({ nome: n, papel: "lider" }));
  const novos = [];
  for (const alvo of [...lideres, ...comerciais]) {
    if (nomesUsados.has(normal(alvo.nome))) continue;
    const achou = perfis.filter((p) => !usados.has(p.id) && normal(p.full_name) === normal(alvo.nome));
    if (achou.length === 1) { novos.push({ profile_id: achou[0].id, nome: alvo.nome, papel: alvo.papel }); usados.add(achou[0].id); nomesUsados.add(normal(alvo.nome)); }
  }
  if (novos.length) await sb("ranking_vinculos", { method: "POST", body: JSON.stringify(novos) });
  return novos.length;
}

/* ---------- busca completa ---------- */
export async function buscarEPublicar() {
  const [fonte] = await sb("ranking_fonte?id=eq.1&select=planilha_url");
  const agora = new Date().toISOString();
  let busca;
  try {
    if (!fonte || !fonte.planilha_url) throw new Error("Nenhuma planilha conectada.");
    const lido = await baixarPlanilha(fonte.planilha_url);
    await sb("ranking_base?on_conflict=id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id: 1, mes: lido.mes, ano: lido.ano, comerciais: lido.comerciais, fonte: "planilha", atualizado_em: agora }) });
    const n = await vincularAutomatico(lido).catch(() => 0);
    busca = { em: agora, ok: true, msg: `Base publicada com ${lido.comerciais.length} comerciais${n ? ` · ${n} vínculo(s) automático(s)` : ""}.` };
  } catch (e) {
    busca = { em: agora, ok: false, msg: e.message };
  }
  await sb("ranking_fonte?id=eq.1", { method: "PATCH", headers: { prefer: "return=minimal" }, body: JSON.stringify({ ultima_busca: busca }) });
  return busca;
}

/* ---------- horário (dias úteis, horário de Brasília) ---------- */
function agoraBrasilia() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute, semana: p.weekday };
}
export async function precisaAtualizar() {
  const [[cfg], base] = await Promise.all([sb("ranking_config?id=eq.1&select=horarios"), sb("ranking_base?id=eq.1&select=atualizado_em")]);
  const b = agoraBrasilia();
  if (b.semana === "Sat" || b.semana === "Sun") return false;
  const slots = ((cfg && cfg.horarios) || ["14:00"]).map((h) => { const [hh, mm] = h.split(":").map(Number); return hh * 60 + (mm || 0); }).filter((m) => m <= b.min);
  if (!slots.length) return false;
  const ultimoSlot = Math.max(...slots);
  const inicioSlot = new Date(`${b.dia}T${String(Math.floor(ultimoSlot / 60)).padStart(2, "0")}:${String(ultimoSlot % 60).padStart(2, "0")}:00-03:00`);
  const atual = base && base[0] ? new Date(base[0].atualizado_em) : new Date(0);
  return atual < inicioSlot;
}
