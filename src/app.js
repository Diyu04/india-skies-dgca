import { renderBlrSpotlightChart, renderCarrierChart, renderRouteTrendChart } from "./charts.js";
import { formatCompact, formatDateIso, formatExact, formatMonth, formatPct, MONTH_NAMES } from "./format.js";
import { IndiaRouteMap } from "./map.js";
import {
  getAirportByCode,
  getBusiestRoutes,
  getFastestGrowingRoutes,
  getLatestCarrierSnapshot,
} from "./metrics.js";
import { answerAviationQuestion, buildGeminiPrompt } from "./queryEngine.js";

const state = {
  meta: null,
  carriers: null,
  routes: null,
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
    routeTrend: null,
    blrSpotlight: null,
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

function renderHeroKpis() {
  const { meta, carriers } = state;
  const c = meta.highlights.carrier;
  const r = meta.highlights.routes;
  const growth15to25 = (((c.pax2025 - c.pax2015) / c.pax2015) * 100).toFixed(1);

  document.getElementById("coverage-pill").textContent =
    `${c.monthsCount} months · ${formatMonth(c.startMonth)} - ${formatMonth(c.endMonth)}`;

  document.getElementById("kpi-pax-2025").textContent = formatCompact(c.pax2025);
  document.getElementById("kpi-pax-delta").textContent =
    `+${growth15to25}% vs 2015 · Peak: ${formatCompact(c.peakMonthPax)} (${formatMonth(c.peakMonth)})`;

  document.getElementById("kpi-duopoly").textContent = `${c.latestDuopolyShare.toFixed(1)}%`;
  document.getElementById("kpi-duopoly-sub").textContent =
    `IndiGo ${c.latestIndigoShare.toFixed(1)}% + Air India Group ${c.latestAirIndiaGroupShare.toFixed(1)}%`;

  document.getElementById("kpi-blr").textContent = formatCompact(r.blrPax2025);
  document.getElementById("kpi-blr-sub").textContent =
    `+${r.blrGrowth2016to2025}% vs 2016 · #2 in 2026 YTD (${formatCompact(r.blrPax2026)})`;

  document.getElementById("kpi-peak-day").textContent = formatCompact(c.peakDay.departingPax);
  document.getElementById("kpi-peak-sub").textContent =
    `Departing pax on ${formatDateIso(c.peakDay.date)} · ${formatExact(c.peakDay.flights)} flights`;

  // Latest carrier share breakdown & HHI
  const latest = getLatestCarrierSnapshot(carriers);
  const y2026 = carriers.yearly.find((y) => y.year === "2026");
  const y2015 = carriers.yearly.find((y) => y.year === "2015");
  document.getElementById("hhi-badge").textContent =
    `HHI ${y2026.hhi.toLocaleString("en-US")} (2015: ${y2015.hhi.toLocaleString("en-US")})`;

  const barsEl = document.getElementById("latest-share-bars");
  barsEl.innerHTML = latest.rankings
    .slice(0, 6)
    .map(
      (al) => `
      <div class="share-row">
        <div class="share-row-top">
          <span class="share-row-name">
            <span class="dot" style="background:${al.color}"></span>
            ${escHtml(al.name)}
          </span>
          <span><strong>${al.share.toFixed(1)}%</strong> <span class="muted-small">(${formatCompact(al.pax)})</span></span>
        </div>
        <div class="share-track">
          <div class="share-fill" style="width:${Math.min(100, al.share)}%;background:${al.color}"></div>
        </div>
      </div>`
    )
    .join("");

  // PLF & OTP Table
  const y2025 = carriers.yearly.find((y) => y.year === "2025");
  const otp = carriers.dailySummary.otp;
  const rows = [
    { id: "akasa_air", name: "Akasa Air", otpKey: "Akasa Air" },
    { id: "indigo", name: "IndiGo", otpKey: "IndiGo" },
    { id: "spicejet", name: "SpiceJet", otpKey: "SpiceJet" },
    { id: "air_india_express", name: "Air India Express", otpKey: null },
    { id: "air_india", name: "Air India", otpKey: "Air India" },
  ];
  const tbody = document.querySelector("#plf-otp-table tbody");
  tbody.innerHTML = rows
    .map((row) => {
      const p25 = y2025.avgPlf[row.id];
      const p26 = y2026.avgPlf[row.id];
      const otpVal = row.otpKey && otp[row.otpKey] ? otp[row.otpKey].avg2026 : null;
      const isCrown = row.id === "akasa_air";
      return `
        <tr>
          <td>${escHtml(row.name)}</td>
          <td class="num ${isCrown ? "plf-crown" : ""}">${p25 !== null ? `${p25.toFixed(1)}%` : "N/A"}</td>
          <td class="num ${isCrown ? "plf-crown" : ""}">${p26 !== null ? `${p26.toFixed(1)}%` : "N/A"}</td>
          <td class="num">${otpVal !== null ? `${otpVal.toFixed(1)}%` : "N/A"}</td>
        </tr>`;
    })
    .join("");
}

function updateCarrierChart() {
  const titleMap = {
    share: "Monthly Scheduled Domestic Market Share (%)",
    pax: "Monthly Scheduled Domestic Passengers",
    plf: "Monthly Passenger Load Factor (%)",
  };
  const rangeLabelMap = {
    all: "Jan 2015 - Oct 2026",
    postcovid: "Jan 2022 - Oct 2026",
    precovid: "Jan 2015 - Dec 2019",
  };
  document.getElementById("carrier-chart-title").textContent = titleMap[state.carrierMetric];
  document.getElementById("carrier-chart-range").textContent = rangeLabelMap[state.carrierRange];

  const canvas = document.getElementById("carrier-chart");
  state.charts.carrier = renderCarrierChart(canvas, state.charts.carrier, state.carriers, {
    metric: state.carrierMetric,
    range: state.carrierRange,
  });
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
    heading.textContent = "All-India Top Domestic Air Corridors";
    subtag.textContent = `${state.routes.airports.length} Airports · ${state.routes.routes.length} Corridors`;
    const r = state.meta.highlights.routes;
    bar.innerHTML = `
      <div class="ap-stat"><span>#1 Airport (2025)</span><strong>DEL · 54.90M</strong></div>
      <div class="ap-stat"><span>#1 Corridor (2025)</span><strong>DEL-BOM · 6.53M</strong></div>
      <div class="ap-stat"><span>Fastest Major Route</span><strong>BLR-VNS · +${r.blrVnsGrowth}%</strong></div>
      <div class="ap-stat"><span>2026 New Hub</span><strong>NMI · ${formatCompact(r.nmiPax2026)}</strong></div>`;
    return;
  }

  const ap = getAirportByCode(state.routes, state.selectedAirport);
  if (!ap) return;
  heading.textContent = `${ap.name} (${ap.code}) Domestic Route Network`;
  subtag.textContent = `${ap.state} · Rank #${ap.rank2026} (2026 YTD)`;
  bar.innerHTML = `
    <div class="ap-stat"><span>2025 Throughput</span><strong>${ap.pax2025 > 0 ? formatCompact(ap.pax2025) : "Pre-launch"}</strong></div>
    <div class="ap-stat"><span>2026 YTD (Jan-Oct)</span><strong>${formatCompact(ap.pax2026)}</strong></div>
    <div class="ap-stat"><span>Growth vs 2019</span><strong>${formatPct(ap.growth2019to2025, 1, true)}</strong></div>
    <div class="ap-stat"><span>Direct Dest. (2025)</span><strong>${ap.routesCount2025 || "New 2026"}</strong></div>`;
}

