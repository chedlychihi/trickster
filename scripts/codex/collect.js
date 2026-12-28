// A sandboxed job cannot commit. Replay and test in an isolated clone, then publish only to the job's own branch.
const fs = require("node:fs");
const path = require("node:path");
const { CONFIG_FILE, loadConfig } = require("../lib/config");
const { acquireCoordinator } = require("../lib/coordinator");
const { trustDir } = require("../lib/main-checkout");
const { runLane } = require("../lanes/runner");
const { testParts } = require("../lanes/approval");
const { expandLane } = require("../lanes/globs");
const { testLane: jobLane, testFiles, unrunnable } = require("../lanes/test-files");
const { remoteBase } = require("../lib/branches");
const Status = require("../ship/status");
const Cards = require("../story/cards");
const { branchCommits, testsFirst } = require("../checks/feature-tests");
const { couldNot } = require("../checks/files");
const { unseen } = require("../lib/commit-words");
const { context, readJob, saveJob, record } = require("./jobs");
const { git, snapshot, sameTree, clone, checkGitSetup, jobHead, fastForward, freeOfAgents, bothText } = require("./tree");
const { baselineOf, said } = require("./excused");
const { movedOn, treeOn, follow, finish, interrupted } = require("./moved");
const { acquireHeavy } = require("../lib/heavy-slot");
const { currentMode } = require("../lib/workflow-mode");

