/* The front page's chart: one simulated market played twice from the same seed, once with a 2,544-lot buy and once
   without it (front-figure.js, from greyfin scripts/site_figure.py). Above, the run with the buy: its resting orders a
   second at a time (bids darker than offers, both darker for more size), its price through them, the price without the
   buy dashed beside it, and the buy's fills. Below, how far apart the two prices are, in ticks, against the same buy on
   64 other seeds (front-spread.js, from site_figure.py --spread): their middle 80% as a band and their median. */
import fig from "./front-figure.js";
import band from "./front-spread.js";

const n = fig.t.length, dt = fig.t[1] - fig.t[0], iBuy = fig.t.indexOf(0), tick = fig.tick_bp;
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

export function mountChart(box, { strip = true } = {}) {
  const cv = box.querySelector("canvas"), axis = box.querySelector(".axis"), read = box.querySelector(".read");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let shown = reduced ? Infinity : 0, hover = null, L = null;
  /* the second in focus when the pointer is away: the print's leading edge as it prints, then the run's last */
  let focus = n - 1;

  /* the window shown at this width (a little before the buy, then to the end of the run) and the plot's width, less
     the gutter the price labels sit in on the right */
  function layout(w) {
    const i0 = Math.max(0, iBuy - Math.round((w < 640 ? 15 : 40) * 1000 / dt)), i1 = n - 1, G = w < 640 ? 30 : 40;
    const t0 = fig.t[i0], span = fig.t[i1] + dt - t0, pw = w - G;
    let lo = Infinity, hi = -Infinity, dlo = -1, dhi = 5;
    for (let i = i0; i <= i1; i++) {
      for (const p of [fig.mid[i], fig.without[i]]) if (p != null) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
      const d = gap(i), k = i - iBuy;
      for (const v of [d, band.p10[k], band.p90[k]]) if (v != null) { dlo = Math.min(dlo, v); dhi = Math.max(dhi, v); }
    }
    L = { w, G, pw, i0, i1, t0, span, lo: lo - 3.5 * tick, hi: hi + 3.5 * tick, dlo: Math.floor(dlo) - 0.5, dhi: Math.ceil(dhi) + 0.5 };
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
    const ink = v("--ink"), ink2 = v("--ink-2"), ink3 = v("--ink-3"), acc = v("--accent"), bg = v("--bg"), rule = v("--rule"), dark = v("--dark") === "1";
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);

    const small = w < 640, sh = strip ? (small ? 84 : 120) : 0, sgap = strip ? (small ? 56 : 40) : 0, ph = h - sh - sgap;
    const { G, pw, i0, i1, t0, span, lo, hi, dlo, dhi } = L;
    const X = (ms) => ((ms - t0) / span) * pw, Y = (p) => ph - ((p - lo) / (hi - lo)) * ph;
    const s0 = ph + sgap, Z = (d) => s0 + ((dhi - d) / (dhi - dlo)) * sh;
    const last = Math.min(i1, i0 + shown - 1), sec = X(dt) - X(0), th = Math.abs(Y(tick) - Y(0));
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

    /* resting orders, a cell a second a price level: bids darker than offers, both darker for more size and fading out
       over the last levels of the recorded depth */
    g.save(); g.beginPath(); g.rect(0, 0, pw, ph); g.clip();
    const B = 20, paths = Array.from({ length: B }, () => new Path2D()), amax = dark ? 0.34 : 0.34;
    const gy = th >= 6 ? 1.5 : th >= 3 ? 1 : 0;
    for (let i = i0; i <= last; i++) {
      const x0 = X(fig.t[i]);
      for (const [side, [px, q]] of [[1, fig.bids[i]], [0.62, fig.asks[i]]]) for (let j = 0; j < px.length; j++) {
        const y = Y(px[j]); if (y < -th || y > ph + th) continue;
        const edge = Math.min(1, (px.length - j) / 3.5);
        const a = side * edge * Math.pow(Math.min(1, q[j] / 110), 0.8) * (1 - 0.35 * j / px.length);
        if (a <= 0.02) continue;
        paths[Math.min(B - 1, Math.floor(a * B))].rect(x0, y - th / 2 + gy / 2, sec + 0.35, Math.max(0.6, th - gy));
      }
    }
    paths.forEach((p, b) => { g.fillStyle = rgba(ink, 0.02 + amax * (b / (B - 1))); g.fill(p); });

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
    g.strokeStyle = ink2; g.lineWidth = 1.4; g.stroke(without); g.setLineDash([]);
    const withBuy = steps((i) => fig.mid[i], i0, last, Y);
    g.strokeStyle = rgba(bg, 0.75); g.lineWidth = 4; g.stroke(withBuy);
    g.strokeStyle = ink; g.lineWidth = 1.75; g.stroke(withBuy);
    g.fillStyle = acc;
    for (const [ms, px, q] of fig.fills) {
      if (ms > fig.t[last] + dt) break;
      g.beginPath(); g.arc(X(ms), Y(px), 1.6 + (small ? 2 : 2.8) * Math.sqrt(q / qmax), 0, Math.PI * 2); g.fill();
    }
    g.restore();

    /* the difference, in ticks: this run's against the band of 64 others. Zero before the buy, since both runs are the
       same market until then */
    if (strip) {
      g.font = mono(fs); g.textAlign = "right"; g.textBaseline = "middle";
      for (const d of [0, 5]) {
        const y = Math.round(Z(d)) + 0.5;
        g.strokeStyle = d ? rule : rgba(ink, 0.35); g.lineWidth = 1; g.setLineDash(d ? [2, 3] : []);
        g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.setLineDash([]);
        g.fillStyle = ink3; g.fillText(signed(d), w, y);
      }
      g.textAlign = "left";
      const kLast = last - iBuy, bandPath = new Path2D();
      if (kLast >= 0) {
        for (let k = 0; k <= kLast; k++) { const x = X(k * dt); bandPath[k ? "lineTo" : "moveTo"](x, Z(band.p90[k])); bandPath.lineTo(x + sec, Z(band.p90[k])); }
        for (let k = kLast; k >= 0; k--) { const x = X(k * dt); bandPath.lineTo(x + sec, Z(band.p10[k])); bandPath.lineTo(x, Z(band.p10[k])); }
        bandPath.closePath(); g.fillStyle = rgba(acc, dark ? 0.2 : 0.13); g.fill(bandPath);
      }
      const bars = new Path2D();
      for (let i = iBuy; i <= last; i++) {
        const d = gap(i); if (d == null || d === 0) continue;
        const x = X(fig.t[i]), y = Z(d), z = Z(0);
        bars.rect(x, Math.min(y, z), sec + 0.35, Math.abs(z - y));
      }
      g.fillStyle = rgba(acc, dark ? 0.8 : 0.72); g.fill(bars);
      if (kLast >= 0) {
        const med = new Path2D();
        for (let k = 0; k <= kLast; k++) { const x = X(k * dt), y = Math.round(Z(band.p50[k])) + 0.5; med[k ? "lineTo" : "moveTo"](x, y); med.lineTo(x + sec, y); }
        g.strokeStyle = ink; g.lineWidth = 1.25; g.stroke(med);
      }
    }

    /* the buy, through both panels, and the pointer's second */
    const bx = Math.round(X(0)) + 0.5;
    g.strokeStyle = acc; g.lineWidth = 1; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx, h); g.stroke();
    if (strip) {
      g.font = mono(fs); g.textBaseline = "alphabetic";
      /* on a phone the label sits on its own line above the key */
      const label = "Difference between the two runs, in ticks", ly = small ? s0 - 34 : s0 - 12;
      g.fillStyle = bg; g.fillRect(0, ly - 16, g.measureText(label).width + 8, 22);
      g.fillStyle = ink3; g.fillText(label, 0, ly);
      /* the strip's key, right-aligned on the same line */
      const items = [["bar", "This run"], ["band", small ? `${band.n} seeds` : `${band.n} other seeds, middle 80%`], ["line", small ? "Median" : "Their median"]];
      let x = pw;
      for (let k = items.length - 1; k >= 0; k--) {
        const [kind, text] = items[k], tw = g.measureText(text).width;
        x -= tw; g.fillStyle = ink3; g.fillText(text, x, s0 - 12);
        x -= 18; const y = s0 - 16;
        if (kind === "bar") { g.fillStyle = rgba(acc, 0.72); g.fillRect(x + 2, y - 5, 8, 10); }
        else if (kind === "band") { g.fillStyle = rgba(acc, dark ? 0.2 : 0.13); g.fillRect(x, y - 5, 12, 10); }
        else { g.fillStyle = ink; g.fillRect(x, y - 0.6, 12, 1.25); }
        x -= small ? 12 : 22;
      }
    }
    /* the second in focus: both runs marked there, the gap between them in green and its size beside it. Under the
       pointer, what comes after it dims, so the pointer reads as a playhead */
    const f = hover != null ? hover : Math.min(focus, last);
    if (f >= i0) {
      const x = Math.round(X(fig.t[f] + dt / 2)) + 0.5, d = gap(f), after = f >= iBuy && d != null;
      if (hover != null) {
        g.fillStyle = rgba(bg, 0.6); g.fillRect(x + 1, 0, pw - x - 1, ph);
        if (strip) g.fillRect(x + 1, s0, pw - x - 1, sh);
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
          g.fillStyle = rgba(bg, 0.92); g.fillRect(tx, ty - 11, tw, 22);
          g.strokeStyle = rgba(acc, 0.55); g.lineWidth = 1; g.strokeRect(Math.round(tx) + 0.5, Math.round(ty - 11) + 0.5, Math.round(tw) - 1, 21);
          g.fillStyle = acc; g.fillText(txt, tx + 8, ty + 0.5);
        }
      }
      if (strip && after) { g.fillStyle = acc; g.beginPath(); g.arc(x, Z(d), 3.5, 0, 7); g.fill(); }
    }
  }

  /* the readout under the chart: the second in focus, its gap in green, then the buy so far and the other seeds */
  const part = (cls, text) => Object.assign(document.createElement("b"), { className: cls, textContent: text });
  let said = null;
  function say(i) {
    if (!read) return;
    if (i == null) i = focus;
    if (i === said) return;
    said = i;
    const ms = fig.t[i];
    if (ms < 0) { read.replaceChildren(part("t", `−${clock(-ms)}`), "   before the buy, both runs the same"); return; }
    const d = Math.round(gap(i) * 2) / 2, k = fig.fills.findLastIndex((f) => f[0] <= ms), b = i - iBuy;
    const r1 = (x) => Math.round(x * 2) / 2;
    read.replaceChildren(part("t", clock(ms)), "   ", part("g", `${ticks(d)} vs without`),
      `   ${lots(k < 0 ? 0 : bought[k])} / ${lots(fig.qty)} lots bought   ` +
      `${band.n} other seeds: median ${signed(r1(band.p50[b]))}, 80% from ${signed(r1(band.p10[b]))} to ${signed(r1(band.p90[b]))}`);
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
