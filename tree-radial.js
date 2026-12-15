/* The tree of chess, three plies deep, with every line of play drawn: one root, 20 first moves, 400 replies, 8,902
   third moves (perft-data.js). The root sends a line to each first move, each first move a line to each of its 20
   replies, and each reply carries a tuft with one hair for each third move. A hair is longer where more moves answer
   it. The opening of Deep Blue v. Kasparov 1997, game six (1.e4 c6 2.d4) is the one bright path.

   Data: the counts, the order (board order, file a to h, clockwise) and the hair lengths. Layout: where a reply sits
   inside its first move's wedge, worked out once by perft.py (a wider wedge for a first move with more third moves
   under it, replies packed so tufts do not touch) and read from the data's disc entry.

   It grows once by depth when it comes on screen (root, 20, 400, 8,902), is whole from the start under reduced
   motion, and lights the lines under a first move when that move's wedge is pointed at or touched. */
import T from "./perft-data.js";
import { fit, once, ease } from "./lines.js";

const N2 = 400, LEAVES = T.totals[3], TAU = 2 * Math.PI, D = T.disc;
const n3 = new Uint8Array(N2), start = new Uint16Array(N2 + 1), f4 = new Uint8Array(LEAVES), under = new Uint16Array(20);
for (let i = 0, l = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
  const q = i * 20 + j, s = T.fourth[i][j];
  n3[q] = T.thirds[i][j]; under[i] += n3[q]; start[q] = l;
  for (let k = 0; k < s.length; k++) f4[l++] = s.charCodeAt(k) - 48;
  start[q + 1] = l;
}
const [G1, G2, G3] = T.game.path, GQ = G1 * 20 + G2, GL = start[GQ] + G3;
/* what one drawing holds, for anyone checking: 20 + 400 + 8,902 lines and the root */
export const drawn = { root: 1, first: 20, replies: N2, thirds: LEAVES };

