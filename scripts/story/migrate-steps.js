// FORMAT 1 to 2 (docs/specs/story-management.md, Spec values "Migration"): every step that is not a to-do moves out
// to its story's log (a decision, a report, or a note: an idea or a Done story's left-over, never an Inbox item: "Migration
// fixes (#217)"); today's tasks join the steps; nothing is deleted.
// Run by `trickster update` (lib/migrations.js `to: 2`) and by a FORMAT 1 import (import/state.js). Tests: test/story-migration.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { clean } = require("./text");

const CORE_AGENTS = fs.readdirSync(path.join(__dirname, "..", "..", "agents")).filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3));
const AGENTS = [...CORE_AGENTS, "general-purpose"];
const DECISION = /^(?:Decided|Owner|SPEC|Spec Q&A|Playbook:)/;
const REPORT = new RegExp(`^(?:(?:${AGENTS.join("|")}):|auto:|Codex|Your note|cause |Session |Reference )`);
// A new step refused as a report, and a merge's open step moved to the log (#276, owner 28-11): an agent-name prefix only
const AGENT_REPORT = new RegExp(`^(?:(?:trickster:)?(?:${CORE_AGENTS.join("|")}):|auto:)`);
const IDEA = /^(?:morning:|later:|Queued|Parked)/i;
const movedText = (step) => [String(step.text).trim(), step.details].filter(Boolean).join("\n");

/** Where a step goes: { to: "log", kind } | { to: "step" }; the first match wins */
function sort(step, item) {
  const text = step.text.trim();
  if (DECISION.test(text)) return { to: "log", kind: "decision" };
  if (REPORT.test(text)) return { to: "log", kind: text.startsWith("Your note") ? "note" : "report" };
  if (step.done) return { to: "step" };
  return IDEA.test(text) || item.stage === "done" || Boolean(item.resolution) ? { to: "log", kind: "note" } : { to: "step" };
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
 * A FORMAT 1 list as FORMAT 2 → { list, counts }; a FORMAT 2 list is returned as it is (idempotent). Pure; the caller
 * writes the list
 */
function migrateList(raw) {
  const { normalize } = require("./stories");
  const counts = { steps: 0, log: 0, inbox: 0, tasks: 0 };
  // The version decides, not `level`: PR 1's code already put `level` on a FORMAT 1 list
  if (raw.version >= 2) return { list: raw, counts };
  const base = normalize(raw);
  const items = base.items.map(({ tasks = [], ...item }) => {
    let nextStep = item.nextStep;
    const joined = tasks.map((task) => ({ ...task, id: nextStep++, at: task.doneAt || item.updatedAt, addedAt: item.updatedAt, stage: item.stage }));
    const steps = [];
    const log = [...item.log];
    for (const step of [...item.steps, ...joined]) {
      const to = joined.includes(step) ? { to: "step" } : sort(step, item);
      if (to.to === "step") { steps.push(todo(step)); counts[joined.includes(step) ? "tasks" : "steps"] += 1; continue; }
      for (const text of movedText(step).match(/[\s\S]{1,2000}/g) || []) log.push({ at: step.at || item.updatedAt, by: "migration", kind: to.kind, text });
      counts.log += 1;
    }
    const milestone = MILESTONE.exec(item.tag || "");
    return { ...item, steps, log, nextStep, ...(milestone && !item.milestone ? { milestone: `v0.${milestone[1]}.${milestone[2]}` } : {}) };
  });
  return { list: { ...base, version: 2, items }, counts };
}

/** The migration of a state folder (MIGRATIONS `to: 2`): under the list's lock, one atomic write; prints the counts */
function migrateState(dir) {
  const file = path.join(dir, "stories.json");
  withLock(file, () => {
    const raw = readJson(file, null);
    if (!raw || !Array.isArray(raw.items)) return;
    const { list, counts } = migrateList(raw);
    if (list === raw) return;
    writeJson(file, list);
    require("./copies").baseline(dir);
    console.log(`Stories sorted: ${counts.steps + counts.tasks} to-dos kept (${counts.tasks} from tasks), ${counts.log} moved to a story's log, ${counts.inbox} moved to the Inbox.`);
  });
}

module.exports = { REPORT, IDEA, migrateList, migrateState, AGENT_REPORT, movedText };
