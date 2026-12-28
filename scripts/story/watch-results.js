// Ships and runs a session waits for (#1256 value 4), for `trickster agents --watch` (agents-cli.js) and its Stop ask
// (hooks/watch-ask.js). <state>/runs-seen.json keeps the last GitHub answer of each story
// (stories.<id> = { pr, head, state: open|red|green|none, failing: [check names], reran, at }), what a watch already told a
// session (told: results and reasons; called: call lines) and what Stop already asked for (asked, asked-question). Only the watch and doctor read GitHub. Test:
// test/story/watch-result.test.js.
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { shipsOf, snapshotOf, containsIn, firstOf, factsBy, tipOf } = require("./open-steps");
const { remoteBase } = require("../lib/branches");

const FILE = "runs-seen.json";
const read = (dir) => readJson(path.join(dir, FILE), {}, { warn: () => {} });
function edit(dir, change) {
  const file = path.join(dir, FILE);
  return withLock(file, () => { const data = read(dir); const result = change(data); writeJson(file, data); return result; });
}
const save = (dir, id, answer) => edit(dir, (data) => { (data.stories ||= {})[id] = answer; });
/** `keys` not yet in data[list][session], stored there now */
const fresh = (dir, list, session, keys) => edit(dir, (data) => {
  const had = (data[list] ||= {})[session || "-"] || [];
  const added = keys.filter((key) => !had.includes(key));
  data[list][session || "-"] = [...had, ...added].slice(-200);
  return added;
});

/** `keys` not yet in data[list][session]; nothing stored */
const unseen = (dir, list, session, keys) => keys.filter((key) => !(read(dir)[list]?.[session || "-"] || []).includes(key));

/** #1375: what was told and is not in `now` any more is forgotten: true again, it is news again */
function prune(dir, list, session, now) {
  const gone = (one) => !now.includes(one), key = session || "-";
  if (read(dir)[list]?.[key]?.some(gone)) edit(dir, (data) => { data[list][key] = data[list][key].filter((one) => !gone(one)); });
}

const forget = (dir, list, session) => edit(dir, (data) => { delete data[list]?.[session || "-"]; });
/** A run with no green answer: a red one, or none, can be run again at the same head and is read while the story is open */
const unsettled = (one) => one.kind === "run" || (one.kind === "ran" && one.state !== "green");

// a watch that runs: a file with its pid, so Stop does not ask for a second one
const markerOf = (dir, session) => path.join(dir, `watch-${/^[\w-]+$/.test(session || "") ? session : "all"}.json`);
const STALE_MS = 10 * 60000;
const ownerOf = (file) => readJson(file, {}, { warn: () => {} }).pid;
/** #1375, the one judge of a marker: its process runs and wrote it within STALE_MS (else the pid is another process's by now) */
function alive(file) {
  const pid = ownerOf(file), written = require("node:fs").statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  return Boolean(pid) && Date.now() - written < STALE_MS && require("../lib/parent-watch").pidAlive(pid); // pid 0 reads as alive
}
// one watch a session: false while another live one holds the marker
function mark(file) {
  if (ownerOf(file) !== process.pid && alive(file)) return false;
  writeJson(file, { pid: process.pid });
  return true;
}
const unmark = (file) => { if (ownerOf(file) === process.pid) require("node:fs").rmSync(file, { force: true }); };
const watched = (dir, session) => [session, null].some((one) => alive(markerOf(dir, one)));
/** A killed watch never ended: its marker goes and what Stop asked for is forgotten, as a watch's end does. Only with no watch alive */
function bury(dir, session) {
  const dead = [session, null].map((one) => markerOf(dir, one)).filter((file) => require("node:fs").existsSync(file));
  if (!dead.length) return;
  for (const file of dead) require("node:fs").rmSync(file, { force: true });
  forget(dir, "asked", session);
}

