import { renderSeasonalClock, renderSeasonalHeatmap } from "./charts.js";
import { loadAviationData, mountSourcesModal } from "./shell.js";

async function boot() {
  const { meta, carriers } = await loadAviationData();
  mountSourcesModal(meta);

  const clockEl = document.getElementById("clock-chart");
  const gridWrap = document.getElementById("grid-wrap");
  const gridEl = document.getElementById("grid-chart");

  let mode = "clock";
  let clockChart = null;
  let gridChart = null;

  function render() {
    document.querySelectorAll("[data-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === mode);
    });

    if (mode === "clock") {
      gridWrap.classList.add("hidden");
      clockEl.classList.remove("hidden");
      window.requestAnimationFrame(() => {
        clockChart = renderSeasonalClock(clockEl, clockChart, carriers);
        clockChart.resize();
      });
    } else {
      clockEl.classList.add("hidden");
      gridWrap.classList.remove("hidden");
      window.requestAnimationFrame(() => {
        gridChart = renderSeasonalHeatmap(gridEl, gridChart, carriers);
        gridChart.resize();
      });
    }
  }

  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      mode = btn.dataset.mode;
      render();
    });
  });

  window.addEventListener("resize", () => {
    clockChart?.resize();
    gridChart?.resize();
  });

  render();
}

boot().catch((e) => console.error(e));
