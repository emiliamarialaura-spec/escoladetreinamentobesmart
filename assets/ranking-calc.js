/* Motor de cálculo do Ranking de Comerciais Be Smart
   Regra oficial: pontos do critério = (valor - mínimo) / (máximo - mínimo) x 100 x peso,
   com mínimo e máximo de todos os comerciais ativos. */
(function (g) {
  const PESOS = { fat: 0.4, neg: 0.3, reun: 0.3 };
  // Metas e tabela padrão. O site substitui pelo que estiver salvo no admin (configurar()).
  const MINIMOS = { prod: 3, fat: 60000, neg: 10 };
  const CRITERIOS = ["fat", "neg", "reun"];

  // Coluna "Pontuação" da tabela auxiliar lida como percentual (a validar com a diretoria)
  const TABELA = [
    { id: "consorcio", nome: "Consórcio", unidade: "Crédito (R$)", pct: 4 },
    { id: "vida_ind", nome: "Vida Individual", unidade: "PA (R$)", pct: 50 },
    { id: "vida_grupo", nome: "Vida em grupo", unidade: "PA (R$)", pct: 35 },
    { id: "home_equity", nome: "Home Equity", unidade: "Crédito (R$)", pct: 4 },
    { id: "cred_imob", nome: "Crédito Imobiliário", unidade: "Crédito (R$)", pct: 1 },
    { id: "grandes_riscos", nome: "Grandes Riscos", unidade: "PA (R$)", pct: 20 },
    { id: "re", nome: "Ramos Elementares", unidade: "PA (R$)", pct: 10 },
    { id: "cambio", nome: "Câmbio", unidade: "Volume (R$)", pct: 1 },
    { id: "prev", nome: "Previdência", unidade: "Volume (R$)", pct: 0.5 },
    { id: "saude", nome: "Saúde", unidade: "Fatura mensal (R$)", pct: 200 },
  ];

  // Aplica metas e percentuais salvos no admin, mantendo os padrões para o que faltar
  function configurar(cfg) {
    if (!cfg) return;
    if (cfg.minimos) ["prod", "fat", "neg"].forEach((k) => { if (Number(cfg.minimos[k]) >= 0) MINIMOS[k] = Number(cfg.minimos[k]); });
    if (cfg.tabela) TABELA.forEach((t) => { if (cfg.tabela[t.id] != null && Number(cfg.tabela[t.id]) >= 0) t.pct = Number(cfg.tabela[t.id]); });
  }

  function pts(v, min, max) {
    return max === min ? 0 : ((v - min) / (max - min)) * 100;
  }

  function calcular(lista) {
    const mm = {};
    CRITERIOS.forEach((c) => {
      const vs = lista.map((x) => x[c] || 0);
      mm[c] = { min: Math.min(...vs), max: Math.max(...vs) };
    });
    const res = lista.map((x) => {
      const bruto = {}, p = {};
      CRITERIOS.forEach((c) => {
        bruto[c] = pts(x[c] || 0, mm[c].min, mm[c].max);
        p[c] = bruto[c] * PESOS[c];
      });
      const falta = {
        prod: Math.max(0, MINIMOS.prod - (x.prod || 0)),
        fat: Math.max(0, MINIMOS.fat - (x.fat || 0)),
        neg: Math.max(0, MINIMOS.neg - (x.neg || 0)),
      };
      return {
        ...x, bruto, p,
        total: p.fat + p.neg + p.reun,
        falta,
        elegivel: !falta.prod && !falta.fat && !falta.neg,
      };
    });
    const ord = [...res].sort((a, b) => b.total - a.total);
    const eleg = ord.filter((r) => r.elegivel);
    res.forEach((r) => {
      r.pos = 1 + ord.filter((o) => o.total > r.total + 1e-9).length;
      r.posEleg = r.elegivel ? 1 + eleg.filter((o) => o.total > r.total + 1e-9).length : null;
    });
    return { lista: res, mm, ordenada: [...res].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome)) };
  }

  function comAjuste(lista, nome, d) {
    return lista.map((x) =>
      x.nome === nome
        ? {
            ...x,
            neg: (x.neg || 0) + (d.neg || 0),
            fat: (x.fat || 0) + (d.fat || 0),
            reun: (x.reun || 0) + (d.reun || 0),
            prod: (x.prod || 0) + (d.prod || 0),
          }
        : x
    );
  }

  // Menor acréscimo em um critério para "eu" ficar estritamente acima de "alvo".
  // Recalcula o ranking inteiro a cada tentativa (a régua muda se eu virar o máximo).
  function quantoFalta(lista, eu, alvo, crit) {
    const passa = (d) => {
      const r = calcular(comAjuste(lista, eu, { [crit]: d })).lista;
      const a = r.find((x) => x.nome === eu), b = r.find((x) => x.nome === alvo);
      return a.total > b.total + 1e-9;
    };
    if (passa(0)) return 0;
    const step = crit === "fat" ? 100 : 1;
    let hi = step, n = 0;
    while (!passa(hi)) {
      hi *= 2;
      if (++n > 40) return null;
    }
    let lo = 0;
    while (hi - lo > step) {
      const mid = Math.floor((lo + hi) / 2 / step) * step;
      if (mid <= lo) break;
      if (passa(mid)) hi = mid; else lo = mid;
    }
    return hi;
  }

  // Leitura da exportação do BI (matriz de linhas, como sai do SheetJS)
  function normal(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  function num(v) {
    if (v == null || v === "") return 0;
    if (typeof v === "number") return v;
    let s = String(v).replace(/R\$/g, "").replace(/\s/g, "");
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 97.774 = noventa e sete mil
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }
  function lerExportacao(linhas) {
    const iCab = linhas.findIndex((l) => normal(l && l[0]) === "comercial");
    if (iCab < 0) throw new Error("Não encontrei a linha de cabeçalho que começa com \"Comercial\". Confira se é a exportação do ranking do BI.");
    const cab = linhas[iCab].map(normal);
    const col = (chave) => cab.indexOf(chave);
    const C = {
      nome: col("comercial"), lider: col("liderbs"), biTotal: col("pontuacaogeral"),
      neg: col("negociosfechados"), fat: col("fatestimadoconcluido"),
      reun: col("reunioesrealizadas"), prod: col("produtosvendidos"),
      ptsFat: col("pontosfatestimado"),
    };
    // Faturamento em texto ("########" ou "R$ 97.774", quando a planilha foi colada) perde precisão.
    // A coluna "Pontos Fat. Estimado" traz o mesmo valor dividido por 1.000, então é usada como reserva.
    const fatDe = (l) => {
      const bruto = l[C.fat];
      const reserva = C.ptsFat >= 0 && typeof l[C.ptsFat] === "number" ? l[C.ptsFat] * 1000 : null;
      if (typeof bruto === "number") return bruto;
      if (reserva != null) return reserva;
      return num(bruto);
    };
    const faltando = Object.entries(C).filter(([k, i]) => i < 0 && k !== "biTotal" && k !== "ptsFat").map(([k]) => k);
    if (faltando.length) throw new Error("Colunas não encontradas na planilha: " + faltando.join(", "));
    const comerciais = [];
    for (let i = iCab + 1; i < linhas.length; i++) {
      const l = linhas[i] || [];
      const nome = String(l[C.nome] == null ? "" : l[C.nome]).trim();
      if (!nome) continue;
      comerciais.push({
        nome, lider: String(l[C.lider] || "").trim(),
        neg: num(l[C.neg]), fat: fatDe(l), reun: num(l[C.reun]), prod: num(l[C.prod]),
        biTotal: C.biTotal >= 0 ? num(l[C.biTotal]) : null,
      });
    }
    if (!comerciais.length) throw new Error("A planilha não tem nenhum comercial abaixo do cabeçalho.");
    const filtro = linhas.slice(0, iCab).map((l) => (l || []).join(" ")).join(" ");
    const mes = (filtro.match(/mes_abreviado\s+é\s+(\w+)/i) || [])[1] || "";
    const ano = (filtro.match(/ano\s+é\s+(\d{4})/i) || [])[1] || "";
    const calc = calcular(comerciais).lista;
    const divergencias = calc
      .filter((c) => c.biTotal != null && Math.abs(c.total - c.biTotal) > 0.05)
      .map((c) => ({ nome: c.nome, bi: c.biTotal, simulador: c.total }));
    return { mes, ano, comerciais, divergencias };
  }

  g.Ranking = { PESOS, MINIMOS, CRITERIOS, TABELA, configurar, calcular, comAjuste, quantoFalta, lerExportacao };
})(typeof window !== "undefined" ? window : globalThis);
