/* Watch: a run played back (greyfin-replay/1, j24's format), as a desk would read it. Two lists above the player:
   the visitor's own runs (practice sessions their agent scored, kept by the service: GET /v1/replays; and their scored
   runs' results, which are sealed and not played back) and a few labelled examples (sources.json `examples`: j33's
   showcase, Greyfin's execution agent on each of the three markets; no reference or baseline agent shows here), set
   out by task. The main chart is the price over the book (bids and offers in their own hues,
   one band a side), the same session without the agent as a grey line under the mid, and the agent's fills (bought in
   the bid hue, sold in the offer hue). Under it the agent's position and profit on the same clock; one playhead runs
   through all three. Beside it the book at the playhead (the agent's own resting lots solid) and the run's result. A
   desk session (several books) shows each book's price as a change from the open, the held book in the accent, and
   the desk's value hedged and unhedged. */
import { h, data, call, watchIndexes, put, fmt, int, usd, slug, unslug, seg, MODE, APIError, errorLine, reduced } from "../lib.js";
import { agentName, marketName, marketIn, task, jobRank } from "../copy.js";
import { prepareHero, drawLandscape, fit, tokens, rgba } from "../charts.js";
import { t, tx } from "../words.js";

let root, names, eps = [], E = null, els = {}, tab = null, mine = null;
const S = { t: 0, playing: false, raf: 0, last: 0, speed: "normal" };
const SPEEDS = { slow: 120, normal: 40, fast: 15 };  /* seconds to play a whole session */
const ORDER = ["presets/liquid", "presets/thin", "presets/volatile"];
const WHO = ["house_exec"];  /* the examples' agents in this order; any other after them */
/* Docs' section on how a session is scored: the close-out, execution's unbought lots and the two quoting levels */
const DOCS = "#docs-rules-market-making-and-execution";

export async function mount(el) {
  root = el;
  names = await data("outside/names.json");
  for (const w of await watchIndexes()) for (const e of w.episodes) if (!eps.some((x) => x.id === e.id)) eps.push(e);
  els.tabs = seg([["yours", t("watch", "tab_yours")], ["examples", t("watch", "tab_examples")]], "examples", (v) => { location.hash = `#watch/${v}`; }, t("watch", "tabs_label"));
  els.tabs.classList.add("tabs");
  els.line = h("p", { class: "lede" });
  els.list = h("div", { class: "runs" });
  els.yours = h("div", { class: "yours" });
  els.title = h("h2", { class: "run-title" });
  els.sub = h("p", { class: "run-sub" });
  els.cv = h("canvas", { class: "watch-cv", role: "img", "aria-label": t("watch", "aria_cv") });
  els.play = h("button", { type: "button", class: "play", onclick: () => play(!S.playing) }, h("i", { "aria-hidden": "true" }), h("span", {}, t("watch", "play")));
  els.speed = seg(["slow", "normal", "fast"].map((v) => ({ v, label: t("watch", v), title: t("watch", "speed_tip", { s: clock(SPEEDS[v] * 1000) }) })), S.speed, (v) => { S.speed = v; }, t("watch", "speed"));
  els.scrub = h("input", { type: "range", min: "0", max: "1000", value: "1000", "aria-label": t("watch", "time"), class: "scrub",
                           oninput: () => { S.t = E.t0 + (els.scrub.value / 1000) * (E.t1 - E.t0); draw(); } });
  els.clock = h("span", { class: "clock" }, els.now = h("span"), els.of = h("span", { class: "of" }));
  els.key = h("p", { class: "key-line" });
  els.sizes = h("span", { class: "kg sizes" });
  els.pos = h("canvas", { class: "strip", role: "img", "aria-label": t("watch", "aria_pos") });
  els.pnl = h("canvas", { class: "strip", role: "img", "aria-label": t("watch", "aria_pnl") });
  els.posL = h("span", { class: "lab" }); els.pnlL = h("span", { class: "lab" });
  els.ladder = h("div", { class: "ladder", "aria-label": t("watch", "aria_book") });
  els.stats = h("dl", { class: "stats" });
  els.beside = h("div", { class: "beside" });
  els.player = h("div", { class: "player" },
    h("div", { class: "run-head" }, els.title, els.sub),
    h("div", { class: "watch-grid" },
      h("figure", { class: "watch" }, els.cv, els.key,
        h("div", { class: "strips" }, h("div", {}, els.posL, els.pos), h("div", {}, els.pnlL, els.pnl)),
        els.transport = h("div", { class: "transport" }, els.play, els.speed, els.scrub, els.clock)),
      h("aside", { class: "side" }, els.ladder, h("div", { class: "res" }, h("p", { class: "lab res-h" }, t("watch", "result")), els.stats))),
    els.beside);
  put(root,
    h("header", { class: "vh" }, h("h1", {}, t("watch", "title")), els.line),
    h("div", { class: "picks", hidden: MODE === "preview" }, els.tabs),
    els.yours, els.list, els.player);
  addEventListener("themechange", draw);
  addEventListener("resize", draw);
  /* on a phone the play bar sticks to the bottom of the screen; its top rule shows only while it is stuck there, on
     screen above its own place in the page */
  new IntersectionObserver(([e]) => els.transport.classList.toggle("stuck",
    e.isIntersecting && e.intersectionRatio < 1 && e.boundingClientRect.top > (e.rootBounds ? e.rootBounds.top : 0)),
  { threshold: [1], rootMargin: "0px 0px -1px 0px" }).observe(els.transport);
  document.addEventListener("visibilitychange", () => { if (document.hidden) play(false); });
  return { show };
}

