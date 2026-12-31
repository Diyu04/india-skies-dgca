import {
  renderBlrSpotlightChart,
  renderCarrierChart,
  renderHhiGauge,
  renderRouteTrendChart,
  renderSeasonalHeatmap,
} from "./charts.js";
import { formatCompact, formatDateIso, formatExact, formatMonth, formatPct } from "./format.js";
import { IndiaRouteMap } from "./map.js";
import {
  getAirportByCode,
  getBusiestRoutes,
  getFastestGrowingRoutes,
  getLatestCarrierSnapshot,
} from "./metrics.js";
import { answerAviationQuestion, buildGeminiPrompt } from "./queryEngine.js";

const VALID_VIEWS = new Set(["map", "duopoly", "blr", "seasonality", "ask"]);

const state = {
  meta: null,
  carriers: null,
  routes: null,
  activeView: "map",
  renderedViews: new Set(),
  carrierMetric: "share",
  carrierRange: "all",
  selectedAirport: "BLR",
  routeMode: "busiest",
  routeSearch: "",
  selectedRouteId: "BLR-DEL",
  blrRange: "zoom2526",
  aiMode: "local",
  charts: {
    carrier: null,
    hhiGauge: null,
    routeTrend: null,
    blrSpotlight: null,
    heatmap: null,
  },
  map: null,
};

function escHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderTelemetryStrip() {
  const c = state.meta.highlights.carrier;
  const r = state.meta.highlights.routes;
  const growth15to25 = (((c.pax2025 - c.pax2015) / c.pax2015) * 100).toFixed(0);

  document.getElementById("kpi-pax-2025").textContent = formatCompact(c.pax2025);
  document.getElementById("kpi-pax-delta").textContent = `+${growth15to25}% vs 2015`;

  document.getElementById("kpi-duopoly").textContent = `${c.latestDuopolyShare.toFixed(1)}%`;
  document.getElementById("kpi-duopoly-sub").textContent =
    `IndiGo ${c.latestIndigoShare.toFixed(0)}% + AI ${c.latestAirIndiaGroupShare.toFixed(0)}%`;

  document.getElementById("kpi-blr").textContent = formatCompact(r.blrPax2026);
  document.getElementById("kpi-blr-sub").textContent = `Edges BOM (${formatCompact(r.bomPax2026)})`;

  document.getElementById("kpi-peak-day").textContent = formatCompact(c.peakDay.departingPax);
  document.getElementById("kpi-peak-sub").textContent = formatDateIso(c.peakDay.date);
}

function renderDuopolySidebar() {
  const { carriers } = state;
  const latest = getLatestCarrierSnapshot(carriers);
  const y2026 = carriers.yearly.find((y) => y.year === "2026");
  const y2015 = carriers.yearly.find((y) => y.year === "2015");
  document.getElementById("hhi-badge").textContent = `HHI ${y2026.hhi.toLocaleString("en-US")}`;

  state.charts.hhiGauge = renderHhiGauge(
    document.getElementById("hhi-gauge-chart"),
    state.charts.hhiGauge,
    y2026.hhi,
    y2015.hhi
  );

  const barColors = {
    indigo: "#1b4dff",
    air_india: "#e64825",
    air_india_express: "#f97316",
    akasa_air: "#7c3aed",
    spicejet: "#eab308",
    others: "#94a3b8",
  };
  document.getElementById("latest-share-bars").innerHTML = latest.rankings
    .slice(0, 5)
    .map((al) => {
      const col = barColors[al.id] || al.color;
      return `
        <div class="share-row">
          <div class="share-row-top">
            <span class="share-row-name"><span class="dot" style="background:${col}"></span>${escHtml(al.name)}</span>
            <strong>${al.share.toFixed(1)}%</strong>
          </div>
          <div class="share-track"><div class="share-fill" style="width:${Math.min(100, al.share)}%;background:${col}"></div></div>
        </div>`;
    })
    .join("");

  const y2025 = carriers.yearly.find((y) => y.year === "2025");
  const otp = carriers.dailySummary.otp;
  const rows = [
    { id: "akasa_air", name: "Akasa Air", otpKey: "Akasa Air" },
    { id: "indigo", name: "IndiGo", otpKey: "IndiGo" },
    { id: "spicejet", name: "SpiceJet", otpKey: "SpiceJet" },
    { id: "air_india_express", name: "AI Express", otpKey: null },
    { id: "air_india", name: "Air India", otpKey: "Air India" },
  ];
  document.querySelector("#plf-otp-table tbody").innerHTML = rows
    .map((row) => {
      const p25 = y2025.avgPlf[row.id];
      const p26 = y2026.avgPlf[row.id];
      const otpVal = row.otpKey && otp[row.otpKey] ? otp[row.otpKey].avg2026 : null;
      const crown = row.id === "akasa_air" ? "plf-crown" : "";
      return `
        <tr>
          <td>${escHtml(row.name)}</td>
          <td class="num ${crown}">${p25 !== null ? `${p25.toFixed(1)}%` : "-"}</td>
          <td class="num ${crown}">${p26 !== null ? `${p26.toFixed(1)}%` : "-"}</td>
          <td class="num">${otpVal !== null ? `${otpVal.toFixed(1)}%` : "-"}</td>
        </tr>`;
    })
    .join("");
}

