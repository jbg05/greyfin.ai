/* The front page's chart: one simulated market played twice from the same start, once with a 2,544-lot buy and once
   without it (front-figure.js, from greyfin scripts/site_figure.py). Above, the run with the buy: its resting orders a
   second at a time, a one-pixel rule on each price level (bids brighter than offers, both brighter for more size), its
   price through them, the price without the buy dashed beside it, and the buy's fills. The second in focus marks both
   runs and tags the gap between them. */
import fig from "./front-figure.js";

const n = fig.t.length, dt = fig.t[1] - fig.t[0], iBuy = fig.t.indexOf(0), tick = fig.tick_bp;
/* the market opens a minute before the buy: the data's seconds before that repeat its first price and are never drawn */
const iOpen = Math.max(0, fig.t.indexOf(-60000));
const gap = (i) => (fig.mid[i] == null || fig.without[i] == null ? null : (fig.mid[i] - fig.without[i]) / tick);
const bought = fig.fills.reduce((a, f) => (a.push((a.at(-1) || 0) + f[2]), a), []);
const qmax = Math.max(...fig.fills.map((f) => f[2]));
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const lots = (v) => v.toLocaleString("en-US");
const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
const ticks = (v) => `${signed(v)} tick${Math.abs(v) === 1 ? "" : "s"}`;
const MONO = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';
const rgba = (c, a) => {
  c = c.trim();
  if (c.startsWith("#")) { const x = parseInt(c.slice(1, 7), 16); return `rgba(${(x >> 16) & 255},${(x >> 8) & 255},${x & 255},${a})`; }
  const m = c.match(/[\d.]+/g); return m ? `rgba(${m[0]},${m[1]},${m[2]},${a})` : c;
};

