/* Shared by the second screen's drawings: fitting a canvas to its box, a clock that runs once and only counts time on
   screen, and the market's line (the simulated price with no order in it, from front-figure.js, drawn plain). */
import fig from "./front-figure.js";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/* size the canvas's bitmap to its box and device, clear it, and hand back a context in CSS pixels */
export function fit(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const cs = getComputedStyle(cv);
  return { g, w, h, dpr, ink: cs.getPropertyValue("--bone").trim() || "#efece4", ground: cs.getPropertyValue("--black").trim() || "#070707" };
}

/* draw(p) with p from 0 to 1, once, from the moment the canvas comes on screen. Off screen the clock stops. Under
   reduced motion p is 1 from the start. at(p) holds a chosen moment, for a still. */
export function once(cv, seconds, draw, { delay = 250, share = 0.3 } = {}) {
  let p = still() ? 1 : 0, raf = 0, seen = false, played = 0, last = 0, held = false;
  const frame = (now) => {
    if (!last) last = now;
    played += Math.min(100, now - last); last = now;
    p = Math.min(1, Math.max(0, played - delay) / (seconds * 1000));
    draw(p);
    if (p < 1 && seen) raf = requestAnimationFrame(frame);
  };
  new ResizeObserver(() => draw(p)).observe(cv);
  if (!still()) new IntersectionObserver(([e]) => {
    if (held) return;
    seen = e.isIntersecting && e.intersectionRatio >= Math.min(share, 0.99); cancelAnimationFrame(raf); last = 0;
    if (seen && p < 1) raf = requestAnimationFrame(frame);
  }, { threshold: [0, share] }).observe(cv);
  return {
    get p() { return p; },
    redraw: () => draw(p),
    at: (q) => { held = true; seen = false; cancelAnimationFrame(raf); p = q; played = delay + q * seconds * 1000; draw(p); },
  };
}

/* The market's line: six minutes of the simulated price with no order in it, one reading a second, as steps on whole
   pixels. No axes, no frame, nothing leaving it. It writes itself once, left to right. */
const FROM = fig.t.indexOf(0), N = fig.t.length - FROM;
let lo = Infinity, hi = -Infinity;
for (let i = FROM; i < fig.t.length; i++) { const p = fig.without[i]; if (p < lo) lo = p; if (p > hi) hi = p; }

export function mountPath(cv, { seconds = 3.2, weight = 1.5, upright = false } = {}) {
  function draw(p) {
    const { g, w, h, ink } = fit(cv);
    /* upright: time runs down the canvas and the price across it (a phone's column) */
    const L = upright ? h : w, T = upright ? w : h;
    const sec = L / N, k = Math.max(1, Math.round(2.2 / sec)), amp = T - 8, tick = amp / (hi - lo);
    const Y = (v) => Math.round(T - 4 - (v - lo) * tick) + 0.5;
    const end = Math.min(N, p * N), path = new Path2D();
    const to = (a, b, move) => upright ? (move ? path.moveTo(T - b, a) : path.lineTo(T - b, a)) : (move ? path.moveTo(a, b) : path.lineTo(a, b));
    let py = null, x1 = 0;
    for (let j = 0; j < end; j += k) {
      const x0 = j * sec, y = Y(fig.without[FROM + j]);
      x1 = Math.min(j + k, end) * sec;
      if (py == null) to(x0, y, true); else if (y !== py) to(x0, y);
      to(x1, y); py = y;
    }
    g.lineJoin = "miter"; g.lineCap = "butt"; g.strokeStyle = ink; g.lineWidth = weight; g.stroke(path);
    if (p > 0 && p < 1 && py != null) { g.fillStyle = ink; g.beginPath(); upright ? g.arc(T - py, x1, 2.5, 0, 7) : g.arc(x1, py, 2.5, 0, 7); g.fill(); }
  }
  return once(cv, seconds, draw);
}

/* The market drawn the way the tree is: a root, and the one line that leaves it, in a ring as wide as the tree's
   disc. Nothing else is in the ring. The price's range takes `range` of the ring's radius. With `run` the canvas is
   wider than its box (it reaches the window's edge) and the line does not stop at the ring: it crosses it and runs
   off the canvas. Without it the line ends on the ring, at a small point. Inert: nothing here answers the pointer. */
export function mountOne(cv, { seconds = 3.2, weight = 2, ring = 0.3, align = "centre", range = 0.5, root = 4, run = false } = {}) {
  function draw(p) {
    const { g, w, h, ink } = fit(cv);
    const bw = run ? Math.min(w, Math.round(cv.parentNode.getBoundingClientRect().width)) : w;
    const R = Math.min(bw, h) / 2 - 1, cx = align === "left" ? R + 1 : bw / 2, cy = Math.round(h / 2) + 0.5;
    const tick = (R * range) / (hi - lo), up = (j) => (fig.without[FROM + j] - fig.without[FROM]) * tick;
    /* how far a second runs: to the canvas's edge, or so that every reading stays in the ring and the last (or the
       one that reaches furthest) lands on it */
    let sec = (w - cx) / N;
    if (!run) { sec = Infinity; for (let j = 0; j < N; j++) sec = Math.min(sec, Math.sqrt(Math.max(0, (R - 1) ** 2 - up(j) ** 2)) / (j + 1)); }
    const k = Math.max(1, Math.round((weight + 1.2) / sec)), snap = weight % 2 ? 0.5 : 0, Y = (j) => Math.round(cy - 0.5 - up(j)) + snap;
    g.strokeStyle = ink; g.fillStyle = ink;
    if (ring) { g.globalAlpha = ring; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R - 0.5, 0, 7); g.stroke(); g.globalAlpha = 1; }
    const end = Math.min(N, p * N), path = new Path2D();
    let py = null, x1 = cx;
    for (let j = 0; j < end; j += k) {
      const x0 = cx + j * sec, y = Y(j);
      x1 = cx + Math.min(j + k, end) * sec;
      if (py == null) path.moveTo(x0, y); else if (y !== py) path.lineTo(x0, y);
      path.lineTo(x1, y); py = y;
    }
    g.lineJoin = "miter"; g.lineCap = "butt"; g.lineWidth = weight; g.stroke(path);
    g.beginPath(); g.arc(cx, cy, root, 0, 7); g.fill();
    if (py != null && (p < 1 ? p > 0 : !run)) { g.beginPath(); g.arc(x1, py, p < 1 ? 2.5 : 2.6, 0, 7); g.fill(); }
  }
  return once(cv, seconds, draw);
}
