// The #313 migration (MIGRATIONS `to: 4`; docs/specs/self-maintaining-stories-parts.md "Migration"): every step and
// log entry typed, a cut step's whole text back, a report step to the log, an idea step to the Inbox, a text over 2000
// code points to the log whole, a story over 10 open steps split (it becomes a main holding a child with the rest), a
// cap-queued Inbox item back in To do with a cap fact; the list's version 3. A rerun changes no byte; a crash leaves
// the old file (a backup, then one atomic write). Run by `trickster update` and a FORMAT 1 import (import/state.js).
// Tests: test/story/story-migration-types.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { writeJson, withLock } = require("../lib/artifacts");
const { REPORT, IDEA, movedText } = require("./migrate-steps");
const { reportFields } = require("./log-types");
const { titleFromText, iso } = require("./text");
const { MAX_OPEN, MAX_POINTS, noTick } = require("./steps");
const { resolution } = require("./management");
const { refOf, cloneIdOf } = require("./clone");

const BY = "migration";
const points = (text) => [...String(text)].length;
const isOpen = (step) => !step.done && !noTick(step);

/** An old log entry typed: `later` → proposal, moved-in kept, a note, a report or decision whose fields fill; else imported */
function typedLog(entry, item) {
  if (entry.type) return entry;
  const base = { ...entry, at: entry.at || item.updatedAt || item.addedAt, by: entry.by || BY };
  if (entry.kind === "later") return { ...base, type: "proposal", exit: String(entry.text ?? "").split(/[\s:]/)[0].toLowerCase() || "later" };
  if (entry.kind === "moved-in") return { ...base, type: "moved-in", from: entry.from ?? null }; // shortcut: old entries never named their source
  if (entry.kind === "note") return { ...base, type: "note" };
  const report = entry.kind === "report" && reportFields(entry.text);
  if (report) return { ...base, type: "report", ...report };
  if (entry.kind === "decision" && entry.source) return { ...base, type: "decision" };
  return { ...base, type: "imported" };
}

/** The story's steps typed and its new log entries; reports, ideas and texts over 2000 code points leave the steps */
function typedSteps(item, ctx) {
  const steps = [];
  const log = [];
  const moved = (step, fields) => ({ ...step, type: "todo", done: true, doneBy: BY, doneAt: ctx.at, resolution: resolution("moved", fields, BY, ctx.now) });
  for (const { stage, ...old } of item.steps || []) {
    if (old.type) { steps.push(old); continue; }
    const { details, ...rest } = old;
    const whole = typeof details === "string" && details.startsWith(old.text);
    const step = { ...rest, text: whole ? details : old.text, ...(!whole && details !== undefined ? { details } : {}) };
    const text = step.text.trim();
    const at = old.at || item.updatedAt;
    if (points(step.text) > MAX_POINTS) {
      log.push({ at, by: BY, type: "imported", kind: "step", text: movedText(step) });
      if (isOpen(step)) ctx.printed.push(`#${item.id}: to-do ${step.id} moved to its log whole (${points(step.text)} characters, a step keeps ${MAX_POINTS})`);
      continue;
    }
    if (isOpen(step) && REPORT.test(text)) {
      const fields = reportFields(text);
      log.push({ at, by: BY, type: fields ? "report" : "imported", kind: "report", text: movedText(step), ...(fields || {}) });
      steps.push(moved(step, { reason: "a report: moved to the story's log" }));
      continue;
    }
    if (isOpen(step) && IDEA.test(text)) {
      const idea = ctx.add({ title: titleFromText(text.replace(IDEA, "").replace(/^[\s:]+/, "") || text).title, details: movedText(step), stage: "inbox" });
      steps.push({ ...moved(step, { to: idea.id, reason: "an idea: moved to the Inbox" }), type: "parked", story: idea.id });
      continue;
    }
    const question = isOpen(step) && text.endsWith("?") && Boolean(item.needs);
    steps.push({ ...step, type: question ? "question" : "todo", ...(question ? { answer: null } : {}) });
  }
  return { ...item, steps, log: [...(item.log || []).map((entry) => typedLog(entry, item)), ...log] };
}

