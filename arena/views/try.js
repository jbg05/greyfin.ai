/* Try ("Scored runs"): j28's tester flow on the private service. Register an agent (a language model or a strategy
   file), start a scored run on fresh sessions fixed before play, and see the team's own scores in simulated dollars a
   session (no other agent's: j35). The form, then the team's agents, runs and limits (beside it on a desktop, under it
   on a phone, so a new agent shows just below Register). The rules are the Docs' (How scoring works). The preview has no
   service: the form works and says so on submit. */
import { h, call, seg, fmt, int, usd, errorLine, APIError, MODE, put, add } from "../lib.js";
import { marketName, task, jobOptions } from "../copy.js";
import { t, tx, has } from "../words.js";

let root, els = {}, timer = 0;

export async function mount(el) {
  root = el;
  els.entrants = h("div", { class: "list" });
  els.runs = h("div", { class: "list" });
  els.usage = h("dl", { class: "usage" });
  els.form = addForm();
  els.err = h("p", { class: "err", role: "status", "aria-live": "polite" });
  els.runsHead = h("h2", { hidden: true }, t("try", "h_runs"));  /* shown once the team has a run */
  els.mine = h("div", { class: "mine" }, h("h2", {}, t("try", "h_agents")), els.entrants, els.runsHead, els.runs);
  add(root,
    h("header", { class: "vh" }, h("h1", {}, t("try", "title")),
      h("p", { class: "lede" }, ...tx("try", "lede", { market: h("a", { href: "#markets" }, t("try", "market_link")) }))),
    els.err,
    h("div", { class: "try" },
      h("section", { class: "col form-col" }, els.form),
      h("section", { class: "col" }, els.mine, h("div", { class: "allows" }, h("h2", {}, t("try", "h_allows")), els.usage))));
  return { show: () => refresh() };
}

async function refresh() {
  clearTimeout(timer);
  if (MODE === "preview") { quiet(); return; }
  try {
    const [ents, runs, usage] = await Promise.all([
      call("GET", "/v1/arena/entrants"), call("GET", "/v1/arena/runs"), call("GET", "/v1/arena/usage")]);
    els.err.textContent = "";
    const busy = new Map(runs.runs.filter((r) => r.status === "queued" || r.status === "running").map((r) => [(r.entrant || "").split(".").pop(), r.status]));
    entrants(ents.entrants, busy);
    runList(runs.runs);
    usageList(usage);
    if (runs.runs.some((r) => r.status === "queued" || r.status === "running")) timer = setTimeout(refresh, 4000);
  } catch (e) {
    if (e instanceof APIError && e.code === "preview") { quiet(); return; }
    els.err.textContent = e instanceof APIError ? errorLine(e) : String(e);
  }
}

/* The preview has no service: the visitor's agents and runs empty (so the page still shows where they would be),
   the limits as a team gets them, and the form says on submit that nothing was added. */
