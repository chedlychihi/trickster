// `trickster story sweep [--json]` and `story sweep apply <file.json>` (docs/specs/board-sweep.md, Flow 3 and 6-8, Spec
// values "Apply file"). Apply checks the items in file order against a running list (an earlier accept counts against a
// main story's cap), drops and names an item whose story changed since the sweep or that a rule refuses (inbox.js,
// resolve.js), and writes the rest in one locked write with one log entry each. Refused for an agent; in Away only
// `later` proposals are written. Tests: test/journeys/sweep.test.js.
const fs = require("node:fs");
const M = require("./management");
const Inbox = require("./inbox");
const { resolve } = require("./resolve");
const { readFacts } = require("./facts");
const { readSession } = require("./handoffs");
const { applyFacts } = require("./sync");
const { planText } = require("./planner");
const { sweep, sweepText, exitLine } = require("./sweep");

/** One triage or re-home item on the running list → { list, item, facts } or a refusal */
function one(list, entry, options) {
  if (entry.kind === "triage") {
    const target = Number.isSafeInteger(entry.target) ? entry.target : undefined;
    const fields = { main: entry.main, reason: entry.reason, until: entry.until,
      ...(entry.exit === "accept" && target !== undefined ? { story: target } : {}), ...(entry.exit === "duplicate" ? { to: target } : {}),
      ...(entry.exit === "snooze" && target !== undefined ? { on: target } : {}) };
    const result = Inbox.triage(list, entry.id, entry.exit, fields, options);
    if (result.error || options.away || entry.exit !== "accept" || entry.doneWhen === undefined) return result;
    const item = { ...result.item };
    const bad = M.applyFields(item, { doneWhen: entry.doneWhen }, options.config);
    return bad || { ...result, item, list: { ...result.list, items: result.list.items.map((other) => other.id === item.id ? item : other) } };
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
function applyAll(list, plan, { known, now, clone, config, by, away }) {
  const before = new Map(list.items.map((item) => [item.id, item.updatedAt]));
  const options = { by, now, config, away, facts: known, clone };
  const applied = [], dropped = [], events = [];
  let running = list;
  for (const entry of plan.items) {
    if (entry?.kind === "batch") {
      const ids = Array.isArray(entry.ids) ? entry.ids : [];
      const absent = ids.filter((id) => !running.items.some((item) => item.id === id && item.stage !== "done"));
      if (away || !ids.length || absent.length) { dropped.push(`batch: ${away ? "not set in Away" : `no open story ${absent.map((id) => `#${id}`).join(", ") || "named"}`}`); continue; }
      running = { ...running, batch: { name: "sweep", goal: typeof plan.goal === "string" && plan.goal.trim() ? plan.goal : null, ids, at: new Date(now).toISOString() } };
      applied.push(`batch: ${ids.map((id) => `#${id}`).join(", ")}`);
      continue;
    }
    const id = entry?.id;
    if (!before.has(id)) { dropped.push(`#${id}: no such story`); continue; }
    if (before.get(id) !== entry.updatedAt) { dropped.push(`#${id}: changed since the sweep`); continue; }
    const result = one(running, entry, options);
    if (result.error) { dropped.push(`#${id}: ${result.error}`); continue; }
    const facts = result.facts || [];
    running = facts.length ? applyFacts(result.list, [...known, ...events, ...facts], { now, clone }).list : result.list;
    events.push(...facts);
    const line = `${exitLine(entry)}${entry.reason ? ` (${entry.reason})` : ""}`;
    if (!away) {
      const logged = M.logEntry(running.items.find((item) => item.id === id), "decision", `Sweep: ${line}`, { by, now });
      if (logged.item) running = { ...running, items: running.items.map((item) => item.id === id ? logged.item : item) };
    }
    applied.push(`#${id}: ${away ? "proposed (Away): " : ""}${line}`);
  }
  // The store replays `events` on the running list: each is already seen there, so none applies twice
  return { status: 200, list: running, facts: events, applied, dropped };
}

function run(rest, { store, env, out, err, cwd }) {
  const facts = () => readFacts(store.factsFile).facts;
  if (rest[0] !== "apply") {
    const list = store.read(), session = readSession(store.dir);
    const ctx = { now: store.now(), facts: facts(), clone: store.clone(), kindOf: (id) => list.items.find((item) => item.id === id)?.kind || null };
    const swept = sweep(list, { ...ctx, session, config: store.config });
    out(rest.includes("--json") ? JSON.stringify(swept, null, 2) : sweepText(list, swept, planText(list, session, ctx)));
    return 0;
  }
  if (env.TRICKSTER_AGENT) { err(`trickster story sweep apply: refused for an agent (${env.TRICKSTER_AGENT}): the owner applies the sweep`); return 1; }
  let plan;
  try { plan = JSON.parse(fs.readFileSync(rest[1], "utf8")); } catch (error) { err(`Usage: trickster story sweep apply <file.json>: ${error.message}`); return 1; }
  if (!Array.isArray(plan?.items)) { err("sweep apply: the file needs an items list"); return 1; }
  const away = require("../lib/workflow-mode").currentMode(cwd, store.config) === "Away";
  let report;
  const done = store.change((list) => (report = applyAll(list, plan, { known: facts(), now: store.now(), clone: store.clone(), config: store.config, by: "you", away })));
  if (done.error) { err(`sweep apply: ${done.error}`); return 1; }
  for (const line of report.applied) out(`Applied ${line}`);
  for (const line of report.dropped) out(`Dropped ${line}`);
  return 0;
}

module.exports = { run, applyAll };