function updateCarrierChart() {
  const titleMap = {
    share: "100% Market Share River",
    lines: "Carrier Market Share (%)",
    pax: "Monthly Domestic Flyers",
    plf: "Passenger Load Factor (%)",
  };
  document.getElementById("carrier-chart-title").textContent = titleMap[state.carrierMetric];
  state.charts.carrier = renderCarrierChart(
    document.getElementById("carrier-chart"),
    state.charts.carrier,
    state.carriers,
    { metric: state.carrierMetric, range: state.carrierRange }
  );
}

function getFilteredRoutes() {
  const airportCode = state.selectedAirport === "ALL" ? null : state.selectedAirport;
  if (state.routeMode === "fastest") {
    return getFastestGrowingRoutes(state.routes, {
      airportCode,
      minPax2019: 200000,
      limit: 25,
      search: state.routeSearch,
    });
  }
  const year = state.routeMode === "ytd2026" ? "2026" : "2025";
  return getBusiestRoutes(state.routes, {
    airportCode,
    year,
    limit: 25,
    search: state.routeSearch,
  });
}

function updateAirportSummaryBar() {
  const bar = document.getElementById("airport-summary-bar");
  const heading = document.getElementById("map-heading");
  const subtag = document.getElementById("map-subtag");

  if (state.selectedAirport === "ALL") {
    heading.textContent = "All-India Top Corridors";
    subtag.textContent = "50 AIRPORTS · 220 ROUTES";
    const r = state.meta.highlights.routes;
    bar.innerHTML = `
      <div class="ap-stat"><span>#1 Airport</span><strong>DEL · 54.9M</strong></div>
      <div class="ap-stat"><span>#1 Route</span><strong>DEL-BOM</strong></div>
      <div class="ap-stat"><span>Fastest</span><strong>BLR-VNS +${r.blrVnsGrowth}%</strong></div>
      <div class="ap-stat"><span>New Hub</span><strong>NMI · ${formatCompact(r.nmiPax2026)}</strong></div>`;
    return;
  }

  const ap = getAirportByCode(state.routes, state.selectedAirport);
  if (!ap) return;
  heading.textContent = `${ap.name} (${ap.code}) Network`;
  subtag.textContent = `RANK #${ap.rank2026} (2026 YTD)`;
  bar.innerHTML = `
    <div class="ap-stat"><span>2025 Pax</span><strong>${ap.pax2025 > 0 ? formatCompact(ap.pax2025) : "New"}</strong></div>
    <div class="ap-stat"><span>2026 YTD</span><strong>${formatCompact(ap.pax2026)}</strong></div>
    <div class="ap-stat"><span>vs 2019</span><strong>${formatPct(ap.growth2019to2025, 1, true)}</strong></div>
    <div class="ap-stat"><span>Routes</span><strong>${ap.routesCount2025 || "New"}</strong></div>`;
}

