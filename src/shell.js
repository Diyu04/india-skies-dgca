import { formatExact } from "./format.js";

const PAGE_SHARE_META = {
  "index.html": {
    slug: "india-skies-flight-map",
    text: "Explore 142 months of real official DGCA Indian aviation data: 50 airports, 220 corridors, Bengaluru-Varanasi +280.8%, and animated flight routes on India Skies:",
    bg: "#080f1e",
    chartIds: ["india-map"],
  },
  "airlines.html": {
    slug: "india-skies-duopoly",
    text: "IndiGo (66.2%) + Air India Group (24.5%) now control 90.8% of India's domestic skies, while Akasa Air leads seat fill at 92.6% PLF. Real DGCA 2015-2026 data:",
    bg: "#fffdf8",
    chartIds: ["airlines-chart", "hhi-gauge"],
  },
  "bengaluru.html": {
    slug: "india-skies-blr-vs-bom",
    text: "Bengaluru (29.83M) edged past Mumbai CSMIA (29.58M) in Jan-Oct 2026 as Navi Mumbai absorbed 3.66M flyers in its debut 10 months. Real DGCA data:",
    bg: "#fffdf8",
    chartIds: ["blr-chart"],
  },
  "pulse.html": {
    slug: "india-skies-seasonal-clock",
    text: "12 years of Indian domestic flying in one polar flight clock: May 2026 record 15.39M flyers, 545.8K peak day, and Apr 2020 COVID zero. Real DGCA data:",
    bg: "#fffdf8",
    chartIds: ["clock-chart", "grid-chart"],
  },
  "ask.html": {
    slug: "india-skies-ai-analyst",
    text: "Ask plain-English questions on 142 months of real DGCA Indian aviation data (zero API key needed) on India Skies:",
    bg: "#080f1e",
    chartIds: [],
  },
};

export async function loadAviationData({ includeGeo = false } = {}) {
  const reqs = [
    fetch("./data/meta.json").then((r) => r.json()),
    fetch("./data/carriers.json").then((r) => r.json()),
    fetch("./data/routes.json").then((r) => r.json()),
  ];
  if (includeGeo) {
    reqs.push(fetch("./data/india-states.geo.json").then((r) => r.json()));
  }
  const [meta, carriers, routes, indiaGeo] = await Promise.all(reqs);
  if (indiaGeo && window.echarts) {
    window.echarts.registerMap("india", indiaGeo);
  }
  return { meta, carriers, routes };
}

function getCurrentPageKey() {
  const last = window.location.pathname.split("/").pop() || "index.html";
  return PAGE_SHARE_META[last] ? last : "index.html";
}

function getCanonicalUrl() {
  if (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") {
    const page = getCurrentPageKey();
    return page === "index.html"
      ? "https://diyu04.github.io/india-skies-dgca/"
      : `https://diyu04.github.io/india-skies-dgca/${page}`;
  }
  return window.location.href;
}

function findActiveEChart(chartIds) {
  if (!window.echarts) return null;
  for (const id of chartIds) {
    const el = document.getElementById(id);
    if (!el || el.offsetParent === null) continue;
    const inst = window.echarts.getInstanceByDom(el);
    if (inst) return inst;
  }
  return null;
}

