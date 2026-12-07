/* The overview: one scroll, each section one drawing and a line or two. Everything drawn is a recorded run
   (scripts/arena_demo.py; rule in reports/j32/demo_rule.json): the hero is a session's book on the liquid market,
   the order demo is one buy placed in a backtest and in Greyfin on the same market and moment. The desks live on
   Markets, where each gets the room to be read (j35: drawn small here, they raised more questions than they answered). */
import { h, data, can, put, snippetText, fadeWide, css, int } from "../lib.js";
import { TASKS } from "../copy.js";
import { landscape, drawBook, bookBox, orderScale, drawOrder, taskGlyph, reducedMotion } from "../charts.js";
import { t, tx, has } from "../words.js";

let root, demo = null, hero = null, size = "large", pace = "urgent", els = {}, book = { rows: 8, pin: null };
/* split by worlds (scripts/arena_web.py demo_files): a code reads the parts its scope covers */
const DEMO = "outside/demo/overview.json";
const bp = (x) => `${Math.abs(x) < 0.05 ? "0.0" : x.toFixed(1)}`;
const BOOK = { get head() { return t("home", "book_head"); }, get lots() { return t("home", "book_lots"); } };

export async function mount(el) {
  root = el;
  demo = can(DEMO) ? await data(DEMO) : null;
  const opts = (group, list, cur, set, shown = false) => h("div", { class: "opt-g" }, shown ? h("span", { class: "lbl" }, group) : null,
    h("div", { class: "opts", role: "group", "aria-label": group },
      list.map(([v, label]) => h("button", { type: "button", "data-v": v, "aria-pressed": String(v === cur),
        onclick: (e) => { for (const b of e.currentTarget.parentNode.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); set(v); } }, label))));
  els.land = h("canvas", { class: "land", role: "img", "aria-label": t("home", "aria_land") });
  els.book = h("canvas", { class: "book", role: "img", "aria-label": t("home", "aria_book") });
  els.bt = h("canvas", { "data-side": "backtest", role: "img", "aria-label": t("home", "aria_bt") });
  els.gf = h("canvas", { "data-side": "greyfin", role: "img", "aria-label": t("home", "aria_gf") });
  els.cbt = h("b", { class: "cost" }); els.cgf = h("b", { class: "cost" });
  els.cap = h("p", { class: "punch" });
  /* the key sits above the charts, so the first chart's dots are named before it (as on Markets); the shading between
     the two lines needs no entry of its own, and the dashed rule is the session's end */
  const okey = h("p", { class: "okey" }, h("span", { class: "key" }, h("i", { class: "k-line" }), t("home", "k_line")),
    h("span", { class: "key" }, h("i", { class: "k-twin" }), t("home", "k_twin")),
    h("span", { class: "key" }, h("i", { class: "k-dot" }), h("i", { class: "k-dot bt" }), t("home", "k_fill")),
    h("span", { class: "key" }, h("i", { class: "k-end" }), t("home", "k_end")));
  const snip = await snippets();
  put(root,
    h("section", { class: "hero" }, els.land, els.book,
      /* where the book window is hidden, one line says what the drawing is */
      has("home", "land_cap") && h("p", { class: "land-cap" }, t("home", "land_cap")),
      h("div", { class: "copy" },
        h("h1", {}, t("home", "hero_title")),
        has("home", "hero_lede") && h("p", {}, t("home", "hero_lede")))),
    demo && h("section", { class: "order", id: "order" },
      h("div", { class: "order-head" },
        h("h2", {}, t("home", "order_title")),
        has("home", "order_lede") && h("p", { class: "lede" }, ...tx("home", "order_lede", { liquid: h("a", { href: "#markets" }, t("home", "liquid")) })),
        h("div", { class: "ctl" },
          opts(t("home", "size"), [["small", t("home", "small")], ["medium", t("home", "medium")], ["large", t("home", "large")]], size, (v) => { size = v; order(true); }, true),
          opts(t("home", "pace"), [["patient", t("home", "patient")], ["urgent", t("home", "urgent")]], pace, (v) => { pace = v; order(true); }, true))),
      h("div", { class: "order-body" },
        okey,
        h("div", { class: "panels" },
          h("figure", {}, h("figcaption", {}, h("span", { class: "lbl" }, t("home", "panel_bt")),
            h("span", { class: "num" }, h("span", {}, els.cbt, h("small", {}, t("home", "bp"))))),
            h("div", { class: "pc" }, h("span", { class: "axis" }, t("home", "order_axis")), els.bt)),
          h("figure", { class: "live" }, h("figcaption", {}, h("span", { class: "lbl" }, t("home", "panel_gf")),
            h("span", { class: "num" }, h("span", {}, els.cgf, h("small", {}, t("home", "bp"))))),
            /* its axis title shows on phones only, where the two charts sit a screen apart */
            h("div", { class: "pc" }, h("span", { class: "axis" }, t("home", "order_axis")), els.gf))),
        els.cap,
        /* what the simulated traders are built from, said plainly (every tester asked) */
        has("home", "basis") && h("p", { class: "basis" }, t("home", "basis")))),
    /* the way in for a lab reader: the three tasks, and the page with the environments, grading and code */
    h("section", { class: "tasks" },
      h("div", { class: "sec-head" }, h("div", {}, h("h2", {}, t("home", "labs_title"))),
        h("div", { class: "go-to" }, h("a", { class: "go", href: "#labs" }, t("home", "labs_link")),
          /* the examples on Watch: what a reader looking for a running session wants */
          has("home", "watch_link") && h("a", { class: "go", href: "#watch/examples" }, t("home", "watch_link")))),
      /* the main job, when there is one, leads on a row of its own; the specialist jobs sit under it */
      [TASKS.filter((x) => x.main), TASKS.filter((x) => !x.main)].filter((xs) => xs.length).map((xs) =>
        h("div", { class: `task-row${xs[0].main ? " lead" : ""}` }, xs.map((x) => h("a", { class: "task", href: "#labs" }, taskGlyph(x.id),
          h("b", {}, x.label), h("span", {}, t("home", `task_${x.id}`))))))),
    h("section", { class: "plug" },
      h("div", { class: "plug-head" }, h("h2", {}, t("home", "plug_title")),
        has("home", "plug_lede") && h("p", { class: "lede" }, t("home", "plug_lede")),
        h("a", { class: "go", href: "#connect" }, t("home", "plug_link"))),
      /* in a preview the address in the code is a stand-in (lib.js ADDR); Connect, one link away, says so */
      snip && h("div", { class: "plug-code" }, snip)));
  if (demo) {
    /* the book is drawn up to the playhead and thins out to nothing over the stretch before it (`fade`), so it ends on
       "now" with no cut and nothing past the price reads as a forecast; the head stops short of the book window where
       that shows, else of the right gutter, and is held level with the window's mid row (`pin`). Each loop starts with a
       full window of the session behind the head */
    placeBook();
    hero = landscape(els.land, demo.hero, { at: 150000, from: 120000, span: 150000, behind: 0.97, clip: true, speed: 3, steps: true, fill: 0.05, line: 0.46, lw: 1, pad: 0.5, padTop: 0.5,
                                            get right() { return els.book.offsetParent ? els.land.clientWidth - els.book.offsetLeft + 32 : parseFloat(css("--gutter")) || 20; },
                                            get fade() { return Math.min(140, Math.max(56, els.land.clientWidth * 0.1)); },
                                            pin: () => book.pin,
                                            priceColor: "ink", onFrame: (at) => { if (els.book.offsetParent) drawBook(els.book, demo.hero, at, book.rows, BOOK); } });
    order(false);
  }
  addEventListener("resize", () => { if (demo) placeBook(); order(false); });
  addEventListener("themechange", () => { order(false); hero && hero.redraw(); });
  return { show() { if (demo) placeBook(); order(false); } };
}

