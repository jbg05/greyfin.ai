/* The overview's drawings, all from recorded runs (scripts/arena_demo.py, rule in reports/j32/demo_rule.json):
   the book as a print (the gate, the hero, a replay's chart), the order demo's two panels, the desk worlds as small
   multiples and the task glyphs. Canvas for the dense ones, SVG for the small ones; colours come from
   the page's CSS tokens so both themes draw from one code path. */

const NS = "http://www.w3.org/2000/svg";
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function tokens(el = document.documentElement) {
  const cs = getComputedStyle(el);
  const v = (n, d = "") => (cs.getPropertyValue(n).trim() || d);
  const ink = v("--ink"), land = v("--land", ink);
  return { bg: v("--bg"), ink, ink2: v("--ink-2", ink), ink3: v("--ink-3", ink),
           rule: v("--rule", ink), accent: v("--accent", ink), land,
           landBid: v("--land-bid", land), landAsk: v("--land-ask", land),
           bidDot: v("--bid-dot", v("--accent", ink)), askDot: v("--ask-dot", ink),
           font: v("--font-ui", "system-ui, sans-serif"), num: v("--font-num", v("--font-ui", "system-ui, sans-serif")) };
}

/* a canvas sized to its box at the device's pixel ratio; returns its 2D context in CSS pixels */
export function fit(canvas) {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}

export function rgba(color, a) {
  /* a hex or rgb() token at alpha `a` */
  const c = color.trim();
  if (c.startsWith("#")) {
    const x = c.length === 4 ? c.slice(1).split("").map((d) => d + d).join("") : c.slice(1, 7);
    const n = parseInt(x, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) { const p = m[1].split(",").map((s) => s.trim()); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; }
  return c;
}

/* Gaussian smoothing of a series with gaps (null): each point is the weighted mean of its finite neighbours */
export function smooth(a, sigma) {
  if (sigma <= 0) return a.slice();
  const r = Math.ceil(sigma * 3), w = [];
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  return a.map((_, i) => {
    let s = 0, n = 0;
    for (let k = -r; k <= r; k++) {
      const v = a[i + k];
      if (v == null || !Number.isFinite(v)) continue;
      s += v * w[k + r]; n += w[k + r];
    }
    return n ? s / n : null;
  });
}

/* a smooth path through points (monotone in x): Catmull-Rom as cubic Béziers, gaps break the line; `cont` carries on
   the current subpath (a band's second edge) instead of starting a new one */
function trace(g, pts, cont = false) {
  let open = cont;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!p) { open = false; continue; }
    if (!open) { g.moveTo(p[0], p[1]); open = true; continue; }
    const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p3 = pts[i + 1] || p;
    if (!p0 || !p1) { g.lineTo(p[0], p[1]); continue; }
    const t = 1 / 6;
    g.bezierCurveTo(p1[0] + (p[0] - p0[0]) * t, p1[1] + (p[1] - p0[1]) * t,
                    p[0] - (p3[0] - p1[0]) * t, p[1] - (p3[1] - p1[1]) * t, p[0], p[1]);
  }
}

/* a stepped path: each value held until the next sample, as a quoted price is; gaps break the line */
function steps(g, pts) {
  let last = null;
  for (const p of pts) {
    if (!p) { last = null; continue; }
    if (!last) g.moveTo(p[0], p[1]); else { g.lineTo(p[0], last[1]); g.lineTo(p[0], p[1]); }
    last = p;
  }
}

/* ---------- the book as a print ----------
   Each recorded frame is a column, held until the next frame as a quote is; each resting level is a dash at its price,
   the darker the more lots rest there (against `qmax`), so the price runs through the pale gap of the spread. One ink
   for both sides: above the price is offered, below is bid. Dashes of one darkness are filled together. `i0`..`i1`
   are the frames drawn, `tick` the price step a level takes (a dash's height), `strength` the darkest dash's alpha. */
export function drawPrint(g, hero, X, Y, opt = {}) {
  const k = opt.k || tokens(g.canvas);
  const t = hero.t, n = t.length, dt = t[1] - t[0], B = 16;
  const i0 = Math.max(0, opt.i0 ?? 0), i1 = Math.min(n - 1, opt.i1 ?? n - 1);
  const qmax = opt.qmax || 120, a = opt.strength ?? 0.85;
  const th = Math.abs(Y(opt.tick || 1) - Y(0)), gy = th >= 7 ? Math.min(3, th * 0.26) : th >= 3.5 ? 1 : 0;
  const paths = Array.from({ length: B }, () => new Path2D());
  for (let i = i0; i <= i1; i++) {
    const x0 = X(t[i]), x1 = X(i + 1 < n ? t[i + 1] : t[i] + dt), cw = x1 - x0, gx = cw >= 3 ? 1 : cw >= 1.6 ? 0.5 : 0;
    for (const side of [hero.bids[i], hero.asks[i]]) {
      if (!side || !side[0]) continue;
      const [px, q] = side;
      for (let j = 0; j < px.length; j++) {
        if (!(q[j] > 0)) continue;
        const b = Math.min(B - 1, Math.floor(Math.pow(Math.min(1, q[j] / qmax), 0.8) * B));
        paths[b].rect(x0, Y(px[j]) - th / 2 + gy / 2, Math.max(0.5, cw - gx), Math.max(0.5, th - gy));
      }
    }
  }
  const col = opt.color || k.ink;
  for (let b = 0; b < B; b++) { g.fillStyle = rgba(col, a * (0.12 + 0.88 * (b + 0.5) / B)); g.fill(paths[b]); }
}