/* #watch: the visitor's runs when they have any, else the examples; #watch/yours, #watch/examples; #watch/r/<replay id>
   one of theirs; #watch-<episode> one recorded episode (an example, or for a Greyfin key any it may read) */
async function show(sub) {
  if (MODE === "preview") tab = "examples";  /* a preview has no service, so no sessions of the visitor's own */
  else if (sub === "yours" || sub.startsWith("r/")) tab = "yours";
  else if (sub) tab = "examples";
  else tab = tab || ((await theirs()).replays.length ? "yours" : "examples");
  root.dataset.tab = tab;
  els.tabs.set(tab);
  put(els.line, t("watch", tab === "yours" ? "lede_yours" : "lede_examples"));
  if (tab === "yours") return yours(sub.startsWith("r/") ? sub.slice(2) : null);
  return examples(sub && sub !== "examples" ? unslug(sub) : null);
}

const JOB = (j) => (j === "hedging-practice" ? "hedging" : j);
const where = (world, job) => t("watch", "row_where", { market: marketName(world), task: task(job).label.toLowerCase() });
const who = (a) => { const i = WHO.indexOf(a); return i < 0 ? WHO.length : i; };
/* the session's market in its title, linked to Markets, which says what the market is */
const toMarkets = (w) => h("a", { href: "#markets" }, marketIn(w));
/* where an example played; an execution row also gives its order's size (the index's qty and value at the arrival
   mid), so its score reads against it */
const rowMarket = (e) => (JOB(e.job) === "execution" && e.qty && e.notional
  ? t("watch", "row_size", { market: marketName(e.world), n: int(e.qty), v: `$${int(Math.round(e.notional / 100) * 100)}` })
  : marketName(e.world));
const examplesList = () => eps.filter((e) => e.example)
  .sort((a, b) => jobRank(JOB(a.job)) - jobRank(JOB(b.job)) || (ORDER.indexOf(a.world) + 9) % 9 - (ORDER.indexOf(b.world) + 9) % 9
    || who(a.agent) - who(b.agent) || String(a.agent).localeCompare(String(b.agent)));

/* ---------------------------------------------------------------- examples */
async function examples(id) {
  els.yours.hidden = true;
  els.list.hidden = false;
  const list = examplesList();
  const row = eps.find((e) => e.id === id) || list[0];
  if (!row) { els.player.hidden = true; put(els.list, h("p", { class: "quiet empty" }, t("watch", "no_examples"))); return; }
  /* one group a task, in the jobs' order: its name, then its rows (a score means something different in each task;
     the result's Score links to Docs for what) */
  const groups = [];
  for (const e of list) { const j = JOB(e.job), g = groups.find((x) => x.job === j); if (g) g.rows.push(e); else groups.push({ job: j, rows: [e] }); }
  put(els.list, cols(t("watch", "col_agent"), t("watch", "col_market")), groups.map((g) => [
    h("p", { class: "grp" }, h("b", {}, task(g.job).label)),
    h("div", { role: "list" }, g.rows.map((e) => runRow(agentName(e.agent, names, e.label), rowMarket(e),
      e.score, e.id === row.id, () => { location.hash = `#watch-${slug(e.id)}`; })))]));
  if (E && E.key === row.id) { draw(); return; }
  await openDoc(await data(row.file), row.id,
    tx("watch", "example_title", { agent: agentName(row.agent, names, row.label), market: toMarkets(row.world) }), "", row);
}

const cols = (first, second = t("watch", "col_run")) => h("div", { class: "run cols", "aria-hidden": "true" },
  h("span", {}, first), h("span", { class: "where" }, second), h("span", { class: "num" }, t("watch", "col_score")));

function runRow(name, where, score, on, go) {
  return h("button", { type: "button", class: "run", role: "listitem", "aria-pressed": String(on), onclick: go },
    h("b", {}, name), h("span", { class: "where" }, where), h("span", { class: "num" }, score == null ? "" : usd(score)));
}

/* ---------------------------------------------------------------- the visitor's own runs */
async function theirs() {
  if (mine) return mine;
  if (MODE === "preview") return (mine = { replays: [], runs: [], off: true });
  try {
    const [r, s] = await Promise.all([call("GET", "/v1/replays"), call("GET", "/v1/arena/runs").catch(() => ({ runs: [] }))]);
    mine = { replays: r.replays || [], runs: (s.runs || []).filter((x) => x.status === "done" && x.rows) };
  } catch (e) {
    mine = { replays: [], runs: [], err: e instanceof APIError ? errorLine(e) : String(e) };
  }
  setTimeout(() => { mine = null; }, 15000);  /* a run scored meanwhile shows on the next visit */
  return mine;
}

const when = (t) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

