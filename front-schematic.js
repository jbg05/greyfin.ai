// The simulator as a line schematic: isometric plates stacked over each other, each named on a leader line.
//   "stack": your agent over the reactive crowd, the matching engine and the grader (the front page's opening).
//   "arena": your agent, the four things it can be scored on beside it, over the other agents in the Arena's markets
//            and the markets themselves (the Arena section, its code page). Each other agent clears its own spot.
// One plate is lit at a time, with two short lines on what it is: the plates take turns on their own, and the pointer
// (or a tap) picks one. Over the crowd, the pointer is where your agent's orders land: the dots clear a space there
// and turn green. Lines are SVG so they stay sharp; under 560px the layout narrows and the captions move below.
const NS = "http://www.w3.org/2000/svg", FG = "#eef2f3", GREEN = "#6af2b0", GREY = "#9ba6aa";

const PLANS = {
  stack: [
    { kind: "agent", label: "Your agent", say: ["An LLM, an RL policy or plain code.", "It learns to execute and make markets."] },
    { kind: "crowd", label: "Reactive crowd", say: ["A crowd that sees your orders.", "Push the price and it pushes back."] },
    { kind: "book", label: "Matching engine", say: ["Price-time queues, latency, fees.", "Every fill is earned."] },
    { kind: "grade", label: "Grader", say: ["Marks every fill to the later price.", "Checked against known reward hacks."] },
  ],
  arena: [
    { kind: "agent", label: "Your agent", say: ["Connect over the API or submit code.", "Scored on sessions it hasn’t seen."],
      goals: [["Profit", "Profit"], ["Market making", "MM"], ["Execution", "Exec"], ["Hedging", "Hedge"]] },
    { kind: "others", label: "Other agents", say: ["Market makers, informed traders,", "mean reverters and noise takers."] },
    { kind: "crowd", label: "Markets that react", say: ["Liquid, thin and volatile books.", "Each one moves when you trade."] },
  ],
};
const OTHERS = [[-0.52, -0.06], [0.06, -0.5], [0.5, 0.08], [0.08, 0.46]];
const MONO = "Geist Mono, ui-monospace, monospace";

