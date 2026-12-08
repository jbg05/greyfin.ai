/* The app: the gate, then the views under one bar. Routes: #home #markets #labs #watch #try #connect #docs, with a
   view's own state after a slash or a hyphen (#docs-quickstart, #watch-<replay>, #watch/yours). Earlier routes (#desk,
   #enter) still open their views; any other route opens the overview. A Greyfin key also gets the operator's view
   (#ops), loaded from inside data.
   An invite link (#code=...) opens straight in; the code is read from the fragment, never the query string, and the
   fragment is cleared at once. A preview (no service) has no Try: its route and links go to Connect. */
import * as lib from "./lib.js";
import * as copy from "./copy.js";
import { gateScene } from "./scene.js";
import { t, tx } from "./words.js";

const { open, recall, forget, errorLine, $, reduced, data, can, season, h } = lib;
const PREVIEW = lib.MODE === "preview";
const VIEWS = ["home", "markets", "labs", "watch", ...(PREVIEW ? [] : ["try"]), "connect", "docs"];
const OLD = { enter: PREVIEW ? "connect" : "try", desk: "markets", ...(PREVIEW ? { try: "connect" } : {}) };
if (PREVIEW) for (const a of document.querySelectorAll('a[href="#try"]')) a.remove();
const TITLES = { home: "Greyfin", markets: "Markets", labs: "AI labs", watch: "Replays", try: "Submit", connect: "Connect", docs: "Docs", ops: "Board" };
const OPS = "inside/ops/board.js";
const loaded = new Map();
const root = document.documentElement;
const gate = $("#gate"), app = $("#app"), form = $("#open"), input = $("#code"), say = $("#say");
$("#open .sub").textContent = t("gate", "sub");
say.replaceChildren(...tx("gate", "private", { email: mail() }));

/* ---------- the window's height in px (--vh), set at load and when the width changes, not on every resize ---------- */
let vhWidth = innerWidth;
const setVh = () => root.style.setProperty("--vh", `${innerHeight / 100}px`);
setVh();
addEventListener("resize", () => { if (innerWidth !== vhWidth) { vhWidth = innerWidth; setVh(); } });

/* ---------- theme: the viewer's system setting until they pick one, then remembered ---------- */
function dark() {
  const t = root.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}
function themeButton() {
  const b = $("#theme");
  b.setAttribute("aria-label", t("app", dark() ? "light_mode" : "dark_mode"));
  b.dataset.mode = dark() ? "dark" : "light";
}
$("#theme").addEventListener("click", () => {
  const next = dark() ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("gf-theme", next); } catch (e) { /* kept for this visit only */ }
  themeButton();
  dispatchEvent(new CustomEvent("themechange"));
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { themeButton(); dispatchEvent(new CustomEvent("themechange")); });
themeButton();
/* the browser's chrome from the block: the address bar's tint is the paper, the tab icon (the fin) the ink */
function chrome() {
  const cs = getComputedStyle(root), bg = cs.getPropertyValue("--bg").trim(), ink = cs.getPropertyValue("--ink").trim();
  document.querySelector('meta[name="theme-color"]').content = bg;
  const fin = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><path d='M4 26C10 23.5 15.5 14 24.5 3C22.6 11.5 22.8 19 28 26Z' fill='${ink}'/></svg>`;
  const icon = document.querySelector('link[rel="icon"]') || document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
  icon.href = `data:image/svg+xml,${encodeURIComponent(fin)}`;
}
chrome();
addEventListener("themechange", chrome);

/* ---------- routing ---------- */
function route() {
  let hsh = decodeURIComponent(location.hash.slice(1));
  for (const [o, n] of Object.entries(OLD)) if (hsh === o || hsh.startsWith(o + "-") || hsh.startsWith(o + "/")) hsh = n + hsh.slice(o.length);
  const view = VIEWS.find((v) => hsh === v || hsh.startsWith(v + "-") || hsh.startsWith(v + "/")) || "home";
  return { view, sub: hsh.length > view.length && hsh.startsWith(view) ? hsh.slice(view.length + 1) : "" };
}
let current = null;
async function show() {
  if (app.hidden) return;
  const { view, sub } = route();
  if (view !== current) { current = view; window.scrollTo(0, 0); }
  for (const v of VIEWS) {
    const on = v === view;
    $(`#v-${v}`).hidden = !on;
    for (const a of document.querySelectorAll(`.bar nav a[href="#${v}"], .bar .cta[href="#${v}"]`)) {
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
  }
  document.title = view === "home" ? "Greyfin" : `${TITLES[view]} · Greyfin`;
  document.body.dataset.view = view;
  let mod = loaded.get(view);
  if (!mod) {
    mod = view === "ops" ? opsView() : import(`./views/${view}.js`).then((m) => m.mount($(`#v-${view}`)));
    loaded.set(view, mod);
  }
  const v = await mod;
  if (v && v.show) await v.show(sub);
}
addEventListener("hashchange", () => { show(); });