async function yours(rid) {
  els.list.hidden = true;
  els.yours.hidden = false;
  const m = await theirs();
  if (!m.replays.length) {
    els.player.hidden = true;
    put(els.yours, h("div", { class: "empty-state" },
      h("p", {}, m.err ? m.err : t("watch", "empty_none")),
      h("p", {}, h("a", { class: "btn", href: "#connect" }, t("watch", "btn_connect")), " ", h("a", { href: "#watch/examples" }, t("watch", "link_example")))),
      scored(m.runs));
    return;
  }
  const row = m.replays.find((r) => r.replay_id === rid) || m.replays[0];
  put(els.yours, h("div", { class: "runs", role: "list" }, cols(t("watch", "col_when")), m.replays.map((r) => runRow(when(r.created),
    where(r.world, JOB(r.job)), r.score, r.replay_id === row.replay_id,
    () => { location.hash = `#watch/r/${r.replay_id}`; }))), scored(m.runs));
  if (E && E.key === row.replay_id) { draw(); return; }
  try {
    await openDoc(await call("GET", `/v1/replays/${row.replay_id}`), row.replay_id,
      tx("watch", "your_title", { market: toMarkets(row.world) }),
      t("watch", "your_sub", { when: when(row.created) }));
  } catch (e) {
    els.player.hidden = true;
    els.yours.append(h("p", { class: "err" }, e instanceof APIError ? errorLine(e) : String(e)));
  }
}

/* scored runs play sealed sessions, so they have a result and nothing to play back */
function scored(runs) {
  const rows = runs.flatMap((r) => (r.rows.cells || []).flatMap((c) => c.rows.filter((x) => x.row.includes(".") && x.raw_mean != null)
    .map((x) => ({ who: x.row.split(".").pop(), where: where(c.world, c.job === "market_making" ? "mm" : c.job), x, at: r.finished }))));
  if (!rows.length) return null;
  return h("div", { class: "scored" }, h("h3", {}, t("watch", "scored_title")),
    h("p", { class: "note" }, t("watch", "scored_note")),
    h("dl", {}, rows.map((r) => h("div", {}, h("dt", {}, `${r.who}, ${r.where}`), h("dd", { class: "num" }, t("watch", "scored_value", { v: usd(r.x.raw_mean) }))))));
}

/* ---------------------------------------------------------------- the player */
/* a session opens playing from its start, so arriving on Watch shows a run as it happens; under reduced motion it
   opens still, the whole session drawn */
async function openDoc(doc, key, title, sub, row = null) {
  play(false);
  els.player.hidden = false;
  put(els.title, title);
  els.sub.textContent = sub;
  E = doc.books ? multi(doc) : single(doc);
  E.key = key;
  E.row = row;
  S.t = E.t1;
  result();
  draw();
  if (!reduced) play(true);
}

/* one book: prices in dollars, the book's levels as the landscape draws them */
function single(doc) {
  const f = doc.frames, ts = doc.world.tick_size, px = (x) => (x == null ? null : x * ts);
  const t = f.t.map((x) => x - doc.clock.start_ms);
  const P = prepareHero({ t, mid: f.mid2.map((x) => (x == null ? null : (x / 2) * ts)),
                          bids: f.bp.map((p, i) => [p.map(px), f.bq[i]]), asks: f.ap.map((p, i) => [p.map(px), f.aq[i]]) });
  const twin = f.twin_mid2 ? f.twin_mid2.map((x) => (x == null ? null : (x / 2) * ts)) : null;
  const fills = doc.agent_fills.map(([ms, side, p, q, , fee]) => ({ t: ms - doc.clock.start_ms, side, px: p * ts, q, fee }));
  const t1 = doc.clock.end_ms - doc.clock.start_ms;
  const e = { doc, P, twin, fills, ts, t, t0: 0, t1, pos: f.pos, pnl: profitPath(doc),
              exec: doc.job.kind === "execution" || JOB(doc.job.id || "") === "execution" };
  return e;
}

function multi(doc) {
  const t = doc.frames.t.map((x) => x - doc.clock.start_ms);
  const books = doc.books.map((b) => {
    const mid = b.frames.mid2.map((x) => (x == null ? null : (x / 2) * b.tick_size));
    const m0 = mid.find((x, i) => x != null && t[i] >= 0) || mid.find((x) => x != null);
    return { sym: b.symbol, held: b.role === "exposure", m0, pct: mid.map((x) => (x == null ? null : (x / m0 - 1) * 100)),
             fills: b.agent_fills.map(([ms, side, p, q]) => ({ t: ms - doc.clock.start_ms, side, v: (p * b.tick_size / m0 - 1) * 100, q })) };
  });
  const desk = doc.desk ? { t: [0, ...doc.desk.t.map((x) => x - doc.clock.start_ms)], hedged: [0, ...doc.desk.hedged], bare: [0, ...doc.desk.unhedged] } : null;
  return { doc, multi: true, t, books, desk, t0: 0, t1: doc.clock.end_ms - doc.clock.start_ms, pnl: profitPath(doc) };
}

/* the score's running total: each reward step at its time (ms from the open), the terminal step at the close */
function profitPath(doc) {
  const t = [0], v = [0];
  let c = 0;
  doc.reward.t.forEach((x, i) => { c += doc.reward.r[i]; t.push(x - doc.clock.start_ms); v.push(c); });
  if (doc.reward.terminal) { t.push(doc.clock.end_ms - doc.clock.start_ms); v.push(c + doc.reward.terminal); }
  return { t, v };
}

