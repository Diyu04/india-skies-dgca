import { formatCompact, formatPct } from "./format.js";

function computeArcPoints(lat1, lng1, lat2, lng2, steps = 22) {
  const midLat = (lat1 + lat2) / 2;
  const midLng = (lng1 + lng2) / 2;
  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  const dist = Math.hypot(dLat, dLng) || 1;
  // Gentle northward/perpendicular bow for visual flight-arc clarity
  const bend = Math.min(dist * 0.16, 2.2);
  const ctrlLat = midLat + (-dLng / dist) * bend * 0.65 + bend * 0.25;
  const ctrlLng = midLng + (dLat / dist) * bend * 0.45;

  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * lat1 + 2 * inv * t * ctrlLat + t * t * lat2;
    const lng = inv * inv * lng1 + 2 * inv * t * ctrlLng + t * t * lng2;
    pts.push([lat, lng]);
  }
  return pts;
}

export class IndiaRouteMap {
  constructor(containerId, routesData, { onSelectAirport, onSelectRoute }) {
    this.routesData = routesData;
    this.airportMap = new Map(routesData.airports.map((a) => [a.code, a]));
    this.onSelectAirport = onSelectAirport;
    this.onSelectRoute = onSelectRoute;

    this.map = window.L.map(containerId, {
      center: [21.8, 79.8],
      zoom: 4.5,
      zoomSnap: 0.25,
      minZoom: 4,
      maxZoom: 9,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    window.L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 16,
        attribution: "Tiles &copy; Esri",
      }
    ).addTo(this.map);

    window.L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 16,
        opacity: 0.72,
      }
    ).addTo(this.map);

    this.arcLayer = window.L.layerGroup().addTo(this.map);
    this.markerLayer = window.L.layerGroup().addTo(this.map);
  }

  render({ selectedAirport = "BLR", activeRoutes = [], selectedRouteId = null }) {
    this.arcLayer.clearLayers();
    this.markerLayer.clearLayers();

    const maxPax = Math.max(1, ...activeRoutes.map((r) => r.pax2025 || r.pax2026 || 1));

    // Draw flight arcs
    activeRoutes.slice(0, 18).forEach((route) => {
      const a = this.airportMap.get(route.a);
      const b = this.airportMap.get(route.b);
      if (!a || !b) return;

      const isSelected = route.id === selectedRouteId;
      const vol = route.pax2025 || route.pax2026 || 0;
      const weight = isSelected ? 4.2 : 1.4 + (vol / maxPax) * 2.8;
      const pts = computeArcPoints(a.lat, a.lng, b.lat, b.lng);

      const line = window.L.polyline(pts, {
        color: isSelected ? "#f59e0b" : "#38bdf8",
        weight,
        opacity: isSelected ? 0.96 : 0.48,
        smoothFactor: 1,
      });

      const growthText =
        route.growth2019to2025 !== null ? ` (${formatPct(route.growth2019to2025, 1, true)} vs 2019)` : "";
      line.bindTooltip(
        `${route.a} &harr; ${route.b}: ${formatCompact(vol)}${growthText}`,
        { sticky: true, className: "sky-tooltip" }
      );
      line.on("click", () => this.onSelectRoute(route.id));
      line.addTo(this.arcLayer);
    });

    // Draw airport markers
    const maxAirportPax = Math.max(1, ...this.routesData.airports.map((a) => a.pax2025 || a.pax2026 || 1));
    this.routesData.airports.forEach((ap) => {
      const isFocus = selectedAirport && selectedAirport !== "ALL" && ap.code === selectedAirport;
      const vol = ap.pax2025 || ap.pax2026 || 0;
      const radius = isFocus ? 10.5 : 4.2 + Math.sqrt(vol / maxAirportPax) * 8.5;

      const marker = window.L.circleMarker([ap.lat, ap.lng], {
        radius,
        color: isFocus ? "#f59e0b" : ap.code === "NMI" ? "#10b981" : "#38bdf8",
        weight: isFocus ? 2.8 : 1.4,
        fillColor: isFocus ? "#fbbf24" : ap.code === "NMI" ? "#10b981" : "#2563eb",
        fillOpacity: isFocus ? 0.95 : 0.72,
      });

      const subtitle =
        ap.pax2025 > 0
          ? `2025: ${formatCompact(ap.pax2025)} · 2026 YTD: ${formatCompact(ap.pax2026)}`
          : `Launched 2026 · YTD: ${formatCompact(ap.pax2026)}`;

      marker.bindTooltip(`<strong>${ap.code}</strong> · ${ap.name}<br/>${subtitle}`, {
        direction: "top",
        offset: [0, -6],
        className: "sky-tooltip",
      });
      marker.on("click", () => this.onSelectAirport(ap.code));
      marker.addTo(this.markerLayer);
    });
  }
}