export function mountTree(cv, opts = {}) {
  /* turn: the angle the game's first move points along (0 is east). ring: the weight of a hairline circle round the
     disc, 0 for none. core: how much of a tuft's middle is left open, so 25 hairs do not pile into a blot. game: false
     leaves the played game out, for the tree alone */
  const o = { turn: 0, align: "centre", ring: 0, core: 0.22, seconds: 2.8, point: true, onpoint: null, game: true,
    a1: 0.8, a2: 0.3, a3: 0.6, trunk: 1.5, ...opts };
  let geo = null, gkey = "", lit = -1;

  /* everything in CSS pixels for a canvas of w by h */
  function geometry(w, h) {
    const k = w + "x" + h;
    if (k === gkey) return geo;
    const R = Math.min(w, h) / 2 - 1, A = o.ring ? R - 5 : R, cx = o.align === "left" ? R + 1 : w / 2, cy = h / 2;
    const rot = o.turn - D.mid[G1], cr = Math.cos(rot) * A / 1e4, sr = Math.sin(rot) * A / 1e4;
    const hub = new Float32Array(40), node = new Float32Array(800), seg = new Float32Array(LEAVES * 4), far = new Float32Array(N2);
    for (let i = 0; i < 20; i++) { const a = D.mid[i] + rot; hub[2 * i] = cx + D.hub * A * Math.cos(a); hub[2 * i + 1] = cy + D.hub * A * Math.sin(a); }
    for (let q = 0; q < N2; q++) {
      const i = (q / 20) | 0, ux = D.at[2 * q], uy = D.at[2 * q + 1], x = cx + ux * cr - uy * sr, y = cy + ux * sr + uy * cr;
      node[2 * q] = x; node[2 * q + 1] = y; far[q] = Math.hypot(ux, uy) / 1e4;
      /* the hairs go all the way round in board order, starting half a step past the line that arrives */
      const back = Math.atan2(hub[2 * i + 1] - y, hub[2 * i] - x), n = n3[q], r = D.rho0 * Math.sqrt(n / 25) * A;
      for (let k = 0, l = start[q]; k < n; k++, l++) {
        const a = back + (k + 0.5) * TAU / n, c = Math.cos(a), s = Math.sin(a), len = r * Math.min(1, 0.4 + 0.02 * f4[l]);
        seg[4 * l] = x + r * o.core * c; seg[4 * l + 1] = y + r * o.core * s; seg[4 * l + 2] = x + len * c; seg[4 * l + 3] = y + len * s;
      }
    }
    gkey = k; geo = { cx, cy, hub, node, seg, far, A, R, rot };
    return geo;
  }

  function draw(p) {
    const { g, w, h, ink } = fit(cv), { cx, cy, hub, node, seg, far, R } = geometry(w, h);
    const g1 = ease(p / 0.2), g2 = ease((p - 0.16) / 0.32), g3 = (q) => ease((p - 0.44 - 0.2 * far[q]) / 0.36);
    g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = "butt"; g.lineJoin = "round"; g.lineWidth = 1;
    if (o.ring) { g.globalAlpha = o.ring; g.beginPath(); g.arc(cx, cy, R - 0.5, 0, TAU); g.stroke(); }
    /* one pass draws the whole tree, a second the lit first move over it at full strength */
    const pass = (only) => {
      const on = only >= 0, mine = (q) => !on || ((q / 20) | 0) === only;
      g.beginPath();
      for (let q = 0; q < N2; q++) {
        const t = mine(q) ? g3(q) : 0; if (t <= 0) continue;
        for (let l = start[q]; l < start[q + 1]; l++) {
          const x = seg[4 * l], y = seg[4 * l + 1];
          g.moveTo(x, y); g.lineTo(x + (seg[4 * l + 2] - x) * t, y + (seg[4 * l + 3] - y) * t);
        }
      }
      g.lineWidth = 1; g.globalAlpha = on ? 1 : o.a3; g.stroke();
      if (g2 > 0) {
        g.beginPath();
        for (let q = 0; q < N2; q++) {
          if (!mine(q)) continue;
          const i = (q / 20) | 0, x = hub[2 * i], y = hub[2 * i + 1];
          g.moveTo(x, y); g.lineTo(x + (node[2 * q] - x) * g2, y + (node[2 * q + 1] - y) * g2);
        }
        g.globalAlpha = on ? 0.75 : o.a2; g.stroke();
      }
      g.beginPath();
      for (let i = 0; i < 20; i++) if (!on || i === only) { g.moveTo(cx, cy); g.lineTo(cx + (hub[2 * i] - cx) * g1, cy + (hub[2 * i + 1] - cy) * g1); }
      g.globalAlpha = on ? 1 : o.a1; g.stroke();
      if (g1 >= 1) {
        g.beginPath();
        for (let i = 0; i < 20; i++) if (!on || i === only) { g.moveTo(hub[2 * i] + 1.6, hub[2 * i + 1]); g.arc(hub[2 * i], hub[2 * i + 1], 1.6, 0, TAU); }
        g.fill();
      }
    };
    pass(-1);
    if (lit >= 0 && p >= 1) pass(lit);
    if (!o.game) return;
    /* the game: root, 1.e4, c6, 2.d4 */
    const hx = hub[2 * G1], hy = hub[2 * G1 + 1], nx = node[2 * GQ], ny = node[2 * GQ + 1], t3 = g3(GQ);
    g.globalAlpha = 1; g.lineWidth = o.trunk; g.beginPath(); g.moveTo(cx, cy);
    g.lineTo(cx + (hx - cx) * g1, cy + (hy - cy) * g1);
    if (g2 > 0) g.lineTo(hx + (nx - hx) * g2, hy + (ny - hy) * g2);
    if (t3 > 0) g.lineTo(nx + (seg[4 * GL + 2] - nx) * t3, ny + (seg[4 * GL + 3] - ny) * t3);
    g.stroke();
    g.beginPath(); g.arc(cx, cy, 3, 0, TAU);
    if (g1 >= 1) { g.moveTo(hx, hy); g.arc(hx, hy, 2.4, 0, TAU); }
    if (g2 >= 1) { g.moveTo(nx, ny); g.arc(nx, ny, 2.2, 0, TAU); }
    g.fill();
  }

  const clock = once(cv, o.seconds, draw);

  /* pointing anywhere in a first move's wedge lights everything under it. A finger does the same for as long as it
     is down: lifting it, the page taking the touch to scroll, or a touch anywhere else clears it */
  const light = (i) => {
    if (i === lit) return;
    lit = i; clock.redraw();
    if (o.onpoint) o.onpoint(lit < 0 ? null : { move: T.first[lit], lines: under[lit] });
  };
  const point = (e) => {
    if (!geo || clock.p < 1) return;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left - geo.cx, y = e.clientY - r.top - geo.cy, d = Math.hypot(x, y);
    let now = -1;
    if (d > geo.A * 0.05 && d < geo.R + 4) {
      const a = Math.atan2(y, x) - geo.rot;
      for (let i = 0; i < 20 && now < 0; i++) { let t = a - D.mid[i]; t -= Math.round(t / TAU) * TAU; if (Math.abs(t) <= D.half[i] + D.gap / 2) now = i; }
    }
    light(now);
  };
  if (o.point) {
    cv.addEventListener("pointermove", point); cv.addEventListener("pointerdown", point);
    cv.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") light(-1); });
    const lift = (e) => { if (e.pointerType !== "mouse") light(-1); };
    cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift);
    addEventListener("pointerdown", (e) => { if (e.target !== cv) light(-1); });
  }
  return clock;
}
