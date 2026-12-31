import { formatCompact, formatPct } from "./format.js";

// Crisp SVG airplane silhouette path for Apache ECharts animated route trails
const PLANE_PATH =
  "path://M1705.06,1318.313v-89.254l-319.9-221.799l0.073-208.063c0.521-84.662-26.629-121.796-63.961-121.491c-37.332-0.305-64.482,36.829-63.961,121.491l0.073,208.063l-319.9,221.799v89.254l330.343-157.288l12.238,241.308l-134.449,92.931l0.531,42.034l175.125-42.917l175.125,42.917l0.531-42.034l-134.449-92.931l12.238-241.308L1705.06,1318.313z";

const HERO_LABELED = new Set(["DEL", "BOM", "BLR", "HYD", "CCU", "MAA", "VNS", "GOA", "AMD", "GAU"]);
const FULL_LABELED = new Set(["DEL", "BOM", "BLR", "HYD", "CCU", "MAA", "AMD", "GOA", "GAU", "COK", "VNS", "SXR", "JAI"]);

function buildGeoConfig(roam = false, zoom = 1.18) {
  return {
    map: "india",
    roam,
    zoom,
    center: [82.5, 22.3],
    scaleLimit: { min: 1.0, max: 4.5 },
    itemStyle: {
      areaColor: "#142038",
      borderColor: "rgba(125, 211, 252, 0.32)",
      borderWidth: 0.9,
      shadowColor: "rgba(2, 6, 23, 0.55)",
      shadowBlur: 12,
    },
    emphasis: {
      label: { show: false },
      itemStyle: {
        areaColor: "#1d3154",
        borderColor: "rgba(125, 211, 252, 0.65)",
      },
    },
  };
}

export function createHeroFlightMap(containerEl, routesData, { onPickHub }) {
  const chart = window.echarts.init(containerEl, null, { renderer: "canvas" });
  const airportMap = new Map(routesData.airports.map((a) => [a.code, a]));

  const topCorridors = routesData.routes
    .slice()
    .sort((a, b) => b.pax2025 - a.pax2025)
    .slice(0, 20);

  const blrVns = routesData.routes.find((r) => r.id === "BLR-VNS");
  if (blrVns && !topCorridors.some((r) => r.id === "BLR-VNS")) {
    topCorridors.push(blrVns);
  }

  const normalLines = [];
  const featuredLines = [];
  for (const r of topCorridors) {
    const a = airportMap.get(r.a);
    const b = airportMap.get(r.b);
    if (!a || !b) continue;
    const item = {
      name: `${r.a} <-> ${r.b}`,
      routeId: r.id,
      pax2025: r.pax2025,
      growth: r.growth2019to2025,
      coords: [
        [a.lng, a.lat],
        [b.lng, b.lat],
      ],
    };
    if (r.id === "BLR-VNS" || r.id === "BLR-DEL" || r.id === "BLR-BOM") {
      featuredLines.push(item);
    } else {
      normalLines.push(item);
    }
  }

  const maxPax = Math.max(1, ...routesData.airports.map((a) => a.pax2025 || a.pax2026 || 1));
  const hubPoints = routesData.airports.slice(0, 30).map((ap) => {
    const vol = ap.pax2025 || ap.pax2026 || 0;
    const isBlr = ap.code === "BLR";
    return {
      name: ap.code,
      city: ap.name,
      pax2025: ap.pax2025,
      pax2026: ap.pax2026,
      value: [ap.lng, ap.lat, vol],
      symbolSize: isBlr ? 13 : 5 + Math.sqrt(vol / maxPax) * 8,
      itemStyle: {
        color: isBlr ? "#f59e0b" : ap.code === "VNS" ? "#34d399" : "#38bdf8",
        shadowBlur: isBlr ? 16 : 8,
        shadowColor: isBlr ? "#f59e0b" : "#38bdf8",
      },
      label: {
        show: HERO_LABELED.has(ap.code),
        formatter: ap.code,
        position: ap.code === "BOM" || ap.code === "GOA" || ap.code === "AMD" ? "left" : "right",
        distance: 5,
        color: isBlr ? "#fde68a" : "#e2e8f0",
        fontFamily: "JetBrains Mono",
        fontWeight: 700,
        fontSize: isBlr ? 11 : 9.5,
      },
    };
  });

  chart.setOption({
    backgroundColor: "transparent",
    tooltip: {
      trigger: "item",
      backgroundColor: "rgba(9, 16, 31, 0.96)",
      borderColor: "rgba(56, 189, 248, 0.55)",
      textStyle: { color: "#f8fafc", fontFamily: "Space Grotesk", fontSize: 12 },
      formatter: (p) => {
        if (p.seriesType === "lines") {
          const g = p.data.growth !== null ? ` (${formatPct(p.data.growth, 1, true)} vs 2019)` : "";
          return `<strong>${p.data.name}</strong><br/>2025 Traffic: ${formatCompact(p.data.pax2025)}${g}`;
        }
        if (p.data && p.data.city) {
          return `<strong>${p.data.name} · ${p.data.city}</strong><br/>2025: ${formatCompact(p.data.pax2025)} · 2026 YTD: ${formatCompact(p.data.pax2026)}<br/><span style="color:#7dd3fc">Click to inspect hub</span>`;
        }
        return "";
      },
    },
    geo: buildGeoConfig(false, 1.18),
    series: [
      {
        name: "Trunk Corridors",
        type: "lines",
        coordinateSystem: "geo",
        zlevel: 1,
        effect: {
          show: true,
          period: 6,
          trailLength: 0.35,
          color: "#7dd3fc",
          symbolSize: 3,
        },
        lineStyle: {
          color: "#38bdf8",
          width: 1.1,
          opacity: 0.35,
          curveness: 0.22,
        },
        data: normalLines,
      },
      {
        name: "BLR Spotlight Corridors",
        type: "lines",
        coordinateSystem: "geo",
        zlevel: 2,
        effect: {
          show: true,
          period: 4.4,
          trailLength: 0.12,
          symbol: PLANE_PATH,
          symbolSize: 13,
          color: "#fbbf24",
        },
        lineStyle: {
          color: "#f59e0b",
          width: 2.1,
          opacity: 0.78,
          curveness: 0.24,
        },
        data: featuredLines,
      },
      {
        name: "Airports",
        type: "effectScatter",
        coordinateSystem: "geo",
        zlevel: 3,
        rippleEffect: {
          brushType: "stroke",
          scale: 3.2,
          period: 4,
        },
        data: hubPoints,
      },
    ],
  });

  chart.on("click", (params) => {
    if (params.seriesType === "effectScatter" && params.data?.name && onPickHub) {
      onPickHub(params.data.name);
    }
  });

  return chart;
}