/* the frame a market time falls in */
export const frameAt = (hero, at) => Math.max(0, Math.min(hero.t.length - 1, Math.floor((at - hero.t[0]) / (hero.t[1] - hero.t[0]))));

/* ---------- the hero: the book as iso-depth lines around the price ---------- */

/* For each frame, the price (bp from the arrival mid) at which the book's cumulative depth on one side reaches each
   threshold; past the tenth level it is extrapolated at that frame's own depth per bp. */
function isoDepth(levels, thresholds, dir) {
  return levels.map(([px, q]) => {
    if (!px || !px.length) return thresholds.map(() => null);
    const out = [];
    let cum = 0, j = 0;
    const cumAt = [];
    for (let i = 0; i < px.length; i++) { cum += q[i]; cumAt.push(cum); }
    const span = Math.abs(px[px.length - 1] - px[0]) || 1;
    const perBp = cum / span || 1;
    for (const th of thresholds) {
      while (j < cumAt.length && cumAt[j] < th) j++;
      if (j < cumAt.length) {
        const c0 = j ? cumAt[j - 1] : 0, p0 = j ? px[j - 1] : px[0];
        const f = (th - c0) / ((cumAt[j] - c0) || 1);
        out.push(p0 + (px[j] - p0) * f);
      } else {
        out.push(px[px.length - 1] + dir * (th - cum) / perBp);
      }
    }
    return out;
  });
}

/* a running median over 2k+1 points: one thin frame of the book (a level emptied for an instant) makes no spike */
function median(a, k = 2) {
  return a.map((_, i) => {
    const w = a.slice(Math.max(0, i - k), i + k + 1).filter((v) => v != null && Number.isFinite(v)).sort((x, y) => x - y);
    return w.length ? w[w.length >> 1] : null;
  });
}

/* a book's usual resting size: the median, over frames and sides, of the lots in its recorded levels */
export function bookDepth(hero) {
  const tot = [];
  for (const side of [hero.bids, hero.asks]) for (const [, q] of side) tot.push(q.reduce((a, b) => a + b, 0));
  tot.sort((a, b) => a - b);
  return tot[Math.floor(tot.length / 2)] || 1;
}

/* the bands' lot thresholds are fractions of `depth` (the book's own usual size unless one is given, so several books
   can be drawn against the same lot counts) */
export function prepareHero(hero, depth) {
  const D = depth || bookDepth(hero);
  const fr = [0.06, 0.14, 0.25, 0.39, 0.56, 0.76, 1.0];
  const th = fr.map((f) => f * D);
  const sm = (rows) => th.map((_, k) => smooth(median(rows.map((r) => r[k])), 2.2));
  /* after smoothing, each line stays outside the one before it (and the price), so no band folds over */
  const midS = smooth(median(hero.mid), 2.2);
  const order = (lines, dir) => {
    for (let i = 0; i < hero.t.length; i++) {
      let prev = midS[i];
      for (const ln of lines) {
        if (ln[i] == null) continue;
        if (prev != null && (ln[i] - prev) * dir < 0) ln[i] = prev;  /* units differ (bp, dollars): no gap, just order */
        prev = ln[i];
      }
    }
    return lines;
  };
  return { t: hero.t, mid: hero.mid, midS, th, raw: hero, bid: order(sm(isoDepth(hero.bids, th, -1)), -1), ask: order(sm(isoDepth(hero.asks, th, 1)), 1) };
}

/* Draws the landscape with the playhead at market time `at` (ms); `span` ms of market are visible, 70% behind the
   head. Returns the y range used, so a caller can ease it. */
