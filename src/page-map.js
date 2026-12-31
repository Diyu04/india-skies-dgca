import { renderRouteTrendChart } from "./charts.js";
import { formatCompact, formatPct } from "./format.js";
import { IndiaRouteMap } from "./map.js";
import { getAirportByCode, getBusiestRoutes, getFastestGrowingRoutes } from "./metrics.js";
import { loadAviationData, mountSourcesModal } from "./shell.js";

async function boot() {
  const { meta, routes } = await loadAviationData({ includeGeo: true });
  mountSourcesModal(meta);

  const params = new URLSearchParams(window.location.search);
  let selectedHub = (params.get("hub") || "BLR").toUpperCase();
  let mode = "busiest";
  let currentList = [];
  let selectedIdx = 0;
  let sparkChart = null;

  const map = new IndiaRouteMap(document.getElementById("india-map"), routes, {
    onSelectAirport: (code) => {
      selectedHub = code;
      mode = code === "NMI" ? "ytd2026" : "busiest";
      selectedIdx = 0;
      render();
    },
    onSelectRoute: (routeId) => {
      const idx = currentList.findIndex((r) => r.id === routeId);
      if (idx >= 0) {
        selectedIdx = idx;
        render();
      }
    },
  });

  function getList() {
    const hub = selectedHub === "ALL" ? null : selectedHub;
    if (mode === "fastest") {
      return getFastestGrowingRoutes(routes, { airportCode: hub, minPax2019: 200000, limit: 15 });
    }
    return getBusiestRoutes(routes, {
      airportCode: hub,
      year: mode === "ytd2026" ? "2026" : "2025",
      limit: 15,
    });
  }

  function render() {
    document.querySelectorAll("#hub-pills [data-hub]").forEach((b) => {
      b.classList.toggle("active", b.dataset.hub === selectedHub && mode !== "fastest");
    });
    document.getElementById("vns-shortcut").classList.toggle("active", mode === "fastest");

    currentList = getList();
    if (selectedIdx >= currentList.length) selectedIdx = 0;
    const route = currentList[selectedIdx] || routes.routes[0];

    // Update top-left HUD
    if (selectedHub === "ALL") {
      document.getElementById("hud-hub").textContent = "All India Top 15";
      document.getElementById("hud-nums").textContent = "50 Airports · 167.1M (2025)";
    } else {
      const ap = getAirportByCode(routes, selectedHub);
      if (ap) {
        document.getElementById("hud-hub").textContent = `${ap.name} (${ap.code})`;
        document.getElementById("hud-nums").textContent =
          `#${ap.rank2026} (2026) · ${formatCompact(ap.pax2026)} YTD`;
      }
    }

    // Update compact Boarding Pass
    document.getElementById("route-counter").textContent = `${selectedIdx + 1} / ${Math.max(1, currentList.length)}`;
    document.getElementById("bp-a").textContent = route.a;
    document.getElementById("bp-b").textContent = route.b;
    document.getElementById("bp-city-a").textContent = route.cityA;
    document.getElementById("bp-city-b").textContent = route.cityB;
    document.getElementById("bp-25").textContent = formatCompact(route.pax2025);
    document.getElementById("bp-26").textContent = formatCompact(route.pax2026);
    document.getElementById("bp-freight").textContent = `${Math.round(route.freight2025).toLocaleString("en-US")} MT`;
    document.getElementById("bp-growth").textContent =
      route.growth2019to2025 !== null ? `${formatPct(route.growth2019to2025, 1, true)} vs '19` : "NEW";

    sparkChart = renderRouteTrendChart(
      document.getElementById("route-spark"),
      sparkChart,
      route,
      routes.recentMonths
    );

    map.render({
      selectedAirport: selectedHub,
      activeRoutes: currentList,
      selectedRouteId: route.id,
    });
  }

  // Optional deep link ?route=BLR-VNS
  const routeParam = params.get("route");
  if (routeParam) {
    const [a] = routeParam.toUpperCase().split("-");
    if (getAirportByCode(routes, a)) selectedHub = a;
    currentList = getList();
    const idx = currentList.findIndex((r) => r.id === routeParam.toUpperCase());
    if (idx >= 0) selectedIdx = idx;
  }

  document.querySelectorAll("#hub-pills [data-hub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedHub = btn.dataset.hub;
      mode = selectedHub === "NMI" ? "ytd2026" : "busiest";
      selectedIdx = 0;
      render();
    });
  });

  document.getElementById("vns-shortcut").addEventListener("click", () => {
    selectedHub = "BLR";
    mode = "fastest";
    selectedIdx = 0;
    render();
  });

  document.getElementById("prev-route").addEventListener("click", () => {
    if (!currentList.length) return;
    selectedIdx = (selectedIdx - 1 + currentList.length) % currentList.length;
    render();
  });

  document.getElementById("next-route").addEventListener("click", () => {
    if (!currentList.length) return;
    selectedIdx = (selectedIdx + 1) % currentList.length;
    render();
  });

  window.addEventListener("resize", () => {
    map.resize();
    sparkChart?.resize();
  });

  render();
}

boot().catch((e) => console.error(e));
