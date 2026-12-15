// The drawing on the Arena's code page: the gate. It is the outer wall of an amphitheatre in elevation, drawn from
// the Arena of Nimes (133.38 x 101.40 m and 21 m high, two storeys of sixty arches under a plain attic) and reduced
// to geometry: the wall, its openings, and the thickness of the wall where an opening turns away from you. The wall
// is curved and the view is square on, so the bays are equal along the wall and close up towards its two ends.
// The wall is cut from the name's own measure: its pier is a fixed part of a stem of ARENA (--pier in app.css sets
// the band's height from it, and this file reads the scale off the band). It is wider than the window, which crops
// its two ends, and the bays closing up towards the edges are what says the building is round.
// In the middle gate stands one green point, your agent, on the ground in the gateway. Under the pointer or a
// finger the arena turns until that gate stands there, across every gate that is whole in the window and still
// wide enough to hold the point; a finger lifted, it turns back. It is an illustration of a place: no numbers, no
// names, nothing recorded. The outer sizes are the building's; the height of a storey, the size of an arch and the
// thickness of the wall are estimates. With reduced motion it is the still drawing. app.js loads this file and
// says nothing if it fails: the band under the name is then empty.
const NS = "http://www.w3.org/2000/svg";
const LONG = 133.38, SHORT = 101.4, BAYS = 60;          // metres, and the arches in a storey
const PIERS = 54.45;                                    // the long axis in piers: ARENA's width in half stems
const PIER = LONG / PIERS;                              // 2.45 m
const STOREY = 3.7 * PIER, CROWN = 2.95 * PIER, SILL = 0.45 * PIER, TALL = 8.6 * PIER, THICK = PIER;
const LEVELS = [[0, CROWN], [STOREY + SILL, STOREY + CROWN]];   // each arcade: the foot of its openings, their crown
// the wall in plan is an ellipse; ARC is the length along it from the middle of the front, so sixty bays are equal
// on the wall and not on the page
const A = LONG / 2, B = SHORT / 2, NT = 1440, ARC = new Float64Array(NT + 1);
for (let i = 1; i <= NT; i++) {
  const a = Math.PI * (i - 1) / NT, b = Math.PI * i / NT;
  ARC[i] = ARC[i - 1] + Math.hypot(A * (Math.sin(b) - Math.sin(a)), B * (Math.cos(b) - Math.cos(a)));
}
const AROUND = 2 * ARC[NT], BAY = AROUND / BAYS, HALF = (BAY - PIER) / 2, EDGE = AROUND / 4;
const angle = (s) => {   // where on the ellipse a length s along the wall falls
  const a = Math.min(Math.abs(s), AROUND / 2); let lo = 0, hi = NT;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ARC[m] <= a) lo = m; else hi = m; }
  const t = (lo + (a - ARC[lo]) / (ARC[hi] - ARC[lo])) * Math.PI / NT;
  return s < 0 ? -t : t;
};
const along = (t) => {   // and back
  const f = Math.min(Math.abs(t), Math.PI) * NT / Math.PI, i = Math.min(NT - 1, Math.floor(f)), s = ARC[i] + (ARC[i + 1] - ARC[i]) * (f - i);
  return t < 0 ? -s : s;
};
const path = (pts) => "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L") + "Z";

