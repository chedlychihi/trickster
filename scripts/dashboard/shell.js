// The page shell every page is drawn in: the sidebar (the core pages, then the project's extension pages, a problem
// line for each extension that did not load; its foot: the project's owner and whether this clone is the owner's), the
// head (topbar.js), the Ctrl K palette and the page itself. The page holds no key (#900): assets/key.js keeps it in the
// browser and sends it on every POST. Tests: test/phase6-dashboard.test.js.
const { esc, icon, iconSprite, part } = require("./html");
const { rootCss } = require("./tokens");
const { isOwner } = require("../lib/workflow-mode");
const { boardHead, needsYou } = require("./board");
const { isRunning } = require("./run-rows");
const { topBar, needsOf } = require("./topbar");
const { dot, pill, dialog, button } = require("./ui");

// The served style sheets in page order: the old sheets, then ui.css and ui-pages.css (server.js serves each)
const SHEETS = ["look.css", "board.css", "board-truth.css", "panel.css", "ui.css", "ui-pages.css"];

// One flat list (dashboard-plan-1.png: Board, To-do, Codex, Checks, Runs, then What changed and the Inbox with its count);
// `wide` ones hide under 1100 px
const CORE = [
  { path: "/", label: "Board", icon: "board" },
  { path: "/todo", label: "To-do", icon: "list", wide: true },
];
const MORE = [
  { path: "/checks", label: "Checks", icon: "check", wide: true },
  { path: "/runs", label: "Runs", icon: "play", wide: true },
  { path: "/changes", label: "What changed", icon: "spark", wide: true },
  { path: "/#inbox", label: "Inbox", icon: "inbox", inbox: true },
  { path: "/new", label: "New dashboard", icon: "spark", wide: true }, // side by side until it replaces the old pages (new-dashboard.md, value 13)
];

/** The sidebar's foot: whose clone this is */
function ownerLine(config, user) {
  const owner = config.project?.owner;
  if (!owner) return "No owner set";
  const mine = isOwner({ config, user });
  return `Owner <b>${esc(owner)}</b> · ${mine ? "this clone" : user ? "another clone" : "this clone's login unknown"}`;
}

/** The palette's jumps: the pages, then the open stories (their text escaped; the client filters what it shows) */
function jumps(pages, stories) {
  return [...pages.map((page) => `<a data-jump href="${esc(page.path)}">${icon(page.icon || "layers", 14)} ${esc(page.label)}</a>`),
    ...stories.map((item) => `<a data-jump href="/story/${item.id}">#${item.id} ${esc(item.title)}</a>`)].join("");
}

function navigation(registry, state) {
  const extensions = registry.pages.filter((page) => !page.problem).map((page) => ({ path: `/x/${page.slug}`, label: page.name, icon: "layers", wide: true }));
  const main = [...CORE, ...(state && require("./codex").enabled(state) ? [{ path: "/codex", label: "Codex", icon: "agent" }] : [])];
  const more = [...MORE, ...extensions];
  return { main, more };
}

/** The finished red runs still open: on main, or on a branch an open story holds, with no later finished green run of that branch */
function openRedRuns(state) {
  const done = state.checks.filter((run) => !isRunning(run, state.now)), open = new Set(state.list.items.filter((item) => item.stage !== "done" && item.link?.branch).map((item) => item.link.branch));
  const fixed = (run) => done.some((one) => one.branch === run.branch && Date.parse(one.at) > Date.parse(run.at) && (run.branch === "main" || !one.red)); // main: only its latest run counts
  return done.filter((run) => run.red && (!run.branch || run.branch === "main" || open.has(run.branch)) && !fixed(run));
}
function navCounts(state, registry, active = "/") {
  const { main, more } = navigation(registry, state);
  const checking = state.checks.some((run) => isRunning(run, state.now));
  const redRuns = openRedRuns(state).length, red = redRuns > 0; // the badge counts the red runs still open (#890)
  const counts = { "/": ["board", needsYou(state.list.items, state.prs, state).length], "/checks": ["checks", red ? redRuns : checking ? 1 : 0],
    "/codex": ["codex", (state.jobs || []).filter((job) => ["running", "done"].includes(job.state)).length], "/#inbox": ["inbox", require("./inbox").inboxOf(state).n] };
  const links = (items) => items.map((page) => {
    const [kind, count] = counts[page.path] || [];
    const badge = count ? `<span class="nav-count" data-count="${kind}"${kind === "checks" ? ` aria-label="${red ? "Red checks" : "Checks running"}" title="${red ? `${count} red run${count === 1 ? "" : "s"}` : "Checks running"}"` : ""}>${kind === "checks" ? dot({ status: red ? "red" : "running", title: red ? "Red checks" : "Checks running" }) : ""}${pill({ text: count, status: kind === "checks" ? (red ? "red" : "running") : "faint" })}</span>` : "";
    return `<a class="nav${page.path === active ? " on" : ""}${page.wide ? " wide" : ""}" href="${esc(page.path)}"${page.inbox ? " data-inbox-open" : ""}>${icon(page.icon)} ${esc(page.label)}${badge}</a>`;
  }).join("");
  return part("nav-counts", `${links(main)}${links(more)}`);
}