export function drawLandscape(canvas, P, at, opt = {}) {
  const { g, w, h } = fit(canvas);
  const k = tokens(canvas);
  const span = opt.span || 120000, behind = opt.behind ?? 0.7;
  const t0 = opt.range ? opt.range[0] : at - span * behind, t1 = opt.range ? opt.range[1] : at + span * (1 - behind);
  const L = opt.left || 0, R = opt.right || 0;
  const X = (t) => L + ((t - t0) / (t1 - t0)) * (w - L - R);
  const idx = (t) => Math.max(0, Math.min(P.t.length - 1, (t - P.t[0]) / (P.t[1] - P.t[0])));
  const i0 = Math.floor(idx(t0)), i1 = Math.ceil(idx(t1));
  let lo = Infinity, hi = -Infinity;
  const ring = opt.ring ?? 2;  /* the iso-depth line that bounds the y range */
  for (let i = i0; i <= i1; i++) {
    const m = P.mid[i];
    if (m == null) continue;
    lo = Math.min(lo, P.bid[ring][i] ?? m); hi = Math.max(hi, P.ask[ring][i] ?? m);
  }
  if (opt.extra) for (const v of opt.extra) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const yr = opt.yr && Number.isFinite(opt.yr[0]) ? opt.yr : [lo, hi];
  const pad = (yr[1] - yr[0]) * (opt.pad ?? 0.9) + (opt.minPad ?? 1);
  const ylo = yr[0] - pad, yhi = yr[1] + pad * (opt.padTop ?? 1);
  const top = opt.top || 0, bot = opt.bottom || 0;
  const Y = (v) => top + (1 - (v - ylo) / (yhi - ylo)) * (h - top - bot);
  g.clearRect(0, 0, w, h);
  if (opt.clip) { g.save(); g.beginPath(); g.rect(L, top, w - L - R, h - top - bot); g.clip(); }
  const n = Math.min(P.bid.length, opt.levels || P.bid.length);  /* the inner `levels` lines only, if asked */
  /* `opt.fade` px: the bands stop at the head and thin out to nothing over that stretch before it, so they end on "now"
     instead of on a cut (Home's hero; past the head the smoothing would also show the next seconds) */
  const fade = opt.fade || 0, iB = fade ? Math.min(i1, Math.ceil(idx(at))) : i1;
  if (opt.print) drawPrint(g, P.raw, X, Y, { k, i0, i1: fade ? Math.floor(idx(at)) : i1, ...opt.print });
  else for (const [side, col] of [[P.ask, k.landAsk], [P.bid, k.landBid]]) {
    for (let c = n - 1; c >= 0; c--) {
      /* bands from the outer line in to the inner, each a little denser: the book thickens toward the price */
      g.beginPath();
      const outer = [], inner = [];
      for (let i = i0; i <= iB; i++) {
        if (side[c][i] == null) continue;
        outer.push([X(P.t[i]), Y(side[c][i])]);
        inner.push([X(P.t[i]), Y(c ? side[c - 1][i] : (P.midS || P.mid)[i] ?? side[c][i])]);
      }
      if (outer.length < 2) continue;
      trace(g, outer);
      const back = inner.reverse();
      g.lineTo(back[0][0], back[0][1]);
      trace(g, back, true);
      g.closePath();
      g.fillStyle = rgba(col, (opt.fill ?? 0.05) * (1 + (n - c) * 0.18));
      g.fill();
      g.beginPath();
      trace(g, outer.length ? outer : []);
      g.strokeStyle = rgba(col, (opt.line ?? 0.34) * (1 - c / (n + 2)));
      g.lineWidth = opt.lw || 1;
      g.stroke();
    }
  }
  if (fade) {
    const xh = X(at), ramp = g.createLinearGradient(xh - fade, 0, xh, 0);
    ramp.addColorStop(0, rgba(k.ink, 0)); ramp.addColorStop(1, rgba(k.ink, 1));
    g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = ramp; g.fillRect(xh - fade, 0, w - xh + fade, h); g.restore();
  }
  /* the price, up to the head */
  const pts = [];
  const ih = idx(at);
  for (let i = i0; i <= Math.min(i1, Math.floor(ih)); i++) pts.push(P.mid[i] == null ? null : [X(P.t[i]), Y(P.mid[i])]);
  const f = ih - Math.floor(ih), a = P.mid[Math.floor(ih)], b = P.mid[Math.min(P.mid.length - 1, Math.floor(ih) + 1)];
  /* `opt.steps`: the price as steps, the head on the price it holds */
  const headV = a == null ? b : b == null || opt.steps ? a : a + (b - a) * f;
  if (headV != null) pts.push([X(at), Y(headV)]);
  g.beginPath();
  if (opt.steps) steps(g, pts); else trace(g, pts);
  const pc = opt.priceColor === "ink" ? k.ink : k.accent;
  g.strokeStyle = pc;
  g.lineWidth = opt.priceW || 1.75;
  g.lineJoin = "round"; g.lineCap = "round";
  g.stroke();
  if (headV != null && opt.head !== false) {
    g.beginPath(); g.arc(X(at), Y(headV), 3.5, 0, Math.PI * 2); g.fillStyle = pc; g.fill();
    g.beginPath(); g.arc(X(at), Y(headV), 9, 0, Math.PI * 2); g.fillStyle = rgba(pc, 0.14); g.fill();
  }
  if (opt.clip) g.restore();
  if (opt.axis) {
    /* a few round prices at the right edge, in the gutter `opt.right` leaves; faint rules across the plot */
    const span = yhi - ylo, raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw) || raw;
    g.font = `11px ${k.num}`; g.textAlign = "right"; g.textBaseline = "middle";
    for (let v = Math.ceil(ylo / step) * step; v <= yhi; v += step) {
      const y = Math.round(Y(v)) + 0.5;
      if (y < top + 6 || y > h - bot - 6) continue;
      g.strokeStyle = rgba(k.ink, 0.07); g.lineWidth = 1;
      g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke();
      g.fillStyle = k.ink3; g.fillText(opt.axis(v), w - 2, y);
    }
  }
  const out = [lo, hi];
  out.X = X; out.Y = Y; out.g = g; out.w = w; out.h = h;
  return out;
}

/* The hero, alive: plays the recorded session on a loop at `speed` times market time, easing its y range. With
   `opt.pin()` (a height in the canvas, px, or null) the smoothed price at the head is held at that height, where the
   book window's mid row sits, so the two read on one level: the view follows the price, with the window's span on
   either side of it, so the window fits whichever way the price has moved. */