// #1390: a commit's history never changes, so a watch asks git once a head; a failed log is asked again
const histories = new Map();
/** #1382: `head` and, below the "Version x" commits on it (the merge's own: only the number), the commit they were put on */
function sameWork(root, head) {
  const key = `${root}\n${head}`;
  if (histories.has(key)) return histories.get(key);
  const log = require("node:child_process").spawnSync("git", ["log", "--first-parent", "-5", "--format=%H %s", head], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 10000 });
  const rows = String(log.stdout || "").split("\n").filter(Boolean);
  const below = rows.findIndex((row) => !/^\S+ Version \d+\.\S+$/.test(row));
  const works = [head, ...rows.slice(0, below + 1).map((row) => row.split(" ")[0])];
  if (rows.length) histories.set(key, works);
  return works;
}

/** #1382: who has said `head` already → { merged, built, running (a reviewer at work on it), judged: [roles], approved: `head` itself } */
function saidOf(store, item, facts, head, pr, once = {}) {
  const { same, runningOn } = require("./steps-start"), works = sameWork(store.root, head);
  const on = (sha) => works.some((one) => same(one, sha));
  const names = require("../lib/own-agents").reviewersOf(store.config);
  const busy = runningOn(store, item.id, once).map((one) => one.role).filter((role) => names.includes(role));
  const verdicts = require("./steps-ship").sinceBuilt(item, facts).filter((one) => one.kind === "verdict" && on(one.data?.sha));
  return {
    merged: require("./steps-merge").mergedHere(store, pr, once),
    built: facts.some((one) => one.kind === "built" && on(one.data?.commit)),
    running: facts.some((one) => one.kind === "agent-started" && busy.includes(one.data?.role) && on(one.data.head)),
    judged: verdicts.filter((one) => one.data.verdict !== "BLOCKED").map((one) => one.data.role),
    approved: verdicts.some((one) => one.data.verdict === "APPROVED" && same(one.data.sha, head)),
  };
}

/** #1382: a green run nobody needs to hear. Approved at this very head with autoMerge off: the merge is still yours, so it is told */
function heard(store, item, facts, head, pr, once) {
  const said = saidOf(store, item, facts, head, pr, once);
  if (said.merged || said.running) return true;
  if (said.approved) return (once.autoMerge ??= require("../lib/switches").get(store.root, "autoMerge").value) === "on";
  return said.built || said.judged.length > 0;
}

/** #1385: a builder or ci-fixer of the story really at work: a dead or silent one stays listed for hours and hides nothing */
function workedOn(store, id, once) {
  const pulse = require("./agent-pulse"), now = Number(process.env.TRICKSTER_HOOK_NOW) || store.now();
  const { runningOn, profileIn } = require("./steps-start"), rows = once.pulse ??= pulse.rowsOf(store.dir, now);
  return runningOn(store, id, once).some((one) => ["builder", "ci-fixer"].includes(one.role) && !one.cloud && pulse.listed(one, rows, now) && pulse.quietFor(one, now) < (profileIn(store, once).quietMinutes || 10));
}

/** What is open for `session` (its story: the last agent started on it; no session: all) → [{ id, title, pr, kind, key, ... }]:
 * kind "ship" (in the queue), "due" (waits for its ship), "held" (never shipped by itself), "run" (shipped, its GitHub run has no answer yet), "red" (the last ship at the head stopped),
 * "shipped" (green, nothing on GitHub to wait for), "ran" (the run ended) */