function quiet() {
  els.err.textContent = "";
  entrants([], new Map());
  runList([]);
  put(els.usage, ...[[t("try", "preview_runs_label"), t("try", "preview_runs")], [t("try", "busy_label"), t("try", "busy")]].flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
}

const KINDS = { endpoint: () => t("try", "kind_endpoint"), code: () => t("try", "kind_code"), hand: () => t("try", "kind_hand") };

function entrants(list, busy) {
  const active = list.filter((e) => e.status === "active");
  put(els.entrants, ...(active.length ? active.map((e) => h("div", { class: "item" },
    h("div", {}, h("b", {}, e.name),
      h("small", {}, [KINDS[e.kind] ? KINDS[e.kind]() : e.kind, e.model].filter(Boolean).join(" · "))),
    h("div", { class: "acts" },
      busy.has(e.name) ? h("span", { class: "quiet" }, t("try", "playing"))
        : busy.size ? h("button", { type: "button", class: "btn", disabled: true, title: t("try", "after_run_hint") }, t("try", "after_run"))
        : h("button", { type: "button", class: "btn", onclick: (ev) => act(ev.currentTarget, "POST", `/v1/arena/entrants/${e.name}/score`) }, t("try", "start")),
      h("button", { type: "button", class: "textbtn", onclick: (ev) => act(ev.currentTarget, "POST", `/v1/arena/entrants/${e.name}/withdraw`) }, t("try", "withdraw")))))
    : [h("p", { class: "quiet empty" }, t("try", "none_yet"))]));
}

async function act(btn, method, path) {
  btn.disabled = true;
  try { await call(method, path, {}); await refresh(); }
  catch (e) { els.err.textContent = errorLine(e); }
  finally { btn.disabled = false; }
}

const STATUS = (st) => (has("try", `st_${st}`) ? t("try", `st_${st}`) : st);
const when = (t) => (t ? new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" }) : "");

function runList(list) {
  els.runsHead.hidden = !list.length;
  put(els.runs, ...(list.length ? list.slice().reverse().map((r) => h("div", { class: `item run s-${r.status}` },
    h("div", {}, h("b", {}, (r.entrant || "").split(".").pop()),
      h("small", {}, [STATUS(r.status), when(r.finished || r.started || r.created)].filter(Boolean).join("  ·  "))),
    r.rows ? rows(r.rows) : r.error ? h("p", { class: "quiet small" }, r.error) : null))
    : []));
}

/* the team's own scores, in simulated dollars a session with the 90% interval of the average, how many sessions it
   played and its scaled score (team rows hold a dot); a tester could not tell what the bare range was (j39 x1) */
function rows(view) {
  const cells = view.cells || [];
  return h("table", { class: "runrows" },
    h("thead", {}, h("tr", {}, h("th", {}, t("try", "th_where")), h("th", {}, t("try", "th_agent")), h("th", {}, t("try", "th_avg")))),
    h("tbody", {}, cells.flatMap((c) => c.rows.filter((r) => r.row.includes(".") && r.raw_mean != null).map((r, i) =>
      h("tr", { class: "mine" },
        h("td", {}, i === 0 ? `${marketName(c.world)}, ${task(c.job === "market_making" ? "mm" : c.job).label.toLowerCase()}` : ""),
        h("td", {}, r.row.split(".").pop()),
        h("td", { class: "num" }, usd(r.raw_mean),
          r.raw_lo != null ? h("small", { class: "range" }, t("try", "range", { n: int(r.seeds), lo: usd(r.raw_lo), hi: usd(r.raw_hi) })) : null,
          r.mean != null ? h("small", { class: "range" }, t("try", "scaled", { s: fmt(r.mean, 2) })) : null))))));
}

function usageList(u) {
  const q = u.quota || {}, use = u.usage || {}, today = u.today || {};
  const item = (k, v) => [h("dt", {}, k), h("dd", {}, v)];
  put(els.usage,
    ...item(t("try", "u_runs"), t("try", "of", { a: int(today.scored_runs), b: int(q.max_scored_runs_per_day) })),
    ...item(t("try", "busy_label"), t("try", "busy")),
    ...item(t("try", "u_steps"), t("try", "of", { a: int(today.steps), b: int(q.max_steps_per_day) })),
    ...(use.sessions_open != null ? item(t("try", "u_open"), t("try", "of", { a: int(use.sessions_open), b: int(q.max_sessions) }))
        : item(t("try", "u_opened"), t("try", "opened", { n: int(use.sessions ?? 0), max: int(q.max_sessions) }))),
    ...(q.cost_cap_usd != null ? item(t("try", "u_compute"), t("try", "of", { a: `$${fmt(use.usd || 0, 2)}`, b: `$${fmt(q.cost_cap_usd, 0)}` })) : []));
}

function addForm() {
  let kind = "endpoint", job = "market_making", source = null;
  const name = h("input", { id: "en-name", name: "name", required: true, pattern: "[a-z0-9][a-z0-9_\\-]{0,30}", placeholder: "my-agent", autocomplete: "off",
                            title: t("try", "name_hint") });
  const url = h("input", { id: "en-url", name: "base_url", placeholder: "https://your-host/v1", autocomplete: "off", inputmode: "url" });
  const model = h("input", { id: "en-model", name: "model", placeholder: "your-model", autocomplete: "off" });
  const file = h("input", { id: "en-file", name: "source", type: "file", accept: ".py,text/x-python" });
  const fname = h("span", { class: "fname" }, t("try", "no_file"));
  file.addEventListener("change", async () => {
    source = file.files[0] ? await file.files[0].text() : null;
    fname.textContent = file.files[0] ? file.files[0].name : t("try", "no_file");
  });
  const ep = h("div", { class: "fields" },
    field(t("try", "addr"), url, "en-url", t("try", "addr_hint")),
    field(t("try", "model"), model, "en-model", t("try", "model_hint")));
  const code = h("div", { class: "fields", hidden: true },
    h("label", { class: "field", for: "en-file" }, h("span", {}, t("try", "file")),
      h("span", { class: "file" }, h("span", { class: "pick-btn" }, t("try", "file_pick")), fname, file),
      h("small", { class: "hint" }, ...tx("try", "file_hint", { contract: h("a", { href: "#docs-strategy" }, t("try", "file_contract")) }))));
  const msg = h("p", { class: "msg note", role: "status" });
  const form = h("form", { class: "add" },
    h("h2", {}, t("try", "form_title")),
    h("div", { class: "grp kind" }, h("span", { class: "lbl" }, t("try", "kind")),
      seg([["endpoint", t("try", "kind_endpoint")], ["code", t("try", "kind_code")]], kind, (k) => { kind = k; ep.hidden = k !== "endpoint"; code.hidden = k !== "code"; }, t("try", "kind"))),
    h("div", { class: "grp kind" }, h("span", { class: "lbl" }, t("try", "task")),
      seg(jobOptions([["market_making", "mm"], ["execution", "execution"]]), job, (j) => { job = j; }, t("try", "task")),
      h("small", { class: "hint" }, t("try", "task_hint"))),
    field(t("try", "name"), name, "en-name"), ep, code,
    h("div", { class: "submit" }, h("button", { type: "submit", class: "btn" }, t("try", "add"))), msg,
    /* scripts/arena_web.py waits for a paragraph in .how before it draws this view */
    h("div", { class: "how" }, h("p", { class: "note" }, ...tx("try", "form_docs", {
      scoring: h("a", { href: "#docs-scoring" }, t("try", "scoring_link")), sent: h("a", { href: "#docs-quickstart" }, t("try", "sent_link")) }))));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (MODE === "preview") { msg.textContent = t("try", "preview_added"); return; }
    const body = kind === "endpoint" ? { kind, name: name.value.trim(), base_url: url.value.trim(), model: model.value.trim(), jobs: [job] }
                                     : { kind, name: name.value.trim(), source, jobs: [job] };
    if (kind === "code" && !source) { msg.textContent = t("try", "msg_choose"); return; }
    msg.textContent = t("try", "msg_adding");
    try {
      await call("POST", "/v1/arena/entrants", body);
      form.reset(); source = null; fname.textContent = t("try", "no_file"); msg.textContent = "";
      await refresh();
    }
    catch (err) { msg.textContent = errorLine(err); }
  });
  return form;
}

function field(text, input, id, hint) {
  return h("label", { class: "field", for: id }, h("span", {}, text), input, hint ? h("small", { class: "hint" }, hint) : null);
}