export function landscape(canvas, hero, opt = {}) {
  const P = prepareHero(hero, opt.depth);
  const speed = opt.speed || 4;
  const start = opt.from ?? 20000, end = P.t[P.t.length - 1] - (opt.span || 120000) * 0.3;
  let at = opt.at ?? start, yr = null, raf = 0, last = 0, stopped = false;
  const midAt = (t) => {
    const x = Math.max(0, Math.min(P.t.length - 1, (t - P.t[0]) / (P.t[1] - P.t[0]))), i = Math.floor(x);
    const a = P.midS[i], b = P.midS[Math.min(P.t.length - 1, i + 1)];
    return a == null ? b : b == null ? a : a + (b - a) * (x - i);
  };
  const view = (r) => {
    const y = opt.pin ? opt.pin() : null, h = canvas.clientHeight, c = r ? midAt(at) : null;
    if (y == null || !h || c == null) return { ...opt, yr: r };
    const f = Math.min(0.8, Math.max(0.2, y / h)), S = (r[1] - r[0] + 2) / Math.min(f, 1 - f);
    return { ...opt, yr: [c - (1 - f) * S, c + f * S], pad: 0, padTop: 0, minPad: 0 };
  };
  const frame = (now) => {
    if (stopped) return;
    if (last) at += (now - last) * speed;
    last = now;
    if (at > end) at = start;
    if (!yr) yr = drawLandscape(canvas, P, at, opt);
    const want = drawLandscape(canvas, P, at, view(yr));
    yr = [yr[0] + (want[0] - yr[0]) * 0.04, yr[1] + (want[1] - yr[1]) * 0.04];
    if (opt.onFrame) opt.onFrame(at);
    raf = requestAnimationFrame(frame);
  };
  if (reducedMotion() || opt.still) {
    const draw = () => {
      if (opt.yr) drawLandscape(canvas, P, at, opt);
      else drawLandscape(canvas, P, at, view(drawLandscape(canvas, P, at, opt)));
      if (opt.onFrame) opt.onFrame(at);
    };
    draw();
    const ro = new ResizeObserver(draw); ro.observe(canvas);
    addEventListener("themechange", draw);
    return { stop() { ro.disconnect(); }, redraw: draw };
  }
  /* it plays only while on screen: scrolled away, it stops drawing */
  let visible = true;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible && !stopped) { last = 0; raf = requestAnimationFrame(frame); }
  });
  io.observe(canvas);
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); io.disconnect(); }, redraw() { if (!visible) drawLandscape(canvas, P, at, view(yr)); } };
}

/* The hero's book window: the recorded book at the landscape's playhead, as a trading screen shows it. Asks above,
   bids below, each level's lots as a bar in its side's hue; prices in dollars from the arrival mid (`tick_bp`, one tick
   being a cent). Drawn on a canvas, like the landscape it sits on. */
export function dollarsOf(hero) {
  const b0 = (hero.bids.find(([px]) => px && px.length) || [[0]])[0][0];
  const ft = (1 - (b0 - Math.floor(b0))) % 1;
  const base = Math.round(1e4 / (hero.tick_bp || 1) - ft) + ft;
  const usd = (v) => (base + v) / 100;
  usd.base = base;  /* v + base is the price in cents: a caller puts gridlines on round cents with it */
  return usd;
}

/* A market's top of book through a session: the spread as a band from the best bid to the best offer, and the mid as
   steps over it. Each `opt.every` ms (default one frame) is one step, drawn at its frames' median best bid, best offer
   and mid, so a spread that opens for a second does not print as a sliver a pixel wide. Prices on a dollar axis at
   round cents in the right gutter; `opt.span` cents of height centred on `opt.mid` (default this session's middle),
   gridlines every `opt.step` cents (default from the span), `opt.t1` the last ms drawn; with `opt.unit` the minutes
   run along the bottom. The band is `--land` at a third strength, the key's swatch in views.css. */