function openOf(store, session) {
  const { root, config } = store;
  const trust = require("../lib/main-checkout").trustDir(root);
  const queue = (readJson(path.join(trust, "ship-queue.json"), { items: [] }, { warn: () => {} }).items || []).filter((one) => require("../lib/parent-watch").pidAlive(one.pid));
  const runs = require("../lib/runs").read(path.join(store.dir, "runs.jsonl"));
  const seen = read(store.dir).stories || {};
  const list = store.read(), clone = store.clone(), contains = containsIn(root);
  const byId = factsBy(list, clone), tip = tipOf(root, contains);
  const base = require("./steps-merge").openBase(store, session);
  const once = {}; // #1390: what answers the same for every story (the profile is a git call), read at first need
  const { profileIn } = require("./steps-start");
  return [...(base ? [base] : []), ...list.items.flatMap((item) => {
    if (item.stage === "done") return [];
    const facts = byId.get(item.id) || [];
    if (session && facts.findLast((fact) => fact.kind === "agent-started")?.data?.session !== session) return [];
    const snap = snapshotOf(item, facts, runs, { now: store.now(), retentionDays: config.state.retentionDays, contains, tip, base: remoteBase(config.branches.base) });
    if (!snap) return [];
    const built = facts.findLast((fact) => fact.kind === "built");
    const branch = built?.data?.branch || item.link?.branch;
    const one = { id: item.id, title: item.title, pr: snap.pr };
    const waiting = () => { // a head with no ship row and none queued: counted, so the watch asks again for one that died
      const Steps = require("./steps-ship"), due = Steps.triggerOf(store, item, facts);
      if (!due || profileIn(store, once).builders === 0 /* 0 builders: no ship starts */ || shipsOf(item.id, due.fact, due.branch, due.head, runs, contains).done) return [];
      if (due.concerns) return [{ ...one, kind: "held", key: `held:${item.id}:${due.head}` }]; // never shipped by itself: no watch waits for it
      return Steps.startsAt(item, due.head) >= 2 ? [{ ...one, kind: "red", key: `red:${item.id}:gave-up:${due.head}`, reason: "the ship died twice" }] : [{ ...one, kind: "due", key: `due:${item.id}:${due.head}` }];
    };
    const queued = branch && queue.find((entry) => entry.branch === branch);
    if (queued) return [{ ...one, kind: "ship", key: `ship:${queued.id}` }];
    if (!built || !snap.ship) return waiting();
    const last = shipsOf(item.id, firstOf(facts, built), branch, snap.built.head, runs, contains).last;
    if (snap.ship.head !== snap.built.head) return waiting();
    if (last.status !== "green") return [{ ...one, kind: "red", key: `red:${item.id}:${last.at}`, reason: last.reason }];
    if (config.prGate.ci !== "github" || !snap.pr) return [{ ...one, kind: "shipped", key: `shipped:${item.id}:${last.at}` }];
    const answer = seen[item.id];
    const ended = answer?.head === snap.head && answer.state !== "open";
    const green = ended && answer.state === "green";
    // #1385: its builder or ci-fixer waits for this run; the key changes at its end, so a green with no report is told
    const worked = green && workedOn(store, item.id, once);
    const said = worked || (green && !answer.reran && heard(store, item, facts, snap.head, snap.pr, once));
    // #1382: while the merge it asked for runs the watch waits; the key changes at its end, so a refusal's call is printed
    const merging = said && require("./steps-merge").running(store, item.id, snap.head, once);
    return [{ ...one, said, merging, worked, kind: ended ? "ran" : "run", head: snap.head, moved: snap.head !== snap.built.head, shippedAt: last.at, state: ended ? answer.state : "open", key: `run:${item.id}:${snap.head}:${ended ? answer.state : "open"}${merging ? ":merging" : ""}${worked ? ":worked" : ""}` }];
  })];
}

/** #1273 value 12: the open questions `session` waits for: it asked them, else it started the story's last agent */
function questionsOf(store, session) {
  if (!session) return [];
  const list = store.read(), byId = factsBy(list, store.clone()), { isRoundCap } = require("./steps");
  return list.items.filter((item) => item.stage !== "done").flatMap((item) => {
    const last = () => (byId.get(item.id) || []).findLast((fact) => fact.kind === "agent-started" && fact.data?.session)?.data.session;
    return (item.steps || []).filter((step) => step.type === "question" && !step.done && !step.resolution && (step.session || last()) === session)
      // #1375: `once`: only the user ends this wait (a hold with no end of its own, a round-cap question): no watch can answer it
      .map((step) => ({ title: item.title, key: `question:${item.id}:${step.id}`, once: Boolean(item.hold && !item.hold.until && !item.after?.length) || isRoundCap(step) }));
  });
}