function renderSelectedRouteDetail(route) {
  const titleEl = document.getElementById("selected-route-title");
  const metaEl = document.getElementById("selected-route-meta");
  const growthEl = document.getElementById("selected-route-growth");
  if (!route) {
    titleEl.textContent = "No matching corridors";
    metaEl.textContent = "Try clearing the search box or switching hub filter.";
    growthEl.textContent = "N/A";
    return;
  }
  titleEl.textContent = `${route.cityA} (${route.a}) <-> ${route.cityB} (${route.b})`;
  metaEl.textContent =
    `2025: ${formatCompact(route.pax2025)} · 2026 YTD: ${formatCompact(route.pax2026)} · Freight: ${route.freight2025.toLocaleString("en-US")} MT`;
  growthEl.textContent =
    route.growth2019to2025 !== null ? `${formatPct(route.growth2019to2025, 1, true)} vs 2019` : "New Route";

  const canvas = document.getElementById("route-trend-chart");
  state.charts.routeTrend = renderRouteTrendChart(
    canvas,
    state.charts.routeTrend,
    route,
    state.routes.recentMonths
  );
}

function updateRouteExplorer() {
  // Sync hub pills
  document.querySelectorAll("#hub-pills .pill-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.hub === state.selectedAirport);
  });

  // Auto-switch NMI to 2026 YTD if user clicks NMI while in 2025 busiest/fastest mode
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
    listEl.innerHTML = `<div class="muted-small" style="padding:12px;">No corridors match this filter. Try switching to All India or clearing search.</div>`;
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
              <span class="route-cities">${escHtml(r.cityA)} to ${escHtml(r.cityB)}</span>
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
  renderSelectedRouteDetail(selectedRoute);
  if (state.map) {
    state.map.render({
      selectedAirport: state.selectedAirport,
      activeRoutes: list,
      selectedRouteId: selectedRoute ? selectedRoute.id : null,
    });
  }
}