export function drawTouch(canvas, hero, opt = {}) {
  const { g, w, h } = fit(canvas);
  const k = tokens(canvas);
  const usd = dollarsOf(hero), T = opt.t1 || hero.t[hero.t.length - 1];
  const R = opt.right ?? 58, top = 6, bot = opt.unit ? 20 : 6;
  const best = (side, i) => { const p = hero[side][i] && hero[side][i][0]; return p && p.length ? p[0] : null; };
  const idx = hero.t.map((_, i) => i).filter((i) => hero.t[i] >= 0 && hero.t[i] <= T);
  let lo = Infinity, hi = -Infinity;
  for (const i of idx) {
    const b = best("bids", i), a = best("asks", i);
    if (b != null) lo = Math.min(lo, b);
    if (a != null) hi = Math.max(hi, a);
  }
  const c = opt.mid ?? (lo + hi) / 2, span = Math.max(opt.span || 0, hi - lo + 2), ylo = c - span / 2, yhi = c + span / 2;
  const tA = hero.t[idx[0]];
  const X = (t) => ((t - tA) / (T - tA)) * (w - R);
  const Y = (v) => top + (1 - (v - ylo) / (yhi - ylo)) * (h - top - bot);
  g.clearRect(0, 0, w, h);
  /* gridlines on round cents, labelled in dollars */
  const step = opt.step || [1, 2, 5, 10, 20, 50, 100].find((x) => x >= span / 4) || 100;
  g.font = `11px ${k.num}`; g.textAlign = "right"; g.textBaseline = "middle";
  for (let v = Math.ceil((ylo + usd.base) / step) * step - usd.base; v <= yhi; v += step) {
    const y = Math.round(Y(v)) + 0.5;
    if (y < top + 6 || y > h - bot - 6) continue;
    g.strokeStyle = rgba(k.ink, 0.07); g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, y); g.lineTo(w - R, y); g.stroke();
    g.fillStyle = k.ink3; g.fillText(`$${usd(v).toFixed(2)}`, w - 2, y);
  }
  /* the steps: [from ms, to ms, best bid, best offer, mid]; each price holds until the next step, steps not slopes.
     A step's medians are over its frames with both sides: the k-th lowest bid sits below the k-th lowest mid, and
     that below the k-th lowest offer, so the mid stays inside the band. */
  const med = (a) => { const x = [...a].sort((u, v) => u - v); return x[x.length >> 1]; };
  const runs = [];
  if (opt.every) {
    for (let t0 = tA; t0 < T; t0 += opt.every) {
      const ii = idx.filter((i) => hero.t[i] >= t0 && hero.t[i] < t0 + opt.every && best("bids", i) != null
                                   && best("asks", i) != null && hero.mid[i] != null);
      if (ii.length) runs.push([t0, Math.min(T, t0 + opt.every), med(ii.map((i) => best("bids", i))),
                                med(ii.map((i) => best("asks", i))), med(ii.map((i) => hero.mid[i]))]);
    }
  } else idx.forEach((i, j) => runs.push([hero.t[i], j + 1 < idx.length ? hero.t[idx[j + 1]] : T, best("bids", i),
                                          best("asks", i), hero.mid[i]]));
  const steps = (n) => runs.filter((r) => r[n] != null).flatMap((r) => [[X(r[0]), Y(r[n])], [X(r[1]), Y(r[n])]]);
  const ask = steps(3), bid = steps(2), mid = steps(4);
  const path = (pts) => pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (opt.print) {
    /* the book printed, every level of every second (drawPrint), against one `qmax` for the row of markets */
    g.save(); g.beginPath(); g.rect(0, top, w - R, h - top - bot); g.clip();
    drawPrint(g, hero, X, Y, { k, i0: idx[0], i1: idx[idx.length - 1], tick: 1, ...opt.print });
    g.restore();
  } else {
    g.beginPath(); path(ask);
    for (let i = bid.length - 1; i >= 0; i--) g.lineTo(bid[i][0], bid[i][1]);
    g.closePath(); g.fillStyle = rgba(k.land, 0.35); g.fill();
  }
  /* the mid, broken where a step has none: a step joins the one before only where that one ends */
  g.beginPath();
  mid.forEach(([x, y], i) => (i % 2 || (i && Math.abs(x - mid[i - 1][0]) < 0.5) ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = rgba(k.ink, 0.85); g.lineWidth = 1.2; g.lineJoin = "round"; g.stroke();
  if (opt.unit) {
    g.font = `11px ${k.num}`; g.fillStyle = k.ink3;
    minuteAxis(g, (ms) => Math.max(4, X(tA + ms)), T - tA, h - bot + 6, opt.unit);
  }
}

/* the session's usual spread (cents) and size at the best bid and offer (lots): medians over its frames to `T` ms */
export function touchStats(hero, T) {
  const sp = [], q = [];
  hero.t.forEach((t, i) => {
    if (t < 0 || (T && t > T)) return;
    const [bp, bq] = hero.bids[i] || [[], []], [ap, aq] = hero.asks[i] || [[], []];
    if (bp.length && ap.length) sp.push(ap[0] - bp[0]);
    if (bq.length) q.push(bq[0]);
    if (aq.length) q.push(aq[0]);
  });
  const med = (a) => { const x = [...a].sort((u, v) => u - v); return x.length ? x[x.length >> 1] : null; };
  return { spread: Math.round(med(sp)), lots: Math.round(med(q)) };
}

/* the book window's height for `rows` levels a side of `rowH` px, and its mid row's height in it (drawBook's layout) */
export const bookBox = (rows, rowH = 20) => ({ h: 80 + 2 * rows * rowH, mid: 57 + rows * rowH });

export function drawBook(canvas, hero, at, rows = 8, labels = {}) {
  const { g, w, h } = fit(canvas);
  const k = tokens(canvas);
  const i = Math.max(0, Math.min(hero.t.length - 1, Math.floor((at - hero.t[0]) / (hero.t[1] - hero.t[0]))));
  const [bp, bq] = hero.bids[i], [ap, aq] = hero.asks[i];
  /* offsets are in bp from the arrival mid, a cent being a tick and close to a bp; levels sit on whole ticks, so the
     arrival's fraction is what puts them there (tick_bp alone, kept to four places, can miss by half a tick) */
  const ft = (1 - (bp[0] - Math.floor(bp[0]))) % 1;
  const base = Math.round(1e4 / (hero.tick_bp || 1) - ft) + ft;
  const usd = (b, d = 2) => (d === 2 ? Math.round(base + b) / 100 : Math.round((base + b) * 2) / 200).toFixed(d);  /* levels whole cents, the mid to a half */
  const max = Math.max(1, ...bq.slice(0, rows), ...aq.slice(0, rows));
  const pad = 16, head = 34, rowH = (h - head - pad - 30) / (2 * rows);
  g.clearRect(0, 0, w, h);
  g.fillStyle = rgba(k.bg, 0.94); g.strokeStyle = k.rule; g.lineWidth = 1;
  g.beginPath(); g.rect(0.5, 0.5, w - 1, h - 1); g.fill(); g.stroke();
  g.font = `11px ${k.num}`; g.fillStyle = k.ink3; g.textBaseline = "middle";
  g.fillText(labels.head || "", pad, head / 2 + 2);
  g.textAlign = "right"; g.fillText(labels.lots || "", w - pad, head / 2 + 2); g.textAlign = "left";
  g.beginPath(); g.moveTo(0, head); g.lineTo(w, head); g.strokeStyle = k.rule; g.stroke();
  const row = (y, price, q, col) => {
    const bw = (q / max) * (w - 2 * pad) * 0.62;
    g.fillStyle = rgba(k.ink, 0.13); g.fillRect(w - pad - bw, y - rowH / 2 + 3, bw, rowH - 6);
    g.font = `12px ${k.num}`; g.fillStyle = col; g.fillText(price, pad, y);
    g.textAlign = "right"; g.fillStyle = k.ink2; g.fillText(String(q), w - pad, y); g.textAlign = "left";
  };
  for (let r = 0; r < rows; r++) row(head + pad / 2 + (rows - 1 - r + 0.5) * rowH, usd(ap[r]), aq[r], k.askDot);
  const midY = head + pad / 2 + rows * rowH + 15;
  g.beginPath(); g.moveTo(pad, midY); g.lineTo(w - pad, midY); g.strokeStyle = k.rule; g.stroke();
  for (let r = 0; r < rows; r++) row(midY + 15 + (r + 0.5) * rowH, usd(bp[r]), bq[r], k.bidDot);
  g.font = `500 13px ${k.num}`; g.fillStyle = k.bg; g.fillRect(pad, midY - 9, 86, 18);
  g.fillStyle = k.ink; g.fillText(usd((bp[0] + ap[0]) / 2, 3), pad, midY);
}

/* ---------- the order demo: one panel per side, on one shared scale ----------
   Each panel plots its market's price against the price when the order arrived, in bp: a backtest's market is the
   recording, so its line is the market without the order by construction; in Greyfin the crowd sees the order and
   its line moves away from that market, drawn thin and grey beside it. Fills sit at what they paid over the arrival
   price (before fees), so their lot-weighted mean plus fees is the panel's number. Lines are smoothed over two seconds. */

const FRAME = 500;
/* each line starts on its recorded first point, the arrival price: smoothing cut off at the start would lift it
   toward the seconds after (an urgent order's first market buy moves the price at once) */
const lineOf = (a) => { const s = smooth(a, 4); if (a.length && a[0] != null) s[0] = a[0]; return s; };

export function orderScale(run) {
  let lo = -1, hi = 2;
  const take = (v) => { if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } };
  lineOf(run.twin_mid).forEach(take);
  for (const s of Object.values(run.sides)) { lineOf(s.mid).forEach(take); s.fills.forEach((f) => take(f[1])); }
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}

