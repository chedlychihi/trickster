// Card signals use the same context in lanes, Flat, After merge and On hold.
const { esc, shortTitle, briefOf } = require("./html");
const { clip } = require("../story/text");
const { stageGlyph } = require("./stages");
const { codexOf } = require("./filters");
const { roleColour, tagColour } = require("./roles");
const { laneDot, minutes, elapsed, heldByTrain } = require("./run-rows");
const { storyEstimate } = require("../story/estimates");
const { stepCount, noTick } = require("../story/steps");
const { githubRepo } = require("./prs");
const { partName } = require("./board-truth");
function cardContext(state) {
  const repo = githubRepo(state.root || require("node:path").dirname(state.store.dir));
  return { state, repo, estimates: new Map(), cards: new Map() };
}
function stalled(item, context) {
  if (["inbox", "todo", "done", "hold"].includes(item.stage)) return null;
  const { state, estimates } = context;
  if (state.now - Date.parse(item.touchedAt) > 24 * 3600000) return "No change for 24 h";
  if (!estimates.has(item.id)) estimates.set(item.id, storyEstimate(item, { facts: state.facts, clone: state.store.clone(), kindOf: (id) => state.list.items.find((one) => one.id === id)?.kind || null }));
  const log = item.stageLog || [];
  const start = log.slice(log.findLastIndex((entry) => entry.stage === "todo") + 1).find((entry) => !["inbox", "todo", "hold", "done"].includes(entry.stage));
  return start && state.now - Date.parse(start.at) > 1.5 * estimates.get(item.id).total * 60000 ? "Over its estimate" : null;
}
const CI_COLOURS = { success: "green", failure: "red", pending: "amber" };
/** A PR's dot in its GitHub CI state (state.prs, the GitHub PR read): null means unknown (faint, titled) */
function prDot(pr, state) {
  const prs = state.prs, ci = prs ? prs.find((one) => String(one.number) === String(pr))?.ci : null;
  return `<i class="pr-dot" style="background:var(--${CI_COLOURS[ci] || "faint"})"${prs ? "" : ' title="CI state unknown"'}></i>`;
}
/** The PR line: its GitHub CI dot, then the PR, linked when the origin is on github.com */
function prPill(pr, context) {
  const url = context.repo && `https://github.com/${context.repo}/pull/${encodeURIComponent(pr)}`;
  // The card is an anchor. An object keeps its secondary PR link valid without closing the outer anchor in HTML parsing.
  return `<span class="pr-pill">${prDot(pr, context.state)}${url ? `<object><a href="${esc(url)}">PR #${esc(pr)}</a></object>` : `PR #${esc(pr)}`}</span>`;
}
// Card pictures (dashboard-story-panel.md "Card pictures"): Before = the first, After = the last; never a file path
const pictureName = (file) => String(file || "").split(/[\\/]/).pop();
const shotSrc = (one) => `/api/pictures/${encodeURIComponent(pictureName(one?.path))}`;
const shot = (one, label, alt = label) => `<img src="${esc(shotSrc(one))}" alt="${esc(alt)}" loading="lazy">`;
const beforeAfter = (pictures) => (pictures.length > 1 ? [[pictures[0], "Before"], [pictures.at(-1), "After"]] : pictures.length ? [[pictures[0], "Before"]] : []);
/** A Your look card's cover (labels under) or an After merge card's small thumbnails (labels above) */
function cardShots(item, where) {
  const pairs = beforeAfter(item.pictures || []);
  if (!pairs.length) return "";
  if (where === "look") return `<span class="card-cover">${pairs.map(([one, label]) => `<span class="shot">${shot(one, label)}<small>${label}</small></span>`).join("")}</span>`;
  return `<span class="card-thumbs">${pairs.map(([one, label]) => `<span class="shot"><small>${label}</small>${shot(one, label)}</span>`).join("")}</span>`;
}
/** The kind as shown (`Feature`); the store keeps it lowercase */
const kindLabel = (kind) => esc(kind ? kind[0].toUpperCase() + kind.slice(1) : "");
/** The main story's short title for its chip: no letter prefix, cut at a colon or a parenthesis ("C. Workflow parity (v0.1.5: …)" → "Workflow parity") */
const shortLabel = (main) => shortTitle(String(main.title ?? "").replace(/^[A-Z]\.\s+/, "").replace(/\s+\(.*$/, ""));
/** The main story's short title for a story under one (#342; linked.js re-exports it), its full name in title; else "" */
function parentChip(item, items) {
  const main = require("./filters").mainOf(item, items);
  if (!main) return "";
  return `<span class="parent-chip" data-main-label title="${esc(main.title)}">${esc(shortLabel(main))}</span>`;
}
/** The role of the agent running on the story (the agents-status hook's list), "codex" for a running Codex job on its branch, else null */
function agentOf(item, state) {
  const agent = (state.agents || []).find((one) => one.story === item.id);
  if (agent) return agent.role;
  if (heldByTrain(item, state)) return "train";
  return (state.jobs || []).some((job) => job.state === "running" && job.branch && job.branch === item.link?.branch) ? "codex" : null;
}
const agentChip = (role, state) => (role ? `<span class="agent-chip" data-agent-chip><i style="background:${roleColour(role, state)}"></i>${esc(role)}</span>` : "");
/** The route chip (tiny, normal, risky) when the story has a route */
const routeChip = (item) => (["tiny", "normal", "risky"].includes(item.route?.path) ? `<span class="route-chip" data-route-chip>${item.route.path}</span>` : "");
/** The main story chip, or the dashed "no main" chip of a story with none (#355) */
const mainChip = (item, items) => parentChip(item, items) || '<span class="parent-chip" data-main-label data-none>no main</span>';
/** The card's labels in one row, in this order: main story (dropped inside its lane), kind, route (#355; the agent chip is in the foot) */
const chips = (item, context, flat) => `${flat ? mainChip(item, context.state.list.items) : ""}${kindChip(item.kind)}${routeChip(item)}`;
/** The card's name: "Part N · Name" for a part of a main story, else the short title (the full title goes in title) */
const nameOf = (item, context) => esc(partName(item, context.state.list.items) || shortTitle(item.title));
// The card's pieces
const checkOf = (item, state) => state.checks.find((one) => one.story === item.id || (one.branch && one.branch === item.link?.branch));
const badges = (item) => (item.milestone || item.tag ? `<span class="badges">${item.milestone ? `<span class="milestone-chip">${esc(item.milestone)}</span>` : ""}${item.tag ? `<span class="tag-chip" style="color:var(--${tagColour(item.tag)});border:1px solid color-mix(in srgb,var(--${tagColour(item.tag)}) 40%,transparent)">${esc(item.tag)}</span>` : ""}</span>` : "");
/** `☑ d/t` counted as the panel's Steps (stepCount), and `▣ n` pictures */
function counts(item) {
  const { done, total } = stepCount(item.steps), pictures = item.pictures?.length;
  return total || pictures ? `<span class="card-counts">${total ? `<span class="steps${done === total ? " green" : ""}">☑ ${done}/${total}</span>` : ""}${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}</span>` : "";
}
/** A PR shows while the GitHub read lists it open; a merged one is gone from the list; an unknown read (null) hides nothing */
const prOpen = (pr, state) => !Array.isArray(state.prs) || state.prs.some((one) => String(one.number) === String(pr));
/** The last check's lane dots and minutes, then the PR (its dot: GitHub CI state, #237) */
function checkLine(item, context) {
  const { state } = context, check = checkOf(item, state);
  return `${check ? `<span class="check-dots">${check.lanes.map(laneDot).join("")} <span class="muted">${minutes(check.seconds)}</span></span>` : ""}${item.link?.pr && prOpen(item.link.pr, state) ? prPill(item.link.pr, context) : ""}`;
}
/** The kind chip (docs/specs/board-redesign.md "Cards"): Feature accent, Docs its token (kind other shows as Docs), Fix, Chore and
 * an extension kind neutral (never red) */
function kindChip(kind) {
  const name = kind === "other" ? "docs" : kind;
  if (!name) return "";
  const token = { feature: "kind-feature", docs: "kind-docs" }[name] || "kind-other";
  return `<span class="kind-chip" style="color:var(--${token});border:1px solid color-mix(in srgb,var(--${token}) 40%,transparent)">${kindLabel(name)}</span>`;
}
/** The segmented steps bar (7r C): one cell per counted step, done ones green */
function stepsBar(item) {
  const { done, total } = stepCount(item.steps);
  return total ? `<span class="segs" style="--n:${Math.min(total, 12)}">${Array.from({ length: Math.min(total, 12) }, (_, i) => `<i${i < done * Math.min(total, 12) / total ? ' class="d"' : ""}></i>`).join("")}</span>` : "";
}
/** A Next row (40 px, docs/specs/board-redesign.md "Next rows"): the kind as the left edge (its chip kept for screen
 * readers), the title over the row's width, the main story's short label inline, then ▣ n and a 26 px steps bar */
/** The peek's body (docs/specs/board-redesign.md "Card peek"; board.css shows it on [data-peek]): the open steps, 4 at
 * most then "+N more", and the pictures (a Your look card has its cover already; others get thumbnails on open) */
function peekBody(item) {
  const open = (item.steps || []).filter((step) => !step.done && !noTick(step));
  const steps = open.slice(0, 4).map((step) => `<span class="peek-step" data-peek-step>${esc(clip(step.text))}</span>`).join("");
  const pictures = item.stage === "look" ? "" : (item.pictures || []).slice(-3).map((one, i, all) => `<span class="peek-shot" data-src="${esc(shotSrc(one))}" data-alt="${i === all.length - 1 ? "After" : "Before"}"></span>`).join(""); // board-peek.js makes the <img> on open: no cover outside Your look
  const body = `${steps}${open.length > 4 ? `<span class="muted">+${open.length - 4} more</span>` : ""}${pictures ? `<span class="peek-shots">${pictures}</span>` : ""}`;
  // Your look: the owner's two verbs (POST /api/story/<id>/look, board-actions.js; the page's same-origin fetch only)
  const verbs = item.stage === "look" ? `<span class="peek-verbs"><button type="button" class="you" data-look="ok" data-story-id="${item.id}">Look OK</button><button type="button" data-look="changes" data-story-id="${item.id}">Needs changes</button></span>` : "";
  return `<span class="peek-body" data-peek-body>${body || '<span class="muted">No open steps</span>'}${verbs}</span>`;
}
function nextRow(item, context, { flat, needs, warning, kindClass }) {
  const { done, total } = stepCount(item.steps), pictures = item.pictures?.length;
  return `<a class="story story-card next-row${needs ? " needs-you" : ""}${warning ? " stalled" : ""} ${kindClass}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`
    + `<b class="card-title" title="${esc(item.title)}">${nameOf(item, context)}</b><span class="chips">${chips(item, context, flat)}</span>${agentChip(agentOf(item, context.state), context.state)}${badges(item)}${needs ? '<span class="you-badge">you</span>' : ""}`
    + `${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}${total ? `<span class="mbar" title="${done} of ${total} steps"><i style="width:${Math.round(100 * done / total)}%"></i></span>` : ""}<span class="changed-dot" title="Changed since you last looked" hidden></span>${peekBody(item)}</a>`;
}
/** A Merge card's state: "fix round" while an agent works on the story, else "waiting merge" (#355) */
const statePill = (item, state) => `<span class="state-pill ${agentOf(item, state) ? "fix" : "wait"}" data-state-pill>${heldByTrain(item, state) ? "merging" : agentOf(item, state) ? "fix round" : "waiting merge"}</span>`;
function drawCard(item, context, { flat = false, needs = false, merge = false } = {}) {
  const { state } = context;
  const title = item.title, warning = stalled(item, context), details = String(item.details || "").trim();
  const agent = state.agents.find((one) => one.story === item.id);
  const key = `${item.id}:${flat}:${needs}:${merge}`;
  if (context.cards.has(key)) return context.cards.get(key);
  const kindClass = { feature: "k-feature", docs: "k-docs", other: "k-docs" }[item.kind] || "k-other"; // the Next row's left edge (board.css)
  if (item.stage === "todo") { const row = nextRow(item, context, { flat, needs, warning, kindClass }); context.cards.set(key, row); return row; }
  // 7r C with 7r B's labels (final-board): the chips (agent, kind, main story, route), the cover on Your look, the title, the steps bar, the meta line
  const html = `<a class="story story-card rich${needs ? " needs-you" : ""}${warning ? " stalled" : ""} ${kindClass}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`
    + `${item.stage === "look" ? cardShots(item, "look") : ""}`
    + `<span class="card-meta">${chips(item, context, flat)}<span class="grow"></span>${needs ? '<span class="you-badge">you</span>' : ""}<span class="changed-dot" title="Changed since you last looked" hidden></span></span>`
    + `<b class="card-title" title="${esc(title)}">${nameOf(item, context)}</b>${details ? `<span class="card-desc" data-card-desc title="${esc(details)}">${esc(details)}</span>` : ""}${badges(item)}${stepsBar(item)}`
    + `${item.size || counts(item) ? `<span class="card-line">${item.size ? `<span class="muted">${esc(item.size)}</span>` : ""}${counts(item)}</span>` : ""}`
    + `${merge ? `<span class="card-pr">${checkLine(item, context)}${statePill(item, state)}</span>` : checkLine(item, context)}${item.resolution?.kind === "parked" ? `<span class="amber">Parked until ${esc(item.resolution.until)}</span>` : ""}${item.stage === "done" ? cardShots(item, "after-merge") : ""}`
    // the foot, the card's last row: the agent chip, the id, what the agent does and how long (#355)
    + `<span class="card-foot" data-card-foot>${agentChip(agentOf(item, state), state)}<span class="id-pill" style="color:var(--stage-${esc(item.stage)}-ink);background:var(--stage-${esc(item.stage)}-soft)">${stageGlyph(item.stage)} #${item.id}</span>${codexOf(item, state) ? '<span class="codex-mark">· Codex</span>' : ""}`
    + `${agent ? `<span class="muted ellipsis">${esc(agent.doing ? briefOf(agent.doing) : agent.job)} · ${elapsed(agent.since, state.now)}</span>` : ""}</span>${peekBody(item)}</a>`;
  context.cards.set(key, html);
  return html;
}
module.exports = { shortLabel, agentOf, cardContext, drawCard, prPill, prDot, stalled, kindLabel, kindChip, shot, pictureName, parentChip, checkOf, badges, counts, checkLine };
