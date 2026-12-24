// One record a story (docs/specs/board-cards.md, "One record a story"; #965): what the Plan and the cards say about a story, made
// here and sent as `views` of /api/state. The stage is the store's own (stageOf, displayOf), never worked out a second way. A
// left-out field means "none". No git start: test/dashboard/board-one-record.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { stagesOf, stageOf, hasSpecStage, extensionKinds } = require("../story/stages");
const { displayOf } = require("../story/history");
const { orderOf } = require("../story/next-list");
const { isAbove } = require("../story/one-list");
const { noTick, openLines } = require("../story/steps");
const { partSteps } = require("../story/spec-parts");
const { lowsOf } = require("../story/verdict-lows");
const { isWork, workFile } = require("../story/facts");
const { localIdOf } = require("../story/sync");
const { refOf } = require("../story/clone");
const { staleMerge } = require("../story/links");
const { AGENT_REPORT } = require("../story/migrate-steps");
const { clip } = require("../story/text");
const { waitingIn } = require("./registry");
const { prListed } = require("./placement");
const { isRunning, resultOf, heldByTrain, alive } = require("./run-rows");
const { commonDir, mergeQueue, headOf } = require("./branch-heads");

const NEXT_SIZE = 6, TEXT = 120, KEPT_DIRS = 8;
const CRITICS = ["spec-reviewer", "ux-reviewer"];
const CI = { success: "passed", pending: "running", failure: "failed" };
const kept = new Map(); // state folder -> { key, made }: place, group, steps, parts and track, until what they are made from changes

const short = (text) => clip(String(text).replace(/^Part [^\s:]+:\s*/, ""), TEXT);

/** The stage the record names (table "Stage"), undefined: finished */
function stageIn(state, item, facts, stages, extra) {
  let base = item.stage;
  if (base === "hold") { // the stage it has without the hold; "finished" then means its merge
    const merged = facts.some((fact) => isWork(fact) && !staleMerge(item, fact.data?.pr));
    base = displayOf(stageOf({ ...item, hold: undefined }, state.list.view, { merged }), facts);
    if (base === "done") base = "merge";
  }
  if (base === "inbox") return "inbox";
  const own = waitingIn({ ...item, stage: base }, stages, state.kinds.get(item.id));
  if (own) return own.id;
  if (base === "done") return undefined;
  const pr = item.link?.pr;
  // a draft is still building, unless it was shipped: then it waits for its check (#1282)
  const draft = (state.prs || []).some((one) => one.draft && (one.number === pr || (one.branch && one.branch === item.link?.branch)));
  if ((draft || base === "building") && pr && facts.some((fact) => fact.kind === "shipped" && Number(fact.data?.pr) === pr)) return "checks";
  if (draft) return "building";
  if (base === "merge" || base === "look") return base;
  if (prListed(pr, state.prs)) return displayOf("merge", facts);
  if (["tests", "building", "checks"].includes(base)) return base; // the store's "building" is also its own draft PR
  const specced = facts.some((fact) => fact.kind === "spec-agreed" || (["agent-started", "agent-resumed"].includes(fact.kind) && CRITICS.includes(fact.data?.role)));
  if (item.agreed || specced || (base === "doing" && hasSpecStage(item.kind, extra))) return "spec";
  return base === "doing" ? "building" : "todo";
}

/** The checklist as the record counts it: tasks, without moved and dropped ones and agents' reports */
const counted = (item) => (item.steps || []).filter((step) => (step.type ?? "task") === "task" && !noTick(step) && !AGENT_REPORT.test(String(step.text).trim()));

/** place, group, steps, parts and track of every record */
function standing(state, records) {
  const todo = state.list.items.filter((item) => records.get(item.id)?.stage === "todo" && !records.get(item.id).hold);
  const held = state.list.items.filter((item) => records.get(item.id)?.stage === "todo" && records.get(item.id).hold);
  const key = [state.stamps, JSON.stringify(state.config), [todo, held].map((set) => set.map((item) => item.id).join(",")).join(";")].join("|");
  const old = kept.get(state.store.dir);
  if (old?.key === key) return old.made;
  const above = new Set(todo.filter((item) => isAbove(state.list, item)).map((item) => item.id));
  // a story on hold above the plan's line, among the first 6 with the held ones counted, stands under Next (board-follow-ups-cards.md)
  const planned = new Set(state.list.line ? [...above, ...held.filter((item) => isAbove(state.list, item)).map((item) => item.id)] : []);
  const order = orderOf(state, (item) => above.has(item.id) || planned.has(item.id)); // worked out once for both
  const places = new Map(order.filter((id) => above.has(id)).map((id, at) => [id, at + 1]));
  const early = new Set(order.filter((id) => planned.has(id)).slice(0, NEXT_SIZE));
  const tracks = new Map((state.plan.tracks || []).filter((track) => !track.retiredAt).map((track) => [track.id, { id: track.id, name: track.name }]));
  const made = new Map();
  for (const item of state.list.items) {
    const record = records.get(item.id);
    if (!record) continue;
    const out = {}, track = tracks.get(item.track), place = places.get(item.id), steps = counted(item);
    if (track) out.track = track;
    if (place) out.place = place;
    if (record.stage === "todo") out.group = record.hold ? (early.has(item.id) ? "next" : "hold") : place <= NEXT_SIZE ? "next" : !track && !place ? "loose" : "later";
    if (steps.length) {
      const next = steps.find((step) => !step.done), parts = new Set(partSteps(item));
      out.steps = { done: steps.filter((step) => step.done).length, all: steps.length, ...(next ? { next: short(next.text) } : {}) };
      const own = steps.filter((step) => parts.has(step)).map((step) => ({ text: short(step.text), done: Boolean(step.done) }));
      if (own.length) out.parts = own;
    }
    made.set(item.id, out);
  }
  kept.delete(state.store.dir);
  kept.set(state.store.dir, { key, made });
  while (kept.size > KEPT_DIRS) kept.delete(kept.keys().next().value);
  return made;
}

