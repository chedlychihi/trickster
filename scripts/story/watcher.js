// The watcher (spec Flow 5: two-clone sync from merged PRs): reads the merged and closed PRs on GitHub (gh's own
// login) and records each merge or close as a fact once, in this clone's facts log: a PR for this clone's story by its
// ref (a-7 in its branch or title) or its link moves that story; a merged PR for a story this clone lacks is recorded
// as a foreign story (title, PR, branch). <state>/sync.json keeps the last sync: a clone offline for a week asks GitHub
// from a day before it and catches up once (the facts already recorded are never recorded again).
//   trickster story watch           every 60 s until stopped (one per clone: <state>/watcher.pid { pid, start }; the
//                                   dashboard started by --ensure runs it as its child)
//   trickster story watch --once    one tick
// Tests: test/unit/two-clones.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, tryMachineLock, pauseAsync } = require("../lib/artifacts");
const { exitWithParent, PARENT_ENV } = require("../lib/parent-watch");
const { processStart, sameStart } = require("../lib/process-start");
const { ghJson } = require("../lib/gh");
const { refIn, refOf, parseRef, titleWithoutRef } = require("./clone");
const Facts = require("./facts");

const TICK_MS = 60000;
const DAY = 86400000;
const LIMIT = 200;
const MAX_PAGES = 20;
const FIELDS = "number,state,title,headRefName,baseRefName,closedAt,mergedAt,mergeCommit";

/** The closed and merged PRs since the last sync (a day's margin for clocks and time zones); none known: the last 200 */
function closedPrs({ lastSync, before, limit = LIMIT, env, cwd, repo }) {
  const last = Date.parse(lastSync); // an unreadable last sync (a hand edit): as if none
  const since = Number.isFinite(last) ? new Date(last - DAY).toISOString().slice(0, 10) : null;
  const search = [since && `closed:>=${since}`, before && `closed:<=${before}`].filter(Boolean).join(" ");
  return ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "closed", "--limit", String(limit), "--json", FIELDS, ...(search ? ["--search", search] : [])], { env, cwd }) || [];
}

function backlogPrs(sync, { startedAt, env, cwd }) {
  const incremental = Number.isFinite(Date.parse(sync.lastSync));
  const saved = incremental && Number.isFinite(Date.parse(sync.backlog?.before)) && Number.isFinite(Date.parse(sync.backlog?.startedAt)) ? sync.backlog : null;
  let before = saved?.before;
  let limit = Number.isInteger(saved?.limit) && saved.limit >= LIMIT ? saved.limit : LIMIT;
  // A resumed walk must leave arrivals since its first tick for the next incremental sync.
  const through = saved?.startedAt || startedAt;
  const prs = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const batch = closedPrs({ lastSync: sync.lastSync, before, limit, env, cwd });
    if (!Array.isArray(batch)) throw new Error("closed PRs are not a list");
    prs.push(...batch);
    if (!incremental || batch.length < limit) return { prs, lastSync: through };
    const oldest = Math.min(...batch.map((pr) => Date.parse(pr.closedAt || pr.mergedAt)));
    if (!Number.isFinite(oldest)) throw new Error("a full page of closed PRs lacks a valid closedAt");
    if (before && oldest > Date.parse(before)) throw new Error("closed PRs are outside the requested date window");
    // Overlap the boundary so closures sharing a timestamp cannot fall between pages.
    limit = before && oldest === Date.parse(before) ? limit + LIMIT : LIMIT;
    before = new Date(oldest).toISOString();
  }
  return { prs, lastSync: sync.lastSync, backlog: { before, limit, startedAt: through },
    warning: `GitHub backlog walk reached ${MAX_PAGES} pages: the last sync is kept; older PRs continue next tick` };
}

/** A main story the old-merge repair leaves alone: it only groups, or has no part its own merge would be the first of */
const bareMain = (list, own) => own.level === "main" && !own.leaf && (require("./mains").theme(own) || !list.items.some((item) => item.parent === own.id));

/**
 * Pure: the facts and foreign stories the PRs add → { facts: [{ story, kind, by, data }], foreign: [...] }. A merge
 * matches a non-Inbox story's own PR and branch first, then its ref or link. Ambiguous open PR links are skipped.
 * An Inbox idea's link is no work (#805). A close only by the story's own PR; linkedOnly repairs old missed merges.
 */
