import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { formatCompact, formatMonth, formatPct } from "../src/format.js";
import {
  findRoute,
  getAirportByCode,
  getBusiestRoutes,
  getFastestGrowingRoutes,
  getLatestCarrierSnapshot,
  getSeasonalAverages,
} from "../src/metrics.js";
import { answerAviationQuestion, buildGeminiPrompt } from "../src/queryEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "data");

const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "meta.json"), "utf8"));
const carriers = JSON.parse(fs.readFileSync(path.join(dataDir, "carriers.json"), "utf8"));
const routes = JSON.parse(fs.readFileSync(path.join(dataDir, "routes.json"), "utf8"));

test("DGCA carrier dataset integrity: date range, non-zero totals, and 100% share sum", () => {
  assert.equal(carriers.months.length, 142);
  assert.equal(carriers.months[0], "2015-01");
  assert.equal(carriers.months.at(-1), "2026-10");
  assert.equal(carriers.totalPax.length, carriers.months.length);

  // Every active month (excluding Apr 2020 COVID suspension) must sum to ~100% across airlines
  carriers.months.forEach((ym, i) => {
    const shareSum = carriers.airlines.reduce((acc, a) => acc + a.share[i], 0);
    if (ym === "2020-04") {
      assert.equal(carriers.totalPax[i], 0, "April 2020 must be 0 scheduled pax");
    } else {
      assert.ok(
        shareSum >= 99.0 && shareSum <= 101.0,
        `Month ${ym} market shares should sum to ~100% (got ${shareSum.toFixed(2)}%)`
      );
    }
  });
});

test("Verified real DGCA headline airline metrics", () => {
  const y2025 = carriers.yearly.find((y) => y.year === "2025");
  assert.ok(y2025.totalPax > 165_000_000 && y2025.totalPax < 170_000_000);

  const latest = getLatestCarrierSnapshot(carriers);
  assert.equal(latest.latestMonth, "2026-10");
  assert.equal(latest.rankings[0].id, "indigo");
  assert.ok(latest.rankings[0].share > 65 && latest.rankings[0].share < 68);
  assert.ok(meta.highlights.carrier.latestDuopolyShare > 90.0);

  // Akasa Air leads PLF in 2025
  assert.ok(y2025.avgPlf.akasa_air > y2025.avgPlf.indigo);
  assert.ok(y2025.avgPlf.akasa_air > 90);
});

test("Verified real DGCA city-pair rankings and Bengaluru (BLR) spotlight", () => {
  assert.equal(routes.airports.length, 50);
  assert.equal(routes.routes.length, 220);
  assert.deepEqual(routes.missingMonths, ["2021-05", "2024-05"]);

  const blr = getAirportByCode(routes, "BLR");
  const bom = getAirportByCode(routes, "BOM");
  const nmi = getAirportByCode(routes, "NMI");
  assert.ok(blr && bom && nmi);
  assert.ok(blr.growth2016to2025 > 90, "BLR grew >90% from 2016 to 2025");
  assert.ok(blr.pax2026 > bom.pax2026, "BLR edged past BOM CSMIA in 2026 YTD");
  assert.ok(nmi.pax2026 > 3_500_000, "Navi Mumbai exceeded 3.5M in Jan-Oct 2026");

  // Busiest route in India is BOM-DEL, #2 is BLR-DEL
  const busiest = getBusiestRoutes(routes, { year: "2025", limit: 5 });
  assert.equal(busiest[0].id, "BOM-DEL");
  assert.equal(busiest[1].id, "BLR-DEL");
  assert.ok(busiest[0].growth2019to2025 < 0, "DEL-BOM declined vs 2019");

  // Fastest-growing major route (2019 >= 200k) is BLR-VNS
  const fastest = getFastestGrowingRoutes(routes, { minPax2019: 200000, limit: 5 });
  assert.equal(fastest[0].id, "BLR-VNS");
  assert.ok(fastest[0].growth2019to2025 > 270);

  // Airport-scoped route filtering works
  const blrRoutes = getBusiestRoutes(routes, { airportCode: "BLR", year: "2025", limit: 5 });
  assert.equal(blrRoutes[0].id, "BLR-DEL");
  assert.equal(blrRoutes[1].id, "BLR-BOM");
  assert.ok(blrRoutes.every((r) => r.a === "BLR" || r.b === "BLR"));

  // Direct route lookup is order-independent
  assert.equal(findRoute(routes, "DEL", "BLR")?.id, "BLR-DEL");
  assert.equal(findRoute(routes, "BLR", "DEL")?.id, "BLR-DEL");
});

test("Seasonal averages compute 12 valid months with peak > monsoon trough", () => {
  const seasonal = getSeasonalAverages(carriers);
  assert.equal(seasonal.length, 12);
  assert.ok(seasonal.every((s) => s.avgPax > 10_000_000));
  const mayAvg = seasonal[4].avgPax;
  const augAvg = seasonal[7].avgPax;
  assert.ok(mayAvg > augAvg, "May peak should exceed August monsoon average");
});

test("AI Aviation Analyst query engine answers key natural-language queries with cited stats", () => {
  const ctx = { meta, carriers, routes };

  const q1 = answerAviationQuestion("How did BLR-DEL grow?", ctx);
  assert.equal(q1.intent, "route_detail");
  assert.equal(q1.highlightRoute, "BLR-DEL");
  assert.match(q1.summary, /4,613,046/);

  const q2 = answerAviationQuestion("Compare IndiGo vs Air India market share", ctx);
  assert.equal(q2.intent, "airline_compare");
  assert.match(q2.summary, /IndiGo/);
  assert.match(q2.summary, /Air India/);
  assert.match(q2.summary, /66\.23%/);

  const q3 = answerAviationQuestion("Did Bengaluru overtake Mumbai?", ctx);
  assert.equal(q3.intent, "airport_compare");
  assert.match(q3.summary, /Bengaluru/);
  assert.match(q3.bullets.join(" "), /Navi Mumbai/);

  const q4 = answerAviationQuestion("What are the fastest growing routes in India?", ctx);
  assert.equal(q4.intent, "fastest_routes");
  assert.equal(q4.highlightRoute, "BLR-VNS");
  assert.match(q4.summary, /280\.8%/);

  const q5 = answerAviationQuestion("Which airline has the highest passenger load factor?", ctx);
  assert.equal(q5.intent, "plf_otp");
  assert.match(q5.summary, /Akasa Air/);
  assert.match(q5.summary, /92\.6%/);

  const q6 = answerAviationQuestion("What was the peak single day for domestic flights?", ctx);
  assert.equal(q6.intent, "seasonality_records");
  assert.match(q6.summary, /545,847/);

  const q7 = answerAviationQuestion("Tell me about Akasa Air", ctx);
  assert.equal(q7.intent, "airline_detail");
  assert.match(q7.summary, /6\.71%/);

  const q8 = answerAviationQuestion("Tell me about random unknown topic xyz", ctx);
  assert.equal(q8.intent, "overview");
  assert.ok(q8.stats.length === 4);

  const prompt = buildGeminiPrompt("How did BLR-DEL grow?", q1, meta);
  assert.match(prompt, /4,613,046/);
  assert.match(prompt, /Never invent statistics/);
});

test("Formatters produce crisp output", () => {
  assert.equal(formatCompact(167105101), "167.11M");
  assert.equal(formatCompact(903147), "903.1K");
  assert.equal(formatPct(280.8, 1, true), "+280.8%");
  assert.equal(formatMonth("2026-10"), "Oct 2026");
});
