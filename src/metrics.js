export function getAirportByCode(routesData, code) {
  if (!code) return null;
  const upper = String(code).trim().toUpperCase();
  return routesData.airports.find((a) => a.code === upper) || null;
}

export function getAirportByQuery(routesData, text) {
  const q = String(text || "").trim().toLowerCase();
  if (!q) return null;
  const aliases = {
    bangalore: "BLR",
    bengaluru: "BLR",
    kempegowda: "BLR",
    delhi: "DEL",
    "new delhi": "DEL",
    mumbai: "BOM",
    bombay: "BOM",
    csmia: "BOM",
    "navi mumbai": "NMI",
    hyderabad: "HYD",
    kolkata: "CCU",
    calcutta: "CCU",
    chennai: "MAA",
    madras: "MAA",
    ahmedabad: "AMD",
    pune: "PNQ",
    goa: "GOA",
    dabolim: "GOA",
    mopa: "GOA",
    guwahati: "GAU",
    kochi: "COK",
    cochin: "COK",
    lucknow: "LKO",
    jaipur: "JAI",
    bhubaneswar: "BBI",
    patna: "PAT",
    indore: "IDR",
    varanasi: "VNS",
    banaras: "VNS",
    kashi: "VNS",
    chandigarh: "IXC",
    bagdogra: "IXB",
    srinagar: "SXR",
    coimbatore: "CJB",
    nagpur: "NAG",
    visakhapatnam: "VTZ",
    vizag: "VTZ",
    raipur: "RPR",
    ranchi: "IXR",
    thiruvananthapuram: "TRV",
    trivandrum: "TRV",
    amritsar: "ATQ",
    dehradun: "DED",
    mangaluru: "IXE",
    mangalore: "IXE",
    udaipur: "UDR",
    surat: "STV",
    bhopal: "BHO",
    ayodhya: "AYJ",
    prayagraj: "IXD",
    allahabad: "IXD",
    leh: "IXL",
    tirupati: "TIR",
    gorakhpur: "GOP",
    madurai: "IXM",
    vijayawada: "VGA",
    vadodara: "BDQ",
    rajkot: "RAJ",
    jodhpur: "JDH",
    kozhikode: "CCJ",
    calicut: "CCJ",
    tiruchirappalli: "TRZ",
    trichy: "TRZ",
  };

  if (aliases[q]) {
    return getAirportByCode(routesData, aliases[q]);
  }
  const byCode = routesData.airports.find((a) => a.code.toLowerCase() === q);
  if (byCode) return byCode;
  return (
    routesData.airports.find(
      (a) => a.name.toLowerCase().includes(q) || a.canonical.toLowerCase().includes(q)
    ) || null
  );
}

export function findRoute(routesData, codeA, codeB) {
  if (!codeA || !codeB) return null;
  const a = String(codeA).trim().toUpperCase();
  const b = String(codeB).trim().toUpperCase();
  if (a === b) return null;
  const id1 = `${a}-${b}`;
  const id2 = `${b}-${a}`;
  return routesData.routes.find((r) => r.id === id1 || r.id === id2) || null;
}

export function getBusiestRoutes(routesData, { airportCode = null, year = "2025", limit = 20, search = "" } = {}) {
  const key = year === "2026" ? "pax2026" : "pax2025";
  const q = String(search || "").trim().toLowerCase();
  const upperAirport = airportCode ? String(airportCode).trim().toUpperCase() : null;

  return routesData.routes
    .filter((r) => {
      if (upperAirport && r.a !== upperAirport && r.b !== upperAirport) return false;
      if (q) {
        const hay = `${r.id} ${r.a} ${r.b} ${r.cityA} ${r.cityB} ${r.b}-${r.a}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return (r[key] || 0) > 0;
    })
    .sort((x, y) => (y[key] || 0) - (x[key] || 0))
    .slice(0, limit);
}

export function getFastestGrowingRoutes(
  routesData,
  { airportCode = null, minPax2019 = 200000, limit = 20, search = "" } = {}
) {
  const q = String(search || "").trim().toLowerCase();
  const upperAirport = airportCode ? String(airportCode).trim().toUpperCase() : null;

  return routesData.routes
    .filter((r) => {
      if (upperAirport && r.a !== upperAirport && r.b !== upperAirport) return false;
      if (r.pax2019 < minPax2019 || r.growth2019to2025 === null) return false;
      if (q) {
        const hay = `${r.id} ${r.a} ${r.b} ${r.cityA} ${r.cityB} ${r.b}-${r.a}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((x, y) => y.growth2019to2025 - x.growth2019to2025)
    .slice(0, limit);
}

export function getAirlineByIdOrName(carriersData, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return null;
  const aliasMap = {
    indigo: "indigo",
    "6e": "indigo",
    "air india": "air_india",
    airindia: "air_india",
    "air india express": "air_india_express",
    aix: "air_india_express",
    akasa: "akasa_air",
    "akasa air": "akasa_air",
    spicejet: "spicejet",
    "spice jet": "spicejet",
    vistara: "vistara",
    airasia: "airasia_india",
    "air asia": "airasia_india",
    "airasia india": "airasia_india",
    "go first": "go_first",
    goair: "go_first",
    "go air": "go_first",
    "jet airways": "jet_airways",
    jet: "jet_airways",
  };
  if (aliasMap[q]) {
    return carriersData.airlines.find((a) => a.id === aliasMap[q]) || null;
  }
  return (
    carriersData.airlines.find(
      (a) => a.id === q || a.name.toLowerCase() === q || a.name.toLowerCase().includes(q)
    ) || null
  );
}

export function getSeasonalAverages(carriersData) {
  // Average monthly domestic pax across normal full post-COVID years (2023-2025)
  const targetYears = new Set(["2023", "2024", "2025"]);
  const sums = Array(12).fill(0);
  const counts = Array(12).fill(0);

  for (const row of carriersData.heatmap) {
    if (!targetYears.has(row.year)) continue;
    row.months.forEach((val, idx) => {
      if (val !== null && val > 0) {
        sums[idx] += val;
        counts[idx] += 1;
      }
    });
  }

  return sums.map((s, i) => ({
    monthIndex: i,
    avgPax: counts[i] ? Math.round(s / counts[i]) : 0,
  }));
}

export function getLatestCarrierSnapshot(carriersData) {
  const lastIdx = carriersData.months.length - 1;
  const latestMonth = carriersData.months[lastIdx];
  const totalPax = carriersData.totalPax[lastIdx];
  const rankings = carriersData.airlines
    .map((a) => ({
      id: a.id,
      name: a.name,
      color: a.color,
      status: a.status,
      pax: a.pax[lastIdx],
      share: a.share[lastIdx],
      plf: a.plf[lastIdx],
    }))
    .filter((a) => a.pax > 0)
    .sort((x, y) => y.pax - x.pax);

  return { latestMonth, totalPax, rankings };
}
