/* The front page's pictures, both from the session the chart shows (front-figure.js, from greyfin scripts/site_figure.py):
   one large buy on a simulated liquid market, its book recorded each second from a minute before the buy.
   mountField: the opening. The tape runs in from the right as if live, the buy comes in (blue: its start and its
   fills) and the price lifts through the resting orders. A price scale in ticks and a clock ride on the right edge. It
   runs in fast, settles to real time and stops at the end of the recording.
   mountPrint: the whole session at once, faint, behind the Arena at the bottom of the page.
   The book is drawn as scan lines, one per price level, brighter for more size: bids brighter than offers. */
import fig from "./front-figure.js";

const n = fig.t.length, tick = fig.tick_bp, iBuy = fig.t.indexOf(0);
const i00 = fig.bids.findIndex((b, i) => b[0].length + fig.asks[i][0].length > 0);  /* the first second with a book */
const FG = "238,242,243", AG = "116,185,214", MONO = '"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace';
const B = 20;

function extent(i0, i1) {
  let a = Infinity, b = -Infinity;
  for (let i = Math.max(i00, i0); i <= Math.min(n - 1, i1); i++) for (const [px] of [fig.bids[i], fig.asks[i]]) for (const p of px) { a = Math.min(a, p); b = Math.max(b, p); }
  return [a, b];
}
const clock = (ms) => { const s = Math.round(Math.abs(ms) / 1000); return `${ms < 0 ? "−" : "+"}${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/* the book from second i0 to `head` (fractional: the newest second is drawn as far as it has come) */
function book(g, i0, head, X, Y, th, cw, fade, gain) {
  const paths = Array.from({ length: B }, () => new Path2D()), hr = Math.max(1, Math.min(4, th * 0.3));
  const iHead = Math.floor(head), frac = head - iHead;
  for (let i = Math.max(i00, i0); i <= Math.min(n - 1, iHead); i++) {
    const x = X(i), f = fade(x); if (f <= 0) continue;
    const w = i === iHead ? cw * frac : cw + 0.35;
    for (const [side, [px, q]] of [[1, fig.bids[i]], [0.62, fig.asks[i]]]) for (let j = 0; j < px.length; j++) {
      const a = gain * f * side * Math.min(1, (px.length - j) / 3) * Math.min(1, q[j] / 100) ** 0.75;
      if (a < 0.025) continue;
      paths[Math.min(B - 1, Math.floor(a * B))].rect(x, Y(px[j]) - hr / 2, w, hr);
    }
  }
  paths.forEach((p, b) => { g.fillStyle = `rgba(${FG},${(0.03 + 0.5 * b / (B - 1)).toFixed(3)})`; g.fill(p); });
}

function price(g, i0, head, X, Y, cw, stroke, width) {
  const line = new Path2D(), iHead = Math.floor(head); let on = false, y = null;
  for (let i = Math.max(i00, i0); i <= Math.min(n - 1, iHead); i++) {
    if (fig.mid[i] == null) { on = false; continue; }
    const x = Math.max(0, X(i)); y = Math.round(Y(fig.mid[i])) + 0.5;
    if (!on) { line.moveTo(x, y); on = true; } else line.lineTo(x, y);
    line.lineTo(x + (i === iHead ? cw * (head - iHead) : cw), y);
  }
  g.strokeStyle = stroke; g.lineWidth = width; g.lineJoin = "miter"; g.stroke(line);
  return y;
}

function canvas(cv) {
  const g = cv.getContext("2d"), s = { g, W: 1, H: 1, dpr: 1 };
  s.size = () => {
    const r = cv.getBoundingClientRect(); s.dpr = Math.min(2, devicePixelRatio || 1);
    s.W = Math.max(1, Math.round(r.width)); s.H = Math.max(1, Math.round(r.height));
    cv.width = s.W * s.dpr; cv.height = s.H * s.dpr;
  };
  s.begin = () => { g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); g.clearRect(0, 0, s.W, s.H); };
  return s;
}

export function mountField(cv, { speed = 1 } = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const c = canvas(cv), { g } = c;
  let span = 64, t0 = null, raf = 0, on = true, last = null, vlo = null, vhi = null;
  const start = iBuy - 3;  /* the run-in ends just before the buy, so it comes in on screen */
  const TAU = 0.6;
  const headAt = (s) => Math.min(n - 1, start - span + speed * s + span * (1 - Math.exp(-s / TAU)));
  const size = () => { c.size(); span = c.W < 700 ? 40 : c.W < 1100 ? 52 : 64; };

  /* the price range follows the seconds on screen, slowly, so the book fills the picture */
  function range(head, ms) {
    let [a, b] = extent(Math.floor(head - span), Math.floor(head));
    if (!isFinite(a)) [a, b] = extent(0, n - 1);
    const m = (a + b) / 2, r = Math.max(b - a, 24 * tick) / 2 + 2 * tick;
    if (vlo == null || ms == null) { vlo = m - r; vhi = m + r; return; }
    const k = 1 - Math.exp(-ms / 1500); vlo += (m - r - vlo) * k; vhi += (m + r - vhi) * k;
  }

  function draw(head, ms) {
    range(head, ms);
    const { W, H } = c, narrow = W < 700;
    const x1 = W - (narrow ? 46 : Math.max(84, W * 0.065)), cw = x1 / span;
    const top = narrow ? 92 : Math.max(104, H * 0.13), bot = narrow ? H * 0.55 : H * 0.92;
    const X = (i) => x1 - (head - i) * cw, Y = (p) => bot - ((p - vlo) / (vhi - vlo)) * (bot - top), th = Math.abs(Y(tick) - Y(0));
    const fade = (x) => Math.min(1, Math.max(0, x / (W * (narrow ? 0.7 : 0.5)))) ** 1.5;
    const i0 = Math.floor(head - span) - 1;
    c.begin();
    g.font = `500 11px ${MONO}`; g.textBaseline = "middle";
    if ("letterSpacing" in g) g.letterSpacing = "0.08em";

    /* the price scale: every five ticks from the price when the buy starts */
    g.textAlign = "left";
    for (let k = Math.ceil(vlo / tick / 5) * 5; k * tick <= vhi; k += 5) {
      const y = Math.round(Y(k * tick)) + 0.5; if (y < top - 6 || y > bot + 6) continue;
      g.fillStyle = `rgba(${FG},.07)`; g.fillRect(x1 * 0.45, y, x1 * 0.55, 1);
      g.fillStyle = `rgba(${FG},.34)`; g.fillText(k > 0 ? `+${k}` : k < 0 ? `−${-k}` : "0", x1 + 14, y);
    }

    book(g, i0, head, X, Y, th, cw, fade, 1);

    /* the buy: where it starts, and its fills as they happen, sized by lots */
    if (head >= iBuy) {
      const xb = Math.round(X(iBuy)) + 0.5, f = fade(xb);
      if (f > 0) {
        g.fillStyle = `rgba(${AG},${(0.55 * f).toFixed(3)})`; g.fillRect(xb - 0.5, top - 26, 1, bot - top + 26);
        const label = narrow ? "BUY" : `BUY ${fig.qty.toLocaleString("en-US")} LOTS`, lw = g.measureText(label).width;
        /* the label sits right of the line, until the line comes in too close to now for it */
        const left = xb + 8 + lw > x1 - 6;
        g.textAlign = left ? "right" : "left"; g.fillStyle = `rgba(${AG},${f.toFixed(3)})`;
        g.fillText(label, left ? xb - 8 : xb + 8, top - 18);
      }
      for (const [t, p, q] of fig.fills) {
        const i = iBuy + t / 1000; if (i > head) break;
        const x = X(i), a = fade(x); if (a <= 0) continue;
        g.fillStyle = `rgba(${AG},${(0.9 * a).toFixed(3)})`;
        g.beginPath(); g.arc(x, Y(p), 1.6 + Math.sqrt(q) / 7, 0, Math.PI * 2); g.fill();
      }
    }

    const grad = g.createLinearGradient(0, 0, x1, 0);
    grad.addColorStop(0, `rgba(${FG},0)`); grad.addColorStop(0.5, `rgba(${FG},.5)`); grad.addColorStop(1, `rgba(${FG},.95)`);
    const y = price(g, i0, head, X, Y, cw, grad, 1.5);

    /* now: a hairline, the clock above it, the last price on the scale */
    const xn = Math.round(x1) + 0.5, v = g.createLinearGradient(0, top - 30, 0, bot + 30);
    v.addColorStop(0, `rgba(${FG},0)`); v.addColorStop(0.15, `rgba(${FG},.16)`); v.addColorStop(1, `rgba(${FG},.16)`);
    g.fillStyle = v; g.fillRect(xn - 0.5, top - 30, 1, bot - top + 60);
    g.textAlign = "left"; g.fillStyle = `rgba(${FG},.55)`;
    g.fillText(clock(fig.t[Math.min(n - 1, Math.floor(head))]), x1 + 14, top - 18);
    if (y != null) {
      g.fillStyle = "#eef2f3"; g.beginPath(); g.arc(x1, y, 2.6, 0, Math.PI * 2); g.fill();
      const k = Math.round(fig.mid[Math.min(n - 1, Math.floor(head))] / tick), s = k > 0 ? `+${k}` : k < 0 ? `−${-k}` : "0";
      g.textAlign = "left"; const w = g.measureText(s).width + 12;
      g.fillRect(x1 + 8, y - 9, w, 18); g.fillStyle = "#07090b"; g.fillText(s, x1 + 14, y + 0.5);
    }
  }

  const frame = (now) => {
    raf = 0;
    if (t0 == null) t0 = now;
    const head = headAt((now - t0) / 1000);
    draw(head, last == null ? null : now - last); last = now;
    if (head < n - 1 && on) raf = requestAnimationFrame(frame);
  };
  const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const rest = () => Math.min(n - 1, iBuy + 90);
  size();
  document.fonts?.ready.then(() => { if (still || !raf) draw(still ? rest() : headAt((performance.now() - (t0 ?? performance.now())) / 1000)); });
  if (still) draw(rest()); else go();
  new ResizeObserver(() => { size(); if (still || !raf) draw(still ? rest() : headAt((performance.now() - (t0 ?? performance.now())) / 1000)); }).observe(cv);
  /* off screen it holds its place and picks up where it was */
  let paused = 0;
  new IntersectionObserver((es) => {
    const vis = es.some((e) => e.isIntersecting);
    if (vis === on || still) return;
    on = vis;
    if (!vis) paused = performance.now();
    else { if (t0 != null && paused) t0 += performance.now() - paused; last = null; go(); }
  }).observe(cv);
}

export function mountPrint(cv) {
  const c = canvas(cv), { g } = c;
  function draw() {
    c.begin();
    const { W, H } = c, [lo, hi] = extent(0, n - 1), cw = W / (n - i00);
    const top = H * 0.16, bot = H * 0.84, X = (i) => (i - i00) * cw, Y = (p) => bot - ((p - lo) / (hi - lo)) * (bot - top), th = Math.abs(Y(tick) - Y(0));
    book(g, i00, n - 1, X, Y, th, cw, () => 1, 0.4);
    price(g, i00, n - 1, X, Y, cw, `rgba(${FG},.22)`, 1.25);
  }
  c.size(); draw();
  new ResizeObserver(() => { c.size(); draw(); }).observe(cv);
}