function updateBlrSpotlight() {
  const canvas = document.getElementById("blr-spotlight-chart");
  state.charts.blrSpotlight = renderBlrSpotlightChart(
    canvas,
    state.charts.blrSpotlight,
    state.routes.blrSpotlight,
    state.blrRange
  );

  const r = state.meta.highlights.routes;
  document.getElementById("blr-key-stats").innerHTML = `
    <div class="spotlight-tile"><span>BLR 2016 -&gt; 2025</span><strong>+${r.blrGrowth2016to2025}%</strong></div>
    <div class="spotlight-tile"><span>BLR 2026 YTD</span><strong>${formatCompact(r.blrPax2026)}</strong></div>
    <div class="spotlight-tile"><span>BOM CSMIA 2026 YTD</span><strong>${formatCompact(r.bomPax2026)}</strong></div>
    <div class="spotlight-tile"><span>Navi Mumbai 2026 YTD</span><strong>${formatCompact(r.nmiPax2026)}</strong></div>`;

  document.getElementById("blr-callout-note").textContent =
    `In Jan-Oct 2026, Bengaluru (${formatCompact(r.blrPax2026)}) edged ahead of Mumbai's primary airport CSMIA (${formatCompact(r.bomPax2026)}) by ${formatCompact(r.blrPax2026 - r.bomPax2026)} domestic passengers. Simultaneously, Navi Mumbai Airport (NMI) absorbed ${formatCompact(r.nmiPax2026)} domestic passengers in its debut 10 months, pushing combined Mumbai metro domestic throughput to ${formatCompact(r.bomPax2026 + r.nmiPax2026)}.`;
}

function getHeatmapColor(val, maxVal) {
  if (val === null) return { bg: "", text: "" };
  if (val === 0) return { bg: "", text: "", isCovid: true };
  const ratio = Math.min(1, val / maxVal);
  if (ratio < 0.35) return { bg: "#172544", text: "#93c5fd" };
  if (ratio < 0.58) return { bg: "#1d4ed8", text: "#dbeafe" };
  if (ratio < 0.76) return { bg: "#0284c7", text: "#f0f9ff" };
  if (ratio < 0.9) return { bg: "#0d9488", text: "#f0fdfa" };
  return { bg: "#f59e0b", text: "#090d16" };
}

function renderHeatmap() {
  const grid = document.getElementById("heatmap-grid");
  const hoverBar = document.getElementById("heatmap-hover-bar");
  const maxVal = Math.max(...state.carriers.totalPax);

  const byYear = new Map(state.carriers.heatmap.map((r) => [r.year, r.months]));
  let html = `<div class="hm-head">Year</div>`;
  MONTH_NAMES.forEach((m) => {
    html += `<div class="hm-head">${m}</div>`;
  });

  state.carriers.heatmap.forEach((row) => {
    html += `<div class="hm-year">${row.year}</div>`;
    const prevMonths = byYear.get(String(Number(row.year) - 1)) || [];
    row.months.forEach((val, mIdx) => {
      if (val === null) {
        html += `<div class="hm-cell hm-empty">-</div>`;
        return;
      }
      const prev = prevMonths[mIdx];
      const yoy = prev && prev > 0 ? (((val - prev) / prev) * 100).toFixed(1) : "";
      const style = getHeatmapColor(val, maxVal);
      if (style.isCovid) {
        html += `<div class="hm-cell hm-covid" data-ym="${row.year}-${String(mIdx + 1).padStart(2, "0")}" data-val="0" data-yoy="${yoy}">0.0M</div>`;
      } else {
        html += `<div class="hm-cell" style="background:${style.bg};color:${style.text}" data-ym="${row.year}-${String(mIdx + 1).padStart(2, "0")}" data-val="${val}" data-yoy="${yoy}">${(val / 1e6).toFixed(1)}M</div>`;
      }
    });
  });

  grid.innerHTML = html;

  const showCell = (cell) => {
    const ym = cell.dataset.ym;
    if (!ym) return;
    const val = Number(cell.dataset.val);
    const yoy = cell.dataset.yoy;
    const yoyText = yoy ? ` · YoY: ${Number(yoy) >= 0 ? "+" : ""}${yoy}%` : "";
    const note = val === 0 ? " (National COVID aviation suspension)" : "";
    hoverBar.textContent = `${formatMonth(ym)}: ${formatExact(val)} scheduled domestic passengers${yoyText}${note}`;
  };

  grid.querySelectorAll(".hm-cell[data-ym]").forEach((cell) => {
    cell.addEventListener("mouseenter", () => showCell(cell));
    cell.addEventListener("click", () => showCell(cell));
  });
}