function renderBoardingPass(route) {
  if (!route) {
    document.getElementById("bp-code-a").textContent = "---";
    document.getElementById("bp-code-b").textContent = "---";
    document.getElementById("bp-city-a").textContent = "No match";
    document.getElementById("bp-city-b").textContent = "Clear filter";
    document.getElementById("selected-route-growth").textContent = "N/A";
    return;
  }

  document.getElementById("bp-code-a").textContent = route.a;
  document.getElementById("bp-code-b").textContent = route.b;
  document.getElementById("bp-city-a").textContent = route.cityA;
  document.getElementById("bp-city-b").textContent = route.cityB;
  document.getElementById("bp-pax-2025").textContent = formatCompact(route.pax2025);
  document.getElementById("bp-pax-2026").textContent = formatCompact(route.pax2026);
  document.getElementById("bp-growth-16").textContent = formatPct(route.growth2016to2025, 1, true);
  document.getElementById("bp-freight").textContent = `${Math.round(route.freight2025).toLocaleString("en-US")} MT`;
  document.getElementById("selected-route-growth").textContent =
    route.growth2019to2025 !== null ? `${formatPct(route.growth2019to2025, 1, true)} vs '19` : "NEW";

  state.charts.routeTrend = renderRouteTrendChart(
    document.getElementById("route-trend-chart"),
    state.charts.routeTrend,
    route,
    state.routes.recentMonths
  );
}

function updateRouteExplorer() {
  document.querySelectorAll("#hub-pills [data-hub]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.hub === state.selectedAirport);
  });

  if (state.selectedAirport === "NMI" && state.routeMode !== "ytd2026") {
    state.routeMode = "ytd2026";
    document.querySelectorAll("[data-route-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.routeMode === "ytd2026");
    });
  }

  const list = getFilteredRoutes();
  if (list.length > 0 && !list.some((r) => r.id === state.selectedRouteId)) {
    state.selectedRouteId = list[0].id;
  }

  const selectedRoute =
    list.find((r) => r.id === state.selectedRouteId) ||
    state.routes.routes.find((r) => r.id === state.selectedRouteId) ||
    list[0] ||
    null;

  const listEl = document.getElementById("route-list");
  if (list.length === 0) {
    listEl.innerHTML = `<div style="padding:10px;font-size:0.78rem;color:#667085;">No matching routes.</div>`;
  } else {
    const volKey = state.routeMode === "ytd2026" ? "pax2026" : "pax2025";
    listEl.innerHTML = list
      .map((r) => {
        const isActive = selectedRoute && r.id === selectedRoute.id;
        const g = r.growth2019to2025;
        const gClass = g === null ? "growth-na" : g >= 0 ? "growth-pos" : "growth-neg";
        return `
          <button class="route-row ${isActive ? "active" : ""}" type="button" data-route-id="${r.id}">
            <div>
              <span class="route-pair">${r.a} &harr; ${r.b}</span>
              <span class="route-cities">${escHtml(r.cityA)} · ${escHtml(r.cityB)}</span>
            </div>
            <span class="route-pax">${formatCompact(r[volKey])}</span>
            <span class="route-growth ${gClass}">${g !== null ? formatPct(g, 1, true) : "New"}</span>
          </button>`;
      })
      .join("");

    listEl.querySelectorAll(".route-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedRouteId = btn.dataset.routeId;
        updateRouteExplorer();
      });
    });
  }

  updateAirportSummaryBar();
  renderBoardingPass(selectedRoute);
  if (state.map) {
    state.map.render({
      selectedAirport: state.selectedAirport,
      activeRoutes: list,
      selectedRouteId: selectedRoute ? selectedRoute.id : null,
    });
  }
}

