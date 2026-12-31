import { formatExact } from "./format.js";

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

export function mountSourcesModal(meta) {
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
