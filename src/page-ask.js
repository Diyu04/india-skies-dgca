import { answerAviationQuestion, buildGeminiPrompt } from "./queryEngine.js";
import { loadAviationData, mountSourcesModal } from "./shell.js";

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function boot() {
  const ctx = await loadAviationData();
  mountSourcesModal(ctx.meta);

  let aiMode = "local";
  const ansEl = document.getElementById("ans-card");
  const input = document.getElementById("ask-input");

  function paint(answer, badge) {
    const stats = (answer.stats || [])
      .map((s) => `<div class="ans-stat"><span>${esc(s.label)}</span><strong>${esc(s.value)}</strong></div>`)
      .join("");
    const bullets = (answer.bullets || []).slice(0, 3).map((b) => `<li>${esc(b)}</li>`).join("");
    const jumpHref = answer.highlightRoute
      ? `./index.html?route=${encodeURIComponent(answer.highlightRoute)}`
      : answer.highlightAirports?.length
        ? `./index.html?hub=${encodeURIComponent(answer.highlightAirports[0])}`
        : "";

    ansEl.innerHTML = `
      <div class="ans-head">
        <h2>${esc(answer.title)}</h2>
        <span class="ans-tag">${esc(badge)}</span>
      </div>
      <p class="ans-summary">${esc(answer.summary)}</p>
      ${stats ? `<div class="ans-stats">${stats}</div>` : ""}
      ${bullets ? `<ul class="ans-bullets">${bullets}</ul>` : ""}
      <div class="ans-foot">
        <span>${esc(answer.citation)}</span>
        ${jumpHref ? `<a class="jump-btn" href="${jumpHref}">Open on Map &rarr;</a>` : ""}
      </div>`;
  }

  async function ask(q) {
    const local = answerAviationQuestion(q, ctx);
    if (aiMode !== "gemini") {
      paint(local, "LOCAL · VERIFIED DGCA");
      return;
    }
    const key = window.sessionStorage.getItem("india_skies_gemini_key") || "";
    if (!key) {
      paint(local, "LOCAL FALLBACK (ADD KEY)");
      return;
    }
    ansEl.innerHTML = `<p class="g-hint">Querying Gemini 2.5 Flash...</p>`;
    try {
      const prompt = buildGeminiPrompt(q, local, ctx.meta);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 380 },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error("Empty response");
      paint({ ...local, summary: text }, "GEMINI · GROUNDED DGCA");
    } catch (e) {
      paint(local, `LOCAL FALLBACK (${e.message})`);
    }
  }

  document.querySelectorAll("[data-ai]").forEach((btn) => {
    btn.addEventListener("click", () => {
      aiMode = btn.dataset.ai;
      document.querySelectorAll("[data-ai]").forEach((b) => b.classList.toggle("active", b === btn));
      document.getElementById("gemini-box").classList.toggle("hidden", aiMode !== "gemini");
    });
  });

  document.getElementById("g-save").addEventListener("click", () => {
    const v = document.getElementById("g-key").value.trim();
    if (!v) return;
    window.sessionStorage.setItem("india_skies_gemini_key", v);
    document.getElementById("g-key").value = "";
    document.getElementById("g-status").textContent = "Key saved in sessionStorage.";
  });

  document.getElementById("g-clear").addEventListener("click", () => {
    window.sessionStorage.removeItem("india_skies_gemini_key");
    document.getElementById("g-status").textContent = "Key cleared.";
  });

  document.getElementById("ask-form").addEventListener("submit", (e) => {
    e.preventDefault();
    ask(input.value);
  });

  document.querySelectorAll("#chips .chip").forEach((c) => {
    c.addEventListener("click", () => {
      input.value = c.dataset.q;
      ask(c.dataset.q);
    });
  });

  input.value = "How did BLR-DEL grow?";
  ask(input.value);
}

boot().catch((e) => console.error(e));