function updateBlrSpotlight() {
  const r = state.meta.highlights.routes;
  document.getElementById("blr-key-stats").innerHTML = `
    <div class="blr-tile"><span>BLR GROWTH (16–25)</span><strong>+${r.blrGrowth2016to2025}%</strong></div>
    <div class="blr-tile"><span>BLR 2026 YTD</span><strong>${formatCompact(r.blrPax2026)}</strong></div>
    <div class="blr-tile"><span>BOM CSMIA 2026</span><strong>${formatCompact(r.bomPax2026)}</strong></div>
    <div class="blr-tile"><span>NAVI MUMBAI 2026</span><strong>${formatCompact(r.nmiPax2026)}</strong></div>`;

  state.charts.blrSpotlight = renderBlrSpotlightChart(
    document.getElementById("blr-spotlight-chart"),
    state.charts.blrSpotlight,
    state.routes.blrSpotlight,
    state.blrRange
  );
}

function renderAnalystAnswer(answer, modeLabel) {
  const out = document.getElementById("analyst-output");
  const statsHtml = (answer.stats || [])
    .map((s) => `<div class="analyst-stat"><span>${escHtml(s.label)}</span><strong>${escHtml(s.value)}</strong></div>`)
    .join("");
  const bulletsHtml = (answer.bullets || []).map((b) => `<li>${escHtml(b)}</li>`).join("");

  const jumpBtn = answer.highlightRoute
    ? `<button class="jump-link-btn" type="button" data-jump-route="${escHtml(answer.highlightRoute)}">Open ${escHtml(answer.highlightRoute)} on Map &rarr;</button>`
    : answer.highlightAirports?.length
      ? `<button class="jump-link-btn" type="button" data-jump-airport="${escHtml(answer.highlightAirports[0])}">Open ${escHtml(answer.highlightAirports[0])} on Map &rarr;</button>`
      : "";

  out.innerHTML = `
    <div class="analyst-head">
      <h3>${escHtml(answer.title)}</h3>
      <span class="analyst-mode-tag">${escHtml(modeLabel)}</span>
    </div>
    <p class="analyst-summary">${escHtml(answer.summary)}</p>
    ${statsHtml ? `<div class="analyst-stats">${statsHtml}</div>` : ""}
    ${bulletsHtml ? `<ul class="analyst-bullets">${bulletsHtml}</ul>` : ""}
    <div class="analyst-footer">
      <span>${escHtml(answer.citation)}</span>
      ${jumpBtn}
    </div>`;

  const routeBtn = out.querySelector("[data-jump-route]");
  if (routeBtn) {
    routeBtn.addEventListener("click", () => {
      const routeId = routeBtn.dataset.jumpRoute;
      const [a] = routeId.split("-");
      state.selectedAirport = a;
      state.routeMode = "busiest";
      state.routeSearch = "";
      document.getElementById("route-search").value = "";
      document.querySelectorAll("[data-route-mode]").forEach((b) => {
        b.classList.toggle("active", b.dataset.routeMode === "busiest");
      });
      state.selectedRouteId = routeId;
      switchView("map");
      updateRouteExplorer();
    });
  }

  const apBtn = out.querySelector("[data-jump-airport]");
  if (apBtn) {
    apBtn.addEventListener("click", () => {
      state.selectedAirport = apBtn.dataset.jumpAirport;
      switchView("map");
      updateRouteExplorer();
    });
  }
}

async function runAnalyst(question) {
  const localAnswer = answerAviationQuestion(question, {
    meta: state.meta,
    carriers: state.carriers,
    routes: state.routes,
  });

  if (state.aiMode !== "gemini") {
    renderAnalystAnswer(localAnswer, "LOCAL · VERIFIED DGCA");
    return;
  }

  const apiKey = window.sessionStorage.getItem("india_skies_gemini_key") || "";
  if (!apiKey) {
    renderAnalystAnswer(localAnswer, "LOCAL FALLBACK (ADD KEY)");
    return;
  }

  document.getElementById("analyst-output").innerHTML = `<p class="console-hint">Querying Gemini 2.5 Flash...</p>`;
  try {
    const prompt = buildGeminiPrompt(question, localAnswer, state.meta);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 420 },
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error("Empty response");
    renderAnalystAnswer({ ...localAnswer, summary: text }, "GEMINI 2.5 FLASH · GROUNDED");
  } catch (err) {
    renderAnalystAnswer(localAnswer, `LOCAL FALLBACK (${err.message})`);
  }
}