/* the book window beside the drawing: its mid row at the drawing's middle height, where the landscape holds the head's
   price, with as many levels a side (rows of 20 px, up to 8) as fit 16 px inside the drawing's top. Hidden (phones,
   tablets), or in a window too short to centre it, it holds nothing and the drawing keeps its own range */
function placeBook() {
  const H = els.land.clientHeight, top0 = els.land.offsetTop;
  if (!els.book.offsetParent || !H) { book.pin = null; return; }
  const rows = Math.max(3, Math.min(8, Math.floor((H / 2 - bookBox(0).mid - 16) / 20))), b = bookBox(rows);
  const top = Math.max(top0, Math.round(top0 + H / 2 - b.mid)), pin = top + b.mid - top0;
  Object.assign(els.book.style, { top: `${top}px`, height: `${b.h}px` });
  book = { rows, pin: Math.abs(pin / H - 0.5) <= 0.15 ? pin : null };
}

/* the two panels, on one scale; a new pick draws itself in over a second and a half */
let anim = 0;
function order(animate) {
  if (!demo || !els.bt.isConnected) return;
  const run = demo.orders[`${size}-${pace}`];
  const sc = orderScale(run);
  els.cbt.textContent = bp(run.sides.backtest.cost_bp);
  els.cgf.textContent = bp(run.sides.greyfin.cost_bp);
  /* the punchline, from the recorded numbers of the order on screen */
  /* data-metric: the demo order's own recorded cost (scripts/copy_check.py lets a graded strategy's own number show) */
  put(els.cap, ...tx("home", "punch", { qty: int(run.qty), usd: `$${Number(run.notional_usd.toPrecision(3)).toLocaleString("en-US")}`,
    bt: h("b", { "data-metric": "score" }, `${bp(run.sides.backtest.cost_bp)} bp`),
    gf: h("b", { "data-metric": "score" }, `${bp(run.sides.greyfin.cost_bp)} bp`) }));
  cancelAnimationFrame(anim);
  /* the session is 5 minutes and each chart runs a minute past it: a dashed rule marks the end */
  const o = { unit: t("home", "min", { n: "" }).trim(), end: 5 * 60000 };
  const paint = (p) => { drawOrder(els.bt, run, "backtest", sc, p, o); drawOrder(els.gf, run, "greyfin", sc, p, o); };
  if (!animate || reducedMotion()) { paint(1); return; }
  const t0 = performance.now();
  const step = (now) => { const p = Math.min(1, (now - t0) / 1500); paint(1 - (1 - p) ** 3); if (p < 1) anim = requestAnimationFrame(step); };
  anim = requestAnimationFrame(step);
}

/* the plug-in block: Python, Claude Code (MCP) and OpenAI tools, from the Connect snippets */
async function snippets() {
  const cat = can("outside/connect/snippets.json") ? await data("outside/connect/snippets.json") : null;
  const tabs = [["python-short", "Python"], ["claude-code", "Claude Code"], ["openai-short", "OpenAI"]].filter(([id]) => cat && cat.snippets[id]);
  if (!tabs.length) return null;
  const pre = h("pre", { tabindex: "0" }, h("code", {}));
  const show = (id) => { pre.firstChild.textContent = snippetText(cat.snippets[id].text); };
  const bar = h("div", { class: "tabs", role: "tablist" }, tabs.map(([id, label], i) => h("button", { type: "button", role: "tab", "aria-selected": String(i === 0),
    onclick: (e) => { for (const b of bar.children) b.setAttribute("aria-selected", String(b === e.currentTarget)); show(id); } }, label)));
  show(tabs[0][0]);
  return fadeWide(h("div", { class: "code-tabs" }, bar, pre));
}