export function mountChart(box) {
  const cv = box.querySelector("canvas"), axis = box.querySelector(".axis"), read = box.querySelector(".read");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let shown = reduced ? Infinity : 0, hover = null, L = null;
  /* the second in focus when the pointer is away: the print's leading edge as it prints, then the run's last */
  let focus = n - 1;

  /* the window shown at this width (a little before the buy, then to the end of the run) and the plot's width, less
     the gutter the price labels sit in on the right */
  function layout(w) {
    const i0 = Math.max(iOpen, iBuy - Math.round((w < 640 ? 15 : 40) * 1000 / dt)), i1 = n - 1, G = w < 640 ? 30 : 40;
    const t0 = fig.t[i0], span = fig.t[i1] + dt - t0, pw = w - G;
    let lo = Infinity, hi = -Infinity;
    for (let i = i0; i <= i1; i++)
      for (const p of [fig.mid[i], fig.without[i]]) if (p != null) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
    L = { w, G, pw, i0, i1, t0, span, lo: lo - 3.5 * tick, hi: hi + 3.5 * tick };
    if (!axis) return;
    axis.replaceChildren();
    for (let m = 0; m * 60000 < fig.t[i1]; m++) {
      const s = document.createElement("span");
      s.textContent = m ? (w < 640 ? `${m}m` : `${m} min`) : w < 640 ? "Buy" : "Buy starts";
      s.style.left = `${(((m * 60000 - t0) / span) * pw) / w * 100}%`;
      if (!m) s.className = "buy";
      axis.append(s);
    }
  }

  function draw() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    if (!L || L.w !== w) layout(w);
    const g = cv.getContext("2d"), cs = getComputedStyle(box), v = (k) => cs.getPropertyValue(k).trim();
    const ink = v("--ink"), ink2 = v("--ink-2"), ink3 = v("--ink-3"), acc = v("--accent"), bg = v("--bg");
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);

    const small = w < 640, ph = h;
    const { pw, i0, i1, t0, span, lo, hi } = L;
    const X = (ms) => ((ms - t0) / span) * pw, Y = (p) => ph - ((p - lo) / (hi - lo)) * ph;
    const last = Math.min(i1, i0 + shown - 1), sec = X(dt) - X(0);
    const mono = (px) => `${px}px ${v("--mono") || MONO}`;
    const fs = small ? 10.5 : 11.5;

    /* price levels, every five ticks from the price at the buy, labelled in the gutter */
    g.font = mono(fs); g.textBaseline = "middle"; g.textAlign = "right";
    for (let k = Math.ceil(lo / tick / 5) * 5; k * tick <= hi; k += 5) {
      const y = Math.round(Y(k * tick)) + 0.5; if (y < 8 || y > ph - 6) continue;
      g.strokeStyle = rgba(ink, k ? 0.07 : 0.16); g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke();
      g.fillStyle = ink3; g.fillText(signed(k), w, y);
    }
    if (!small) { g.textBaseline = "top"; g.fillText("ticks", w, 0); }
    g.textAlign = "left";

    /* resting orders, a rule a second a price level: one pixel on the level's tick, cut on whole pixels so nothing is
       smoothed between seconds or levels. Bids brighter than offers, both brighter for more size and fading out over
       the last levels of the recorded depth */
    g.save(); g.beginPath(); g.rect(0, 0, pw, ph); g.clip();
    const B = 20, paths = Array.from({ length: B }, () => new Path2D()), amax = 0.7;
    const snap = (x) => Math.round(x * dpr) / dpr;
    for (let i = i0; i <= last; i++) {
      const x0 = snap(X(fig.t[i])), x1 = snap(X(fig.t[i] + dt));
      for (const [side, [px, q]] of [[1, fig.bids[i]], [0.62, fig.asks[i]]]) for (let j = 0; j < px.length; j++) {
        const y = Math.round(Y(px[j])); if (y < 0 || y >= ph) continue;
        const edge = Math.min(1, (px.length - j) / 3.5);
        const a = side * edge * Math.pow(Math.min(1, q[j] / 110), 0.8) * (1 - 0.35 * j / px.length);
        if (a <= 0.02) continue;
        paths[Math.min(B - 1, Math.floor(a * B))].rect(x0, y, x1 - x0, 1);
      }
    }
    paths.forEach((p, b) => { g.fillStyle = rgba(ink, 0.05 + amax * (b / (B - 1))); g.fill(p); });

    const steps = (get, from, to, Yf) => {
      const p = new Path2D(); let on = false;
      for (let i = from; i <= to; i++) {
        const y = get(i); if (y == null) { on = false; continue; }
        const x = X(fig.t[i]), yy = Math.round(Yf(y)) + 0.5;
        if (!on) { p.moveTo(x, yy); on = true; } else p.lineTo(x, yy);
        p.lineTo(x + sec, yy);
      }
      return p;
    };
    g.lineJoin = "miter";
    const without = steps((i) => (i >= iBuy ? fig.without[i] : null), iBuy, last, Y);
    g.setLineDash([4, 3]); g.strokeStyle = rgba(bg, 0.85); g.lineWidth = 3.5; g.stroke(without);
    g.strokeStyle = ink2; g.lineWidth = small ? 1 : 1.4; g.stroke(without); g.setLineDash([]);
    const withBuy = steps((i) => fig.mid[i], i0, last, Y);
    g.strokeStyle = rgba(bg, 0.75); g.lineWidth = small ? 3 : 4; g.stroke(withBuy);
    g.strokeStyle = ink; g.lineWidth = small ? 1.2 : 1.75; g.stroke(withBuy);
    g.fillStyle = acc;
    for (const [ms, px, q] of fig.fills) {
      if (ms > fig.t[last] + dt) break;
      g.beginPath(); g.arc(X(ms), Y(px), 1.6 + (small ? 2 : 2.8) * Math.sqrt(q / qmax), 0, Math.PI * 2); g.fill();
    }
    g.restore();

    /* the buy, and the pointer's second */
    const bx = Math.round(X(0)) + 0.5;
    g.strokeStyle = acc; g.lineWidth = 1; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx, h); g.stroke();
    /* the second in focus: both runs marked there, the gap between them in green and its size beside it. Under the
       pointer, what comes after it dims, so the pointer reads as a playhead */
    const f = hover != null ? hover : Math.min(focus, last);
    if (f >= i0) {
      const x = Math.round(X(fig.t[f] + dt / 2)) + 0.5, d = gap(f), after = f >= iBuy && d != null;
      if (hover != null) {
        g.fillStyle = rgba(bg, 0.6); g.fillRect(x + 1, 0, pw - x - 1, ph);
      }
      g.strokeStyle = rgba(ink, 0.38); g.lineWidth = 1; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      if (fig.mid[f] != null) {
        const ya = Y(fig.mid[f]), yb = after ? Y(fig.without[f]) : ya;
        if (after) {
          g.strokeStyle = acc; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, ya); g.lineTo(x, yb); g.stroke();
          g.fillStyle = bg; g.strokeStyle = ink2; g.lineWidth = 1.5; g.beginPath(); g.arc(x, yb, 3.5, 0, 7); g.fill(); g.stroke();
        }
        g.fillStyle = ink; g.beginPath(); g.arc(x, ya, 4, 0, 7); g.fill();
        if (after) {
          const txt = ticks(Math.round(d * 2) / 2);
          g.font = mono(fs + 1); g.textAlign = "left"; g.textBaseline = "middle";
          const tw = g.measureText(txt).width + 16, ty = Math.max(14, Math.min(ya, yb) - 24);
          const tx = x + 12 + tw > pw ? x - 12 - tw : x + 12;
          const b0 = Math.min(tx + 3, x + 2), b1 = Math.max(tx + tw - 3, x - 2);   // cleared as far as the second's rule
          g.fillStyle = rgba(bg, 0.92); g.fillRect(b0, ty - 9, b1 - b0, 18);
          g.fillStyle = acc; g.fillText(txt, tx + 8, ty + 0.5);
        }
      }
    }
  }

  /* the readout under the chart: the second in focus, its gap in green, then the buy so far */
  const part = (cls, text) => Object.assign(document.createElement("b"), { className: cls, textContent: text });
  let said = null;
  function say(i) {
    if (!read) return;
    if (i == null) i = focus;
    if (i === said) return;
    said = i;
    const ms = fig.t[i];
    if (ms < 0) { read.replaceChildren(part("t", `−${clock(-ms)}`), part("", "before the buy, both runs the same")); return; }
    const d = Math.round(gap(i) * 2) / 2, k = fig.fills.findLastIndex((f) => f[0] <= ms);
    read.replaceChildren(part("t", clock(ms)), part("g", `${ticks(d)} vs without`),
      part("", `${lots(k < 0 ? 0 : bought[k])} / ${lots(fig.qty)} lots bought`));
  }

  const pick = (e) => {
    if (!L || shown < L.i1 - L.i0) return;
    const r = cv.getBoundingClientRect(), ms = L.t0 + ((e.clientX - r.left) / L.pw) * L.span;
    const i = Math.max(L.i0, Math.min(L.i1, Math.floor((ms - fig.t[0]) / dt)));
    if (i !== hover) { hover = i; draw(); say(i); }
  };
  cv.addEventListener("pointermove", pick);
  cv.addEventListener("pointerdown", pick);
  cv.addEventListener("pointerleave", () => { hover = null; draw(); say(shown === Infinity ? null : Math.min(focus, n - 1)); });
  new ResizeObserver(() => draw()).observe(cv);
  document.fonts?.ready.then(() => draw());

  /* it prints in once, left to right, the first time it's on screen, its leading edge in focus (the readout follows
     it, quietly for a screen reader), and rests on the run's last second */
  const finish = () => { shown = Infinity; focus = n - 1; read?.setAttribute("aria-live", "polite"); draw(); say(null); };
  if (shown === Infinity) finish();
  else new IntersectionObserver((es, io) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    read?.setAttribute("aria-live", "off");
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / 4200), m = L ? L.i1 - L.i0 + 1 : n;
      shown = Math.max(1, Math.round(m * (1 - (1 - p) ** 1.5)));
      focus = (L ? L.i0 : 0) + shown - 1;
      draw();
      if (hover == null) say(Math.min(focus, n - 1));
      if (p < 1) requestAnimationFrame(step); else finish();
    };
    requestAnimationFrame(step);
  }, { threshold: 0.35 }).observe(cv);
  return { draw };
}
