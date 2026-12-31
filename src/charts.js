import { formatCompact, formatMonth } from "./format.js";

const GRID_COLOR = "rgba(148, 163, 184, 0.12)";
const TICK_COLOR = "#94a3b8";

function getRangeIndices(months, rangeKey) {
  if (rangeKey === "postcovid") {
    return months.map((m, i) => (m >= "2022-01" ? i : -1)).filter((i) => i >= 0);
  }
  if (rangeKey === "precovid") {
    return months.map((m, i) => (m <= "2019-12" ? i : -1)).filter((i) => i >= 0);
  }
  return months.map((_, i) => i);
}

export function renderCarrierChart(canvas, existingChart, carriersData, { metric = "share", range = "all" }) {
  if (existingChart) existingChart.destroy();

  const indices = getRangeIndices(carriersData.months, range);
  const labels = indices.map((i) => carriersData.months[i]);

  const showIds =
    metric === "plf"
      ? ["indigo", "akasa_air", "air_india", "air_india_express", "spicejet", "vistara"]
      : ["indigo", "air_india", "air_india_express", "akasa_air", "spicejet", "vistara", "go_first", "jet_airways"];

  const datasets = showIds
    .map((id) => carriersData.airlines.find((a) => a.id === id))
    .filter(Boolean)
    .map((al) => {
      const series = indices.map((i) => {
        if (metric === "share") {
          return carriersData.totalPax[i] === 0 ? null : al.share[i];
        }
        if (metric === "pax") return al.pax[i];
        return al.plf[i];
      });
      const hasAny = series.some((v) => v !== null && v > 0);
      if (!hasAny) return null;
      return {
        label: al.name,
        data: series,
        borderColor: al.color,
        backgroundColor: `${al.color}22`,
        borderWidth: al.id === "indigo" || al.id === "akasa_air" ? 2.6 : 1.9,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.22,
        fill: metric === "share" && al.id === "indigo",
        spanGaps: false,
      };
    })
    .filter(Boolean);

  return new window.Chart(canvas, {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          labels: {
            color: "#cbd5e1",
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 8,
            font: { size: 11.5, family: "Plus Jakarta Sans" },
          },
        },
        tooltip: {
          backgroundColor: "rgba(9, 15, 29, 0.95)",
          borderColor: "rgba(56, 189, 248, 0.4)",
          borderWidth: 1,
          titleColor: "#f8fafc",
          bodyColor: "#e2e8f0",
          padding: 10,
          callbacks: {
            title: (items) => (items[0] ? formatMonth(items[0].label) : ""),
            label: (ctx) => {
              const v = ctx.parsed.y;
              if (v === null || v === undefined) return `${ctx.dataset.label}: N/A`;
              if (metric === "pax") return `${ctx.dataset.label}: ${formatCompact(v)}`;
              return `${ctx.dataset.label}: ${v.toFixed(1)}%`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: TICK_COLOR,
            maxTicksLimit: 12,
            callback(_, idx) {
              const ym = labels[idx];
              return ym ? ym.slice(0, 7) : "";
            },
          },
        },
        y: {
          min: metric === "plf" ? 45 : 0,
          max: metric === "plf" ? 100 : undefined,
          grid: { color: GRID_COLOR },
          ticks: {
            color: TICK_COLOR,
            callback: (val) => (metric === "pax" ? formatCompact(val) : `${val}%`),
          },
        },
      },
    },
  });
}

export function renderRouteTrendChart(canvas, existingChart, route, recentMonths) {
  if (existingChart) existingChart.destroy();
  if (!route) return null;

  return new window.Chart(canvas, {
    type: "line",
    data: {
      labels: recentMonths,
      datasets: [
        {
          label: `${route.a} <-> ${route.b}`,
          data: route.monthlyRecent,
          borderColor: "#f59e0b",
          backgroundColor: "rgba(245, 158, 11, 0.16)",
          borderWidth: 2.3,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.25,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(9, 15, 29, 0.95)",
          borderColor: "rgba(245, 158, 11, 0.5)",
          borderWidth: 1,
          callbacks: {
            title: (items) => (items[0] ? formatMonth(items[0].label) : ""),
            label: (ctx) => `Passengers: ${formatCompact(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: TICK_COLOR, maxTicksLimit: 6, font: { size: 10.5 } },
        },
        y: {
          beginAtZero: true,
          grid: { color: GRID_COLOR },
          ticks: {
            color: TICK_COLOR,
            maxTicksLimit: 4,
            font: { size: 10.5 },
            callback: (v) => formatCompact(v),
          },
        },
      },
    },
  });
}

export function renderBlrSpotlightChart(canvas, existingChart, blrSpotlight, rangeMode = "zoom2526") {
  if (existingChart) existingChart.destroy();

  const allMonths = blrSpotlight.months;
  const indices =
    rangeMode === "zoom2526"
      ? allMonths.map((m, i) => (m >= "2025-01" ? i : -1)).filter((i) => i >= 0)
      : allMonths.map((_, i) => i);

  const labels = indices.map((i) => allMonths[i]);
  const seriesDef = [
    { code: "DEL", label: "Delhi (DEL)", color: "#64748b", width: 1.8, dash: [4, 4] },
    { code: "BLR", label: "Bengaluru (BLR)", color: "#38bdf8", width: 3.0, dash: [] },
    { code: "BOM", label: "Mumbai CSMIA (BOM)", color: "#f59e0b", width: 2.5, dash: [] },
    { code: "HYD", label: "Hyderabad (HYD)", color: "#a78bfa", width: 1.8, dash: [] },
    { code: "NMI", label: "Navi Mumbai (NMI)", color: "#10b981", width: 2.4, dash: [] },
  ];

  const datasets = seriesDef.map((s) => ({
    label: s.label,
    data: indices.map((i) => {
      const v = blrSpotlight.monthlyComparison[s.code][i];
      if (s.code === "NMI" && v === 0) return null;
      return v;
    }),
    borderColor: s.color,
    backgroundColor: `${s.color}18`,
    borderWidth: s.width,
    borderDash: s.dash,
    pointRadius: rangeMode === "zoom2526" ? 2.5 : 0,
    pointHoverRadius: 5,
    tension: 0.22,
    fill: s.code === "BLR",
  }));

  return new window.Chart(canvas, {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          labels: {
            color: "#cbd5e1",
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 8,
            font: { size: 11.5, family: "Plus Jakarta Sans" },
          },
        },
        tooltip: {
          backgroundColor: "rgba(9, 15, 29, 0.95)",
          borderColor: "rgba(56, 189, 248, 0.45)",
          borderWidth: 1,
          callbacks: {
            title: (items) => (items[0] ? formatMonth(items[0].label) : ""),
            label: (ctx) =>
              ctx.parsed.y === null ? `${ctx.dataset.label}: Pre-launch` : `${ctx.dataset.label}: ${formatCompact(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: TICK_COLOR, maxTicksLimit: 11 },
        },
        y: {
          beginAtZero: true,
          grid: { color: GRID_COLOR },
          ticks: {
            color: TICK_COLOR,
            callback: (v) => formatCompact(v),
          },
        },
      },
    },
  });
}
