/* The front page's opening picture: a simulated market's book running behind the headline. It is the same session as
   the chart further down (front-figure.js, from greyfin scripts/site_figure.py), resting orders a second at a time and
   the price through them, scrolling in from the right as if live. It spins up on load, settles to a steady pace, and
   stops at the end of the recording. Older seconds fade into the dark on the left. */
import fig from "./front-figure.js";

const n = fig.t.length, tick = fig.tick_bp;
const ease = (u) => 1 - (1 - u) ** 3;

export function mountField(cv, { speed = 1.5 } = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) for (const [px] of [fig.bids[i], fig.asks[i]]) for (const p of px) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
  lo -= 2 * tick; hi += 2 * tick;
  const g = cv.getContext("2d");
  let W = 0, H = 0, dpr = 1, span = 170, h0 = 170, t0 = null, raf = 0, on = true;

  function size() {
    const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    cv.width = W * dpr; cv.height = H * dpr;
    span = W < 700 ? 80 : W < 1100 ? 130 : 170;
  }

  /* where the newest second is, in frames: a fast run-in that decays into a steady pace */
  const TAU = 0.55;
  const headAt = (s) => Math.min(n - 1, h0 - span + speed * s + (span / TAU) * TAU * (1 - Math.exp(-s / TAU)));

  /* the price range on screen follows the seconds on screen, slowly, so the book fills the picture */
  let vlo = null, vhi = null, last = null;
  function range(head, ms) {
    let a = Infinity, b = -Infinity;
    for (let i = Math.max(0, Math.floor(head - span)); i <= Math.floor(head); i++) for (const [px] of [fig.bids[i], fig.asks[i]]) for (const p of px) { a = Math.min(a, p); b = Math.max(b, p); }
    if (!isFinite(a)) { a = lo; b = hi; }
    const m = (a + b) / 2, r = Math.max(b - a, 22 * tick) / 2 + 1.5 * tick;
    if (vlo == null || ms == null) { vlo = m - r; vhi = m + r; return; }
    const k = 1 - Math.exp(-ms / 1400); vlo += (m - r - vlo) * k; vhi += (m + r - vhi) * k;
  }

  function draw(head, ms) {
    range(head, ms);
    const narrow = W < 700, x1 = W * (narrow ? 0.9 : 0.84), cw = x1 / span;
    const top = H * (narrow ? 0.08 : 0.1), bot = H * (narrow ? 0.62 : 0.96);
    const Y = (p) => bot - ((p - vlo) / (vhi - vlo)) * (bot - top), th = Math.abs(Y(tick) - Y(0)), gap = th > 12 ? 2 : th > 5 ? 1.5 : th > 3 ? 1 : 0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const B = 18, paths = Array.from({ length: B }, () => new Path2D());
    const iHead = Math.floor(head), frac = head - iHead;
    for (let i = Math.max(0, Math.floor(head - span) - 1); i <= iHead; i++) {
      const x = x1 - (head - i) * cw; if (x + cw < 0) continue;
      const fade = Math.min(1, Math.max(0, x / (W * 0.42))) ** 1.6;
      const w = i === iHead ? cw * frac : cw;
      for (const [side, [px, q]] of [[1, fig.bids[i]], [0.6, fig.asks[i]]]) for (let j = 0; j < px.length; j++) {
        const edge = Math.min(1, (px.length - j) / 3.5);
        const a = fade * side * edge * Math.min(1, q[j] / 110) ** 0.8 * (1 - 0.35 * j / px.length);
        if (a <= 0.03) continue;
        paths[Math.min(B - 1, Math.floor(a * B))].rect(x, Y(px[j]) - th / 2 + gap / 2, w + 0.4, Math.max(0.6, th - gap));
      }
    }
    paths.forEach((p, b) => { g.fillStyle = `rgba(233,238,240,${(0.03 + 0.42 * b / (B - 1)).toFixed(3)})`; g.fill(p); });

    /* the price, stepping through the book, brightening towards now */
    const grad = g.createLinearGradient(0, 0, x1, 0);
    grad.addColorStop(0, "rgba(238,242,243,0)"); grad.addColorStop(0.45, "rgba(238,242,243,.45)"); grad.addColorStop(1, "rgba(238,242,243,.92)");
    const line = new Path2D(); let started = false, yLast = null;
    for (let i = Math.max(0, Math.floor(head - span) - 1); i <= iHead; i++) {
      if (fig.mid[i] == null) { started = false; continue; }
      const x = Math.max(0, x1 - (head - i) * cw), y = Math.round(Y(fig.mid[i])) + 0.5;
      if (!started) { line.moveTo(x, y); started = true; } else line.lineTo(x, y);
      line.lineTo(Math.min(x1, x + (i === iHead ? cw * frac : cw)), y); yLast = y;
    }
    g.strokeStyle = grad; g.lineWidth = 1.5; g.lineJoin = "miter"; g.stroke(line);
    /* now: a hairline down the screen and the last price on it */
    const v = g.createLinearGradient(0, top - 40, 0, bot + 40);
    v.addColorStop(0, "rgba(238,242,243,0)"); v.addColorStop(0.2, "rgba(238,242,243,.12)"); v.addColorStop(0.8, "rgba(238,242,243,.12)"); v.addColorStop(1, "rgba(238,242,243,0)");
    g.fillStyle = v; g.fillRect(Math.round(x1), top - 40, 1, bot - top + 80);
    if (yLast != null) { g.fillStyle = "#eef2f3"; g.beginPath(); g.arc(x1, yLast, 2.6, 0, Math.PI * 2); g.fill(); }
  }

  const frame = (now) => {
    raf = 0;
    if (t0 == null) t0 = now;
    const head = headAt((now - t0) / 1000);
    draw(head, last == null ? null : now - last); last = now;
    if (head < n - 1 && on) raf = requestAnimationFrame(frame);
  };
  const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
  size();
  if (still) draw(Math.min(n - 1, h0 + 60));
  else go();
  new ResizeObserver(() => { size(); if (still || !raf) draw(still ? Math.min(n - 1, h0 + 60) : headAt((performance.now() - (t0 ?? performance.now())) / 1000)); }).observe(cv);
  /* off screen it holds its place and picks up where it was */
  let paused = 0;
  new IntersectionObserver((es) => {
    const vis = es.some((e) => e.isIntersecting);
    if (vis === on || still) return;
    on = vis;
    if (!vis) paused = performance.now();
    else { if (t0 != null && paused) t0 += performance.now() - paused; last = null; go(); }
  }).observe(cv);
}
