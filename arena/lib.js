/* Small things every view uses: the API and data client, element building, numbers, copy buttons. */
import { t } from "./words.js";

const meta = document.querySelector('meta[name="greyfin-api"]');
export const BASE = (meta && meta.content.trim().replace(/\/$/, "")) || location.origin;
/* "host": behind the Arena host (the real thing). "preview": a static copy of the outside data for a private preview,
   with no service behind it; its code is checked in the page and only opens that copy. */
export const MODE = document.querySelector('meta[name="greyfin-mode"]')?.content || "host";

/* ---------- the caller: an invite code (gfi_) redeemed for a key, or a key (gfk_) ---------- */
const store = (() => { try { return window.sessionStorage; } catch (e) { return null; } })();
export const who = { code: null, key: null, person: null, team: null, greyfin: false, files: null };

export function remember() {
  try { store && store.setItem("gf-arena", JSON.stringify({ code: who.code, key: who.key })); } catch (e) { /* private window */ }
}
export function recall() {
  try { const v = store && JSON.parse(store.getItem("gf-arena") || "null"); return v && (v.code || v.key) ? v : null; } catch (e) { return null; }
}
export function forget() {
  Object.assign(who, { code: null, key: null, person: null, team: null, greyfin: false, files: null });
  cache.clear();
  try { store && store.removeItem("gf-arena"); } catch (e) { /* nothing kept */ }
}

