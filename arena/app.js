/* The app: the gate (a page of the site under greyfin.ai's own bar: the code, and what it opens), then the views under
   the Arena's bar, whose Greyfin goes back to the site. Routes: #home #markets #labs #watch #try #connect #docs, with a
   view's own state after a slash or a hyphen (#docs-quickstart, #watch-<replay>, #watch/yours). Earlier routes (#desk,
   #enter) still open their views; any other route opens the overview. A Greyfin key also gets the operator's view
   (#ops), loaded from inside data.
   An invite link (#code=...) opens straight in; the code is read from the fragment, never the query string, and the
   fragment is cleared at once. A preview (no service) has no Try: its route and links go to Connect. */
import * as lib from "./lib.js";
import * as copy from "./copy.js";
import { t, tx } from "./words.js";
import { mountSea, flown } from "./sea.js";

const { open, recall, forget, errorLine, $, reduced, data, can, season, h } = lib;
const PREVIEW = lib.MODE === "preview";
const VIEWS = ["home", "markets", "labs", "watch", ...(PREVIEW ? [] : ["try"]), "connect", "docs"];
const OLD = { enter: PREVIEW ? "connect" : "try", desk: "markets", ...(PREVIEW ? { try: "connect" } : {}) };
if (PREVIEW) for (const a of document.querySelectorAll('a[href="#try"]')) a.remove();
const TITLES = { home: "Greyfin", markets: "Markets", labs: "Environments", watch: "Replays", try: "Submit", connect: "Connect", docs: "Docs", ops: "Board" };
const OPS = "inside/ops/board.js";
const loaded = new Map();
const root = document.documentElement;
const gate = $("#gate"), app = $("#app"), form = $("#open"), input = $("#code"), say = $("#say");
$("#open h1").textContent = t("gate", "title");
$("#open .lede").textContent = t("gate", "lede");
$("#open label").textContent = t("gate", "code");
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
/* one button in each bar (the code page's and the Arena's), both kept in step */
const themes = document.querySelectorAll(".theme");
function themeButton() {
  for (const b of themes) {
    b.setAttribute("aria-label", t("app", dark() ? "light_mode" : "dark_mode"));
    b.dataset.mode = dark() ? "dark" : "light";
  }
}
for (const b of themes) b.addEventListener("click", () => {
  const next = dark() ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("gf-theme", next); } catch (e) { /* kept for this visit only */ }
  themeButton();
  dispatchEvent(new CustomEvent("themechange"));
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { themeButton(); dispatchEvent(new CustomEvent("themechange")); });
themeButton();
/* the browser's chrome from the block: the address bar's tint is the paper. The tab icon (the fin) follows the
   browser's own light or dark, which is what its tab strip is drawn in, not the page's */
const FIN = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><style>path{fill:#111316}@media (prefers-color-scheme:dark){path{fill:#e7e9eb}}</style><path d='M4 26C10 23.5 15.5 14 24.5 3C22.6 11.5 22.8 19 28 26Z'/></svg>";
(document.querySelector('link[rel="icon"]') || document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" })))
  .href = `data:image/svg+xml,${encodeURIComponent(FIN)}`;
function chrome() {
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--bg").trim();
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
  $("#app .bar nav").append(h("a", { href: "#ops" }, "Board"));
}

/* ---------- the gate ---------- */
/* shown once no kept code opened the Arena (until then the page is the bar alone). Arriving by the front page's flight
   across the water, the water comes first and finishes the flight, and the words come up after it. */
let sea = null;
const landing = flown("gate");
function showGate() {
  document.title = `${t("gate", "title_short")} · Greyfin`;
  gate.classList.add("ready");
  /* the water behind the code, its horizon just under the form; without WebGL2 the page is the form alone */
  if (sea || gate.classList.contains("flat")) return;
  const scene = $("#gate .g-sea");
  const horizon = () => Math.min(.82, Math.max(.45, (form.offsetTop + form.offsetHeight + (innerWidth < 720 ? 52 : 40)) / scene.clientHeight));
  sea = mountSea($("#gate .sea"), { scene: "gate", dark, horizon, arrive: landing });
  window.__sea = sea;
  if (!sea) { gate.classList.add("flat"); return; }
  if (landing && !reduced) gate.classList.add("landing");
  addEventListener("themechange", () => sea.theme());
}

/* back to greyfin.ai from the code page is the same flight the other way */
for (const a of gate.querySelectorAll('a[href="https://greyfin.ai/"]')) a.addEventListener("click", (e) => {
  if (!sea || reduced || a.origin !== location.origin || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  if (sea.flying()) return;
  for (const f of ["/", "/front-figure.js"]) document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href: f }));
  gate.classList.add("away");
  sea.leave("home", a.href);
});
addEventListener("pageshow", (e) => { if (e.persisted && sea) { gate.classList.remove("away", "landing"); sea.reset(); } });

async function enter(animate) {
  await ops();
  gate.classList.add("gone");
  app.hidden = false;
  if (animate && !reduced) app.classList.add("arrive");
  await show();
  dispatchEvent(new CustomEvent("arena-open"));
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
  /* flown in with a code kept: the water finishes the flight while the code is checked, then the Arena opens */
  const docking = landing && secret && !reduced;
  if (docking) { gate.classList.add("keyed"); showGate(); }
  if (secret) {
    const t0 = performance.now();
    try {
      await open(secret);
      if (docking && sea) await new Promise((r) => setTimeout(r, Math.max(0, 1000 - (performance.now() - t0))));
      await enter(docking); return;
    } catch (e) {
      gate.classList.remove("keyed");
      forget();
      /* say why the link's code didn't open. One the service couldn't check (it was down: j39 x1 met a bare gate
         and took it for a revoked code) stays in the box, so the arrow tries again; a refused one is not kept. */
      const down = !(e instanceof lib.APIError) || e.status === 0 || e.status >= 500;
      say.replaceChildren(...lines(down ? t("gate", "down") : errorLine(e)));
      say.classList.add("no");
      if (down) input.value = secret;
    }
  }
  showGate();
  gate.querySelector("h1").focus({ preventScroll: true });
  setTimeout(() => input.focus({ preventScroll: true }), 50);
})();