function renderAnalystAnswer(answer, modeLabel) {
  const out = document.getElementById("analyst-output");
  const statsHtml = (answer.stats || [])
    .map(
      (s) => `
      <div class="analyst-stat">
        <span>${escHtml(s.label)}</span>
        <strong>${escHtml(s.value)}</strong>
      </div>`
    )
    .join("");

  const bulletsHtml = (answer.bullets || []).map((b) => `<li>${escHtml(b)}</li>`).join("");

  const jumpBtn = answer.highlightRoute
    ? `<button class="jump-link-btn" type="button" data-jump-route="${escHtml(answer.highlightRoute)}">View ${escHtml(answer.highlightRoute)} on Map &rarr;</button>`
    : answer.highlightAirports?.length
      ? `<button class="jump-link-btn" type="button" data-jump-airport="${escHtml(answer.highlightAirports[0])}">Focus ${escHtml(answer.highlightAirports[0])} on Map &rarr;</button>`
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
      <span>Source: ${escHtml(answer.citation)}</span>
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
      updateRouteExplorer();
      document.getElementById("route-explorer").scrollIntoView({ behavior: "smooth" });
    });
  }

  const apBtn = out.querySelector("[data-jump-airport]");
  if (apBtn) {
    apBtn.addEventListener("click", () => {
      state.selectedAirport = apBtn.dataset.jumpAirport;
      updateRouteExplorer();
      document.getElementById("route-explorer").scrollIntoView({ behavior: "smooth" });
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
    renderAnalystAnswer(localAnswer, "Zero-Key Local Mode · Verified DGCA Stats");
    return;
  }

  const apiKey = window.sessionStorage.getItem("india_skies_gemini_key") || "";
  if (!apiKey) {
    renderAnalystAnswer(localAnswer, "Fallback to Local Mode (Add Gemini Key Above)");
    return;
  }

  const out = document.getElementById("analyst-output");
  out.innerHTML = `<p class="muted-small">Synthesizing grounded DGCA answer via Gemini 2.5 Flash...</p>`;

  try {
    const prompt = buildGeminiPrompt(question, localAnswer, state.meta);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 450 },
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error("Empty Gemini response");

    renderAnalystAnswer(
      {
        ...localAnswer,
        summary: text,
      },
      "Gemini 2.5 Flash · Grounded on DGCA JSON"
    );
  } catch (err) {
    renderAnalystAnswer(
      localAnswer,
      `Local Mode Fallback (Gemini request failed: ${err.message})`
    );
  }
}

function renderSources() {
  const s = state.meta.sources;
  const list = document.getElementById("source-list");
  list.innerHTML = `
    <li>
      <strong>DGCA Monthly Domestic Carrier Statistics</strong> (${s.domesticCarrier.range}, ${s.domesticCarrier.months} months)
      <a class="source-url" href="${s.domesticCarrier.url}" target="_blank" rel="noopener noreferrer">${s.domesticCarrier.url}</a>
    </li>
    <li>
      <strong>DGCA Monthly Domestic City-Pair Statistics</strong> (${s.domesticCity.range}, ${s.domesticCity.months} months)
      <a class="source-url" href="${s.domesticCity.url}" target="_blank" rel="noopener noreferrer">${s.domesticCity.url}</a>
    </li>
    <li>
      <strong>Ministry of Civil Aviation Daily Reports</strong> (${s.dailySummary.range}, ${formatExact(s.dailySummary.rows)} snapshots)
      <a class="source-url" href="${s.dailySummary.url}" target="_blank" rel="noopener noreferrer">${s.dailySummary.url}</a>
    </li>
    <li>
      <strong>Upstream Repository &amp; License:</strong>
      <a href="https://github.com/Vonter/india-aviation-traffic" target="_blank" rel="noopener noreferrer">Vonter/india-aviation-traffic</a> · ${escHtml(state.meta.license)}
    </li>`;
}

