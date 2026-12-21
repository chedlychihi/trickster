// The plan is the open batch (docs/specs/plan-three-features.md, #1093): the owner's features in order (planSize of the work profile, over it warns), their parts in it through
// the main story, every join and removal kept in batch.changes [{ type, id, why, at }]. `story batch set|add|remove|order|done|line|show`.
// Tests: test/journeys/plan-features.test.js.
const { event, logEntry } = require("./management");
const { withItem } = require("./stories");
const { part } = require("./mains");

const CHANGING = ["set", "add", "remove", "order", "done", "clear"];
const USAGE = 'Usage: trickster story batch set <name> <id>… [--goal "<goal>"] | add <id> --why "<reason>" | remove <id> --why "<reason>" | order <id>… | done | line | show';

/** A blocker joins beside the features */
const blocker = (item) => item.tag === "ship-blocker" || item.kind === "hotfix";
/** In the plan: the story's own id or its main story is listed */
const planned = (batch, item) => Boolean(batch?.ids?.includes(item.id) || (!item.inbox && batch?.ids?.includes(item.parent)));
/** The plan's features in the owner's order, a gone id skipped; [] for an old batch (a picked story that is no main story), which reads as before */
function featuresOf(list) {
  const picked = (list.batch?.ids || []).map((id) => list.items.find((item) => item.id === id)).filter((item) => item && (item.level === "main" || !blocker(item)));
  return picked.every((item) => item.level === "main") ? picked : [];
}
const hashes = (ids) => ids.map((id) => `#${id}`).join(", ");
const changed = (batch, type, id, why, now) => [...(batch.changes || []), { type, id, why, at: new Date(now).toISOString() }];
/** The warning for a plan of `count` unfinished features over the profile's size; the plan is taken (story-pipeline R4) */
const over = (count, size) => (count > size ? { warning: `Plan size: ${count} unfinished features, over planSize ${size} of the work profile` } : {});
const sizeOf = (store) => require("../lib/workflow-mode").profileOf(store.root, store.config).planSize;

/** `item` as a picked feature: a main story outside the main-story cap → { list, facts } */
function promote(list, item, { now, by = "you" }) {
  if (item.level === "main") return { list, facts: [] };
  return { list: { ...list, items: list.items.map((one) => (one.id === item.id ? { ...one, level: "main", feature: true } : one)) },
    facts: event(list, item, "main-added", { title: item.title }, { by, now }).facts };
}

/** A new plan over `ids` → { status, list, facts } or { error } */
function openPlan(list, { name, goal, ids }, { now, by, size = 3 } = {}) {
  if (list.batch) return { status: 409, error: 'A plan is open: change it with trickster story batch add <id> --why "<reason>", batch remove <id> --why "<reason>" or batch order <id>…; batch done ends it' };
  const picked = [...new Set(ids)].map((id) => list.items.find((item) => item.id === id && item.stage !== "done") || { id, absent: true });
  const absent = picked.filter((item) => item.absent);
  if (absent.length) return { status: 404, error: `No open story ${hashes(absent.map((item) => item.id))}` };
  const sub = picked.find((item) => item.parent && !blocker(item));
  if (sub) return { status: 400, error: `#${sub.id} is a part of #${sub.parent}: a plan takes features (top-level stories)` };
  const features = picked.filter((item) => !blocker(item));
  let next = { ...list, batch: { name, goal: goal || null, ids: picked.map((item) => item.id), at: new Date(now).toISOString() } };
  const facts = [];
  for (const item of features) {
    const made = promote(next, item, { now, by });
    next = made.list;
    facts.push(...made.facts);
  }
  return { status: 200, list: next, facts, ...over(features.length, size) };
}

function add(list, id, why, { now, size }) {
  const { batch } = list;
  if (!batch) return { error: "No batch open" };
  const item = list.items.find((one) => one.id === id && one.stage !== "done");
  if (!item) return { error: `No open story #${id}` };
  const inside = planned(batch, item);
  let warned = {};
  if (!inside && !blocker(item)) {
    if (item.parent) return { error: `#${id} is a part of #${item.parent}: add its feature (trickster story batch add ${item.parent} --why "<reason>")` };
    const features = batch.ids.map((one) => list.items.find((other) => other.id === one)).filter((one) => one && one.stage !== "done" && !blocker(one));
    warned = over(features.length + 1, size);
  }
  const noted = withItem(list, id, (one) => logEntry(one, "note", `added to the batch: ${why}`, { now }), { now });
  if (noted.error || inside) return noted;
  const next = { ...noted.list, batch: { ...batch, ids: [...batch.ids, id], changes: changed(batch, "joined", id, why, now) } };
  return blocker(item) ? { ...noted, list: next } : { ...noted, ...promote(next, noted.item, { now }), ...warned };
}

