/* The gate: greyfin.ai's closed Arena (the night sea, a line of floats on a rope, one slow red light, fins holding beyond
   it), driven with the site's own modules. A code that opens it holds the light steady and carries the eye over the
   floats; the whole move is about a second. */
import { createSea, LOOKS } from "./sea/sea.js";
import { arenaCast, pod } from "./sea/gate.js";
import { adapt, safe } from "./sea/adapt.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : a + (b - a) * t);
const RED = [1, 0.085, 0.045];

export function gateScene(canvas, { still = false } = {}) {
  const sea = location.search.includes("nogl") ? null : safe(() => createSea(canvas, { quality: innerWidth < 720 ? 0.6 : 1 }));
  if (!sea) return null;
  const S = sea.S;
  const GATE = [0, -62];
  let opening = null, raf = 0, last = performance.now(), stopped = false;
  const tune = adapt(sea);

  function place() {
    const asp = innerWidth / innerHeight, m = asp < 1.25, fov = m ? 54 : 40;
    GATE[0] = m ? 8 : -1.5;
    /* the light keeps one place in the frame whatever the screen's shape (its float is about 5.9 ahead of the eye):
       near the right edge and just above the horizon, so below the text and never level with the field (on a phone,
       right of the text's column) */
    const lampX = (m ? .72 : .8) * Math.tan(fov * Math.PI / 360) * asp * 5.9;
    return { m, eye: [GATE[0], 1.25, GATE[1] + 8.6], at: [GATE[0], m ? 3.3 : 2.15, GATE[1] - 5], fov, lampX, lampY: m ? 1.4 : 1.28 };
  }

  function apply() {
    const P = place(), t = opening ? clamp((sea.time() - opening.t0) / opening.dur) : 0, e = ease(t);
    S.look = LOOKS.night; S.amp = 0.95; S.chop = 0.95; S.flow = 0.12; S.foam = 1; S.shift = 0; S.split = -2;
    S.patch = [...GATE];
    /* through the boom: forward and a touch lower, the view widening as it goes */
    S.eye = lerp(P.eye, [P.eye[0], 1.05, GATE[1] - 1.5], e);
    S.at = lerp(P.at, [P.at[0], 1.6, GATE[1] - 16], e);
    S.fov = lerp(P.fov, P.fov + 8, e);
    S.fins = pod(sea.time(), 1, { x: GATE[0] + (P.m ? 0 : 0.4), z: GATE[1], narrow: P.m });
    arenaCast(S, sea.time(), 1, { x: GATE[0], z: GATE[1] + 2.6, gap: 0.95, lampX: P.lampX, lampY: P.lampY, steady: !!opening || still });
    S.lampC = RED;
    if (opening) S.lampI = 0.6 + 0.6 * clamp(t * 4);  /* opened: the flashing light goes steady and bright */
    S.glowZ = clamp(Math.hypot(S.lamp[0] - S.eye[0], S.lamp[2] - S.eye[2]) / 7.5, 0.85, 7.5);
  }

  function loop(now) {
    if (stopped) return;
    const ms = Math.min(100, now - last); last = now;
    if (still) { apply(); sea.render(); }
    else {
      tune(ms); apply(); sea.frame(Math.min(0.05, ms / 1000));
    }
    raf = requestAnimationFrame(loop);
  }

  apply();
  /* the water settles before the first frame; stepped on screen it would play fast for its first second */
  for (let k = 0; k < (still ? 26 : 33); k++) { apply(); sea.step(10); }
  sea.render();
  raf = requestAnimationFrame(loop);
  addEventListener("resize", () => { apply(); sea.render(); });

  return {
    /* the light turns green and the eye goes through; resolves when the move is done */
    open(dur = 1.05) {
      if (still) { opening = { t0: sea.time() - 1, dur: 1 }; apply(); sea.render(); return Promise.resolve(); }
      opening = { t0: sea.time(), dur };
      return new Promise((res) => setTimeout(res, dur * 1000));
    },
    stop() {
      stopped = true; cancelAnimationFrame(raf);
      const lose = sea.gl && sea.gl.getExtension && sea.gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    },
  };
}

/* Take B's band over the board: the Arena open, its light steady green, the fins inside the boom. Grey day in light
   mode, night in dark. It draws only while on screen, and stands still under reduced motion. */
export function bandScene(canvas, { still = false, dark = () => false } = {}) {
  const sea = safe(() => createSea(canvas, { quality: 0.5 }));
  if (!sea) return null;
  const S = sea.S, GATE = [0, -62];
  let raf = 0, last = performance.now(), visible = true, stopped = false;
  const tune = adapt(sea);
  function apply() {
    const asp = canvas.clientWidth / Math.max(1, canvas.clientHeight), m = asp < 2.4;
    GATE[0] = 0;
    /* light: greyfin.ai's dawn, so the band's sky meets the page; dark: the night sea, lifted so the fins show */
    S.look = dark() ? { ...LOOKS.night, exp: 2.4 } : { ...LOOKS.dawn, exp: 1.08 };
    S.amp = 0.9; S.chop = 0.9; S.flow = 0.12; S.foam = 1; S.shift = 0; S.split = -2; S.patch = [...GATE];
    /* on a narrow band the eye moves toward the light so the pole stays in frame */
    S.eye = [m ? 1.1 : 0, m ? 1.75 : 1.6, GATE[1] + (m ? 10 : 9.5)];  /* a little higher: the floats stay whole */
    S.at = [m ? 1.1 : 0, m ? 1.25 : 1.15, GATE[1] - 8];
    S.fov = m ? 36 : 22;
    S.fins = pod(sea.time(), 1, { x: 0.4, z: GATE[1] - 1.5, narrow: m });
    arenaCast(S, sea.time(), 1, { x: 0, z: GATE[1] + 2.6, gap: 0.8, lampX: m ? 1.9 : 3.4, lampY: 1.62, steady: true });
    S.lampC = RED; S.lampI = dark() ? 0.8 : 1.1;  /* the same light as the gate, steady now (brighter to read by day) */
    S.glowZ = clamp(Math.hypot(S.lamp[0] - S.eye[0], S.lamp[2] - S.eye[2]) / 7.5, 0.85, 7.5);
  }
  function loop(now) {
    if (stopped) return;
    const ms = Math.min(100, now - last); last = now;
    if (visible && !still) { tune(ms); apply(); sea.frame(Math.min(0.05, ms / 1000)); }
    raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  /* settled before the first frame, as on the gate */
  if (still) { apply(); sea.step(120); } else for (let k = 0; k < 33; k++) { apply(); sea.step(10); }
  sea.render();
  raf = requestAnimationFrame(loop);
  const redraw = () => { apply(); sea.render(); };
  addEventListener("resize", redraw);
  addEventListener("themechange", redraw);
  return { stop() { stopped = true; cancelAnimationFrame(raf); } };
}
