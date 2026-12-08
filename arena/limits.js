/* What a code allows, read from the service (GET /v1/arena/usage: the key's own quota), so the numbers on Home and
   Connect are the ones the service enforces. A preview has no service: the list stays hidden there. */
import { h, put, call, MODE, int } from "./lib.js";
import { t, tx } from "./words.js";

const ROWS = [["lim_at_once", "max_sessions"], ["lim_sessions", "max_sessions_per_day"], ["lim_steps", "max_steps_per_day"],
              ["lim_compute", "max_compute_s_per_day"], ["lim_runs", "max_scored_runs_per_day"]];

export function limitsBlock() {
  const dl = h("dl", { class: "limits" });
  const more = h("p", { class: "lim-more" }, ...tx("shared", "lim_more", { email: h("a", { href: "mailto:hello@greyfin.ai" }, "hello@greyfin.ai") }));
  const box = h("div", { class: "lim", hidden: true }, dl, more);
  fill(dl, box);
  return box;
}

async function fill(dl, box) {
  if (MODE === "preview") return;
  try {
    const q = (await call("GET", "/v1/arena/usage")).quota || {};
    const rows = ROWS.filter(([, k]) => q[k] > 0).map(([w, k]) => [t("shared", w),
      k === "max_compute_s_per_day" ? t("shared", "lim_hours", { n: int(q[k] / 3600) }) : int(q[k])]);
    if (!rows.length) return;
    put(dl, ...rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
    box.hidden = false;
  } catch {
    /* no limits to show (a key the usage route does not know): the block stays hidden */
  }
}
