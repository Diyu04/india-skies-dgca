import { formatCompact, formatExact, formatMonth, MONTH_NAMES } from "./format.js";

const EDITORIAL_PALETTE = {
  indigo: "#1b4dff",
  air_india: "#e64825",
  air_india_express: "#f97316",
  akasa_air: "#7c3aed",
  spicejet: "#eab308",
  vistara: "#9333ea",
  airasia_india: "#ec4899",
  go_first: "#06b6d4",
  jet_airways: "#0f766e",
  others: "#94a3b8",
};

function getRangeIndices(months, rangeKey) {
  if (rangeKey === "postcovid") {
    return months.map((m, i) => (m >= "2022-01" ? i : -1)).filter((i) => i >= 0);
  }
  if (rangeKey === "precovid") {
    return months.map((m, i) => (m <= "2019-12" ? i : -1)).filter((i) => i >= 0);
  }
  return months.map((_, i) => i);
}

export function renderCarrierChart(containerEl, existingChart, carriersData, { metric = "share", range = "all" }) {
  const chart = existingChart || window.echarts.init(containerEl, null, { renderer: "canvas" });
  const indices = getRangeIndices(carriersData.months, range);
  const labels = indices.map((i) => carriersData.months[i]);

  const isRiver = metric === "share";
  const showIds =
    metric === "plf"
      ? ["akasa_air", "indigo", "air_india", "air_india_express", "spicejet", "vistara"]
      : isRiver
        ? ["indigo", "air_india", "air_india_express", "akasa_air", "vistara", "spicejet", "go_first", "jet_airways", "airasia_india", "others"]
        : ["indigo", "air_india", "air_india_express", "akasa_air", "spicejet", "vistara", "go_first", "jet_airways"];

  const isNarrow = typeof window !== "undefined" && window.innerWidth < 600;
  const rawEvents = isNarrow
    ? [
        { ym: "2020-04", label: "COVID 0" },
        { ym: "2024-11", label: "Vistara Merger" },
      ]
    : [
        { ym: "2019-04", label: "Jet Exit" },
        { ym: "2020-04", label: "COVID 0" },
        { ym: "2022-08", label: "Akasa" },
        { ym: "2023-05", label: "Go First" },
        { ym: "2024-11", label: "Vistara Merger" },
      ];
  const milestoneEvents = rawEvents
    .filter((ev) => labels.includes(ev.ym))
    .map((ev) => ({
      xAxis: ev.ym,
      label: {
        formatter: ev.label,
        color: "#0d1321",
        backgroundColor: "rgba(255, 253, 248, 0.92)",
        borderColor: "rgba(13, 19, 33, 0.25)",
        borderWidth: 1,
        borderRadius: 4,
        padding: [2, 5],
        fontSize: 9.5,
        fontFamily: "JetBrains Mono",
        fontWeight: 700,
      },
      lineStyle: {
        color: ev.ym === "2020-04" ? "#e64825" : "rgba(13, 19, 33, 0.35)",
        type: "dashed",
        width: 1.2,
      },
    }));

  const series = showIds
    .map((id, idx) => {
      const al = carriersData.airlines.find((a) => a.id === id);
      if (!al) return null;
      const color = EDITORIAL_PALETTE[id] || al.color;
      const data = indices.map((i) => {
        if (isRiver || metric === "lines") {
          return carriersData.totalPax[i] === 0 ? null : al.share[i];
        }
        if (metric === "pax") return al.pax[i];
        return al.plf[i];
      });
      if (!data.some((v) => v !== null && v > 0)) return null;

      return {
        name: al.name,
        type: "line",
        stack: isRiver ? "market" : undefined,
        smooth: 0.2,
        showSymbol: false,
        symbolSize: 6,
        lineStyle: {
          width: isRiver ? 1.0 : id === "indigo" || id === "akasa_air" ? 2.8 : 2.0,
          color,
        },
        itemStyle: { color },
        areaStyle: isRiver
          ? { opacity: 0.88, color }
          : undefined,
        emphasis: { focus: "series" },
        markLine: idx === 0 && milestoneEvents.length
          ? { symbol: ["none", "none"], silent: true, data: milestoneEvents }
          : undefined,
        data,
      };
    })
    .filter(Boolean);

  chart.setOption(
    {
      animationDuration: 550,
      color: series.map((s) => s.itemStyle.color),
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(13, 19, 33, 0.96)",
        borderColor: "rgba(230, 72, 37, 0.55)",
        textStyle: { color: "#f8fafc", fontFamily: "Space Grotesk", fontSize: 12 },
        axisPointer: { type: "line", lineStyle: { color: "#e64825", width: 1.2 } },
        formatter: (params) => {
          if (!params || !params.length) return "";
          const head = `<div style="font-family:JetBrains Mono;font-weight:700;margin-bottom:5px;color:#fbbf24">${formatMonth(params[0].axisValue)}</div>`;
          const rows = params
            .filter((p) => p.value !== null && p.value !== undefined && p.value > 0)
            .sort((a, b) => b.value - a.value)
            .slice(0, 7)
            .map((p) => {
              const formatted = metric === "pax" ? formatCompact(p.value) : `${Number(p.value).toFixed(1)}%`;
              return `<div style="display:flex;justify-content:space-between;gap:14px"><span>${p.marker}${p.seriesName}</span><strong style="font-family:JetBrains Mono">${formatted}</strong></div>`;
            })
            .join("");
          return head + (rows || "<span>0 scheduled domestic flights (COVID lockdown)</span>");
        },
      },
      legend: {
        type: "scroll",
        top: 0,
        left: 0,
        right: 0,
        itemGap: 12,
        icon: "roundRect",
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: "#3a4559", fontFamily: "Space Grotesk", fontSize: 11 },
      },
      grid: { left: 46, right: 14, top: 44, bottom: 52 },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: labels,
        axisLine: { lineStyle: { color: "rgba(13, 19, 33, 0.25)" } },
        axisLabel: { color: "#667085", fontFamily: "JetBrains Mono", fontSize: 10.5 },
      },
      yAxis: {
        type: "value",
        min: metric === "plf" ? 45 : 0,
        max: isRiver || metric === "plf" ? 100 : undefined,
        splitLine: { lineStyle: { color: "rgba(13, 19, 33, 0.08)", type: "dashed" } },
        axisLabel: {
          color: "#667085",
          fontFamily: "JetBrains Mono",
          fontSize: 10.5,
          formatter: (v) => (metric === "pax" ? formatCompact(v) : `${v}%`),
        },
      },
      dataZoom: [
        {
          type: "slider",
          height: 20,
          bottom: 6,
          borderColor: "rgba(13, 19, 33, 0.16)",
          backgroundColor: "#f6f3ec",
          fillerColor: "rgba(27, 77, 255, 0.16)",
          handleStyle: { color: "#0d1321", borderColor: "#0d1321" },
          textStyle: { color: "#667085", fontFamily: "JetBrains Mono", fontSize: 10 },
        },
      ],
      series,
    },
    true
  );

  return chart;
}

