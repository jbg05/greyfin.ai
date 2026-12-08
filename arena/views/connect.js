/* Connect: plug an agent in from your own machine. Seven ways in, in three groups (your own code; a model your code
   calls; a model in an app); each is a short run of steps whose code is a template filled with this Arena's address
   and the caller's own key. The key is masked on screen and present in what is copied. The same templates run as
   written in the live check. Route: #connect/<way>; j32's #connect/<tab>[/<choice>] and j29's #connect-<setup> still
   open it. */
import { h, data, who, seg, codeBlock, put, add, snippetText, maskKey as mask, MODE } from "../lib.js";
import { t, tx, has } from "../words.js";
import { limitsBlock } from "../limits.js";

let root, cat, tabs, pick, body;

/* the ways in, by group; each way's name is words.js `connect.name_<id>`, its line `connect.tab_<id>` */
const GROUPS = [["code", ["python", "rl"]], ["api", ["openai", "anthropic"]], ["app", ["claude-code", "claude-desktop", "cursor"]]];
const WAYS = GROUPS.flatMap(([, ids]) => ids);
const OLD = { claude: "claude-code" };
const key = (id) => id.replace(/-/g, "_");
/* the ways in are tabs, each showing its own steps (app.css .seg.tabs); a narrow screen picks them from a list */
const tabbed = (el) => { el.classList.add("tabs"); return el; };

/* each step's title and line are words.js `connect.step_<id>_title` and `connect.step_<id>`; the ways that run
   Greyfin's tool server read `step_<id>_mcp` (and its title) where there is one. A line may link Docs on what a step
   gets and returns ({docs}) or on the market-making score and its close-out ({scoring}), and `backticks` in it mark
   code. */
function stepWords(id, way) {
  const mcp = cat.targets.find((x) => x.id === way).group === "MCP";
  const slot = (end) => (MODE === "preview" && has("connect", `step_${key(id)}_preview${end}`) ? `step_${key(id)}_preview${end}`
    : mcp && has("connect", `step_${key(id)}_mcp${end}`) ? `step_${key(id)}_mcp${end}` : `step_${key(id)}${end}`);
  if (!has("connect", slot("_title"))) return null;
  const docs = h("a", { href: "#docs-concepts-a-step-is-one-decision" }, t("connect", "docs_link"));
  const scoring = h("a", { href: "#docs-rules-market-making-and-execution" }, t("connect", "scoring_link"));
  const email = h("a", { href: "mailto:hello@greyfin.ai?subject=Arena" }, "hello@greyfin.ai");
  return [t("connect", slot("_title")), has("connect", slot("")) ? withCode(tx("connect", slot(""), { docs, scoring, email })) : null];
}
const withCode = (parts) => parts.flatMap((p) => (typeof p === "string"
  ? p.split("`").map((s, i) => (i % 2 ? h("code", {}, s) : s)).filter((x) => x !== "") : [p]));

export async function mount(el) {
  root = el;
  cat = await data("outside/connect/snippets.json");
  tabs = h("div", { class: "ways" });
  pick = h("select", { onchange: (e) => { location.hash = `#connect/${e.target.value}`; } });
  body = h("div", { class: "steps" });
  add(root,
    h("header", { class: "vh" }, h("h1", {}, t("connect", "title")), has("connect", "lede") && h("p", { class: "lede" }, t("connect", "lede")),
      limitsBlock()),
    tabs, h("label", { class: "way-pick" }, h("span", { class: "lbl" }, t("connect", "pick_label")), h("span", { class: "pick" }, pick)),
    body);
  return { show };
}


function show(sub) {
  const parts = (sub || "").split("/").map((x) => OLD[x] || x);
  const way = [...parts].reverse().find((x) => WAYS.includes(x) && cat.targets.some((y) => y.id === x)) || WAYS[0];
  const go = (v) => { location.hash = `#connect/${v}`; };
  const groups = GROUPS.map(([g, ids]) => [g, ids.filter((id) => cat.targets.some((x) => x.id === id))]);
  const name = (id) => t("connect", `name_${key(id)}`);
  put(tabs, groups.map(([g, ids]) => h("div", { class: "way-group" },
    h("span", { class: "lbl" }, t("connect", `group_${g}`)),
    tabbed(seg(ids.map((id) => [id, name(id)]), way, go, t("connect", `group_${g}`))))));
  put(pick, groups.map(([g, ids]) => h("optgroup", { label: t("connect", `group_${g}`) },
    ids.map((id) => h("option", { value: id }, name(id))))));
  pick.value = way;
  const target = cat.targets.find((x) => x.id === way);
  /* the way's line may name the market its example trades ({markets}); in a preview, which has no service, the key
     step says where a key and the address come from (`step_key_preview`; the code shows both as slots, lib.js ADDR) */
  const markets = h("a", { href: "#markets" }, t("connect", "markets_link"));
  const intro = [has("connect", `tab_${key(way)}`) && h("p", { class: "tab-line" }, tx("connect", `tab_${key(way)}`, { markets }))].filter(Boolean);
  put(body,
    intro.length ? h("div", { class: "way-intro" }, intro) : null,
    target.steps.map((id) => {
      const s = cat.snippets[id];
      const [title, line] = stepWords(id, way) || [s.label, s.where ? [s.where] : null];
      /* Copy takes the whole key, which the page masks: said only where a key is filled in */
      const more = id === "key" && who.key && has("connect", "step_key_copy") ? [" ", t("connect", "step_key_copy")] : [];
      const box = codeBlock(snippetText(s.text, mask(who.key || "")), snippetText(s.text, who.key || ""), s.lang);
      /* a one-line command wraps on a narrow screen rather than hide its end; Copy still takes it as one line */
      if (s.lang === "bash" && !s.text.trim().includes("\n")) box.classList.add("wrap");
      if (has("connect", `file_${key(id)}`)) box.querySelector(".cbar span").textContent = t("connect", `file_${key(id)}`);
      return h("section", { class: "step" }, h("h3", {}, title), line ? h("p", {}, ...line, ...more) : null, box);
    }),
    MODE !== "preview" && has("connect", "after") && h("p", { class: "after" }, ...tx("connect", "after", { watch: h("a", { href: "#watch/yours" }, t("connect", "after_link")),
                                                                  try: h("a", { href: "#try" }, t("connect", "after_try")),
                                                                  file: h("a", { href: "#docs-strategy" }, t("connect", "after_file")) })));
}
