# Launch Copy & Resume Bullets: India Skies

## X (Twitter) Post

I analyzed 142 months of real official DGCA Indian aviation data (Jan 2015 to Oct 2026) and built **India Skies**, an interactive route map, market-share tracker, and grounded AI aviation analyst.

3 numbers in the official data genuinely surprised me:

1. **90.8% domestic duopoly + Akasa's seat-fill crown:** IndiGo (66.2%) + Air India Group (24.5%) now control 90.8% of India's skies, while SpiceJet fell from 15.0% in 2019 to 1.05%. Meanwhile Akasa Air hit a record 6.7% share AND runs India's fullest planes at **92.6% avg load factor** in 2025 (beating IndiGo's 86.1%).
2. **Bengaluru (BLR) edged past Mumbai CSMIA in 2026 YTD:** BLR nearly doubled since 2016 (+94.1% to 36.09M in 2025) and reached **29.83M** in Jan-Oct 2026 vs Mumbai CSMIA's **29.58M**, as the new Navi Mumbai Airport absorbed **3.66M** flyers in its first 10 months.
3. **BLR <-> Varanasi (+280.8%) exploded while DEL <-> BOM shrank (-6.6%):** Among major routes (200K+ flyers in 2019), Bengaluru-Varanasi is India's #1 fastest-growing air corridor (237K to 903K in 2025), while Delhi-Mumbai dropped from 7.00M to 6.53M even as total Indian flying grew +16.3%.

Explore every airline, 50 airports, 220 corridors, and ask plain-English questions (zero API key needed):
https://diyu04.github.io/india-skies-dgca/

Open source & 100% real DGCA / MoCA data: https://github.com/Diyu04/india-skies-dgca

#IndianAviation #OpenData #DataViz #Bengaluru #DGCA #BuildInPublic

---

## LinkedIn Post

India's domestic air traffic more than doubled over the past decade, from **80.8 million** flyers in 2015 to **167.1 million** in 2025, hitting a single-day record of **545,847 departing passengers** on 19 April 2026.

To understand how India's skies actually transformed beneath the headlines, I pulled 142 months of official **DGCA** and **Ministry of Civil Aviation** CSV datasets (Jan 2015 to Oct 2026) and built **India Skies**, an interactive aviation dashboard, city-pair route explorer, and plain-English AI Analyst deployed free on GitHub Pages.

Three real findings that stood out once I cleaned the raw datasets:

1. **A 90.8% Duopoly, With Akasa Leading Efficiency:** In October 2026, IndiGo (66.2%, peaking at 67.4% in July 2026) and the consolidated Air India Group (Air India 12.8% + Air India Express 11.8% = 24.5%) controlled 90.8% of domestic passengers, more than doubling market concentration (HHI from 2,192 to 4,590). Yet young challenger Akasa Air climbed to an all-time high of 6.7% share (over 6x SpiceJet's 1.05%) while posting India's highest Passenger Load Factor: **92.6%** average in 2025 vs IndiGo's **86.1%**.
2. **Bengaluru's Rise & Mumbai's Dual-Airport Inflection:** Bengaluru (BLR) expanded **+94.1%** between 2016 (18.59M) and 2025 (36.09M). In January-October 2026, BLR reached **29.83M** domestic passengers, edging ahead of Mumbai's primary airport CSMIA (**29.58M**) as the newly opened Navi Mumbai Airport handled **3.66M** passengers in its first 10 months.
3. **Regional Direct Routes Outpaced Legacy Trunks:** India's #1 fastest-growing major corridor since 2019 is **Bengaluru <-> Varanasi (+280.8%**, growing from 237K to 903K passengers in 2025). Meanwhile, India's largest trunk route, **Delhi <-> Mumbai**, actually shrank **-6.6%** (7.00M to 6.53M) over the same period as direct Tier-2 connectivity reshaped how India flies.

**Engineering highlights:**
- Reproducible Python ETL pipeline that canonicalizes decade-long DGCA city renames, eliminates the `Total Domestic` double-counting pitfall, and compiles 6+ MB of raw CSVs into 168 KB of browser-ready JSON.
- Zero-build static ES Module frontend with Chart.js timelines, an interactive Leaflet flight-arc map, a 12-year seasonal heatmap, and a deterministic Zero-Key AI Aviation Analyst (plus optional Gemini API mode grounded strictly in verified JSON stats).
- Automated `node --test` data-integrity & NLP query test suite gating GitHub Pages deployments via GitHub Actions.

Try the live app here: https://diyu04.github.io/india-skies-dgca/
Source code & data pipeline: https://github.com/Diyu04/india-skies-dgca

Which Indian air corridor surprised you most?

#DataEngineering #DataVisualization #OpenData #Aviation #India #PortfolioProject #JavaScript #Python

---

## Resume Bullets (2 Options, Ready to Copy)

- **Built India Skies, an open-data Indian aviation analytics platform on 142 months of official DGCA and MoCA records (2015-2026)**, engineering a Python ETL pipeline that canonicalizes administrative airport renames, validates 100% market-share accounting, and compresses 6+ MB of civil aviation CSVs into 168 KB of static JSON powering interactive Chart.js timelines, a 50-airport Leaflet flight-arc map, and a 12-year seasonal heatmap.
- **Designed a grounded Zero-Key AI Aviation Analyst (with optional Gemini API synthesis) and CI test gate**, enabling plain-English route, airline, and load-factor queries with exact DGCA citations backed by an automated `node --test` validation suite and zero-cost GitHub Actions / GitHub Pages deployment.
