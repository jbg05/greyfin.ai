// The Arena drawn as a trading pit seen from above. Octagonal steps run down to the market in the middle, and the
// other agents stand on them, one kind to a step: market makers nearest the market, then informed traders, mean
// reverters and noise takers. Your agent is the green one, and the pointer is where it stands. Orders travel to the
// middle as dashes. The price there steps when one lands, and yours is answered: the nearest makers step back, an
// informed trader follows it and a mean reverter leans against it. One name is lit at a time, on its own or by the
// pointer, and beside your agent are the four things it can be scored on. It is a drawing of how the Arena is laid out, not a recording of a run. Colours come from the page:
// the ink is currentColor, your agent is --you, quiet text is --ink-2.
const NS = "http://www.w3.org/2000/svg";
const SANS = "Mona Sans, Helvetica Neue, Arial, sans-serif", MONO = "Geist Mono, ui-monospace, monospace";
const T8 = Math.PI / 8, C8 = Math.cos(T8), TAU = Math.PI * 2;
const KINDS = [
  { id: "mm", label: "Market makers", r: 0.34, n: 4 },
  { id: "inf", label: "Informed traders", r: 0.5, n: 5 },
  { id: "rev", label: "Mean reverters", r: 0.66, n: 6 },
  { id: "noise", label: "Noise takers", r: 0.82, n: 9 },
];
const GOALS = ["Profit", "Market making", "Execution", "Hedging"];
const YOU = "Your agent", MARKET = "Markets that react";
const ORDER = ["you", "mm", "inf", "rev", "noise", "market"];
const FLOOR = 0.2;

// how far the octagon of circumradius 1 reaches in direction th (flat sides up, down, left and right)
const reach = (th) => { const d = (((th + T8) % (2 * T8)) + 2 * T8) % (2 * T8) - T8; return C8 / Math.cos(d); };
const oct = (r, th) => { const q = r * reach(th); return [q * Math.cos(th), q * Math.sin(th)]; };