function factsOf(list, prs, known, clone, behindDir, { linkedOnly = false } = {}) {
  const seen = new Set(known.filter((fact) => ["merged", "closed"].includes(fact.kind)).map((fact) => `${/^\d+$/.test(fact.story) ? refOf(Number(fact.story), clone) : fact.story}:${fact.kind}:${fact.data?.pr}`));
  const facts = [];
  const foreign = [];
  for (const pr of prs.filter((one) => ["MERGED", "CLOSED"].includes(one.state))) {
    const kind = pr.state === "MERGED" ? "merged" : "closed";
    const open = list.items.filter((item) => !item.inbox && !item.resolution && item.link?.pr === pr.number);
    if (kind === "merged" && open.length > 1) continue;
    const ref = refIn({ title: pr.title, branch: pr.headRefName });
    const linked = list.items.find((item) => !item.inbox && (item.link?.pr === pr.number || (kind === "merged" && pr.headRefName && item.link?.branch === pr.headRefName)));
    const exact = kind === "merged" && list.items.find((item) => !item.inbox && item.link?.pr === pr.number && pr.headRefName && item.link.branch === pr.headRefName);
    // A lettered ref is this clone's only when the letters match: a clone with no letter yet owns none (b-1 is never #1)
    const own = linkedOnly ? open[0] : exact || (ref && ref.clone === clone ? list.items.find((item) => item.id === ref.id) : linked);
    if (own?.reopenedPr === pr.number) continue;
    if (linkedOnly && (!own || own.link.branch !== pr.headRefName || own.hold || bareMain(list, own) || !Number.isFinite(Date.parse(pr.mergedAt)))) continue;
    const story = own ? refOf(own.id, clone) : ref && ref.clone !== clone && kind === "merged" ? `${ref.clone}-${ref.id}` : null;
    if (!story || (kind === "closed" && own?.link?.pr !== pr.number)) continue;
    // The foreign story is kept even when its fact was seen before (a tick whose save was refused tries again)
    if (!own && !(list.foreign || []).some((one) => one.ref === story) && !foreign.some((one) => one.ref === story)) foreign.push({ ref: story, title: titleWithoutRef(pr.title), pr: pr.number, branch: pr.headRefName || null, mergedAt: pr.mergedAt || null });
    if (seen.has(`${story}:${kind}:${pr.number}`)) continue;
    seen.add(`${story}:${kind}:${pr.number}`);
    const data = kind === "merged" ? { pr: pr.number, base: pr.baseRefName || null, sha: pr.mergeCommit?.oid || null, at: pr.mergedAt || null, title: pr.title, branch: pr.headRefName || null, ...(require("./behind-marks").marked(behindDir, pr.number) ? { behind: true } : {}) } : { pr: pr.number }; // #866
    if (kind === "merged" && behindDir) Object.assign(data, require("../ship/proof").recorded(behindDir, pr.number));
    facts.push({ story, kind, by: "watcher", data, own: Boolean(own) });
  }
  return { facts, foreign };
}

/** Re-read links and known facts, choose owners and append while holding the store lock, also for simultaneous ticks. */
function recordPrs(store, prs, options) {
  const saved = store.change((list) => {
    const found = factsOf(list, prs, Facts.readFacts(store.factsFile).facts, store.clone(), store.dir, options);
    if (!found.facts.length && !found.foreign.length) return { status: 200, found };
    let items = list.items;
    for (const one of found.facts) {
      const { own, ...fact } = one;
      if (own && fact.kind === "merged") items = items.map((item) => item.id === parseRef(fact.story).id
        ? { ...item, storyBranchRule: require("./branch-setting").ruleOf(store, item) } : item);
      const written = Facts.withFiles(store.root, fact, fact.kind === "merged" ? { kind: own ? list.items.find((item) => item.id === parseRef(fact.story).id)?.kind : undefined, own: Facts.readFacts(store.factsFile).facts.filter((all) => all.story === fact.story) } : {});
      one.data = written.data;
      Facts.appendFact(store.factsFile, Facts.stamp(written), store.now());
    }
    const refs = new Set(list.foreign.map((one) => one.ref));
    return { status: 200, found, list: { ...list, items, foreign: [...list.foreign, ...found.foreign.filter((one) => !refs.has(one.ref))] } };
  });
  if (!saved.error) for (const fact of saved.found.facts.filter((one) => one.own && Facts.isWork(one))) {
    require("./first-use").afterMerge(store, parseRef(fact.story).id, fact.story);
  }
  return saved;
}