function remove(list, id, why, { now }) {
  const { batch } = list;
  if (!batch) return { error: "No batch open" };
  if (!batch.ids.includes(id)) return { error: `#${id} is not in the plan` };
  const noted = withItem(list, id, (one) => logEntry(one, "note", `taken out of the batch: ${why}`, { now }), { now });
  return noted.error ? noted : { ...noted, list: { ...noted.list, batch: { ...batch, ids: batch.ids.filter((one) => one !== id), changes: changed(batch, "removed", id, why, now) } } };
}

function order(list, ids) {
  const { batch } = list;
  if (!batch) return { error: "No batch open" };
  const missing = batch.ids.filter((id) => !ids.includes(id)), extra = ids.filter((id) => !batch.ids.includes(id));
  if (missing.length || extra.length || ids.length !== batch.ids.length) {
    return { error: `batch order names each planned story once${missing.length ? `; missing ${hashes(missing)}` : ""}${extra.length ? `; not in the plan ${hashes(extra)}` : ""}` };
  }
  return { status: 200, list: { ...list, batch: { ...batch, ids } } };
}

/**
 * Every new child of a planned feature, from any command, is a recorded join: `before` → `list` under the store's lock. A new parent
 * needs `why`; a child that only leaves the Inbox (work started on it) is recorded without one. An Inbox find is no join.
 * A departure is kept the same way with the feature it left (`from`): the plan held a listed story or a sub-story of a listed feature
 * (a dropped one too) before the write and no longer does after it, whether moved or deleted.
 */
function recordJoins(before, list, { why, now, agent }) {
  const { batch } = list;
  if (!batch || !before.batch) return { list }; // a plan opened in this write: the children it finds are no joins
  const old = new Map(before.items.map((item) => [item.id, item]));
  const known = new Set((batch.changes || []).slice(before.batch?.changes?.length || 0).filter((one) => one.type === "joined").map((one) => one.id));
  let next = batch;
  const reason = String(why || "").trim();
  const kept = new Map(list.items.map((item) => [item.id, item]));
  const wasFeature = (id) => batch.ids.includes(id) && old.get(id)?.level === "main";
  for (const prior of before.items) {
    const listed = batch.ids.includes(prior.id), inside = wasFeature(prior.parent);
    if (prior.inbox || !(listed || inside)) continue;
    const item = kept.get(prior.id), from = inside ? prior.parent : prior.id;
    if (item && !item.inbox && (listed || item.parent === prior.parent)) continue;
    const left = `#${prior.id} would leave ${inside ? `#${from}, a planned feature` : "the plan"}`;
    if (agent) return { status: 403, error: `${left}: only the main conversation takes work out of the plan` };
    if (!reason) return { status: 400, error: `${left}: say why (--why "<reason>")` };
    next = { ...next, ids: next.ids.filter((id) => id !== prior.id || item),
      changes: [...(next.changes || []), { type: "left", id: prior.id, from, title: prior.title, why: reason, at: new Date(now).toISOString() }] };
  }
  for (const item of list.items) {
    if (!batch.ids.includes(item.parent) || item.inbox || known.has(item.id) || !list.items.some((one) => one.id === item.parent && one.level === "main")) continue;
    const was = old.get(item.id), moved = !was || was.parent !== item.parent;
    if (!moved && (!was.inbox || item.resolution)) continue;
    if (agent) return { status: 403, error: `#${item.id} would join #${item.parent}, a planned feature: only the main conversation adds work to the plan` };
    if (moved && !reason) return { status: 400, error: `#${item.id} would join #${item.parent}, a planned feature: say why (--why "<reason>")` };
    next = { ...next, changes: changed(next, "joined", item.id, reason || "taken out of the Inbox", now) };
  }
  return { list: next === batch ? list : { ...list, batch: next } };
}

/** A story the batch waits for: not Done and not waiting on the owner (a needs line, a PR open or in your look) */
const stillWorking = (item) => item.stage !== "done" && !item.needs && !["merge", "look"].includes(item.stage);
/** The parts a plan counts: the planned features' sub-stories (never Inbox finds), and each listed story with its own PR or no sub-story */
const counted = (list) => list.items.filter((item) => !item.inbox && planned(list.batch, item)
  && (!list.batch.ids.includes(item.id) || item.link || !list.items.some((other) => other.parent === item.id && part(other))));

