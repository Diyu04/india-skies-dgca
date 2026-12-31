import { formatCompact, formatDateIso, formatExact, formatMonth, formatPct, MONTH_NAMES } from "./format.js";
import {
  findRoute,
  getAirlineByIdOrName,
  getAirportByCode,
  getBusiestRoutes,
  getFastestGrowingRoutes,
  getLatestCarrierSnapshot,
  getSeasonalAverages,
} from "./metrics.js";

const AIRPORT_PATTERNS = [
  ["navi mumbai", "NMI"],
  ["new delhi", "DEL"],
  ["bengaluru", "BLR"],
  ["bangalore", "BLR"],
  ["mumbai", "BOM"],
  ["bombay", "BOM"],
  ["delhi", "DEL"],
  ["hyderabad", "HYD"],
  ["kolkata", "CCU"],
  ["chennai", "MAA"],
  ["ahmedabad", "AMD"],
  ["pune", "PNQ"],
  ["goa", "GOA"],
  ["guwahati", "GAU"],
  ["kochi", "COK"],
  ["cochin", "COK"],
  ["lucknow", "LKO"],
  ["jaipur", "JAI"],
  ["bhubaneswar", "BBI"],
  ["patna", "PAT"],
  ["indore", "IDR"],
  ["varanasi", "VNS"],
  ["kashi", "VNS"],
  ["chandigarh", "IXC"],
  ["bagdogra", "IXB"],
  ["srinagar", "SXR"],
  ["coimbatore", "CJB"],
  ["nagpur", "NAG"],
  ["visakhapatnam", "VTZ"],
  ["vizag", "VTZ"],
  ["raipur", "RPR"],
  ["ranchi", "IXR"],
  ["thiruvananthapuram", "TRV"],
  ["trivandrum", "TRV"],
  ["amritsar", "ATQ"],
  ["dehradun", "DED"],
  ["mangaluru", "IXE"],
  ["mangalore", "IXE"],
  ["udaipur", "UDR"],
  ["surat", "STV"],
  ["bhopal", "BHO"],
  ["ayodhya", "AYJ"],
  ["prayagraj", "IXD"],
  ["allahabad", "IXD"],
  ["leh", "IXL"],
  ["tirupati", "TIR"],
  ["gorakhpur", "GOP"],
  ["madurai", "IXM"],
  ["vijayawada", "VGA"],
  ["vadodara", "BDQ"],
  ["rajkot", "RAJ"],
  ["jodhpur", "JDH"],
  ["kozhikode", "CCJ"],
  ["tiruchirappalli", "TRZ"],
  ["trichy", "TRZ"],
];

const AIRLINE_PATTERNS = [
  ["air india express", "air_india_express"],
  ["airasia india", "airasia_india"],
  ["air asia", "airasia_india"],
  ["airasia", "airasia_india"],
  ["air india", "air_india"],
  ["akasa air", "akasa_air"],
  ["akasa", "akasa_air"],
  ["indigo", "indigo"],
  ["spicejet", "spicejet"],
  ["spice jet", "spicejet"],
  ["vistara", "vistara"],
  ["go first", "go_first"],
  ["goair", "go_first"],
  ["go air", "go_first"],
  ["jet airways", "jet_airways"],
];

function extractAirports(query, routesData) {
  const lower = query.toLowerCase();
  const found = [];
  const seen = new Set();

  // Check explicit IATA tokens (case-insensitive word boundaries for known airport codes)
  const validCodes = new Set(routesData.airports.map((a) => a.code));
  const tokens = query.toUpperCase().match(/\b[A-Z]{3}\b/g) || [];
  for (const tok of tokens) {
    if (validCodes.has(tok) && !seen.has(tok)) {
      seen.add(tok);
      found.push(tok);
    }
  }

  // Check multi-word / city-name aliases (longer phrases first)
  let masked = lower;
  for (const [phrase, code] of AIRPORT_PATTERNS) {
    const regex = new RegExp(`\\b${phrase.replace(/\s+/g, "\\s+")}\\b`, "i");
    if (regex.test(masked)) {
      masked = masked.replace(regex, " ");
      if (!seen.has(code)) {
        seen.add(code);
        found.push(code);
      }
    }
  }
  return found;
}

