# India Skies: Interactive DGCA Indian Aviation Explorer & AI Analyst

Live Demo: **[https://diyu04.github.io/india-skies-dgca/](https://diyu04.github.io/india-skies-dgca/)**

**India Skies** is a zero-build, open-data interactive dashboard and grounded AI analyst built on **100% real official Directorate General of Civil Aviation (DGCA)** and **Ministry of Civil Aviation (MoCA)** datasets covering **142 months (January 2015 to October 2026)**.

## Key Real Findings Uncovered in the Data

1. **90.8% Domestic Duopoly & Akasa Air's Load Factor Crown:** In October 2026, IndiGo (**66.2%**, peaking at **67.4%** in July 2026) and the Tata / Air India Group (Air India **12.8%** + Air India Express **11.8%** = **24.5%**) controlled **90.8%** of India's scheduled domestic market. Market concentration (HHI) more than doubled from **2,192** in 2015 to **4,590** in 2026 YTD. Meanwhile, **Akasa Air** climbed from **0.2%** at launch (August 2022) to **6.7%** (**892K** passengers) in October 2026 while running India's fullest planes (**92.6%** average Passenger Load Factor in 2025, **90.8%** in 2026 YTD vs IndiGo's **86.1%**).
2. **Bengaluru (BLR) Edges Past Mumbai CSMIA (BOM) in 2026 YTD:** Bengaluru nearly doubled from **18.59M** domestic passengers in 2016 to **36.09M** in 2025 (**+94.1%**). In January to October 2026, BLR reached **29.83M**, moving ahead of Mumbai's primary airport CSMIA (**29.58M**) as the new **Navi Mumbai Airport (NMI)** absorbed **3.66M** domestic flyers in its first 10 months.
3. **BLR <-> Varanasi (+280.8%) Leads Growth While DEL <-> BOM Shrank (-6.6%):** Among major corridors with 200K+ passengers in 2019, **Bengaluru <-> Varanasi** surged **+280.8%** (from **237K** in 2019 to **903K** in 2025). Over the same period, India's iconic #1 trunk corridor **Delhi <-> Mumbai** declined **-6.6%** (**7.00M** to **6.53M**) even as total domestic flyers grew **+16.3%** (**143.7M** to **167.1M**).

## Features

- **Airline Market Share River, Volume & Load Factor Timeline:** Powered by **Apache ECharts 5** with a 100% stacked market-share river, interactive DataZoom timeline slider, vertical milestone markers (Jet Airways exit, COVID April 2020 zero-month, Akasa launch, Go First exit, Vistara merger), an ECharts radial HHI antitrust concentration gauge, and MoCA On-Time Performance comparison.
- **Interactive India Airspace Map & Boarding Pass Explorer:** Apache ECharts 5 Geo map of all 35 Indian states and 50 airports with animated flying airplane trails along 220 major corridors, Bengaluru (BLR) spotlight default, hub quick-filters, Busiest / Fastest-Growing / 2026 YTD rankings, live search, and a tactile DGCA Corridor Boarding Pass with a 36-month gradient sparkline.
- **Bengaluru (BLR) Spotlight & Dual-Airport Shift:** Direct monthly throughput comparison of Delhi (DEL), Bengaluru (BLR), Mumbai CSMIA (BOM), Navi Mumbai (NMI), and Hyderabad (HYD) with a shaded 2026 crossover band.
- **12-Year Seasonal Traffic Heatmap:** Interactive ECharts matrix heatmap (2015 to 2026) with a draggable `visualMap` slider revealing summer May peaks (all-time record **15.39M** in May 2026), monsoon troughs, festive winter demand, and the April 2020 lockdown shock (**0** scheduled domestic passengers).
- **Plain-English AI Aviation Analyst:** Works 100% offline in **Zero-Key Local Mode** with exact cited DGCA numbers and click-to-jump map links, plus an optional **Google Gemini API Mode** (user-supplied free API key stored only in `sessionStorage`) grounded strictly in verified JSON statistics.

## Official Data Sources & Attribution

All datasets are sourced from the open **[Vonter/india-aviation-traffic](https://github.com/Vonter/india-aviation-traffic)** repository (**ODbL-1.0**), aggregated directly from the **[Directorate General of Civil Aviation (DGCA)](https://www.dgca.gov.in/)** and **[Ministry of Civil Aviation (MoCA)](https://www.civilaviation.gov.in/)**:

| Dataset | Exact Source URL | Coverage | Notes |
| --- | --- | --- | --- |
| Domestic Carrier Traffic | `https://raw.githubusercontent.com/Vonter/india-aviation-traffic/main/aggregated/domestic/carrier.csv` | `2015-01` to `2026-10` (142 months) | Filtered to `ScheduledDomestic`, excluding DGCA's `Total Domestic` summary row so market shares sum to 100%. |
| Domestic City-Pair Traffic | `https://raw.githubusercontent.com/Vonter/india-aviation-traffic/main/aggregated/domestic/city.csv` | `2015-04` to `2026-10` (137 months) | DGCA archive omits `2021-05` and `2024-05`. Administrative renames canonicalized; Navi Mumbai (`NMI`) kept separate from Mumbai CSMIA (`BOM`). |
| MoCA Daily Aviation Reports | `https://raw.githubusercontent.com/Vonter/india-aviation-traffic/main/aggregated/daily.csv` | `2020-07-07` to `2026-09-20` (1,300 snapshots) | Used for peak single-day departing passenger record (`545,847` on 19 Apr 2026) and 2026 carrier OTP averages. |

## Project Structure

```text
india-skies-dgca/
├── index.html                  # Responsive single-page dashboard
├── styles.css                  # Dark aviation-telemetry editorial theme
├── data/
│   ├── meta.json               # Exact source URLs, date ranges, headline highlights (2.2 KB)
│   ├── carriers.json           # 142-month carrier shares, pax, PLF, HHI, heatmap, OTP (36 KB)
│   ├── routes.json             # 50 airports, 220 corridors, 36-month trends, BLR spotlight (129 KB)
│   └── india-states.geo.json   # Simplified 35-state India GeoJSON for ECharts Geo map (45 KB)
├── scripts/
│   └── prepare_data.py         # Reproducible CSV -> JSON aggregation pipeline (--fetch supported)
├── src/
│   ├── app.js                  # UI orchestration, boarding pass, AI dispatch controller
│   ├── charts.js               # Apache ECharts 5 builders (river, HHI gauge, crossover, heatmap, sparkline)
│   ├── map.js                  # Apache ECharts 5 Geo India flight-corridor map with animated planes
│   ├── metrics.js              # Pure route/airport/airline ranking helpers
│   ├── queryEngine.js          # Zero-key NLP aviation query engine + Gemini grounding builder
│   └── format.js               # Number, percentage, and date formatters
├── tests/
│   └── aviation.test.mjs       # Node.js built-in test runner suite (node --test)
└── .github/workflows/
    └── deploy.yml              # CI test gate + GitHub Pages deployment
```

## Running Locally & Regenerating Data

Zero build tools or `npm install` required.

```bash
# 1. (Optional) Re-fetch latest official DGCA CSVs and regenerate compact JSONs
python3 scripts/prepare_data.py --fetch

# 2. Run automated unit tests
node --test tests/*.test.mjs

# 3. Serve locally on port 8772
python3 -m http.server 8772
# Open http://localhost:8772
```

## License

Code is released under the MIT License. Underlying aviation data is licensed under the **Open Database License (ODbL-1.0)** with attribution to DGCA, Ministry of Civil Aviation, and Vonter/india-aviation-traffic.
