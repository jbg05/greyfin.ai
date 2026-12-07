/* Drop resolution before dropping frames, but only while that actually helps. A display locked
 * to 30 fps (low-power mode) never gets faster, so one failed attempt is undone and the search ends. */
export function adapt(sea) {
  let avg = 16, n = 0, before = 0, done = false, wait = 0;
  return ms => {
    if (done || ms > 250) return; avg += (ms - avg) * .05; n++;
    if (wait && n < wait) return;
    if (before) { if (avg > before * .93) { sea.scale(1 / .82); done = true; } before = 0; n = 0; wait = 40; return; }
    if (n > 70 && avg > 20.5) { if (!sea.scale(.82)) { done = true; return; } before = avg; n = 0; wait = 70; }
  };
}
export function safe(make) { try { return make(); } catch (e) { console.error(e); return null; } }
