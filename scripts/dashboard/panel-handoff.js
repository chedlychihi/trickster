// The story panel's PR + last check (read only) and its hand-off card (docs/specs/dashboard-part4.md "PR + last check",
// "Hand-off"): the card's state, trickster's hand-off line, Show prompt, Copy and Start (Start only copies the command:
// the page never starts a process). Pure; every text escaped. Tests: test/dashboard-part4.test.js.
const { esc, day, icon } = require("./html");
const { laneDot, minutes, isRunning, resultOf } = require("./run-rows");
const { readCard } = require("../story/cards");
const { readHandoff } = require("../story/handoffs");

const FOR = { builder: "for a builder", codex: "for Codex", either: "for Codex or a builder" };
const STATUS = { DONE: "green", DONE_WITH_CONCERNS: "amber", BLOCKED: "red" };

/** The story's PR link: to GitHub when the origin names it, else plain */
const prLink = (pr, repo) => (repo ? `<a href="${esc(`https://github.com/${repo}/pull/${encodeURIComponent(pr)}`)}">PR #${esc(pr)}</a>` : `PR #${esc(pr)}`);
/** The story's newest check record (part 3's running record) */
const checkOf = (item, state) => state.checks.find((one) => one.story === item.id || (one.branch && one.branch === item.link?.branch)) || null;

function prState(item, state) {
  const kinds = state.kinds.get(item.id) || new Set();
  return kinds.has("pr-merged") || item.stage === "done" ? "merged" : kinds.has("pr-closed") ? "closed" : "open";
}

function prCheck(item, state, repo) {
  const pr = item.link?.pr, check = checkOf(item, state);
  if (!pr && !check) return "";
  const result = check && (isRunning(check, state.now) ? "running now" : `${resultOf(check, state.now)} · ${minutes(check.seconds)}`);
  const time = (lane) => (lane.seconds == null ? "" : ` <span class="faint">${Math.floor(lane.seconds / 60)}:${String(Math.round(lane.seconds % 60)).padStart(2, "0")}</span>`);
  const cells = check ? `<div class="run-lanes">${check.lanes.map((lane) => `<span class="run-cell ${esc(lane.status)}">${laneDot(lane)} ${esc(lane.name)}${time(lane)}</span>`).join("")}</div>` : "";
  return `<section class="psec" data-pr-check>${pr ? `<div class="pr-line">${prLink(pr, repo)} <span class="muted">${prState(item, state)}</span></div>` : ""}`
    + `${check ? `<div>Last check · ${esc(result)}</div>${cells}<a class="button" href="/runs/${esc(check.id)}">Log</a>` : '<p class="faint">No check yet</p>'}</section>`;
}

/** Available, With Codex, Submitted or Shipped */
function cardState(item, handoff, job) {
  if (item.stage === "done") return ["Shipped", "pill green"];
  if (job?.state === "running") return ["With Codex", "pill violet"];
  if (handoff || job) return ["Submitted", "pill accent"];
  return ["Available", "pill"];
}

function handoffCard(item, state) {
  const card = readCard(state.store.dir, item.id);
  if (!card) return "";
  const handoff = readHandoff(state.store.dir, item.id);
  const job = (state.jobs || []).find((one) => Number(one.id) === item.id) || null;
  const [label, pill] = cardState(item, handoff, job);
  const result = handoff ? `<span class="${STATUS[handoff.status] || "muted"}">${esc(handoff.status)}</span> · ${esc(handoff.branch)} · tests ${esc(handoff.tests)} · ${esc(day(handoff.at))}`
    : "No result yet: copy the card to start it";
  const start = ["codex", "either"].includes(card.for) ? `<button type="button" data-card-start>Start ${icon("play", 14)}</button>` : "";
  return `<section class="psec handoff" data-handoff="${item.id}"><h3>Hand-off card <span class="faint">· ${esc(FOR[card.for] || FOR.either)}</span><span class="${pill}">${label}</span></h3>`
    + `<p class="handoff-result">${result}</p><details class="prompt"><summary>Show prompt</summary><pre>${esc(card.text)}</pre></details><div class="card-buttons"><button type="button" data-card-copy>Copy ${icon("copy", 14)}</button>${start}</div></section>`;
}

module.exports = { prLink, checkOf, prCheck, prState, cardState, handoffCard };