/* minutes under a time axis: each number centred on its tick, the unit after the last one (the caller leaves room on
   the right for it); `X` maps ms to x, `T` is the span in ms */
export function minuteAxis(g, X, T, y, unit, minGap = 34) {
  const mins = Math.floor(T / 60000);
  const every = mins && (X(60000) - X(0)) < minGap ? 2 : 1;
  g.textBaseline = "top";
  for (let m = 0; m <= mins; m += every) {
    const x = X(m * 60000), label = String(m);
    g.textAlign = "center";
    g.fillText(label, x, y);
    if (m + every > mins && unit) { g.textAlign = "left"; g.fillText(` ${unit}`, x + g.measureText(label).width / 2, y); }
  }
}

/* `progress` in [0, 1] of the session drawn so far; `opt.unit` the minutes' unit word */
export function drawOrder(canvas, run, side, scale, progress = 1, opt = {}) {
  const { g, w, h } = fit(canvas);
  const k = tokens(canvas);
  const s = run.sides[side];
  const n = s.mid.length, T = (n - 1) * FRAME;
  g.font = `11px ${k.num}`;
  const unitW = opt.unit ? g.measureText(` ${opt.unit}`).width + 4 : 0;
  const L = opt.left ?? 30, R = Math.max(opt.right ?? 6, unitW), top = opt.top ?? 8, B = opt.bottom ?? 22;
  const X = (ms) => L + (ms / T) * (w - L - R);
  const Y = (v) => top + (1 - (v - scale[0]) / (scale[1] - scale[0])) * (h - top - B);
  g.clearRect(0, 0, w, h);
  /* a few bp gridlines; zero, the arrival price, stronger */
  const step = (scale[1] - scale[0]) > 12 ? 5 : 2;
  for (let v = Math.ceil(scale[0] / step) * step; v <= scale[1]; v += step) {
    g.strokeStyle = v === 0 ? rgba(k.ink, 0.35) : k.rule; g.lineWidth = 1;
    g.beginPath(); g.moveTo(L, Math.round(Y(v)) + 0.5); g.lineTo(w - R, Math.round(Y(v)) + 0.5); g.stroke();
    g.fillStyle = k.ink3; g.textAlign = "right"; g.textBaseline = "middle";
    g.fillText(v > 0 ? `+${v}` : `${v}`, L - 8, Y(v));
  }
  g.fillStyle = k.ink3;
  minuteAxis(g, X, T, h - B + 8, opt.unit);
  /* `opt.end` ms: the session's end, a dashed rule (the chart runs on past it) */
  if (opt.end && opt.end < T) {
    const x = Math.round(X(opt.end)) + 0.5;
    g.save(); g.setLineDash([3, 3]); g.strokeStyle = rgba(k.ink, 0.3); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, top); g.lineTo(x, h - B); g.stroke(); g.restore();
  }
  const upto = Math.max(1, Math.round(progress * (n - 1)));
  const pts = (a) => a.slice(0, upto + 1).map((v, i) => (v == null ? null : [X(i * FRAME), Y(v)]));
  const own = pts(lineOf(s.mid)), twin = side === "backtest" ? null : pts(lineOf(run.twin_mid));
  if (twin) {
    /* the gap between this market and the same market without the order: how far the crowd moved it */
    const a = own.map((p, i) => (p && twin[i] ? [p, twin[i]] : null)).filter(Boolean);
    if (a.length > 1) {
      g.beginPath(); g.moveTo(a[0][0][0], a[0][0][1]);
      for (const [p] of a) g.lineTo(p[0], p[1]);
      for (let i = a.length - 1; i >= 0; i--) g.lineTo(a[i][1][0], a[i][1][1]);
      g.closePath();
      g.save(); g.clip(); g.strokeStyle = rgba(k.accent, 0.55); g.lineWidth = 1;
      for (let x = L - h; x < w; x += 4) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); }
      g.restore();
    }
    g.beginPath(); trace(g, twin);
    g.strokeStyle = rgba(k.ink, 0.45); g.lineWidth = 1.25; g.lineJoin = "round"; g.stroke();
  }
  /* a backtest's market is the market without the order: drawn as that line is in the live panel (the legend's grey) */
  g.beginPath(); trace(g, own);
  if (side === "backtest") { g.strokeStyle = rgba(k.ink, 0.55); g.lineWidth = 1.5; } else { g.strokeStyle = k.accent; g.lineWidth = 1.75; }
  g.lineJoin = "round"; g.stroke();
  /* fills: one dot per second of fills, area by lots, at what they paid over the arrival price; smaller on a narrow
     chart, where the same seconds sit closer together */
  const maxq = Math.max(1, ...Object.values(run.sides).flatMap((x) => x.fills.map((f) => f[2])));
  const tmax = upto * FRAME, big = w < 500 ? 2.4 : 4;
  for (const f of s.fills) {
    if (f[0] > tmax) break;
    const r = (w < 500 ? 1.2 : 1.5) + big * Math.sqrt(f[2] / maxq);
    g.beginPath(); g.arc(X(f[0]), Y(f[1]), r, 0, Math.PI * 2);
    g.fillStyle = side === "backtest" ? rgba(k.ink, 0.45) : rgba(k.accent, 0.7); g.fill();
  }
}

