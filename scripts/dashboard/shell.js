// The page shell every page is drawn in: the sidebar (the core pages, then the project's extension pages, a problem
// line for each extension that did not load), the head (the page's title, the project, its owner and whether this
// clone is the owner's, + Idea, the Ctrl K palette) and the page itself. The start token rides on <body> for the page's
// own buttons (client.js sends it on every POST). Tests: test/phase6-dashboard.test.js.
const { esc, icon, plural } = require("./html");
const { themeCss } = require("./tokens");
const { isOwner } = require("../lib/workflow-mode");

const CORE = [
  { path: "/", label: "Board", icon: "board" },
  { path: "/todo", label: "To-do list", icon: "list" },
  { path: "/running", label: "Running now", icon: "play" },
];
const MORE = [
  { path: "/checks", label: "Checks", icon: "shield" },
  { path: "/runs", label: "Runs", icon: "clock" },
];

function ownerLine(config, user) {
  const owner = config.project?.owner;
  if (!owner) return '<span data-owner class="faint">No owner set</span>';
  const mine = isOwner({ config, user });
  return `<span data-owner title="The playbook's owner part applies on the owner's clone only">${icon("user", 14)} Owner: ${esc(owner)} · ${mine ? "this clone" : user ? "another clone" : "this clone's login unknown"}</span>`;
}

/** The palette's jumps: the pages, then the open stories (their text escaped; the client filters what it shows) */
function jumps(pages, stories) {
  return [...pages.map((page) => `<a data-jump href="${esc(page.path)}">${icon(page.icon || "layers", 14)} ${esc(page.label)}</a>`),
    ...stories.map((item) => `<a data-jump href="/story/${item.id}">#${item.id} ${esc(item.title)}</a>`)].join("");
}

/** The whole HTML page */
function shell({ title, active, body, registry, state, token, user }) {
  const extensions = registry.pages.filter((page) => !page.problem).map((page) => ({ path: `/x/${page.slug}`, label: page.name, icon: "layers" }));
  const main = [...CORE, ...(state && require("./codex").enabled(state) ? [{ path: "/codex", label: "Codex inbox", icon: "play" }] : [])];
  const more = [...MORE, ...extensions];
  const pages = [...main, ...more];
  const links = (items) => items.map((page) => `<a class="nav${page.path === active ? " on" : ""}" href="${esc(page.path)}">${icon(page.icon)} ${esc(page.label)}</a>`).join("");
  const nav = `${links(main)}<details class="more" open><summary>More</summary>${links(more)}</details>`;
  const problems = registry.problems.length ? `<section class="problems" data-problems>${icon("alert", 14)} Extensions: <ul>${registry.problems.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></section>` : "";
  const open = (state?.list.items || []).filter((item) => item.stage !== "done");
  const project = state?.config.project?.name || "this project";
  const theme = themeCss(state?.config.dashboard?.theme);
  // shortcut: checks running is 0 until the running-check record exists (a later part), then count it.
  const headLine = `${plural(state?.agents.length || 0, "agent")} working · ${plural(0, "check")} running`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · trickster</title><link rel="stylesheet" href="/assets/look.css">${theme ? `<style data-theme>${theme}</style>` : ""}</head>
<body data-token="${esc(token)}"><div id="app"><aside class="side"><div class="brand"><i></i>trickster</div><button type="button" class="search" data-palette-open>${icon("search", 14)} Search or jump <kbd>Ctrl K</kbd></button>${nav}</aside>
<main class="main"><header class="top"><h1>${esc(title)}</h1><span class="muted">${esc(project)}</span>${state ? ownerLine(state.config, user) : ""}<div class="grow"></div><span data-head-line class="agents">${esc(headLine)}</span><span class="live" data-live>live</span><button type="button" class="primary" data-idea-open>${icon("plus", 14)} Idea <kbd>N</kbd></button></header>
${problems}<div id="view">${body}</div></main></div>
<dialog class="palette" data-palette aria-label="Search or jump"><input data-palette-input placeholder="Story or page…" aria-label="Search"><nav data-palette-list>${jumps(pages, open)}</nav></dialog>
<dialog class="idea" data-idea aria-label="New idea"><form data-idea-dialog method="dialog"><h2>New idea</h2><textarea name="text" rows="5" required placeholder="What should change? The first line is the title."></textarea><p class="faint">It goes to the Inbox. Ctrl Enter adds, Esc closes.</p><div class="row"><div class="grow"></div><button type="button" data-idea-cancel>Cancel</button><button class="primary">Add idea</button></div></form></dialog>
<script src="/assets/client.js"></script></body></html>`;
}

module.exports = { shell, CORE, MORE };
