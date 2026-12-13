/* Markets: the three single-book markets as their recorded top of book, then the five desks, each a set of correlated
   instruments held calm and stressed (scripts/arena_demo.py). Every market here is simulated: no market data inside. */
import { h, data, can, put, watchIndexes, slug } from "../lib.js";
import { MARKETS, DESKS } from "../copy.js";
import { deskPlot, drawTouch, touchStats, dollarsOf } from "../charts.js";
import { t, tx, has } from "../words.js";

/* split by worlds (scripts/arena_web.py demo_files): a code reads the parts its scope covers */
const FILES = { order: "outside/demo/overview.json", books: "outside/demo/books.json", desks: "outside/demo/desks.json" };
const T = 300000;  /* each drawing is the session's first five minutes */
let root, regime = "calm", redraw = () => {};
const read = async (f) => (can(f) ? data(f) : null);

export async function mount(el) {
  root = el;
  const [order, more, desk] = await Promise.all([read(FILES.order), read(FILES.books), read(FILES.desks)]);
  const desks = desk ? desk.desks : {};
  const runs = new Map();
  for (const w of await watchIndexes()) {
    const shown = w.episodes.filter((e) => e.example && can(e.file)).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    if (shown) runs.set(w.world, shown);
  }
  const books = { ...(order ? { [order.world]: order.hero } : {}), ...((more && more.books) || {}) };
  const singles = MARKETS.filter((m) => books[m.id]);
  const toggle = h("div", { class: "opts", role: "group", "aria-label": t("markets", "regime") },
    [["calm", t("markets", "calm")], ["stress", t("markets", "stress")]].map(([v, l]) => h("button", { type: "button", "aria-pressed": String(v === regime),
      onclick: (e) => { regime = v; for (const b of toggle.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); swap(); } }, l)));
  put(root,
    h("header", { class: "vh" }, h("h1", {}, t("markets", "title")),
      has("markets", "lede") && h("p", { class: "lede" }, t("markets", "lede"))),
    h("section", { class: "singles-sec" },
      h("p", { class: "mkey" }, h("span", { class: "key" }, h("i", { class: "k-line" }), t("markets", "k_mid")),
        h("span", { class: "key" }, h("i", { class: "k-sw" }), t("markets", "k_band"))),
      h("div", { class: "singles" },
        singles.map((m) => {
          const cv = h("canvas", { class: "mini-land", role: "img", "aria-label": t("markets", "aria_mini", { market: m.label }) });
          const run = runs.get(m.id), st = touchStats(books[m.id], T);
          return h("figure", { class: "single", "data-id": m.id }, cv,
            h("figcaption", {}, h("b", {}, m.label),
              h("span", { class: "touch" }, h("span", {}, bind(t("markets", st.spread === 1 ? "touch_1" : "touch_n", { s: st.spread, q: st.lots }))),
                has("markets", move(m.id)) && h("span", {}, bind(t("markets", move(m.id))))),
              run ? h("a", { href: `#watch-${slug(run.id)}` }, t("markets", "watch_single")) : null));
        }))),
    desk && h("section", { class: "desk-list" },
      h("div", { class: "sec-head" }, h("div", {}, h("h2", {}, t("markets", "desks_title")),
        has("markets", "desks_lede") && h("p", { class: "lede" }, ...tx("markets", "desks_lede",
          { docs: h("a", { href: "#docs-rules-hedging-practice-only" }, t("markets", "docs_link")) })))),
      /* the switch, and beside it the charts' unit, said once: the bar stays in view while the desks scroll past */
      h("div", { class: "regime-bar" }, toggle,
        h("p", { class: "dkey" }, t("markets", "axis"))),
      DESKS.filter((d) => desks[d.id]).map((d) => {
        const run = runs.get(d.id);
        return h("article", { class: "desk-row", "data-id": d.id },
          h("div", { class: "dr-text" }, h("h3", {}, d.name),
            h("p", { class: "task-line" }, keep(t("markets", "task_line", { hold: d.hold, hedge: d.hedge }))),
            regimes(d),
            run ? h("a", { href: `#watch-${slug(run.id)}` }, t("markets", "watch_desk")) : null),
          h("figure", { class: "dr-plot" },
            h("div", { class: "dp-head" }, h("span", { class: "reg" }, t("markets", regime))),
            deskPlot(desks[d.id], regime, { held: d.held, h: 160, minutes: desks[d.id].calm.minutes, names: symNames(desks[d.id].calm.symbols),
                                            rest: t("markets", "k_rest", { n: desks[d.id].calm.symbols.length - 1 }) })));
      })));
  /* the three drawings at one height in cents, the widest session's range and spread plus room, so a thin book's wide
     spread and a jumpy book's travel show against the same scale; each centred on the gridline nearest its own
     session's middle, so the gridlines sit level across the row, the span grown to keep every session in its frame */
  let span = 0;
  const ext = {};
  for (const m of singles) {
    const b = books[m.id];
    let lo = Infinity, hi = -Infinity;
    b.t.forEach((x, i) => { if (x < 0 || x > T) return;
      const bp = b.bids[i] && b.bids[i][0], ap = b.asks[i] && b.asks[i][0];
      if (bp && bp.length) lo = Math.min(lo, bp[0]); if (ap && ap.length) hi = Math.max(hi, ap[0]); });
    ext[m.id] = [lo, hi];
    span = Math.max(span, hi - lo);
  }
  span += 6;
  const step = [1, 2, 5, 10, 20, 50, 100].find((x) => x >= span / 4) || 100, mid = {};
  for (const [id, [lo, hi]] of Object.entries(ext)) {
    const base = dollarsOf(books[id]).base;
    mid[id] = Math.round(((lo + hi) / 2 + base) / step) * step - base;
    span = Math.max(span, 2 * Math.max(hi - mid[id], mid[id] - lo) + 2);
  }
  /* `right`: the price labels' gutter, a little wider than drawTouch's own so the lines stop clear of the labels;
     `unit`: the minutes along the bottom; `print`: each book printed against the same lot count, so the thin market's
     few lots print light and its wide spread shows as a wide gap */
  redraw = () => {
    for (const f of root.querySelectorAll(".single"))
      drawTouch(f.querySelector("canvas"), books[f.dataset.id], { t1: T, span, step, mid: mid[f.dataset.id], right: 64,
                                                                   unit: t("markets", "min"), print: { qmax: 100, strength: 0.75 } });
  };
  requestAnimationFrame(redraw);
  addEventListener("themechange", () => redraw());
  addEventListener("resize", () => { if (!root.hidden) redraw(); });
  return { show() { redraw(); } };
}

