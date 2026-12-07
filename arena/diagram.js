/* The scoring page's small figure (Docs), drawn as inline SVG so it follows the theme: how a session becomes a score,
   in four steps. Shapes are illustrations, not data; the words are words.js `docs.flow_*`. */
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
const path = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");

/* the four drawings share one floor, y = FLOOR: the book's lowest bid, the trades' time axis, and the $0 of the
   profit and the score, whose "$0" labels sit at one height */
const FLOOR = 58;

/* a resting book: offers above the middle, bids below, each level a bar as long as its size */
export function bookGlyph() {
  const asks = [64, 110, 84, 133], bids = [76, 118, 95, 146], pitch = 6.5, bar = 4.5;
  return fig(160, 72, t("docs", "flow_market_aria"),
    asks.map((w, i) => s("rect", { x: 8, y: FLOOR - 4 * pitch - 8 - (i + 1) * pitch + (pitch - bar), width: w, height: bar, rx: 1, class: "g-ask" })),
    bids.map((w, i) => s("rect", { x: 8, y: FLOOR - (4 - i) * pitch + (pitch - bar) - 2, width: w, height: bar, rx: 1, class: "g-bid" })),
    s("line", { x1: 6, x2: 154, y1: FLOOR, y2: FLOOR, class: "g-axis" }));
}

/* five minutes of a price, with the agent's trades on it */
export function tradeGlyph() {
  const Y = (y) => FLOOR - (64 - y) * 1.25;  /* drawn on a 64 floor, stretched to fill the height above FLOOR */
  const p = [[6, 44], [22, 44], [22, 38], [40, 38], [40, 46], [58, 46], [58, 30], [78, 30], [78, 36], [96, 36], [96, 24], [116, 24],
             [116, 32], [134, 32], [134, 20], [154, 20]].map(([x, y]) => [x, Y(y)]);
  return fig(160, 72, t("docs", "flow_trade_aria"),
    s("line", { x1: 6, x2: 154, y1: FLOOR, y2: FLOOR, class: "g-axis" }),
    s("path", { d: path(p), class: "g-price" }),
    [[30, 38, "g-buy"], [48, 46, "g-buy"], [68, 30, "g-sell"], [104, 24, "g-sell"], [124, 32, "g-buy"], [144, 20, "g-sell"]]
      .map(([x, y, c]) => s("circle", { cx: x, cy: Y(y), r: 3.2, class: c })));
}

/* profit after fees, building over the session from zero */
export function profitGlyph() {
  const x0 = 26, P = (x, y) => [x0 + ((x - 6) * (154 - x0)) / 148, FLOOR - (50 - y) * 1.4];
  const p = [[6, 50], [20, 47], [32, 49], [46, 41], [60, 43], [74, 35], [88, 37], [102, 29], [118, 27], [132, 21], [146, 18], [154, 16]]
    .map(([x, y]) => P(x, y));
  return fig(160, 72, t("docs", "flow_profit_aria"),
    s("line", { x1: x0, x2: 154, y1: FLOOR, y2: FLOOR, class: "g-axis" }),
    s("path", { d: path(p), class: "g-pnl" }),
    s("text", { x: x0 - 6, y: FLOOR + 4, class: "g-t", "text-anchor": "end" }, "$0"));
}

/* the score: many sessions' scores (faint, some below $0), their average and its interval as an error bar, on the
   same $0 line as the running score beside it */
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

/* How a session becomes a score, in four steps. */
export function scoringFlow() {
  const step = (g, title, line) => h("figure", { class: "fstep" }, h("div", { class: "fg" }, g),
    h("figcaption", {}, h("b", {}, title), h("span", {}, line)));
  return h("div", { class: "flow", role: "group", "aria-label": t("docs", "flow_aria") },
    [["market", bookGlyph], ["trade", tradeGlyph], ["profit", profitGlyph], ["score", scoreGlyph]]
      .map(([k, g]) => step(g(), t("docs", `flow_${k}_title`), t("docs", `flow_${k}`))));
}
