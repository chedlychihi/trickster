// The page shell every page is drawn in: the sidebar (the core pages, then the project's extension pages, a problem
// line for each extension that did not load), the head (the page's title, the project, its owner and whether this
// clone is the owner's, + Idea, the Ctrl K palette) and the page itself. The start token rides on <body> for the page's
// own buttons (client.js sends it on every POST). Tests: test/phase6-dashboard.test.js.
const { esc, icon, part } = require("./html");
const { themeCss } = require("./tokens");
const { isOwner } = require("../lib/workflow-mode");
const { boardHead, needsYou } = require("./board");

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

function navigation(registry, state) {
  const extensions = registry.pages.filter((page) => !page.problem).map((page) => ({ path: `/x/${page.slug}`, label: page.name, icon: "layers" }));
  const main = [...CORE, ...(state && require("./codex").enabled(state) ? [{ path: "/codex", label: "Codex inbox", icon: "play" }] : [])];
  const more = [...MORE, ...extensions];
  return { main, more };
}

function navCounts(state, registry, active = "/") {
  const { main, more } = navigation(registry, state);
  const counts = { "/": ["board", needsYou(state.list.items).length], "/checks": ["checks", state.checks[0]?.red ? 1 : 0],
    "/codex": ["codex", (state.jobs || []).filter((job) => ["running", "done"].includes(job.state)).length] };
  const links = (items) => items.map((page) => {
    const [kind, count] = counts[page.path] || [];
    const badge = count ? `<span class="nav-count${kind === "checks" ? " red-dot" : ""}" data-count="${kind}"${kind === "checks" ? ' aria-label="Red checks"' : ""}>${kind === "checks" ? "" : count}</span>` : "";
    return `<a class="nav${page.path === active ? " on" : ""}" href="${esc(page.path)}">${icon(page.icon)} ${esc(page.label)}${badge}</a>`;
  }).join("");
  return part("nav-counts", `${links(main)}<details class="more" open><summary>More</summary>${links(more)}</details>`);
}

/** The whole HTML page */
function shell({ title, active, body, registry, state, token, user, version = "", boot = token }) {
  const { main, more } = navigation(registry, state);
  const pages = [...main, ...more];
  const nav = navCounts(state, registry, active);
  const problems = registry.problems.length ? `<section class="problems" data-problems>${icon("alert", 14)} Extensions: <ul>${registry.problems.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></section>` : "";
  const open = (state?.list.items || []).filter((item) => item.stage !== "done");
  const project = state?.config.project?.name || "this project";
  const theme = themeCss(state?.config.dashboard?.theme);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · trickster</title><link rel="stylesheet" href="/assets/look.css">${theme ? `<style data-theme>${theme}</style>` : ""}</head>
<body data-token="${esc(token)}" data-version="${esc(version)}" data-boot="${esc(boot)}"><div id="app"><aside class="side"><div class="brand"><i></i>trickster</div><button type="button" class="search" data-palette-open>${icon("search", 14)} Search or jump <kbd>Ctrl K</kbd></button>${nav}</aside>
<main class="main"><header class="top"><h1>${esc(title)}</h1><span class="muted">${esc(project)}</span>${state ? ownerLine(state.config, user) : ""}<div class="grow"></div><button type="button" data-refresh hidden>changed: refresh</button><span class="live" data-live data-state="off">reconnecting</span><button type="button" class="primary" data-idea-open>${icon("plus", 14)} Idea <kbd>N</kbd></button></header>
<div class="reconnect" data-reconnect hidden>Connection lost: reconnecting…</div>${problems}${body.includes('data-part="head"') ? "" : boardHead(state, registry)}<div id="view">${body}</div></main></div>
<dialog class="palette" data-palette aria-label="Search or jump"><input data-palette-input placeholder="Story or page…" aria-label="Search"><nav data-palette-list>${jumps(pages, open)}</nav></dialog>
<dialog class="idea" data-idea aria-label="New idea"><form data-idea-dialog method="dialog"><h2>New idea</h2><textarea name="text" rows="5" required placeholder="What should change? The first line is the title."></textarea><p class="faint">It goes to the Inbox. Ctrl Enter adds, Esc closes.</p><div class="row"><div class="grow"></div><button type="button" data-idea-cancel>Cancel</button><button class="primary">Add idea</button></div></form></dialog>
<div id="toast-host" role="status" aria-live="polite"></div><script src="/assets/live.js"></script><script src="/assets/client.js"></script></body></html>`;
}

module.exports = { shell, navCounts, CORE, MORE };