/** Table "Data": an open PR takes GitHub's; else this PC's newest run of the branch, while it runs or at the branch head */
function checkOf(state, item) {
  const open = (state.prs || []).find((one) => one.number === item.link?.pr);
  if (open) {
    if (!CI[open.ci]) return undefined;
    const row = state.prChecks?.rows.find((one) => one.pr === open.number);
    const parts = row?.parts || [], failed = parts.filter((one) => one.state === "red").length, named = row?.failed || parts.find((one) => one.state === "running")?.name, part = named && require("./github-runs").laneName(named);
    const at = row?.state === "green" ? row.endedAt : row?.startedAt;
    return { state: CI[open.ci], ...(parts.length ? { done: parts.filter((one) => ["green", "skipped"].includes(one.state)).length, all: parts.length } : {}),
      ...(failed ? { failed } : {}), ...(part ? { part } : {}), ...(at ? { at } : {}), ...(row?.url ? { url: row.url } : {}), from: "github" };
  }
  const branch = item.link?.branch, run = branch && state.checks.find((one) => one.branch === branch);
  if (!run) return undefined;
  const running = isRunning(run, state.now), result = running ? "running" : resultOf(run, state.now);
  if (result === "stopped" || (!running && (!run.sha || run.sha !== headOf(state.root, branch)))) return undefined;
  const failed = run.lanes.filter((lane) => lane.status === "red").length;
  const part = run.lanes.find((lane) => lane.status === (result === "failed" ? "red" : "running"))?.name;
  return { state: result, done: run.lanes.filter((lane) => ["green", "skipped"].includes(lane.status)).length, all: run.lanes.length, ...(failed ? { failed } : {}), ...(part ? { part } : {}), at: run.at, run: run.id, from: "pc" };
}

/** The PRs whose merge runs or waits: a live merge lock names them, or their file waits behind it (a queue without one: nobody takes it) */
function mergingPrs(root) {
  const git = commonDir(root);
  if (!git) return new Set();
  let lock;
  try { lock = JSON.parse(fs.readFileSync(path.join(git, "trickster", "merge"), "utf8")); } catch { return new Set(); }
  if (!alive(lock?.pid)) return new Set();
  const queued = mergeQueue(git).map((name) => /^\d+-(\d+)\.json$/.exec(name)?.[1]).filter(Boolean);
  return new Set([...(String(lock.prs || "").match(/\d+/g) || []), ...queued].map(Number));
}

const drawn = new WeakMap(); // state -> its records: the needs list and `views` of one answer read the same

/** { [id]: record } for every row /api/state sends */
function viewsOf(state) {
  if (!drawn.has(state)) drawn.set(state, recordsOf(state));
  return drawn.get(state);
}

function recordsOf(state) {
  const { stages } = stagesOf(state.config?.extensions || []), extra = extensionKinds(state.config), clone = state.store.clone();
  const mine = new Map();
  for (const fact of state.facts) {
    const id = localIdOf(fact, clone);
    if (id !== null) mine.set(id, [...(mine.get(id) || []), fact]);
  }
  const records = new Map();
  for (const item of state.list.items) {
    if (item.stage === "done" && !state.waits?.(item)) continue;
    const stage = stageIn(state, item, mine.get(item.id) || [], stages, extra);
    records.set(item.id, { from: item.stage, ...(stage ? { stage } : {}), ...(item.stage === "hold" ? { hold: true } : {}) });
  }
  const made = standing(state, records), merging = mergingPrs(state.root), views = {};
  for (const item of state.list.items) {
    const record = records.get(item.id);
    if (!record) continue;
    const facts = mine.get(item.id) || [], out = { ...record, ...made.get(item.id) };
    const check = checkOf(state, item), pr = item.link?.pr;
    if (check) out.check = check;
    if (pr && (merging.has(pr) || heldByTrain(item, state))) out.merging = true;
    if (record.stage === "merge") {
      const files = (state.prs || []).find((one) => one.number === pr)?.files; // not read: the open steps count
      const onlySpecs = files && !files.some(workFile(item.kind, facts.filter((fact) => fact.kind === "spec-agreed")));
      const open = onlySpecs ? 0 : openLines(item).length;
      const lows = lowsOf(facts, [String(item.id), refOf(item.id, clone)]).filter((low) => !low.answered).length;
      if (open) out.open = open;
      if (lows) out.lows = lows;
    }
    if (record.stage === "tests") {
      const at = facts.filter((fact) => fact.kind === "tests-written").map((fact) => fact.ts).sort().at(-1);
      if (at) out.testsAt = at;
    }
    views[item.id] = out;
  }
  return views;
}

module.exports = { viewsOf, counted };