const names = (root) => git(root, ["diff", "--no-ext-diff", "--no-textconv", "--cached", "--name-only", "--no-renames", "-z"]).split("\0").filter(Boolean);
const apply = (root, text) => { if (text.trim()) git(root, ["apply", "--index", "--binary", "--whitespace=nowarn", "-"], { input: text }); };
/** A commit in the job's stage, which has no hooks: the main checkout `repo` says its form */
const commit = (root, subject, repo) => {
  const words = unseen(repo, { subject, trailer: "Co-Authored-By: Codex <noreply@openai.com>" });
  if (words.refused) console.log(`commit rule refused both forms, committed as chore: ${words.refused}`);
  git(root, ["commit", "-m", words.message]);
  return git(root, ["rev-parse", "HEAD"]).trim();
};
/** A changed file whose base version is LF-only goes back to LF (a CRLF rewrite, as under core.autocrlf=true, would be a whole-file change); CRLF and new files keep their bytes */
function lfAtBase(stage, base) {
  for (const name of names(stage)) {
    const file = path.join(stage, name);
    if (!fs.existsSync(file)) continue;
    const bytes = fs.readFileSync(file);
    if (!bytes.includes("\r\n")) continue;
    let old;
    try { old = git(stage, ["show", `${base}:${name}`], { encoding: "buffer" }); } catch { continue; } // new at the base
    if (!old.includes("\r") && !old.includes(0) && !bytes.includes(0)) fs.writeFileSync(file, bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
  }
}
/** `sha` has a "Tests first:" line, is up to `base` and, when the branch's own, one the merge gate accepts: before the first code commit */
function firstCommit(root, store, sha, base) {
  let full;
  try {
    git(root, ["merge-base", "--is-ancestor", sha, base]);
    if (!Cards.labelled(git(root, ["log", "-1", "--format=%B", sha]))) return false;
    full = git(root, ["rev-parse", `${sha}^{commit}`]).trim();
  } catch { return false; }
  const own = branchCommits(root, store, base);
  // one already in the base comes before all the branch's own commits
  return !own.some((one) => one.hash === full) || testsFirst(own, store.config).tests.some((one) => one.hash === full);
}
const redError = (message, reason = message) => Object.assign(new Error(message), { red: true, reason });

function patches(job) {
  const first = path.join(job.worktree, ".trickster", "tests-first.patch");
  const rest = path.join(job.worktree, ".trickster", "implementation.patch");
  if (fs.existsSync(first) || fs.existsSync(rest)) {
    if (!fs.existsSync(first) || !fs.existsSync(rest)) throw new Error("Leave both tests-first.patch and implementation.patch");
    for (const file of [first, rest]) if (fs.lstatSync(file).isSymbolicLink()) throw new Error("A patch cannot be a link");
    return [fs.readFileSync(first, "utf8"), fs.readFileSync(rest, "utf8")];
  }
  return null;
}

// Preserve raw bytes even when .gitattributes normalizes CRLF in the index. A diff round trip would lose them.
function materialize(stage, target, tests) {
  const keep = (file) => Cards.isTest(file) === tests;
  for (const file of snapshot(stage).keys()) if (keep(file) && !target.has(file)) fs.unlinkSync(path.join(stage, file));
  for (const [file, bytes] of target) {
    if (!keep(file)) continue;
    const dest = path.join(stage, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, bytes);
  }
  git(stage, ["add", "-A"]);
}

/** The config of the job's own tree, never the checkout's: main's lanes may name files the job's base lacks (#639) */
function stageConfig(stage) {
  try { return loadConfig(stage); } catch (error) { throw new Error(`Job tree: ${error.message}`); }
}

/** The stage's origin/<base> becomes the main checkout's (its local base without a remote): the job clone's refs are the agent's */
function trustBase(stage, main, base) {
  const ref = [remoteBase(base), `refs/heads/${base}`].find((name) => { try { return git(main, ["rev-parse", "--verify", "--quiet", `${name}^{commit}`]); } catch (error) { if (error.status !== 1) throw couldNot(error); return false; } });
  if (!ref) throw new Error(`base branch not found in the main checkout: ${base}`);
  git(stage, ["fetch", "--no-tags", "--", main, ref]);
  git(stage, ["update-ref", remoteBase(base), git(stage, ["rev-parse", "FETCH_HEAD"]).trim()]);
}

/** `red`: tests must fail. Final selection follows the main checkout's knob; only full lane runs are reusable. */
async function lanes(root, store, { red = false, trust, files = [], check = "all", changed = [], judge } = {}) {
  const config = stageConfig(root);
  const configured = config ? require("../lanes/plan").allLanes(config) : [];
  if (!red && check === "none") { console.log("builderCheck none: no final tests run"); return { lanes: [], complete: false }; }
  if (!configured.length) throw new Error("Cannot verify failing tests: configure an approved test lane");
  const picked = ["touched", "related"].includes(check) ? require("../lanes/plan").checkPlan(config, changed, { noPost: true, versionOnly: (file) => require("../lanes/readers").versionOnly(root, config.branches.base, file), reach: require("../lanes/helper-reach").helperReach(root, configured),
    configLanes: require("../lanes/unapproved").configChanges(root, config.branches.base, config), baseConfig: require("../lanes/unapproved").configAtBase(root, config.branches.base) }).lanes : configured;
  const all = red || check === "new" ? configured : picked.map((lane) => expandLane(root, lane));
  const pass = config.env.pass;
  let only = {};
  if (!red && check === "related") {
    const affected = require("../lanes/import-map").affected(root, all, changed, { fallback: config.fallbackLane, planOnly: false });
    console.log(affected.lines.join("\n")); only = affected.only || {};
  }
  // after the code, a file an approved-shape lane already names has run with its lane
  const named = new Set(all.flatMap((lane) => testParts(lane.command)?.paths || []));
  const left = red || check === "new" ? files : files.filter((file) => !named.has(file));
  const own = left.length ? [jobLane(root, all, left, { trust, pass })] : [];
  let failing = 0;
  const output = [];
  const ctx = { root, trust, config }, sha = git(root, ["rev-parse", "HEAD"]).trim();
  const full = [];
  for (const lane of red || check === "new" ? own : [...all, ...own]) {
    const keys = Status.keysOf(ctx, [lane], root);
    const run = all.includes(lane) && only[lane.name] ? jobLane(root, [lane], only[lane.name], { trust, pass }) : lane;
    const result = await runLane(root, run, { trust, pass });
    if (result.status === "red") Status.invalidate(ctx, sha, [lane], { keys });
    output.push(result.output || "");
    if (result.reason || result.error) throw Object.assign(new Error(`Lane ${lane.name}: ${result.reason || result.error}`), { output: output.join("\n") });
    if (red) judge?.saw(run, result);
    if (!red && result.status !== "green" && !judge?.excuses(run, result)) throw Object.assign(redError(`Final tests failed: ${lane.name}`), { output: output.join("\n") });
    if (red && result.code !== 0 && result.failCount > 0) failing += result.failCount;
    if (!red && check !== "new" && all.includes(lane) && !only[lane.name] && result.status === "green") full.push(lane);
  }
  if (red && !failing) throw Object.assign(redError(`Tests-first stage must fail before implementation: ${files.join(", ")}`), { output: output.join("\n") });
  return { failing, lanes: full, complete: full.length === configured.length };
}

async function collect(root, text, { env = process.env } = {}) {
  const { store, config, item } = context(root, text, env);
  if (!config.enabled) return { off: true };
  // codex.lock covers reading and saving the job record only, never the lanes: another Codex job may start meanwhile
  const file = path.join(store.dir, "codex.lock");
  let release = acquireCoordinator(file), slot;
  // after the lanes: a run holds the lock only while it clones and saves its job, so wait for it (up to 2 min)
  const lock = async () => {
    for (const end = Date.now() + 120000; ;) {
      try { return acquireCoordinator(file); } catch (error) {
        if (Date.now() > end || !/^Another coordinator/.test(error.message)) throw error;
        await new Promise((done) => setTimeout(done, 500));
      }
    }
  };
  try {
    const job = readJob(store, item.id);
    if (!job) throw new Error("No Codex job to collect");
    if (job.state === "collected") return job;
    if (!["done", "red"].includes(job.state)) throw new Error(`Cannot collect a ${job.state} job; review its report, then run it again (trickster codex run replaces a red job or one whose runner died)`);
    const main = require("../lib/main-checkout").mainCheckout(root);
    const finished = interrupted(root, main, store, job);
    if (finished) return said(finished);
    release(); release = null;
    /** true when the job record is still the one read above (a second collect may have saved it meanwhile) */
    const unchanged = () => { const now = readJob(store, item.id); return now?.state === job.state && now.startedAt === job.startedAt; };
    slot = await acquireHeavy({ mode: currentMode(root, store.config), job: "codex-collect", story: item.id, heavySlots: store.config.heavySlots, root });
    checkGitSetup(job);
    const real = jobHead(job, store.config.branches.base, main);
    if (git(job.worktree, ["branch", "--show-current"]).trim() !== job.branch) throw new Error("Job branch changed since start");
    const target = snapshot(job.worktree);
    const on = movedOn(main, job, real, target), both = bothText(job.branch, on.tip, real);
    freeOfAgents(root, store, item.id, both); // before any lane runs
    const stage = fs.mkdtempSync(path.join(path.dirname(job.worktree), `collect-${job.id}-`));
    try {
      clone(job.worktree, stage, job.base, job.branch, real);
      const tree = treeOn(stage, main, job, on, target), trust = trustDir(root);
      let ci;
      try { ci = require("../lib/config-base").loadBaseConfig(main).prGate.ci; } catch { ci = null; } // retain the full local check
      trustBase(stage, main, store.config.branches.base);
      const judge = await baselineOf(stage, { tests: job.tests, ci, tree, trust, branchFiles: require("../lanes/plan").changedFiles(stage, store.config.branches.base) });
      // on a moved branch the saved patches may not apply: the job's files are laid over the tip instead
      const supplied = on.base === job.base ? patches(job) : null;
      if (supplied) apply(stage, supplied[0]);
      else materialize(stage, tree, true);
      const tests = names(stage);
      if (tests.some((file) => !Cards.isTest(file))) throw new Error("The tests-only patch contains implementation files");
      const required = Cards.needsTests(item, store.config);
      let existing = null;
      if (required && !tests.length) {
        // A builder can start from the test-writer's existing failing commit.
        const written = Cards.testsWrittenOf(store, item.id);
        // #438 Fix 9d: the recorded commit may sit anywhere below the base, before the branch's first code commit
        if (!written || !firstCommit(root, store, written.data.commit, on.base)) throw new Error('No tests-first patch or existing commit with a "Tests first:" line before the branch\'s first code commit');
        existing = written.data.commit;
      }
      // from an existing tests-first commit, the job's test files are the ones that commit changed
      const files = testFiles(stage, existing ? git(stage, ["diff-tree", "--root", "--no-commit-id", "--name-only", "--no-renames", "-r", "-z", existing]).split("\0") : tests);
      if ((required || tests.length) && !files.length) throw redError(`The tests-only patch has no *.test.js file${tests.length ? `: ${tests.join(", ")}` : ""}`);
      const { failing } = files.length ? await lanes(stage, store, { red: true, trust, files, judge }) : { failing: 0 };
      const testsCommit = tests.length ? commit(stage, `Tests first: #${item.id} ${item.title}`, main) : existing || on.base;
      if (supplied) apply(stage, supplied[1]);
      else materialize(stage, tree, false);
      if (names(stage).some(Cards.isTest)) throw new Error("The implementation patch changes tests; put all tests in tests-first.patch");
      sameTree(tree, snapshot(stage));
      const changed = names(stage);
      if (!changed.length) throw new Error("No implementation changes to collect");
      const check = require("../story/builder-check").builderCheckOf(main, loadConfig(main));
      if (check.note) console.log(check.note);
      trustBase(stage, main, store.config.branches.base);
      const branchFiles = require("../lanes/plan").changedFiles(stage, store.config.branches.base);
      const finalFiles = [...new Set([...files, ...testFiles(stage, branchFiles)])];
      let value = ci === "github" ? check.value : "all";
      const why = value === "new" && unrunnable(stage, require("../lanes/plan").allLanes(stageConfig(stage) || { lanes: [] }), branchFiles);
      if (why) { console.log(`builderCheck new acts as touched: ${why}`); value = "touched"; }
      // no test and no lane: nothing to run
      const checked = required || tests.length || stageConfig(stage)?.lanes.length
        ? await lanes(stage, store, { trust, files: finalFiles, check: value, changed: branchFiles, judge }) : { lanes: [] };
      // Commands can alter files. Compare again before committing or changing the job branch.
      sameTree(tree, snapshot(stage));
      lfAtBase(stage, on.base);
      git(stage, ["add", "-A"]);
      const head = commit(stage, `Codex: #${item.id} ${item.title}`, main);
      release = await lock();
      if (!unchanged()) throw new Error("The Codex job changed while its lanes ran; run trickster codex collect again");
      // the lanes ran the job's code unsandboxed: it could have changed the job clone's git setup meanwhile
      checkGitSetup(job);
      sameTree(target, snapshot(job.worktree));
      if (jobHead(job, store.config.branches.base, main) !== real) throw new Error("Job HEAD moved while the lanes ran; run trickster codex collect again");
      const excused = judge.list(), kept = excused.length ? { ...job, excused } : job; // #1283: a build with excused files never ships by itself
      const held = require("../story/fact-lines").heldByFile(job.report, () => checked.lanes.length > 0) || excused.length > 0;
      const made = { head, real, paths: on.paths, testsCommit, failing, tests: Boolean(required || tests.length), held };
      // saved right before the move: a collect stopped after it is finished by the next one
      fastForward(main, job.branch, stage, head, real, item.id, { tip: on.tip, before: () => { freeOfAgents(root, store, item.id, both); saveJob(store, { ...kept, publishing: made }); } });
      follow(job, stage, made);
      const done = said(finish(root, store, kept, made));
      // A job that changed the config gets no saved status: its lanes need their own check.
      if (!changed.includes(CONFIG_FILE) && checked.lanes.length) Status.save({ trust, config: stageConfig(stage) }, head, checked.lanes, { root: stage, complete: checked.complete });
      return done;
    } catch (error) {
      if (error.red) {
        // a lock that cannot be had keeps the red reason beside its own
        try { release ||= await lock(); } catch (lockError) { throw new Error(`${error.message}; the red job was not saved: ${lockError.message}`); }
        if (unchanged()) {
          const red = { ...job, state: "red", reason: error.reason };
          saveJob(store, red);
          record(store, red, "codex-red", { reason: red.reason, report: job.report });
        }
      }
      // a red job with nothing collectable: say how a red job goes on
      if (job.state === "red" && !error.red && !error.wayOut) error.message += `; the job is red: review its report, then run it again (trickster codex run replaces a red job)`;
      throw error;
    } finally {
      // Only the newly created, resolved sibling clone is removed. A published job and its patches are retained.
      const parent = fs.realpathSync.native(path.dirname(job.worktree));
      if (path.dirname(fs.realpathSync.native(stage)) === parent && path.basename(stage).startsWith(`collect-${job.id}-`)) {
        fs.rmSync(stage, { recursive: true, force: true });
      }
    }
  } finally { try { await slot?.release(); } finally { release?.(); } }
}

module.exports = { collect, materialize, commit, lanes };