export function renderHhiGauge(containerEl, existingChart, hhi2026, hhi2015) {
  const chart = existingChart || window.echarts.init(containerEl, null, { renderer: "canvas" });
  chart.setOption({
    series: [
      {
        type: "gauge",
        startAngle: 185,
        endAngle: -5,
        min: 0,
        max: 6000,
        radius: "100%",
        center: ["50%", "60%"],
        progress: { show: false },
        axisLine: {
          lineStyle: {
            width: 13,
            color: [
              [1500 / 6000, "#0f9d76"],
              [2500 / 6000, "#f59e0b"],
              [1, "#e64825"],
            ],
          },
        },
        pointer: {
          length: "58%",
          width: 4,
          itemStyle: { color: "#0d1321" },
        },
        anchor: {
          show: true,
          size: 8,
          itemStyle: { color: "#0d1321" },
        },
        axisTick: { show: false },
        splitLine: {
          length: 8,
          distance: -13,
          lineStyle: { color: "#fffdf8", width: 2 },
        },
        axisLabel: {
          distance: 14,
          color: "#667085",
          fontFamily: "JetBrains Mono",
          fontSize: 9,
          formatter: (v) => (v === 0 || v === 2500 || v === 6000 ? `${v}` : ""),
        },
        title: {
          offsetCenter: [0, "58%"],
          color: "#667085",
          fontFamily: "JetBrains Mono",
          fontSize: 9.5,
        },
        detail: {
          valueAnimation: true,
          offsetCenter: [0, "34%"],
          fontFamily: "Fraunces",
          fontSize: 22,
          fontWeight: 800,
          color: "#e64825",
          formatter: (v) => `${Math.round(v).toLocaleString("en-US")}`,
        },
        data: [{ value: hhi2026, name: `2015: ${hhi2015.toLocaleString("en-US")} · DOJ Alert >2,500` }],
      },
    ],
  });
  return chart;
}