/* an example's result beside doing nothing on its own session, each with its cost per $100 against the arrival mid
   (j35's floor as the lead amended it, Dec 6: a baseline only beside an agent's own result, named by what it does; no
   rule-based row, since one session can't tell two strategies apart; the build's `beside`, from j33's runner) */
function beside() {
  const R = E.row || {}, B = R.beside, C = R.beside_cost || {};
  if (!B || !E.exec) return null;
  const sc = E.doc.score || {}, st = sc.stats || {}, cents = (v) => (v == null ? "" : fmt(v, 1));
  const rows = [[agentName(R.agent, names, R.label), sc.score, st.is_bps], [t("labs", "cmp_idle"), B.doing_nothing, C.doing_nothing]]
    .filter(([, v]) => v != null);
  if (rows.length < 2) return null;
  return h("table", { class: "cmp", "aria-label": t("watch", "aria_cmp") },
    h("thead", {}, h("tr", {}, [t("labs", "cmp_same"), t("labs", "cmp_score"), t("labs", "cmp_cents")].map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", {}, rows.map(([n, v, c], i) => h("tr", { class: i ? null : "me" }, h("th", { scope: "row" }, n), h("td", {}, usd(v)), h("td", {}, cents(c))))));
}

/* the session's result, as a short aligned list beside the chart */
function result() {
  const d = E.doc, sc = d.score || {}, st = sc.stats || {};
  const all = E.multi ? E.books.flatMap((b) => b.fills) : E.fills;
  const items = [];
  const net = (sc.parts || []).find((p) => p.key === "net_pnl");
  items.push([h("a", { href: E.multi ? "#docs-rules-hedging-practice-only" : DOCS }, t("watch", "r_score")), usd(sc.score)]);
  if (E.exec && st.is_bps != null) items.push([t("watch", "r_cost"), t("watch", "r_cost_v", { v: fmt(st.is_bps, 1) })]);
  /* market making: the profit after fees too when the closing charges make the score differ from it */
  else if (!E.multi && net && Math.abs(net.value - sc.score) >= 0.005) items.push([t("watch", "r_profit"), usd(net.value)]);
  items.push([t("watch", "r_trades"), int(all.length)]);
  if (!E.multi) items.push([t("watch", "r_traded"), t("watch", "lots", { n: int(all.reduce((n, f) => n + f.q, 0)) })]);
  /* fees are signed as the grader keeps them (a rebate is negative): shown as money in or out of the account */
  if (sc.fees != null) items.push([t("watch", sc.fees < 0 ? "r_rebates" : "r_fees"), usd(-sc.fees)]);
  /* positions carry their sign (+ long, − short), as the position strip does; the largest is the grader's exact
     figure, its side read from the frames */
  if (st.max_abs_position != null) {
    const side = E.pos && E.pos.length && Math.min(...E.pos) < -Math.max(...E.pos) ? -1 : 1;
    items.push([t("watch", "r_largest"), t("watch", "lots", { n: signed(side * st.max_abs_position) })]);
  }
  if (!E.multi && E.pos && E.pos.length) items.push([t("watch", "r_ending"), t("watch", "lots", { n: signed(st.end_position ?? E.pos[E.pos.length - 1]) })]);
  if (!E.exec && !E.multi) items.push(...quoting(sc));
  put(els.stats, items.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))));
  put(els.beside, beside());
  put(els.key, E.multi
    ? [[h("i", { class: "k-line held" }), t("watch", "k_held")], [h("i", { class: "k-line" }), t("watch", "k_hedge")], [h("i", { class: "k-dot" }), t("watch", "k_fills")]]
      .map((x) => h("span", { class: "key" }, ...x))
    : [[[h("i", { class: "k-line" }), t("watch", "k_price")]], [[h("i", { class: "k-line twin" }), t("watch", "k_without")]],
       [[h("i", { class: "k-sw bid" }), t("watch", "k_bids")], [h("i", { class: "k-sw ask" }), t("watch", "k_offers")]],
       /* a side's dot named only where the agent traded on that side */
       [[h("i", { class: "k-dot bid" }), t("watch", "k_bought")], [h("i", { class: "k-dot ask" }), t("watch", "k_sold")]]
         .filter((_, j) => E.fills.some((f) => (j ? f.side < 0 : f.side > 0)))]
      .filter((g) => g.length).map((g) => h("span", { class: "kg" }, g.map((x) => h("span", { class: "key" }, ...x)))),
    E.multi || !E.fills.length ? null : els.sizes);
  els.posL.textContent = E.multi ? (E.desk ? t("watch", "strip_desk") : "") : t("watch", "strip_pos");
  /* the strip is the running sum of the task's rewards, which add up to the score: in market making, cash after fees
     plus the position at the mid (the grader's equity) */
  els.pnlL.textContent = t("watch", "strip_score");
  els.pnl.setAttribute("aria-label", els.pnlL.textContent);
  els.pos.setAttribute("aria-label", E.multi ? els.posL.textContent : t("watch", "aria_pos"));
  els.pos.parentNode.hidden = E.multi && !E.desk;
  els.ladder.hidden = !!E.multi;
}