// a polygon cut down to the inside of a convex one (Sutherland-Hodgman)
function clip(subject, convex) {
  let area = 0;
  for (let i = 0; i < convex.length; i++) { const a = convex[i], b = convex[(i + 1) % convex.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1;
  let out = subject;
  for (let i = 0; i < convex.length && out.length; i++) {
    const a = convex[i], b = convex[(i + 1) % convex.length], ex = b[0] - a[0], ey = b[1] - a[1];
    if (Math.abs(ex) + Math.abs(ey) < 1e-6) continue;
    const side = (p) => sg * (ex * (p[1] - a[1]) - ey * (p[0] - a[0]));
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], dp = side(p), dq = side(q);
      if (dp >= 0) out.push(p);
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  return out;
}

export function mountPit(svg) {
  const pic = svg.parentElement, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (t, a, into = svg) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); return into.appendChild(e); };
  const lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const span = (pts) => { let a = 1e9, b = -1e9; for (const p of pts) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); } return [a, b]; };   // leftmost and rightmost x
  let W = 0, H = 0, G = null, raf = 0, last = 0, seen = true, home = 0;

  // a point of the wall on the page: s metres along it from the middle of the front, z metres up, and (for the far
  // side of an opening) so many metres into the wall's thickness
  const at = (s, z, deep) => {
    const t = angle(lim(s, -EDGE, EDGE));
    let x = A * Math.sin(t);
    if (deep) { const nx = B * Math.sin(t), ny = A * Math.cos(t); x -= deep * nx / Math.hypot(nx, ny); }
    return [G.cx + G.k * x, G.y0 - G.k * z];
  };
  // an opening: upright jambs and a true semicircle, laid on the curved wall
  const arch = (sc, foot, crown, deep) => {
    const spring = crown - HALF, n = 18, pts = [at(sc - HALF, foot, deep), at(sc - HALF, spring, deep)];
    for (let i = 1; i < n; i++) { const a = Math.PI * (1 - i / n); pts.push(at(sc + HALF * Math.cos(a), spring + HALF * Math.sin(a), deep)); }
    pts.push(at(sc + HALF, spring, deep), at(sc + HALF, foot, deep));
    return pts;
  };

  function build() {
    const box = pic.getBoundingClientRect(), w = Math.round(box.width), h = Math.round(box.height);
    if ((w === W && h === H) || w < 40 || h < 40) return;
    W = w; H = h; cancelAnimationFrame(raf); raf = 0;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.replaceChildren();
    // the wall stands on the band's lower edge and is as high as the band, which crops its two ends. A band lower
    // than a wall of its own width keeps that width and hides the top of the attic instead
    const full = (w / LONG) * TALL;
    const k = h >= 0.8 * full ? Math.max(w / LONG, h / TALL) : h / TALL;
    const top = Math.max(0, Math.round(h - k * TALL)), x0 = (w / 2 - k * A).toFixed(1), x1 = (w / 2 + k * A).toFixed(1);
    el("path", { d: `M${x0} ${top}H${x1}V${h + 3}H${x0}Z`, fill: "currentColor" });
    const r = Math.max(4, 0.7 * HALF * k);
    // the gate can go as far as it stays whole in the window and, turned away, is still wider than the point:
    // 0.78 of the way to the wall's end an opening shows 0.73 of its width, and the point is 0.7 of one
    G = { w, k, cx: w / 2, y0: h, reach: Math.max(0, Math.min(w / 2 - k * BAY / 2, 0.78 * k * A)), turn: 0, to: 0,
      jamb: el("path", { fill: "var(--shade, #7b715b)" }), hole: el("path", { fill: "var(--page, #0b0a08)" }),
      you: el("circle", { cy: (h - r).toFixed(1), r: r.toFixed(1), fill: "var(--you, #6af2b0)" }) };
    place();
  }
  // every opening that faces the page: its outline on the face of the wall in the shade tone, then what shows
  // through it, which is the same outline on the wall's inner face cut down to the outer one. The openings at the
  // foot run a little past it, so no line of wall is left under them. The point stands in the middle of its gate
  function place() {
    const { k, w, turn } = G;
    let jamb = "", hole = "";
    for (let i = Math.ceil((-EDGE - HALF - turn) / BAY); i * BAY + turn - HALF < EDGE; i++) {
      const sc = i * BAY + turn, x = at(sc, 0)[0];
      if (x < -k * BAY || x > w + k * BAY) continue;
      for (const [sill, crown] of LEVELS) {
        const foot = sill || -3 / k, front = arch(sc, foot, crown, 0), through = clip(arch(sc, foot, crown, THICK), front);
        jamb += path(front);
        const [l, r] = through.length > 2 ? span(through) : [0, 0];
        if (r - l > 0.2 * HALF * k) hole += path(through);   // a slit under a tenth of an opening is left shut
        if (!i && !sill) { const [a, b] = span(front); G.you.setAttribute("cx", ((a + b) / 2).toFixed(1)); }
      }
    }
    G.jamb.setAttribute("d", jamb); G.hole.setAttribute("d", hole);
  }
  function frame(now) {
    raf = 0;
    if (!G || !seen) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    G.turn += (G.to - G.turn) * (1 - Math.exp(-dt * 4.2));
    const moving = Math.abs(G.to - G.turn) > 0.004;
    if (!moving) G.turn = G.to;
    place();
    if (moving) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && seen) { last = 0; raf = requestAnimationFrame(frame); } };
  // turn the arena until the gate stands x from the middle of the band
  const go = (x) => {
    if (!G) return;
    G.to = along(Math.asin(lim(x, -G.reach, G.reach) / (G.k * A)));
    wake();
  };
  function point(e) {
    const m = G && svg.getScreenCTM(); if (!m) return;
    const x = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()).x;
    clearTimeout(home);
    if (e.pointerType !== "mouse") home = setTimeout(go, 2600, 0);   // a finger has no leaving: the arena turns back
    go(x - G.cx);
  }

  build();
  new ResizeObserver(build).observe(pic);
  if (still) return;
  svg.addEventListener("pointermove", point);
  svg.addEventListener("pointerdown", point);
  svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") go(0); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(svg);   // off screen nothing runs
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
}
