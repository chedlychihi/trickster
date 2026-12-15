// The new dashboard's page at /new (docs/specs/new-dashboard.md, values 1 and 13; story #405): the menu and the place the built file
// fills in, drawn here so they stand before any script runs. The project's theme comes after the base palette (tokens.js). Never a
// form, a key or an inline script: the page's CSP refuses one. Tests: test/journeys/new-base.test.js.
const { esc, icon, iconSprite } = require("../html");
const { rootCss } = require("../tokens");

const VERSION = require("../../../package.json").version;
const FLAT = [["board", "/", "Board", "board"], ["inbox", "/inbox", "Inbox", "inbox"], ["checks", "/new/checks", "Checks", "check"]];
const OLD = [["runs", "/runs", "Runs", "play"], ["changes", "/changes", "What changed", "spark"], ["todo", "/todo", "To-do", "list"]];
const COUNTS = { board: "needs", inbox: "inbox", checks: "running" }; // an empty number the script fills in (the Board's script, dashboard-src/main.jsx)

const link = ([id, href, label, glyph], now) => `<a data-menu-item="${esc(id)}" href="${esc(href)}"${id === now ? ' aria-current="page"' : ""}>${icon(glyph, 16)}<span>${esc(label)}</span>${COUNTS[id] ? `<em class="count" data-count="${COUNTS[id]}"></em>` : ""}</a>`;

/** The menu: three pages flat, every page not replaced yet folded at its old address; a project's own page there too */
function menu(registry, now) {
  const own = registry.pages.filter((page) => !page.problem).map((page) => [`x/${page.slug}`, `/x/${page.slug}`, page.name, "layers"]);
  return `<nav data-menu aria-label="Pages">${FLAT.map((one) => link(one, now)).join("")}<details data-fold="old-pages"><summary>Old pages</summary>${[...OLD, ...own].map((one) => link(one, now)).join("")}</details></nav>`;
}

/** The whole HTML of /new */
function newPage({ state, registry, inbox = false, checks = false }) {
  const { project = {}, dashboard } = state.config;
  const foot = `<p class="side-foot">${project.owner ? `Owner ${esc(project.owner)}` : "No owner set"}<br>trickster ${esc(VERSION)}</p>`;
  const title = checks ? "Checks" : inbox ? "Inbox" : "Board";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · trickster</title><link rel="stylesheet" href="/assets/app.css"><style data-theme>${rootCss(dashboard?.theme)}</style></head>
<body><div id="app" data-project="${esc(project.name)}" data-title="${title}"><aside class="side"><div class="brand"><i></i>trickster</div>${menu(registry, checks ? "checks" : inbox ? "inbox" : "board")}${foot}</aside><div data-root></div></div>
${iconSprite()}<script src="/assets/rows.js"></script><script src="/assets/app.js"></script></body></html>`;
}

module.exports = { newPage };
