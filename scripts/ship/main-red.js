// #1288 (docs/specs/red-main.md): the one reader of main's own check, and who may merge while it is red. The verdict is
// kept as `main` in <state>/merge-state.json. Tests: test/unit/red-main.test.js, test/merge/red-main.test.js.
const { change, read } = require("./merge-lock");
const { readFacts } = require("../story/facts");
const { refOf } = require("../story/clone");
const { stateDir } = require("../lib/main-checkout");
const { gh, ghJson } = require("../lib/gh");

const failed = (one) => ["failure", "timed_out"].includes(one.conclusion);
const checkStep = (job) => (job.steps || []).some((step) => failed(step) && (/^Check /.test(step.name) || step.name === "Plan every lane nightly"));
// a job's or test's name goes into a command to paste: only characters no shell reads
const safe = (text) => String(text).replace(/[^\p{L}\p{N} .,:_#/()-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 200);

/** The verdict after `runs` (main's push runs, jobs included): `saved` itself unless a run at least as new ends red or green */
function verdictOf(saved, runs, required) {
  for (const run of [...runs].sort((a, b) => b.databaseId - a.databaseId)) {
    if (saved && (run.databaseId < saved.id || (run.databaseId === saved.id && run.attempt < saved.attempt))) break;
    if (run.conclusion === "cancelled") continue;
    const jobs = run.jobs.filter((job) => required.includes(job.name));
    const red = jobs.filter(failed);
    // `skipped`: a system switched off (#957)
    const green = !red.length && jobs.some((job) => job.conclusion === "success")
      && required.every((name) => jobs.some((job) => job.name === name && ["success", "skipped"].includes(job.conclusion)));
    if (!red.length && !green) continue;
    const got = { id: run.databaseId, attempt: run.attempt, sha: run.headSha, state: green ? "green" : "red", failed: red.map((job) => job.name) };
    if (green) return got;
    const since = saved?.state === "red" ? saved.redSince : new Date(Math.min(...red.map((job) => Date.parse(job.completedAt) || Date.now()))).toISOString();
    return { ...got, redSince: since };
  }
  return saved;
}

/** The files of a job log's `Check RED:` lines (scripts/lanes/check.js) */
const testsOf = (log) => [...new Set([...String(log).matchAll(/Check RED: ([^\r\n]+)/g)].flatMap((one) => one[1].split(",").map((file) => file.trim())))];

/** No failed job failed in its check step: nothing to repair, only to run again */
const isOutage = (jobs) => !jobs.filter(failed).some(checkStep);

/** What the call says of a red run: the failed lanes behind the required check (else that check), the failing tests */
function detailsOf(root, repo, got, jobs) {
  const bad = jobs.filter(failed), system = (name) => /\([^()]*\)$/.exec(name)?.[0];
  const lanes = bad.filter((job) => /^lane /.test(job.name) && got.failed.some((name) => system(name) === system(job.name)));
  const outage = isOutage(bad);
  const tests = bad.filter(checkStep).flatMap((job) => {
    try { return testsOf(gh(["run", "view", "--job", String(job.databaseId), "--log-failed", "--repo", repo], { cwd: root, timeout: 30000 })); }
    catch (error) { process.stderr.write(`main's log not read: ${String(error.message).split("\n")[0].slice(0, 160)}\n`); return []; }
  });
  return { jobs: (lanes.length ? lanes.map((job) => job.name) : got.failed).map(safe), tests: [...new Set(tests)].map(safe), outage };
}

/** GitHub's push runs of the base read and the verdict saved → it; a failed read keeps the saved one. Local CI: none */
function refresh(root, config) {
  if (config.prGate?.ci !== "github") return undefined;
  const dir = stateDir(root, { config });
  const saved = read(dir).main;
  try {
    const repo = require("./context").originRepo(root);
    if (!repo) return saved;
    const ask = (...args) => ghJson([...args, "--repo", repo], { cwd: root, timeout: 15000 });
    const runs = (ask("run", "list", "--workflow", "trickster-ci", "--branch", config.branches.base, "--event", "push", "--limit", "10",
      "--json", "databaseId,headSha,status,conclusion,attempt") || []).sort((a, b) => b.databaseId - a.databaseId);
    let next = saved;
    for (const run of runs) {
      if (saved && run.databaseId < saved.id) break;
      const { jobs } = ask("run", "view", String(run.databaseId), "--json", "jobs");
      const got = verdictOf(saved, [{ ...run, jobs }], config.prGate.requiredChecks || []);
      if (got === saved) continue;
      const same = saved?.id === got.id && saved.attempt === got.attempt && String(saved.failed) === String(got.failed);
      next = same ? { ...saved, ...got } : { ...got, ...(got.state === "red" && detailsOf(root, repo, got, jobs)) };
      break;
    }
    if (!next) return undefined;
    return change(dir, (state) => {
      const newer = state.main && (state.main.id > next.id || (state.main.id === next.id && state.main.attempt > next.attempt));
      const busy = runs.some((run) => run.status !== "completed"
        && (run.databaseId > next.id || (run.databaseId === next.id && run.attempt > next.attempt)));
      if (!newer) state.main = { ...next, busy };
      return state.main;
    });
  } catch (error) {
    process.stderr.write(`main's run not read: ${String(error.message).split("\n")[0].slice(0, 160)}\n`);
    return saved;
  }
}

/** The saved verdict while it is red, else null (GitHub not read) */
const redOf = (dir) => { const main = read(dir).main; return main?.state === "red" ? main : null; };

/** The state half of repairOf, for askers at a start, where nothing is built yet: a marked fix, not ended or reopened */
const activeRepair = (item) => Boolean(item?.repair && item.kind === "fix" && item.stage !== "done" && !item.resolution
  && !item.reopened && !item.reopenedAt && !item.reopenedPr);

/**
 * The one answer to "is `item`, at `head` (else its PR's head, else its branch), a repair": "no" (no open mark),
 * "none" (nothing built), "new" (all of it after the mark's own red: only this passes), "old", or "unknown" (not read).
 */
function repairOf(store, item, head, number = item?.link?.pr) {
  if (!activeRepair(item)) return "no";
  // the mark's own red, not the current one: an open repair stays one when main turns red again
  const since = Date.parse(item.repair.redSince), after = (at) => Date.parse(at) > since;
  const refs = [String(item.id), refOf(item.id, store.clone())], branch = item.link?.branch;
  if (!Number.isFinite(since) || readFacts(store.factsFile).facts.some((one) => ["built", "pr"].includes(one.kind)
    && refs.includes(String(one.story)) && !after(one.ts))) return "old";
  try {
    if (branch && require("../story/links").takenBranch([], { id: item.id }, branch, store.config)) return "old";
    const git = require("./context").gitWith(10000);
    let tip = head;
    if (!tip && number) {
      const repo = require("./context").originRepo(store.root);
      tip = repo && ghJson(["pr", "view", String(number), "--repo", repo, "--json", "headRefOid"], { cwd: store.root, timeout: 15000 })?.headRefOid;
      if (!tip) return "unknown";
    }
    tip ||= branch && (branch.startsWith("refs/") ? branch : `refs/heads/${branch}`);
    if (!tip) return "none";
    if (number) try { git(store.root, "cat-file", "-e", `${tip}^{commit}`); } catch { git(store.root, "fetch", "--quiet", "origin", `refs/pull/${number}/head`); }
    // Excluding the base dates only this work. Author date too: a rebase or cherry-pick renews the committer date.
    const base = require("../lib/branches").remoteBase(store.config.branches.base);
    const log = git(store.root, "log", "--format=%aI%n%cI", "--end-of-options", `${base}..${tip}`, "--");
    if (!log) return "none";
    return log.split(/\r?\n/).every(after) ? "new" : "old";
  } catch { return "unknown"; }
}

/** The repairs of this red: an open one not built from old work, or one that carries the fix of this very commit.
 * `kept` (#1513): repairOf's answers by id, read before a lock; an open repair added since has none and blocks */
const repairsOf = (store, list, main, kept) => {
  const answer = (item) => (!kept ? repairOf(store, item) : activeRepair(item) ? kept.get(item.id) || "none" : "no");
  return list.items.filter((item) => item.repair && !["dropped", "wont-do"].includes(item.resolution?.kind)
    && (item.stage !== "done" && !item.resolution ? !["no", "old"].includes(answer(item)) : item.repair.sha === main.sha));
};

/** A red hold waits here: those of `open` whose --auto merge the red main holds; it starts again by itself */
function holdWaits(store, open) {
  if (require("../lib/switches").get(store.root, "autoMerge").value !== "on") return [];
  const starts = read(stateDir(store.root, { config: store.config })).starts || {};
  return open.filter((one) => starts[one.id]?.held === "red" && starts[one.id].head === one.head);
}

/** The test, else the job: what the repair is about */
const testOf = (main) => main.tests?.join(", ") || main.jobs.join("; ");

/** `story add … --kind fix --repair`: a new story marked as the repair, above the line → the store's answer */
function addRepair(store, fields, { by, agent, track }) {
  const no = (error) => ({ status: 409, error: `--repair: ${error}` });
  if (fields.kind !== "fix") return no("a repair is a fix: add --kind fix");
  refresh(store.root, store.config);
  const main = redOf(store.dir);
  if (!main) {
    const title = safe(fields.title), command = store.read().line ? `story idea "${title}"` : `story add "${title}" --kind fix`;
    return no(`main is not red: a red nightly or by-hand run holds no merge, so fix it as an ordinary fix: trickster ${command}`);
  }
  const S = require("../story/stories"), now = store.now();
  // repairOf asks GitHub and git: never under the story list lock
  const kept = new Map(store.read().items.filter(activeRepair).map((item) => [item.id, repairOf(store, item)]));
  const made = store.change((list) => {
    const [open] = repairsOf(store, list, main, kept);
    if (open) return no(`#${open.id} is the repair of this red already`);
    const added = S.addStory(list, fields, { by, now, kinds: store.kinds, config: store.config });
    if (added.error) return added;
    added.list.items.find((one) => one.id === added.item.id).repair = { sha: main.sha, run: main.id, test: testOf(main), redSince: main.redSince };
    return added;
  }, { placement: { agent, track } });
  if (made.error || !store.read().line) return made;
  const why = `main is red at ${main.sha.slice(0, 7)}`;
  const moved = store.change((list) => require("../story/one-list").move(list, made.item.id, { above: true }, { now }), { why });
  return moved.error ? moved : made;
}

/** A hold line without its age: what the watch tells it by (#1513) */
const ageless = (text) => String(text).replace(/ \(red for \d+ minutes\)/g, "");

/** The hold line; `auto`: the merge is started again by itself */
function holdLine(main, auto) {
  const minutes = Math.floor((Date.now() - Date.parse(main.redSince)) / 60000);
  return `main is red at ${main.sha.slice(0, 7)} (${main.jobs.join("; ")}): only its repair merges; ${auto ? "this merge starts again when main is green" : "run it again when main is green"}`
    + (minutes >= 60 ? ` (red for ${minutes} minutes)` : "");
}

/** Every merge asks here, at `ready` and right before it merges: throws the hold line (`held`), and an --auto one is noted */
function gate(ctx, config, { store, story, pr }) {
  const main = refresh(ctx.root, config);
  if (main?.state !== "red") return;
  const answer = story ? repairOf(store, story, pr.headRefOid, pr.number) : "no";
  if (answer === "new") return;
  if (ctx.auto && story) change(stateDir(ctx.root, { config: ctx.config }), (state) => {
    state.starts = { ...state.starts, [story.id]: { head: pr.headRefOid, pid: 0, pr: pr.number, held: "red" } };
  });
  const again = `add a new one: trickster story add "Main is green again" --kind fix --repair`;
  const why = !story?.repair ? "" : `; #${story.id} is not taken as its repair: `
    + (answer === "unknown" || answer === "none" ? "its head was not read: push its branch and run it again" : `it is ended, or built before the red; ${again}`);
  throw Object.assign(new Error(holdLine(main, ctx.auto) + why), { held: "red" });
}

/** The calls about a red main, from the saved verdict: none while a newer run or a rerun is under way */
function callLines(store) {
  const main = redOf(store.dir);
  if (!main || main.busy || store.config.prGate.ci !== "github") return [];
  const at = `main is red at ${main.sha.slice(0, 7)}`, what = main.jobs.join("; ");
  const list = store.read(), repairs = repairsOf(store, list, main);
  const minutes = Math.floor((store.now() - Date.parse(main.redSince)) / 60000);
  // ended without a PR: nobody is on it any more
  const abandoned = repairs.find((item) => {
    const facts = list.facts.filter((one) => String(one.story).replace(/^[a-z]-/, "") === String(item.id));
    return item.stage !== "done" && !item.link?.pr && facts.some((one) => one.kind === "agent-stopped") && !facts.some((one) => one.kind === "built")
      && !require("../story/steps-start").runningOn(store, item.id).length;
  });
  const lines = [];
  if (main.outage) lines.push(`${at} (${what}): an outage, no check step failed: gh run rerun ${main.id} --failed; main stays held until that run ends`);
  else if (!repairs.length) lines.push(`${at} (${what}, test "${testOf(main)}"): start its repair: trickster story add "Main is green again: ${testOf(main)}" --kind fix --repair`);
  else if (abandoned) lines.push(`${at} (${what}): its repair #${abandoned.id} ended without a PR: start it again (trickster next ${abandoned.id})`);
  if (!repairs.length && minutes >= 60) lines.push(`needs you: ${at} and no repair is open`);
  return lines;
}

module.exports = { verdictOf, testsOf, isOutage, detailsOf, refresh, redOf, activeRepair, repairOf, holdWaits, holdLine, ageless, gate, repairsOf, testOf, addRepair, callLines };
