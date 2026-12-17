// Dashboard frame and flat menu, escaped before any script runs. Project pages keep their own body.
const { esc, icon, iconSprite } = require("../html");
const { rootCss } = require("../tokens");
const { mainPin, dashboardLine } = require("../../lib/stale");

const VERSION = require("../../../package.json").version;
const FLAT = [["board", "/", "Board", "board"], ["inbox", "/inbox", "Inbox", "inbox"], ["checks", "/checks", "Checks", "check"]];
const COUNTS = { board: "needs", inbox: "inbox", checks: "running" }; // an empty number the script fills in (the Board's script, dashboard-src/main.jsx)

const link = ([id, href, label, glyph], now) => `<a data-menu-item="${esc(id)}" href="${esc(href)}"${id === now ? ' aria-current="page"' : ""}>${icon(glyph, 16)}<span>${esc(label)}</span>${COUNTS[id] ? `<em class="count" data-count="${COUNTS[id]}"></em>` : ""}</a>`;

/** The three pages and the project's own pages, each with its address. */
function menu(registry, now) {
  const own = registry.pages.filter((page) => !page.problem).map((page) => [`x/${page.slug}`, `/x/${page.slug}`, page.name, "layers"]);
  return `<nav data-menu aria-label="Pages">${[...FLAT, ...own].map((one) => link(one, now)).join("")}</nav>`;
}

/** The whole HTML of /new */
function newPage({ state, registry, inbox = false, checks = false, boot = "", title: ownTitle, active, body }) {
  const { project = {}, dashboard } = state.config;
  const foot = `<p class="side-foot">${project.owner ? `Owner ${esc(project.owner)}` : "No owner set"}<br>trickster ${esc(VERSION)}</p>`;
  const title = ownTitle ?? (checks ? "Checks" : inbox ? "Inbox" : "Board");
  const warning = dashboardLine(VERSION, mainPin(state.root));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · trickster</title><link rel="stylesheet" href="/assets/app.css"><style data-theme>${rootCss(dashboard?.theme)}</style></head>
<body data-boot="${esc(boot)}"><div id="app" data-project="${esc(project.name)}" data-title="${esc(title)}"><aside class="side"><div class="brand"><i></i>trickster</div>${menu(registry, active ?? (checks ? "checks" : inbox ? "inbox" : "board"))}${warning ? `<p data-stale>${esc(warning)}</p>` : ""}${foot}</aside>${body === undefined ? '<div data-root></div>' : `<main class="content">${body}</main>`}</div>
${iconSprite()}${body === undefined ? '<script src="/assets/rows.js"></script><script src="/assets/app.js"></script>' : ""}</body></html>`;
}

module.exports = { newPage };