/** `story batch done` (`clear` is its alias): refused while a planned part is still being worked; the ideas filed during it get their 14 days now */
function batchDone(store, { out, err, verb }) {
  const list = store.read();
  if (!list.batch) { err("No batch open"); return 1; }
  const open = counted(list).filter(stillWorking);
  if (open.length) { err(`Batch done waits: ${hashes(open.map((item) => item.id))} neither Done nor waiting on you (trickster story ${verb} again after it)`); return 1; }
  const days = store.config.findings?.inboxDays ?? 14, at = new Date(store.now()).toISOString();
  const waiting = (item) => item.filedInBatch && item.stage === "inbox";
  const shown = list.items.filter(waiting).length;
  const done = store.change((current) => {
    const { batch, ...rest } = current;
    const items = current.items.map(({ filedInBatch, ...item }) => (waiting({ ...item, filedInBatch }) ? { ...item, ...(item.probe ? {} : { expiresAt: new Date(store.now() + days * 86400000).toISOString() }), touchedAt: at } : item));
    const { name, goal, ids, changes } = batch; // the closed plan is kept; `at`: the notes older than it are due (#917)
    return { list: { ...rest, lastBatch: { name, goal, ids, at: batch.at, ...(changes ? { changes } : {}) }, items } };
  });
  if (done.error) { err(done.error); return 1; }
  out(`Batch ${list.batch.name} done: ${shown} idea${shown === 1 ? "" : "s"} filed during it start${shown === 1 ? "s" : ""} the ${days} days now`);
  try { // the batch is saved: reading the tracks never fails the command
    const tracks = require("./tracks"), plan = tracks.readPlan(store.dir);
    if (plan.unreadable) out("plan.json does not parse: done tracks not read");
    else { const current = store.read(), facts = tracks.localFacts(store); tracks.doneLines(plan, current, facts).forEach((line) => out(line)); }
  } catch { out("done tracks not read"); }
  require("./cleanup").atBatchDone(store.root, out); // the sweep: value 4 of docs/specs/own-cleanup.md; never fails Batch done
  try { const triage = require("./triage-pass").batchLine(store); if (triage) out(triage); } catch (error) { out(`triage not read: ${error.message}`); } // the batch is saved: a line never fails it
  try { Promise.resolve(require("../lanes/why").startBatch(store.root)).catch(() => undefined); } catch { return 0; /* diagnostics never fail Batch done */ }
  return 0;
}

function run(rest, { store, out, err, local, env, caller }) {
  const fail = (line) => { err(line); return 1; };
  const [sub, name] = rest;
  if (sub === "line") { const line = require("./orchestrate").batchLine(store.read()); if (line) out(line); return 0; }
  if (sub === "show") { const saved = store.read().batch; out(saved ? `Batch ${saved.name}${saved.goal ? `: ${saved.goal}` : ""} (${hashes(saved.ids)})` : "No batch"); return 0; }
  if (!CHANGING.includes(sub) || (sub === "set" && !name)) return fail(USAGE);
  if (env?.TRICKSTER_AGENT || caller?.()) return fail(`batch ${sub}: only the main conversation changes the plan (agent: report the list; main conversation: an agent's call is in the last 30 s, run it again after the agent stops)`);
  if (sub === "done" || sub === "clear") return batchDone(store, { out, err, verb: sub });
  const goalAt = rest.indexOf("--goal"), whyAt = rest.indexOf("--why");
  const why = whyAt < 0 ? "" : String(rest[whyAt + 1] ?? "").trim();
  if ((sub === "add" || sub === "remove") && (!why || why.startsWith("--"))) return fail(`batch ${sub} needs --why "<reason>"`);
  const refs = sub === "set" ? rest.slice(2, goalAt < 0 ? undefined : goalAt) : sub === "order" ? rest.slice(1) : [name];
  if (!refs.length || refs[0] === undefined) return fail(USAGE);
  const ids = [];
  for (const ref of refs) {
    const parsed = local(ref);
    if (parsed.error) return fail(parsed.error);
    ids.push(Number(parsed.id));
  }
  const now = store.now();
  const done = store.change((list) => (sub === "set" ? openPlan(list, { name, goal: goalAt < 0 ? null : rest[goalAt + 1], ids }, { now, size: sizeOf(store) })
    : sub === "add" ? add(list, ids[0], why, { now, size: sizeOf(store) }) : sub === "remove" ? remove(list, ids[0], why, { now }) : order(list, ids)));
  if (done.error) return fail(done.error);
  if (done.warning) out(done.warning);
  if (sub === "add") out(`Added #${ids[0]} to the open batch`);
  else if (sub === "remove") out(`Took #${ids[0]} out of the open batch`);
  else if (sub === "order") out(`Batch order: ${hashes(ids)}`);
  else {
    out(`Batch ${name}: ${hashes(ids)}`);
    try { // the batch is saved: filing never fails it (#981)
      const filed = require("./plan-computed").fileBatch(store, ids);
      if (filed.said) out(filed.said);
      if (filed.error) out(`Batch stories not filed in a track: ${filed.error}`);
      if (filed.unfiled.length) {
        out(`${hashes(filed.unfiled)} in no track (no room for track General): listed last`);
        store.change((list) => ({ list: { ...list, batch: { ...list.batch, unfiled: filed.unfiled } } }));
      }
    } catch (error) { out(`Batch stories not filed in a track: ${error.message}`); }
  }
  return 0;
}

module.exports = { blocker, planned, featuresOf, counted, openPlan, recordJoins, run };
