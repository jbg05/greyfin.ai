/* For labs: what a lab researcher needs to see in a minute, each part a figure with at most a line of words, the
   definitions left to Docs and linked. The environments (which worlds run which task, the five levels' settings), one
   episode's clock with its reward each second adding up to the score, what an agent sees and sends; the grading
   (sessions sealed before play, the known exploits against the scorers); agents in action (a recorded language-model
   session's calls beside its market, and a model-written strategy run sealed); plugging in. Everything comes from
   outside/labs/labs.json (scripts/arena_labs.py), which names the record behind each number. */
import { h, data, can, put, snippetText, fmt, usd, int, fadeWide } from "../lib.js";
import { marketName, marketIn, task, jobRank, MAIN_JOBS, DESKS } from "../copy.js";
import { t, tx, has } from "../words.js";

const FILE = "outside/labs/labs.json";
const NS = "http://www.w3.org/2000/svg";
/* the grid's columns: the record's job ids, in the jobs' order (copy.js; a main job first, then the specialists) */
const JOB_OF = (c) => (c === "hedging-practice" ? "hedging" : c);
const TASK = Object.fromEntries(["profit", "mm", "execution", "hedging-practice"].sort((a, b) => jobRank(JOB_OF(a)) - jobRank(JOB_OF(b)))
  .map((c) => [c, () => task(JOB_OF(c)).label]));
let root, L, plug = null, narrow = false;  /* a phone draws each figure at its own width */

