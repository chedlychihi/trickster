// Linked stories on the Board and in the panel (docs/specs/dashboard-linked.md, story #222): the sub-stories bar and
// `d of t done`, the Done main story's lane rule, the main story's label (board-card parentChip), a main story's column, the next
// sub-story, and the panel's Sub-stories section with its rolled-up PR rows. Pure; every story text escaped.
// Tests: test/dashboard-linked-rules.test.js, test/dashboard-linked.test.js.
const { esc } = require("./html");
const { stageColour, stageGlyph } = require("./stages");
const { laneDot, minutes } = require("./run-rows");
const { parentChip } = require("./board-card");
const { prLink, inlineForm } = require("./ui");
const { githubRepo } = require("./prs");
const { checkOf } = require("./html");
const { childrenOf, groupStage } = require("../story/links");
const { active } = require("../story/mains");

const HIDDEN = ["moved", "duplicate", "wont-do"];
/** The children a bar, a count and a column read: not queued in the Inbox, not resolved moved, duplicate or wont-do */
const shownOf = (children) => children.filter((child) => child.stage !== "inbox" && !HIDDEN.includes(child.resolution?.kind));
const isDone = (child) => child.stage === "done" || child.resolution?.kind === "done";

const barOf = (children) => shownOf(children).map((child) => `<i class="stage-${esc(child.stage)}" style="background:${stageColour(child.stage)}" title="${esc(`#${child.id} ${child.title} · ${child.stage}`)}"></i>`).join("");
function progressOf(children) {
  const shown = shownOf(children);
  return { done: shown.filter(isDone).length, total: shown.length };
}
/** A main story at Done keeps no lane unless ?main names it */
const mainLaneShown = (main, query = {}) => main.stage !== "done" || query.main === String(main.id);
/** The Flat main card's column: its shown children's group stage (tests in Spec's column); hold, done or none: null */
function mainColumn(children) {
  const stage = groupStage(shownOf(children));
  return !stage || ["hold", "done"].includes(stage) ? null : stage === "tests" ? "spec" : stage;
}
const nextSub = (children) => children.find((child) => child.stage !== "done") || null;

const subPr = (item, state, repo) => prLink({ pr: item.link.pr, repo, short: true, check: checkOf(item, state),
  ci: state.prs?.find((one) => String(one.number) === String(item.link.pr))?.ci, now: state.now });
const line = (child) => `<a class="linked-line" href="/story/${child.id}">${stageGlyph(child.stage)}<span class="ellipsis">#${child.id} ${esc(child.title)}</span></a>`;



function subRow(child, state, label, repo) {
  return `<a class="sub-row" href="/story/${child.id}">${stageGlyph(child.stage)}<b>#${child.id}</b><span class="ellipsis" title="${esc(child.title)}">${esc(child.title)}</span>`
    + `<span class="faint">${esc(label(child.stage))}</span>${child.link?.pr ? subPr(child, state, repo) : ""}</a>`;
}
function rolledRow(child, state, repo) {
  const check = checkOf(child, state);
  return `<div class="rolled-row">${subPr(child, state, repo)}<span class="ellipsis">#${child.id} ${esc(child.title)}</span>`
    + `${check ? `<span class="check-dots">${check.lanes.map(laneDot).join("")}</span><span class="muted">${minutes(check.seconds)}</span>` : '<span class="faint">no check yet</span>'}</div>`;
}
/** The stories Link existing may pick: no main story, not in the Inbox, not a main story */
const picks = (items, label) => items.filter((one) => !one.parent && one.level !== "main" && one.stage !== "inbox")
  .map((one) => `<li data-link-pick="${one.id}" data-updated="${esc(one.updatedAt)}" hidden><button type="button">#${one.id} ${esc(one.title)} <span class="faint">${esc(label(one.stage))}</span></button></li>`).join("");

const subForm = (name, submit, field) => inlineForm({ hidden: true, data: { "data-sub-form": name }, fields: [{ hideLabel: true, ...field }],
  submit: { label: submit }, cancel: { label: "Cancel", data: { "data-inline-cancel": "" } } });
const subForms = () => subForm("add", "Add", { label: "Title of the new sub-story", name: "title", maxlength: 120, placeholder: "Title of the new sub-story" })
  + subForm("link", "Link", { label: "Story to link", name: "filter", placeholder: "A number or a word of the title", data: { "data-link-filter": "" } });

/** The panel's Sub-stories section (decisions 5, 6, 8), on main stories only */
function subsSection(main, state, label = (stage) => stage) {
  const items = state.list.items, shown = shownOf(childrenOf(items, main.id)), { done, total } = progressOf(shown);
  const next = nextSub(shown), withPr = shown.filter((child) => child.link?.pr);
  const repo = githubRepo(state.root || require("node:path").dirname(state.store.dir));
  const buttons = active(main) ? '<button type="button" data-sub-add>Add</button><button type="button" data-sub-link>Link existing</button>' : "";
  return `<section class="psec" data-subs><h3>Sub-stories · ${done} of ${total} done</h3><span class="linked-bar">${barOf(shown)}</span>`
    + `${shown.map((child) => subRow(child, state, label, repo)).join("") || '<p class="empty">None yet: add one, or link a story that exists.</p>'}`
    + `<div class="row sub-buttons">${buttons}${next ? `<a class="button" href="/story/${next.id}">Open next sub-story</a>` : ""}</div>`
    + `${buttons ? `${subForms()}<ul class="link-list" data-link-list hidden>${picks(items, label)}</ul>` : ""}`
    + `${withPr.length ? `<h3>Their pull requests and checks</h3>${withPr.map((child) => rolledRow(child, state, repo)).join("")}` : ""}</section>`;
}

module.exports = { barOf, progressOf, mainLaneShown, parentChip, mainColumn, nextSub, subsSection, shownOf, isDone };