/* ---------- desks: correlated paths, calm or stressed, as small multiples ---------- */

export function deskPlot(desk, regime, opt = {}) {
  /* desk = {calm: {...}, stress: {...}}. The held book in the accent; up to three other books in grey, told apart by
     stroke (solid, dashed, dotted), or, on a larger desk, the others averaged into one line; each line the recorded mid
     a minute apart, joined straight and not smoothed (`opt.sigma` smooths), so every line starts at 0. Each regime
     gets its own scale, framed on round values a step apart with zero among them, so the frame's top and bottom are
     labelled at the left like the values between. With `opt.names` ({symbol: label}, `opt.rest` for the averaged
     line) the lines are named in a row under the plot (`.dp-names`), each beside a sample of its own stroke, in the
     desk's order (the held book first where the others are averaged); with `opt.minutes` (the recording's length)
     the time runs along the bottom. Returns the plot's element, with `set(regime)` and `range(regime)` ({lo, hi}, signed text). */
  const W = 1000, H = 100;
  const held = opt.held && desk.calm.symbols.includes(opt.held) ? opt.held : desk.calm.symbols[0];
  const others = desk.calm.symbols.filter((x) => x !== held);
  const avg = others.length > 3;
  const lines = (reg) => {
    const p = desk[reg].paths, sm = (a) => smooth(a, opt.sigma ?? 0);
    const rest = avg ? [{ k: "ln h0", sym: null, v: sm(Array.from({ length: p[held].length }, (_, i) => {
      const xs = others.map((x) => p[x][i]).filter((v) => v != null);
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    })) }] : others.map((x, j) => ({ k: `ln h${j}`, sym: x, v: sm(p[x]) }));
    return [...rest, { k: "ln held", sym: held, v: sm(p[held]) }];
  };
  /* the frame: from the round value at or below the lowest point to the one at or above the highest, on the finest
     step that needs at most five steps, or the next finer one (at most six) where the lines would fill less than
     three quarters of the frame */
  const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100];
  const scale = (reg) => {
    let lo = 0, hi = 0;
    for (const l of lines(reg)) for (const v of l.v) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi - lo < 1e-9) { lo = -1; hi = 1; }
    const frame = (s) => [Math.floor(lo / s + 1e-9), Math.ceil(hi / s - 1e-9)];
    const n = (s) => { const [b, t] = frame(s); return t - b; };
    let k = STEPS.findIndex((s) => n(s) <= 5);
    if (k < 0) k = STEPS.length - 1;
    if (k > 0 && (hi - lo) / (n(STEPS[k]) * STEPS[k]) < 0.75 && n(STEPS[k - 1]) <= 6) k -= 1;
    const step = STEPS[k], [b, t] = frame(step);
    return { lo, hi, step, ib: b, it: t, top: t * step, bot: b * step };
  };
  const f = (v) => { const a = Math.abs(v), x = a >= 10 ? a.toFixed(0) : a >= 1 ? a.toFixed(1) : a.toFixed(2);
    return Number(x) === 0 ? "0" : `${v < 0 ? "−" : "+"}${x}`; };
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", class: "desk-svg", "aria-hidden": "true" });
  const zero = el("path", { class: "zero", "vector-effect": "non-scaling-stroke" });
  const grid = el("path", { class: "tick", "vector-effect": "non-scaling-stroke" });
  svg.append(grid, zero);
  const paths = lines("calm").map((l) => { const q = el("path", { class: l.k, "vector-effect": "non-scaling-stroke" }); svg.append(q); return q; });
  const box = document.createElement("div");
  box.className = "dp-box";
  box.append(svg);
  let ax = [];
  /* the names in a row under the plot, each after a short sample drawn with its line's own classes */
  let row = null;
  if (opt.names) {
    const ls = lines("calm");
    const order = avg ? [ls.length - 1, 0] : desk.calm.symbols.map((x) => ls.findIndex((l) => l.sym === x));
    row = document.createElement("p");
    row.className = "dp-names";
    order.forEach((j, i) => {
      const l = ls[j], e = document.createElement("span");
      e.className = `ll ${l.k.replace("ln ", "")}`;
      const sw = el("svg", { viewBox: "0 0 22 6", class: "desk-svg", "aria-hidden": "true" });
      sw.append(el("path", { class: l.k, d: "M1,3H21" }));
      e.append(sw, (l.sym ? opt.names[l.sym] : opt.rest) || l.sym || "");
      if (i) row.append(" ");
      row.append(e);
    });
  }
  /* the time along the bottom: every hour on a long recording, every 5 minutes on a session */
  const span = opt.minutes || 0, each = span >= 90 ? 60 : span >= 40 ? 10 : 5, n = Math.round(span / each);
  if (span) for (let i = 0; i <= n; i++) {
    const e = document.createElement("span");
    e.className = `tx${i === 0 ? " first" : i === n ? " last" : ""}`;
    e.setAttribute("aria-hidden", "true");
    e.style.left = `${(i * each / span) * 100}%`;
    const at = each >= 60 ? (i * each) / 60 : i * each;
    e.textContent = i === 0 ? "0" : String(at);
    if (i === n) e.append(Object.assign(document.createElement("span"), { className: "tu", textContent: each >= 60 ? "h" : "min" }));
    box.append(e);
  }
  const wrap = document.createElement("div");
  wrap.className = `dplot${span ? " timed" : ""}`;
  wrap.append(box);
  if (row) wrap.append(row);
  const set = (reg) => {
    const sc = scale(reg), Y = (v) => ((sc.top - (v ?? 0)) / (sc.top - sc.bot)) * H;
    const d = (arr) => arr.map((v, i) => `${i ? "L" : "M"}${(i / (arr.length - 1) * W).toFixed(1)},${Y(v).toFixed(2)}`).join("");
    zero.setAttribute("d", `M0,${Y(0).toFixed(2)}L${W},${Y(0).toFixed(2)}`);
    lines(reg).forEach((l, j) => paths[j].setAttribute("d", d(l.v)));
    /* every round value in the frame labelled, each but zero on a faint line, with the step's precision */
    const dec = (String(sc.step).split(".")[1] || "").length, ticks = [];
    for (let i = sc.ib; i <= sc.it; i++) ticks.push(i * sc.step);
    grid.setAttribute("d", ticks.filter((v) => Math.abs(v) > sc.step / 2).map((v) => `M0,${Y(v).toFixed(2)}L${W},${Y(v).toFixed(2)}`).join(""));
    for (const e of ax) e.remove();
    ax = ticks.map((v) => {
      const e = document.createElement("span");
      e.className = "ax";
      e.setAttribute("aria-hidden", "true");
      e.textContent = Math.abs(v) < sc.step / 2 ? "0" : `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(dec)}`;
      e.style.top = `${Y(v)}%`;
      box.append(e);
      return e;
    });
    const r = { lo: f(sc.lo), hi: f(sc.hi) };
    wrap.lo = r.lo; wrap.hi = r.hi;
    return r;
  };
  wrap.set = set;
  wrap.range = (reg) => { const sc = scale(reg); return { lo: f(sc.lo), hi: f(sc.hi) }; };
  set(regime);
  return wrap;
}

