(() => {
  const D = window.DASHBOARD_DATA;
  if (!D) {
    document.body.innerHTML = "<p style='padding:24px'>Erro: data/dashboard_data.js não encontrado.</p>";
    return;
  }

  const MODELS = ["SARIMA", "POLY2", "LINEAR", "POLY3", "NAIVE"];
  const COLORS = {
    REAL: "#e2e8f0",
    SARIMA: "#38bdf8",
    POLY2: "#22c55e",
    LINEAR: "#f59e0b",
    POLY3: "#a855f7",
    NAIVE: "#94a3b8",
  };

  let currentTab = "overview";
  let currentCite = "abnt";
  let sortCol = "mape";
  let sortAsc = true;

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    setTimeout(() => t.classList.add("hidden"), 2400);
  }

  function fmtNum(v, dec = 2) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function fmtMWh(v) {
    if (v === null || v === undefined) return "—";
    return `${(Number(v) / 1e6).toFixed(2)} TWh`;
  }

  function plotlyLayout(extra = {}) {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    return {
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: { family: "Inter, sans-serif", color: isLight ? "#0f172a" : "#e2e8f0", size: 12 },
      margin: { t: 24, r: 18, b: 42, l: 58 },
      xaxis: { gridcolor: isLight ? "#e2e8f0" : "#1e293b" },
      yaxis: { gridcolor: isLight ? "#e2e8f0" : "#1e293b" },
      legend: { orientation: "h", y: -0.2 },
      ...extra,
    };
  }

  function exportCSV(filename, headers, rows) {
    const sep = ";";
    const lines = [headers.join(sep)];
    for (const r of rows) {
      lines.push(r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(sep));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // Tabs & URL state
  function setTab(tabName, updateUrl = true) {
    const valid = ["overview", "explorer", "accuracy", "compare", "simulator", "about"];
    if (!valid.includes(tabName)) tabName = "overview";
    currentTab = tabName;

    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabName}`);
    });

    if (updateUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tabName);
      window.history.replaceState({}, "", url.toString());
    }
    renderCurrentTab();
  }

  function renderCurrentTab() {
    if (currentTab === "overview") renderOverview();
    else if (currentTab === "explorer") renderExplorer();
    else if (currentTab === "accuracy") renderAccuracy();
    else if (currentTab === "compare") renderCompare();
    else if (currentTab === "simulator") renderSimulator();
    else if (currentTab === "about") renderAbout();
  }

  // Populate region selects
  function populateSelects() {
    const regions = Object.keys(D.regioes || {});
    for (const id of ["exp-region", "acc-region", "sim-region"]) {
      const sel = $(id);
      sel.innerHTML = regions.map((r) => `<option value="${r}">${r}</option>`).join("");
    }
  }

  // TAB 1: OVERVIEW
  function renderOverview() {
    const sar = D.artigo_brasil.metricas.SARIMA.h1;
    const pos = D.pos_2024;
    const posMape = pos ? pos.janela_rolante_pos_2024.metricas.SARIMA.h1.mape : null;

    $("overview-kpis").innerHTML = `
      <div class="kpi-card"><div class="kpi-label">Melhor Modelo (h=1)</div><div class="kpi-value">SARIMA</div><div class="kpi-sub">Ordem (1,1,1)(2,1,1,12)</div></div>
      <div class="kpi-card"><div class="kpi-label">MAPE Brasil (h=1)</div><div class="kpi-value">${fmtNum(sar.mape)}%</div><div class="kpi-sub">R² = ${fmtNum(sar.r2)} | Direção Artigo = ${fmtNum(sar.direcao_artigo_pct)}%</div></div>
      <div class="kpi-card"><div class="kpi-label">Regiões / Sistemas</div><div class="kpi-value">${Object.keys(D.regioes).length}</div><div class="kpi-sub">150 janelas rolantes (out/11–abr/24)</div></div>
      <div class="kpi-card"><div class="kpi-label">Pós-2024 EPE (h=1)</div><div class="kpi-value">${posMape !== null ? fmtNum(posMape) + "%" : "—"}</div><div class="kpi-sub">${pos ? pos.n_meses_pos_2024 + " meses reais (" + pos.periodo_inicio.slice(0, 7) + ".." + pos.periodo_fim.slice(0, 7) + ")" : "Sem dados pós-2024"}</div></div>
    `;

    const traces = [
      {
        x: D.serie_historica.datas_iso,
        y: D.serie_historica.total_brasil,
        name: "Base Artigo (2004–abr/24)",
        mode: "lines",
        line: { color: "#38bdf8", width: 2 },
      },
    ];
    if (pos) {
      traces.push({
        x: pos.previsao_pura_sem_retreino.series.datas_iso,
        y: pos.previsao_pura_sem_retreino.series.real,
        name: "Real EPE Pós-2024",
        mode: "lines+markers",
        line: { color: "#22c55e", width: 2.5 },
        marker: { size: 4 },
      });
    }
    Plotly.newPlot("chart-overview-series", traces, plotlyLayout({ yaxis: { title: "Consumo (MWh)" } }), { responsive: true });

    const horizons = ["h1", "h2", "h3", "h4", "h5"];
    const mapeTraces = ["SARIMA", "POLY2", "LINEAR", "POLY3"].map((m) => ({
      x: horizons.map((h) => h.toUpperCase()),
      y: horizons.map((h) => D.artigo_brasil.metricas[m][h].mape),
      name: m,
      type: "bar",
      marker: { color: COLORS[m] },
    }));
    Plotly.newPlot("chart-overview-mape", mapeTraces, plotlyLayout({ barmode: "group", yaxis: { title: "MAPE (%)" } }), { responsive: true });

    renderRankingTable();
  }

  function getRankingRows() {
    const h = $("ranking-horizon").value;
    const q = $("ranking-search").value.trim().toLowerCase();
    const rows = [];
    for (const [reg, obj] of Object.entries(D.regioes)) {
      for (const m of MODELS) {
        const met = obj.metricas[m]?.[h];
        if (!met) continue;
        if (q && !reg.toLowerCase().includes(q) && !m.toLowerCase().includes(q)) continue;
        rows.push({
          regiao: reg,
          modelo: m,
          mape: met.mape,
          rmse: met.rmse,
          r2: met.r2,
          vies_pct: met.vies_pct,
          dir_padrao: met.direcao_padrao.acuracia_pct,
        });
      }
    }
    rows.sort((a, b) => {
      const va = a[sortCol], vb = b[sortCol];
      if (typeof va === "string") return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortAsc ? va - vb : vb - va;
    });
    return rows;
  }

  function renderRankingTable() {
    const rows = getRankingRows();
    $("ranking-tbody").innerHTML = rows
      .map(
        (r) => `<tr>
          <td>${r.regiao}</td>
          <td><strong>${r.modelo}</strong></td>
          <td>${fmtNum(r.mape)}%</td>
          <td>${fmtNum(r.rmse, 0)}</td>
          <td>${fmtNum(r.r2)}</td>
          <td>${fmtNum(r.vies_pct, 3)}%</td>
          <td>${fmtNum(r.dir_padrao)}%</td>
        </tr>`
      )
      .join("");
  }

  // TAB 2: EXPLORER
  function renderExplorer() {
    const reg = $("exp-region").value || "TOTAL BRASIL";
    const h = $("exp-horizon").value || "h1";
    const mod = $("exp-model").value || "SARIMA";
    const obj = D.regioes[reg];
    const met = obj.metricas[mod][h];

    $("explorer-kpis").innerHTML = `
      <div class="kpi-card"><div class="kpi-label">MAPE (${mod}, ${h})</div><div class="kpi-value">${fmtNum(met.mape)}%</div><div class="kpi-sub">${reg}</div></div>
      <div class="kpi-card"><div class="kpi-label">RMSE</div><div class="kpi-value">${fmtMWh(met.rmse)}</div><div class="kpi-sub">MAE: ${fmtMWh(met.mae)}</div></div>
      <div class="kpi-card"><div class="kpi-label">R²</div><div class="kpi-value">${fmtNum(met.r2)}</div><div class="kpi-sub">Viés: ${fmtNum(met.vies_pct, 3)}%</div></div>
      <div class="kpi-card"><div class="kpi-label">Direção Padrão</div><div class="kpi-value">${fmtNum(met.direcao_padrao.acuracia_pct)}%</div><div class="kpi-sub">Bal.: ${fmtNum(met.direcao_padrao.acuracia_balanceada_pct)}%</div></div>
    `;

    const s = obj.series;
    const predKey = `${mod}_${h}`;
    Plotly.newPlot(
      "chart-explorer-series",
      [
        { x: s.datas_iso, y: s.real, name: "Real (EPE)", line: { color: "#e2e8f0", width: 2 } },
        { x: s.datas_iso, y: s[predKey], name: `${mod} (${h})`, line: { color: COLORS[mod], width: 2 } },
      ],
      plotlyLayout({ yaxis: { title: "Consumo (MWh)" } }),
      { responsive: true }
    );

    const resPct = s.real.map((v, i) => ((s[predKey][i] - v) / v) * 100);
    Plotly.newPlot(
      "chart-explorer-residuals",
      [{ x: s.datas_iso, y: resPct, type: "bar", name: "Erro % (Prev - Real)", marker: { color: COLORS[mod] } }],
      plotlyLayout({ yaxis: { title: "Erro (%)" } }),
      { responsive: true }
    );
  }

  // TAB 3: ACCURACY
  function renderAccuracy() {
    const reg = $("acc-region").value || "TOTAL BRASIL";
    const h = $("acc-horizon").value || "h1";
    const mod = $("acc-model").value || "SARIMA";
    const obj = D.regioes[reg];
    const dirObj = obj.metricas[mod][h].direcao_padrao;
    const cm = dirObj.matriz_confusao; // [[TN, FP], [FN, TP]]

    Plotly.newPlot(
      "chart-confusion",
      [
        {
          z: cm,
          x: ["Prev: Queda", "Prev: Alta"],
          y: ["Real: Queda", "Real: Alta"],
          type: "heatmap",
          colorscale: "Blues",
          text: cm.map((row) => row.map((v) => String(v))),
          texttemplate: "%{text}",
          showscale: false,
        },
      ],
      plotlyLayout({ margin: { t: 24, r: 24, b: 50, l: 90 } }),
      { responsive: true }
    );

    const mods = ["SARIMA", "POLY2", "LINEAR", "POLY3"];
    Plotly.newPlot(
      "chart-direction-compare",
      [
        {
          x: mods,
          y: mods.map((m) => obj.metricas[m][h].direcao_artigo_pct),
          name: "Direção Artigo (V8)",
          type: "bar",
          marker: { color: "#38bdf8" },
        },
        {
          x: mods,
          y: mods.map((m) => obj.metricas[m][h].direcao_padrao.acuracia_pct),
          name: "Direção Padrão (sem look-ahead)",
          type: "bar",
          marker: { color: "#22c55e" },
        },
      ],
      plotlyLayout({ barmode: "group", yaxis: { title: "Acurácia (%)" } }),
      { responsive: true }
    );

    $("accuracy-tbody").innerHTML = mods
      .map((m) => {
        const d = obj.metricas[m][h].direcao_padrao;
        return `<tr>
          <td><strong>${m}</strong></td>
          <td>${fmtNum(d.acuracia_pct)}%</td>
          <td>${fmtNum(d.acuracia_balanceada_pct)}%</td>
          <td>${fmtNum(d.baseline_majoritario_pct)}%</td>
          <td>${fmtNum(d.precisao_alta_pct)}%</td>
          <td>${fmtNum(d.recall_alta_pct)}%</td>
          <td>${fmtNum(d.f1_alta_pct)}%</td>
          <td>${fmtNum(obj.metricas[m][h].direcao_artigo_pct)}%</td>
        </tr>`;
      })
      .join("");
  }

  // TAB 4: COMPARE & POS-2024
  function renderCompare() {
    const pos = D.pos_2024;
    if (pos) {
      $("pos2024-badge").textContent = `${pos.periodo_inicio.slice(0, 7)} → ${pos.periodo_fim.slice(0, 7)} (${pos.n_meses_pos_2024} meses)`;
      const mode = $("pos2024-mode").value;
      if (mode === "rolling") {
        $("pos2024-desc").textContent =
          "Janela rolante contínua (60 meses de treino, previsão h=1 mês à frente) avaliada sobre os dados reais da EPE posteriores a abril/2024.";
        const s = pos.janela_rolante_pos_2024.series;
        const traces = [{ x: s.datas_iso, y: s.real, name: "Real EPE", line: { color: "#e2e8f0", width: 2.5 } }];
        for (const m of ["SARIMA", "POLY2", "LINEAR", "POLY3"]) {
          traces.push({ x: s.datas_iso, y: s[`${m}_h1`], name: m, line: { color: COLORS[m], width: 2 } });
        }
        Plotly.newPlot("chart-pos2024", traces, plotlyLayout({ yaxis: { title: "Consumo (MWh)" } }), { responsive: true });

        $("pos2024-tbody").innerHTML = MODELS.map((m) => {
          const met = pos.janela_rolante_pos_2024.metricas[m].h1;
          return `<tr><td><strong>${m}</strong></td><td>${fmtNum(met.mape)}%</td><td>${fmtNum(met.mae, 0)}</td><td>${fmtNum(met.rmse, 0)}</td><td>${fmtNum(met.r2)}</td><td>${fmtNum(met.vies_pct, 2)}%</td></tr>`;
        }).join("");
      } else {
        $("pos2024-desc").textContent =
          "Previsão pura treinada uma única vez até abr/2024 (60 meses) e projetada sem retreino até o último mês disponível na EPE.";
        const s = pos.previsao_pura_sem_retreino.series;
        const traces = [{ x: s.datas_iso, y: s.real, name: "Real EPE", line: { color: "#e2e8f0", width: 2.5 } }];
        for (const m of ["SARIMA", "POLY2", "LINEAR", "POLY3"]) {
          traces.push({ x: s.datas_iso, y: s[m], name: m, line: { color: COLORS[m], width: 2 } });
        }
        Plotly.newPlot("chart-pos2024", traces, plotlyLayout({ yaxis: { title: "Consumo (MWh)" } }), { responsive: true });

        $("pos2024-tbody").innerHTML = MODELS.map((m) => {
          const met = pos.previsao_pura_sem_retreino.metricas[m];
          return `<tr><td><strong>${m}</strong></td><td>${fmtNum(met.mape)}%</td><td>${fmtNum(met.mae, 0)}</td><td>${fmtNum(met.rmse, 0)}</td><td>${fmtNum(met.r2)}</td><td>${fmtNum(met.vies_pct, 2)}%</td></tr>`;
        }).join("");
      }
    }

    const horizons = ["h1", "h2", "h3", "h4", "h5"];
    Plotly.newPlot(
      "chart-horizon-decay",
      ["SARIMA", "POLY2", "LINEAR", "POLY3"].map((m) => ({
        x: [1, 2, 3, 4, 5],
        y: horizons.map((h) => D.artigo_brasil.metricas[m][h].mape),
        name: m,
        mode: "lines+markers",
        line: { color: COLORS[m], width: 2 },
      })),
      plotlyLayout({ xaxis: { title: "Horizonte (meses)" }, yaxis: { title: "MAPE (%)" } }),
      { responsive: true }
    );

    const tests = D.artigo_brasil.testes_pareados_h1;
    $("stats-tbody").innerHTML = Object.entries(tests)
      .map(([k, v]) => `<tr>
        <td>${k.replaceAll("_", " ")}</td>
        <td>${fmtNum(v.diff_media_mape_pp, 3)}</td>
        <td>${v.wilcoxon_p}</td>
        <td>${v.t_p}</td>
        <td>${fmtNum(v.cohen_d, 3)}</td>
        <td>${v.significativo_5pct ? "✅ Sim" : "Não"}</td>
      </tr>`)
      .join("");

    $("audit-tbody").innerHTML = MODELS.map((m) => {
      const art = D.metricas_artigo[m];
      const re = D.artigo_brasil.metricas[m];
      return `<tr>
        <td><strong>${m}</strong></td>
        <td>${fmtNum(art.mape[0])}% / ${art.mape[4] !== null ? fmtNum(art.mape[4]) + "%" : "—"}</td>
        <td>${fmtNum(re.h1.mape)}% / ${fmtNum(re.h5.mape)}%</td>
        <td>${fmtNum(art.r2[0])} / ${art.r2[4] !== null ? fmtNum(art.r2[4]) : "—"}</td>
        <td>${fmtNum(re.h1.r2)} / ${fmtNum(re.h5.r2)}</td>
        <td>${art.direcao[0] !== null ? fmtNum(art.direcao[0]) + "%" : "—"} (reexec: ${fmtNum(re.h1.direcao_artigo_pct)}%)</td>
      </tr>`;
    }).join("");
  }

  // TAB 5: SIMULATOR
  function renderSimulator() {
    const reg = $("sim-region").value || "TOTAL BRASIL";
    const mod = $("sim-model").value || "SARIMA";
    const h = $("sim-horizon").value || "h1";
    const thr = parseFloat($("sim-threshold").value);
    $("sim-threshold-val").textContent = `${thr.toFixed(1)}%`;

    const s = D.regioes[reg].series;
    const preds = s[`${mod}_${h}`];
    const absPct = s.real.map((v, i) => (Math.abs(preds[i] - v) / v) * 100);
    const within = absPct.filter((e) => e <= thr).length;
    const pctWithin = (within / absPct.length) * 100;
    const maxErr = Math.max(...absPct);
    const meanErr = absPct.reduce((a, b) => a + b, 0) / absPct.length;

    $("simulator-kpis").innerHTML = `
      <div class="kpi-card"><div class="kpi-label">Meses dentro do Limiar (≤ ${thr.toFixed(1)}%)</div><div class="kpi-value">${fmtNum(pctWithin)}%</div><div class="kpi-sub">${within} de ${absPct.length} meses</div></div>
      <div class="kpi-card"><div class="kpi-label">MAPE Médio</div><div class="kpi-value">${fmtNum(meanErr)}%</div><div class="kpi-sub">${reg} · ${mod} (${h})</div></div>
      <div class="kpi-card"><div class="kpi-label">Pior Erro Mensal</div><div class="kpi-value">${fmtNum(maxErr)}%</div><div class="kpi-sub">Acima do limiar: ${absPct.length - within} meses</div></div>
    `;

    Plotly.newPlot(
      "chart-simulator",
      [
        { x: s.datas_iso, y: absPct, type: "bar", name: "Erro Absoluto (%)", marker: { color: absPct.map((e) => (e > thr ? "#ef4444" : "#22c55e")) } },
        { x: [s.datas_iso[0], s.datas_iso[s.datas_iso.length - 1]], y: [thr, thr], mode: "lines", name: `Limiar (${thr.toFixed(1)}%)`, line: { color: "#f59e0b", dash: "dash", width: 2 } },
      ],
      plotlyLayout({ yaxis: { title: "Erro Absoluto (%)" } }),
      { responsive: true }
    );
  }

  // TAB 6: ABOUT
  function renderAbout() {
    const m = D.metadata;
    $("about-meta").innerHTML = `
      <p><strong>Título:</strong> ${m.titulo}</p>
      <p><strong>Autores:</strong> ${m.autores.join(", ")}</p>
      <p><strong>Contexto:</strong> ${m.disciplina} · ${m.instituicao} (${m.local}, ${m.ano})</p>
      <p><strong>DOI:</strong> Não possui (trabalho de disciplina de mestrado)</p>
      <p><strong>Repositório Público:</strong> <a href="${m.repo_publico}" target="_blank" rel="noopener">${m.repo_publico}</a></p>
    `;

    const est = D.estacionariedade;
    $("stationarity-box").innerHTML = `
      <table>
        <thead><tr><th>Série</th><th>ADF Stat</th><th>ADF p-valor</th><th>KPSS Stat</th><th>KPSS p-valor</th></tr></thead>
        <tbody>
          <tr><td>Nível (MWh)</td><td>${est.nivel.adf_stat}</td><td>${est.nivel.adf_pvalue}</td><td>${est.nivel.kpss_stat}</td><td>${est.nivel.kpss_pvalue}</td></tr>
          <tr><td>1ª Diferença</td><td>${est.diff_1.adf_stat}</td><td>${est.diff_1.adf_pvalue}</td><td>${est.diff_1.kpss_stat}</td><td>${est.diff_1.kpss_pvalue}</td></tr>
        </tbody>
      </table>
    `;

    $("citation-text").textContent = m.citacoes[currentCite];

    const sc = D.status_coleta;
    if (sc && sc.epe_consolidado) {
      $("collection-status").innerHTML = `
        <p class="muted">Fonte: EPE Dados Abertos · Status: <strong>${sc.epe_download?.status || "ok"}</strong> ·
        Registros: <strong>${sc.epe_consolidado.linhas}</strong> meses (${sc.epe_consolidado.inicio?.slice(0, 7)} até ${sc.epe_consolidado.fim?.slice(0, 7)}) ·
        Meses pós-abr/24: <strong>${sc.epe_consolidado.meses_pos_2024_abr}</strong>.</p>
      `;
    }

    $("divergences-tbody").innerHTML = D.divergencias
      .map((d) => `<tr><td><strong>${d.item}</strong></td><td>${d.artigo}</td><td>${d.codigo}</td><td>${d.impacto}</td></tr>`)
      .join("");
  }

  // Quick Search Ctrl+K
  function openSearchModal() {
    $("search-modal").classList.remove("hidden");
    $("quick-search-input").value = "";
    renderQuickSearch("");
    $("quick-search-input").focus();
  }

  function closeSearchModal() {
    $("search-modal").classList.add("hidden");
  }

  function renderQuickSearch(q) {
    const query = q.trim().toLowerCase();
    const items = [
      { label: "Aba: Visão Geral & Ranking", action: () => setTab("overview") },
      { label: "Aba: Explorador de Região", action: () => setTab("explorer") },
      { label: "Aba: Acurácia / Avaliação", action: () => setTab("accuracy") },
      { label: "Aba: Comparador & Pós-2024", action: () => setTab("compare") },
      { label: "Aba: Simulador", action: () => setTab("simulator") },
      { label: "Aba: Sobre & Citação", action: () => setTab("about") },
      ...Object.keys(D.regioes).map((r) => ({
        label: `Região: ${r}`,
        action: () => {
          $("exp-region").value = r;
          setTab("explorer");
        },
      })),
    ].filter((it) => !query || it.label.toLowerCase().includes(query));

    const ul = $("quick-search-results");
    ul.innerHTML = "";
    items.slice(0, 12).forEach((it) => {
      const li = document.createElement("li");
      li.textContent = it.label;
      li.addEventListener("click", () => {
        closeSearchModal();
        it.action();
      });
      ul.appendChild(li);
    });
  }

  // Events
  document.addEventListener("DOMContentLoaded", () => {
    populateSelects();

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.dataset.tab));
    });

    $("btn-theme").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      document.documentElement.setAttribute("data-theme", cur === "dark" ? "light" : "dark");
      renderCurrentTab();
    });

    $("btn-copy-link").addEventListener("click", () => {
      navigator.clipboard?.writeText(window.location.href);
      showToast("Link copiado!");
    });

    $("btn-search-modal").addEventListener("click", openSearchModal);
    $("btn-close-modal").addEventListener("click", closeSearchModal);
    $("quick-search-input").addEventListener("input", (e) => renderQuickSearch(e.target.value));
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSearchModal();
      } else if (e.key === "Escape") {
        closeSearchModal();
      }
    });

    $("ranking-search").addEventListener("input", renderRankingTable);
    $("ranking-horizon").addEventListener("change", renderRankingTable);
    document.querySelectorAll("#ranking-table th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const c = th.dataset.sort;
        if (sortCol === c) sortAsc = !sortAsc;
        else { sortCol = c; sortAsc = true; }
        renderRankingTable();
      });
    });

    $("btn-export-ranking").addEventListener("click", () => {
      const rows = getRankingRows().map((r) => [r.regiao, r.modelo, r.mape, r.rmse, r.r2, r.vies_pct, r.dir_padrao]);
      exportCSV("ranking_energia_regressao.csv", ["Regiao", "Modelo", "MAPE_pct", "RMSE", "R2", "Vies_pct", "Dir_Padrao_pct"], rows);
    });

    ["exp-region", "exp-horizon", "exp-model"].forEach((id) => $(id).addEventListener("change", renderExplorer));
    ["acc-region", "acc-horizon", "acc-model"].forEach((id) => $(id).addEventListener("change", renderAccuracy));
    $("pos2024-mode").addEventListener("change", renderCompare);

    $("btn-export-pos2024").addEventListener("click", () => {
      if (!D.pos_2024) return;
      const s = D.pos_2024.previsao_pura_sem_retreino.series;
      const rows = s.datas_iso.map((d, i) => [d, s.real[i], s.SARIMA[i], s.POLY2[i], s.LINEAR[i], s.POLY3[i]]);
      exportCSV("comparacao_pos_2024_epe.csv", ["DataISO", "Real_EPE", "SARIMA", "POLY2", "LINEAR", "POLY3"], rows);
    });

    ["sim-region", "sim-model", "sim-horizon", "sim-threshold"].forEach((id) => $(id).addEventListener("input", renderSimulator));

    document.querySelectorAll(".cite-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentCite = btn.dataset.cite;
        document.querySelectorAll(".cite-btn").forEach((b) => b.classList.toggle("active", b.dataset.cite === currentCite));
        $("citation-text").textContent = D.metadata.citacoes[currentCite];
      });
    });

    $("btn-copy-citation").addEventListener("click", () => {
      navigator.clipboard?.writeText(D.metadata.citacoes[currentCite]);
      showToast("Citação copiada!");
    });

    const params = new URLSearchParams(window.location.search);
    setTab(params.get("tab") || "overview", false);
  });
})();
