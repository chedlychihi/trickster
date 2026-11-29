// Card signals use the same context in lanes, Flat, After merge and On hold.
const { esc } = require("./html");
const { clip } = require("../story/text");
const { stageGlyph } = require("./stages");
const { codexOf } = require("./filters");
const { roleColour, tagColour } = require("./roles");
const { laneDot, minutes, elapsed } = require("./run-rows");
const { storyEstimate } = require("../story/estimates");
const { stepCount, noTick } = require("../story/steps");
const { githubRepo } = require("./prs");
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
/** A main story's short label: its letter prefix ("B. Dashboard parity" → "B · #31"), else "#31" */
const shortLabel = (main) => { const letter = /^([A-Z])\.\s/.exec(main.title)?.[1]; return letter ? `${letter} · #${main.id}` : `#${main.id}`; };
/** The main story's short label for a story under one (#342; linked.js re-exports it), its full name in title; else "" */
function parentChip(item, items) {
  const main = require("./filters").mainOf(item, items);
  if (!main) return "";
  return `<span class="parent-chip" data-main-label title="${esc(main.title)}">${esc(shortLabel(main))}</span>`;
}
// The card's pieces
const checkOf = (item, state) => state.checks.find((one) => one.story === item.id || (one.branch && one.branch === item.link?.branch));
const badges = (item) => (item.milestone || item.tag ? `<span class="badges">${item.milestone ? `<span class="milestone-chip">${esc(item.milestone)}</span>` : ""}${item.tag ? `<span class="tag-chip" style="color:var(--${tagColour(item.tag)});border:1px solid color-mix(in srgb,var(--${tagColour(item.tag)}) 40%,transparent)">${esc(item.tag)}</span>` : ""}</span>` : "");
/** `☑ d/t` counted as the panel's Steps (stepCount), and `▣ n` pictures */
function counts(item) {
  const { done, total } = stepCount(item.steps), pictures = item.pictures?.length;
  return total || pictures ? `<span class="card-counts">${total ? `<span class="steps${done === total ? " green" : ""}">☑ ${done}/${total}</span>` : ""}${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}</span>` : "";
}
/** The last check's lane dots and minutes, then the PR (its dot: GitHub CI state, #237) */
function checkLine(item, context) {
  const { state } = context, check = checkOf(item, state);
  return `${check ? `<span class="check-dots">${check.lanes.map(laneDot).join("")} <span class="muted">${minutes(check.seconds)}</span></span>` : ""}${item.link?.pr ? prPill(item.link.pr, context) : ""}`;
}
/** The kind chip (docs/specs/board-redesign.md "Cards"): Feature accent, Docs its token, Fix and Chore neutral (never red), no chip for another kind */
function kindChip(kind) {
  const token = { feature: "kind-feature", docs: "kind-docs", fix: "kind-other", chore: "kind-other" }[kind];
  if (!token) return "";
  return `<span class="kind-chip" style="color:var(--${token});border:1px solid color-mix(in srgb,var(--${token}) 40%,transparent)">${kindLabel(kind)}</span>`;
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
  return `<a class="story story-card next-row${needs ? " needs-you" : ""}${warning ? " stalled" : ""} ${kindClass}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}" title="${esc(warning || item.title)}">`
    + `<span class="sr-only">${kindChip(item.kind)}</span><b class="card-title">${esc(item.title)}</b>${flat ? parentChip(item, context.state.list.items) : ""}${badges(item)}${needs ? '<span class="you-badge">you</span>' : ""}`
    + `${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}${total ? `<span class="mbar" title="${done} of ${total} steps"><i style="width:${Math.round(100 * done / total)}%"></i></span>` : ""}<span class="changed-dot" title="Changed since you last looked" hidden></span>${peekBody(item)}</a>`;
}
function drawCard(item, context, { flat = false, needs = false } = {}) {
  const { state } = context;
  const title = item.title, warning = stalled(item, context);
  const agent = state.agents.find((one) => one.story === item.id);
  const role = agent?.role || item.agent;
  const key = `${item.id}:${flat}:${needs}`;
  if (context.cards.has(key)) return context.cards.get(key);
  const kindClass = { feature: "k-feature", docs: "k-docs" }[item.kind] || "k-other"; // the Next row's left edge (board.css)
  if (item.stage === "todo") { const row = nextRow(item, context, { flat, needs, warning, kindClass }); context.cards.set(key, row); return row; }
  // 7r C with 7r B's labels (final-board): labels and avatar, the cover on Your look, the title, the steps bar, the meta line
  const avatar = role ? `<span class="avatar" style="background:${roleColour(role, state)}" title="${esc(role)}">${esc(role[0]?.toUpperCase())}</span>` : "";
  const html = `<a class="story story-card rich${needs ? " needs-you" : ""}${warning ? " stalled" : ""} ${kindClass}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`
    + `${item.stage === "look" ? cardShots(item, "look") : ""}`
    + `<span class="card-meta">${kindChip(item.kind)}${flat ? parentChip(item, state.list.items) : ""}<span class="grow"></span>${needs ? '<span class="you-badge">you</span>' : ""}<span class="changed-dot" title="Changed since you last looked" hidden></span>${avatar}</span>`
    + `<b class="card-title" title="${esc(title)}">${esc(title)}</b>${badges(item)}${stepsBar(item)}`
    + `<span class="card-line"><span class="id-pill" style="color:var(--stage-${esc(item.stage)}-ink);background:var(--stage-${esc(item.stage)}-soft)">${stageGlyph(item.stage)} #${item.id}</span>${item.size ? `<span class="muted">${esc(item.size)}</span>` : ""}${codexOf(item, state) ? '<span class="codex-mark">· Codex</span>' : ""}`
    + `${role ? `<span class="card-agent">${esc(role)}</span>${agent ? `<span class="muted ellipsis">${esc(agent.doing || agent.job)} · ${elapsed(agent.since, state.now)}</span>` : ""}` : ""}${counts(item)}</span>`
    + `${checkLine(item, context)}${item.resolution?.kind === "parked" ? `<span class="amber">Parked until ${esc(item.resolution.until)}</span>` : ""}${item.stage === "done" ? cardShots(item, "after-merge") : ""}${peekBody(item)}</a>`;
  context.cards.set(key, html);
  return html;
}
module.exports = { shortLabel, cardContext, drawCard, prPill, prDot, stalled, kindLabel, kindChip, shot, pictureName, parentChip, checkOf, badges, counts, checkLine };