const signed = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${int(Math.abs(n))}`;

/* a market-making session's quoting rules (the grader's guard and obligation, which scale with the market): none when
   the replay predates them */
const quotes = (sc) => { const g = sc.guard || {}, o = sc.obligation || {};
  return g.kind === "quote" && o.kind === "presence" && g.min_lots_per_side != null && o.standard_lots != null ? { g, o } : null; };

/* two rows, the grader's two levels as Docs names them (the minimum, whose miss forfeits the session; the standard,
   whose miss costs a charge), each with its lots, linked to Docs for the time it needs, met or missed. No times on
   the page: an m:ss there reads as a moment in the session, and the times quoted differ by level (a quote the market
   takes counts for 1 s while it refills, at each level apart, so the 15-lot time can come out under the 29-lot one) */
function quoting(sc) {
  const q = quotes(sc), link = (s) => h("a", { href: DOCS }, s);
  if (!q) return [];
  const rows = [[link(t("watch", "r_min", { n: int(q.g.min_lots_per_side) })), t("watch", q.g.met ? "r_met" : "r_missed")]];
  if (q.o.value != null) rows.push([link(t("watch", "r_std", { n: int(q.o.standard_lots) })),
    t("watch", (q.o.shortfall ?? Math.max(0, q.o.standard - q.o.value)) > 0 ? "r_missed" : "r_met")]);
  return rows;
}

/* ---------------------------------------------------------------- playing */
function play(on) {
  if (!E) return;
  if (on && S.t >= E.t1 - 1) S.t = E.t0;
  S.playing = on;
  root.dataset.playing = on ? "yes" : "no";
  els.play.classList.toggle("on", on);
  label();
  cancelAnimationFrame(S.raf);
  if (on) { S.last = performance.now(); S.raf = requestAnimationFrame(tick); }
}
function tick(now) {
  if (root.hidden) { play(false); return; }
  const dt = Math.min(100, now - S.last); S.last = now;
  S.t = Math.min(E.t1, S.t + dt * (E.t1 - E.t0) / (SPEEDS[S.speed] * 1000));
  draw();
  if (S.t >= E.t1) { play(false); return; }
  S.raf = requestAnimationFrame(tick);
}
function label() {
  const s = t("watch", S.playing ? "pause" : S.t >= E.t1 - 1 ? "replay" : "play");
  if (els.play.lastChild.textContent !== s) els.play.lastChild.textContent = s;
}
const clock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const phone = () => els.cv.clientWidth < 600;
const gutter = () => (phone() ? 48 : 64);
/* the plots' right margin, shared by the strips and the scrub: half the last time label ("5:00" in 11 px mono) and a
   little, so it ends inside the canvas */
const right = () => Math.ceil(clock(E.t1 - E.t0).length * 3.3) + 3;

/* a busy session's fills are summed per this many ms, the shortest round number of seconds that keeps a side's dots at
   least 13 px apart on a plot `pw` px wide (5 s on a desktop, 15 s on a phone, for five minutes), so they never run
   together into a chain; 0 when each trade gets a dot of its own */
function bucketMs(n, T, pw) {
  if (n <= 400) return 0;
  return [1000, 2000, 5000, 10000, 15000, 30000].find((x) => T / x <= pw / 13) || 60000;
}

/* the bucket, the largest dot and the dots' top radius for this width; on a change, the size key is written again */
function bins(pw) {
  const per = bucketMs(E.fills.length, E.t1 - E.t0, pw), rmax = per || pw >= 500 ? 4.5 : 3.2;
  if (per === E.per && rmax === E.rmax) return;
  E.per = per; E.rmax = rmax;
  E.qmax = Math.max(1, ...dots(E, E.t1).map((d) => d.q));
  sizes();
}
/* a dot's radius: its area by lots against the session's largest dot */
const rad = (q) => 1.6 + (E.rmax - 1.6) * Math.sqrt(q / E.qmax);

/* the dots' size key: three lot counts (a tenth and a half of the largest dot, and the largest) at the chart's sizes */
function sizes() {
  const qs = [...new Set([about(E.qmax / 10), about(E.qmax / 2), E.qmax])].filter((q) => q >= 1);
  put(els.sizes, qs.map((q, i) => h("span", { class: "key" },
    h("i", { class: "k-dot sz", style: { width: `${2 * rad(q)}px`, height: `${2 * rad(q)}px` } }),
    i === qs.length - 1 ? t("watch", "lots", { n: int(q) }) : int(q))));
}

/* the agent's fills from the open up to `upTo`, one dot a trade or one a side per bucket (a busy session's trades run
   together into lines that read as quotes otherwise): lots, and their lot-weighted time and price */
function dots(e, upTo) {
  const out = new Map();
  e.fills.forEach((f, i) => {
    if (f.t > upTo || f.t < e.t0) return;
    const key = e.per ? `${f.side}:${Math.floor(f.t / e.per)}` : i;
    const d = out.get(key) || { side: f.side, q: 0, t: 0, px: 0 };
    d.q += f.q; d.t += f.t * f.q; d.px += f.px * f.q;
    out.set(key, d);
  });
  return [...out.values()];
}

/* ---------------------------------------------------------------- drawing */
function draw() {
  if (!E || root.hidden || !els.cv.clientWidth) return;
  els.scrub.value = String(Math.round(((S.t - E.t0) / (E.t1 - E.t0)) * 1000));
  els.now.textContent = clock(S.t - E.t0);
  els.of.textContent = ` / ${clock(E.t1 - E.t0)}`;
  label();
  els.player.style.setProperty("--gut", `${gutter()}px`);
  els.player.style.setProperty("--gut-r", `${right()}px`);
  strips();
  if (E.multi) return drawMulti();
  ladder();
  const k = tokens(els.cv);
  const L = gutter(), R = right(), top = 8, bot = 26;
  bins(els.cv.clientWidth - L - R);
  /* drawLandscape sets the scales and draws the mid, with its head while the session plays (at the close the line just
     ends); its own bands are off, and the book is drawn under the mid below. The y range is what is drawn (the book's
     band, the grey line and the fills) and half a tick */
  const extra = [...(E.twin || []), ...E.fills.map((f) => f.px)];
  const m = drawLandscape(els.cv, E.P, S.t, { range: [E.t0, E.t1], extra, pad: 0.01, minPad: E.ts / 2, padTop: 1,
                                               left: L, right: R, top, bottom: bot, ring: 2, levels: 1, fill: 0, line: 0,
                                               head: S.t < E.t1 - 1, priceColor: "ink", priceW: 1.5 });
  const { g, X, Y, w, h: hh } = m;
  /* price ticks over the whole plot, top to bottom (the y scale read back from the chart's own mapping) */
  const y0 = Y(0), b = Y(1) - y0, vTop = (top - y0) / b, vBot = (hh - bot - y0) / b;
  const lo = Math.min(vTop, vBot), hi = Math.max(vTop, vBot), step = niceStep((hi - lo) / 6), ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) { const y = Y(v); if (y > 14 && y < hh - 32) ticks.push([v, y]); }
  /* under what is drawn already: the grey line (under the mid, so the mid stays whole where the two agree), the
     book, then a faint rule at each price tick */
  g.save();
  g.globalCompositeOperation = "destination-over";
  twin(g, X, Y, k, L, w - R, hh - bot);
  book(g, X, Y, k, L, w - R, top, hh - bot);
  g.strokeStyle = rgba(k.ink, 0.06); g.lineWidth = 1;
  for (const [, y] of ticks) { g.beginPath(); g.moveTo(L, Math.round(y) + 0.5); g.lineTo(w - R, Math.round(y) + 0.5); g.stroke(); }
  g.restore();
  /* the fills, let past the plot's sides by a dot's width so a trade at the open or the close shows whole */
  g.save(); g.beginPath(); g.rect(L - 8, 0, w - L - R + 16, hh - bot); g.clip();
  /* fills up to the playhead: bought in the bid hue, sold in the offer hue, at the sizes the key shows (against the
     session's largest dot, so a dot keeps its size as the session plays) */
  for (const d of dots(E, S.t)) {
    g.beginPath(); g.arc(X(d.t / d.q), Y(d.px / d.q), rad(d.q), 0, Math.PI * 2);
    g.fillStyle = rgba(d.side === 1 ? k.bidDot : k.askDot, 0.92); g.fill();
    g.lineWidth = 1; g.strokeStyle = rgba(k.bg, 0.85); g.stroke();
  }
  g.restore();
  playhead(g, X(S.t), top, hh - bot, k);
  g.fillStyle = k.ink3; g.font = `11px ${k.num}`; g.textBaseline = "middle"; g.textAlign = "right";
  for (const [v, y] of ticks) g.fillText(v.toFixed(decimals(step)), L - (phone() ? 7 : 10), y);
  minutes(g, X, hh - 18);
}

/* the book under the mid: one band a side, from the mid out to where the first {n} lots rested (prepareHero's third
   line), offers above and bids below, over the plot's own box, its fill the figure's --book (the key's swatches use it
   too). No edge line: the mid, the grey line and the dots stay the only lines on it */
function book(g, X, Y, k, x0, x1, y0, y1) {
  const P = E.P, cs = getComputedStyle(els.cv);
  const fill = Number(cs.getPropertyValue("--book")) || 0.2;
  const at = [];
  for (let i = 0; i < P.t.length; i++) if (P.t[i] >= E.t0 && P.t[i] <= E.t1) at.push(i);
  g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  for (const [side, col] of [[P.ask, k.landAsk], [P.bid, k.landBid]]) {
    const out = side[2], inn = P.midS, ok = at.filter((i) => out[i] != null && inn[i] != null);
    if (ok.length < 2) continue;
    g.beginPath();
    ok.forEach((i, n) => (n ? g.lineTo(X(P.t[i]), Y(out[i])) : g.moveTo(X(P.t[i]), Y(out[i]))));
    for (let n = ok.length - 1; n >= 0; n--) g.lineTo(X(P.t[ok[n]]), Y(inn[ok[n]]));
    g.closePath(); g.fillStyle = rgba(col, fill); g.fill();
  }
  g.restore();
}
const about = (x) => (x < 20 ? Math.round(x) : x < 100 ? Math.round(x / 5) * 5 : Math.round(x / 10) * 10);

/* the same session without the agent, drawn under the mid (the caller draws behind what is there): solid and thin, not
   dashed (the mid moves in steps, and a dashed step line reads as boxes), let past the plot's sides like the fills;
   its strength is the figure's --twin, which the key's line uses too */
function twin(g, X, Y, k, x0, x1, y1) {
  if (!E.twin) return;
  const a = Number(getComputedStyle(els.cv).getPropertyValue("--twin")) || 0.5;
  g.save(); g.beginPath(); g.rect(x0 - 8, 0, x1 - x0 + 16, y1); g.clip();
  g.beginPath();
  let open = false;
  E.P.t.forEach((t, i) => { const v = E.twin[i]; if (v == null || t < E.t0 || t > E.t1) { open = false; return; }
    if (!open) { g.moveTo(X(t), Y(v)); open = true; } else g.lineTo(X(t), Y(v)); });
  g.strokeStyle = rgba(k.ink, a); g.lineWidth = 1.1; g.lineJoin = "round"; g.stroke();
  g.restore();
}

/* the session's minutes along the bottom as the clock and the book's label write them (0:00 … 5:00), each centred on
   its tick; every 2, 5 or 10 minutes when they would crowd */
function minutes(g, X, y) {
  const n = Math.floor((E.t1 - E.t0) / 60000), room = g.measureText(clock(n * 60000)).width + 14;
  const every = [1, 2, 5, 10].find((k) => X(E.t0 + k * 60000) - X(E.t0) >= room) || 15;
  g.textBaseline = "top"; g.textAlign = "center";
  for (let i = 0; i <= n; i += every) g.fillText(clock(i * 60000), X(E.t0 + i * 60000), y);
}

function playhead(g, x, y0, y1, k) {
  if (S.t >= E.t1 - 1) return;  /* at the close the whole session shows; no line needed */
  g.strokeStyle = rgba(k.ink, 0.35); g.lineWidth = 1;
  g.beginPath(); g.moveTo(Math.round(x) + 0.5, y0); g.lineTo(Math.round(x) + 0.5, y1); g.stroke();
}

/* a strip under the chart on the same clock, its gutter matching the chart's, its range the series' own and zero;
   faint rules at the top and bottom values so their labels sit on a line */
function strip(cv, series, fmtV) {
  const { g, w, h: hh } = fit(cv);
  const k = tokens(cv);
  const L = gutter(), R = right(), top = 8, bot = 8;
  let lo = 0, hi = 0;
  for (const s of series) for (const v of s.v) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (hi - lo < 1e-9) hi = lo + 1;
  const X = (t) => L + ((t - E.t0) / (E.t1 - E.t0)) * (w - L - R);
  const Y = (v) => top + (1 - (v - lo) / (hi - lo)) * (hh - top - bot);
  g.clearRect(0, 0, w, hh);
  g.strokeStyle = k.rule; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Math.round(Y(0)) + 0.5); g.lineTo(w - R, Math.round(Y(0)) + 0.5); g.stroke();
  g.strokeStyle = rgba(k.ink, 0.06);
  for (const v of [hi, lo]) if (v !== 0) { const y = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke(); }
  g.fillStyle = k.ink3; g.font = `11px ${k.num}`; g.textAlign = "right"; g.textBaseline = "middle";
  const gap = phone() ? 7 : 10;
  g.fillText(fmtV(hi), L - gap, Math.max(Y(hi), 8)); g.fillText(fmtV(lo), L - gap, Math.min(Y(lo), hh - 8));
  if (lo < 0 && hi > 0 && Y(0) - Math.max(Y(hi), 8) > 16 && Math.min(Y(lo), hh - 8) - Y(0) > 16) g.fillText(fmtV(0), L - gap, Y(0));
  g.save(); g.beginPath(); g.rect(L, 0, w - L - R, hh); g.clip();
  for (const s of series) {
    if (s.fill) {  /* a light fill from the line to zero, so long and short read at a glance */
      g.beginPath();
      let x0 = null, x1 = null;
      s.t.forEach((t, i) => { const v = s.v[i]; if (v == null || t > S.t) return;
        if (x0 == null) { x0 = X(t); g.moveTo(x0, Y(0)); g.lineTo(x0, Y(v)); } else { if (s.step) g.lineTo(X(t), Y(s.v[i - 1])); g.lineTo(X(t), Y(v)); }
        x1 = X(t); });
      if (x0 != null) { g.lineTo(x1, Y(0)); g.closePath(); g.fillStyle = rgba(k.ink, 0.08); g.fill(); }
    }
    g.beginPath();
    let open = false;
    s.t.forEach((t, i) => { const v = s.v[i]; if (v == null || t > S.t) return;
      if (!open) { g.moveTo(X(t), Y(v)); open = true; } else { if (s.step) g.lineTo(X(t), Y(s.v[i - 1])); g.lineTo(X(t), Y(v)); } });
    g.strokeStyle = s.color === "accent" ? k.accent : rgba(k.ink, s.dash ? 0.45 : 0.8); g.lineWidth = s.fill ? 1.1 : 1.3;
    if (s.dash) g.setLineDash([3, 3]);
    g.stroke(); g.setLineDash([]);
  }
  g.restore();
  playhead(g, X(S.t), 0, hh, k);
}

function strips() {
  const money = (v) => (Math.abs(v) < 0.05 ? "$0" : `${v < 0 ? "−" : "+"}$${Math.abs(v) >= 1000 ? Math.round(Math.abs(v) / 1000) + "k" : Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}`);
  if (E.multi) {
    if (E.desk) strip(els.pos, [{ t: E.desk.t, v: E.desk.bare, dash: true }, { t: E.desk.t, v: E.desk.hedged, color: "accent" }], money);
  } else {
    strip(els.pos, [{ t: E.t, v: E.pos, step: true, fill: true }], (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))}`);
  }
  strip(els.pnl, [{ t: E.pnl.t, v: E.pnl.v, color: "accent" }], money);
}

