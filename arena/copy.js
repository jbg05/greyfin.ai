/* Every word the app says about tasks, markets and agents, keyed by internal id. Internal ids (worlds, jobs, entrants)
   map to plain words here and nowhere else (docs/arena/design.md); the words themselves live in words.js. */
import { t } from "./words.js";

const S = (slot) => t("shared", slot);

/* The jobs, in the order every list shows them. j36 adds `profit`, the main job, with the others as its specialist
   variants: its id goes in MAIN_JOBS once it exists, and every list (Home's tasks, Labs' grid, Try's picker, Watch's
   runs) then leads with it and sets the specialist jobs under it. Until then MAIN_JOBS stays empty and nothing shows. */
export const MAIN_JOBS = [];
const SPECIALIST_JOBS = ["mm", "execution", "hedging"];
export const TASKS = [...MAIN_JOBS, ...SPECIALIST_JOBS].map((id) => ({ id, main: MAIN_JOBS.includes(id),
  label: S(`task_${id}`), line: S(`task_${id}_line`) }));
export const jobRank = (id) => { const i = TASKS.findIndex((x) => x.id === id); return i < 0 ? TASKS.length : i; };

/* a picker's options, from [value, job id] pairs: in the jobs' order, the main job set apart from the specialists by
   a rule (lib.js seg's "|") */
export function jobOptions(pairs) {
  const sorted = [...pairs].sort((a, b) => jobRank(a[1]) - jobRank(b[1]));
  const main = sorted.filter(([, id]) => MAIN_JOBS.includes(id)), rest = sorted.filter(([, id]) => !MAIN_JOBS.includes(id));
  return [...main, ...(main.length && rest.length ? ["|"] : []), ...rest].map((o) => (o === "|" ? o : [o[0], task(o[1]).label]));
}

export const MARKETS = [{ id: "all", label: S("market_all") },
  ...["liquid", "thin", "volatile"].map((k) => ({ id: `presets/${k}`, label: S(`market_${k}`), line: S(`market_${k}_line`) }))];

/* the five desks (markout/worlds/family_desk.py), in a desk head's words; `held` is the book the desk holds */
const HELD = {"macro3": "EQIDX", "curve4": "BOND30", "eq8": "SEMIA", "crypto3": "CSOL", "crisis4": "EQIDX"};
export const DESKS = Object.entries(HELD).map(([k, held]) => ({ id: `desk/${k}`, held,
  ...Object.fromEntries(["name", "calm", "stress", "hold", "hedge"].map((f) => [f, S(`desk_${k}_${f}`)])) }));

/* Greyfin's own example agents, the only agents a visitor sees besides their own (sources.json `examples`); every
   other agent is named on the operator's view only (inside data) */
const NAMES = { house_mm: S("agent_house_mm"), "ppo-floor": S("agent_ppo_floor") };

export function agentName(id, names, label) {
  return NAMES[id] || (names && names.entrants && names.entrants[id]) || label || id;
}

export const task = (id) => TASKS.find((x) => x.id === id) || { id, label: id, line: "" };

/* a market as it reads mid-sentence: "the liquid market", "the macro desk", "level 3" (the labels are capitalised,
   and a capital Liquid read as a venue's name to every panel that saw it) */
export function marketIn(w) {
  const n = marketName(w);
  return /^Level /.test(n) ? n.toLowerCase() : `the ${n.charAt(0).toLowerCase()}${n.slice(1)}`;
}
export const market = (id) => MARKETS.find((m) => m.id === id) || { id, label: id, line: "" };

export function marketName(w) {
  const m = MARKETS.find((x) => x.id === w);
  if (m) return m.label;
  const d = DESKS.find((x) => x.id === w);
  if (d) return t("shared", "desk_of", { name: d.name });
  const lv = /^synth-ab\/l(\d)$/.exec(w);
  return lv ? t("shared", "level", { n: lv[1] }) : w;
}
