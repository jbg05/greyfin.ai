/* The front page's opening picture: the depth of a simulated market's book, one ridge a second, stacked. Each ridge is
   the book at that second across price, a peak for every resting order's size, with the gap between bids and offers
   where the price is. The newest second comes in at the front, the older ones climb away behind it, and the whole
   range leans right as the buy in the session lifts the price.
   The session is the one the front page's chart shows (front-figure.js, from greyfin scripts/site_figure.py). The
   Arena's code page and the front page's end show the same stack, fainter. */
import fig from "./front-figure.js";

const n = fig.t.length, tick = fig.tick_bp, iBuy = fig.t.indexOf(0);
const i00 = fig.bids.findIndex((b, i) => b[0].length + fig.asks[i][0].length > 0);
const RES = 5, SIG = 0.38;  /* samples per tick; each order's width in ticks */
let lo = Infinity, hi = -Infinity, qmax = 0;
for (let i = i00; i < n; i++) for (const [px, q] of [fig.bids[i], fig.asks[i]]) for (let j = 0; j < px.length; j++) { lo = Math.min(lo, px[j]); hi = Math.max(hi, px[j]); qmax = Math.max(qmax, q[j]); }
lo -= 40 * tick; hi += 40 * tick;
const S = Math.ceil((hi - lo) / tick * RES) + 1;

/* every second's ridge on one price grid, worked out once */
let prof = null;
function profiles() {
  if (prof) return prof;
  prof = new Float32Array((n - i00) * S);
  const reach = Math.ceil(3 * SIG * RES);
  for (let i = i00; i < n; i++) {
    const row = prof.subarray((i - i00) * S, (i - i00 + 1) * S);
    for (const [px, q] of [fig.bids[i], fig.asks[i]]) for (let j = 0; j < px.length; j++) {
      const at = (px[j] - lo) / tick * RES, a = (q[j] / qmax) ** 0.8;
      for (let k = Math.max(0, Math.floor(at - reach)); k <= Math.min(S - 1, Math.ceil(at + reach)); k++) {
        const d = (k - at) / RES / SIG; row[k] += a * Math.exp(-0.5 * d * d);
      }
    }
  }
  return prof;
}

/* `box` is where the stack sits, as fractions of the canvas [left, right, back, front], `narrow` the same on a phone;
   `glow` scales the lines' brightness; `bg` is what each ridge is filled with to hide the ones behind it */
export function mountDepth(cv, { box = [0.08, 0.92, 0.1, 0.6], narrow: boxN = [-0.05, 1.05, 0.12, 0.55], glow = 1, still: hold = false, bg = "#07090b", onReady } = {}) {
  if (i00 < 0) return null;
  const still = hold || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const g = cv.getContext("2d"), P = profiles();
  let W = 1, H = 1, dpr = 1, raf = 0, on = true, t0 = null, paused = 0, c = null;
  const size = () => {
    const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    cv.width = W * dpr; cv.height = H * dpr;
  };

  function draw(head) {
    const narrow = W < 700, R = narrow ? 34 : 52, b = narrow ? boxN : box;  /* ridges on screen */
    const xL = W * b[0], xR = W * b[1], span = narrow ? 16 : 24;  /* ticks each side of the price */
    const yFront = H * b[3], yBack = H * b[2], gap = (yFront - yBack) / R, amp = gap * (narrow ? 5 : 6.5);
    const iHead = Math.floor(head), frac = head - iHead;
    /* the middle follows the price, slowly */
    let s = 0, k = 0;
    for (let i = Math.max(i00, iHead - R); i <= iHead; i++) if (fig.mid[i] != null) { s += fig.mid[i]; k++; }
    const want = k ? s / k : 0;
    c = c == null || still ? want : c + (want - c) * 0.03;
    const k0 = Math.max(0, Math.floor(((c - span * tick) - lo) / tick * RES)), k1 = Math.min(S - 1, Math.ceil(((c + span * tick) - lo) / tick * RES));
    const X = (kk) => xL + ((lo + kk / RES * tick) - (c - span * tick)) / (2 * span * tick) * (xR - xL);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.lineJoin = "round";
    /* back to front, each ridge hiding what is behind it */
    for (let r = R; r >= 0; r--) {
      const i = iHead - r; if (i < i00) continue;
      const y0 = yFront - (r - frac) * gap; if (y0 > yFront + gap) continue;
      const row = P.subarray((i - i00) * S, (i - i00 + 1) * S);
      const line = new Path2D();
      line.moveTo(X(k0), y0);
      for (let kk = k0; kk <= k1; kk++) {
        /* the edges of the range flatten, so the ridge runs out into a level line */
        const u = (kk - k0) / (k1 - k0), taper = Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** 0.6;
        line.lineTo(X(kk), y0 - amp * Math.min(1.6, row[kk]) * taper);
      }
      const fill = new Path2D(line); fill.lineTo(X(k1), y0 + 2); fill.lineTo(X(k0), y0 + 2); fill.closePath();
      g.fillStyle = bg; g.fill(fill);
      const depth = 1 - (r - frac) / R, fadeIn = r === 0 ? frac : 1;
      g.lineWidth = (narrow ? 0.7 : 0.8) + depth * (narrow ? 0.6 : 0.75);
      g.strokeStyle = `rgba(232,240,243,${(Math.min(1, glow * (0.1 + 0.88 * depth ** 1.8)) * fadeIn).toFixed(3)})`;
      g.stroke(line);
    }
  }

  /* one ridge a second, from a full stack just before the buy; round again with a fade at the end */
  const R0 = () => (W < 700 ? 34 : 52), first = () => Math.max(i00 + R0(), iBuy - 8), loop = () => n - 1 - first();
  const rest = () => Math.min(n - 1, iBuy + 40);
  function frame(now) {
    raf = 0;
    if (t0 == null) t0 = now;
    const s = ((now - t0) / 1000) % loop();
    cv.style.opacity = Math.max(0, Math.min(1, s / 1.2, (loop() - s) / 1.2)).toFixed(3);
    draw(first() + s);
    if (on) raf = requestAnimationFrame(frame);
  }
  const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
  size();
  if (still) draw(rest()); else go();
  onReady && onReady();
  new ResizeObserver(() => { size(); if (still) draw(rest()); }).observe(cv);
  if (!still) new IntersectionObserver((es) => {
    const vis = es.some((e) => e.isIntersecting);
    if (vis === on) return;
    on = vis;
    if (!vis) paused = performance.now();
    else { if (t0 != null && paused) t0 += performance.now() - paused; go(); }
  }).observe(cv);
}
