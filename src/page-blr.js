import { renderBlrSpotlightChart } from "./charts.js";
import { formatCompact } from "./format.js";
import { loadAviationData, mountSourcesModal } from "./shell.js";

async function boot() {
  const { meta, routes } = await loadAviationData();
  mountSourcesModal(meta);

  const r = meta.highlights.routes;
  document.getElementById("st-blr").textContent = formatCompact(r.blrPax2026);
  document.getElementById("st-bom").textContent = formatCompact(r.bomPax2026);
  document.getElementById("st-nmi").textContent = formatCompact(r.nmiPax2026);

  let range = "zoom2526";
  let chart = null;

  function render() {
    document.querySelectorAll("[data-range]").forEach((b) => {
      b.classList.toggle("active", b.dataset.range === range);
    });
    chart = renderBlrSpotlightChart(document.getElementById("blr-chart"), chart, routes.blrSpotlight, range);
  }

  document.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      range = btn.dataset.range;
      render();
    });
  });

  window.addEventListener("resize", () => chart?.resize());
  render();
}

boot().catch((e) => console.error(e));
