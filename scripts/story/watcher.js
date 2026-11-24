// The watcher (spec Flow 5: two-clone sync from merged PRs): reads the merged and closed PRs on GitHub (gh's own
// login) and records each merge or close as a fact once, in this clone's facts log: a PR for this clone's story by its
// ref (a-7 in its branch or title) or its link moves that story; a merged PR for a story this clone lacks is recorded
// as a foreign story (title, PR, branch). <state>/sync.json keeps the last sync: a clone offline for a week asks GitHub
// from a day before it and catches up once (the facts already recorded are never recorded again).
//   trickster story watch           every 60 s until stopped (one per clone: <state>/watcher.pid)
//   trickster story watch --once    one tick
// Tests: test/journeys/two-clones.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");
const { ghJson } = require("../lib/gh");
const { refIn, refOf, titleWithoutRef } = require("./clone");
const Facts = require("./facts");

const TICK_MS = 60000;
const DAY = 86400000;
const LIMIT = 200;
const FIELDS = "number,state,title,headRefName,baseRefName,mergedAt,mergeCommit";

/** The closed and merged PRs since the last sync (a day's margin for clocks and time zones); none known: the last 200 */
function closedPrs({ lastSync, env, cwd }) {
  const last = Date.parse(lastSync); // an unreadable last sync (a hand edit): as if none
  const since = Number.isFinite(last) ? new Date(last - DAY).toISOString().slice(0, 10) : null;
  return ghJson(["pr", "list", "--state", "closed", "--limit", String(LIMIT), "--json", FIELDS, ...(since ? ["--search", `closed:>=${since}`] : [])], { env, cwd }) || [];
}

/**
 * Pure: the facts and foreign stories the PRs add → { facts: [{ story, kind, by, data }], foreign: [...] }. A merge
 * matches this clone's story by its ref, else by its link (number or branch); a close only by the story's own PR.
 */
function factsOf(list, prs, known, clone) {
  const seen = new Set(known.filter((fact) => ["merged", "closed"].includes(fact.kind)).map((fact) => `${fact.story}:${fact.kind}:${fact.data?.pr}`));
  const facts = [];
  const foreign = [];
  for (const pr of prs.filter((one) => ["MERGED", "CLOSED"].includes(one.state))) {
    const kind = pr.state === "MERGED" ? "merged" : "closed";
    const ref = refIn({ title: pr.title, branch: pr.headRefName });
    const linked = list.items.find((item) => item.link?.pr === pr.number || (kind === "merged" && pr.headRefName && item.link?.branch === pr.headRefName));
    // A lettered ref is this clone's only when the letters match: a clone with no letter yet owns none (b-1 is never #1)
    const own = ref && ref.clone === clone ? list.items.find((item) => item.id === ref.id) : linked;
    const story = own ? refOf(own.id, clone) : ref && ref.clone !== clone && kind === "merged" ? `${ref.clone}-${ref.id}` : null;
    if (!story || (kind === "closed" && own?.link?.pr !== pr.number)) continue;
    // The foreign story is kept even when its fact was seen before (a tick whose save was refused tries again)
    if (!own && !(list.foreign || []).some((one) => one.ref === story) && !foreign.some((one) => one.ref === story)) foreign.push({ ref: story, title: titleWithoutRef(pr.title), pr: pr.number, branch: pr.headRefName || null, mergedAt: pr.mergedAt || null });
    if (seen.has(`${story}:${kind}:${pr.number}`)) continue;
    seen.add(`${story}:${kind}:${pr.number}`);
    const data = kind === "merged" ? { pr: pr.number, base: pr.baseRefName || null, sha: pr.mergeCommit?.oid || null, at: pr.mergedAt || null, title: pr.title, branch: pr.headRefName || null } : { pr: pr.number };
    facts.push({ story, kind, by: "watcher", data, own: Boolean(own) });
  }
  return { facts, foreign };
}

