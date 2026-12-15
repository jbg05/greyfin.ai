/* The opening's line: one simulated market's price across the whole screen and, from the second your order starts,
   the same market's price on other runs leaving it. `paths` takes any number of runs as [{ mid, kind }], each a
   price a second on the clock `t` (ms from the order's start): "with" is the run drawn whole and bright, "without"
   the run with no order (dotted, from the order on), any other kind a faint hairline from the order on. With none
   given it draws front-figure.js's two: one buy order, and the same market without it.
   The market opens at `opens`; the data's seconds before that repeat its first price and are not market, so the
   drawing starts there. A line and not a chart: no axes, no frame, no scale, and no words on it. It writes itself
   once, left to right, and rests.
   `minutes` adds a row of small marks along the bottom, one a minute from the order. `rings` draws that many hairline
   circles round the order's point, further apart as they go out; as the pen reaches the point one more opens and
   fades. */
import fig from "./front-figure.js";

const OPENS = -60000;
const INK = { with: ["--bone", 1.5], without: ["--twin", 1, "--twin-dash"] }, FAINT = ["--strand", 1];
const BOTH = [{ mid: fig.mid, kind: "with" }, { mid: fig.without, kind: "without" }];
const RINGS = [[12, 0.38], [22, 0.28], [36, 0.2], [55, 0.13], [80, 0.08]];