/** The queued lines no one else will print, taken by a starting session: its own, and those of a session with no watch and no agent */
function unheard(dir, session, now) {
  const lib = require("../hooks/agents-status-lib");
  const agents = [].concat(readJson(path.join(dir, "agents-active.json"), [], { warn: () => {} }));
  const busy = (owner) => watched(dir, owner) || agents.some((one) => one?.session_id === owner && now - Date.parse(one.since) < 12 * 3600000);
  return require("node:fs").readdirSync(dir).flatMap((name) => {
    const owner = /^untold-facts-([\w-]+)\.jsonl$/.exec(name)?.[1];
    return owner && (owner === session || !busy(owner)) ? lib.take(path.join(dir, name), true) : [];
  });
}

/** GitHub's answer for an open run, saved → its state; null: not read, nothing guessed */
function readRun(store, one, quietMinutes) {
  const root = store.root;
  const repo = require("../ship/context").originRepo(root);
  if (!repo) return null;
  const { readChecks, clean } = require("../ship/pr-checks");
  const result = readChecks({ root }, repo, one.pr, { timeout: 30000 });
  if (result.error) return null;
  const required = store.config.prGate.requiredChecks || [];
  // no required check ended yet: a failed check is red already (a lane job before its result job)
  const named = result.checks.filter((check) => required.includes(check.name));
  const checks = required.length && (named.some((check) => check.bucket !== "pending") || !result.checks.some((check) => check.bucket === "fail")) ? named : result.checks;
  const failing = checks.filter((check) => check.bucket === "fail").map((check) => clean(check.name).slice(0, 200));
  // #1375: a head that moved after the ship has had no time for a run: counted from when it was first read, not from the ship
  const seen = read(store.dir).stories?.[one.id];
  const since = new Date(seen?.head === one.head && seen.since ? seen.since : one.moved ? store.now() : one.shippedAt).toISOString();
  const reran = seen?.head === one.head && (["red", "none"].includes(seen.state) || seen.reran); // #1382: a red or "no run comes" told before: its green is news
  let state = "open";
  if (failing.length) state = "red";
  else if (checks.some((check) => check.cancelled)) state = "none";
  else if (checks.length && !checks.some((check) => check.bucket === "pending") && required.every((name) => checks.some((check) => check.name === name))) state = "green";
  else if (!checks.length && store.now() - Date.parse(since) > (quietMinutes || 10) * 60000) state = "none";
  if (state === "green") require("../ship/opens-green").onGreen(store, repo, one);
  save(store.dir, one.id, { pr: one.pr, head: one.head, since, state, failing, ...(reran && { reran }), at: new Date(store.now()).toISOString() });
  return state;
}

/** Why each story that waits for its ship is not shipped now → [{ id, line }]; a working agent's end asks again */
const reasonsOf = (store, open) => open.filter((one) => one.kind === "due" || one.kind === "held").flatMap((one) => {
  const why = require("../ship/auto-ship").whyNot(store.root, store, one.id);
  if (!why || why.includes("still working")) return [];
  return [{ id: one.id, line: `"${require("./text").oneLine(one.title)}" (#${one.id}): main conversation: ${why.replace("auto-ship: ", "")}` }];
});

/** One line of a result */
function lineOf(one) {
  const what = { red: `ship stopped${one.reason ? `: ${one.reason}` : ""}`, shipped: "shipped", ran: one.state === "none" ? "no run comes" : `run ${one.state}` }[one.kind];
  return `"${require("./text").oneLine(one.title)}" (#${one.id}): ${what}${one.pr ? `, PR #${one.pr}` : ""}`;
}

module.exports = { saidOf, prune, unseen, bury, questionsOf, unheard, openOf, readRun, reasonsOf, lineOf, unsettled, forget, fresh, read, save, markerOf, mark, unmark, watched };
