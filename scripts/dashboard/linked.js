// Linked stories on the Board and in the panel (docs/specs/dashboard-linked.md, story #222): the sub-stories bar and
// `d of t done`, the Done main story's lane rule, the parent chip, the Flat main card and its column, the next
// sub-story, and the panel's Sub-stories section with its rolled-up PR rows. Pure; every story text escaped.
// Tests: test/dashboard-linked-rules.test.js, test/dashboard-linked.test.js.
const { esc } = require("./html");
const { stageColour, stageGlyph } = require("./stages");
const { laneDot, minutes, isRunning, resultOf } = require("./run-rows");
const { childrenOf, groupStage } = require("../story/links");
const { active } = require("../story/mains");

const HIDDEN = ["moved", "duplicate", "wont-do"];
/** The children a bar, a count and a column read: not queued in the Inbox, not resolved moved, duplicate or wont-do */
const shownOf = (children) => children.filter((child) => child.stage !== "inbox" && !HIDDEN.includes(child.resolution?.kind));
const isDone = (child) => child.stage === "done" || child.resolution?.kind === "done";

const barOf = (children) => shownOf(children).map((child) => `<i style="background:${stageColour(child.stage)}" title="${esc(`#${child.id} ${child.title} · ${child.stage}`)}"></i>`).join("");
function progressOf(children) {
  const shown = shownOf(children);
  return { done: shown.filter(isDone).length, total: shown.length };
}
/** A main story at Done keeps no lane unless ?main names it */
const mainLaneShown = (main, query = {}) => main.stage !== "done" || query.main === String(main.id);
function parentChip(item, items) {
  const main = items.find((one) => one.id === item.parent && one.level === "main");
  if (!main) return "";
  const words = `#${main.id} ${main.title}`;
  return `<span class="parent-chip" title="${esc(`Sub-story of ${words}`)}">↑ ${esc(words)}</span>`;
}
/** The Flat main card's column: its shown children's group stage (tests in Spec's column); hold, done or none: null */
function mainColumn(children) {
  const stage = groupStage(shownOf(children));
  return !stage || ["hold", "done"].includes(stage) ? null : stage === "tests" ? "spec" : stage;
}
const nextSub = (children) => children.find((child) => child.stage !== "done") || null;

const checkOf = (item, state) => state.checks.find((one) => one.story === item.id || (one.branch && one.branch === item.link?.branch));
const dotColour = (check, now) => (!check || resultOf(check, now) === "stopped" ? "faint" : isRunning(check, now) ? "amber" : check.red ? "red" : "green");
const prDot = (item, state) => `<span class="pr-pill"><i class="pr-dot" style="background:var(--${dotColour(checkOf(item, state), state.now)})"></i>#${esc(item.link.pr)}</span>`;
const line = (child) => `<a class="linked-line" href="/story/${child.id}">${stageGlyph(child.stage)}<span class="ellipsis">#${child.id} ${esc(child.title)}</span></a>`;

/** A main story's Flat card (decision 1): the bar, `d of t done`, its first 2 sub-stories as links, `+ n more` */
function mainCard(main, column, items) {
  const shown = shownOf(childrenOf(items, main.id)), { done, total } = progressOf(shown);
  return `<a class="story story-card main-card" data-story="${main.id}" data-level="main" href="/story/${main.id}" data-updated="${esc(main.updatedAt)}">`
    + `<span class="card-meta"><span class="id-pill" style="color:var(--stage-${esc(column)}-ink);background:var(--stage-${esc(column)}-soft)">${stageGlyph(column)} #${main.id}</span><span class="muted">Main story</span><span class="grow"></span><span class="changed-dot" title="Changed since you last looked" hidden></span></span>`
    + `<b class="card-title" title="${esc(main.title)}">${esc(main.title)}</b><span class="linked-bar">${barOf(shown)}</span><span class="linked-count">${done} of ${total} done</span>`
    + `<object class="linked-lines">${shown.slice(0, 2).map(line).join("")}</object>${shown.length > 2 ? `<span class="linked-more">+ ${shown.length - 2} more</span>` : ""}</a>`;
}

/** The Flat main cards by column: active main stories with a column and a shown child the filters keep */
function mainCards(items, keep) {
  return items.filter(active).map((main) => {
    const children = childrenOf(items, main.id);
    return { main, column: mainColumn(children), kept: shownOf(children).some(keep) };
  }).filter((one) => one.column && one.kept);
}

function subRow(child, state, label) {
  return `<a class="sub-row" href="/story/${child.id}">${stageGlyph(child.stage)}<b>#${child.id}</b><span class="ellipsis" title="${esc(child.title)}">${esc(child.title)}</span>`
    + `<span class="faint">${esc(label(child.stage))}</span>${child.link?.pr ? prDot(child, state) : ""}</a>`;
}
function rolledRow(child, state) {
  const check = checkOf(child, state);
  return `<div class="rolled-row">${prDot(child, state)}<span class="ellipsis">#${child.id} ${esc(child.title)}</span>`
    + `${check ? `<span class="check-dots">${check.lanes.map(laneDot).join("")}</span><span class="muted">${minutes(check.seconds)}</span>` : '<span class="faint">no check yet</span>'}</div>`;
}
/** The stories Link existing may pick: no main story, not in the Inbox, not a main story */
const picks = (items, label) => items.filter((one) => !one.parent && one.level !== "main" && one.stage !== "inbox")
  .map((one) => `<li data-link-pick="${one.id}" data-updated="${esc(one.updatedAt)}" hidden><button type="button">#${one.id} ${esc(one.title)} <span class="faint">${esc(label(one.stage))}</span></button></li>`).join("");

/** The panel's Sub-stories section (decisions 5, 6, 8), on main stories only */
function subsSection(main, state, label = (stage) => stage) {
  const items = state.list.items, shown = shownOf(childrenOf(items, main.id)), { done, total } = progressOf(shown);
  const next = nextSub(shown), withPr = shown.filter((child) => child.link?.pr);
  const buttons = active(main) ? '<button type="button" data-sub-add>Add</button><button type="button" data-sub-link>Link existing</button>' : "";
  return `<section class="psec" data-subs><h3>Sub-stories · ${done} of ${total} done</h3><span class="linked-bar">${barOf(shown)}</span>`
    + `${shown.map((child) => subRow(child, state, label)).join("") || '<p class="empty">None yet: add one, or link a story that exists.</p>'}`
    + `<div class="row sub-buttons">${buttons}${next ? `<a class="button" href="/story/${next.id}">Open next sub-story</a>` : ""}</div>`
    + `${buttons ? `<div data-sub-box></div><ul class="link-list" data-link-list hidden>${picks(items, label)}</ul>` : ""}`
    + `${withPr.length ? `<h3>Their pull requests and checks</h3>${withPr.map((child) => rolledRow(child, state)).join("")}` : ""}</section>`;
}

module.exports = { barOf, progressOf, mainLaneShown, parentChip, mainColumn, nextSub, mainCard, mainCards, subsSection, shownOf };