export function renderRouteTrendChart(containerEl, existingChart, route, recentMonths) {
  const chart = existingChart || window.echarts.init(containerEl, null, { renderer: "canvas" });
  if (!route) return chart;

  chart.setOption(
    {
      animationDuration: 450,
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(13, 19, 33, 0.95)",
        borderColor: "#e64825",
        textStyle: { color: "#f8fafc", fontFamily: "JetBrains Mono", fontSize: 11 },
        formatter: (params) => {
          const p = params[0];
          return p ? `${formatMonth(p.axisValue)}<br/><strong>${formatExact(p.value)} pax</strong>` : "";
        },
      },
      grid: { left: 10, right: 10, top: 24, bottom: 18 },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: recentMonths,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: "#6c778b",
          fontFamily: "JetBrains Mono",
          fontSize: 8.5,
          interval: 11,
        },
      },
      yAxis: {
        type: "value",
        show: false,
      },
      series: [
        {
          name: `${route.a}-${route.b}`,
          type: "line",
          smooth: 0.28,
          symbol: "circle",
          symbolSize: 4,
          showSymbol: false,
          lineStyle: { color: "#e64825", width: 2.5 },
          itemStyle: { color: "#e64825" },
          areaStyle: {
            color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "rgba(230, 72, 37, 0.32)" },
              { offset: 1, color: "rgba(230, 72, 37, 0.02)" },
            ]),
          },
          markPoint: {
            symbol: "roundRect",
            symbolSize: [54, 18],
            symbolOffset: [0, -12],
            label: {
              fontFamily: "JetBrains Mono",
              fontSize: 9,
              fontWeight: 700,
              color: "#fff",
              formatter: (p) => formatCompact(p.value),
            },
            itemStyle: { color: "#0d1321" },
            data: [{ type: "max", name: "Peak" }],
          },
          data: route.monthlyRecent,
        },
      ],
    },
    true
  );

  return chart;
}

export function renderBlrSpotlightChart(containerEl, existingChart, blrSpotlight, rangeMode = "zoom2526") {
  const chart = existingChart || window.echarts.init(containerEl, null, { renderer: "canvas" });
  const allMonths = blrSpotlight.months;
  const indices =
    rangeMode === "zoom2526"
      ? allMonths.map((m, i) => (m >= "2025-01" ? i : -1)).filter((i) => i >= 0)
      : allMonths.map((_, i) => i);

  const labels = indices.map((i) => allMonths[i]);

  const series = [
    {
      name: "Delhi (DEL)",
      type: "line",
      smooth: 0.2,
      showSymbol: false,
      lineStyle: { color: "#64748b", width: 1.8, type: "dashed" },
      itemStyle: { color: "#64748b" },
      data: indices.map((i) => blrSpotlight.monthlyComparison.DEL[i]),
    },
    {
      name: "Bengaluru (BLR)",
      type: "line",
      smooth: 0.22,
      symbolSize: 6,
      showSymbol: rangeMode === "zoom2526",
      lineStyle: { color: "#1b4dff", width: 3.2 },
      itemStyle: { color: "#1b4dff" },
      areaStyle: {
        color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: "rgba(27, 77, 255, 0.2)" },
          { offset: 1, color: "rgba(27, 77, 255, 0.01)" },
        ]),
      },
      markArea:
        rangeMode === "zoom2526"
          ? {
              silent: true,
              itemStyle: { color: "rgba(27, 77, 255, 0.07)" },
              label: {
                show: true,
                position: "insideTop",
                color: "#1b4dff",
                fontFamily: "JetBrains Mono",
                fontSize: 10,
                fontWeight: 700,
              },
              data: [[{ name: "2026: BLR > BOM CSMIA", xAxis: "2026-04" }, { xAxis: "2026-10" }]],
            }
          : undefined,
      data: indices.map((i) => blrSpotlight.monthlyComparison.BLR[i]),
    },
    {
      name: "Mumbai CSMIA (BOM)",
      type: "line",
      smooth: 0.22,
      symbolSize: 5,
      showSymbol: rangeMode === "zoom2526",
      lineStyle: { color: "#e64825", width: 2.5 },
      itemStyle: { color: "#e64825" },
      data: indices.map((i) => blrSpotlight.monthlyComparison.BOM[i]),
    },
    {
      name: "Hyderabad (HYD)",
      type: "line",
      smooth: 0.22,
      showSymbol: false,
      lineStyle: { color: "#7c3aed", width: 1.9 },
      itemStyle: { color: "#7c3aed" },
      data: indices.map((i) => blrSpotlight.monthlyComparison.HYD[i]),
    },
    {
      name: "Navi Mumbai (NMI)",
      type: "bar",
      barMaxWidth: 18,
      itemStyle: {
        color: "#0f9d76",
        borderRadius: [4, 4, 0, 0],
        opacity: 0.85,
      },
      data: indices.map((i) => {
        const v = blrSpotlight.monthlyComparison.NMI[i];
        return v === 0 ? null : v;
      }),
    },
  ];

  chart.setOption(
    {
      animationDuration: 550,
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(13, 19, 33, 0.96)",
        borderColor: "rgba(27, 77, 255, 0.55)",
        textStyle: { color: "#f8fafc", fontFamily: "Space Grotesk", fontSize: 12 },
        formatter: (params) => {
          if (!params || !params.length) return "";
          const head = `<div style="font-family:JetBrains Mono;font-weight:700;margin-bottom:5px;color:#fbbf24">${formatMonth(params[0].axisValue)}</div>`;
          const rows = params
            .filter((p) => p.value !== null && p.value !== undefined)
            .map(
              (p) =>
                `<div style="display:flex;justify-content:space-between;gap:14px"><span>${p.marker}${p.seriesName}</span><strong style="font-family:JetBrains Mono">${formatCompact(p.value)}</strong></div>`
            )
            .join("");
          return head + rows;
        },
      },
      legend: {
        type: "scroll",
        top: 0,
        left: 0,
        right: 0,
        textStyle: { color: "#3a4559", fontFamily: "Space Grotesk", fontSize: 11 },
      },
      grid: { left: 50, right: 14, top: 38, bottom: 28 },
      xAxis: {
        type: "category",
        data: labels,
        axisLine: { lineStyle: { color: "rgba(13, 19, 33, 0.25)" } },
        axisLabel: { color: "#667085", fontFamily: "JetBrains Mono", fontSize: 10.5 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "rgba(13, 19, 33, 0.08)", type: "dashed" } },
        axisLabel: {
          color: "#667085",
          fontFamily: "JetBrains Mono",
          fontSize: 10.5,
          formatter: (v) => formatCompact(v),
        },
      },
      series,
    },
    true
  );

  return chart;
}