/** Over 10 open steps (owner 28-11): the first 10 stay, the story becomes a main holding a new child with the rest */
function split(item, ctx) {
  const open = item.steps.filter(isOpen);
  // shortcut: a Done story's left-over steps stay (story check names them); part 5's merge path gives them a home
  if (open.length <= MAX_OPEN || item.stage === "done" || item.resolution) return item;
  const extra = open.slice(MAX_OPEN);
  const child = ctx.add({ title: titleFromText(`${item.title}: its steps past ${MAX_OPEN}`).title, stage: "todo", parent: item.id, ...(item.kind ? { kind: item.kind } : {}) });
  child.steps = extra.map(({ id, resolution: old, doneBy, doneAt, stage, ...step }, index) => ({ ...step, id: index + 1 }));
  child.nextStep = extra.length + 1;
  child.log = extra.map((step) => ({ at: ctx.at, by: BY, type: "moved-in", kind: "moved-in", from: item.id, text: step.text }));
  const moved = resolution("moved", { to: child.id, reason: `over ${MAX_OPEN} open steps: moved to #${child.id}` }, BY, ctx.now);
  ctx.printed.push(`#${item.id}: ${open.length} open steps, the last ${extra.length} moved to its new child #${child.id}; #${item.id} is a main story now`);
  return { ...item, level: "main", steps: item.steps.map((step) => extra.includes(step) ? { ...step, done: true, doneBy: BY, doneAt: ctx.at, resolution: moved } : step) };
}

/**
 * A list typed (version 3) → { list, facts, printed }; a typed list comes back equal (a rerun writes nothing). Pure.
 * cap: the per-main cap that queued Inbox items (stories.caps.openPerMain before its REPAIRS step); clone: the facts' letter
 */
function migrateTypes(raw, { now = Date.now(), cap = 5, clone = null } = {}) {
  const { openFor, active } = require("./three-things-migration");
  const { applyOwn } = require("./management-facts");
  const at = iso(now);
  const facts = [];
  const created = [];
  let next = Math.max(raw.next || 1, ...raw.items.map((item) => item.id + 1));
  let order = Math.max(0, ...raw.items.map((item) => item.order || 0));
  const ctx = { now, at, printed: [], add(fields) {
    const stage = fields.stage;
    const item = { id: next++, title: "", details: "", kind: null, needs: null, agent: null, agentAt: null, link: null, linkedAt: null, level: "story", milestone: null,
      doneWhen: [], log: [], steps: [], nextStep: 1, order: ++order, by: "claude", addedAt: at, updatedAt: at, touchedAt: at, doneAt: null, closedBy: null,
      stageLog: [{ stage, at, by: BY, why: "migration" }], ...fields };
    created.push(item);
    facts.push({ story: refOf(item.id, clone), kind: "added", by: BY, ts: at, data: Object.fromEntries(["title", "details", "kind", "stage", "level", "parent"].filter((key) => item[key] != null).map((key) => [key, item[key]])) });
    return item;
  } };
  let items = raw.items.map((item) => split(typedSteps(item, ctx), ctx));
  items = [...items, ...created];
  items = items.map((item) => {
    const main = item.stage === "inbox" && item.parent ? items.find((one) => one.id === Number(item.parent) && active(one)) : null;
    if (!main || openFor({ items }, main.id).length < cap) return item;
    const fact = { story: refOf(item.id, clone), kind: "triaged", by: BY, ts: at, data: { exit: "accept", main: main.id, cap: "openPerMain", reason: `queued in the Inbox by main #${main.id}'s cap (${cap})` } };
    facts.push(fact);
    ctx.printed.push(`#${item.id}: back in To do under main #${main.id} (it waited in the Inbox for the cap)`);
    return applyOwn(item, fact, now);
  });
  return { list: { ...raw, version: 3, next, items }, facts, printed: ctx.printed };
}

/** The per-main cap the project's config set, read without repairing anything; 5 by default */
function capOf(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(path.dirname(dir), "trickster.config.json"), "utf8"))?.stories?.caps?.openPerMain ?? 5; } catch { return 5; }
}

/** The migration of a state folder (MIGRATIONS `to: 4`): under the list's lock, a backup, one atomic write, then the facts */
function migrateTypesState(dir) {
  const file = path.join(dir, "stories.json");
  const factsFile = path.join(dir, "facts.jsonl");
  withLock(file, () => {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(file, "utf8")); } catch { return; }
    if (!raw || !Array.isArray(raw.items)) return;
    const { list, facts, printed } = migrateTypes(raw, { cap: capOf(dir), clone: cloneIdOf(dir) });
    if (JSON.stringify(list) === JSON.stringify(raw)) return;
    fs.copyFileSync(file, `${file}.before-types.bak`);
    writeJson(file, list);
    const { appendFact } = require("./facts");
    for (const fact of facts) appendFact(factsFile, fact, Date.parse(fact.ts));
    require("./copies").baseline(dir);
    for (const line of printed) console.log(line);
    console.log(`Stories typed: every step and log entry has a type; ${printed.length} change${printed.length === 1 ? "" : "s"} above (backup: ${path.basename(file)}.before-types.bak).`);
  });
}

module.exports = { typedLog, migrateTypes, migrateTypesState };