export function mountPit(svg) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (t, a, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  let narrow = null, G, agents = [], rings = {}, labels = {}, goals = [], goalOn = -1, shots = [], pool = [], queue = [];
  let you, youRing, trace, lit = "you", pointer = false, held = performance.now(), last = held, s = 0, raf = 0, seen = true;
  let mid = 0, fair = 0, centre = 0, hist = [], nextTick = 0, nextBg = 0.8, nextYou = 1.2, nextQuote = 1.6;
  const me = { u: 0, v: 0.45 }, aim = { u: 0, v: 0.45, on: false };

  function build() {
    const nw = svg.parentElement.clientWidth < 560;
    if (nw === narrow) return;
    narrow = nw;
    const VW = nw ? 440 : 820, R = nw ? 196 : 236, CX = VW / 2, CY = (nw ? 44 : 78) + R * C8;
    const base = CY + R * C8, VH = base + (nw ? 86 : 84), gate = nw ? 22 : 26;
    G = { VW, VH, R, CX, CY, base, gate };
    svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1.2");
    svg.replaceChildren();
    el("style", {}).textContent = `.pt-you{fill:var(--you,#6af2b0)}.pt-yl{stroke:var(--you,#6af2b0)}.pt-q{fill:var(--ink-2,#9ba6aa)}
      .pt-f{transition:opacity .45s ease}.pt-hit{cursor:pointer}text{stroke:none}`;
    agents = []; rings = {}; labels = {}; goals = []; goalOn = -1; shots = []; pool = []; queue = [];
    const P = (r, th) => { const [x, y] = oct(r * R, th); return [CX + x, CY + y]; };
    const path = (r) => "M" + Array.from({ length: 8 }, (_, k) => P(r, T8 + k * 2 * T8).map((n) => n.toFixed(1)).join(" ")).join("L") + "Z";

    // the wall, open at the bottom where your agent comes in, with a scale around it
    const [bx, by] = P(1, T8 * 3);
    el("path", { d: `M${CX + gate} ${by.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}` + [1, 15, 13, 11, 9, 7].map((k) => "L" + P(1, T8 * k).map((n) => n.toFixed(1)).join(" ")).join("") + `L${(2 * CX - bx).toFixed(1)} ${by.toFixed(1)}L${CX - gate} ${by.toFixed(1)}`, "stroke-width": 1.6 });
    for (const x of [CX - gate, CX + gate]) el("line", { x1: x, y1: base, x2: x, y2: base + (nw ? 20 : 26), "stroke-width": 1.6 });
    for (let k = 0; k < 96; k++) {
      const th = (k / 96) * TAU + TAU / 192, [x0, y0] = P(1.025, th), [x1, y1] = P(k % 4 === 0 ? 1.06 : 1.045, th);
      if (Math.abs(x0 - CX) < gate + 8 && y0 > CY) continue;
      el("line", { x1: x0.toFixed(1), y1: y0.toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1), opacity: k % 4 === 0 ? 0.5 : 0.28 });
    }
    // the aisles down the corners
    for (let k = 0; k < 8; k++) { const a = T8 + k * 2 * T8, [x0, y0] = P(KINDS[0].r, a), [x1, y1] = P(1, a); el("line", { x1: x0.toFixed(1), y1: y0.toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1), opacity: 0.13 }); }
    // the steps, one kind of agent on each
    for (const k of KINDS) rings[k.id] = el("path", { d: path(k.r), class: "pt-f" });
    // the market in the middle: its price as a stepped line
    rings.market = el("path", { d: path(FLOOR), class: "pt-f", "stroke-width": 1.6 });
    el("path", { d: path(FLOOR - 0.012) }, el("clipPath", { id: "pt-floor" }));
    trace = el("path", { "clip-path": "url(#pt-floor)", "stroke-width": 1.5, "stroke-linejoin": "miter" });

    // the agents: a square quotes both sides, a wedge points the way it trades, a diamond leans against, a dot takes
    const glyph = (id, p, z = 1) => {
      if (id === "mm") return el("rect", { x: -4 * z, y: -4 * z, width: 8 * z, height: 8 * z, "stroke-width": 1.3 }, p);
      if (id === "inf") return el("path", { d: `M0 ${-5.4 * z}L${4.7 * z} ${3.6 * z}L${-4.7 * z} ${3.6 * z}Z`, fill: "currentColor", stroke: "none" }, p);
      if (id === "rev") return el("path", { d: `M0 ${-5.4 * z}L${5.4 * z} 0L0 ${5.4 * z}L${-5.4 * z} 0Z`, "stroke-width": 1.3 }, p);
      return el("circle", { r: 2.5 * z, fill: "currentColor", stroke: "none" }, p);
    };
    for (const k of KINDS) {
      const grp = el("g", { class: "pt-f" });
      for (let j = 0; j < k.n; j++) {
        const th = ((j + 0.5 + 0.3 * Math.sin(j * 7.3 + k.r * 40)) / k.n) * TAU + k.r * 3.1;
        const g = el("g", {}, grp);
        agents.push({ kind: k.id, r: k.r, th, off: 0, to: 0, until: 0, flash: 0, ph: j * 2.4 + k.r * 9, g, mark: glyph(k.id, g, nw ? 0.95 : 1.15), x: 0, y: 0 });
      }
      rings[k.id + "-a"] = grp;
    }
    for (let j = 0; j < 9; j++) pool.push(el("line", { "stroke-width": 1.5, "stroke-linecap": "round", opacity: 0, "pointer-events": "none" }));
    youRing = el("circle", { r: 13, class: "pt-yl", opacity: 0.6 });
    you = el("circle", { r: 4.6, class: "pt-you", stroke: "none" });

    // the names. Wide: one at each corner on a leader to its step, the market above and your agent at the gate.
    // Narrow: the lit one alone, on a line above the pit.
    const text = (x, y, str, a = {}, p = svg) => { const t = el("text", { x, y, "font-family": SANS, "font-size": nw ? 16 : 18, "font-weight": 450, fill: "currentColor", ...a }, p); t.textContent = str; return t; };
        if (!nw) {
      // [the label's outer edge, its baseline, the corner of its step the leader runs to]
      const spots = { mm: [0, 62, 5], inf: [VW, 62, 6], rev: [VW, base - 34, 1], noise: [0, base - 34, 2] };
      for (const k of KINDS) {
        const [x, y, corner] = spots[k.id], left = x === 0, w = 168, x0 = left ? 0 : VW - w, ux = left ? w : VW - w;
        const g = el("g", { class: "pt-f" }), [vx, vy] = P(k.r, T8 + corner * 2 * T8);
        glyph(k.id, el("g", { transform: `translate(${x0 + 6} ${y - 6})` }, g));
        text(x0 + 22, y, k.label, {}, g);
        el("path", { d: `M${x} ${y + 12}L${ux} ${y + 12}L${vx.toFixed(1)} ${vy.toFixed(1)}`, opacity: 0.42 }, g);
        el("circle", { cx: vx.toFixed(1), cy: vy.toFixed(1), r: 2.4, fill: "currentColor", stroke: "none" }, g);
        el("rect", { x: x0, y: y - 24, width: w, height: 40, fill: "transparent", stroke: "none", class: "pt-hit", "data-i": k.id }, g);
        labels[k.id] = { g };
      }
      const m = el("g", { class: "pt-f" });
      text(CX, 24, MARKET, { "text-anchor": "middle" }, m);
      el("line", { x1: CX, y1: 38, x2: CX, y2: CY - FLOOR * R * C8, "stroke-dasharray": "2 5", opacity: 0.45 }, m);
      el("rect", { x: CX - 110, y: 0, width: 220, height: 40, fill: "transparent", stroke: "none", class: "pt-hit", "data-i": "market" }, m);
      labels.market = { g: m };
    } else {
      for (const id of ["mm", "inf", "rev", "noise", "market"]) {
        const g = el("g", { class: "pt-f", opacity: 0 }), str = id === "market" ? MARKET : KINDS.find((k) => k.id === id).label;
        const w = str.length * 8.3, mark = id !== "market";
        text(CX - w / 2 + (mark ? 10 : 0), 24, str, {}, g);
        if (mark) glyph(id, el("g", { transform: `translate(${(CX - w / 2 - 6).toFixed(1)} 18)` }, g));
        labels[id] = { g, only: true };
      }
    }
    // your agent, named at the gate, with what it can be scored on beside it, one lit at a time
    const yg = el("g", { class: "pt-f" }), yy = base + (nw ? 58 : 54), yx = nw ? CX - 58 : CX;
    text(yx, yy, YOU, { "text-anchor": "middle", class: "pt-you", fill: null }, yg);
    el("rect", { x: yx - 70, y: yy - 24, width: 140, height: 36, fill: "transparent", stroke: "none", class: "pt-hit", "data-i": "you" }, yg);
    labels.you = { g: yg };
    const gx = yx + (nw ? 62 : 70), gs = nw ? 12.5 : 15, g0 = yy - 5 - gs * 1.5;
    el("line", { x1: gx, y1: g0, x2: gx, y2: g0 + 3 * gs, opacity: 0.35 });
    goals = GOALS.map((name, j) => {
      const y = g0 + j * gs, tick = el("line", { x1: gx, y1: y, x2: gx + 7, y2: y, opacity: 0.5 });
      const t = el("text", { x: gx + 11, y: y + 3.6, class: "pt-q", "font-family": MONO, "font-size": nw ? 9.5 : 10.5, "letter-spacing": ".08em" });
      t.textContent = name.toUpperCase();
      return { t, tick };
    });
    hist = Array.from({ length: 64 }, () => 0); mid = fair = centre = 0;
    paint();
    frame(true);
  }

  function paint() {
    for (const id of ORDER) {
      const on = id === lit, L = labels[id];
      if (rings[id]) rings[id].style.opacity = on ? 1 : id === "market" ? 0.7 : 0.38;
      if (rings[id + "-a"]) rings[id + "-a"].style.opacity = on ? 1 : 0.72;
      if (L) L.g.style.opacity = L.only ? (on ? 1 : 0) : on ? 1 : 0.55;
    }
  }
  function pick(id) { if (id !== lit) { lit = id; paint(); } }

  function fire(from, green, land) {
    const line = pool.find((l) => !l.busy); if (!line) return;
    const th = Math.atan2(from[1] - G.CY, from[0] - G.CX), [ex, ey] = oct(FLOOR * G.R, th);
    line.busy = true; line.setAttribute("class", green ? "pt-yl" : "");
    shots.push({ line, x0: from[0], y0: from[1], x1: G.CX + ex, y1: G.CY + ey, t0: s, dur: 0.34 + 0.0016 * Math.hypot(from[0] - G.CX, from[1] - G.CY), land });
  }
  const near = (kind, n) => agents.filter((a) => a.kind === kind).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, n);
  function yours() {
    const dir = Math.random() < 0.72 ? 1 : -1;
    fire([me.x, me.y], true, () => {
      mid += 2 * dir;
      for (const a of near("mm", 2)) { a.flash = 1; a.to = 0.055; a.until = s + 1.3; }
      queue.push({ at: s + 0.2, fn: () => { const [a] = near("inf", 1); a.flash = 1; fire([a.x, a.y], false, () => { mid += dir; }); } });
      queue.push({ at: s + 0.56, fn: () => { const [a] = near("rev", 1); a.flash = 1; fire([a.x, a.y], false, () => { mid -= dir; }); } });
    });
  }

  function frame(once) {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; s += dt;
    const { R, CX, CY } = G;
    if (!once && !pointer && !still && now - held > 4200) { held = now; pick(ORDER[(ORDER.indexOf(lit) + 1) % ORDER.length]); }
    // where your agent stands: the pointer's spot in the pit, or a slow walk across the lower steps
    const tu = aim.on ? aim.u : 0.44 * Math.sin(s * 0.21), tv = aim.on ? aim.v : 0.4 + 0.2 * Math.sin(s * 0.34 + 1);
    const k = once ? 1 : 1 - Math.exp(-dt * (aim.on ? 9 : 2));
    me.u += (tu - me.u) * k; me.v += (tv - me.v) * k;
    me.x = CX + me.u * R; me.y = CY + me.v * R;
    you.setAttribute("cx", me.x.toFixed(1)); you.setAttribute("cy", me.y.toFixed(1));
    youRing.setAttribute("cx", me.x.toFixed(1)); youRing.setAttribute("cy", me.y.toFixed(1));
    youRing.setAttribute("r", (13 + 5 * (0.5 + 0.5 * Math.sin(s * 2))).toFixed(2));
    // the agents on their steps: each gives way where yours stands, and a maker yours just hit steps back
    for (const a of agents) {
      const th = a.th + 0.025 * Math.sin(s * 0.5 + a.ph), [bx, by] = oct(a.r * R, th);
      const d = Math.hypot(CX + bx - me.x, CY + by - me.y) / R;
      let to = s < a.until ? a.to : 0;
      if (d < 0.15) to += (0.15 - d) * 0.55 * (Math.hypot(bx, by) / R >= Math.hypot(me.u, me.v) ? 1 : -1);
      a.off += (Math.max(-0.05, to) - a.off) * (once ? 1 : 1 - Math.exp(-dt * 7));
      const [x, y] = oct((a.r + a.off) * R, th);
      a.x = CX + x; a.y = CY + y; a.flash = Math.max(0, a.flash - dt * 2.2);
      a.g.setAttribute("transform", `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)})` + (a.kind === "inf" ? ` rotate(${(Math.atan2(-y, -x) * 180 / Math.PI + 90).toFixed(0)})` : ""));
      if (a.kind === "mm" || a.kind === "rev") a.mark.setAttribute("fill", a.flash > 0.05 ? "currentColor" : "none");
    }
    if (!once && !still) {
      for (let i = queue.length - 1; i >= 0; i--) if (s >= queue[i].at) queue.splice(i, 1)[0].fn();
      if (s >= nextYou) { nextYou = s + 2.5; yours(); }
      if (s >= nextBg) {
        nextBg = s + 0.55 + Math.random() * 0.6;
        const kind = Math.random() < 0.6 ? "noise" : Math.random() < 0.5 ? "inf" : "rev", c = agents.filter((a) => a.kind === kind), a = c[Math.floor(Math.random() * c.length)];
        a.flash = 1; fire([a.x, a.y], false, () => { mid += Math.random() < 0.5 ? 1 : -1; });
      }
      // the makers quote the price back toward where it was heading
      if (s >= nextQuote) {
        nextQuote = s + 0.9;
        if (Math.random() < 0.3) fair += Math.random() < 0.5 ? 1 : -1;
        if (mid !== fair) { mid += Math.sign(fair - mid); const c = agents.filter((a) => a.kind === "mm"); c[Math.floor(Math.random() * c.length)].flash = 1; }
        if (Math.abs(fair - mid) > 5) fair = mid;
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const sh = shots[i], p = (s - sh.t0) / sh.dur, e = Math.min(1, p) ** 1.6, b = Math.max(0, Math.min(1, p - 0.2)) ** 1.6;
        sh.line.setAttribute("x1", (sh.x0 + (sh.x1 - sh.x0) * e).toFixed(1)); sh.line.setAttribute("y1", (sh.y0 + (sh.y1 - sh.y0) * e).toFixed(1));
        sh.line.setAttribute("x2", (sh.x0 + (sh.x1 - sh.x0) * b).toFixed(1)); sh.line.setAttribute("y2", (sh.y0 + (sh.y1 - sh.y0) * b).toFixed(1));
        sh.line.setAttribute("opacity", p >= 1.2 ? 0 : 0.95);
        if (p >= 1 && sh.land) { sh.land(); sh.land = null; }
        if (p >= 1.2) { sh.line.busy = false; shots.splice(i, 1); }
      }
      if (s >= nextTick) { nextTick = s + 0.075; hist.push(mid); hist.shift(); }
    } else if (once && !hist.some(Boolean)) {
      // at rest (and with reduced motion): a price that has moved, so the middle is not a flat line
      hist = hist.map((_, i) => (i < 14 ? 0 : i < 26 ? 2 : i < 34 ? 3 : i < 47 ? 2 : i < 55 ? 4 : 3)); mid = hist.at(-1);
    }
    centre += ((hist[0] + mid) / 2 - centre) * (once ? 1 : 1 - Math.exp(-dt * 1.5));
    const fw = FLOOR * R * 0.9, step = (2 * fw) / hist.length, py = narrow ? 3.2 : 3.6;
    let d = "";
    hist.forEach((v, i) => { const x = CX - fw + i * step, y = CY - (v - centre) * py; d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1) + "L" + (x + step).toFixed(1) + " " + y.toFixed(1); });
    trace.setAttribute("d", d);
    const gi = still ? 0 : Math.floor(s / 1.8) % goals.length;
    if (gi !== goalOn) {
      goalOn = gi;
      goals.forEach(({ t, tick }, j) => {
        if (j === gi) { t.removeAttribute("class"); t.setAttribute("fill", "currentColor"); } else { t.setAttribute("class", "pt-q"); t.removeAttribute("fill"); }
        tick.setAttribute("class", j === gi ? "pt-yl" : ""); tick.setAttribute("opacity", j === gi ? 1 : 0.5);
      });
    }
    if (!once && !still && seen) raf = requestAnimationFrame(() => frame(false));
  }

  // the pointer: where your agent stands, and which step (or name) it is over
  const local = (e) => { const m = svg.getScreenCTM(); return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null; };
  function move(e) {
    pointer = true; held = performance.now();
    const hit = e.target.closest?.(".pt-hit");
    const q = local(e); if (!q) return;
    const u = (q.x - G.CX) / G.R, v = (q.y - G.CY) / G.R, rho = Math.hypot(u, v) / reach(Math.atan2(v, u));
    aim.on = rho < 1.08;
    if (aim.on) { const c = rho > 0.9 ? 0.9 / rho : 1; aim.u = u * c; aim.v = v * c; }
    if (hit) pick(hit.dataset.i);
    else if (rho < 1.02) pick(rho < 0.27 ? "market" : KINDS.reduce((b, k) => (Math.abs(k.r - rho) < Math.abs(b.r - rho) ? k : b)).id);
    if (e.type === "pointerdown" && aim.on && !still) { me.u = aim.u; me.v = aim.v; me.x = G.CX + me.u * G.R; me.y = G.CY + me.v * G.R; nextYou = s + 2.5; yours(); }
    if (still) frame(true);
  }
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => { pointer = false; aim.on = false; held = performance.now(); if (still) frame(true); });

  build();
  new ResizeObserver(build).observe(svg.parentElement);
  if (!still) new IntersectionObserver(([e]) => { seen = e.isIntersecting; cancelAnimationFrame(raf); if (seen) { last = performance.now(); frame(false); } }).observe(svg);
}
