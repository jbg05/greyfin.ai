/* Docs: how scoring works (plain words, written for this app), then j18's API pages and j23's desk-pack quickstart,
   rendered at build time with j18's own Markdown renderer. Routes: #docs-<page>, #docs-<page>-<heading>. On a phone
   the contents (this page's sections, then the other pages) become one select above the page. */
import { h, data, who, can, copyText, codeBlock, blobURL, put, add, fadeWide, maskKey, ADDR } from "../lib.js";
import { scoringFlow } from "../diagram.js";
import { t, tx } from "../words.js";

/* figures a page asks for with a paragraph of its own, "[[name]]" */
const FIG = { flow: scoringFlow };

let root, pages, nav, pick, body, desk = null;

export async function mount(el) {
  root = el;
  ({ pages } = await data("outside/docs/pages.json"));
  pages = pages.filter((p) => p.id !== "README");  /* its list of pages is the contents beside it */
  if (can("outside/desk/index.json")) desk = await data("outside/desk/index.json");
  nav = h("nav", { class: "toc", "aria-label": t("docs", "aria_toc") });
  pick = h("span", { class: "pick toc-pick" }, h("select", { "aria-label": t("docs", "aria_page"), onchange: (e) => go(e.target) }));
  body = h("article", { class: "prose" });
  add(root, h("div", { class: "docs" }, nav, h("div", { class: "page" }, pick, body)));
  return { show };
}

function show(sub) {
  const page = pages.find((p) => sub === p.id || sub.startsWith(p.id + "-")) || pages[0];
  put(nav, h("ol", {}, pages.map((p) => h("li", {},
    h("a", { href: `#docs-${p.id}`, "aria-current": p === page ? "page" : null }, p.label),
    p === page && p.heads.length ? h("ol", {}, p.heads.map((x) => h("li", {}, h("a", { href: `#${x.id}` }, x.text)))) : null))));
  put(pick.querySelector("select"), h("option", { value: "" }, t("docs", "pick")),
    page.heads.length ? h("optgroup", { label: t("docs", "pick_here") }, page.heads.map((x) => h("option", { value: `#${x.id}` }, x.text))) : null,
    h("optgroup", { label: t("docs", "pick_pages") }, pages.filter((p) => p !== page).map((p) => h("option", { value: `#docs-${p.id}` }, p.label))));
  if (body.dataset.page !== page.id) {
    body.dataset.page = page.id;
    /* the docs' placeholders, filled with what this page knows: the Arena's own address and the visitor's key, masked
       on screen and whole in what a Copy takes (as on Connect: a tester pasted "<your key>" from here, j39 x1) */
    const shown = maskKey(who.key);
    body.innerHTML = page.html.replaceAll("&lt;the address Greyfin gave you&gt;", ADDR).replaceAll("&lt;the address on your page&gt;", ADDR)
      .replaceAll("&lt;your key&gt;", shown || "&lt;your key&gt;");
    for (const pre of body.querySelectorAll("pre")) {
      const wrap = h("div", { class: "code" });
      pre.replaceWith(wrap);
      const btn = h("button", { type: "button", class: "copy" }, t("docs", "copy"));
      btn.addEventListener("click", () => copyText(shown ? pre.innerText.replaceAll(shown, who.key) : pre.innerText, btn));
      const lang = (pre.querySelector("code")?.className.match(/language-(\w+)/) || [])[1] || "";
      add(wrap, h("div", { class: "cbar" }, h("span", {}, { bash: "Shell", python: "Python", json: "JSON" }[lang] || lang), btn), pre);
      fadeWide(wrap);
    }
    for (const x of body.querySelectorAll("table")) { const s = h("div", { class: "table" }); x.replaceWith(s); add(s, x); }
    for (const p of body.querySelectorAll("p")) {
      const m = /^\[\[(\w+)\]\]$/.exec(p.textContent.trim());
      if (m && FIG[m[1]]) p.replaceWith(FIG[m[1]]()); else if (m) p.remove();
    }
    if (page.id === "desk" && desk && desk.hedgers.some((x) => can(x.file))) add(body, hedgers());
    scrollTo({ top: 0 });
  }
  const target = sub && sub !== page.id ? document.getElementById(`docs-${sub}`) : null;
  if (target) target.scrollIntoView({ block: "start" });
}

/* the phone's contents: go to the picked section or page; a section already in the address scrolls back into view */
function go(sel) {
  const to = sel.value;
  sel.value = "";
  if (!to) return;
  if (location.hash === to) document.getElementById(to.slice(1))?.scrollIntoView({ block: "start" });
  else location.hash = to;
}

/* The trained hedgers: one command that puts them where the page's example loads them (hedgers/ beside the code, on
   the machine that runs it: a tester found the browser's downloads never reach that machine, j39 x1), then a download
   per file. The command reads the key from GREYFIN_API_KEY, as the SDK does, so no key is in it. */
function hedgers() {
  const files = desk.hedgers.filter((x) => can(x.file));
  const cmd = ["mkdir -p hedgers", ...files.map((x) =>
    `curl -fsS -H "Authorization: Bearer $GREYFIN_API_KEY" ${ADDR}/data/${x.file} -o hedgers/${x.name}`)].join("\n");
  return h("section", { class: "downloads" },
    h("h2", {}, t("docs", "hedgers_title")),
    h("p", {}, ...tx("docs", "hedgers", { code: h("code", {}, "LearnedHedge.from_file") })),
    h("p", {}, ...tx("docs", "hedgers_fetch", { dir: h("code", {}, "hedgers/") })),
    codeBlock(cmd, cmd, "bash"),
    h("p", {}, t("docs", "hedgers_one")),
    h("ul", {}, files.map((x) => h("li", {},
      h("button", { type: "button", class: "dl", onclick: async () => {
        const a = h("a", { href: await blobURL(x.file), download: x.name }); document.body.append(a); a.click(); a.remove();
      } }, x.name)))));
}
