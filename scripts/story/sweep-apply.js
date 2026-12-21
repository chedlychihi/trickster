// `trickster story sweep [--json]` and `story sweep apply <file.json>` (Flow 3 and 6-8, Spec
// values "Apply file"). Apply checks the items in file order against a running list (an earlier accept counts against a
// main story's cap), drops and names an item whose story changed since the sweep or that a rule refuses (inbox.js,
// resolve.js), and writes the rest in one locked write with one log entry each. Refused for an agent; in Away only
// `later` proposals are written. Every apply (and `apply --auto` alone) moves the Auto steps to their log, not in Away. Tests: test/journeys/sweep.test.js.
const fs = require("node:fs");
const M = require("./management");
const Inbox = require("./inbox");
const { resolve } = require("./resolve");
const { readFacts } = require("./facts");
const { readSession } = require("./handoffs");
const { applyFacts } = require("./sync");
const { planText } = require("./planner");
const S = require("./stories");
const { openPlan, recordJoins } = require("./batch");
const { movedText } = require("./migrate-steps");
const { sweep, sweepText, buriedOf, exitLine } = require("./sweep");

/** One triage or re-home item on the running list → { list, item, facts } or a refusal */
function one(list, entry, options) {
  if (entry.kind === "triage") {
    const target = Number.isSafeInteger(entry.target) ? entry.target : undefined;
    const fields = { main: entry.main, reason: entry.reason, until: entry.until,
      ...Object.fromEntries(Object.keys(require("./criteria").FIELDS).filter((key) => entry[key] !== undefined).map((key) => [key, entry[key]])),
      ...(entry.exit === "accept" && target !== undefined ? { story: target } : {}), ...(entry.exit === "duplicate" ? { to: target } : {}),
      ...(entry.exit === "snooze" && target !== undefined ? { on: target } : {}) };
    const result = Inbox.triage(list, entry.id, entry.exit, fields, options);
    if (result.error || options.away || entry.exit !== "accept") return result;
    // Accept's proposals saved with it: an accept as a step puts its Done when lines on the target story
    const onTarget = fields.story !== undefined;
    const old = onTarget ? result.list.items.find((item) => item.id === target)?.doneWhen || [] : [];
    const saved = { ...(entry.doneWhen !== undefined ? { doneWhen: onTarget ? [...new Set([...old, ...[].concat(entry.doneWhen)])] : entry.doneWhen } : {}),
      ...(!onTarget && entry.tag !== undefined ? { tag: entry.tag } : {}) };
    if (!Object.keys(saved).length) return result;
    const set = S.setStory(result.list, onTarget ? target : entry.id, saved, { now: options.now, config: options.config });
    return set.error ? set : { ...result, list: set.list, item: set.list.items.find((item) => item.id === entry.id) };
  }
  if (entry.kind === "auto") {
    // An Auto step: its text to its story's log as a report, the step resolved `moved` (kept, never deleted)
    const item = list.items.find((one) => one.id === entry.id);
    const step = item?.steps?.find((one) => one.id === entry.step);
    if (!step) return { error: `no step ${entry.step}` };
    let next = item;
    for (const text of movedText(step).match(/[\s\S]{1,2000}/g) || []) next = M.logReport(next, text, options).item || next;
    const updated = { ...list, items: list.items.map((one) => one.id === item.id ? next : one) };
    return M.event(updated, next, "resolved", { kind: "moved", step: step.id, stepText: step.text, ...(step.details ? { stepDetails: step.details } : {}), stepAddedAt: step.addedAt || step.at }, options);
  }
  if (entry.kind !== "rehome") return { error: `unknown kind ${JSON.stringify(entry.kind)}` };
  if (entry.exit !== "moved") return { error: "a re-home's exit is moved" };
  let base = list, to = entry.target;
  if (to === undefined && !options.away) {
    const step = list.items.find((item) => item.id === entry.id)?.steps?.find((one) => one.id === entry.step);
    if (!step) return { error: `no step ${entry.step} in #${entry.id}` };
    const made = Inbox.idea(list, step.details || step.text, options);
    if (made.error) return made;
    base = made.list;
    to = made.item.id;
  }
  return resolve(base, `${entry.id}.${entry.step}`, "moved", { to, reason: entry.reason }, options);
}

