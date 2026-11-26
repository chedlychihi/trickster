// FORMAT 1 to 2 (docs/specs/story-management.md, Spec values "Migration"): every step that is not a to-do moves out
// (a decision or a report to the story's log, an idea to the Inbox); today's tasks join the steps; nothing is deleted.
// Run by `trickster update` (lib/migrations.js `to: 2`) and by a FORMAT 1 import (import/state.js). Tests: test/story-migration.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const Facts = require("./facts");
const { cloneIdOf, refOf, parseRef } = require("./clone");
const { clean, iso } = require("./text");

const AGENTS = [...fs.readdirSync(path.join(__dirname, "..", "..", "agents")).filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3)), "general-purpose"];
const DECISION = /^(?:Decided|Owner|SPEC|Spec Q&A|Playbook:)/;
const REPORT = new RegExp(`^(?:(?:${AGENTS.join("|")}):|auto:|Codex|Your note|cause |Session |Reference )`);
const IDEA = /^(?:morning:|later:|Queued|Parked)/i;
const movedText = (step) => [String(step.text).trim(), step.details].filter(Boolean).join("\n");

/** Where a step goes: { to: "log", kind } | { to: "inbox" } | { to: "step" }; the first match wins */
function sort(step, item) {
  const text = step.text.trim();
  if (DECISION.test(text)) return { to: "log", kind: "decision" };
  if (REPORT.test(text)) return { to: "log", kind: text.startsWith("Your note") ? "note" : "report" };
  if (step.done) return { to: "step" };
  return { to: IDEA.test(text) || item.stage === "done" ? "inbox" : "step" };
}

/** A to-do with a short `text` (120 characters), the whole in `details` */
function todo(step, extra = {}) {
  const whole = String(step.text).trim();
  const text = clean(whole);
  const { details, ...rest } = step;
  return { ...rest, ...extra, text: text.slice(0, 120), ...(text.length > 120 || details ? { details: details || whole } : {}) };
}

const MILESTONE = /^v0(\d)(\d)$/;

/**
 * A FORMAT 1 list as FORMAT 2 → { list, created: [the new Inbox items], counts }; a FORMAT 2 list is returned as it is
 * (idempotent). Pure; the caller writes the list and the `added` facts of `created`
 */
function migrateList(raw, now = Date.now()) {
  const { normalize, addStory } = require("./stories");
  const counts = { steps: 0, log: 0, inbox: 0, tasks: 0 };
  // The version decides, not `level`: PR 1's code already put `level` on a FORMAT 1 list
  if (raw.version >= 2) return { list: raw, created: [], counts };
  const ideas = [];
  const base = normalize(raw);
  const items = base.items.map(({ tasks = [], ...item }) => {
    let nextStep = item.nextStep;
    const joined = tasks.map((task) => ({ ...task, id: nextStep++, at: task.doneAt || item.updatedAt, addedAt: item.updatedAt, stage: item.stage }));
    const steps = [];
    const log = [...item.log];
    for (const step of [...item.steps, ...joined]) {
      const to = joined.includes(step) ? { to: "step" } : sort(step, item);
      if (to.to === "step") { steps.push(todo(step)); counts[joined.includes(step) ? "tasks" : "steps"] += 1; continue; }
      if (to.to === "inbox") { ideas.push({ step, item }); counts.inbox += 1; continue; }
      for (const text of movedText(step).match(/[\s\S]{1,2000}/g) || []) log.push({ at: step.at || item.updatedAt, by: "migration", kind: to.kind, text });
      counts.log += 1;
    }
    const milestone = MILESTONE.exec(item.tag || "");
    return { ...item, steps, log, nextStep, ...(milestone && !item.milestone ? { milestone: `v0.${milestone[1]}.${milestone[2]}` } : {}) };
  });
  let list = { ...base, version: 2, items };
  const created = [];
  for (const { step, item } of ideas) {
    const whole = String(step.text).trim();
    const title = clean(whole.replace(/^(?:morning|later):\s*/i, "")).slice(0, 80);
    const added = addStory(list, { title: title || `From #${item.id}`, details: `${item.stage === "done" ? "from Done" : "from"} #${item.id} (${item.title}): ${movedText(step)}`, stage: "inbox" }, { by: "migration", now });
    if (added.error) throw new Error(added.error);
    const at = step.at || iso(now);
    const idea = { ...added.item, addedAt: at, updatedAt: at, touchedAt: at, stageLog: [{ stage: "inbox", at, by: "migration" }] };
    list = { ...added.list, items: added.list.items.map((one) => (one.id === idea.id ? idea : one)) };
    created.push(idea);
  }
  return { list, created, counts };
}

/** The `added` facts for new Inbox items, each once (a rerun after a crash adds none twice) */
function appendAdded(dir, created) {
  const file = Facts.factsFileOf(dir);
  const clone = cloneIdOf(dir);
  const seen = new Set(Facts.readFacts(file).facts.filter((fact) => fact.kind === "added").map((fact) => parseRef(fact.story)?.id));
  for (const item of created.filter((one) => !seen.has(one.id))) {
    Facts.appendFact(file, { story: refOf(item.id, clone), kind: "added", by: "migration", data: { title: item.title, details: item.details, kind: item.kind, stage: "inbox", level: "story", milestone: null, doneWhen: [] } }, Date.parse(item.addedAt));
  }
}

/** The migration of a state folder (MIGRATIONS `to: 2`): under the list's lock, one atomic write; prints the counts */
function migrateState(dir) {
  const file = path.join(dir, "stories.json");
  withLock(file, () => {
    const raw = readJson(file, null);
    if (!raw || !Array.isArray(raw.items)) return;
    const { list, created, counts } = migrateList(raw);
    if (list === raw) return;
    appendAdded(dir, created); // the facts first: a crash before the write leaves the old list, the rerun adds no fact twice
    writeJson(file, list);
    console.log(`Stories sorted: ${counts.steps + counts.tasks} to-dos kept (${counts.tasks} from tasks), ${counts.log} moved to a story's log, ${counts.inbox} moved to the Inbox.`);
  });
}

module.exports = { migrateList, appendAdded, migrateState };
