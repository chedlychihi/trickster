// #713: one locked story/plan write, using the existing exits and track verbs; the last round's selective undo journal.
const fs = require("node:fs");
const path = require("node:path");
const { writeJson } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const S = require("./stories");
const M = require("./management");
const T = require("./tracks");
const Inbox = require("./inbox");
const P = require("./triage-proofs");
const { resolve } = require("./resolve");
const { readFacts } = require("./facts");
const { applyFacts } = require("./sync");
const { recordJoins } = require("./batch");

const fileOf = (store) => path.join(store.dir, "triage-pass.json");
const load = (store) => {
  const saved = readState(fileOf(store), { version: 1 });
  if (saved.version !== 1) throw new Error("triage state needs a newer trickster");
  return saved;
};
const save = (store, state) => writeJson(fileOf(store), state);
function planOf(store) {
  const plan = T.readPlan(store.dir);
  if (plan.unreadable || plan.version > 1) throw new Error("plan.json is unreadable or newer: fix it before story triage pack");
  return plan;
}
/** plan.json is written inside the list change, before the list is saved: a refused or throwing list write puts it back as it was */
function keepPlan(store, run) {
  const file = path.join(store.dir, "plan.json");
  const before = fs.existsSync(file) ? fs.readFileSync(file) : null;
  const back = () => (before ? fs.writeFileSync(file, before) : fs.rmSync(file, { force: true }));
  let done;
  try { done = run((fn) => store.change(fn)); } catch (error) { back(); throw error; }
  if (done?.error) back();
  return done;
}
const snapshot = (item, plan) => ({ before: P.plain(item), homes: P.homes(plan, item.id) });

function home(list, plan, entry, options) {
  if (entry.track === undefined) return { ...S.setStory(list, entry.id, { parent: entry.parent }, options), plan };
  const moved = T.VERBS.move({ words: [String(entry.id), entry.track] }, plan, list);
  if (moved.error) return moved;
  const noted = S.withItem(list, entry.id, (item) => M.logEntry(item, "note", `Moved to track ${entry.track}`, options), options);
  return { ...noted, plan: moved.plan };
}

/** No alternative accept: Inbox.triage owns it, including #855's criteria and its step transfer. */
function exit(list, entry, options) {
  const item = list.items.find((one) => one.id === entry.id);
  if (entry.exit === "keep") return { list };
  if (entry.exit === "accept" || entry.exit === "step") {
    if (item.stage === "inbox") return Inbox.triage(list, entry.id, "accept", { ...entry, ...(entry.exit === "step" ? { story: entry.story } : {}) }, options);
    if (entry.exit === "accept") return { error: "accept needs an Inbox story" };
    const stepped = S.stepStory(list, entry.story, { add: item.details || item.title, type: "task", serves: entry.serves || 1 }, options);
    return stepped.error ? stepped : resolve(stepped.list, entry.id, "moved", { to: entry.story }, options);
  }
  if (entry.exit === "duplicate") return item.stage === "inbox" ? Inbox.triage(list, entry.id, "duplicate", { to: entry.to }, options)
    : resolve(list, entry.id, "duplicate", { to: entry.to }, options);
  const reason = `${entry.proof}: ${entry.evidence}`.slice(0, 200);
  if (entry.proof === "built") return resolve(list, entry.id, "done", { noPr: true, reason }, options);
  return item.stage === "inbox" ? Inbox.triage(list, entry.id, "decline", { reason }, options) : resolve(list, entry.id, "wont-do", { reason }, options);
}