/* ---------- the three tasks as small moving glyphs ---------- */

function el(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v);
  return e;
}

export function taskGlyph(kind) {
  const svg = el("svg", { viewBox: "0 0 120 56", class: `glyph glyph-${kind}`, "aria-hidden": "true" });
  if (kind === "execution") {
    /* a parent order filled child by child: the bar fills in steps while the price drifts */
    svg.append(el("rect", { x: 4, y: 40, width: 112, height: 6, rx: 3, class: "track" }));
    svg.append(el("rect", { x: 4, y: 40, width: 112, height: 6, rx: 3, class: "fill" }));
    svg.append(el("path", { d: "M4 30 C24 28 34 22 50 21 S80 14 116 10", class: "line" }));
    for (const [x, y] of [[18, 28.5], [38, 23], [58, 19.5], [78, 16], [98, 12.5]]) svg.append(el("circle", { cx: x, cy: y, r: 2.4, class: "dot" }));
  } else if (kind === "mm") {
    /* two quotes around the price, filled on both sides */
    svg.append(el("path", { d: "M4 28 C20 24 30 31 46 27 S78 22 96 27 S110 30 116 28", class: "line" }));
    svg.append(el("path", { d: "M4 17 C20 13 30 20 46 16 S78 11 96 16 S110 19 116 17", class: "quote" }));
    svg.append(el("path", { d: "M4 39 C20 35 30 42 46 38 S78 33 96 38 S110 41 116 39", class: "quote" }));
    for (const [x, y] of [[26, 18], [52, 37.5], [74, 13], [100, 38]]) svg.append(el("circle", { cx: x, cy: y, r: 2.4, class: "dot" }));
  } else if (kind === "profit") {
    /* any style: buys low and sells high along the price, the account stepping up with each round trip */
    svg.append(el("path", { d: "M4 32 C14 28 24 44 36 42 S58 16 72 18 S94 38 104 34 S112 26 116 24", class: "line" }));
    svg.append(el("path", { d: "M4 50 H36 V47 H72 V44 H104 V41 H116", class: "sum" }));
    for (const [x, y] of [[36, 42], [72, 18], [104, 34]]) svg.append(el("circle", { cx: x, cy: y, r: 2.4, class: "dot" }));
  } else {
    /* a position and its hedge: two paths that mirror, their sum nearly flat */
    svg.append(el("path", { d: "M4 28 C18 16 30 12 44 18 S72 36 88 22 S108 12 116 16", class: "line" }));
    svg.append(el("path", { d: "M4 28 C18 40 30 44 44 38 S72 20 88 34 S108 44 116 40", class: "quote" }));
    svg.append(el("path", { d: "M4 28 C30 27 60 29 116 28", class: "sum" }));
  }
  return svg;
}