/* the book at the playhead: eight levels a side, offers above and bids below in their hues, the spread between them,
   the agent's own resting lots drawn solid */
function ladder() {
  const f = E.doc.frames, ts = E.ts;
  let j = 0;
  while (j + 1 < f.t.length && f.t[j + 1] - E.doc.clock.start_ms <= S.t) j++;
  const mine = new Map();
  for (const [side, p, q] of f.mine[j] || []) mine.set(`${side}:${p}`, (mine.get(`${side}:${p}`) || 0) + q);
  const asks = f.ap[j].slice(0, 8).map((p, i) => ({ p, q: f.aq[j][i], m: mine.get(`-1:${p}`) || 0 })).reverse();
  const bids = f.bp[j].slice(0, 8).map((p, i) => ({ p, q: f.bq[j][i], m: mine.get(`1:${p}`) || 0 }));
  const qmax = Math.max(1, ...asks.map((x) => x.q), ...bids.map((x) => x.q));
  const d = decimals(ts);
  const spread = f.ap[j].length && f.bp[j].length ? f.ap[j][0] - f.bp[j][0] : null;
  const row = (x, side) => h("div", { class: `lv ${side}` },
    h("span", { class: "px" }, (x.p * ts).toFixed(d)),
    h("span", { class: "bar" }, h("i", { style: { width: `${(x.q / qmax) * 100}%` } }), x.m ? h("b", { style: { width: `${(x.m / qmax) * 100}%` } }) : null),
    h("span", { class: "q" }, x.m ? t("watch", "own_of", { m: x.m, q: x.q }) : String(x.q)));
  put(els.ladder, h("p", { class: "lab" }, t("watch", "book_at", { t: clock(S.t) })), asks.map((x) => row(x, "ask")),
    h("div", { class: "mid" }, h("span", {}, spread == null ? "" : spread === 1 ? t("watch", "spread_1") : t("watch", "spread_n", { n: spread }))),
    bids.map((x) => row(x, "bid")),
    h("p", { class: "lab foot" }, h("b", { class: "own" }), t("watch", "own")));
}