function mountShareMenu() {
  const dataBtn = document.getElementById("open-sources-btn");
  if (!dataBtn) return;

  const wrapper = document.createElement("div");
  wrapper.className = "top-actions";
  dataBtn.parentNode.insertBefore(wrapper, dataBtn);

  const shareBtn = document.createElement("button");
  shareBtn.type = "button";
  shareBtn.id = "open-share-btn";
  shareBtn.className = "share-btn";
  shareBtn.setAttribute("aria-haspopup", "menu");
  shareBtn.setAttribute("aria-expanded", "false");
  shareBtn.innerHTML = "Share ↗";

  const pageKey = getCurrentPageKey();
  const cfg = PAGE_SHARE_META[pageKey];

  const menu = document.createElement("div");
  menu.className = "share-menu hidden";
  menu.id = "share-menu";
  menu.setAttribute("role", "menu");
  menu.innerHTML = `
    <button class="share-item" type="button" data-share="x">Post on X <span class="k">𝕏</span></button>
    <button class="share-item" type="button" data-share="linkedin">Share on LinkedIn <span class="k">in</span></button>
    <button class="share-item" type="button" data-share="copy">Copy Page Link <span class="k">URL</span></button>
    ${cfg.chartIds.length ? `<button class="share-item" type="button" data-share="png">Save Visual PNG <span class="k">2x</span></button>` : ""}`;

  wrapper.appendChild(shareBtn);
  wrapper.appendChild(dataBtn);
  wrapper.appendChild(menu);

  const closeMenu = () => {
    menu.classList.add("hidden");
    shareBtn.setAttribute("aria-expanded", "false");
  };

  shareBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !menu.classList.contains("hidden");
    menu.classList.toggle("hidden", isOpen);
    shareBtn.setAttribute("aria-expanded", String(!isOpen));
  });

  document.addEventListener("click", (e) => {
    if (!wrapper.contains(e.target)) closeMenu();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  menu.querySelectorAll(".share-item").forEach((item) => {
    item.addEventListener("click", async () => {
      const action = item.dataset.share;
      const url = getCanonicalUrl();

      if (action === "x") {
        const intent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(cfg.text)}&url=${encodeURIComponent(url)}`;
        window.open(intent, "_blank", "noopener,noreferrer");
        closeMenu();
      } else if (action === "linkedin") {
        const li = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
        window.open(li, "_blank", "noopener,noreferrer");
        closeMenu();
      } else if (action === "copy") {
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          // Fallback ignored in restricted environments
        }
        const k = item.querySelector(".k");
        const prev = k.textContent;
        k.textContent = "Copied!";
        setTimeout(() => {
          k.textContent = prev;
          closeMenu();
        }, 900);
      } else if (action === "png") {
        const chart = findActiveEChart(cfg.chartIds);
        if (chart) {
          const dataUrl = chart.getDataURL({
            type: "png",
            pixelRatio: 2,
            backgroundColor: cfg.bg,
          });
          const a = document.createElement("a");
          a.href = dataUrl;
          a.download = `${cfg.slug}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        closeMenu();
      }
    });
  });
}

export function mountSourcesModal(meta) {
  mountShareMenu();

  const btn = document.getElementById("open-sources-btn");
  if (!btn) return;

  const s = meta.sources;
  const backdrop = document.createElement("div");
  backdrop.className = "modal-bg hidden";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.innerHTML = `
    <div class="modal-box">
      <div class="modal-top">
        <h2>Official DGCA Open Data</h2>
        <button class="modal-x" type="button" aria-label="Close">&times;</button>
      </div>
      <p>Built by <strong>Diya Bajaj</strong> (<a href="https://github.com/Diyu04" target="_blank" rel="noopener noreferrer">@Diyu04</a>) on real civil aviation records from DGCA, MoCA, and <a href="https://github.com/Vonter/india-aviation-traffic" target="_blank" rel="noopener noreferrer">Vonter/india-aviation-traffic</a> (ODbL-1.0).</p>
      <ul>
        <li><strong>Carriers (${s.domesticCarrier.range}, ${s.domesticCarrier.months}m):</strong> <a href="${s.domesticCarrier.url}" target="_blank" rel="noopener noreferrer">${s.domesticCarrier.url}</a></li>
        <li><strong>City-Pairs (${s.domesticCity.range}, ${s.domesticCity.months}m):</strong> <a href="${s.domesticCity.url}" target="_blank" rel="noopener noreferrer">${s.domesticCity.url}</a></li>
        <li><strong>Daily MoCA (${s.dailySummary.range}, ${formatExact(s.dailySummary.rows)} rows):</strong> <a href="${s.dailySummary.url}" target="_blank" rel="noopener noreferrer">${s.dailySummary.url}</a></li>
      </ul>
      <p>Excludes DGCA's <code>Total Domestic</code> summary row so carrier shares sum to 100%. Keeps Navi Mumbai (NMI) separate from Mumbai CSMIA (BOM). City-pair archive omits <code>2021-05</code> and <code>2024-05</code>.</p>
    </div>`;

  document.body.appendChild(backdrop);

  const close = () => backdrop.classList.add("hidden");
  btn.addEventListener("click", () => backdrop.classList.remove("hidden"));
  backdrop.querySelector(".modal-x").addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}
