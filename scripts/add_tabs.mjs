// Replace malloyyo's dashboard dropdown with a row of clickable tabs, in the built site.
//
// malloyyo draws its page switcher as a dropdown and has no setting for tabs, so this
// rewrites the bundled HTML instead. Run it after every `malloyyo dashboard bundle`:
//
//   node scripts/add_tabs.mjs docs
//
// It is safe to run twice: a page that already has tabs gets them rebuilt.
// Data refreshes don't need it; only rebuilding the site does.
import fs from "node:fs";
import path from "node:path";

// Tab order and labels. `page` is the dashboard's file name (dashboards/<page>.malloy).
const TABS = [
  { page: "overview", label: "Overview" },
  { page: "violations", label: "What Inspectors Find" },
  { page: "closures_map", label: "Where Restaurants Get Closed" },
];

const CSS = `<style id="dash-tabs-css">
.dash-tabs{display:flex;gap:2px;flex-wrap:wrap;align-items:center}
.dash-tabs a{color:#c9ced6;text-decoration:none;padding:6px 12px;border-radius:6px;font:13px system-ui,-apple-system,sans-serif;white-space:nowrap}
.dash-tabs a:hover{background:#1f232a;color:#fff}
.dash-tabs a.on{background:#fff;color:#000;font-weight:600}
</style>`;

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) {
  console.error("usage: node scripts/add_tabs.mjs <built site folder, e.g. docs>");
  process.exit(1);
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function tabsHtml(active) {
  const links = TABS.filter((t) => fs.existsSync(path.join(dir, `${t.page}.html`)))
    .map((t) => {
      const on = t.page === active;
      return `<a href="./${t.page}.html"${on ? ' class="on" aria-current="page"' : ""}>${esc(t.label)}</a>`;
    })
    .join("");
  return `<div class="dash-tabs" role="navigation" aria-label="Dashboards">${links}</div>`;
}

// Replace whatever follows the home icon inside <nav class="dash-nav"> (the dropdown,
// or tabs from an earlier run) with fresh tabs.
function replaceSwitcher(html, active) {
  const navStart = html.indexOf('<nav class="dash-nav">');
  if (navStart < 0) return null;
  const navEnd = html.indexOf("</nav>", navStart);
  const brandEnd = html.indexOf("</a>", navStart) + "</a>".length;
  if (navEnd < 0 || brandEnd < "</a>".length || brandEnd > navEnd) return null;
  let out = html.slice(0, brandEnd) + tabsHtml(active) + html.slice(navEnd);
  if (!out.includes('id="dash-tabs-css"')) out = out.replace("</head>", `${CSS}\n</head>`);
  return out;
}

// On the home page, list the dashboards in tab order too.
function reorderIndexList(html) {
  return html.replace(/<ul>([\s\S]*?)<\/ul>/, (whole, items) => {
    const lis = items.match(/<li>[\s\S]*?<\/li>/g) || [];
    const rank = (li) => {
      const i = TABS.findIndex((t) => li.includes(`href="./${t.page}.html"`));
      return i < 0 ? TABS.length : i;
    };
    return `<ul>${[...lis].sort((a, b) => rank(a) - rank(b)).join("")}</ul>`;
  });
}

let changed = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".html"))) {
  const page = file.replace(/\.html$/, "");
  const full = path.join(dir, file);
  let html = fs.readFileSync(full, "utf8");
  const replaced = replaceSwitcher(html, page);
  if (replaced == null) {
    console.warn(`  skipped ${file}: no dashboard menu found`);
    continue;
  }
  html = page === "index" ? reorderIndexList(replaced) : replaced;
  fs.writeFileSync(full, html);
  changed++;
  console.log(`  tabs added: ${file}`);
}
if (changed === 0) {
  console.error("No pages changed. Did `malloyyo dashboard bundle` change its HTML?");
  process.exit(1);
}