function niceStep(x) { const p = 10 ** Math.floor(Math.log10(x || 1)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= x) || p * 10; }
function decimals(s) { let d = 0; while (d < 6 && Math.abs(s * 10 ** d - Math.round(s * 10 ** d)) > 1e-9) d++; return d; }

function drawMulti() {
  const { g, w, h: hh } = fit(els.cv);
  const k = tokens(els.cv);
  const L = gutter(), R = right(), top = 10, bot = 26;
  let lo = 0, hi = 0;
  for (const b of E.books) for (const v of b.pct) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const pad = (hi - lo) * 0.08 || 0.1;
  lo -= pad; hi += pad;
  const X = (t) => L + ((t - E.t0) / (E.t1 - E.t0)) * (w - L - R);
  const Y = (v) => top + (1 - (v - lo) / (hi - lo)) * (hh - top - bot);
  g.clearRect(0, 0, w, hh);
  g.strokeStyle = k.rule; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Math.round(Y(0)) + 0.5); g.lineTo(w - R, Math.round(Y(0)) + 0.5); g.stroke();
  for (const b of [...E.books].sort((a, c) => a.held - c.held)) {
    g.beginPath(); let open = false;
    E.t.forEach((t, i) => { const v = b.pct[i]; if (v == null || t < E.t0 || t > S.t) { open = false; return; }
      if (!open) { g.moveTo(X(t), Y(v)); open = true; } else g.lineTo(X(t), Y(v)); });
    g.strokeStyle = b.held ? k.accent : rgba(k.ink, 0.45); g.lineWidth = b.held ? 1.75 : 1.1; g.stroke();
    for (const f of b.fills) {
      if (f.t > S.t || f.t < E.t0) continue;
      g.beginPath(); g.arc(X(f.t), Y(f.v), 2.6, 0, Math.PI * 2);
      g.fillStyle = b.held ? k.accent : rgba(k.ink, 0.7); g.fill();
    }
  }
  playhead(g, X(S.t), top, hh - bot, k);
  g.fillStyle = k.ink3; g.font = `11px ${k.num}`; g.textAlign = "right"; g.textBaseline = "middle";
  const step = niceStep((hi - lo) / 4);
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) g.fillText(`${v > 0 ? "+" : ""}${v.toFixed(decimals(step))}%`, L - 8, Y(v));
  g.textBaseline = "top";
  minutes(g, X, hh - 18);
}