/** expected is the pack/check's per-story fingerprint, compared against the locked list before any writes. */
function write(store, entries, expected, proofs) {
  const LN = require("./list-notes");
  const now = store.now(), options = { by: "you", now, config: store.config, kinds: store.kinds, clone: store.clone() };
  const known = readFacts(store.factsFile).facts;
  const applied = [], dropped = [], journal = {};
  let finalPlan;
  const done = keepPlan(store, (change) => change((list) => {
    const initial = planOf(store);
    let running = list, plan = initial;
    const events = [];
    const original = new Map(list.items.map((item) => [item.id, P.stamp(item, initial)]));
    for (const proposed of entries) {
      const { id } = proposed;
      if (proposed.notes) { // a punch list's group: the story is made and the notes close, or the outdated ones close (list-notes.js)
        const proved = LN.prove(proposed, running.items.find((one) => one.id === id), proofs.tracked);
        if (!proved || proved.unconfirmed) { dropped.push(`#${id} notes ${proposed.notes.join(", ")}: ${proved ? "keep (proof not confirmed)" : "changed since the pass"}`); continue; }
        const done = LN.apply(running, proposed, { now, kinds: store.kinds, config: store.config });
        if (done.error) { dropped.push(`#${id} notes: ${done.error}`); continue; }
        running = done.list;
        journal[`notes:${id}:${proposed.notes[0]}`] = { list: id, notes: proposed.notes, by: done.made ? `taken by #${done.made}` : "outdated", made: done.made };
        applied.push(`#${id}: ${proposed.label || proposed.exit}${done.made ? ` (#${done.made})` : ""}`);
        continue;
      }
      if (!original.has(id) || original.get(id) !== expected[id]) { dropped.push(`#${id}: changed since the pass`); continue; }
      const item = running.items.find((one) => one.id === id);
      const entry = P.prove(proposed, item, running, proofs);
      if (entry.unconfirmed) { dropped.push(`#${id}: keep (proof not confirmed)`); continue; }
      let next = entry.exit === "home" ? home(running, plan, entry, options) : exit(running, entry, { ...options, facts: known });
      if (next.error) { dropped.push(`#${id}: ${next.error}`); continue; }
      const facts = next.facts || [];
      next.list = facts.length ? applyFacts(next.list, [...known, ...events, ...facts], { now, clone: options.clone }).list : next.list;
      const joined = recordJoins(running, next.list, { why: entry.reason || entry.evidence, now });
      if (joined.error) { dropped.push(`#${id}: ${joined.error}`); continue; }
      events.push(...facts);
      running = joined.list;
      plan = next.plan || plan;
      if (entry.exit === "accept" && entry.track !== undefined) {
        // Same move and failure behavior as #855: a failed track fill does not undo the accepted story.
        const placed = home(running, plan, { id, track: entry.track }, options);
        if (placed.error) dropped.push(`#${id} in no track (${entry.track}): ${placed.error}`);
        else { running = placed.list; plan = placed.plan; }
      }
      applied.push(`#${id}: ${entry.label || (entry.exit === "home" ? `home ${entry.track !== undefined ? `in ${entry.track}` : `under #${entry.parent}`}` : entry.exit)}`);
    }
    finalPlan = plan;
    for (const item of list.items.filter((one) => !LN.isPunch(one))) {
      const after = running.items.find((one) => one.id === item.id);
      if (P.stamp(item, initial) !== P.stamp(after, plan)) journal[item.id] = snapshot(item, initial);
    }
    if (!Object.keys(journal).length) return { status: 200 };
    if (P.hash(initial) !== P.hash(plan)) writeJson(path.join(store.dir, "plan.json"), plan);
    return { status: 200, list: running, facts: events };
  }));
  if (done.error) return done;
  // store.change returns the final, bare list after replay: snapshot that exact result, without another unlocked read.
  for (const [id, entry] of Object.entries(journal)) entry.after = P.stamp(done.list.items.find((one) => one.id === (entry.made ?? Number(id))), done.placementPlan || finalPlan); // the filing's track is part of the undo stamp
  return { applied, dropped, journal };
}

function undo(store, journal) {
  const skipped = [], restored = [];
  const done = keepPlan(store, (change) => change((list) => {
    let plan = planOf(store);
    const before = plan, now = new Date(store.now()).toISOString();
    const current = new Map(list.items.map((item) => [item.id, item]));
    const replacements = new Map(), groups = [];
    for (const [id, entry] of Object.entries(journal)) {
      if (entry.notes) { groups.push(entry); continue; } // a punch list's group: its made story leaves, its notes reopen (after the stories)
      const item = current.get(Number(id));
      if (P.stamp(item, before) !== entry.after || entry.homes.some((one) => !plan.tracks.some((track) => track.id === one.track && !track.retiredAt))) {
        skipped.push(`#${id}: changed since apply`); continue;
      }
      replacements.set(Number(id), { ...entry.before, factsSeen: item.factsSeen, updatedAt: now, touchedAt: now });
      plan = { ...plan, tracks: plan.tracks.map((track) => {
        const stories = track.stories.filter((one) => one !== Number(id)), old = entry.homes.find((one) => one.track === track.id);
        if (old) stories.splice(Math.min(old.at, stories.length), 0, Number(id));
        return { ...track, stories };
      }) };
      restored.push(`#${id}`);
    }
    if (!restored.length && !groups.length) return { status: 200 };
    if (P.hash(plan) !== P.hash(before)) writeJson(path.join(store.dir, "plan.json"), plan);
    let result = { ...list, items: list.items.map((item) => replacements.get(item.id) || item) };
    for (const entry of groups) {
      const back = require("./list-notes").undo(result, entry, (one) => P.stamp(one, before), store.now());
      if (back.skipped) skipped.push(back.skipped); else { result = back.list; restored.push(back.restored); }
    }
    return { status: 200, restoring: true, list: result };
  }));
  return done.error ? done : { skipped, restored };
}

/** Homes check set that no apply took over: the round ended (--none, a new pack, undo), so the one undo takes them back */
function settle(state) {
  if (Object.keys(state.pendingHomes || {}).length) state.lastApply = state.pendingHomes;
  state.pendingHomes = {};
  return state;
}
/** two journals of one story: the first before, the last after */
const joined = (older, newer) => Object.fromEntries(Object.entries(newer).map(([id, entry]) => [id, older[id] ? { ...older[id], after: entry.after } : entry]));

function pack(store, previous, list, plan, items, remaining, cwd = store.root) {
  const LN = require("./list-notes"), due = LN.dueNotes(list);
  const dir = path.join(store.dir, "triage");
  fs.mkdirSync(dir, { recursive: true });
  let at = store.now(), file;
  do { file = path.join(dir, `${new Date(at++).toISOString().replace(/[:.]/g, "-")}.txt`); } while (fs.existsSync(file));
  fs.writeFileSync(file, P.packText(items, list, plan, remaining, LN.packLines(due, due.length ? P.trackedOf(cwd) : [])), { flag: "wx" });
  const state = { version: 1, file, packed: [...items.map((item) => ({ id: item.id, stamp: P.stamp(item, plan) })), ...LN.packed(due)], lastApply: settle(previous).lastApply };
  save(store, state);
  const files = fs.readdirSync(dir).filter((name) => /^\d{4}-.*\.txt$/.test(name)).sort();
  for (const name of files.slice(0, -5)) fs.rmSync(path.join(dir, name));
  return file;
}

module.exports = { fileOf, load, save, planOf, write, undo, pack, settle, joined };