/* both regimes as this desk's grid names them ("Calm: bonds rally when stocks fall", "Stressed: stocks and bonds fall
   together"), the one on the chart marked; grid cells, not prose, in the view's word count (lead ruling, Dec 6) */
const regimes = (d) => h("dl", { class: "dk-reg" }, ["calm", "stress"].map((r) =>
  h("div", { class: r === regime ? "on" : null, "data-r": r }, h("dt", {}, t("markets", r)), h("dd", {}, d[r] || ""))));

function swap() {
  for (const a of root.querySelectorAll(".desk-row")) {
    a.querySelector(".dplot").set(regime);
    a.querySelector(".reg").textContent = t("markets", regime);
    for (const r of a.querySelectorAll(".dk-reg > div")) r.classList.toggle("on", r.dataset.r === regime);
  }
}

/* each instrument's label at its line's end (shared words `sym_<symbol>`), the symbol itself if a desk has no word */
const symNames = (syms) => Object.fromEntries(syms.map((x) => [x, has("shared", `sym_${x.toLowerCase()}`) ? t("shared", `sym_${x.toLowerCase()}`) : x]));

/* a market's fair-value line (`move_liquid`...): how far the value its price follows moves in a typical minute, from
   its preset (markout/agents/populations.py), so the volatile market's difference is stated, not left to one drawing */
const move = (id) => `move_${id.split("/").pop()}`;

/* a number kept on one line with the word after it ("28 lots"), so an evenly broken line never splits them */
const bind = (s) => s.replace(/(\d) (?=[a-z])/g, "$1\u00a0");

/* a tenor ("10-year") kept on one line: on a phone "the 2-year" broke after its hyphen */
const keep = (s) => s.split(/(\d+-year|dollar-yen)/).map((x, i) => (i % 2 ? h("span", { class: "nw" }, x) : x));