/* ---------- the operator's view: a Greyfin key only, from inside data (it never ships with the shell) ---------- */
async function opsView() {
  const css = await data(OPS.replace(/\.js$/, ".css"), "text");
  document.head.append(h("style", {}, css));
  const url = URL.createObjectURL(new Blob([await data(OPS, "text")], { type: "text/javascript" }));
  const m = await import(url);
  return m.mount($("#v-ops"), { lib, copy });
}
async function ops() {
  if (!can(OPS) || $("#v-ops")) return;
  const { seasons: all } = await data("inside/board/index.json");
  season.list = all.filter((s) => !s.hidden && can(s.file));
  season.current = season.list[0] || null;
  VIEWS.push("ops");
  $("#main").append(h("section", { class: "view", id: "v-ops", "aria-label": "Board", hidden: true }));
  $(".bar nav").append(h("a", { href: "#ops" }, "Board"));
}

/* ---------- the gate ---------- */
let scene = null;
function startScene() {
  if (scene !== null) return;
  scene = gateScene($("#sea"), { still: reduced }) || false;
  if (scene) requestAnimationFrame(() => gate.classList.add("ready"));
  else gate.classList.add("still");
}

async function enter(animate) {
  await ops();
  app.hidden = false;
  await show();
  if (animate && scene) await scene.open();
  gate.classList.add("open");
  const done = () => { gate.classList.add("gone"); if (scene) scene.stop(); dispatchEvent(new CustomEvent("arena-open")); };
  if (reduced || !animate) done(); else setTimeout(done, 380);
  $("#main").focus({ preventScroll: true });
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = input.value;
  if (!v.trim()) { input.focus(); return; }
  form.classList.add("busy");
  say.classList.remove("no");
  say.textContent = t("gate", "opening");
  try {
    await open(v);
    input.value = "";
    say.textContent = "";
    await enter(true);
  } catch (err) {
    say.replaceChildren(...lines(errorLine(err)));
    say.classList.add("no");
    form.classList.remove("busy");
    const key = form.querySelector(".key");
    key.classList.add("no");  /* the code stays, so it can be fixed */
    setTimeout(() => key.classList.remove("no"), 1600);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
});

$("#leave").addEventListener("click", () => {
  forget();
  location.hash = "";
  location.reload();
});

/* the address in a message stays a link */
function lines(text) {
  const at = text.indexOf("hello@greyfin.ai");
  if (at < 0) return [text];
  return [text.slice(0, at), mail(), text.slice(at + "hello@greyfin.ai".length)];
}
function mail() {
  const a = document.createElement("a");
  a.href = "mailto:hello@greyfin.ai?subject=Arena"; a.textContent = "hello@greyfin.ai";
  return a;
}

/* ---------- start ---------- */
(async function start() {
  const link = location.hash.match(/(?:^#|&)code=([^&]+)/);
  /* a link may name the view it opens on (#markets&code=...): the code leaves the address bar, the view stays */
  const land = link ? location.hash.slice(1).split("&").find((x) => x && !x.startsWith("code=")) || "" : "";
  if (link) history.replaceState(null, "", location.pathname + location.search + (land ? `#${land}` : ""));
  if (link) try { link[1] = decodeURIComponent(link[1]).trim(); } catch (e) { /* kept as written */ }
  const kept = recall();
  const secret = link ? link[1] : kept && (kept.code || kept.key);
  if (secret) {
    try { await open(secret); await enter(false); return; } catch (e) {
      forget();
      /* say why the link's code didn't open. One the service couldn't check (it was down: j39 x1 met a bare gate
         and took it for a revoked code) stays in the box, so the arrow tries again; a refused one is not kept. */
      const down = !(e instanceof lib.APIError) || e.status === 0 || e.status >= 500;
      say.replaceChildren(...lines(down ? t("gate", "down") : errorLine(e)));
      say.classList.add("no");
      if (down) input.value = secret;
    }
  }
  startScene();
  gate.querySelector("h1").focus({ preventScroll: true });
  setTimeout(() => input.focus({ preventScroll: true }), 50);
})();
