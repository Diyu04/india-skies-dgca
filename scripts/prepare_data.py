#!/usr/bin/env python3
"""
Prepare compact browser-ready JSON datasets for India Skies from official DGCA
and Ministry of Civil Aviation CSVs published by Vonter/india-aviation-traffic
(ODbL-1.0).

Usage:
  python3 scripts/prepare_data.py [--fetch] [--raw-dir /path/to/raw]
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone

BASE_RAW_URL = "https://raw.githubusercontent.com/Vonter/india-aviation-traffic/main/aggregated"

SOURCES = {
    "domestic_carrier.csv": f"{BASE_RAW_URL}/domestic/carrier.csv",
    "domestic_city.csv": f"{BASE_RAW_URL}/domestic/city.csv",
    "daily.csv": f"{BASE_RAW_URL}/daily.csv",
    "international_carrier.csv": f"{BASE_RAW_URL}/international/carrier.csv",
    "international_city.csv": f"{BASE_RAW_URL}/international/city.csv",
}

# Explicit DGCA city-name canonicalization for administrative renames and formatting
# changes across 2015-2026. Navi Mumbai (NMI) is kept distinct from Mumbai CSMIA (BOM)
# so the 2026 dual-airport shift is directly observable.
CITY_RENAME = {
    "MUMBAI (MUMBAI)": "MUMBAI",
    "MUMBAI (NAVI MUMBAI)": "NAVI MUMBAI",
    "COCHIN": "KOCHI",
    "TRIVANDRUM": "THIRUVANANTHAPURAM",
    "ALLAHABAD": "PRAYAGRAJ",
    "ALLAHABAD (PRAYAGRAJ)": "PRAYAGRAJ",
    "DEHRA DUN": "DEHRADUN",
    "MANGALORE (MANGALURU)": "MANGALORE",
    "VIJAYWADA": "VIJAYAWADA",
    "VISHAKHAPATNAM (VISAKHAPATNAM)": "VISAKHAPATNAM",
    "TIRUCHIRAPALLY": "TIRUCHIRAPPALLI",
    "NASIK": "NASHIK",
    "AYODHYA INTERNATIONAL AIRPORT": "AYODHYA",
    "GOA (DABOLIM, SOUTH GOA)": "GOA",
    "DABOLIM": "GOA",
    "MOPA, GOA": "GOA",
    "GOA (MOPA, NORTH GOA)": "GOA",
    "RAJKOT INTERNATIONAL AIRPORT": "RAJKOT",
    "HIRASAR (RAJKOT)": "RAJKOT",
    "CUDDAPAH": "KADAPA",
    "CUDDAPAH (KADAPA)": "KADAPA",
    "PONDICHERRY": "PUDUCHERRY",
    "PONDICHERRY (PUDUCHERRY)": "PUDUCHERRY",
    "ZERO AIRPORT": "ZIRO",
    "SHIVAMOGGA AIRPORT": "SHIVAMOGGA",
    "DEOGHAR AIRPORT": "DEOGHAR",
    "GONDIA AIRPORT": "GONDIA",
    "HOLLONGI AIRPORT (ITANAGAR)": "ITANAGAR",
    "KALABURAGI (KARNATAKA)": "KALABURAGI",
    "GULBARGA": "KALABURAGI",
    "BIDAR AIRPORT (KARNATAKA)": "BIDAR",
    "BHATINDA": "BATHINDA",
    "HISSAR": "HISAR",
}

# Verified Indian airport metadata: canonical city -> (IATA, display name, state, lat, lng)
AIRPORT_META = {
    "DELHI": ("DEL", "Delhi", "Delhi NCR", 28.5562, 77.1000),
    "MUMBAI": ("BOM", "Mumbai (CSMIA)", "Maharashtra", 19.0896, 72.8656),
    "NAVI MUMBAI": ("NMI", "Navi Mumbai", "Maharashtra", 18.9902, 73.0717),
    "BENGALURU": ("BLR", "Bengaluru", "Karnataka", 13.1986, 77.7066),
    "HYDERABAD": ("HYD", "Hyderabad", "Telangana", 17.2403, 78.4294),
    "KOLKATA": ("CCU", "Kolkata", "West Bengal", 22.6547, 88.4467),
    "CHENNAI": ("MAA", "Chennai", "Tamil Nadu", 12.9941, 80.1709),
    "AHMEDABAD": ("AMD", "Ahmedabad", "Gujarat", 23.0772, 72.6347),
    "PUNE": ("PNQ", "Pune", "Maharashtra", 18.5822, 73.9197),
    "GOA": ("GOA", "Goa (Dabolim + Mopa)", "Goa", 15.3808, 73.8314),
    "GUWAHATI": ("GAU", "Guwahati", "Assam", 26.1061, 91.5859),
    "KOCHI": ("COK", "Kochi", "Kerala", 10.1520, 76.4019),
    "LUCKNOW": ("LKO", "Lucknow", "Uttar Pradesh", 26.7606, 80.8893),
    "JAIPUR": ("JAI", "Jaipur", "Rajasthan", 26.8242, 75.8122),
    "BHUBANESWAR": ("BBI", "Bhubaneswar", "Odisha", 20.2444, 85.8178),
    "PATNA": ("PAT", "Patna", "Bihar", 25.5913, 85.0880),
    "INDORE": ("IDR", "Indore", "Madhya Pradesh", 22.7217, 75.8011),
    "VARANASI": ("VNS", "Varanasi", "Uttar Pradesh", 25.4524, 82.8593),
    "CHANDIGARH": ("IXC", "Chandigarh", "Chandigarh", 30.6735, 76.7885),
    "BAGDOGRA": ("IXB", "Bagdogra", "West Bengal", 26.6812, 88.3286),
    "SRINAGAR": ("SXR", "Srinagar", "Jammu & Kashmir", 33.9871, 74.7742),
    "COIMBATORE": ("CJB", "Coimbatore", "Tamil Nadu", 11.0300, 77.0434),
    "NAGPUR": ("NAG", "Nagpur", "Maharashtra", 21.0922, 79.0472),
    "VISAKHAPATNAM": ("VTZ", "Visakhapatnam", "Andhra Pradesh", 17.7212, 83.2245),
    "RAIPUR": ("RPR", "Raipur", "Chhattisgarh", 21.1804, 81.7388),
    "RANCHI": ("IXR", "Ranchi", "Jharkhand", 23.3143, 85.3217),
    "THIRUVANANTHAPURAM": ("TRV", "Thiruvananthapuram", "Kerala", 8.4821, 76.9201),
    "AMRITSAR": ("ATQ", "Amritsar", "Punjab", 31.7096, 74.7973),
    "DEHRADUN": ("DED", "Dehradun", "Uttarakhand", 30.1897, 78.1803),
    "MANGALORE": ("IXE", "Mangaluru", "Karnataka", 12.9613, 74.8901),
    "PORT BLAIR": ("IXZ", "Port Blair", "Andaman & Nicobar", 11.6412, 92.7297),
    "UDAIPUR": ("UDR", "Udaipur", "Rajasthan", 24.6177, 73.8961),
    "SURAT": ("STV", "Surat", "Gujarat", 21.1141, 72.7418),
    "BHOPAL": ("BHO", "Bhopal", "Madhya Pradesh", 23.2875, 77.3374),
    "AGARTALA": ("IXA", "Agartala", "Tripura", 23.8870, 91.2404),
    "JAMMU": ("IXJ", "Jammu", "Jammu & Kashmir", 32.6891, 74.8374),
    "VIJAYAWADA": ("VGA", "Vijayawada", "Andhra Pradesh", 16.5304, 80.7968),
    "VADODARA": ("BDQ", "Vadodara", "Gujarat", 22.3362, 73.2263),
    "IMPHAL": ("IMF", "Imphal", "Manipur", 24.7600, 93.8967),
    "RAJKOT": ("RAJ", "Rajkot", "Gujarat", 22.3092, 70.7795),
    "MADURAI": ("IXM", "Madurai", "Tamil Nadu", 9.8345, 78.0934),
    "GORAKHPUR": ("GOP", "Gorakhpur", "Uttar Pradesh", 26.7397, 83.4497),
    "TIRUPATI": ("TIR", "Tirupati", "Andhra Pradesh", 13.6325, 79.5433),
    "LEH": ("IXL", "Leh", "Ladakh", 34.1359, 77.5465),
    "JODHPUR": ("JDH", "Jodhpur", "Rajasthan", 26.2511, 73.0489),
    "KOZHIKODE": ("CCJ", "Kozhikode", "Kerala", 11.1368, 75.9553),
    "DIBRUGARH": ("DIB", "Dibrugarh", "Assam", 27.4839, 95.0169),
    "AYODHYA": ("AYJ", "Ayodhya", "Uttar Pradesh", 26.7484, 82.1503),
    "PRAYAGRAJ": ("IXD", "Prayagraj", "Uttar Pradesh", 25.4401, 81.7339),
    "TIRUCHIRAPPALLI": ("TRZ", "Tiruchirappalli", "Tamil Nadu", 10.7654, 78.7097),
}

FEATURED_AIRLINES = [
    ("indigo", "IndiGo", "#2563EB", "active", "IndiGo"),
    ("air_india", "Air India", "#DC2626", "active", "Tata / Air India Group"),
    ("air_india_express", "Air India Express", "#EA580C", "active", "Tata / Air India Group"),
    ("akasa_air", "Akasa Air", "#7C3AED", "active", "Akasa Air"),
    ("spicejet", "SpiceJet", "#EAB308", "active", "SpiceJet"),
    ("vistara", "Vistara", "#9333EA", "merged", "Tata / Air India Group (Merged Nov 2024)"),
    ("airasia_india", "AirAsia India", "#F43F5E", "merged", "Tata / Air India Group (Merged Oct 2024)"),
    ("go_first", "Go First", "#06B6D4", "ceased", "Ceased (May 2023)"),
    ("jet_airways", "Jet Airways", "#0F766E", "ceased", "Ceased (Apr 2019)"),
]


def safe_float(val: str) -> float:
    if not val:
        return 0.0
    try:
        return float(val.replace(",", "").replace("%", "").strip())
    except ValueError:
        return 0.0


def canon_city(raw: str) -> str:
    c = raw.strip().upper()
    return CITY_RENAME.get(c, c)


def fetch_raw_csvs(raw_dir: str) -> None:
    os.makedirs(raw_dir, exist_ok=True)
    for fname, url in SOURCES.items():
        dest = os.path.join(raw_dir, fname)
        print(f"Fetching {url} -> {dest}")
        urllib.request.urlretrieve(url, dest)


def build_carriers(raw_dir: str) -> tuple[dict, dict]:
    carrier_path = os.path.join(raw_dir, "domestic_carrier.csv")
    with open(carrier_path, newline="", encoding="utf-8") as f:
        rows = [
            r
            for r in csv.DictReader(f)
            if r["Type"] == "ScheduledDomestic" and r["Airline"].strip() != "Total Domestic"
        ]

    months = sorted({f"{r['Year']}-{r['Month']}" for r in rows})
    month_idx = {m: i for i, m in enumerate(months)}

    by_al_pax: dict[str, list[int]] = defaultdict(lambda: [0] * len(months))
    by_al_plf: dict[str, list[float | None]] = defaultdict(lambda: [None] * len(months))
    by_al_freight: dict[str, list[float]] = defaultdict(lambda: [0.0] * len(months))

    for r in rows:
        ym = f"{r['Year']}-{r['Month']}"
        idx = month_idx[ym]
        al = r["Airline"].strip()
        # Consolidate AIX Connect into AirAsia India's transitional lineage or Air India Express?
        # Keep exact DGCA carrier names for featured carriers, and bucket AIX Connect / smaller carriers into Others
        # while exposing Air India Group roll-up separately so nothing is altered.
        pax = round(safe_float(r["Passenger Number"]))
        by_al_pax[al][idx] += pax
        plf = safe_float(r["Passenger Load Factor"])
        if 10.0 <= plf <= 105.0:
            by_al_plf[al][idx] = round(plf, 1)
        by_al_freight[al][idx] += safe_float(r["Freight"])

    total_pax = [0] * len(months)
    for al, series in by_al_pax.items():
        for i, v in enumerate(series):
            total_pax[i] += v

    featured_names = {name for _, name, _, _, _ in FEATURED_AIRLINES}
    airlines_out = []

    for aid, name, color, status, group in FEATURED_AIRLINES:
        pax_s = by_al_pax.get(name, [0] * len(months))
        share_s = [
            round((p / total_pax[i]) * 100.0, 2) if total_pax[i] > 0 else 0.0
            for i, p in enumerate(pax_s)
        ]
        plf_s = by_al_plf.get(name, [None] * len(months))
        airlines_out.append(
            {
                "id": aid,
                "name": name,
                "color": color,
                "status": status,
                "group": group,
                "pax": pax_s,
                "share": share_s,
                "plf": plf_s,
            }
        )

    # Others bucket (Alliance Air, Star Air, Fly91, AIX Connect, JetLite, TruJet, etc.)
    others_pax = [0] * len(months)
    for al, series in by_al_pax.items():
        if al not in featured_names:
            for i, v in enumerate(series):
                others_pax[i] += v
    others_share = [
        round((p / total_pax[i]) * 100.0, 2) if total_pax[i] > 0 else 0.0
        for i, p in enumerate(others_pax)
    ]
    airlines_out.append(
        {
            "id": "others",
            "name": "Regional & Others",
            "color": "#64748B",
            "status": "active",
            "group": "Regional & Others",
            "pax": others_pax,
            "share": others_share,
            "plf": [None] * len(months),
        }
    )

    # Yearly summaries + HHI market concentration index
    years = sorted({m[:4] for m in months})
    yearly = []
    for yr in years:
        idxs = [i for i, m in enumerate(months) if m.startswith(yr + "-")]
        yr_tot = sum(total_pax[i] for i in idxs)
        shares = {}
        pax_map = {}
        plf_map = {}
        hhi = 0.0
        for al, series in by_al_pax.items():
            ap = sum(series[i] for i in idxs)
            if yr_tot > 0 and ap > 0:
                sh = (ap / yr_tot) * 100.0
                hhi += sh * sh
        for item in airlines_out:
            ap = sum(item["pax"][i] for i in idxs)
            pax_map[item["id"]] = ap
            shares[item["id"]] = round((ap / yr_tot) * 100.0, 2) if yr_tot > 0 else 0.0
            plfs = [item["plf"][i] for i in idxs if item["plf"][i] is not None]
            plf_map[item["id"]] = round(sum(plfs) / len(plfs), 1) if plfs else None

        # Combined Tata / Air India Group share (Air India + Air India Express + Vistara + AirAsia India + AIX Connect)
        tata_names = ("Air India", "Air India Express", "Vistara", "AirAsia India", "AIX Connect")
        tata_pax = sum(sum(by_al_pax.get(tn, [0] * len(months))[i] for i in idxs) for tn in tata_names)
        duopoly_share = round(((pax_map["indigo"] + tata_pax) / yr_tot) * 100.0, 2) if yr_tot > 0 else 0.0

        yearly.append(
            {
                "year": yr,
                "months": len(idxs),
                "isYtd": len(idxs) < 12,
                "totalPax": yr_tot,
                "hhi": round(hhi),
                "duopolyShare": duopoly_share,
                "tataGroupShare": round((tata_pax / yr_tot) * 100.0, 2) if yr_tot > 0 else 0.0,
                "pax": pax_map,
                "share": shares,
                "avgPlf": plf_map,
            }
        )

    # Seasonal heatmap matrix: years x 12 months
    heatmap = []
    for yr in years:
        row_vals: list[int | None] = []
        for m_num in range(1, 13):
            ym = f"{yr}-{m_num:02d}"
            row_vals.append(total_pax[month_idx[ym]] if ym in month_idx else None)
        heatmap.append({"year": yr, "months": row_vals})

    # Daily summary from daily.csv (peak day + OTP averages by airline in 2025-2026)
    daily_path = os.path.join(raw_dir, "daily.csv")
    daily_start, daily_end, daily_rows_count = "", "", 0
    peak_day = {"date": "", "departingPax": 0, "footfalls": 0, "flights": 0}
    otp_cols = {
        "IndiGo": "On Time Performance (Indigo)",
        "Akasa Air": "On Time Performance (Akasa Air)",
        "Air India": "On Time Performance (Air India)",
        "SpiceJet": "On Time Performance (Spicejet)",
        "Alliance Air": "On Time Performance (Alliance Air)",
    }
    otp_2025: dict[str, list[float]] = defaultdict(list)
    otp_2026: dict[str, list[float]] = defaultdict(list)

    with open(daily_path, newline="", encoding="utf-8") as f:
        drows = list(csv.DictReader(f))
        daily_rows_count = len(drows)
        if drows:
            daily_start = drows[0]["Date"]
            daily_end = drows[-1]["Date"]
        for r in drows:
            dep = round(safe_float(r.get("Domestic (Departing Pax)", "")))
            if dep > peak_day["departingPax"]:
                peak_day = {
                    "date": r["Date"],
                    "departingPax": dep,
                    "footfalls": round(safe_float(r.get("Domestic (Airport Footfalls)", ""))),
                    "flights": round(safe_float(r.get("Domestic (Aircraft Movements)", ""))),
                }
            yr = r["Date"][:4]
            for al, col in otp_cols.items():
                v = safe_float(r.get(col, ""))
                if 10.0 <= v <= 100.0:
                    if yr == "2025":
                        otp_2025[al].append(v)
                    elif yr == "2026":
                        otp_2026[al].append(v)

    otp_summary = {}
    for al in otp_cols:
        otp_summary[al] = {
            "avg2025": round(sum(otp_2025[al]) / len(otp_2025[al]), 1) if otp_2025[al] else None,
            "avg2026": round(sum(otp_2026[al]) / len(otp_2026[al]), 1) if otp_2026[al] else None,
            "samples2026": len(otp_2026[al]),
        }

    # Latest month stats for meta
    latest_idx = len(months) - 1
    latest_month = months[latest_idx]
    peak_month_val = max(total_pax)
    peak_month = months[total_pax.index(peak_month_val)]

    indigo_obj = next(a for a in airlines_out if a["id"] == "indigo")
    indigo_peak_share = max(indigo_obj["share"])
    indigo_peak_month = months[indigo_obj["share"].index(indigo_peak_share)]

    akasa_obj = next(a for a in airlines_out if a["id"] == "akasa_air")
    spice_obj = next(a for a in airlines_out if a["id"] == "spicejet")
    ai_obj = next(a for a in airlines_out if a["id"] == "air_india")
    aix_obj = next(a for a in airlines_out if a["id"] == "air_india_express")

    carrier_meta = {
        "monthsCount": len(months),
        "startMonth": months[0],
        "endMonth": latest_month,
        "dailyRange": [daily_start, daily_end],
        "dailyRows": daily_rows_count,
        "latestMonth": latest_month,
        "latestTotalPax": total_pax[latest_idx],
        "latestIndigoShare": indigo_obj["share"][latest_idx],
        "latestAirIndiaGroupShare": round(
            ai_obj["share"][latest_idx] + aix_obj["share"][latest_idx], 2
        ),
        "latestDuopolyShare": round(
            indigo_obj["share"][latest_idx]
            + ai_obj["share"][latest_idx]
            + aix_obj["share"][latest_idx],
            2,
        ),
        "latestAkasaShare": akasa_obj["share"][latest_idx],
        "latestAkasaPax": akasa_obj["pax"][latest_idx],
        "latestSpicejetShare": spice_obj["share"][latest_idx],
        "indigoPeakShare": indigo_peak_share,
        "indigoPeakMonth": indigo_peak_month,
        "peakMonth": peak_month,
        "peakMonthPax": peak_month_val,
        "peakDay": peak_day,
        "pax2015": yearly[0]["totalPax"],
        "pax2019": next(y["totalPax"] for y in yearly if y["year"] == "2019"),
        "pax2025": next(y["totalPax"] for y in yearly if y["year"] == "2025"),
        "akasaAvgPlf2025": next(y["avgPlf"]["akasa_air"] for y in yearly if y["year"] == "2025"),
        "akasaAvgPlf2026": next(y["avgPlf"]["akasa_air"] for y in yearly if y["year"] == "2026"),
        "indigoAvgPlf2025": next(y["avgPlf"]["indigo"] for y in yearly if y["year"] == "2025"),
    }

    carriers_json = {
        "months": months,
        "totalPax": total_pax,
        "airlines": airlines_out,
        "yearly": yearly,
        "heatmap": heatmap,
        "dailySummary": {
            "range": [daily_start, daily_end],
            "rows": daily_rows_count,
            "peakDay": peak_day,
            "otp": otp_summary,
        },
    }
    return carriers_json, carrier_meta


def build_routes(raw_dir: str) -> tuple[dict, dict]:
    city_path = os.path.join(raw_dir, "domestic_city.csv")
    with open(city_path, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    months = sorted({f"{r['Year']}-{r['Month']}" for r in rows})
    month_idx = {m: i for i, m in enumerate(months)}

    # Detect missing months in DGCA city-pair archive
    expected = []
    for y in range(int(months[0][:4]), int(months[-1][:4]) + 1):
        for m in range(1, 13):
            ym = f"{y}-{m:02d}"
            if months[0] <= ym <= months[-1]:
                expected.append(ym)
    missing_months = sorted(set(expected) - set(months))

    city_yearly: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    city_monthly: dict[str, list[int]] = defaultdict(lambda: [0] * len(months))
    city_routes_2025: dict[str, set[str]] = defaultdict(set)

    route_yearly: dict[tuple[str, str], dict[str, int]] = defaultdict(lambda: defaultdict(int))
    route_monthly: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0] * len(months))
    route_freight_2025: dict[tuple[str, str], float] = defaultdict(float)

    for r in rows:
        yr = r["Year"]
        ym = f"{yr}-{r['Month']}"
        idx = month_idx[ym]
        c1, c2 = canon_city(r["City1"]), canon_city(r["City2"])
        if not c1 or not c2 or c1 == c2:
            continue
        pax = round(safe_float(r["PaxToCity2"]) + safe_float(r["PaxFromCity2"]))
        freight = safe_float(r["FreightToCity2"]) + safe_float(r["FreightFromCity2"])
        if pax == 0 and freight == 0:
            continue

        pair = (c1, c2) if c1 < c2 else (c2, c1)
        route_yearly[pair][yr] += pax
        route_monthly[pair][idx] += pax
        if yr == "2025":
            route_freight_2025[pair] += freight
            if pax > 0:
                city_routes_2025[c1].add(c2)
                city_routes_2025[c2].add(c1)

        city_yearly[c1][yr] += pax
        city_yearly[c2][yr] += pax
        city_monthly[c1][idx] += pax
        city_monthly[c2][idx] += pax

    # Build top airports (all airports in AIRPORT_META that appear in dataset)
    airport_list = []
    for canonical, (code, name, state, lat, lng) in AIRPORT_META.items():
        if canonical not in city_yearly:
            continue
        yp = city_yearly[canonical]
        p16 = yp.get("2016", 0)
        p19 = yp.get("2019", 0)
        p25 = yp.get("2025", 0)
        p26 = yp.get("2026", 0)
        g19 = round(((p25 - p19) / p19) * 100.0, 1) if p19 > 0 else None
        g16 = round(((p25 - p16) / p16) * 100.0, 1) if p16 > 0 else None
        airport_list.append(
            {
                "code": code,
                "name": name,
                "canonical": canonical,
                "state": state,
                "lat": lat,
                "lng": lng,
                "pax2016": p16,
                "pax2019": p19,
                "pax2023": yp.get("2023", 0),
                "pax2024": yp.get("2024", 0),
                "pax2025": p25,
                "pax2026": p26,
                "growth2019to2025": g19,
                "growth2016to2025": g16,
                "routesCount2025": len(city_routes_2025[canonical]),
            }
        )

    airport_list.sort(key=lambda a: -a["pax2025"])
    for i, a in enumerate(airport_list, 1):
        a["rank2025"] = i
    ranked_2026 = sorted(airport_list, key=lambda a: -a["pax2026"])
    rank26_map = {a["code"]: i for i, a in enumerate(ranked_2026, 1)}
    for a in airport_list:
        a["rank2026"] = rank26_map[a["code"]]

    meta_codes = {canonical: meta[0] for canonical, meta in AIRPORT_META.items()}
    meta_names = {canonical: meta[1] for canonical, meta in AIRPORT_META.items()}

    # Recent 36 months slice for route trendlines
    recent_months = months[-36:]
    recent_start_idx = len(months) - 36

    # Keep top 220 routes between mapped airports (sorted by 2025 + 2026 pax)
    mapped_routes = [
        (pair, yrs)
        for pair, yrs in route_yearly.items()
        if pair[0] in meta_codes and pair[1] in meta_codes
    ]
    mapped_routes.sort(key=lambda x: -(x[1].get("2025", 0) + x[1].get("2026", 0)))

    routes_out = []
    for pair, yrs in mapped_routes[:220]:
        c1, c2 = pair
        code1, code2 = meta_codes[c1], meta_codes[c2]
        # Canonical route id sorted by IATA code (with BLR first if BLR is part of it? Keep alphabetical IATA for deterministic lookup)
        if code1 > code2:
            c1, c2 = c2, c1
            code1, code2 = code2, code1
        p16 = yrs.get("2016", 0)
        p19 = yrs.get("2019", 0)
        p25 = yrs.get("2025", 0)
        p26 = yrs.get("2026", 0)
        g19 = round(((p25 - p19) / p19) * 100.0, 1) if p19 >= 50000 else None
        g16 = round(((p25 - p16) / p16) * 100.0, 1) if p16 >= 50000 else None
        routes_out.append(
            {
                "id": f"{code1}-{code2}",
                "a": code1,
                "b": code2,
                "cityA": meta_names[c1],
                "cityB": meta_names[c2],
                "pax2016": p16,
                "pax2019": p19,
                "pax2022": yrs.get("2022", 0),
                "pax2023": yrs.get("2023", 0),
                "pax2024": yrs.get("2024", 0),
                "pax2025": p25,
                "pax2026": p26,
                "growth2019to2025": g19,
                "growth2016to2025": g16,
                "freight2025": round(route_freight_2025[pair], 1),
                "monthlyRecent": route_monthly[pair][recent_start_idx:],
            }
        )

    # Dedicated Bengaluru (BLR) spotlight + top metro comparison monthly series
    blr_spotlight = {
        "months": months,
        "monthlyComparison": {
            "DEL": city_monthly["DELHI"],
            "BOM": city_monthly["MUMBAI"],
            "NMI": city_monthly["NAVI MUMBAI"],
            "BLR": city_monthly["BENGALURU"],
            "HYD": city_monthly["HYDERABAD"],
        },
    }

    # Verify key route facts for meta
    blr_airport = next(a for a in airport_list if a["code"] == "BLR")
    bom_airport = next(a for a in airport_list if a["code"] == "BOM")
    nmi_airport = next(a for a in airport_list if a["code"] == "NMI")
    del_bom = next(r for r in routes_out if r["id"] == "BOM-DEL")
    blr_del = next(r for r in routes_out if r["id"] == "BLR-DEL")
    blr_vns = next(r for r in routes_out if r["id"] == "BLR-VNS")

    # Fastest-growing major route (2019 >= 200k pax)
    fast_major = sorted(
        [r for r in routes_out if r["pax2019"] >= 200000 and r["growth2019to2025"] is not None],
        key=lambda r: -r["growth2019to2025"],
    )

    routes_meta = {
        "monthsCount": len(months),
        "startMonth": months[0],
        "endMonth": months[-1],
        "missingMonths": missing_months,
        "airportsCount": len(airport_list),
        "routesCount": len(routes_out),
        "totalRawRoutes": len(route_yearly),
        "blrPax2016": blr_airport["pax2016"],
        "blrPax2019": blr_airport["pax2019"],
        "blrPax2025": blr_airport["pax2025"],
        "blrPax2026": blr_airport["pax2026"],
        "bomPax2025": bom_airport["pax2025"],
        "bomPax2026": bom_airport["pax2026"],
        "nmiPax2026": nmi_airport["pax2026"],
        "blrGrowth2016to2025": blr_airport["growth2016to2025"],
        "blrGrowth2019to2025": blr_airport["growth2019to2025"],
        "delBomPax2019": del_bom["pax2019"],
        "delBomPax2025": del_bom["pax2025"],
        "delBomGrowth": del_bom["growth2019to2025"],
        "blrDelPax2025": blr_del["pax2025"],
        "blrDelGrowth": blr_del["growth2019to2025"],
        "fastestMajorRoute": {
            "id": fast_major[0]["id"],
            "label": f"{fast_major[0]['cityA']} <-> {fast_major[0]['cityB']}",
            "pax2019": fast_major[0]["pax2019"],
            "pax2025": fast_major[0]["pax2025"],
            "growth": fast_major[0]["growth2019to2025"],
        },
        "blrVnsGrowth": blr_vns["growth2019to2025"],
    }

    routes_json = {
        "months": months,
        "recentMonths": recent_months,
        "missingMonths": missing_months,
        "airports": airport_list,
        "routes": routes_out,
        "blrSpotlight": blr_spotlight,
    }
    return routes_json, routes_meta


def main() -> None:
    parser = argparse.ArgumentParser(description="Build India Skies JSON from DGCA CSVs")
    parser.add_argument("--fetch", action="store_true", help="Download latest CSVs from GitHub first")
    parser.add_argument(
        "--raw-dir",
        default=os.path.join(os.path.dirname(__file__), "..", "data", "raw"),
        help="Directory containing raw DGCA CSV files",
    )
    parser.add_argument(
        "--out-dir",
        default=os.path.join(os.path.dirname(__file__), "..", "data"),
        help="Output directory for browser-ready JSON files",
    )
    args = parser.parse_args()

    raw_dir = os.path.abspath(args.raw_dir)
    out_dir = os.path.abspath(args.out_dir)

    if args.fetch:
        fetch_raw_csvs(raw_dir)

    os.makedirs(out_dir, exist_ok=True)
    carriers_json, carrier_meta = build_carriers(raw_dir)
    routes_json, routes_meta = build_routes(raw_dir)

    meta_json = {
        "project": "India Skies",
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "license": "Open Data Commons Open Database License (ODbL-1.0)",
        "attribution": [
            "Directorate General of Civil Aviation (DGCA), Government of India (https://www.dgca.gov.in/)",
            "Ministry of Civil Aviation, Government of India (https://www.civilaviation.gov.in/)",
            "Aggregated dataset by Vonter/india-aviation-traffic (https://github.com/Vonter/india-aviation-traffic)",
        ],
        "sources": {
            "domesticCarrier": {
                "url": SOURCES["domestic_carrier.csv"],
                "range": f"{carrier_meta['startMonth']} to {carrier_meta['endMonth']}",
                "months": carrier_meta["monthsCount"],
            },
            "domesticCity": {
                "url": SOURCES["domestic_city.csv"],
                "range": f"{routes_meta['startMonth']} to {routes_meta['endMonth']}",
                "months": routes_meta["monthsCount"],
                "missingMonths": routes_meta["missingMonths"],
            },
            "dailySummary": {
                "url": SOURCES["daily.csv"],
                "range": f"{carrier_meta['dailyRange'][0]} to {carrier_meta['dailyRange'][1]}",
                "rows": carrier_meta["dailyRows"],
            },
        },
        "highlights": {
            "carrier": carrier_meta,
            "routes": routes_meta,
        },
    }

    outputs = {
        "meta.json": meta_json,
        "carriers.json": carriers_json,
        "routes.json": routes_json,
    }
    for fname, payload in outputs.items():
        path = os.path.join(out_dir, fname)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(payload, f, separators=(",", ":"))
        size_kb = os.path.getsize(path) / 1024
        print(f"Wrote {path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
