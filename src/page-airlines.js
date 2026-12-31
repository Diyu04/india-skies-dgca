import { renderCarrierChart, renderHhiGauge } from "./charts.js";
import { formatCompact } from "./format.js";
import { getLatestCarrierSnapshot } from "./metrics.js";
import { loadAviationData, mountSourcesModal } from "./shell.js";

async function boot() {
  const { meta, carriers } = await loadAviationData();
  mountSourcesModal(meta);

  const chartEl = document.getElementById("airlines-chart");
  const concEl = document.getElementById("conc-panel");
  let mainChart = null;
  let gaugeChart = null;
  let mode = "river";

  const barColors = {
    indigo: "#1b4dff",
    air_india: "#e64825",
    air_india_express: "#f97316",
    akasa_air: "#7c3aed",
    spicejet: "#eab308",
    others: "#94a3b8",
  };

  function renderConcentration() {
    const y2026 = carriers.yearly.find((y) => y.year === "2026");
    const y2015 = carriers.yearly.find((y) => y.year === "2015");
    gaugeChart = renderHhiGauge(document.getElementById("hhi-gauge"), gaugeChart, y2026.hhi, y2015.hhi);

    const latest = getLatestCarrierSnapshot(carriers);
    document.getElementById("share-bars").innerHTML = latest.rankings
      .slice(0, 6)
      .map((al) => {
        const col = barColors[al.id] || al.color;
        return `
          <div>
            <div class="bar-row-top">
              <span class="bar-name"><span class="dot" style="background:${col}"></span>${al.name}</span>
              <span><strong>${al.share.toFixed(1)}%</strong> <span style="color:#6c778b">(${formatCompact(al.pax)})</span></span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, al.share)}%;background:${col}"></div></div>
          </div>`;
      })
      .join("");
  }

  function render() {
    document.querySelectorAll("[data-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === mode);
    });

    if (mode === "hhi") {
      chartEl.classList.add("hidden");
      concEl.classList.remove("hidden");
      window.requestAnimationFrame(() => renderConcentration());
    } else {
      concEl.classList.add("hidden");
      chartEl.classList.remove("hidden");
      window.requestAnimationFrame(() => {
        mainChart = renderCarrierChart(chartEl, mainChart, carriers, {
          metric: mode === "plf" ? "plf" : "share",
          range: mode === "plf" ? "postcovid" : "all",
        });
        mainChart.resize();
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
    mainChart?.resize();
    gaugeChart?.resize();
  });

  render();
}

boot().catch((e) => console.error(e));