const SHORTCUTS = ["j / k · Next / previous card", "h / l · Previous / next column", "i · Inbox column", "1 2 3 H · Triage the open Inbox story", "Space / Enter · Open card", "a · Answer", "o / c · Look OK / Needs changes","p · Set main story", "? · Shortcuts", "1–5 · Board, To-do list, Codex inbox, Checks, Runs", "Ctrl K / · Search", "N · New idea", "Esc · Close"];
const ideaDialog = () => dialog({ title: "New idea", data: { "data-idea": "" }, formData: { "data-idea-dialog": "" },
  body: '<label><span data-vh>Your idea</span><textarea name="text" rows="5" required placeholder="What should change? The first line is the title."></textarea></label><p class="faint">It goes to the Inbox. Ctrl Enter adds, Esc closes.</p>',
  buttons: `${button({ label: "Cancel", data: { "data-idea-cancel": "" } })}<kbd>Ctrl Enter</kbd>${button({ label: "Add idea", kind: "primary", type: "submit", keys: "Control+Enter" })}` });

/** The whole HTML page */
function shell({ title, active, body, registry, state, user, version = "", boot = "" }) {
  const { main, more } = navigation(registry, state);
  const pages = [...main, ...more];
  const nav = navCounts(state, registry, active);
  const problems = registry.problems.length ? `<section class="problems" data-problems>${icon("alert", 14)} Extensions: <ul>${registry.problems.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></section>` : "";
  const open = (state?.list.items || []).filter((item) => item.stage !== "done");
  const n = active === "/" ? needsYou(state.list.items, state.prs, state).length : 0;
  const tab = active === "/" ? `${n ? `(${n}) ` : ""}Board` : title;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(tab)} · trickster</title>${SHEETS.map((name) => `<link rel="stylesheet" href="/assets/${name}">`).join("")}<style data-theme>${rootCss(state?.config.dashboard?.theme)}</style></head>
<body data-version="${esc(version)}" data-boot="${esc(boot)}"><div id="app"><aside class="side" data-side><div class="brand"><i></i>trickster</div>${nav}${state ? `<p class="side-foot" data-owner>${ownerLine(state.config, user)}</p>` : ""}</aside>
<main class="main">${topBar(state, title, state ? needsOf(state) : [])}
${problems}${body.includes('data-part="head"') || active === "/changes" ? "" : boardHead(state, registry)}<div id="view">${body}</div></main></div>
<dialog class="palette" data-palette aria-label="Search or jump"><input data-palette-input placeholder="Story or page…" aria-label="Search"><nav data-palette-list>${jumps(pages, open)}</nav></dialog>
${ideaDialog()}
${dialog({ title: "Keyboard shortcuts", data: { "data-shortcuts": "" }, body: SHORTCUTS.map((line) => `<p>${esc(line)}</p>`).join("") })}
${iconSprite()}<div id="toast-host" role="status" aria-live="polite"></div><script src="/assets/key.js"></script><script src="/assets/rows.js"></script><script src="/assets/live.js"></script><script src="/assets/client.js"></script><script src="/assets/board-keys.js"></script><script src="/assets/board-actions.js"></script><script src="/assets/board-peek.js"></script><script src="/assets/board-status.js"></script><script src="/assets/board-chips.js"></script><script src="/assets/panel.js"></script><script src="/assets/panel-edit.js"></script></body></html>`;
}

module.exports = { shell, navCounts, CORE, MORE, SHEETS };