export function mountLine(cv, { paths = BOTH, t = fig.t, opens = OPENS, minutes = false, rings = 0, seconds = 6, delay = 300 } = {}) {
  const i0 = Math.max(0, t.indexOf(opens)), buy = t.indexOf(0) - i0, n = t.length - i0;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const from = (pi) => (paths[pi].kind !== "with" && buy > 0 ? buy : 0);   // the first second of a run that is drawn
  const lead = paths.find((p) => p.kind === "with") || paths[0], price = (j) => lead.mid[i0 + j];
  let lo = Infinity, hi = -Infinity;
  paths.forEach(({ mid }, pi) => { for (let j = from(pi); j < n; j++) { const p = mid[i0 + j]; if (p != null) { if (p < lo) lo = p; if (p > hi) hi = p; } } });
  let shown = still ? n : 0, raf = 0, seen = false, played = 0, last = 0, L = null;

  /* the geometry at this size: each run as flat stretches [x0, x1, y], one stroke a kind */
  function layout(w, h) {
    /* the price's whole range takes a fixed share of the screen's width, so the line keeps its shape from a laptop to
       a wall (on a phone, a little more). Where a second is narrower than a couple of pixels the price is read every
       second or third second instead, so a one-second blip is not a spike. */
    const sec = w / n, k = Math.max(1, Math.round(2.4 / sec));
    const amp = Math.min(h * 0.74, Math.max(w * 0.17, Math.min(h * 0.5, w * 0.34))), tick = amp / (hi - lo);
    const base = (h + amp) / 2, Y = (p) => Math.round(base - (p - lo) * tick) + 0.5;
    /* one stroke a kind, so faint runs lying on each other are no brighter than one */
    const strokes = new Map();
    paths.forEach(({ mid, kind }, pi) => {
      const p = strokes.get(kind) || new Path2D(); strokes.set(kind, p);
      let was = null;
      for (let j = from(pi); j < n; j += k) {
        if (mid[i0 + j] == null) continue;
        const y = Y(mid[i0 + j]), x0 = j * sec, x1 = Math.min(j + k, n) * sec;
        if (was == null) p.moveTo(x0, y); else if (y !== was) p.lineTo(x0, y);
        p.lineTo(x1, y); was = y;
      }
    });
    L = { w, h, sec, k, Y, strokes, small: w < 560 };
  }

  function draw() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d"), cs = getComputedStyle(cv), v = (k) => cs.getPropertyValue(k).trim();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (!L || L.w !== w || L.h !== h) layout(w, h);
    const { sec, k, Y, small } = L, end = Math.min(n, shown), xe = end * sec;
    const bone = v("--bone") || "#efece4", at = buy > 0 && price(buy) != null, bx = buy * sec, by = at ? Y(price(buy)) : 0;
    const since = (shown - buy) / n * seconds * 1000;   // ms since the pen reached the order

    /* the rings round the order's point, under everything, each a moment after the one inside it. They keep
       their share of a wide screen. In a short window there are fewer, and they shrink to the room the point has, so
       the canvas's edge never cuts one and none touches the minute marks. */
    if (rings && at && since > 0) {
      const room = Math.min(bx, by, h - by - (minutes && !small ? 14 : 0)) - 1;
      let count = rings; while (count > 2 && room < 0.75 * RINGS[count - 1][0]) count--;
      const out = RINGS[count - 1][0], s = Math.min(small ? 0.8 : Math.min(1.5, Math.max(1, w / 1440)), room / out);
      g.strokeStyle = bone; g.lineWidth = 1;
      RINGS.slice(0, count).forEach(([rad, a], i) => {
        const on = Math.min(1, Math.max(0, (since - i * 110) / 320)); if (!on) return;
        g.globalAlpha = a * on; g.beginPath(); g.arc(bx, by, s * rad, 0, 7); g.stroke();
      });
      const u = since / 1100, far = Math.min(room, s * out * 1.8);   // the one that opens and fades, once
      if (u < 1) { g.globalAlpha = 0.5 * (1 - u) ** 2; g.beginPath(); g.arc(bx, by, 6 + (far - 6) * (1 - (1 - u) ** 3), 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    }

    /* what the pen has passed: the faint runs under the dotted one under the bright one */
    g.save(); g.beginPath(); g.rect(0, 0, xe, h); g.clip();
    g.lineJoin = "miter"; g.lineCap = "butt";
    const order = [...L.strokes.keys()].sort((a, b) => (a === "with") - (b === "with") || (a === "without") - (b === "without"));
    for (const kind of order) {
      const [ink, width, dash] = INK[kind] || FAINT;
      g.setLineDash(dash && v(dash) ? v(dash).split(/[ ,]+/).map(Number) : []);
      g.strokeStyle = v(ink) || "rgb(239 236 228 / .22)"; g.lineWidth = width; g.stroke(L.strokes.get(kind));
    }
    g.setLineDash([]);
    if (minutes && !small && buy > 0) {   // a phone keeps the line alone
      g.strokeStyle = v("--rule-2"); g.lineWidth = 1;
      for (let m = 0; (buy + m * 60) * sec < w - 1; m++) {
        const x = Math.round((buy + m * 60) * sec) + 0.5;
        g.beginPath(); g.moveTo(x, h - (m ? 6 : 10)); g.lineTo(x, h); g.stroke();
      }
    }
    g.restore();

    /* the order: the one large green point, where the runs part */
    if (at && end > buy) {
      g.fillStyle = v("--black"); g.beginPath(); g.arc(bx, by, 5.5, 0, 7); g.fill();
      g.fillStyle = v("--agent"); g.beginPath(); g.arc(bx, by, 3.5, 0, 7); g.fill();
    }
    /* the pen, while it writes */
    const tip = price(Math.min(n - 1, Math.floor(Math.max(0, end - 1e-6) / k) * k));
    if (shown > 0 && shown < n && tip != null) { g.fillStyle = bone; g.beginPath(); g.arc(xe, Y(tip), 2.5, 0, 7); g.fill(); }
  }

  function frame(now) {
    if (!last) last = now;
    played += Math.min(100, now - last); last = now;   // only time on screen counts
    const p = Math.min(1, Math.max(0, played - delay) / (seconds * 1000));
    shown = p * n; draw();
    if (p < 1 && seen) raf = requestAnimationFrame(frame);
  }

  new ResizeObserver(draw).observe(cv);
  if (!still) new IntersectionObserver(([e]) => {
    seen = e.isIntersecting; cancelAnimationFrame(raf); last = 0;
    if (seen && shown < n) raf = requestAnimationFrame(frame);
  }).observe(cv);
  /* for a still at a chosen moment: mountLine(...).at(0.5) */
  return { draw, at: (p) => { cancelAnimationFrame(raf); seen = false; played = delay + p * seconds * 1000; shown = p * n; draw(); } };
}