function renderSourcesModal() {
  const s = state.meta.sources;
  document.getElementById("source-list").innerHTML = `
    <li>
      <strong>Domestic Carriers</strong> (${s.domesticCarrier.range}, ${s.domesticCarrier.months}m)
      <a class="source-url" href="${s.domesticCarrier.url}" target="_blank" rel="noopener noreferrer">${s.domesticCarrier.url}</a>
    </li>
    <li>
      <strong>Domestic City-Pairs</strong> (${s.domesticCity.range}, ${s.domesticCity.months}m)
      <a class="source-url" href="${s.domesticCity.url}" target="_blank" rel="noopener noreferrer">${s.domesticCity.url}</a>
    </li>
    <li>
      <strong>MoCA Daily Reports</strong> (${s.dailySummary.range}, ${formatExact(s.dailySummary.rows)} rows)
      <a class="source-url" href="${s.dailySummary.url}" target="_blank" rel="noopener noreferrer">${s.dailySummary.url}</a>
    </li>`;
}

function switchView(viewName, { updateHash = true } = {}) {
  const target = VALID_VIEWS.has(viewName) ? viewName : "map";
  state.activeView = target;

  document.querySelectorAll("[data-view-panel]").forEach((sec) => {
    sec.classList.toggle("active", sec.dataset.viewPanel === target);
  });
  document.querySelectorAll(".tab-btn, .dock-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === target);
  });

  if (updateHash && window.location.hash !== `#${target}`) {
    window.history.replaceState(null, "", `#${target}`);
  }

  window.scrollTo({ top: 0, behavior: "instant" });

  // Render or resize ECharts cleanly after the container becomes visible
  window.requestAnimationFrame(() => {
    if (target === "map") {
      if (!state.map) {
        state.map = new IndiaRouteMap(document.getElementById("india-map"), state.routes, {
          onSelectAirport: (code) => {
            state.selectedAirport = code;
            updateRouteExplorer();
          },
          onSelectRoute: (routeId) => {
            state.selectedRouteId = routeId;
            updateRouteExplorer();
          },
        });
        updateRouteExplorer();
      } else {
        state.map.resize();
        state.charts.routeTrend?.resize();
      }
    } else if (target === "duopoly") {
      if (!state.renderedViews.has("duopoly")) {
        updateCarrierChart();
        renderDuopolySidebar();
        state.renderedViews.add("duopoly");
      } else {
        state.charts.carrier?.resize();
        state.charts.hhiGauge?.resize();
      }
    } else if (target === "blr") {
      if (!state.renderedViews.has("blr")) {
        updateBlrSpotlight();
        state.renderedViews.add("blr");
      } else {
        state.charts.blrSpotlight?.resize();
      }
    } else if (target === "seasonality") {
      if (!state.renderedViews.has("seasonality")) {
        state.charts.heatmap = renderSeasonalHeatmap(
          document.getElementById("heatmap-chart"),
          state.charts.heatmap,
          state.carriers
        );
        state.renderedViews.add("seasonality");
      } else {
        state.charts.heatmap?.resize();
      }
    } else if (target === "ask") {
      if (!state.renderedViews.has("ask")) {
        const defaultPrompt = "How did BLR-DEL grow?";
        document.getElementById("analyst-input").value = defaultPrompt;
        runAnalyst(defaultPrompt);
        state.renderedViews.add("ask");
      }
    }
  });
}

