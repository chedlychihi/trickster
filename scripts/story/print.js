// The story list as text (`trickster story list`): Inbox, the groups in their order, Done, then the other clone's
// stories; one story whole (`story show`), its long texts clipped to a line unless --full (then its log entries too);
// its stage log and every log entry (`story log`).
// Tests: test/story/phase3-stories.test.js.
const { statesOf, stageLabel, kindLabel } = require("./stages");
const { waitsFor } = require("./links");
const { clip } = require("./text");
const { isOpenStep } = require("./steps");

const pad = (n) => String(n).padStart(2, "0");
const day = (value) => { if (!value) return "?"; const d = new Date(value); return `${pad(d.getDate())}-${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const linkText = (link) => (link ? [link.pr ? `PR #${link.pr}` : "", link.branch || ""].filter(Boolean).join(" ") : "");

function line(list, item, when) {
  const done = item.progress || { done: item.steps.filter((step) => step.done).length, all: item.steps.length }; // an archived row keeps its progress
  const steps = done.all ? `  ${done.done}/${done.all}` : "";
  const waits = waitsFor(list, item);
  const extra = [
    item.stage === "todo" || item.stage === "done" ? "" : stageLabel(item.stage), item.tag ? `tag: ${item.tag}` : "", item.back || "",
    item.agent ? `${item.agent} on it` : "", item.needs ? `needs you: ${clip(item.needs, 120)}` : "", waits.length ? `waits for ${waits.join(", ")}` : "",
    item.readyAt && !item.agent && item.stage !== "done" ? "ready" : "", item.release ? `release: ${item.release}` : "", item.changedByYou ? "changed by you" : "",
  ].filter(Boolean).map((text) => `  · ${text}`).join("");
  const kind = item.kind === "other" ? "" : `[${kindLabel(item.kind)}] `;
  return `  ${item.rank ? `${item.rank}. ` : ""}#${String(item.id).padEnd(3)} ${kind}${require("./short").shortOf(item)}${item.link ? `  → ${linkText(item.link)}` : ""}${steps}${extra}   (${when})`;
}

/** The list as the lines `story list` prints */
function listText(list, { file, all = false, config } = {}) {
  const open = list.items.filter((item) => item.stage !== "done");
  if (!all) list = { ...list, items: list.items.filter((item) => !require("./moves").oldDone(item, config)) }; // --all: every Done story
  const lines = [`Stories: ${file || "(this clone)"}`];
  const inbox = open.filter((item) => item.stage === "inbox");
  if (inbox.length) lines.push(`Inbox (${inbox.length}): ideas to triage`, ...inbox.map((item) => line(list, item, `${item.by}, ${day(item.addedAt)}`)));
  for (const state of statesOf(open).filter((group) => group.items.length)) lines.push(`${state.label} (${state.items.length}):`, ...state.items.map((item) => line(list, item, `${item.by}, ${day(item.addedAt)}`)));
  const done = list.items.filter((item) => item.stage === "done").sort((a, b) => Date.parse(b.doneAt || 0) - Date.parse(a.doneAt || 0) || b.id - a.id);
  lines.push(`Done (${done.length}):`, ...done.map((item) => line(list, item, `done ${day(item.doneAt)}${item.closedBy?.pr ? ` · PR #${item.closedBy.pr} merged` : " · no PR"}`)));
  if (list.foreign?.length) lines.push(`Other clone (${list.foreign.length}):`, ...list.foreign.map((one) => `  ${one.ref} ${one.title}${one.pr ? ` → PR #${one.pr}` : ""}   (merged ${day(one.mergedAt)})`));
  return lines.join("\n");
}

/** #1192: the job card's title names the parts its agent builds ("parts B and D") */
const cardParts = (card) => /\bparts? ((?:(?:[A-Z]|\d+)\b(?:,| and| \+)? ?)+)/.exec(String(card ?? "").split("\n")[0])?.[1].match(/\b(?:[A-Z]|\d+)\b/g) || [];

/** What became of an ended line: its commit, else its reason or where it went */
function became(step, text) {
  const { kind, reason, to } = step.resolution || {};
  if (step.commit) return ` · ${step.commit.slice(0, 9)}`;
  if (!kind || kind === "done") return "";
  return ` · ${kind}${to ? ` to ${to === "track" ? "the track" : `#${to}`}` : ""}${reason ? `: ${text(reason)}` : ""}`;
}

/** One story printed whole but for its long texts (full: as stored) */
function showText(item, { full = false, list, card = "" } = {}) {
  if (require("./list-notes").isPunch(item)) return require("./list-notes").showText(item); // a punch list shows its notes, no card (#917)
  const text = (value) => (full ? String(value) : clip(value));
  const view = list?.view;
  const lines = [`#${item.id} ${item.title}  · ${stageLabel(item.stage)}${view?.unreadable ? "?" : ""}  · ${kindLabel(item.kind)}${item.agent ? `  · ${item.agent} on it` : ""}${item.route ? `  · route ${item.route.path}` : ""}${item.tag ? `  · tag: ${item.tag}` : ""}`];
  const old = require("./view").ageMin(view);
  if (old) lines.push(`  view: ${old} min old (the stage may have moved: trickster story watch refreshes it)`);
  if (item.archived) lines.push("  archived text not found"); // find() puts an archived story's texts back and drops the mark
  if (item.about) lines.push(`  about: ${item.about}`);
  if (item.nextUp) lines.push(`  next up: ${item.nextUp}`);
  if (item.needs) lines.push(`  needs you: ${text(item.needs)}`);
  if (item.link) lines.push(`  → ${linkText(item.link)}`);
  if (item.details) lines.push(`  details: ${text(item.details)}`);
  for (const [at, line] of (item.doneWhen || []).entries()) lines.push(`  Done when ${at + 1}: ${line}`);
  const named = cardParts(card);
  const stepLine = (step) => `  ${step.done ? "[x]" : "[ ]"} ${step.id}. ${text(step.text)}${step.doneBy ? ` (${step.doneBy})` : ""}${item.agent && !step.done && named.includes(/^Part ([^\s:]+):/.exec(step.text)?.[1]) ? ` · ${item.agent} on it` : ""}`;
  for (const step of item.steps.filter(isOpenStep)) lines.push(stepLine(step));
  for (const task of item.tasks || []) lines.push(`  task ${task.done ? "[x]" : "[ ]"} ${task.id}. ${text(task.text)}${task.doneBy ? ` (${task.doneBy})` : ""}`);
  if (item.pictures?.length) lines.push(`  pictures: ${item.pictures.map((picture) => (picture.label ? `${picture.label}: ${picture.path}` : picture.path)).join("  ")}`);
  if (item.note) lines.push(`  your note: ${text(item.note.text)}`);
  const past = item.steps.filter((step) => !isOpenStep(step)); // #689 value 8: what is ended is history, with its proof
  if (past.length) lines.push("  History:", ...past.map((step) => `${stepLine(step)}${became(step, text)}`));
  if (full) lines.push(...entries(item));
  return lines.join("\n");
}

/** Every log entry of a story (decision, report, later, moved-in, note), whole */
const entries = (item) => require("./retro-log").numbered(item.log).map((entry) => `  ${day(entry.at)}  ${entry.kind || "?"}  (${entry.by || "?"})${entry.n ? ` ${item.id}.r${entry.n}` : ""}: ${entry.text ?? ""}`);

/** A story's stage log (when each stage began, by whom), then every log entry */
const logText = (item) => [`#${item.id} ${item.title}`, ...(item.archived ? ["  archived text not found"] : []), ...(item.history || []).map((entry) => `  ${day(entry.at)}  ${entry.from ? `${stageLabel(entry.from)} → ` : ""}${stageLabel(entry.stage)}  (${entry.by || "?"}${entry.why ? `: ${entry.why}` : ""})`), ...entries(item)].join("\n");

module.exports = { listText, showText, logText, cardParts };