function wireInteractions() {
  // Spotlight story cards
  document.querySelectorAll(".story-card").forEach((card) => {
    card.addEventListener("click", () => {
      const story = card.dataset.story;
      if (story === "duopoly") {
        state.carrierMetric = "share";
        state.carrierRange = "all";
        document.querySelectorAll("[data-carrier-metric]").forEach((b) => b.classList.toggle("active", b.dataset.carrierMetric === "share"));
        document.querySelectorAll("[data-carrier-range]").forEach((b) => b.classList.toggle("active", b.dataset.carrierRange === "all"));
        updateCarrierChart();
        document.getElementById("market-share").scrollIntoView({ behavior: "smooth" });
      } else if (story === "blr-overtake") {
        state.blrRange = "zoom2526";
        document.querySelectorAll("[data-blr-range]").forEach((b) => b.classList.toggle("active", b.dataset.blrRange === "zoom2526"));
        updateBlrSpotlight();
        document.getElementById("blr-spotlight").scrollIntoView({ behavior: "smooth" });
      } else if (story === "blr-vns") {
        state.selectedAirport = "BLR";
        state.routeMode = "fastest";
        state.routeSearch = "";
        state.selectedRouteId = "BLR-VNS";
        document.getElementById("route-search").value = "";
        document.querySelectorAll("[data-route-mode]").forEach((b) => b.classList.toggle("active", b.dataset.routeMode === "fastest"));
        updateRouteExplorer();
        document.getElementById("route-explorer").scrollIntoView({ behavior: "smooth" });
      }
    });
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

  // Hub filter pills
  document.querySelectorAll("#hub-pills .pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedAirport = btn.dataset.hub;
      updateRouteExplorer();
    });
  });

  // Route ranking mode
  document.querySelectorAll("[data-route-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.routeMode = btn.dataset.routeMode;
      document.querySelectorAll("[data-route-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      updateRouteExplorer();
    });
  });

  // Route search
  document.getElementById("route-search").addEventListener("input", (e) => {
    state.routeSearch = e.target.value;
    updateRouteExplorer();
  });

  // BLR Spotlight toggle
  document.querySelectorAll("[data-blr-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.blrRange = btn.dataset.blrRange;
      document.querySelectorAll("[data-blr-range]").forEach((b) => b.classList.toggle("active", b === btn));
      updateBlrSpotlight();
    });
  });

  // AI Mode toggle & Gemini key handlers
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
      geminiStatus.textContent = "Please paste a valid Gemini API key first.";
      return;
    }
    window.sessionStorage.setItem("india_skies_gemini_key", val);
    geminiInput.value = "";
    geminiStatus.textContent = "Gemini API key saved in browser sessionStorage. Submit any question below.";
  });

  document.getElementById("gemini-clear-btn").addEventListener("click", () => {
    window.sessionStorage.removeItem("india_skies_gemini_key");
    geminiInput.value = "";
    geminiStatus.textContent = "Key cleared. Queries will fall back to Zero-Key Local Mode.";
  });

  // Analyst form & quick prompt chips
  const analystInput = document.getElementById("analyst-input");
  document.getElementById("analyst-form").addEventListener("submit", (e) => {
    e.preventDefault();
    runAnalyst(analystInput.value);
  });

  document.querySelectorAll("#prompt-chips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const prompt = chip.dataset.prompt;
      analystInput.value = prompt;
      runAnalyst(prompt);
    });
  });
}

async function init() {
  const [meta, carriers, routes] = await Promise.all([
    fetch("./data/meta.json").then((r) => r.json()),
    fetch("./data/carriers.json").then((r) => r.json()),
    fetch("./data/routes.json").then((r) => r.json()),
  ]);

  state.meta = meta;
  state.carriers = carriers;
  state.routes = routes;

  renderHeroKpis();
  updateCarrierChart();

  state.map = new IndiaRouteMap("india-map", routes, {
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
  updateBlrSpotlight();
  renderHeatmap();
  renderSources();
  wireInteractions();

  // Pre-populate AI Analyst with a compelling default question
  const defaultPrompt = "How did BLR-DEL grow?";
  document.getElementById("analyst-input").value = defaultPrompt;
  runAnalyst(defaultPrompt);
}

init().catch((err) => {
  console.error("Failed to initialize India Skies:", err);
  const pill = document.getElementById("coverage-pill");
  if (pill) pill.textContent = "Data load error";
});
