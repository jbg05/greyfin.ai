// The simulator as a line schematic: isometric plates stacked over each other, each named on a leader line.
//   "stack": your agent over the reactive crowd, the matching engine and the grader (the front page's opening).
//   "arena": your agent and the other agents over one market (the Arena section and its code page).
// The crowd's dots drift and clear a space under every agent; under yours they turn green. Lines are drawn in SVG so
// they stay sharp at any size; the layout switches to a narrow one under 560px and pauses off screen.
const NS = "http://www.w3.org/2000/svg", FG = "#eef2f3", GREEN = "#6af2b0";

const PLANS = {
  stack: {
    labels: ["Your agent", "Reactive crowd", "Matching engine", "Grader"],
    kinds: ["agent", "crowd", "book", "grade"],
  },
  arena: {
    labels: ["Your agent", "Other agents", "Markets that react"],
    kinds: ["agent", "others", "crowd"],
  },
};

export function mountSchematic(svg, { mode = "stack", plate = "#1f2427" } = {}) {
  const plan = PLANS[mode], n = plan.kinds.length;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (t, a, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  let narrow = null, geo, dots = [], rings = [], feet = [], s = 0, raf = 0, seen = true;

  function build() {
    const w = svg.parentElement.clientWidth;
    const nw = w < 560;
    if (nw === narrow) return;
    narrow = nw;
    const VW = nw ? 440 : 780, gap = nw ? (n === 4 ? 118 : 150) : (n === 4 ? 118 : 160);
    const A = nw ? 158 : 240, B = A * 0.4, CX = nw ? VW - A - 6 : VW - A - 10, top = nw ? 52 : 70;
    const Y = plan.kinds.map((_, i) => top + i * gap), VH = Y[n - 1] + B + 14;
    geo = { A, B, CX, Y, fs: nw ? 15.5 : 19 };
    svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    svg.setAttribute("preserveAspectRatio", "xMaxYMid meet");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", FG); svg.setAttribute("stroke-width", "1.2");
    svg.replaceChildren();
    dots = []; rings = []; feet = [];
    const rh = (cy, a, b) => `M${CX - a} ${cy} L${CX} ${cy - b} L${CX + a} ${cy} L${CX} ${cy + b} Z`;
    const size = (k) => (k === "agent" ? 0.5 : k === "others" ? 0.78 : 1);
    // bottom plate first, so each plate above covers the one below
    for (let i = n - 1; i >= 0; i--) {
      const k = plan.kinds[i], cy = Y[i], a = A * size(k), b = B * size(k);
      if (i < n - 1 && size(plan.kinds[i + 1]) === 1 && size(k) === 1)
        for (const [x, dy] of [[CX - A, 0], [CX + A, 0], [CX, B]])
          el("line", { x1: x, y1: cy + dy, x2: x, y2: Y[i + 1] + dy, "stroke-dasharray": "3 5", opacity: 0.32 });
      el("path", { d: rh(cy, a, b), fill: plate });
      const cp = el("clipPath", { id: `${mode}-c${i}` }); el("path", { d: rh(cy, a, b) }, cp);
      const grp = el("g", { "clip-path": `url(#${mode}-c${i})` });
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
          dots.push({ u, v, ph: Math.random() * 6.28, cy, e: el("circle", { r: nw ? 1.5 : 1.7, fill: FG, stroke: "none", opacity: 0.85 }) });
        }
      }
      if (k === "others") for (const [u, v] of [[-0.5, 0.05], [0.42, -0.22], [0.2, 0.42], [-0.12, -0.45]]) {
        const x = CX + u * a, y = cy + v * b;
        el("circle", { cx: x, cy: y, r: 3.4, fill: FG, stroke: "none" }); el("circle", { cx: x, cy: y, r: 10, opacity: 0.45 });
        feet.push({ u: u * size(k), v: v * size(k), mine: false });
      }
      if (k === "agent") {
        el("circle", { cx: CX, cy, r: 4.5, fill: GREEN, stroke: "none" });
        rings.push(el("circle", { cx: CX, cy, r: 14, stroke: GREEN, opacity: 0.6 }));
        feet.push({ u: 0, v: 0, mine: true });
      }
      el("line", { x1: 0, y1: cy, x2: CX - a - 12, y2: cy, opacity: 0.5 });
      const t = el("text", { x: 0, y: cy - 12, fill: k === "agent" ? GREEN : FG, stroke: "none", "font-family": "Mona Sans, Helvetica Neue, Arial, sans-serif", "font-size": geo.fs, "font-weight": 450 });
      t.textContent = plan.labels[i];
    }
    // orders going down from each agent to the market, as moving dashes
    const crowd = plan.kinds.indexOf("crowd");
    for (const f of feet) {
      const from = Y[f.mine ? 0 : plan.kinds.indexOf("others")];
      el("line", { x1: CX + f.u * A, y1: from + f.v * B, x2: CX + f.u * A, y2: Y[crowd] + f.v * B, stroke: f.mine ? GREEN : FG, "stroke-dasharray": "4 6", opacity: f.mine ? 1 : 0.45, class: "flow" });
    }
    if (!svg.querySelector("style")) { const st = el("style", {}); st.textContent = ".flow{animation:gf-flow 1.2s linear infinite}@keyframes gf-flow{to{stroke-dashoffset:-20}}@media (prefers-reduced-motion:reduce){.flow{animation:none}}"; }
    frame(true);
  }

  function frame(once) {
    s += 1 / 60;
    const { A, B, CX } = geo;
    // where each agent's orders land on the crowd, wandering a little
    const at = feet.map((f, i) => ({ u: f.u + 0.16 * Math.sin(s * 0.45 + i * 1.7), v: f.v + 0.12 * Math.sin(s * 0.33 + i), mine: f.mine }));
    for (const d of dots) {
      let u = d.u + 0.03 * Math.sin(s * 0.6 + d.ph), v = d.v + 0.03 * Math.cos(s * 0.5 + d.ph), hot = false;
      for (const f of at) {
        const du = u - f.u, dv = v - f.v, r = Math.hypot(du, dv) + 1e-6, R = f.mine ? 0.27 : 0.16;
        if (r < R) { u += du / r * (R - r); v += dv / r * (R - r); }
        if (f.mine && r < R + 0.09) hot = true;
      }
      d.e.setAttribute("cx", (CX + u * A).toFixed(1)); d.e.setAttribute("cy", (d.cy + v * B).toFixed(1));
      d.e.setAttribute("fill", hot ? GREEN : FG);
    }
    for (const r of rings) r.setAttribute("r", (14 + 6 * (0.5 + 0.5 * Math.sin(s * 2))).toFixed(2));
    if (!once && !still && seen) raf = requestAnimationFrame(() => frame(false));
  }

  build();
  new ResizeObserver(build).observe(svg.parentElement);
  if (!still) {
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; cancelAnimationFrame(raf); if (seen) frame(false); }).observe(svg);
  }
}