export class IndiaRouteMap {
  constructor(containerEl, routesData, { onSelectAirport, onSelectRoute }) {
    this.routesData = routesData;
    this.airportMap = new Map(routesData.airports.map((a) => [a.code, a]));
    this.onSelectAirport = onSelectAirport;
    this.onSelectRoute = onSelectRoute;
    this.chart = window.echarts.init(containerEl, null, { renderer: "canvas" });

    this.chart.on("click", (params) => {
      if (params.seriesType === "lines" && params.data?.routeId) {
        this.onSelectRoute(params.data.routeId);
      } else if (
        (params.seriesType === "effectScatter" || params.seriesType === "scatter") &&
        params.data?.code
      ) {
        this.onSelectAirport(params.data.code);
      }
    });
  }

  resize() {
    this.chart.resize();
  }

  render({ selectedAirport = "BLR", activeRoutes = [], selectedRouteId = null }) {
    const normalLines = [];
    const selectedLines = [];
    const maxRoutePax = Math.max(1, ...activeRoutes.map((r) => r.pax2025 || r.pax2026 || 1));

    activeRoutes.slice(0, 18).forEach((route) => {
      const a = this.airportMap.get(route.a);
      const b = this.airportMap.get(route.b);
      if (!a || !b) return;
      const vol = route.pax2025 || route.pax2026 || 0;
      const isSelected = route.id === selectedRouteId;
      const from = selectedAirport === route.b ? b : a;
      const to = selectedAirport === route.b ? a : b;

      const entry = {
        name: `${route.a} <-> ${route.b}`,
        routeId: route.id,
        cityA: route.cityA,
        cityB: route.cityB,
        vol,
        growth: route.growth2019to2025,
        coords: [
          [from.lng, from.lat],
          [to.lng, to.lat],
        ],
        lineStyle: {
          width: isSelected ? 3.2 : 1.1 + (vol / maxRoutePax) * 1.9,
        },
      };
      if (isSelected) selectedLines.push(entry);
      else normalLines.push(entry);
    });

    const maxApPax = Math.max(1, ...this.routesData.airports.map((a) => a.pax2025 || a.pax2026 || 1));
    const focusPoints = [];
    const regularPoints = [];

    this.routesData.airports.forEach((ap) => {
      const vol = ap.pax2025 || ap.pax2026 || 0;
      const isFocus = selectedAirport && selectedAirport !== "ALL" && ap.code === selectedAirport;
      const isPartner = selectedLines.some((l) => l.routeId.includes(ap.code));
      const base = {
        name: ap.code,
        code: ap.code,
        city: ap.name,
        state: ap.state,
        pax2025: ap.pax2025,
        pax2026: ap.pax2026,
        value: [ap.lng, ap.lat, vol],
      };

      if (isFocus || isPartner) {
        focusPoints.push({
          ...base,
          symbolSize: isFocus ? 14 : 10,
          itemStyle: {
            color: isFocus ? "#f59e0b" : "#34d399",
            shadowBlur: 16,
            shadowColor: isFocus ? "#f59e0b" : "#34d399",
          },
          label: {
            show: true,
            formatter: ap.code,
            position: "top",
            distance: 6,
            backgroundColor: isFocus ? "#f59e0b" : "#09101f",
            borderColor: isFocus ? "#fef3c7" : "#34d399",
            borderWidth: 1,
            borderRadius: 4,
            padding: [2, 5],
            color: isFocus ? "#09101f" : "#ecfdf5",
            fontFamily: "JetBrains Mono",
            fontWeight: 700,
            fontSize: 10,
          },
        });
      } else {
        regularPoints.push({
          ...base,
          symbolSize: 4.5 + Math.sqrt(vol / maxApPax) * 8.5,
          itemStyle: {
            color: ap.code === "NMI" ? "#10b981" : "#38bdf8",
            borderColor: "#09101f",
            borderWidth: 1,
            opacity: 0.85,
          },
          label: {
            show: FULL_LABELED.has(ap.code),
            formatter: ap.code,
            position: ap.code === "BOM" || ap.code === "GOA" || ap.code === "AMD" ? "left" : "right",
            distance: 4,
            color: "rgba(226, 232, 240, 0.78)",
            fontFamily: "JetBrains Mono",
            fontWeight: 600,
            fontSize: 9,
          },
        });
      }
    });

    this.chart.setOption(
      {
        backgroundColor: "#09101f",
        tooltip: {
          trigger: "item",
          backgroundColor: "rgba(9, 16, 31, 0.96)",
          borderColor: "rgba(245, 158, 11, 0.55)",
          textStyle: { color: "#f8fafc", fontFamily: "Space Grotesk", fontSize: 12 },
          formatter: (p) => {
            if (p.seriesType === "lines") {
              const g = p.data.growth !== null ? ` (${formatPct(p.data.growth, 1, true)} vs 2019)` : "";
              return `<strong>${p.data.cityA} &harr; ${p.data.cityB}</strong><br/>Traffic: ${formatCompact(p.data.vol)}${g}<br/><span style="color:#fbbf24">Click to print Boarding Pass</span>`;
            }
            if (p.data?.code) {
              const y25 = p.data.pax2025 > 0 ? formatCompact(p.data.pax2025) : "Pre-launch";
              return `<strong>${p.data.code} · ${p.data.city}</strong> (${p.data.state})<br/>2025: ${y25} · 2026 YTD: ${formatCompact(p.data.pax2026)}<br/><span style="color:#7dd3fc">Click to filter hub routes</span>`;
            }
            return "";
          },
        },
        geo: buildGeoConfig(true, 1.16),
        series: [
          {
            name: "Hub Corridors",
            type: "lines",
            coordinateSystem: "geo",
            zlevel: 1,
            effect: {
              show: true,
              period: 5.5,
              trailLength: 0.35,
              color: "#7dd3fc",
              symbolSize: 3.2,
            },
            lineStyle: {
              color: "#38bdf8",
              opacity: 0.42,
              curveness: 0.22,
            },
            data: normalLines,
          },
          {
            name: "Selected Corridor",
            type: "lines",
            coordinateSystem: "geo",
            zlevel: 2,
            effect: {
              show: true,
              period: 3.6,
              trailLength: 0.14,
              symbol: PLANE_PATH,
              symbolSize: 15,
              color: "#fde68a",
            },
            lineStyle: {
              color: "#f59e0b",
              opacity: 0.95,
              curveness: 0.22,
              shadowBlur: 10,
              shadowColor: "rgba(245, 158, 11, 0.7)",
            },
            data: selectedLines,
          },
          {
            name: "Airports",
            type: "scatter",
            coordinateSystem: "geo",
            zlevel: 3,
            data: regularPoints,
          },
          {
            name: "Focus Hubs",
            type: "effectScatter",
            coordinateSystem: "geo",
            zlevel: 4,
            rippleEffect: {
              brushType: "stroke",
              scale: 3.4,
              period: 3.5,
            },
            data: focusPoints,
          },
        ],
      },
      true
    );
  }
}