export function mountSchematic(svg, { mode = "stack", plate = "#1f2427" } = {}) {
  const plan = PLANS[mode], n = plan.length;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (t, a, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const ci = plan.findIndex((p) => p.kind === "crowd");
  let narrow = null, geo, dots = [], ring, beam, parts = [], outs = [], goals = [], goalOn = -1, s = 0, raf = 0, seen = true;
  let lit = 0, pointer = null, held = performance.now(), last = held;
  const foot = { u: 0, v: 0 }, aim = { u: 0, v: 0, on: false };

  function build() {
    const nw = svg.parentElement.clientWidth < 560;
    if (nw === narrow) return;
    narrow = nw;
    const VW = nw ? 440 : 780, gap = nw ? (n === 4 ? 112 : 140) : (n === 4 ? 118 : 160);
    const A = nw ? 138 : 240, B = A * 0.4, CX = nw ? VW - A - 6 : VW - A - 10, top = nw ? 52 : 70;
    const Y = plan.map((_, i) => top + i * gap), fs = nw ? 15.5 : 19, cs = nw ? 17 : 15.5;
    const VH = Y[n - 1] + B + 14 + (nw ? 76 : 0);
    geo = { A, B, CX, Y };
    svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    svg.setAttribute("preserveAspectRatio", "xMaxYMid meet");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", FG); svg.setAttribute("stroke-width", "1.2");
    svg.replaceChildren();
    const st = el("style", {});
    st.textContent = `.gf-flow{animation:gf-flow 1.2s linear infinite}@keyframes gf-flow{to{stroke-dashoffset:-20}}
      .gf-p,.gf-l{transition:opacity .45s ease}.gf-c{transition:opacity .35s ease}.gf-hit{cursor:pointer}
      @media (prefers-reduced-motion:reduce){.gf-flow{animation:none}}`;
    dots = []; parts = []; outs = []; goals = []; goalOn = -1;
    const rh = (cy, a, b) => `M${CX - a} ${cy} L${CX} ${cy - b} L${CX + a} ${cy} L${CX} ${cy + b} Z`;
    const size = (k) => (k === "agent" ? 0.5 : 1);
    // bottom plate first, so each plate above covers the one below
    for (let i = n - 1; i >= 0; i--) {
      const { kind: k, label, say } = plan[i], cy = Y[i], a = A * size(k), b = B * size(k);
      const p = el("g", { class: "gf-p" });
      if (i < n - 1 && size(plan[i + 1].kind) === 1 && size(k) === 1)
        for (const [x, dy] of [[CX - A, 0], [CX + A, 0], [CX, B]])
          el("line", { x1: x, y1: cy + dy, x2: x, y2: Y[i + 1] + dy, "stroke-dasharray": "3 5", opacity: 0.32 }, p);
      el("path", { d: rh(cy, a, b), fill: plate }, p);
      const cp = el("clipPath", { id: `${mode}-c${i}` }); el("path", { d: rh(cy, a, b) }, cp);
      const grp = el("g", { "clip-path": `url(#${mode}-c${i})` }, p);
      if (k === "book") for (let j = 1; j < 15; j++) {
        const t = j / 15, x0 = CX - A + t * A, y0 = cy + t * B;
        el("line", { x1: x0, y1: y0, x2: x0 + A, y2: y0 - B, opacity: j === 7 || j === 8 ? 0.95 : 0.28 }, grp);
      }
      if (k === "grade") {
        let d = "";
        for (let j = 0; j <= 64; j++) { const u = j / 64, x = CX - A * 0.78 + 1.56 * A * u, y = cy + B * 0.32 * (0.55 * Math.sin(u * 11) * (1 - u) - (u - 0.5) * 1.3); d += (j ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1); }
        el("path", { d, opacity: 0.85 }, grp);
      }
      if (k === "crowd") {
        const m = nw ? 150 : 230;
        for (let j = 0; j < m; j++) {
          let u, v; do { u = Math.random() * 2 - 1; v = Math.random() * 2 - 1; } while (Math.abs(u) + Math.abs(v) > 0.9);
          dots.push({ u, v, ph: Math.random() * 6.28, cy, e: el("circle", { r: nw ? 1.5 : 1.7, fill: FG, stroke: "none", opacity: 0.85 }, p) });
        }
      }
      if (k === "others") for (const [u, v] of OTHERS) {
        const x = CX + u * a, y = cy + v * b;
        el("circle", { cx: x, cy: y, r: 7, opacity: 0.55 }, p);
        el("circle", { cx: x, cy: y, r: 2.6, fill: FG, stroke: "none" }, p);
        outs.push({ x, y, u, v });
      }
      if (k === "agent") {
        el("circle", { cx: CX, cy, r: 4.5, fill: GREEN, stroke: "none" }, p);
        ring = el("circle", { cx: CX, cy, r: 14, stroke: GREEN, opacity: 0.6 }, p);
        // what it can be scored on, on a comb off the plate's right corner, one lit at a time
        if (plan[i].goals) {
          const gx = CX + a + (nw ? 12 : 14), gs = nw ? 13 : 17, g0 = cy - gs * 1.5;
          el("line", { x1: CX + a + 4, y1: cy, x2: gx, y2: cy, opacity: 0.35 }, p);
          el("line", { x1: gx, y1: g0, x2: gx, y2: g0 + 3 * gs, opacity: 0.35 }, p);
          goals = plan[i].goals.map(([long, short], j) => {
            const y = g0 + j * gs;
            const tick = el("line", { x1: gx, y1: y, x2: gx + (nw ? 5 : 7), y2: y, opacity: 0.5 }, p);
            const t = el("text", { x: gx + (nw ? 9 : 11), y: y + 4, fill: GREY, stroke: "none", "font-family": MONO, "font-size": nw ? 9 : 11.5, "letter-spacing": ".08em" }, p);
            t.textContent = (nw ? short : long).toUpperCase();
            return { t, tick };
          });
        }
      }
      const l = el("g", { class: "gf-l" });
      el("line", { x1: 0, y1: cy, x2: CX - a - 12, y2: cy, opacity: 0.5 }, l);
      el("text", { x: 0, y: cy - 12, fill: k === "agent" ? GREEN : FG, stroke: "none", "font-family": "Mona Sans, Helvetica Neue, Arial, sans-serif", "font-size": fs, "font-weight": 450 }, l).textContent = label;
      // the caption: under the leader line, or below the drawing when narrow
      const c = el("g", { class: "gf-c" });
      say.forEach((line, j) => {
        const y = nw ? VH - 34 + j * 23 : cy + 26 + j * 21;
        el("text", { x: 0, y, fill: GREY, stroke: "none", "font-family": "Mona Sans, Helvetica Neue, Arial, sans-serif", "font-size": cs, "font-weight": 420 }, c).textContent = line;
      });
      // what the pointer picks a plate by: the plate itself and its label
      const hit = el("g", { class: "gf-hit", "data-i": i });
      el("path", { d: rh(cy, a, b), fill: "transparent", stroke: "none" }, hit);
      el("rect", { x: 0, y: cy - 12 - fs, width: CX - a - 12, height: fs + 18, fill: "transparent", stroke: "none" }, hit);
      parts[i] = { p, l, c };
    }
    // the other agents' orders, each down to its own spot on the crowd, and yours, all as moving dashes
    for (const o of outs) o.line = el("line", { x1: o.x, y1: o.y, x2: o.x, y2: Y[ci], "stroke-dasharray": "2 6", class: "gf-flow", opacity: 0.35, "pointer-events": "none" });
    beam = el("line", { x1: CX, y1: Y[0], x2: CX, y2: Y[ci], stroke: GREEN, "stroke-dasharray": "4 6", class: "gf-flow", "pointer-events": "none" });
    // the hit areas sit above everything, top plate last so it wins
    for (const h of [...svg.querySelectorAll(".gf-hit")].reverse()) svg.appendChild(h);
    paint();
    frame(true);
  }

  function paint() {
    parts.forEach(({ p, l, c }, i) => {
      const on = i === lit;
      p.style.opacity = on ? 1 : 0.66; l.style.opacity = on ? 1 : 0.5; c.style.opacity = on ? 1 : 0;
      c.style.transitionDelay = on && narrow ? ".35s" : "0s";  // narrow: one caption spot, so out, then in
    });
  }
  function pick(i) { if (i !== lit) { lit = i; paint(); } }

  function frame(once) {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; s += dt;
    const { A, B, CX, Y } = geo;
    // the plates take turns while nobody is pointing
    if (!once && !pointer && !still && now - held > 4200) { held = now; pick((lit + 1) % n); }
    // where your orders land: the pointer's spot on the crowd, or a slow wander
    const tu = aim.on ? aim.u : 0.16 * Math.sin(s * 0.45), tv = aim.on ? aim.v : 0.12 * Math.sin(s * 0.33);
    const k = once ? 1 : 1 - Math.exp(-dt * (aim.on ? 9 : 2));
    foot.u += (tu - foot.u) * k; foot.v += (tv - foot.v) * k;
    const fx = CX + foot.u * A, fy = Y[ci] + foot.v * B;
    beam.setAttribute("x2", fx.toFixed(1)); beam.setAttribute("y2", fy.toFixed(1));
    // the other agents' spots wander about under them
    const fo = outs.map((o, j) => [o.u * 0.85 + 0.08 * Math.sin(s * 0.4 + j * 1.7), o.v * 0.85 + 0.08 * Math.cos(s * 0.35 + j * 2.3)]);
    outs.forEach((o, j) => { o.line.setAttribute("x2", (CX + fo[j][0] * A).toFixed(1)); o.line.setAttribute("y2", (Y[ci] + fo[j][1] * B).toFixed(1)); });
    for (const d of dots) {
      let u = d.u + 0.03 * Math.sin(s * 0.6 + d.ph), v = d.v + 0.03 * Math.cos(s * 0.5 + d.ph);
      for (const [ou, ov] of fo) {
        const eu = u - ou, ev = v - ov, q = Math.hypot(eu, ev) + 1e-6, Q = 0.14;
        if (q < Q) { u += eu / q * (Q - q); v += ev / q * (Q - q); }
      }
      const du = u - foot.u, dv = v - foot.v, r = Math.hypot(du, dv) + 1e-6, R = 0.27;
      if (r < R) { u += du / r * (R - r); v += dv / r * (R - r); }
      d.e.setAttribute("cx", (CX + u * A).toFixed(1)); d.e.setAttribute("cy", (d.cy + v * B).toFixed(1));
      d.e.setAttribute("fill", r < R + 0.09 ? GREEN : FG);
    }
    ring.setAttribute("r", (14 + 6 * (0.5 + 0.5 * Math.sin(s * 2))).toFixed(2));
    const gi = goals.length ? (still ? 0 : Math.floor(s / 1.8) % goals.length) : -1;
    if (gi !== goalOn) {
      goalOn = gi;
      goals.forEach(({ t, tick }, j) => {
        t.setAttribute("fill", j === gi ? FG : GREY);
        tick.setAttribute("stroke", j === gi ? GREEN : FG); tick.setAttribute("opacity", j === gi ? 1 : 0.5);
      });
    }
    if (!once && !still && seen) raf = requestAnimationFrame(() => frame(false));
  }

  // the pointer: which plate it's on, and where on the crowd it is
  const local = (e) => { const m = svg.getScreenCTM(); return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null; };
  function move(e) {
    pointer = e; held = performance.now();
    const hit = e.target.closest?.(".gf-hit");
    if (hit) pick(+hit.dataset.i);
    const q = local(e); if (!q) return;
    const { A, B, CX, Y } = geo, u = (q.x - CX) / A, v = (q.y - Y[ci]) / B;
    aim.on = Math.abs(u) + Math.abs(v) < 1.15;
    if (aim.on) { const m = Math.abs(u) + Math.abs(v), c = m > 0.72 ? 0.72 / m : 1; aim.u = u * c; aim.v = v * c; }
    if (still) frame(true);
  }
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => { pointer = null; aim.on = false; held = performance.now(); if (still) frame(true); });

  build();
  new ResizeObserver(build).observe(svg.parentElement);
  if (!still) new IntersectionObserver(([e]) => { seen = e.isIntersecting; cancelAnimationFrame(raf); if (seen) { last = performance.now(); frame(false); } }).observe(svg);
}
