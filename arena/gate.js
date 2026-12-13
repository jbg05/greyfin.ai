/* The gate's figure: the overview's recorded session on the liquid market, printed as its book (charts.drawPrint) across
   the page, the price threaded through it. It prints in once on load; pointing at it reads the book at that second.
   Drawn from gate-session.js, which ships with the page and needs no code to read. */
import { drawPrint, fit, tokens, rgba, frameAt, dollarsOf, reducedMotion } from "./charts.js";
import { t } from "./words.js";

const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export async function gateFigure(fig) {
  const hero = (await import("./gate-session.js")).default;
  const cv = fig.querySelector("canvas"), at = fig.querySelector(".at"), axis = fig.querySelector(".g-axis");
  fig.querySelector(".what").textContent = t("gate", "fig");
  const n = hero.t.length, t0 = hero.t[0], dt = hero.t[1] - hero.t[0], span = hero.t[n - 1] + dt - t0;
  const usd = dollarsOf(hero), px = (v) => `$${(Math.round(usd.base + v) / 100).toFixed(2)}`;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) for (const s of [hero.bids[i], hero.asks[i]]) for (const p of s[0]) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
  let shown = reducedMotion() ? n : 0, hover = null, raf = 0, stopped = false;

  /* the minutes under it, each on its tick */
  axis.replaceChildren(...Array.from({ length: Math.floor(span / 60000) + 1 }, (_, m) => {
    const s = document.createElement("span");
    s.textContent = clock(m * 60000);
    s.style.left = `${(m * 60000) / span * 100}%`;
    return s;
  }));

  function draw() {
    if (stopped) return;
    const { g, w, h } = fit(cv), k = tokens(cv);
    const X = (ms) => ((ms - t0) / span) * w, Y = (v) => h - ((v - lo + 1.5) / (hi - lo + 3)) * h;
    g.clearRect(0, 0, w, h);
    drawPrint(g, hero, X, Y, { k, i1: shown - 1, tick: hero.tick_bp, strength: 0.9 });
    g.beginPath();
    for (let i = 0; i < shown; i++) {
      const y = Math.round(Y(hero.mid[i])) + 0.5;
      if (i) g.lineTo(X(hero.t[i]), y); else g.moveTo(X(hero.t[i]), y);
      g.lineTo(X(hero.t[i] + dt), y);
    }
    g.strokeStyle = k.ink; g.lineWidth = 1.25; g.lineJoin = "miter"; g.stroke();
    if (hover != null) {
      const x0 = X(hero.t[hover]), x1 = X(hero.t[hover] + dt);
      g.fillStyle = rgba(k.accent, 0.16); g.fillRect(x0, 0, Math.max(1, x1 - x0), h);
    }
  }

  function read(i) {
    if (i == null) { at.textContent = ""; return; }
    const [bp, bq] = hero.bids[i], [ap, aq] = hero.asks[i];
    at.textContent = t("gate", "at", { time: clock(hero.t[i] - t0), bid: px(bp[0]), bq: bq[0], ask: px(ap[0]), aq: aq[0] });
  }

  cv.addEventListener("pointermove", (e) => {
    if (shown < n) return;
    const r = cv.getBoundingClientRect();
    const i = frameAt(hero, t0 + ((e.clientX - r.left) / r.width) * span);
    if (i !== hover) { hover = i; draw(); read(i); }
  });
  cv.addEventListener("pointerleave", () => { hover = null; draw(); read(null); });

  const ro = new ResizeObserver(draw);
  ro.observe(cv);
  addEventListener("themechange", draw);
  if (shown < n) {
    const s0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - s0) / 1700);
      shown = Math.max(1, Math.round(n * (1 - (1 - p) ** 2.2)));
      draw();
      if (p < 1 && !stopped) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  } else draw();
  return { stop() { stopped = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("themechange", draw); } };
}