export class APIError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export async function call(method, path, body) {
  if (MODE === "preview") throw new APIError(0, "preview", "This preview has no service behind it");
  const headers = { Accept: "application/json" };
  if (who.key) headers.Authorization = `Bearer ${who.key}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let r;
  try {
    r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  } catch (e) {
    throw new APIError(0, "unavailable", "The Arena service can't be reached");
  }
  let out = null;
  try { out = await r.json(); } catch (e) { out = null; }
  if (!r.ok) {
    const err = (out && out.error) || {};
    throw new APIError(r.status, err.code || "unavailable", err.message || `The service answered ${r.status}`);
  }
  return out;
}

/* Open with whatever the person typed. Returns nothing; fills `who` or throws an APIError. */
async function sha256(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function open(secret) {
  /* the code alone, or a whole invite link pasted in (…/arena/#code=…) */
  let s = secret.trim().replace(/^["'<]+|["'>]+$/g, "");
  const inLink = s.match(/[#&?]code=([^&\s]+)/);
  if (inLink) try { s = decodeURIComponent(inLink[1]).trim(); } catch (e) { s = inLink[1]; }
  if (MODE === "preview") {
    const p = await (await fetch("data/preview.json")).json();
    if (![p.code_sha256, ...(p.code_sha256s || [])].includes(await sha256(s)))
      throw new APIError(401, "unauthorized", "That code didn't open the preview");
    Object.assign(who, { code: s, key: null, greyfin: false, files: (await data("manifest.json")).files });
    remember();
    return;
  }
  if (/^gfk_[A-Za-z0-9_-]{20,}$/.test(s)) {
    who.key = s;
  } else if (/^[A-Za-z0-9_-]{12,128}$/.test(s)) {
    /* an invite (gfi_...) or the founders' code: the service redeems both (service/live.py), and says which */
    const r = await call("POST", "/v1/tryout/redeem", { code: s });
    Object.assign(who, { code: s, key: r.key, person: r.person, team: r.team, greyfin: !!r.greyfin });
  } else {
    throw new APIError(400, "malformed", t("gate", "malformed"));
  }
  who.files = (await data("manifest.json")).files;
  who.greyfin = Object.keys(who.files).some((p) => p.startsWith("inside/"));
  remember();
}

/* ---------- data, read through the host's gate with the caller's key ---------- */
const cache = new Map();
export function can(path) { return !!(who.files && who.files[path]); }
export function data(path, as = "json") {
  const k = `${as}:${path}`;
  if (!cache.has(k)) {
    const p = (async () => {
      const r = MODE === "preview" ? await fetch(`data/${path}`)
        : await fetch(`${BASE}/data/${path}`, { headers: who.key ? { Authorization: `Bearer ${who.key}` } : {} });
      if (!r.ok) {
        let e = {};
        try { e = (await r.json()).error || {}; } catch (x) { /* not JSON */ }
        throw new APIError(r.status, e.code || "unavailable", e.message || `data ${path}: ${r.status}`);
      }
      return as === "json" ? r.json() : as === "blob" ? r.blob() : r.text();
    })();
    p.catch(() => cache.delete(k));
    cache.set(k, p);
  }
  return cache.get(k);
}
/* Every replay index this code may read: one per world, outside first. */
export function watchIndexes() {
  const paths = Object.keys(who.files || {}).filter((p) => /\/watch\/index\/[^/]+\.json$/.test(p)).sort();
  return Promise.all(paths.map((p) => data(p)));
}
export async function blobURL(path) {
  const k = `url:${path}`;
  if (!cache.has(k)) cache.set(k, data(path, "blob").then((b) => URL.createObjectURL(b)));
  return cache.get(k);
}

/* Episode ids hold dots; a route holds letters, digits and hyphens only (what an artifact link keeps). */
export const slug = (id) => String(id).replaceAll(".", "--");
export const unslug = (s) => String(s).replaceAll("--", ".");

/* ---------- elements ---------- */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
/* Replace an element's children; null, false and nested arrays are skipped (native replaceChildren would print them). */
export function put(el, ...kids) {
  el.replaceChildren(...kids.flat(Infinity).filter((c) => c != null && c !== false).map((c) => (c.nodeType ? c : String(c))));
  return el;
}
export function add(el, ...kids) {
  el.append(...kids.flat(Infinity).filter((c) => c != null && c !== false).map((c) => (c.nodeType ? c : String(c))));
  return el;
}
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

/* A segmented control. Options are [value, label] or {v, label, disabled, title}, or "|" for a divider; a disabled
   option shows greyed and says why in its tooltip. `el.set(v)` moves the selection without calling `onpick`. */
export function seg(options, value, onpick, label) {
  const el = h("div", { class: "seg", role: "group", "aria-label": label });
  const set = (v) => { for (const b of el.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.v === v)); };
  for (const o of options) {
    if (o === "|") { el.append(h("span", { class: "sep", "aria-hidden": "true" })); continue; }
    const { v, label: text, disabled, title } = Array.isArray(o) ? { v: o[0], label: o[1] } : o;
    el.append(h("button", { type: "button", "data-v": v, disabled: !!disabled, title: title || null,
                            onclick: () => { set(v); onpick(v); } }, text));
  }
  set(value);
  el.set = set;
  /* on a phone a control may scroll inside itself: it fades at the right edge until scrolled to its end */
  const fade = () => el.classList.toggle("scrolls", el.scrollWidth > el.clientWidth + 2 && el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  el.addEventListener("scroll", fade, { passive: true });
  new ResizeObserver(fade).observe(el);
  return el;
}

/* The score bar: a 0-to-1 track, the 90% range as a band and the score as a dot. A score past an end sits on it as an
   arrow; the number beside the bar gives the true value. */
export function sbar(mean, lo, hi, cls = "", top = 1) {
  /* the track runs from 0 to `top` (1, or the board's highest score when one beats the reference), with a tick at 1 */
  const x = (v) => Math.max(0, Math.min(top, v)) / top * 100;
  const past = mean > top + 0.005 ? "hi" : mean < -0.005 ? "lo" : "";
  /* a band narrower than the dot is left out: the range beside the bar still gives it */
  const band = lo != null && hi != null && x(hi) - x(lo) >= 8 && !(hi < 0 || lo > top)
    ? h("i", { class: "ci", style: { left: `${x(lo)}%`, width: `${x(hi) - x(lo)}%` } }) : null;
  return h("span", { class: `sbar ${cls}`, "aria-hidden": "true" },
    h("i", { class: "tr" }), h("i", { class: "tk", style: { left: "0%" } }),
    h("i", { class: "tk one", style: { left: top > 1 ? `${100 / top}%` : "calc(100% - 1px)" } }),
    band, mean == null ? null : h("i", { class: `pt${past ? " past " + past : ""}`, style: { left: `${x(mean)}%` } }));
}

/* ---------- the season this page shows (app.js fills it; views listen for "seasonchange") ---------- */
export const season = { list: [], current: null };

/* ---------- numbers ---------- */
export const fmt = (x, d = 2) => (x == null || !Number.isFinite(x) ? "–"
  : (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−"));  /* never "−0.00" */
export const int = (x) => (x == null ? "–" : Math.round(x).toLocaleString("en-US"));
export const signed = (x, d = 2) => (x > 0 ? "+" : "") + fmt(x, d);
/* dollars with a sign: +$37.26, −$0.41 */
export const usd = (x, d = 2) => (x == null || !Number.isFinite(x) ? "–"
  : `${x > 0 ? "+" : x < 0 ? "−" : ""}\u2060$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`);  /* a word joiner: the sign never ends a line apart from its number */
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- copy ---------- */
export async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) { btn.textContent = t("app", "copied"); btn.classList.add("done"); setTimeout(() => { btn.textContent = t("app", "copy"); btn.classList.remove("done"); }, 1400); }
    return true;
  } catch (e) {
    return false;
  }
}

/* A code block: what is shown can hide the key; what is copied has it. */
/* A block wider than its box fades at the right edge until scrolled to its end. */
export function fadeWide(wrap) {
  const pre = wrap.querySelector("pre");
  const check = () => {
    const wide = pre.scrollWidth > pre.clientWidth + 2;
    wrap.classList.toggle("scrolls", wide);
    wrap.classList.toggle("end", wide && pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 2);
  };
  pre.addEventListener("scroll", check, { passive: true });
  new ResizeObserver(check).observe(pre);
  return wrap;
}

const LANGS = { bash: "Shell", sh: "Shell", python: "Python", json: "JSON", py: "Python" };
export function codeBlock(shown, copied = shown, lang = "") {
  const pre = h("pre", { tabindex: "0" }, h("code", { "data-lang": lang }, shown));
  const btn = h("button", { type: "button", class: "copy" }, t("app", "copy"));
  btn.addEventListener("click", async () => {
    if (!(await copyText(copied, btn))) {
      const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      btn.textContent = t("app", "selected");
    }
  });
  return fadeWide(h("div", { class: "code" }, h("div", { class: "cbar" }, h("span", {}, LANGS[lang] || lang || ""), btn), pre));
}

export function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function errorLine(err) {
  const m = { unauthorized: t("gate", "unauthorized"), forbidden: t("gate", "forbidden"), unavailable: t("gate", "unavailable"),
              malformed: err.message, quota: err.message, licence: t("gate", "licence") };
  return m[err.code] || err.message;
}

/* a Connect snippet as shown (no key): the service's address filled in; a preview has none, so it shows stand-ins
   that paste into a shell without breaking it (a reserved .example host, a plain word for the key) */
export const ADDR = MODE === "preview" ? "YOUR_ARENA_URL" : BASE;
/* A key on screen: its first characters, then dots. What a Copy takes has the whole key. */
export const maskKey = (k) => (k ? `${k.slice(0, 8)}${"\u2022".repeat(10)}` : "");
export const snippetText = (text, key) => text.replaceAll("{{BASE}}", ADDR).replaceAll("{{KEY}}", key || "YOUR_KEY");
