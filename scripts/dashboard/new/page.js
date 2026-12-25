// Dashboard frame and flat menu, escaped before any script runs. Project pages keep their own body.
const { esc, icon, iconSprite } = require("../html");
const { rootCss } = require("../tokens");
const { mainPin, dashboardLine } = require("../../lib/stale");

const VERSION = require("../../../package.json").version;
const FLAT = [["board", "/", "Board", "board"], ["checks", "/checks", "Checks", "check"]];
const COUNTS = { board: "needs", checks: "running" }; // an empty number the script fills in (the Board's script, dashboard-src/main.jsx)

const link = ([id, href, label, glyph], now) => `<a data-menu-item="${esc(id)}" href="${esc(href)}"${id === now ? ' aria-current="page"' : ""}>${icon(glyph, 16)}<span>${esc(label)}</span>${COUNTS[id] ? `<em class="count" data-count="${COUNTS[id]}"></em>` : ""}</a>`;

// the board's own signs (#965), drawn once like the sprite's
const SIGNS = { list: '<path d="M11 6h10M11 12h10M11 18h10M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>', shield: '<path d="M12 3 19 5.5v6c0 4.5-3 7.5-7 9-4-1.500-7-4.500-7-9v-6z"/><path d="m8.5 11.5 2.5 2.5 4.5-4.5"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>', pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>' };
const signs = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(SIGNS).map(([name, drawing]) => `<symbol id="ico-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${drawing}</symbol>`).join("")}</svg>`;

/** The two pages and the project's own pages, each with its address. */
function menu(registry, now) {
  const own = registry.pages.filter((page) => !page.problem).map((page) => [`x/${page.slug}`, `/x/${page.slug}`, page.name, "layers"]);
  return `<nav data-menu aria-label="Pages">${[...FLAT, ...own].map((one) => link(one, now)).join("")}</nav>`;
}

/** The whole HTML of /new */
function newPage({ state, registry, checks = false, boot = "", title: ownTitle, active, body }) {
  const { project = {}, dashboard } = state.config;
  const foot = `<div class="side-foot"><button type="button" role="switch" aria-checked="true" data-motion-switch>Animations: on</button><br>${project.owner ? `Owner ${esc(project.owner)}` : "No owner set"}<br>trickster ${esc(VERSION)}</div>`;
  const title = ownTitle ?? (checks ? "Checks" : "Board");
  const warning = dashboardLine(VERSION, mainPin(state.root));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · trickster</title><link rel="stylesheet" href="/assets/app.css"><style data-theme>${rootCss(dashboard?.theme)}</style></head>
<body data-boot="${esc(boot)}"><div id="app" data-project="${esc(project.name)}" data-title="${esc(title)}"><aside class="side"><div class="brand"><i></i>trickster</div>${menu(registry, active ?? (checks ? "checks" : "board"))}${warning ? `<p data-stale>${esc(warning)}</p>` : ""}${foot}</aside>${body === undefined ? '<div data-root></div>' : `<main class="content">${body}</main>`}</div>
${iconSprite()}${signs()}${body === undefined ? '<script src="/assets/rows.js"></script><script src="/assets/app.js"></script>' : ""}</body></html>`;
}

module.exports = { newPage };
