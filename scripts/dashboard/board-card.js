// Card signals use the same context in lanes, Flat, After merge and On hold.
const { esc } = require("./html");
const { stageGlyph } = require("./stages");
const { codexOf } = require("./filters");
const { roleColour, tagColour } = require("./roles");
const { laneDot, minutes, elapsed, isRunning, resultOf } = require("./run-rows");
const { storyEstimate } = require("../story/estimates");
const { stepCount } = require("../story/steps");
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
/** The PR line; its dot is the PR's GitHub CI state (state.prs, the GitHub PR read): null means unknown */
function prPill(pr, context) {
  const url = context.repo && `https://github.com/${context.repo}/pull/${encodeURIComponent(pr)}`;
  const prs = context.state.prs, ci = prs ? prs.find((one) => String(one.number) === String(pr))?.ci : null;
  const dot = `<i class="pr-dot" style="background:var(--${CI_COLOURS[ci] || "faint"})"${prs ? "" : ' title="CI state unknown"'}></i>`;
  // The card is an anchor. An object keeps its secondary PR link valid without closing the outer anchor in HTML parsing.
  return `<span class="pr-pill">${dot}${url ? `<object><a href="${esc(url)}">PR #${esc(pr)}</a></object>` : `PR #${esc(pr)}`}</span>`;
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
/** `↑ #p <main title>` for a story whose parent is a main story (#222; linked.js re-exports it), else "" */
function parentChip(item, items) {
  const main = items.find((one) => one.id === item.parent && one.level === "main");
  if (!main) return "";
  const words = `#${main.id} ${main.title}`;
  return `<span class="parent-chip" title="${esc(`Sub-story of ${words}`)}">↑ ${esc(words)}</span>`;
}
// The card's pieces, shared with the Flat main card (linked.js mainCard)
const checkOf = (item, state) => state.checks.find((one) => one.story === item.id || (one.branch && one.branch === item.link?.branch));
const checkColour = (check, now) => (!check || resultOf(check, now) === "stopped" ? "faint" : isRunning(check, now) ? "amber" : check.red ? "red" : "green");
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
/** The kind chip: the tag chip's shape in --kind-<k> (feature, fix, docs; every other kind `other`) */
function kindChip(kind) {
  if (!kind) return "";
  const token = `kind-${["feature", "fix", "docs"].includes(kind) ? kind : "other"}`;
  return `<span class="kind-chip" style="color:var(--${token});border:1px solid color-mix(in srgb,var(--${token}) 40%,transparent)">${kindLabel(kind)}</span>`;
}
function drawCard(item, context, { flat = false, needs = false } = {}) {
  const { state } = context;
  const title = item.title, warning = stalled(item, context);
  const agent = state.agents.find((one) => one.story === item.id);
  const role = agent?.role || item.agent;
  const key = `${item.id}:${flat}:${needs}`;
  if (context.cards.has(key)) return context.cards.get(key);
  const html = `<a class="story story-card${needs ? " needs-you" : ""}${warning ? " stalled" : ""}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`
    + `<span class="card-meta"><span class="id-pill" style="color:var(--stage-${esc(item.stage)}-ink);background:var(--stage-${esc(item.stage)}-soft)">${stageGlyph(item.stage)} #${item.id}</span>${kindChip(item.kind)}${item.size || codexOf(item, state) ? `<span class="muted">${item.size ? ` · ${esc(item.size)}` : ""}${codexOf(item, state) ? ' · <span class="codex-mark">Codex</span>' : ""}</span>` : ""}<span class="grow"></span>${needs ? '<span class="you-badge">you</span>' : ""}<span class="changed-dot" title="Changed since you last looked" hidden></span></span>`
    + `<b class="card-title" title="${esc(title)}">${esc(title)}</b>${flat ? parentChip(item, state.list.items) : ""}${badges(item)}`
    + `${item.stage === "look" ? cardShots(item, "look") : ""}${counts(item)}`
    + `${role ? `<span class="card-agent"><span class="avatar" style="background:${roleColour(role, state)}">${esc(role[0]?.toUpperCase())}</span>${esc(role)}</span>${agent ? `<span class="muted ellipsis">${esc(agent.doing || agent.job)} · ${elapsed(agent.since, state.now)}</span>` : ""}` : ""}`
    + `${checkLine(item, context)}${item.resolution?.kind === "parked" ? `<span class="amber">Parked until ${esc(item.resolution.until)}</span>` : ""}${item.stage === "done" ? cardShots(item, "after-merge") : ""}</a>`;
  context.cards.set(key, html);
  return html;
}
module.exports = { cardContext, drawCard, prPill, stalled, kindLabel, kindChip, shot, pictureName, parentChip, checkOf, checkColour, badges, counts, checkLine };
