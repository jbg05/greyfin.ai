// The simulator as a stack of four plates, in the page's ink: your agent over the crowd, the matching engine and the
// grader. Hairlines on the ground colour, each plate hiding what is under it; the only green is your agent, the line
// of its orders and the point where they land on the crowd. On a wide screen the stack is the screen's picture: it
// stands beside the large line, as tall as the screen, and each name from the page's list (.parts) is a callout that
// ends on a short leader at its plate's left corner. On a narrow one the drawing takes the width and the list follows.
// What is on the plates is illustration, not data: a scatter of traders, a ladder of prices with the orders resting
// at each, markout curves on their axes. One thing moves: where the orders land wanders, the traders there stand
// back, and the pointer (or a tap) says where. Still under reduced motion, paused off screen.
const NS = "http://www.w3.org/2000/svg", GREEN = "var(--agent, #6af2b0)", GROUND = "var(--black, #070707)";
// a plate's height over its width; how far (in plate heights) the agent floats over the crowd, and plate under plate
const K = 0.325, LIFT = 1.55, GAP = 1.2, SPAN = 0.5 + LIFT + 2 * GAP + 1;

export function mountSchematic(box) {
  const svg = box.querySelector("svg"), items = [...box.querySelectorAll(".parts li")], band = box.parentNode, head = band.querySelector(".line");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (t, a, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  // the same scatter and the same queues every time, so the drawing at rest never changes
  let seed = 11;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  // the crowd stands evenly over its plate (each trader the one of a few tries furthest from those already there),
  // so the one clearing in it is the one your orders make
  const crowd = [];
  while (crowd.length < 480) {
    let best = null, far = -1;
    for (let c = 0; c < 8; c++) {
      const u = rnd() * 2 - 1, v = rnd() * 2 - 1; if (Math.abs(u) + Math.abs(v) > 0.9) continue;
      let near = Infinity; for (const o of crowd) near = Math.min(near, (o.u - u) ** 2 + (o.v - v) ** 2);
      if (near > far) { far = near; best = { u, v }; }
    }
    if (best) crowd.push(best);
  }
  // the book: seven prices each side of the spread, thin queues at the best prices and deeper ones behind
  const book = [];
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {
    const orders = [], reach = -0.84 + Math.min(1.66, 0.34 + k * 0.2 + rnd() * 0.3);
    for (let p = -0.84; p < reach;) { const l = 0.04 + rnd() * 0.1; orders.push([p, Math.min(reach, p + l)]); p += l + 0.03; }
    book.push({ q: s * (0.11 + k * 0.125), best: k === 0, orders });
  }
  // markouts: the price after a fill, less the fill's price. The one being read, one that drifts, one picked off
  const marks = [
    (t) => 0.5 * (1 - Math.exp(-2.4 * t)) + 0.05 * Math.sin(7 * t) * Math.exp(-1.5 * t),
    (t) => 0.2 * (1 - Math.exp(-1.6 * t)) - 0.04 * Math.sin(5 * t) * Math.exp(-t),
    (t) => -0.2 * (1 - Math.exp(-3 * t)) + 0.03 * Math.sin(6 * t + 1) * Math.exp(-1.2 * t),
  ];
  const HOME = { u: 0.08, v: 0.02 };
  let W = 0, H = 0, G = null, dots = [], beam, land, raf = 0, last = 0, seen = false, s = 0;
  const foot = { ...HOME }, aim = { u: 0, v: 0, on: false, until: 0 };
  const rng = document.createRange(), ink = (e) => (rng.selectNodeContents(e), rng.getBoundingClientRect());

  function build() {
    let r = box.getBoundingClientRect();
    const w = Math.round(r.width), wide = w >= 900;
    if (w < 240) return;
    if (w !== W) {   // a new width starts from the page's own height
      box.style.minHeight = ""; box.classList.toggle("wide", wide); band.classList.toggle("beside", wide); svg.style.height = wide ? "" : "0px";
      for (const li of items) li.style.cssText = "";
      r = box.getBoundingClientRect();
    }
    const h = Math.round(r.height);
    if (w === W && (!wide || h === H)) return;
    W = w; H = h;
    let A, B, CX, T, vh, gap = GAP, tops = null, xr = 0, xr0 = 0, lw = 0, nameH = 0;
    if (!wide) {
      // the drawing alone, as wide as the screen; the list follows it
      A = Math.min(w / 2 - 1, 400); B = A * K; CX = w / 2; T = w < 620 ? 4 : 6;
    } else {
      // as large as the screen's height allows, with room kept at the left for the callouts and their leaders
      const lead = Math.max(110, Math.min(200, w * 0.125));
      B = Math.min((h - 10) / SPAN, (w - 230 - lead) / 2 * K, 640 * K); A = B / K;
      gap = Math.min(1.6, GAP + Math.max(0, (h - 10) / B - SPAN) / 2);   // where the width set the size, the plates stand further apart
      T = Math.max(4, Math.min(8, Math.round(B * 0.06)));
      CX = Math.round(w - A - 1);
      xr = Math.round(CX - A - lead); lw = Math.round(Math.min(xr, 24 * parseFloat(getComputedStyle(items[0].querySelector("span")).fontSize)));
      xr0 = Math.round(CX - A / 2 - lead);   // your agent's plate is the small one: its callout stands as far from it as the others from theirs
      items.forEach((li, i) => { li.style.left = (i ? xr : xr0) - lw + "px"; li.style.width = lw + "px"; });
    }
    const Y = [B / 2 + 1]; Y[1] = Y[0] + LIFT * B; Y[2] = Y[1] + gap * B; Y[3] = Y[2] + gap * B;
    for (let i = 0; i < 4; i++) Y[i] = Math.round(Y[i]);
    const total = Math.ceil(Y[3] + B + T + 2);
    if (!wide) { vh = total; svg.style.height = vh + "px"; }
    else {
      // a callout's name sits at the height of its plate's left corner. While the large line is in the way of your
      // agent's, that one sits under the line, over the crowd's, and its leader climbs to the plate
      nameH = items[0].querySelector("b").offsetHeight;
      const tall = items.map((li) => li.offsetHeight), hd = head ? ink(head) : null;
      tops = Y.map((y) => y - nameH / 2);
      const under = hd && hd.right + 20 > ink(items[0]).left ? hd.bottom - r.top + 14 : 0, over = tops[1] - 14 - tall[0];
      tops[0] = !under ? Math.min(tops[0], over) : over >= under ? (under + over) / 2 : Math.max(under - 6, over);
      // and it keeps clear of the crowd's plate, whose edge rises to its right
      const edge = CX - A + (Y[1] - tops[0] - tall[0]) / K - 40;
      if (xr0 > edge) { xr0 = Math.round(Math.max(xr, edge)); items[0].style.left = xr0 - lw + "px"; }
      for (let i = 1; i < 4; i++) tops[i] = Math.max(tops[i], tops[i - 1] + tall[i - 1] + 12);
      const need = Math.max(total, Math.ceil(tops[3] + tall[3] + 2));
      if (need > h + 2) { box.style.minHeight = need + "px"; H = need; }   // the words need more than the page gave
      vh = Math.max(h, need);
      items.forEach((li, i) => { li.style.top = Math.round(tops[i]) + "px"; });
    }
    G = { A, B, CX, Y };
    svg.setAttribute("viewBox", `0 0 ${w} ${vh}`); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1");
    svg.replaceChildren(); dots = [];
    const rh = (cy, a, b) => `M${CX - a} ${cy}L${CX} ${cy - b}L${CX + a} ${cy}L${CX} ${cy + b}Z`;
    // a point of a plate: p runs from its left corner to its far corner, q from its left corner to its near one
    const at = (cy, p, q) => `${(CX + (p + q) * A / 2).toFixed(1)} ${(cy + (q - p) * B / 2).toFixed(1)}`;
    const seg = (cy, p0, q0, p1, q1) => `M${at(cy, p0, q0)}L${at(cy, p1, q1)}`;
    for (let i = 3; i >= 0; i--) {
      const cy = Y[i], a = i ? A : A / 2, b = i ? B : B / 2;
      if (i > 0 && i < 3) for (const x of [CX - A, CX + A])   // the stack's two outer edges, plate to plate
        el("line", { x1: Math.round(x) + 0.5, y1: cy + T, x2: Math.round(x) + 0.5, y2: Y[i + 1], "stroke-dasharray": "2 4", opacity: 0.45, "shape-rendering": "crispEdges" });
      // a plate has a thickness: its two near sides, then its face
      el("path", { d: `M${CX - a} ${cy}v${T}L${CX} ${cy + b + T}L${CX + a} ${cy + T}v${-T}L${CX} ${cy + b}Z`, fill: GROUND, "stroke-opacity": 0.6 });
      el("path", { d: `M${CX} ${cy + b}v${T}`, "stroke-opacity": 0.6 });
      el("path", { d: rh(cy, a, b), fill: GROUND });
      if (i === 3) {
        // the grader: time runs along the fill's price, the markout across it. One curve is read off at four horizons
        const P0 = -0.78, P1 = 0.84, Q0 = 0.44, P = (t) => P0 + (P1 - P0) * t;
        let d = seg(cy, P0, Q0, P1, Q0) + seg(cy, P0, Q0 + 0.3, P0, Q0 - 0.62);
        for (const v of [-0.2, 0.2, 0.4, 0.6]) d += seg(cy, P0, Q0 - v, P0 - 0.035, Q0 - v);
        el("path", { d, opacity: 0.42 });
        marks.forEach((m, j) => {
          let c = "";
          for (let n = 0; n <= 60; n++) { const t = n / 60; c += (n ? "L" : "M") + at(cy, P(t), Q0 - m(t)); }
          el("path", { d: c, ...(j ? { opacity: 0.42 } : { "stroke-width": 1.5 }) });
        });
        for (const t of [0.12, 0.3, 0.58, 1]) {
          el("path", { d: seg(cy, P(t), Q0 + 0.045, P(t), Q0 - marks[0](t)), opacity: 0.42 });
          const [x, y] = at(cy, P(t), Q0 - marks[0](t)).split(" ");
          el("circle", { cx: x, cy: y, r: wide ? 2.2 : 1.8, fill: "currentColor", stroke: "none" });
        }
        const [fx, fy] = at(cy, P0, Q0).split(" ");
        el("circle", { cx: fx, cy: fy, r: wide ? 3 : 2.4, fill: "currentColor", stroke: "none" });
      }
      if (i === 2) {
        // the engine: a ladder of prices either side of the spread, and at each price its orders in the order they
        // came, first in at the left. The two best prices are the bright ones
        let d = seg(cy, -0.92, -0.9, -0.92, 0.9);
        for (const lv of book) d += seg(cy, -0.965, lv.q, -0.92, lv.q);
        el("path", { d, opacity: 0.42 });
        el("path", { d: seg(cy, -0.92, 0, 0.92, 0), "stroke-dasharray": "1.5 4", opacity: 0.4 });
        for (const lv of book) {
          el("path", { d: seg(cy, -0.92, lv.q, 0.92, lv.q), opacity: lv.best ? 0.3 : 0.17 });
          el("path", { d: lv.orders.map(([p0, p1]) => seg(cy, p0, lv.q, p1, lv.q)).join(""), "stroke-width": wide ? 2.4 : 1.6, opacity: lv.best ? 1 : 0.6 });
        }
      }
      if (i === 1) for (const c of crowd.slice(0, wide ? 480 : 260))
        dots.push({ ...c, e: el("circle", { r: wide ? 1.6 : 1.25, fill: "currentColor", stroke: "none", opacity: 0.9 }) });
      if (i === 0) el("circle", { cx: CX, cy, r: wide ? 5 : 4, fill: GREEN, stroke: "none" });
      if (tops) {
        // the leader: from the end of the name to the plate's left corner, level when the two are at one height
        const yn = Math.round(tops[i] + nameH / 2), lift = Math.abs(yn - cy), x0 = (i ? xr : xr0) + 12, x1 = CX - a - 7;
        const x2 = Math.min(x1 - 12, Math.max(x0 + 24, x1 - lift / 0.577));
        el("path", { d: lift < 4 ? `M${x0} ${cy + 0.5}H${x1}` : `M${x0} ${yn + 0.5}H${x2}L${x1} ${cy + (i ? 0 : 3)}`, opacity: 0.42 });
      }
    }
    // your orders: from your agent down to where they land on the crowd
    beam = el("line", { x1: CX, y1: Y[0], stroke: GREEN });
    land = el("circle", { r: wide ? 3 : 2.4, fill: GREEN, stroke: "none" });
    place();
  }

  // the traders within reach of where the orders land stand back from it
  function place() {
    const { A, B, CX, Y } = G, fx = CX + foot.u * A, fy = Y[1] + foot.v * B, R = 0.3;
    beam.setAttribute("x2", fx.toFixed(1)); beam.setAttribute("y2", fy.toFixed(1));
    land.setAttribute("cx", fx.toFixed(1)); land.setAttribute("cy", fy.toFixed(1));
    for (const d of dots) {
      let u = d.u, v = d.v;
      const du = u - foot.u, dv = v - foot.v, r = Math.hypot(du, dv) + 1e-6;
      if (r < R) { const to = R * (0.7 + 0.3 * r / R); u = foot.u + du / r * to; v = foot.v + dv / r * to; }
      d.e.setAttribute("cx", (CX + u * A).toFixed(1)); d.e.setAttribute("cy", (Y[1] + v * B).toFixed(1));
    }
  }
  function frame(now) {
    raf = 0;
    if (!G || !seen) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; s += dt;
    if (aim.on && now > aim.until) aim.on = false;
    const tu = aim.on ? aim.u : HOME.u + 0.26 * Math.sin(s * 0.41), tv = aim.on ? aim.v : HOME.v + 0.18 * Math.sin(s * 0.29);
    const k = 1 - Math.exp(-dt * (aim.on ? 9 : 2.2));
    foot.u += (tu - foot.u) * k; foot.v += (tv - foot.v) * k;
    place();
    raf = requestAnimationFrame(frame);
  }
  function point(e) {
    if (!G) return;
    const r = svg.getBoundingClientRect(), u = (e.clientX - r.left - G.CX) / G.A, v = (e.clientY - r.top - G.Y[1]) / G.B, m = Math.abs(u) + Math.abs(v);
    aim.on = m < 1.15; if (!aim.on) return;
    const c = m > 0.7 ? 0.7 / m : 1;
    aim.u = u * c; aim.v = v * c; aim.until = e.pointerType === "mouse" ? Infinity : performance.now() + 2600;   // a tap is held a moment
  }

  build();
  new ResizeObserver(build).observe(box);
  document.fonts?.ready.then(() => { W = 0; build(); });   // the names are measured in their own face
  if (still) return;
  box.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") point(e); });
  box.addEventListener("pointerdown", point);
  box.addEventListener("pointerleave", () => { aim.on = false; });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) { last = 0; raf = requestAnimationFrame(frame); } }).observe(svg);
}