const s = (tag, a = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) if (v != null) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
};
const svg = (w, hh, label, cls) => s("svg", { viewBox: `0 0 ${w} ${hh}`, class: cls, role: "img", "aria-label": label });
const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}`;
const dollars = (x) => `$${fmt(x)}`;
const nb = (x) => String(x).replace(/ /g, " ");  /* a model's name never splits across two lines */
/* a hyphenated word ("held-out", "RL-trained") kept whole, so a line never ends at its hyphen */
const keep = (x) => x.split(/(\S+-\S+)/).map((p, i) => (i % 2 ? h("span", { class: "nw" }, p) : p));

export async function mount(el) {
  root = el;
  L = can(FILE) ? await data(FILE) : null;
  plug = await snippets();
  narrow = (root.clientWidth || innerWidth) < 640;
  draw();
  addEventListener("resize", () => { const n = (root.clientWidth || innerWidth) < 640; if (n !== narrow) { narrow = n; draw(); } });
  return {
    show(sub) {
      const n = (root.clientWidth || innerWidth) < 640;
      if (n !== narrow) { narrow = n; draw(); }
      if (sub === "exploits") root.querySelector(".plot.exploits")?.scrollIntoView({ block: "start" });  /* Docs links here */
    },
  };
}

function draw() {
  put(root,
    h("header", { class: "vh" },
      h("h1", {}, t("labs", "title")),
      has("labs", "lede") && h("p", { class: "lede" }, ...keep(t("labs", "lede")))),
    L && environments(), L && episode(), L && grading(), L && agents(),
    h("section", { class: "lsec" },
      h("div", { class: "lh" }, h("h2", {}, t("labs", "plug_title")),
        h("p", { class: "pl" }, ...tx("labs", "plug", { env: h("code", {}, t("labs", "plug_env")), key: h("a", { href: "#connect" }, t("labs", "plug_key")) }))),
      plug));
}

/* ------------------------------------------------------------------ environments */
function environments() {
  const E = L.environments;
  const groups = [[t("labs", "group_markets"), E.rows.filter((r) => r.family === "presets")],
                  [t("labs", "group_levels"), E.rows.filter((r) => r.level != null).sort((a, b) => a.level - b.level)],
                  [t("labs", "group_desks"), DESKS.map((d) => E.rows.find((r) => r.world === d.id)).filter(Boolean)]];
  const cols = Object.keys(TASK);
  const W = narrow ? 380 : 520, rowH = 26, gap = 22, L0 = narrow ? 124 : 150, colW = (W - L0) / cols.length;
  /* a task's name in lines: on a phone, a two-word name wider than its column takes two */
  const heads = cols.map((c) => { const x = TASK[c](); return narrow && x.length * 7 > colW - 8 && x.includes(" ") ? x.split(" ") : [x]; });
  const hl = Math.max(...heads.map((x) => x.length)), top = 44 + (hl - 1) * 15;
  const n = groups.reduce((a, [, r]) => a + r.length, 0), gh = 22;
  const H = top + n * rowH + (groups.length - 1) * gap + groups.length * gh + 8;
  const g = svg(W, H, t("labs", "aria_grid", { n, tasks: cols.map((c) => TASK[c]()).join(", ") }), "wgrid");
  heads.forEach((lines, i) => {
    const x = L0 + colW * (i + .5), e = s("text", { x, y: 18 + (hl - lines.length) * 15, class: "col", "text-anchor": "middle" });
    lines.forEach((ln, k) => e.append(s("tspan", { x, dy: k ? 15 : null }, ln)));
    g.append(e);
  });
  const nMain = cols.filter((c) => MAIN_JOBS.includes(JOB_OF(c))).length;  /* a rule between the main job and the rest */
  if (nMain && nMain < cols.length) g.append(s("line", { x1: L0 + colW * nMain, x2: L0 + colW * nMain, y1: 4, y2: H - 4, class: "sep" }));
  let y = top;
  groups.forEach(([name, rows], gi) => {
    if (gi) { g.append(s("line", { x1: 0, x2: W, y1: y - gap / 2 - 2, y2: y - gap / 2 - 2, class: "sep" })); }
    g.append(s("text", { x: 0, y: y + 12, class: "grp" }, name));
    y += gh;
    rows.forEach((r) => {
      const cy = y + rowH / 2;
      g.append(s("text", { x: 0, y: cy + 4.5, class: "row" }, r.family === "desk" ? DESKS.find((d) => d.id === r.world).name : marketName(r.world)));
      cols.forEach((c, i) => {
        const x = L0 + colW * (i + .5), st = r.tasks[c];
        g.append(st ? s("circle", { cx: x, cy, r: st === "scored" ? 6 : 5, class: `cell ${st}` })
                    : s("line", { x1: x - 4, x2: x + 4, y1: cy, y2: cy, class: "none" }));
      });
      y += rowH;
    });
    y += gap;
  });
  /* the key above the grid, so the marks are known before the rows (a task defined but not yet open to outside keys
     only while one is); beside it the levels' settings, and the desks in a line that sends a reader to Markets for
     what each holds */
  const soon = E.rows.some((r) => Object.values(r.tasks).includes("soon"));
  return h("section", { class: "lsec" },
    h("div", { class: "lh" }, h("h2", {}, t("labs", "env_title"))),
    h("div", { class: "two" },
      h("figure", { class: "plot envfig" },
        h("figcaption", {}, h("span", { class: "key" }, h("i", { class: "sw scored" }), t("labs", "key_scored")),
          h("span", { class: "key" }, h("i", { class: "sw open" }), t("labs", "key_open")),
          soon && h("span", { class: "key" }, h("i", { class: "sw soon" }), t("labs", "key_soon"))), g),
      h("div", { class: "side" },
        h("figure", { class: "plot levels" }, h("h3", {}, t("labs", "levels_title")), levelsTable(E)),
        has("labs", "dk_lede") && h("div", { class: "dk-note" }, h("h3", {}, t("labs", "dk_title")),
          h("p", { class: "lead" }, ...tx("labs", "dk_lede", { markets: h("a", { href: "#markets" }, t("labs", "env_markets")) }))))));
}

/* the levels' settings in a trader's units (scripts/arena_labs.py level_settings): a row a setting, a column a level */
function levelsTable(E) {
  const show = { move_min: (v) => fmt(v, 1), jump_every_s: (v) => (v == null ? "–" : int(v)),
                 informed: int, makers: int, noise_hz: (v) => fmt(v, 2) };
  return h("table", { class: "lvt", "aria-label": t("labs", "aria_levels") },
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("labs", "level")),
      E.levels.map((lv) => h("th", { scope: "col" }, String(lv.level))))),
    h("tbody", {}, E.settings.map((k) => h("tr", {}, h("th", { scope: "row" }, t("labs", `lv_${k}`)),
      E.levels.map((lv) => h("td", {}, show[k](lv.settings[k])))))));
}

/* ------------------------------------------------------------------ one episode */
function episode() {
  const E = L.environments, M = L.llm;
  /* the recorded episode's own clock, so the reward drawn under it lines up second for second */
  const warm = M.start_ms / 1000, session = (M.end_ms - M.start_ms) / 1000, after = (M.after_ms - M.end_ms) / 1000;
  const total = warm + session + after, W = narrow ? 400 : 1000, X = (v) => (v / total) * W;
  const tl = svg(W, 24, t("labs", "aria_clock", { warm, session, after }), "eclock");
  /* the segments a hair apart; the last runs to the end, as the reward line under it does */
  const seg = (a, b, cls) => tl.append(s("rect", { x: X(a), y: 4, width: X(b) - X(a) - (b < total ? 3 : 0), height: 14, rx: 2, class: cls }));
  seg(0, warm, "warm"); seg(warm, warm + session, "act"); seg(warm + session, total, "warm");
  const keys = [["warm", t("labs", "clock_warm", { n: warm })], ["act", t("labs", "clock_act", { n: session })],
                ["warm", t("labs", "clock_after", { n: after })]];
  /* the fields in the order the API builds them, bids and asks kept on one line together */
  const chips = (list) => h("div", { class: "chips" }, list.map((x, i) => (x === "asks" && list[i - 1] === "bids" ? null
    : x === "bids" && list[i + 1] === "asks" ? h("span", { class: "pair" }, h("code", {}, x), h("code", {}, "asks")) : h("code", {}, x))));
  return h("section", { class: "lsec" },
    h("div", { class: "lh" }, h("h2", {}, t("labs", "ep_title")), has("labs", "ep") && h("p", {}, t("labs", "ep"))),
    h("figure", { class: "plot clock-fig" }, tl, rewardSvg(W, X),
      h("figcaption", {}, h("div", { class: "ckey" }, keys.map(([c, x]) => h("span", { class: "key" }, h("i", { class: `sw ${c}` }), x))),
        h("p", { class: "note" }, t("labs", "reward_cap", { model: nb(M.model) })))),
    h("div", { class: "two io" },
      h("div", {}, h("h3", {}, t("labs", "obs"), " ", h("a", { href: "#docs-concepts-the-observation" }, t("labs", "obs_link"))), chips(E.observation)),
      h("div", {}, h("h3", {}, t("labs", "actions"), " ", h("a", { href: "#docs-concepts-tools" }, t("labs", "tools_link"))), chips(E.tools))));
}

/* the running total of the recorded episode's rewards on the clock above: flat at zero through the warm-up, a step
   each second of trading, then the terminal step (the close-out) held to the end */
function rewardSvg(W, X) {
  const M = L.llm, r = M.reward, H = narrow ? 104 : 112, pt = 14, pb = 24;
  let a = 0;
  const pts = [[M.start_ms, 0], ...r.t.map((ms, i) => [ms, (a += r.r[i] || 0)])];
  const fin = a + r.terminal;
  pts.push([M.end_ms, fin], [M.after_ms, fin]);
  const vals = pts.map((p) => p[1]), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const x = (ms) => X(ms / 1000), Y = (v) => pt + ((hi - v) / (hi - lo || 1)) * (H - pt - pb);
  const g = svg(W, H, t("labs", "aria_reward", { v: usd(M.score) }), "rw");
  g.append(s("line", { x1: x(0), x2: x(M.after_ms), y1: Y(0), y2: Y(0), class: "ax0" }));
  g.append(s("path", { d: pts.map(([ms, v], i) => `${i ? "L" : "M"}${x(ms).toFixed(1)},${Y(v).toFixed(1)}`).join(""), class: "cum" }));
  g.append(s("text", { x: x(0), y: Y(0) - 6, class: "tick" }, "$0"));
  g.append(s("text", { x: x(M.after_ms), y: Y(fin) - 8, class: "val", "text-anchor": "end" }, usd(M.score)));
  g.append(s("text", { x: x(M.start_ms), y: H - 6, class: "tick", "text-anchor": "middle" }, "0:00"));
  g.append(s("text", { x: x(M.end_ms), y: H - 6, class: "tick", "text-anchor": "middle" }, mmss(M.end_ms - M.start_ms)));
  if (!narrow) {  /* the warm-up's start and the close-out's end; a phone has no room for them beside 0:00 */
    g.append(s("text", { x: x(0), y: H - 6, class: "tick" }, `−${mmss(M.start_ms)}`));
    g.append(s("text", { x: x(M.after_ms), y: H - 6, class: "tick", "text-anchor": "end" }, mmss(M.after_ms - M.start_ms)));
  }
  return g;
}

/* ------------------------------------------------------------------ grading */
function grading() {
  const G = L.grading;
  return h("section", { class: "lsec" },
    h("div", { class: "lh" }, h("h2", {}, t("labs", "grading_title")),
      has("labs", "grading") && h("p", {}, ...tx("labs", "grading", { run: h("a", { href: "#docs-rules-a-scored-run" }, t("labs", "grading_run")) }))),
    sealFig(G.seal),
    exploitsFig(G));
}

function sealFig(seal) {
  /* the order of events with the time between each (the audit's clock); each gap drawn by its length, but never
     shorter than the room its two end labels need side by side, so a gap drawn longer than its share is a short one
     and a gap drawn shorter than its share carries a break mark */
  const steps = [[t("labs", "seal_sealed"), 0], [t("labs", "seal_first"), seal.first_s], [t("labs", "seal_last"), seal.last_s], [t("labs", "seal_opened"), seal.opened_s]];
  const dur = (sec) => (sec < 90 ? t("labs", "dur_s", { n: Math.round(sec) }) : t("labs", "dur_min", { n: Math.round(sec / 60) })), last = steps.length - 1;
  const label = steps.map(([n, v]) => t("labs", "seal_at", { name: n, t: mmss(v * 1000) })).join(", ");
  const gaps = steps.slice(1).map(([, v], i) => Math.max(1, v - steps[i][1])), tot = gaps.reduce((a, b) => a + b, 0);
  /* labels sit under the nodes: the first from its node rightwards, the last leftwards, the middle ones centred
     (about 7.2 units a character at 13px) */
  const wide = (i) => steps[i][0].length * 7.2, right = (i) => (i === 0 ? wide(i) : i === last ? 0 : wide(i) / 2);
  const left = (i) => (i === 0 ? 0 : i === last ? wide(i) : wide(i) / 2);
  const minF = gaps.map((_, i) => Math.max(0.12, (right(i) + left(i + 1) + 24) / 984));
  /* every short gap drawn at the widest one's floor, so none looks longer than one it is shorter than; a long gap that
     would come out under that floor joins them */
  const small = gaps.map((x, i) => x / tot < minF[i]);
  let frac;
  for (;;) {
    if (small.every(Boolean)) { frac = gaps.map(() => 1 / gaps.length); break; }
    const floor = Math.max(0, ...minF.filter((_, i) => small[i])), rest = 1 - floor * small.filter(Boolean).length;
    const bigTot = gaps.filter((_, i) => !small[i]).reduce((a, b) => a + b, 0) || 1;
    frac = gaps.map((x, i) => (small[i] ? floor : (x / bigTot) * rest));
    const more = frac.findIndex((f, i) => !small[i] && f < floor);
    if (more < 0) break;
    small[more] = true;
  }
  const cut = gaps.map((x, i) => frac[i] < x / tot - 0.02);
  const at = [0]; frac.forEach((f, i) => at.push(at[i] + f));
  const brk = (g2, x, y, vertical) => g2.append(
    s("rect", vertical ? { x: x - 3, y: y - 3, width: 6, height: 5, class: "brk-gap" } : { x: x - 2, y: y - 3, width: 5, height: 6, class: "brk-gap" }),
    s("path", { class: "brk", d: vertical
      ? `M${x - 6},${y - 1}l12,-4M${x - 6},${y + 4}l12,-4` : `M${x - 4},${y + 6}l4,-12M${x + 1},${y + 6}l4,-12` }));
  let g;
  if (narrow) {  /* top to bottom, the time between steps beside the line; the shortest gap still fits a node's
                   name, the time and the next name (about 50 units) */
    const tall = Math.max(54 * last, 50 / Math.min(...frac)), Y = (i) => 10 + at[i] * tall;
    g = svg(340, Y(last) + 12, label, "seal");
    g.append(s("line", { x1: 8, x2: 8, y1: Y(0), y2: Y(last), class: "ax0" }));
    g.append(s("line", { x1: 8, x2: 8, y1: Y(1), y2: Y(2), class: "play" }));
    steps.forEach(([name], i) => {
      g.append(s("circle", { cx: 8, cy: Y(i), r: 5, class: "node" }));
      g.append(s("text", { x: 26, y: Y(i) + 5, class: "tl" }, name));
      if (i) g.append(s("text", { x: 26, y: (Y(i - 1) + Y(i)) / 2 + 4, class: "tick" }, dur(steps[i][1] - steps[i - 1][1])));
      if (i && cut[i - 1]) brk(g, 8, (Y(i - 1) + Y(i)) / 2, true);
    });
  } else {
    const W = 1000, X = (i) => 8 + at[i] * (W - 16);
    g = svg(W, 86, label, "seal");
    g.append(s("line", { x1: X(0), x2: X(last), y1: 34, y2: 34, class: "ax0" }));
    g.append(s("line", { x1: X(1), x2: X(2), y1: 34, y2: 34, class: "play" }));
    steps.forEach(([name], i) => {
      const anchor = i === 0 ? "start" : i === last ? "end" : "middle";
      g.append(s("circle", { cx: X(i), cy: 34, r: 5, class: "node" }));
      g.append(s("text", { x: X(i), y: 66, class: "tl", "text-anchor": anchor }, name));
      if (i) g.append(s("text", { x: (X(i - 1) + X(i)) / 2, y: 22, class: "tick", "text-anchor": "middle" }, dur(steps[i][1] - steps[i - 1][1])));
      if (i && cut[i - 1]) brk(g, (X(i - 1) + X(i)) / 2, 34, false);
    });
  }
  return h("figure", { class: "plot seal-fig" },
    h("div", { class: "big" }, h("b", {}, int(seal.sessions)), h("span", {}, ...keep(t("labs", "seal_big")))),
    h("div", {}, g));
}

/* the exploits against the scorers: a row each, a column for each market and task they ran on, a mark in every cell
   (what each exploit does on a pointer resting on its name). Marks, not words, so twelve rows of four cells read at a
   glance; each mark names its outcome to a screen reader, and the key lists only the outcomes that occur. */
const XMARK = { barred: "×", below: "○", beat: "●" };
function exploitsFig(G) {
  const cells = G.exploit_cells.map((k) => k.split("|"));
  const worlds = [...new Set(cells.map(([w]) => w))];
  const job = (j) => t("labs", { mm: "x_mm", execution: "x_exec", profit: "x_profit" }[j]);
  const seen = new Set(G.exploits.flatMap((x) => G.exploit_cells.map((k) => x.cells[k] && x.cells[k].out)));
  const keyText = (o) => (o === "barred" ? tx("labs", "x_key_barred", { conduct: h("a", { href: "#docs-rules-conduct" }, t("labs", "x_conduct")) })
    : [t("labs", `x_key_${o}`)]);
  return h("figure", { class: "plot exploits" },
    h("h3", {}, t("labs", "x_title")),
    h("div", { class: "xt-wrap" }, h("table", { class: cells.length > 4 ? "xt wide" : "xt", "aria-label": t("labs", "aria_x") },
      h("thead", {},
        h("tr", { class: "xw" }, h("td", {}), worlds.map((w) => h("th", { scope: "colgroup", colspan: String(cells.filter(([x]) => x === w).length) }, marketName(w)))),
        h("tr", {}, h("td", {}), cells.map(([, j]) => h("th", { scope: "col" }, job(j))))),
      h("tbody", {}, G.exploits.map((x) => h("tr", {},
        h("th", { scope: "row", title: has("labs", `x_desc_${x.id}`) ? t("labs", `x_desc_${x.id}`) : null }, x.label),
        G.exploit_cells.map((k) => {
          const o = x.cells[k] && x.cells[k].out;
          return h("td", { class: o || null }, XMARK[o] ? h("span", { role: "img", "aria-label": t("labs", `x_cell_${o}`) }, XMARK[o]) : "–");
        })))))),
    h("p", { class: "xkey" }, ["barred", "below", "beat"].filter((o) => seen.has(o)).map((o) =>
      h("span", { class: "key" }, h("b", { class: o }, XMARK[o]), ...keyText(o)))),
    /* one note (beside the table at a desk's width): the sessions behind the marks, then the exploits written for
       profit alone, a sentence since they ran on profit only and would be a row of dashes in every other column */
    h("p", { class: "xnote" }, G.profit ? t("labs", "x_note_profit", { n: int(G.exploit_sessions), np: int(G.profit.sessions) })
      : t("labs", "x_note", { n: int(G.exploit_sessions) }),
      G.profit && G.profit.own.run > 0 ? [" ", t("labs", G.profit.own.beat ? "x_own_some" : "x_own_none",
        { k: int(G.profit.own.cases), c: int(G.profit.own.barred), r: int(G.profit.own.run), b: int(G.profit.own.beat) })] : []));
}

/* ------------------------------------------------------------------ agents in action */
function agents() {
  const M = L.llm, C = L.code;
  return h("section", { class: "lsec" },
    h("div", { class: "lh" }, h("h2", {}, t("labs", "agents_title"))),
    h("div", { class: "llm" },
      h("div", { class: "llm-head" },
        h("h3", {}, t("labs", "llm_title", { model: nb(M.model), qty: int(M.qty), market: marketIn(M.world) })),
        h("p", { class: "res" }, t("labs", "llm_res", { v: usd(M.score), value: `$${int(M.value)}`,
          bp: fmt(-M.score / M.value * 1e4, 1), fbp: fmt(M.fees / M.value * 1e4, 1) })),
        llmBeside(M)),
      h("div", { class: "llm-body" }, llmSvg(M), turnList(M))),
    h("div", { class: "codetrack" },
      h("div", { class: "llm-head" },
        h("h3", {}, t("labs", "code_title", { model: nb(C.model) })),
        /* its cost a lot in cents beside the market's usual spread, so the number reads without another agent's */
        h("p", { class: "res" }, ...keep(t("labs", "code_res", { n: int(C.sessions), qty: int(C.qty), market: marketIn(C.world), v: usd(C.mean),
          c: fmt(-C.mean / C.qty * 100, 1), s: int(C.spread_ticks * C.tick * 100) }))),
        codeBeside(C)),
      strategy(C)));
}

/* an agent's result beside its baselines (j35's floor, amended Dec 6: a baseline only beside an agent's own result,
   named by what it does): the agent's row first, then each baseline played on the same sessions */
function beside(label, head, rows) {
  return h("table", { class: "cmp", "aria-label": label },
    h("thead", {}, h("tr", {}, head.map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", {}, rows.map((r, i) => h("tr", { class: i ? null : "me" }, h("th", { scope: "row" }, r[0]), r.slice(1).map((v) => h("td", {}, v))))));
}

/* the recorded session beside a simple rule-based trader and doing nothing on the same session, each also in cents per
   $100 of the order */
function llmBeside(M) {
  const B = M.beside || {}, per = (v) => fmt(-v / M.value * 1e4, 1);
  const rows = [[nb(M.model), M.score], [t("labs", "cmp_rule"), B.rule_based], [t("labs", "cmp_idle"), B.doing_nothing]]
    .filter(([, v]) => v != null).map(([n, v]) => [n, usd(v), per(v)]);
  return rows.length < 2 ? null : beside(t("labs", "aria_cmp_llm"), [t("labs", "cmp_same"), t("labs", "cmp_score"), t("labs", "cmp_cents")], rows);
}

/* the strategy file's average beside the rule-based trader and random orders on the same sessions, then its lead over
   the rule with that lead's interval and the interval's level (29 in 30: the season's 9 in 10 shared over the models
   compared) */
function codeBeside(C) {
  const B = C.beside || {}, L = C.lead;
  const rows = [[nb(C.model), C.mean], [t("labs", "cmp_rule"), B.rule_based], [t("labs", "cmp_random"), B.random_orders]]
    .filter(([, v]) => v != null).map(([n, v]) => [n, usd(v)]);
  if (rows.length < 2) return null;
  if (L && L.ci) rows.push([t("labs", "cmp_lead"), usd(L.mean)]);
  const n = L && L.ci && L.level ? Math.round(1 / (1 - L.level)) : 0;
  return [beside(t("labs", "aria_cmp_code", { n: int(C.sessions) }), [t("labs", "cmp_held", { n: int(C.sessions) }), t("labs", "cmp_avg")], rows),
    n > 1 ? h("p", { class: "note" }, t("labs", "cmp_level", { k: n - 1, n, lo: usd(L.ci[0]), hi: usd(L.ci[1]) })) : null];
}

/* the model's code: its act() without comments, or the whole file; lines kept as written (a wrapped line of Python
   reads as a nested block), so a narrow screen scrolls the block sideways */
function strategy(C) {
  const code = h("code", {});
  const btn = h("button", { type: "button", class: "strat-tg", "aria-expanded": "false" });
  const show = (full) => {
    put(code, (full ? C.code : C.excerpt || C.code).replace(/\n+$/, "").split("\n").map((ln) =>
      h("span", { class: "cl", style: `--i:${ln.length - ln.trimStart().length}` }, ln)));
    btn.textContent = t("labs", full ? "strat_only" : "strat_full");
    btn.setAttribute("aria-expanded", String(full));
  };
  btn.onclick = () => show(btn.getAttribute("aria-expanded") !== "true");
  show(false);
  return fadeWide(h("div", { class: "strat-box" }, h("div", { class: "strat-frame" }, h("pre", { class: "strat", tabindex: "0" }, code)),
    C.excerpt ? h("p", { class: "strat-ft" }, btn) : null));
}

/* the session in dollars: the price with and without the model, and the model's fills summed between one turn and the
   next (as in the calls' Filled column), sized by lots */
function llmSvg(M) {
  const W = narrow ? 400 : 760, H = narrow ? 240 : 300, pl = 64, pr = 16, pt = 14, pb = 34;
  const ys = [...M.mid, ...M.twin, ...M.fills.map((f) => f[1])].filter((v) => v != null);
  /* from a gridline under the lowest price to one over the highest, so no line runs past the labelled prices */
  const lo0 = Math.min(...ys) - 0.01, hi0 = Math.max(...ys) + 0.01;
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].find((x) => (hi0 - lo0) / x <= 6) || 1;
  const lo = Math.floor(lo0 / step + 1e-9) * step, hi = Math.ceil(hi0 / step - 1e-9) * step;
  const X = (ms) => pl + ((ms - M.start_ms) / (M.end_ms - M.start_ms)) * (W - pl - pr), Y = (v) => pt + ((hi - v) / (hi - lo)) * (H - pt - pb);
  const g = svg(W, H, t("labs", "aria_llm", { model: M.model }), "llm-cv");
  for (let k = Math.round(lo / step); k * step <= hi + 1e-9; k++) {
    const v = k * step;
    g.append(s("line", { x1: pl, x2: W - pr, y1: Y(v), y2: Y(v), class: "grid" }));
    g.append(s("text", { x: pl - 8, y: Y(v) + 4, class: "tick", "text-anchor": "end" }, dollars(v)));
  }
  const line = (arr, cls) => {
    let d = "";
    arr.forEach((v, i) => { if (v == null || M.t[i] > M.end_ms) return; d += `${d ? "L" : "M"}${X(M.t[i]).toFixed(1)},${Y(v).toFixed(1)}`; });
    g.append(s("path", { d, class: cls }));
  };
  line(M.twin, "twin"); line(M.mid, "mid");
  const t0 = M.turns.length ? M.turns[0].t_ms : M.start_ms, per = M.turns.length > 1 ? M.turns[1].t_ms - t0 : M.fill_ms;
  const fills = bucket(M.fills, per, t0), maxq = Math.max(1, ...fills.map((f) => f[2]));
  fills.forEach((f) => g.append(s("circle", { cx: X(f[0]), cy: Y(f[1]), r: (2.5 + 5 * Math.sqrt(f[2] / maxq)).toFixed(2), class: "fill-dot" })));
  for (let ms = M.start_ms; ms <= M.end_ms; ms += 60000) g.append(s("text", { x: X(ms), y: H - 8, class: "tick", "text-anchor": "middle" }, mmss(ms - M.start_ms)));
  return h("figure", { class: "plot llm-fig" }, h("span", { class: "axis" }, t("labs", "llm_axis")), g,
    h("figcaption", {}, h("div", { class: "ckey" }, h("span", { class: "key" }, h("i", { class: "ln mid" }), t("labs", "k_price")),
      h("span", { class: "key" }, h("i", { class: "ln twin" }), t("labs", "k_twin")),
      h("span", { class: "key" }, h("i", { class: "sw fill-sw" }), t("labs", "k_fills")))));
}

/* fills summed over `ms` from `t0` (at their lots-weighted time and price); the record's own buckets are a divisor of it */
function bucket(fills, ms, t0 = 0) {
  const out = new Map();
  for (const [tm, p, q] of fills) {
    const k = Math.floor((tm - t0) / ms), b = out.get(k) || [0, 0, 0];
    b[0] += tm * q; b[1] += p * q; b[2] += q;
    out.set(k, b);
  }
  return [...out.values()].map(([tq, pq, q]) => [tq / q, pq / q, q]);
}

/* the turns as the model took them: each call exactly as the model sent it (prices in the ticks it saw, the arrival
   mid rebased to 10,000: markout/envs/text_env.py), a reply only where it says more than "ok"; the turns at the end with
   no calls in one row */
function turnList(M) {
  const rows = [];
  for (const tr of M.turns) {
    const prev = rows[rows.length - 1];
    if (!tr.calls.length && prev && prev.idle) { prev.to = tr.t_ms; continue; }
    rows.push({ ...tr, idle: !tr.calls.length, to: tr.t_ms });
  }
  /* lots filled between a turn and the next, so the orders add up to the order's size */
  const ends = rows.map((tr, i) => (i + 1 < rows.length ? rows[i + 1].t_ms : M.after_ms));
  const filled = (a, b) => M.fills.reduce((n, f) => n + (f[0] >= a && f[0] < b ? f[2] : 0), 0);
  const list = h("ol", { class: "turns" }, rows.map((tr, i) => {
    const acted = tr.calls.some((c) => !c.startsWith("wait"));
    const when = tr.to > tr.t_ms ? `${mmss(tr.t_ms - M.start_ms)}–${mmss(tr.to - M.start_ms)}` : mmss(tr.t_ms - M.start_ms);
    const said = tr.answers.filter((a) => !/^ok\b/.test(a));
    return h("li", { class: acted ? "act" : tr.idle ? "idle" : "" }, h("span", { class: "t" }, when),
      h("span", { class: "c" }, tr.idle ? h("span", { class: "none" }, t("labs", "turn_idle"))
        : tr.calls.map((c) => h("code", {}, c.trim()))),
      acted ? h("span", { class: "f" }, int(filled(tr.t_ms, ends[i]))) : null,
      said.length ? h("span", { class: "a" }, said.join("; ")) : null);
  }));
  return h("div", { class: "turns-box" }, h("div", { class: "turns-hd" }, ["turns_t", "turns_c", "turns_f"].map((k) => h("span", {}, t("labs", k)))), list,
    h("p", { class: "note" }, t("labs", "calls_note")));
}

/* ------------------------------------------------------------------ plug in */
async function snippets() {
  const cat = can("outside/connect/snippets.json") ? await data("outside/connect/snippets.json") : null;
  const tabs = [["rl-vector-short", t("labs", "tab_vector")], ["python-short", t("labs", "tab_python")], ["claude-code", t("labs", "tab_mcp")]].filter(([id]) => cat && cat.snippets[id]);
  if (!tabs.length) return null;
  const pre = h("pre", { tabindex: "0" }, h("code", {}));
  const show = (id) => { pre.firstChild.textContent = snippetText(cat.snippets[id].text); };
  const bar = h("div", { class: "tabs", role: "tablist" }, tabs.map(([id, label], i) => h("button", { type: "button", role: "tab", "aria-selected": String(i === 0),
    onclick: (e) => { for (const b of bar.children) if (b.tagName === "BUTTON") b.setAttribute("aria-selected", String(b === e.currentTarget)); show(id); } }, label)));
  show(tabs[0][0]);
  return h("div", { class: "plug" }, fadeWide(h("div", { class: "code-tabs" }, bar, pre)));
}