/** One tick: GitHub's PRs → facts (each once), the foreign stories kept, then one reconcile; GitHub unread: an error, nothing written */
function tick(store, { env = process.env, cwd, pr, repo, caller } = {}) {
  // finished main stories close after the facts are in (story-pipeline R8); a subagent's tick closes nothing
  const upkeep = () => (env.TRICKSTER_AGENT || caller?.() ? [] : require("./upkeep").pass(store));
  if (pr !== undefined) {
    const repaired = require("./watcher-merge").repair(store, pr, { env, cwd, repo, closedPrs, factsOf });
    if (!repaired.error) upkeep();
    return repaired;
  }
  const syncFile = path.join(store.dir, "sync.json");
  const sync = readJson(syncFile, {});
  const startedAt = new Date(store.now()).toISOString();
  let read;
  try { read = backlogPrs(sync, { startedAt, env, cwd }); } catch (error) {
    require("./git-done").merged(store); // #1192: without GitHub, git says what stands on the base
    return { status: 502, error: `GitHub not read: ${error.message}` };
  }
  // facts not applied yet and the one-time repair first: a worked story is out of the Inbox before the link match
  const ready = store.reconcile();
  if (ready.error) return { status: ready.status, error: `Stories not reconciled: ${ready.error}` };
  const saved = recordPrs(store, read.prs);
  if (saved.error) return { status: saved.status, error: `PRs not recorded: ${saved.error}` };
  const found = saved.found;
  const agents = staleAgents(store, sync.agentsSeen);
  for (const item of agents.stale) store.record({ story: String(item.id), kind: "agent-stopped", by: "watcher", via: "watcher", data: { role: item.agent } }, { reconcile: false });
  const cloud = require("./cloud").cloudReturns(store, { cwd }); // docs/specs/cloud-return.md
  const reverted = require("./git-done").reverts(store, read.prs);
  let done = store.reconcile();
  if (done.error) return { status: done.status, error: `Stories not reconciled: ${done.error}` };
  require("./git-done").toTop(store, reverted);
  // the view the stages derive from (stageOf); gh unread: the last view stays and shows its age
  const View = require("./view");
  const seen = View.observe({ root: store.root, items: store.read().items, base: store.config.branches?.base, env, now: store.now() });
  let recovered = 0;
  if (seen) {
    View.writeView(store.dir, seen);
    const prs = Object.entries(seen.prs).filter(([, one]) => one.state === "MERGED")
      .map(([number, one]) => ({ ...one, number: Number(number), headRefName: one.branch }));
    const repaired = recordPrs(store, prs, { linkedOnly: true });
    if (repaired.error) return { status: repaired.status, error: `Merged PRs not recovered: ${repaired.error}` };
    recovered = repaired.found.facts.length;
    if (recovered) done = store.reconcile();
    if (done.error) return { status: done.status, error: `Stories not reconciled: ${done.error}` };
  }
  const next = { ...sync, lastSync: read.lastSync, agentsSeen: agents.seen };
  if (!Object.keys(agents.seen).length) delete next.agentsSeen; // sync.json unchanged when no agent is watched
  if (read.backlog) next.backlog = read.backlog;
  else delete next.backlog;
  writeJson(syncFile, next);
  return { status: 200, upkeep: upkeep(), recorded: found.facts.length + recovered, foreign: found.foreign.length, refusals: done.refusals || [], cloud,
    ...(read.warning ? { warning: read.warning } : {}) };
}

/**
 * The stories whose builder or test-writer has been absent from the running agents (agents-active.json) for over 10
 * minutes (docs/specs/switch-part-b.md Spec values 4), counted from the later of its start and the last pass that saw it
 * running (`seen`: story id → time, kept in sync.json); a missing or unreadable agents file clears nothing, Codex and
 * other roles are never cleared → { stale, seen }
 */
function staleAgents(store, seen = {}) {
  let entries;
  try { entries = JSON.parse(fs.readFileSync(path.join(store.dir, "agents-active.json"), "utf8")); } catch { return { stale: [], seen }; }
  if (!Array.isArray(entries)) return { stale: [], seen };
  const running = new Set(entries.map((one) => `${String(one?.role).replace(/^[\w.-]+:/, "")} ${/^#(\d+)(?!\d)/.exec(String(one?.job ?? ""))?.[1]}`));
  const watched = store.read().items.filter((item) => ["builder", "test-writer"].includes(item.agent) && item.stage !== "done");
  const now = new Date(store.now()).toISOString();
  const next = Object.fromEntries(watched.map((item) => [item.id, running.has(`${item.agent} ${item.id}`) ? now : seen?.[item.id]]).filter(([, at]) => at));
  const stale = watched.filter((item) => !running.has(`${item.agent} ${item.id}`)
    && store.now() - Math.max(Date.parse(item.agentAt) || store.now(), Date.parse(next[item.id]) || 0) > 10 * 60000);
  return { stale, seen: next };
}

