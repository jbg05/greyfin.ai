/* The scoring page's small figure (Docs), drawn as inline SVG so it follows the theme: how a run's sessions become
   its score. The shape is an illustration, not data; the words are words.js `docs.flow_*`. */
import { h } from "./lib.js";
import { t } from "./words.js";

const NS = "http://www.w3.org/2000/svg";
export function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const fig = (w, hh, label, ...kids) => s("svg", { viewBox: `0 0 ${w} ${hh}`, class: "glyph", role: "img", "aria-label": label }, kids);

const FLOOR = 58;  /* the $0 line */

/* the score: many sessions' scores (faint, some below $0), their average and its interval as an error bar */
const SESSIONS = [[36, 40], [41, 22], [46, 52], [51, 30], [56, 14], [61, 44], [66, 34], [71, 64], [76, 26], [81, 38],
                  [86, 18], [91, 48], [96, 32], [101, 24], [106, 42], [111, 36]];
export function scoreGlyph() {
  const x0 = 26, x = 136, avg = 35, lo = 28, hi = 42;
  return fig(160, 72, t("docs", "flow_score_aria"),
    s("line", { x1: x0, x2: 154, y1: FLOOR, y2: FLOOR, class: "g-axis" }),
    SESSIONS.map(([cx, cy]) => s("circle", { cx, cy, r: 2.2, class: "g-sess" })),
    s("line", { x1: x, x2: x, y1: lo, y2: hi, class: "g-bar" }),
    s("line", { x1: x - 5, x2: x + 5, y1: lo, y2: lo, class: "g-bar" }),
    s("line", { x1: x - 5, x2: x + 5, y1: hi, y2: hi, class: "g-bar" }),
    s("circle", { cx: x, cy: avg, r: 4, class: "g-dot" }),
    s("text", { x: x0 - 6, y: FLOOR + 4, class: "g-t", "text-anchor": "end" }, "$0"));
}

/* How a run's sessions become its score. */
export function scoringFlow() {
  return h("figure", { class: "flow", "aria-label": t("docs", "flow_aria") }, h("div", { class: "fg" }, scoreGlyph()),
    h("figcaption", {}, t("docs", "flow_score")));
}