function extractAirlines(query) {
  let masked = query.toLowerCase();
  const matches = [];
  const seen = new Set();
  for (const [phrase, id] of AIRLINE_PATTERNS) {
    const regex = new RegExp(`\\b${phrase.replace(/\s+/g, "\\s+")}\\b`, "i");
    const m = regex.exec(masked);
    if (m) {
      masked = masked.slice(0, m.index) + " ".repeat(m[0].length) + masked.slice(m.index + m[0].length);
      if (!seen.has(id)) {
        seen.add(id);
        matches.push({ id, idx: m.index });
      }
    }
  }
  matches.sort((a, b) => a.idx - b.idx);
  return matches.map((m) => m.id);
}

function hasWord(text, ...words) {
  return words.some((w) => new RegExp(`\\b${w.replace(/\s+/g, "\\s+")}\\b`, "i").test(text));
}

export function answerAviationQuestion(question, { meta, carriers, routes }) {
  const raw = String(question || "").trim();
  const q = raw.toLowerCase();
  if (!raw) {
    return {
      intent: "empty",
      title: "Ask India Skies Analyst",
      summary: "Ask any question about Indian airlines, city-pair routes, Bengaluru traffic, load factors, or seasonality.",
      bullets: [],
      stats: [],
      citation: "DGCA Domestic Carrier & City-Pair Datasets (2015-2026)",
    };
  }

  const airports = extractAirports(raw, routes);
  const airlines = extractAirlines(raw);
  const y2015 = carriers.yearly.find((y) => y.year === "2015");
  const y2019 = carriers.yearly.find((y) => y.year === "2019");
  const y2025 = carriers.yearly.find((y) => y.year === "2025");
  const y2026 = carriers.yearly.find((y) => y.year === "2026");
  const latest = getLatestCarrierSnapshot(carriers);
  const latestLabel = formatMonth(latest.latestMonth);

  // 1. Specific Airport Comparison (e.g., "Did Bengaluru overtake Mumbai?")
  if (
    airports.length >= 2 &&
    hasWord(q, "overtake", "overtook", "bigger", "compare", "vs", "versus") &&
    !hasWord(q, "route", "corridor", "between") &&
    !q.includes("-")
  ) {
    const a1 = getAirportByCode(routes, airports[0]);
    const a2 = getAirportByCode(routes, airports[1]);
    if (a1 && a2) {
      const nmi = getAirportByCode(routes, "NMI");
      const extraNavi =
        (a1.code === "BOM" || a2.code === "BOM") && nmi
          ? `Note: Mumbai's new Navi Mumbai airport (NMI) added ${formatCompact(nmi.pax2026)} domestic passengers in Jan-Oct 2026, bringing Mumbai metro combined throughput to ${formatCompact((a1.code === "BOM" ? a1.pax2026 : a2.pax2026) + nmi.pax2026)}.`
          : null;
      const leader26 = a1.pax2026 >= a2.pax2026 ? a1 : a2;
      const trailer26 = leader26 === a1 ? a2 : a1;
      const bullets = [
        `2025 full-year domestic throughput: ${a1.name} (${a1.code}) handled ${formatCompact(a1.pax2025)} (${formatPct(a1.growth2019to2025, 1, true)} vs 2019) vs ${a2.name} (${a2.code}) at ${formatCompact(a2.pax2025)} (${formatPct(a2.growth2019to2025, 1, true)} vs 2019).`,
        `2026 YTD (Jan-Oct): ${leader26.name} (${leader26.code}) leads with ${formatCompact(leader26.pax2026)} (#${leader26.rank2026} in India) vs ${trailer26.name} (${trailer26.code}) at ${formatCompact(trailer26.pax2026)} (#${trailer26.rank2026}).`,
        `Long-term growth (2016 to 2025): ${a1.code} grew ${formatPct(a1.growth2016to2025, 1, true)} while ${a2.code} grew ${formatPct(a2.growth2016to2025, 1, true)}.`,
      ];
      if (extraNavi) bullets.push(extraNavi);
      return {
        intent: "airport_compare",
        title: `${a1.name} (${a1.code}) vs ${a2.name} (${a2.code})`,
        summary: `In 2026 YTD (Jan-Oct), ${leader26.name} (${leader26.code}) leads ${trailer26.name} (${trailer26.code}) by ${formatCompact(leader26.pax2026 - trailer26.pax2026)} domestic passengers (${formatCompact(leader26.pax2026)} vs ${formatCompact(trailer26.pax2026)}).`,
        bullets,
        stats: [
          { label: `${a1.code} 2025`, value: formatCompact(a1.pax2025) },
          { label: `${a2.code} 2025`, value: formatCompact(a2.pax2025) },
          { label: `${a1.code} 2026 YTD`, value: formatCompact(a1.pax2026) },
          { label: `${a2.code} 2026 YTD`, value: formatCompact(a2.pax2026) },
        ],
        highlightAirports: [a1.code, a2.code],
        citation: `DGCA Monthly Domestic City-Pair Statistics (${meta.sources.domesticCity.range})`,
      };
    }
  }

  // 2. Specific City-Pair Route Query (two airports mentioned)
  if (airports.length >= 2) {
    const route = findRoute(routes, airports[0], airports[1]);
    if (route) {
      const rankAll =
        routes.routes
          .slice()
          .sort((a, b) => b.pax2025 - a.pax2025)
          .findIndex((r) => r.id === route.id) + 1;
      const recentMax = Math.max(...route.monthlyRecent);
      const recentMaxIdx = route.monthlyRecent.indexOf(recentMax);
      const recentMaxMonth = routes.recentMonths[recentMaxIdx];
      return {
        intent: "route_detail",
        title: `${route.cityA} (${route.a}) <-> ${route.cityB} (${route.b}) Corridor`,
        summary: `${route.cityA}-${route.cityB} carried ${formatExact(route.pax2025)} domestic passengers in 2025 (#${rankAll} busiest corridor in India), changing ${formatPct(route.growth2019to2025, 1, true)} vs 2019 and ${formatPct(route.growth2016to2025, 1, true)} vs 2016.`,
        bullets: [
          `Annual volume trajectory: ${formatCompact(route.pax2016)} (2016) -> ${formatCompact(route.pax2019)} (2019) -> ${formatCompact(route.pax2023)} (2023) -> ${formatCompact(route.pax2025)} (2025).`,
          `2026 YTD (Jan-Oct): ${formatExact(route.pax2026)} passengers across 10 reported months.`,
          `Recent 3-year monthly peak: ${formatExact(recentMax)} passengers in ${formatMonth(recentMaxMonth)}.`,
          `2025 domestic belly & cargo freight: ${route.freight2025.toLocaleString("en-US")} metric tonnes.`,
        ],
        stats: [
          { label: "2025 Passengers", value: formatCompact(route.pax2025) },
          { label: "vs 2019", value: formatPct(route.growth2019to2025, 1, true) },
          { label: "vs 2016", value: formatPct(route.growth2016to2025, 1, true) },
          { label: "India Rank (2025)", value: `#${rankAll}` },
        ],
        highlightRoute: route.id,
        citation: `DGCA Monthly Domestic City-Pair Statistics (${meta.sources.domesticCity.range})`,
      };
    }
  }

  // 3. Load Factor / OTP Query
  if (hasWord(q, "load factor", "plf", "fullest", "otp", "on time", "on-time")) {
    const plf25 = Object.entries(y2025.avgPlf)
      .filter(([, v]) => v !== null)
      .map(([id, v]) => ({ name: getAirlineByIdOrName(carriers, id)?.name || id, plf25: v, plf26: y2026.avgPlf[id] }))
      .sort((a, b) => b.plf25 - a.plf25);

    const otpEntries = Object.entries(carriers.dailySummary.otp)
      .filter(([, o]) => o.avg2026 !== null)
      .sort((a, b) => b[1].avg2026 - a[1].avg2026);

    const leader = plf25[0];
    const otpLeader = otpEntries[0];
    return {
      intent: "plf_otp",
      title: "Passenger Load Factor (PLF) & On-Time Performance",
      summary: `${leader.name} leads Indian aviation in seat utilization with a ${leader.plf25}% average Passenger Load Factor in 2025 (${leader.plf26}% in 2026 YTD), beating IndiGo (${y2025.avgPlf.indigo}% in 2025) and Air India (${y2025.avgPlf.air_india}%).`,
      bullets: [
        ...plf25.slice(0, 5).map(
          (row) => `${row.name}: ${row.plf25}% avg PLF in 2025 (${row.plf26 !== null ? `${row.plf26}% in 2026 YTD` : "N/A in 2026"}).`
        ),
        otpLeader
          ? `MoCA Daily Reports 2026 On-Time Performance leader: ${otpLeader[0]} at ${otpLeader[1].avg2026}% avg OTP (${otpLeader[1].samples2026} daily snapshots in 2026).`
          : "",
      ].filter(Boolean),
      stats: plf25.slice(0, 4).map((r) => ({ label: `${r.name} (2025 PLF)`, value: `${r.plf25}%` })),
      citation: `DGCA Monthly Domestic Carrier Statistics (2015-2026) & MoCA Daily Reports (${meta.sources.dailySummary.range})`,
    };
  }

  // 4. Airline Comparison (2+ airlines mentioned)
  if (airlines.length >= 2) {
    const objs = airlines.map((id) => getAirlineByIdOrName(carriers, id)).filter(Boolean);
    const lastIdx = carriers.months.length - 1;
    const bullets = objs.map((a) => {
      const shLatest = a.share[lastIdx];
      const paxLatest = a.pax[lastIdx];
      const sh25 = y2025.share[a.id];
      const sh19 = y2019.share[a.id];
      const plf25 = y2025.avgPlf[a.id];
      const peakSh = Math.max(...a.share);
      const peakMo = carriers.months[a.share.indexOf(peakSh)];
      return `${a.name}: ${shLatest}% share in ${latestLabel} (${formatCompact(paxLatest)} pax) | 2025 avg ${sh25}% | 2019 avg ${sh19}% | Peak ${peakSh}% in ${formatMonth(peakMo)}${plf25 ? ` | 2025 PLF ${plf25}%` : ""}.`;
    });

    const includesTata = airlines.includes("air_india") && !airlines.includes("air_india_express");
    if (includesTata) {
      bullets.push(
        `Combined Tata / Air India Group (Air India + Air India Express): ${meta.highlights.carrier.latestAirIndiaGroupShare}% in ${latestLabel} (${y2025.tataGroupShare}% in 2025).`
      );
    }

    const [first, second] = objs;
    const stats = [
      { label: `${first.name} (${latestLabel})`, value: `${first.share[lastIdx]}%` },
      { label: `${second.name} (${latestLabel})`, value: `${second.share[lastIdx]}%` },
      { label: `${first.name} (2025 Pax)`, value: formatCompact(y2025.pax[first.id]) },
      { label: `${second.name} (2025 Pax)`, value: formatCompact(y2025.pax[second.id]) },
    ];
    return {
      intent: "airline_compare",
      title: `Airline Comparison: ${objs.map((a) => a.name).join(" vs ")}`,
      summary: `In ${latestLabel}, ${first.name} held ${first.share[lastIdx]}% of India's domestic market (${formatCompact(first.pax[lastIdx])} pax) compared to ${second.name} at ${second.share[lastIdx]}% (${formatCompact(second.pax[lastIdx])} pax).`,
      bullets,
      stats,
      citation: `DGCA Monthly Domestic Carrier Statistics (${meta.sources.domesticCarrier.range})`,
    };
  }

  // 5. Single Airline Deep Dive
  if (airlines.length === 1) {
    const a = getAirlineByIdOrName(carriers, airlines[0]);
    if (a) {
      const lastIdx = carriers.months.length - 1;
      const peakShare = Math.max(...a.share);
      const peakShareMonth = carriers.months[a.share.indexOf(peakShare)];
      const peakPax = Math.max(...a.pax);
      const peakPaxMonth = carriers.months[a.pax.indexOf(peakPax)];
      const firstNonZeroIdx = a.pax.findIndex((p) => p > 0);
      const lastNonZeroIdx = a.pax.length - 1 - [...a.pax].reverse().findIndex((p) => p > 0);

      return {
        intent: "airline_detail",
        title: `${a.name} Domestic Performance (${a.status.toUpperCase()})`,
        summary:
          a.status === "active"
            ? `${a.name} carried ${formatExact(a.pax[lastIdx])} passengers (${a.share[lastIdx]}% market share) in ${latestLabel}, with an all-time peak market share of ${peakShare}% in ${formatMonth(peakShareMonth)}.`
            : `${a.name} (${a.group}) operated in DGCA records from ${formatMonth(carriers.months[firstNonZeroIdx])} to ${formatMonth(carriers.months[lastNonZeroIdx])}, peaking at ${peakShare}% domestic share in ${formatMonth(peakShareMonth)}.`,
        bullets: [
          `Annual share arc: ${y2015.share[a.id]}% (2015) -> ${y2019.share[a.id]}% (2019) -> ${y2025.share[a.id]}% (2025) -> ${y2026.share[a.id]}% (2026 YTD).`,
          `Peak single-month volume: ${formatExact(peakPax)} passengers in ${formatMonth(peakPaxMonth)}.`,
          `2025 total domestic passengers: ${formatExact(y2025.pax[a.id])}${y2025.avgPlf[a.id] ? ` at ${y2025.avgPlf[a.id]}% average load factor` : ""}.`,
        ],
        stats: [
          { label: `Share (${latestLabel})`, value: `${a.share[lastIdx]}%` },
          { label: "Peak Share", value: `${peakShare}%` },
          { label: "2025 Pax", value: formatCompact(y2025.pax[a.id]) },
          { label: "2025 Avg PLF", value: y2025.avgPlf[a.id] ? `${y2025.avgPlf[a.id]}%` : "N/A" },
        ],
        citation: `DGCA Monthly Domestic Carrier Statistics (${meta.sources.domesticCarrier.range})`,
      };
    }
  }

  // 6. Fastest-Growing Corridors
  if (q.includes("fastest") || q.includes("growing") || q.includes("growth") || q.includes("boom") || q.includes("surge")) {
    const scopeAirport = airports.length === 1 ? airports[0] : null;
    const fast = getFastestGrowingRoutes(routes, { airportCode: scopeAirport, minPax2019: 200000, limit: 6 });
    const top = fast[0];
    if (top) {
      return {
        intent: "fastest_routes",
        title: scopeAirport
          ? `Fastest-Growing ${scopeAirport} Corridors (2019 to 2025)`
          : "Fastest-Growing Major Indian Corridors (2019 to 2025)",
        summary: `${top.cityA} (${top.a}) <-> ${top.cityB} (${top.b}) is the #1 fastest-growing major domestic route${scopeAirport ? ` from ${scopeAirport}` : ""}, surging ${formatPct(top.growth2019to2025, 1, true)} from ${formatCompact(top.pax2019)} passengers in 2019 to ${formatCompact(top.pax2025)} in 2025.`,
        bullets: fast.map(
          (r, i) =>
            `#${i + 1} ${r.cityA} (${r.a}) <-> ${r.cityB} (${r.b}): ${formatPct(r.growth2019to2025, 1, true)} (${formatCompact(r.pax2019)} in 2019 -> ${formatCompact(r.pax2025)} in 2025).`
        ),
        stats: fast.slice(0, 4).map((r) => ({
          label: r.id,
          value: formatPct(r.growth2019to2025, 1, true),
        })),
        highlightRoute: top.id,
        citation: `DGCA Monthly Domestic City-Pair Statistics (routes with >=200K passengers in 2019)`,
      };
    }
  }

  // 7. Single Airport Spotlight
  if (airports.length === 1) {
    const ap = getAirportByCode(routes, airports[0]);
    if (ap) {
      const topRoutes = getBusiestRoutes(routes, { airportCode: ap.code, year: "2025", limit: 5 });
      const top26 = ap.pax2025 === 0 ? getBusiestRoutes(routes, { airportCode: ap.code, year: "2026", limit: 5 }) : topRoutes;
      const yearLabel = ap.pax2025 === 0 ? "2026 YTD" : "2025";
      return {
        intent: "airport_detail",
        title: `${ap.name} (${ap.code}) Airport Spotlight`,
        summary:
          ap.pax2025 > 0
            ? `${ap.name} (${ap.code}) ranked #${ap.rank2025} in India in 2025 with ${formatCompact(ap.pax2025)} domestic passenger throughput (${formatPct(ap.growth2019to2025, 1, true)} vs 2019, ${formatPct(ap.growth2016to2025, 1, true)} vs 2016), and sits #${ap.rank2026} in 2026 YTD (${formatCompact(ap.pax2026)}).`
            : `${ap.name} (${ap.code}) launched commercial operations in 2026 and already recorded ${formatCompact(ap.pax2026)} domestic passenger throughput in Jan-Oct 2026 (#${ap.rank2026} in India).`,
        bullets: [
          `Direct domestic connectivity: ${ap.routesCount2025 || top26.length} active destinations tracked in DGCA city-pair data.`,
          ...top26.slice(0, 4).map((r, i) => {
            const partner = r.a === ap.code ? `${r.cityB} (${r.b})` : `${r.cityA} (${r.a})`;
            const vol = ap.pax2025 === 0 ? r.pax2026 : r.pax2025;
            return `#${i + 1} corridor (${yearLabel}): ${ap.code} <-> ${partner} with ${formatCompact(vol)} passengers.`;
          }),
        ],
        stats: [
          { label: "2025 Pax", value: formatCompact(ap.pax2025) },
          { label: "2026 YTD Pax", value: formatCompact(ap.pax2026) },
          { label: "vs 2019", value: formatPct(ap.growth2019to2025, 1, true) },
          { label: "2026 Rank", value: `#${ap.rank2026}` },
        ],
        highlightAirports: [ap.code],
        citation: `DGCA Monthly Domestic City-Pair Statistics (${meta.sources.domesticCity.range})`,
      };
    }
  }

  // 8. Market Concentration / Duopoly / Market Share Overview
  if (q.includes("duopoly") || q.includes("concentrat") || q.includes("hhi") || q.includes("market share") || q.includes("dominant") || q.includes("airline")) {
    return {
      intent: "market_concentration",
      title: "Indian Domestic Market Share & Duopoly Concentration",
      summary: `In ${latestLabel}, IndiGo (${meta.highlights.carrier.latestIndigoShare}%) and the Air India Group (${meta.highlights.carrier.latestAirIndiaGroupShare}%) controlled ${meta.highlights.carrier.latestDuopolyShare}% of India's scheduled domestic market. Market concentration (HHI) more than doubled from ${y2015.hhi} in 2015 to ${y2026.hhi} in 2026 YTD.`,
      bullets: [
        `IndiGo grew from ${y2015.share.indigo}% in 2015 to ${meta.highlights.carrier.latestIndigoShare}% in ${latestLabel}, peaking at ${meta.highlights.carrier.indigoPeakShare}% in ${formatMonth(meta.highlights.carrier.indigoPeakMonth)}.`,
        `Tata / Air India Group consolidated Vistara (Nov 2024) and AirAsia India into Air India (${y2026.share.air_india}%) + Air India Express (${y2026.share.air_india_express}%) = ${y2026.tataGroupShare}% in 2026 YTD.`,
        `Akasa Air climbed from 0.2% at launch (Aug 2022) to an all-time high of ${meta.highlights.carrier.latestAkasaShare}% (${formatCompact(meta.highlights.carrier.latestAkasaPax)} pax) in ${latestLabel}.`,
        `SpiceJet declined from ${y2019.share.spicejet}% in 2019 to ${meta.highlights.carrier.latestSpicejetShare}% in ${latestLabel}.`,
      ],
      stats: [
        { label: `IndiGo (${latestLabel})`, value: `${meta.highlights.carrier.latestIndigoShare}%` },
        { label: "Air India Group", value: `${meta.highlights.carrier.latestAirIndiaGroupShare}%` },
        { label: "Top-2 Duopoly", value: `${meta.highlights.carrier.latestDuopolyShare}%` },
        { label: "2026 HHI Index", value: `${y2026.hhi}` },
      ],
      citation: `DGCA Monthly Domestic Carrier Statistics (${meta.sources.domesticCarrier.range})`,
    };
  }

  // 9. Peak Day / Peak Month / Seasonality
  if (hasWord(q, "peak", "record", "season", "seasonal", "seasonality", "busiest month", "day", "daily", "covid", "lockdown")) {
    const seasonal = getSeasonalAverages(carriers);
    const sortedSeason = seasonal.slice().sort((a, b) => b.avgPax - a.avgPax);
    const peakS = sortedSeason[0];
    const troughS = sortedSeason[sortedSeason.length - 1];
    const peakDay = meta.highlights.carrier.peakDay;
    return {
      intent: "seasonality_records",
      title: "Peak Traffic Records & Seasonal Demand Pattern",
      summary: `India's all-time busiest domestic aviation month was ${formatMonth(meta.highlights.carrier.peakMonth)} with ${formatExact(meta.highlights.carrier.peakMonthPax)} scheduled passengers, while the busiest single day in MoCA reports was ${formatDateIso(peakDay.date)} with ${formatExact(peakDay.departingPax)} departing passengers.`,
      bullets: [
        `Peak single day (${formatDateIso(peakDay.date)}): ${formatExact(peakDay.departingPax)} departing passengers, ${formatExact(peakDay.footfalls)} total airport footfalls, and ${formatExact(peakDay.flights)} aircraft movements.`,
        `Post-COVID seasonality (2023-2025 avg): ${MONTH_NAMES[peakS.monthIndex]} is the busiest month (${formatCompact(peakS.avgPax)} avg), while monsoon ${MONTH_NAMES[troughS.monthIndex]} is the softest (${formatCompact(troughS.avgPax)} avg).`,
        `Full-year expansion: ${formatCompact(y2015.totalPax)} in 2015 -> ${formatCompact(y2019.totalPax)} in 2019 -> ${formatCompact(y2025.totalPax)} in 2025 (+${(((y2025.totalPax - y2015.totalPax) / y2015.totalPax) * 100).toFixed(1)}% over a decade).`,
        `COVID shock: April 2020 recorded exactly 0 scheduled domestic passengers during India's national aviation suspension.`,
      ],
      stats: [
        { label: "Peak Month", value: formatCompact(meta.highlights.carrier.peakMonthPax) },
        { label: "Peak Day Pax", value: formatCompact(peakDay.departingPax) },
        { label: "2025 Full Year", value: formatCompact(y2025.totalPax) },
        { label: "Peak Season", value: MONTH_NAMES[peakS.monthIndex] },
      ],
      citation: `DGCA Monthly Statistics & MoCA Daily Reports (${meta.sources.dailySummary.range})`,
    };
  }

  // 10. Busiest Airports or Busiest Routes
  if (hasWord(q, "airport", "airports", "hub", "hubs", "top", "busiest", "route", "routes", "corridor", "corridors")) {
    if (hasWord(q, "airport", "airports", "hub", "hubs")) {
      const topAirports = routes.airports.slice(0, 6);
      return {
        intent: "top_airports",
        title: "Busiest Indian Domestic Airports (2025 & 2026 YTD)",
        summary: `Delhi (DEL) leads India with ${formatCompact(topAirports[0].pax2025)} domestic throughput in 2025, followed by Mumbai CSMIA (BOM, ${formatCompact(topAirports[1].pax2025)}) and Bengaluru (BLR, ${formatCompact(topAirports[2].pax2025)}). In 2026 YTD, BLR (${formatCompact(topAirports[2].pax2026)}) edged ahead of BOM (${formatCompact(topAirports[1].pax2026)}).`,
        bullets: topAirports.map(
          (a, i) =>
            `#${i + 1} ${a.name} (${a.code}): ${formatCompact(a.pax2025)} in 2025 (${formatPct(a.growth2019to2025, 1, true)} vs 2019) | ${formatCompact(a.pax2026)} in 2026 YTD.`
        ),
        stats: topAirports.slice(0, 4).map((a) => ({ label: `${a.code} (2025)`, value: formatCompact(a.pax2025) })),
        citation: `DGCA Monthly Domestic City-Pair Statistics (${meta.sources.domesticCity.range})`,
      };
    }

    const topRoutes = getBusiestRoutes(routes, { year: "2025", limit: 6 });
    return {
      intent: "top_routes",
      title: "Busiest Domestic Air Corridors in India (2025)",
      summary: `Delhi-Mumbai remains India's #1 corridor at ${formatCompact(topRoutes[0].pax2025)} passengers in 2025 (down ${formatPct(topRoutes[0].growth2019to2025, 1, true)} vs 2019), followed by Bengaluru-Delhi (${formatCompact(topRoutes[1].pax2025)}) and Bengaluru-Mumbai (${formatCompact(topRoutes[2].pax2025)}).`,
      bullets: topRoutes.map(
        (r, i) =>
          `#${i + 1} ${r.cityA} (${r.a}) <-> ${r.cityB} (${r.b}): ${formatCompact(r.pax2025)} in 2025 (${formatPct(r.growth2019to2025, 1, true)} vs 2019).`
      ),
      stats: topRoutes.slice(0, 4).map((r) => ({ label: r.id, value: formatCompact(r.pax2025) })),
      highlightRoute: topRoutes[0].id,
      citation: `DGCA Monthly Domestic City-Pair Statistics (${meta.sources.domesticCity.range})`,
    };
  }

  // Fallback: executive overview of verified dataset highlights
  return {
    intent: "overview",
    title: "India Skies Verified DGCA Snapshot",
    summary: `India's domestic aviation doubled from ${formatCompact(y2015.totalPax)} flyers in 2015 to ${formatCompact(y2025.totalPax)} in 2025, led by a ${meta.highlights.carrier.latestDuopolyShare}% IndiGo + Air India Group duopoly in ${latestLabel}. Try asking about a specific route (like BLR-DEL or BLR-VNS), airline comparison, load factors, or airport ranking.`,
    bullets: [
      `IndiGo (${meta.highlights.carrier.latestIndigoShare}%) + Air India Group (${meta.highlights.carrier.latestAirIndiaGroupShare}%) = ${meta.highlights.carrier.latestDuopolyShare}% share in ${latestLabel}.`,
      `Bengaluru (BLR) surged ${formatPct(meta.highlights.routes.blrGrowth2016to2025, 1, true)} from 2016 to 2025 (${formatCompact(meta.highlights.routes.blrPax2025)}) and edged past Mumbai CSMIA in 2026 YTD.`,
      `Fastest-growing major corridor (2019->2025): Bengaluru <-> Varanasi (${formatPct(meta.highlights.routes.blrVnsGrowth, 1, true)}).`,
    ],
    stats: [
      { label: "2025 Domestic Pax", value: formatCompact(y2025.totalPax) },
      { label: "Duopoly Share", value: `${meta.highlights.carrier.latestDuopolyShare}%` },
      { label: "BLR 2025 Pax", value: formatCompact(meta.highlights.routes.blrPax2025) },
      { label: "Fastest Major Route", value: "BLR-VNS +280.8%" },
    ],
    citation: `DGCA Domestic Carrier (${meta.sources.domesticCarrier.range}) & City-Pair (${meta.sources.domesticCity.range}) Datasets`,
  };
}

export function buildGeminiPrompt(question, localAnswer, meta) {
  return [
    "You are India Skies Analyst, an aviation economist answering questions strictly from verified official DGCA (Government of India) data.",
    "RULES:",
    "1. Use ONLY the verified numbers provided below. Never invent statistics.",
    "2. Keep your answer crisp (3-5 sentences plus 3 short bullet points), cite exact months/years, and avoid em-dashes.",
    `Dataset coverage: Carriers ${meta.sources.domesticCarrier.range}, City-pairs ${meta.sources.domesticCity.range}, Daily MoCA ${meta.sources.dailySummary.range}.`,
    "",
    `User Question: ${question}`,
    "",
    "Verified DGCA Context:",
    JSON.stringify(
      {
        title: localAnswer.title,
        summary: localAnswer.summary,
        bullets: localAnswer.bullets,
        stats: localAnswer.stats,
        citation: localAnswer.citation,
      },
      null,
      2
    ),
  ].join("\n");
}