/** One tick: GitHub's PRs → facts (each once), the foreign stories kept, then one reconcile; GitHub unread: an error, nothing written */
function tick(store, { env = process.env, cwd } = {}) {
  const syncFile = path.join(store.dir, "sync.json");
  const sync = readJson(syncFile, {});
  const startedAt = new Date(store.now()).toISOString();
  let prs;
  try { prs = closedPrs({ lastSync: sync.lastSync, env, cwd }); } catch (error) { return { status: 502, error: `GitHub not read: ${error.message}` }; }
  const found = factsOf(store.read(), Array.isArray(prs) ? prs : [], Facts.readFacts(store.factsFile).facts, store.clone());
  for (const { own, ...fact } of found.facts) {
    const recorded = store.record(fact, { foreign: !own, reconcile: false });
    if (recorded.error) return { status: recorded.status, error: `PR #${fact.data.pr} not recorded: ${recorded.error}` };
  }
  if (found.foreign.length) {
    const kept = store.change((list) => {
      const refs = new Set(list.foreign.map((one) => one.ref));
      return { status: 200, list: { ...list, foreign: [...list.foreign, ...found.foreign.filter((one) => !refs.has(one.ref))] } };
    });
    if (kept.error) return { status: kept.status, error: `The other clone's stories not saved: ${kept.error}` };
  }
  const done = store.reconcile();
  if (done.error) return { status: done.status, error: `Stories not reconciled: ${done.error}` };
  // A full page may leave older PRs unread: the last sync stays, so the next tick asks from the same day again
  const full = Array.isArray(prs) && prs.length >= LIMIT;
  if (!full) writeJson(syncFile, { ...sync, lastSync: startedAt });
  return { status: 200, recorded: found.facts.length, foreign: found.foreign.length, refusals: done.refusals || [],
    ...(full ? { warning: `GitHub gave ${LIMIT} PRs, its page's limit: older ones may be unread, the last sync is kept` } : {}) };
}

/** The pid file claimed: true when this process runs the watcher, false when another live one does */
function claim(pidFile, pid = process.pid) {
  fs.mkdirSync(path.dirname(pidFile), { recursive: true });
  const take = () => { try { fs.writeFileSync(pidFile, `${pid}\n`, { flag: "wx" }); return true; } catch (error) { if (error.code === "EEXIST") return false; throw error; } };
  if (take()) return true;
  const known = Number(String(fs.readFileSync(pidFile, "utf8")).trim()) || null;
  if (known === pid) return true;
  if (known && pidAlive(known)) return false;
  // shortcut: two starts finding the same dead pid at once can both unlink and one of them wins the "wx"; fine for one clone
  fs.rmSync(pidFile, { force: true });
  return take();
}

/** `story watch`: one tick (--once), or every 60 s while this process lives */
function watch(store, { once = false, env = process.env, out = console.log, err = console.error } = {}) {
  const report = (done) => {
    if (done.error) err(done.error);
    if (done.warning) err(done.warning);
    if (!done.error) out(`Watcher: ${done.recorded} fact${done.recorded === 1 ? "" : "s"} recorded, ${done.foreign} from the other clone${done.refusals.length ? `; refused: ${done.refusals.join("; ")}` : ""}`);
    return done.error ? 1 : 0;
  };
  if (once) return report(tick(store, { env }));
  const pidFile = path.join(store.dir, "watcher.pid");
  if (!claim(pidFile)) { out("The watcher already runs in this clone"); return 0; }
  process.on("exit", () => { try { if (String(fs.readFileSync(pidFile, "utf8")).trim() === String(process.pid)) fs.rmSync(pidFile); } catch { /* gone already */ } });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
  const run = () => { try { report(tick(store, { env })); } catch (error) { err(`watcher tick failed: ${error.message}`); } };
  run();
  setInterval(run, TICK_MS);
  return new Promise(() => {}); // runs until stopped
}

module.exports = { TICK_MS, factsOf, tick, claim, watch, closedPrs };
