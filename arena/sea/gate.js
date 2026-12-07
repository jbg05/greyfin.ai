/* The closed Arena: a line of small floats on a rope across the water, one slow red light on its own float, and fins
   holding beyond it. */
const jit = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
export function arenaCast(S, t, on, o) {
  S.buoys = []; S.rope = []; S.post = null; S.lamp = null; if (on < .01) return;
  const n = 27, lx = o.x + o.lampX;
  /* a rope's length apart but never quite even, riding a little high, each bobbing on its own; none crowds the light */
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * o.gap + (jit(i, 1) - .5) * o.gap * .2;
    if (Math.abs(o.x + x - lx) < o.gap * .55) continue;
    S.buoys.push({ x: o.x + x, z: o.z + x * x * .011, y: .035 + .008 * Math.sin(t * 1.1 + i * 2.3), s: .092 * (.9 + .2 * jit(i, 2)) });
  }
  S.buoyA = [.034, .034, .035]; S.lamp = [lx, o.lampY, o.z + o.lampX * o.lampX * .011 + .1];
  S.post = { x: lx, z: S.lamp[2], y: .02, s: .17, a: [.017, .017, .018] };  /* darker than the floats: the light sits just over it */
  const line = [...S.buoys, S.post].sort((a, b) => a.x - b.x);
  for (let i = 1; i < line.length; i++) S.rope.push([line[i - 1], line[i]]);
  /* marine light character: one 1.1 s flash every 4.5 s */
  const ph = (t + 1.2) % 4.5, f = ph < 1.1 ? Math.sin(ph / 1.1 * Math.PI) : 0; S.lampI = on * (o.steady ? .7 : .30 + 1.5 * f * f * (3 - 2 * f));
}
/* One loose group facing into the current, one far fin turned back across it, at different distances, sizes and depths
   in the water so no two read alike: [x, z, size, heading, depth, wake]. The narrow set frames a phone. Only the nearer
   fins stir the water. */
const POD = [[-8.0, -13.9, .80, -.12, -.05, 0], [-2.8, -4.8, 1.2, .04, -.04, .08], [-1.35, -8.4, .74, -.28, -.12, .1], [2.7, -15.4, .92, 2.85, -.05, 0], [3.85, -6.8, 1.0, -.16, -.06, .1]];
const NARROW = [[-1.75, -4.8, 1.1, .05, -.04, .09], [-.38, -12.4, .78, 3.4, -.1, 0], [1.3, -7.9, .92, .2, -.06, .1]];
export function pod(t, vis, o) {
  const sway = Math.sin(t * .09) * .55;
  return (o.narrow ? NARROW : POD).map(([x, z, s, yaw, sink, wake], i) => ({ x: o.x + x + sway + Math.sin(t * .17 + i * 2.1) * .22, z: o.z + z + Math.cos(t * .13 + i * 1.7) * .25, s, yaw: yaw + Math.sin(t * .11 + i * 1.3) * .12, vis, wake, sway: .4, sink }));
}