/**
 * The pid file claimed ({ pid, start }, tryMachineLock's shape; docs/specs/switch-part-c.md Spec values 1): true when
 * this process runs the watcher, false when another live one does. A plain pid (the old format), a dead pid or a pid
 * whose start differs is stale and taken over; its process is never signalled.
 */
async function claim(pidFile) {
  for (let n = 0; n < 5; n += 1) {
    const got = await tryMachineLock(pidFile, {});
    if (got.release) return true;
    if (got.holder?.pid === process.pid) return true;
    if (!got.again) return false;
  }
  return false;
}

/** Started by a dashboard (TRICKSTER_PARENT_PID): ends when it is gone, its pid dead or its start changed */
function followParent(env, stop) {
  if (!env[PARENT_ENV]) return () => {};
  const parent = exitWithParent({ env, exit: () => stop(1) });
  const ppid = Number(env[PARENT_ENV]);
  const parentStart = env.TRICKSTER_PARENT_START;
  const timer = parentStart ? setInterval(() => processStart(ppid).then((start) => { if (start && !sameStart(start, parentStart)) stop(1); }, () => {}), 30000) : null;
  timer?.unref();
  return () => { clearInterval(parent.timer); clearInterval(timer); };
}

/** `story watch`: one tick (--once), or every 60 s while this process lives */
function watch(store, { once = false, env = process.env, out = console.log, err = console.error, caller } = {}) {
  const report = (done) => {
    if (done.error) err(done.error);
    if (done.warning) err(done.warning);
    if (!done.error) out(`Watcher: ${done.recorded} fact${done.recorded === 1 ? "" : "s"} recorded, ${done.foreign} from the other clone${done.refusals.length ? `; refused: ${done.refusals.join("; ")}` : ""}`);
    for (const line of [...(done.cloud || []), ...(done.upkeep || [])]) out(line);
    return done.error ? 1 : 0;
  };
  // the daily upkeep (daily.js), after the tick and whatever GitHub answered; a subagent's tick runs none
  const upkeep = () => {
    if (env.TRICKSTER_AGENT || caller?.()) return;
    try { require("./daily").daily(store.root).forEach((line) => out(line)); } catch (error) { err(`daily upkeep failed: ${error.message}`); }
  };
  if (once) { const code = report(tick(store, { env, caller })); upkeep(); return code; }
  return (async () => {
    const pidFile = path.join(store.dir, "watcher.pid");
    let timer, finish, stopped = false;
    let unfollow = () => {};
    const ended = new Promise((resolve) => { finish = resolve; });
    const stop = (code) => { stopped = true; clearInterval(timer); unfollow(); process.exitCode = code; finish(code); };
    unfollow = followParent(env, stop);
    // a dashboard's restart: the old watcher ends within a second of its dashboard, so wait for it a little
    let mine = await claim(pidFile);
    for (const end = Date.now() + (env[PARENT_ENV] ? 10000 : 0); !mine && !stopped && Date.now() < end; mine = await claim(pidFile)) await pauseAsync(500);
    if (stopped) return ended;
    if (!mine) { unfollow(); out("The watcher already runs in this clone"); return 0; }
    process.on("exit", () => { try { if (JSON.parse(fs.readFileSync(pidFile, "utf8")).pid === process.pid) fs.rmSync(pidFile); } catch { /* gone already */ } });
    for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => stop(0));
    const run = () => {
      try { report(tick(store, { env, caller })); upkeep(); } catch (error) {
        if (error instanceof require("../lib/state-read").UnreadableStateError) stop(require("./state-refusal").reportStateError(error, { root: store.root, command: "story watch", err }));
        else err(`watcher tick failed: ${error.message}`);
      }
    };
    run();
    if (!stopped) timer = setInterval(run, TICK_MS);
    return ended;
  })();
}

module.exports = { TICK_MS, factsOf, tick, claim, watch, closedPrs };