export function renderSeasonalClock(containerEl, existingChart, carriersData) {
  const chart = existingChart || window.echarts.init(containerEl, null, { renderer: "canvas" });
  const targetYears = new Set(["2023", "2024", "2025"]);
  const sums = Array(12).fill(0);
  const counts = Array(12).fill(0);
  for (const row of carriersData.heatmap) {
    if (!targetYears.has(row.year)) continue;
    row.months.forEach((v, i) => {
      if (v !== null && v > 0) {
        sums[i] += v;
        counts[i] += 1;
      }
    });
  }
  const avg2325 = sums.map((s, i) => (counts[i] ? Math.round(s / counts[i]) : 0));
  const row2025 = carriersData.heatmap.find((r) => r.year === "2025")?.months || [];
  const row2026 = carriersData.heatmap.find((r) => r.year === "2026")?.months || [];

  chart.setOption(
    {
      animationDuration: 650,
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(13, 19, 33, 0.96)",
        borderColor: "#e64825",
        textStyle: { color: "#f8fafc", fontFamily: "Space Grotesk", fontSize: 12 },
        formatter: (p) =>
          `<strong style="color:#fbbf24">${p.name} · ${p.seriesName}</strong><br/>${formatCompact(p.value)} domestic flyers`,
      },
      legend: {
        bottom: 4,
        textStyle: { color: "#3a4559", fontFamily: "Space Grotesk", fontSize: 11.5 },
      },
      polar: { radius: ["18%", "76%"], center: ["50%", "47%"] },
      angleAxis: {
        type: "category",
        data: MONTH_NAMES,
        startAngle: 90,
        axisLine: { lineStyle: { color: "rgba(13, 19, 33, 0.2)" } },
        axisLabel: { color: "#0d1321", fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: 11 },
      },
      radiusAxis: {
        min: 9_000_000,
        max: 16_000_000,
        splitNumber: 3,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: "rgba(13, 19, 33, 0.1)", type: "dashed" } },
        axisLabel: {
          color: "#6c778b",
          fontFamily: "JetBrains Mono",
          fontSize: 9.5,
          formatter: (v) => `${(v / 1e6).toFixed(0)}M`,
        },
      },
      series: [
        {
          name: "2023–25 Avg",
          type: "bar",
          coordinateSystem: "polar",
          roundCap: true,
          itemStyle: {
            color: (p) => {
              const v = p.value;
              if (v >= 13_800_000) return "#e64825";
              if (v >= 13_000_000) return "#f59e0b";
              return "#1b4dff";
            },
            opacity: 0.88,
          },
          data: avg2325,
        },
        {
          name: "2026 Actual",
          type: "line",
          coordinateSystem: "polar",
          smooth: true,
          symbolSize: 7,
          lineStyle: { color: "#0d1321", width: 2.5 },
          itemStyle: { color: "#0d1321" },
          data: row2026.map((v) => (v === null ? null : v)),
        },
        {
          name: "2025 Actual",
          type: "line",
          coordinateSystem: "polar",
          smooth: true,
          showSymbol: false,
          lineStyle: { color: "#0f9d76", width: 1.8, type: "dashed" },
          itemStyle: { color: "#0f9d76" },
          data: row2025,
        },
      ],
    },
    true
  );

  return chart;
}