function wireInteractions() {
  // View switchers (top tabs, mobile bottom dock, ticker KPI strip)
  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.querySelectorAll("[data-view-link]").forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      switchView(a.dataset.viewLink);
    });
  });

  window.addEventListener("hashchange", () => {
    const h = window.location.hash.replace("#", "");
    if (VALID_VIEWS.has(h)) switchView(h, { updateHash: false });
  });

  // Quick BLR-VNS shortcut pill
  document.getElementById("story-vns-btn").addEventListener("click", () => {
    state.selectedAirport = "BLR";
    state.routeMode = "fastest";
    state.routeSearch = "";
    state.selectedRouteId = "BLR-VNS";
    document.getElementById("route-search").value = "";
    document.querySelectorAll("[data-route-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.routeMode === "fastest");
    });
    updateRouteExplorer();
  });

  // Hub filter pills
  document.querySelectorAll("#hub-pills [data-hub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedAirport = btn.dataset.hub;
      updateRouteExplorer();
    });
  });

  // Route mode & search
  document.querySelectorAll("[data-route-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.routeMode = btn.dataset.routeMode;
      document.querySelectorAll("[data-route-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      updateRouteExplorer();
    });
  });

  document.getElementById("route-search").addEventListener("input", (e) => {
    state.routeSearch = e.target.value;
    updateRouteExplorer();
  });

  // Carrier toggles
  document.querySelectorAll("[data-carrier-metric]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.carrierMetric = btn.dataset.carrierMetric;
      document.querySelectorAll("[data-carrier-metric]").forEach((b) => b.classList.toggle("active", b === btn));
      updateCarrierChart();
    });
  });

  document.querySelectorAll("[data-carrier-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.carrierRange = btn.dataset.carrierRange;
      document.querySelectorAll("[data-carrier-range]").forEach((b) => b.classList.toggle("active", b === btn));
      updateCarrierChart();
    });
  });

  // BLR timeframe
  document.querySelectorAll("[data-blr-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.blrRange = btn.dataset.blrRange;
      document.querySelectorAll("[data-blr-range]").forEach((b) => b.classList.toggle("active", b === btn));
      updateBlrSpotlight();
    });
  });

  // AI Analyst
  const geminiConfig = document.getElementById("gemini-config");
  const geminiStatus = document.getElementById("gemini-status");
  const geminiInput = document.getElementById("gemini-key-input");

  document.querySelectorAll("[data-ai-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.aiMode = btn.dataset.aiMode;
      document.querySelectorAll("[data-ai-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      geminiConfig.classList.toggle("hidden", state.aiMode !== "gemini");
    });
  });

  document.getElementById("gemini-save-btn").addEventListener("click", () => {
    const val = geminiInput.value.trim();
    if (!val) {
      geminiStatus.textContent = "Paste a valid Gemini API key first.";
      return;
    }
    window.sessionStorage.setItem("india_skies_gemini_key", val);
    geminiInput.value = "";
    geminiStatus.textContent = "Key saved in sessionStorage.";
  });

  document.getElementById("gemini-clear-btn").addEventListener("click", () => {
    window.sessionStorage.removeItem("india_skies_gemini_key");
    geminiInput.value = "";
    geminiStatus.textContent = "Key cleared. Using Local Mode.";
  });

  const analystInput = document.getElementById("analyst-input");
  document.getElementById("analyst-form").addEventListener("submit", (e) => {
    e.preventDefault();
    runAnalyst(analystInput.value);
  });

  document.querySelectorAll("#prompt-chips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      analystInput.value = chip.dataset.prompt;
      runAnalyst(chip.dataset.prompt);
    });
  });

  // Sources modal
  const modal = document.getElementById("sources-modal");
  document.getElementById("open-sources-btn").addEventListener("click", () => modal.classList.remove("hidden"));
  document.getElementById("close-sources-btn").addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") modal.classList.add("hidden");
  });

  // Responsive resize
  window.addEventListener("resize", () => {
    Object.values(state.charts).forEach((ch) => ch && ch.resize && ch.resize());
    if (state.map) state.map.resize();
  });
}

async function init() {
  const [meta, carriers, routes, indiaGeo] = await Promise.all([
    fetch("./data/meta.json").then((r) => r.json()),
    fetch("./data/carriers.json").then((r) => r.json()),
    fetch("./data/routes.json").then((r) => r.json()),
    fetch("./data/india-states.geo.json").then((r) => r.json()),
  ]);

  window.echarts.registerMap("india", indiaGeo);

  state.meta = meta;
  state.carriers = carriers;
  state.routes = routes;

  renderTelemetryStrip();
  renderSourcesModal();
  wireInteractions();

  const initialHash = window.location.hash.replace("#", "");
  switchView(VALID_VIEWS.has(initialHash) ? initialHash : "map", { updateHash: false });
}

init().catch((err) => {
  console.error("Failed to initialize India Skies:", err);
});