/** The apply under the store's lock → { list, item, applied: [lines], dropped: [lines] } */
function applyAll(list, plan, { known, now, clone, config, by, away, planSize }) {
  const before = new Map(list.items.map((item) => [item.id, item.updatedAt]));
  const options = { by, now, config, away, facts: known, clone, planSize };
  const applied = [], dropped = [], events = [], fills = [];
  let running = list;
  const auto = away ? [] : buriedOf(list.items, now).auto.map((entry) => ({ kind: "auto", ...entry }));
  for (const entry of [...plan.items, ...auto]) {
    if (entry?.kind === "batch") {
      const ids = Array.isArray(entry.ids) ? entry.ids : [];
      if (away || !ids.length) { dropped.push(`batch: ${away ? "not set in Away" : "no open story named"}`); continue; }
      const opened = openPlan(running, { name: "sweep", goal: typeof plan.goal === "string" && plan.goal.trim() ? plan.goal : null, ids }, { now, by, size: options.planSize });
      if (opened.warning) applied.push(opened.warning);
      if (opened.error) { dropped.push(`batch: ${opened.error}`); continue; }
      running = opened.list;
      events.push(...opened.facts);
      applied.push(`batch: ${ids.map((id) => `#${id}`).join(", ")}`);
      continue;
    }
    const id = entry?.id;
    if (!before.has(id)) { dropped.push(`#${id}: no such story`); continue; }
    if (entry.kind !== "auto" && before.get(id) !== entry.updatedAt) { dropped.push(`#${id}: changed since the sweep`); continue; }
    const result = one(running, entry, options);
    if (result.error) { dropped.push(`#${id}: ${result.error}`); continue; }
    const facts = result.facts || [];
    const after = facts.length ? applyFacts(result.list, [...known, ...events, ...facts], { now, clone }).list : result.list;
    const joined = recordJoins(running, after, { why: entry.reason, now });
    if (joined.error) { dropped.push(`#${id}: ${joined.error}`); continue; }
    running = joined.list;
    events.push(...facts);
    if (!away && entry.kind === "triage" && entry.exit === "accept" && entry.track !== undefined) fills.push({ id, track: entry.track });
    if (entry.kind === "auto") { applied.push(`#${id}.${entry.step}: to the log as a report`); continue; }
    const line = `${exitLine(entry)}${entry.reason ? ` (${entry.reason})` : ""}`;
    if (!away) {
      const logged = M.logEntry(running.items.find((item) => item.id === id), "decision", `Sweep: ${line}`, { by, now, fields: { source: "sweep apply: the owner's picks" } });
      if (logged.item) running = { ...running, items: running.items.map((item) => item.id === id ? logged.item : item) };
    }
    applied.push(`#${id}: ${away ? "proposed (Away): " : ""}${line}`);
  }
  // The store replays `events` on the running list: each is already seen there, so none applies twice
  return { status: 200, list: running, facts: events, applied, dropped, fills };
}

function run(rest, { store, env, out, err, cwd, caller }) {
  if (rest[0] === "apply" && (env.TRICKSTER_AGENT || caller?.())) { err(`trickster story sweep apply: refused for an agent: the owner applies the sweep`); return 1; }
  const expired = require("./findings").expireIdeas(store);
  if (expired.error) { err(expired.error); return 1; }
  const facts = () => readFacts(store.factsFile).facts;
  if (rest[0] !== "apply") {
    const list = store.read(), session = readSession(store.dir);
    const ctx = { now: store.now(), facts: facts(), clone: store.clone(), kindOf: (id) => list.items.find((item) => item.id === id)?.kind || null,
      store, config: store.config, specs: require("./specs").specSources(store, list.items) };
    const swept = sweep(list, { ...ctx, session, view: require("./view").readView(store.dir) });
    out(rest.includes("--json") ? JSON.stringify(swept, null, 2) : sweepText(list, swept, planText(list, session, ctx)));
    return 0;
  }
  let plan = { items: [] };
  if (rest[1] !== "--auto") try { plan = JSON.parse(fs.readFileSync(rest[1], "utf8")); } catch (error) { err(`Usage: trickster story sweep apply <file.json> | --auto: ${error.message}`); return 1; }
  if (!Array.isArray(plan?.items)) { err("sweep apply: the file needs an items list"); return 1; }
  const away = require("../lib/workflow-mode").currentMode(cwd, store.config) === "Away";
  let report;
  const done = store.change((list) => (report = applyAll(list, plan, { known: facts(), now: store.now(), clone: store.clone(), config: store.config, by: "you", away, planSize: require("../lib/workflow-mode").profileOf(store.root, store.config).planSize })));
  if (done.error) { err(`sweep apply: ${done.error}`); return 1; }
  for (const line of report.applied) out(`Applied ${line}`);
  for (const { id, track } of report.fills) out(require("./tracks").fillAccepted(store, id, track));
  for (const line of report.dropped) out(`Dropped ${line}`);
  return 0;
}

module.exports = { run, applyAll };