export function renderSeasonalHeatmap(containerEl, existingChart, carriersData) {
  const chart = existingChart || window.echarts.init(containerEl, null, { renderer: "canvas" });
  const years = carriersData.heatmap.map((r) => r.year);
  const byYear = new Map(carriersData.heatmap.map((r) => [r.year, r.months]));

  const data = [];
  let maxVal = 0;
  years.forEach((yr, yIdx) => {
    const row = byYear.get(yr);
    const prev = byYear.get(String(Number(yr) - 1)) || [];
    row.forEach((val, mIdx) => {
      if (val === null) return;
      if (val > maxVal) maxVal = val;
      const prevVal = prev[mIdx];
      const yoy = prevVal && prevVal > 0 ? (((val - prevVal) / prevVal) * 100).toFixed(1) : null;
      data.push({
        value: [mIdx, yIdx, val],
        ym: `${yr}-${String(mIdx + 1).padStart(2, "0")}`,
        yoy,
        itemStyle:
          val === 0
            ? { color: "#0d1321", borderColor: "#f59e0b", borderWidth: 1.5 }
            : undefined,
        label: val === 0 ? { color: "#fbbf24" } : val >= 13_500_000 ? { color: "#fffdf8" } : undefined,
      });
    });
  });

  chart.setOption(
    {
      animationDuration: 550,
      tooltip: {
        position: "top",
        backgroundColor: "rgba(13, 19, 33, 0.96)",
        borderColor: "#e64825",
        textStyle: { color: "#f8fafc", fontFamily: "Space Grotesk", fontSize: 12 },
        formatter: (p) => {
          const val = p.data.value[2];
          const yoyStr = p.data.yoy !== null ? ` · YoY: ${Number(p.data.yoy) >= 0 ? "+" : ""}${p.data.yoy}%` : "";
          const note = val === 0 ? `<br/><span style="color:#fbbf24">National COVID aviation suspension</span>` : "";
          return `<strong style="color:#fbbf24">${formatMonth(p.data.ym)}</strong><br/>${formatExact(val)} passengers${yoyStr}${note}`;
        },
      },
      grid: { left: 54, right: 98, top: 24, bottom: 26 },
      xAxis: {
        type: "category",
        data: MONTH_NAMES,
        position: "top",
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#0d1321", fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: 11 },
      },
      yAxis: {
        type: "category",
        data: years,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#0d1321", fontFamily: "JetBrains Mono", fontWeight: 700, fontSize: 11 },
      },
      visualMap: {
        min: 0,
        max: Math.ceil(maxVal / 1e6) * 1e6,
        calculable: true,
        orient: "vertical",
        right: 10,
        top: "middle",
        itemHeight: 280,
        formatter: (v) => `${(v / 1e6).toFixed(0)}M`,
        text: ["16M", "0M"],
        textStyle: { color: "#0d1321", fontFamily: "JetBrains Mono", fontSize: 10 },
        inRange: {
          color: ["#f1ece1", "#fde68a", "#f59e0b", "#ea580c", "#b91c1c"],
        },
      },
      series: [
        {
          name: "Domestic Passengers",
          type: "heatmap",
          data,
          label: {
            show: true,
            fontFamily: "JetBrains Mono",
            fontSize: 10,
            fontWeight: 700,
            formatter: (p) => {
              const v = p.data.value[2];
              return v === 0 ? "0.0M" : `${(v / 1e6).toFixed(1)}M`;
            },
            color: "#0d1321",
          },
          itemStyle: {
            borderColor: "#fffdf8",
            borderWidth: 2.5,
            borderRadius: 5,
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowColor: "rgba(13, 19, 33, 0.35)",
              borderColor: "#0d1321",
              borderWidth: 2,
            },
          },
        },
      ],
    },
    true
  );

  return chart;
}
