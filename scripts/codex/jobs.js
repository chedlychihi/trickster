// Codex job records: read, write and list the jobs of a project under its state folder.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, lockFolder } = require("../lib/artifacts");
const starts = require("../lib/process-start");
const { randomUUID } = require("node:crypto");
const { acquireCoordinator } = require("../lib/coordinator");
const { pidAlive } = require("../lib/parent-watch");
const { openStore } = require("../story/store");
const { parseRef, branchName } = require("../story/clone");
const Cards = require("../story/cards");
const { settings, executable, codexArgs } = require("./settings");
const { git, clone, gitPrint, changeSet } = require("./tree");
const { currentMode } = require("../lib/workflow-mode");

const jobFile = (store, id) => path.join(store.dir, "codex", `${id}.json`);
const readJob = (store, id) => readJson(jobFile(store, id), null);
const saveJob = (store, job) => writeJson(jobFile(store, job.id), job);
const record = (store, job, kind, data = {}) => {
  const result = store.record({ story: job.id, kind, by: "codex", via: "tool", data: { branch: job.branch, worktree: job.worktree, ...data } });
  if (result.error) throw new Error(result.error);
};

function context(root, text, env = process.env) {
  const store = openStore(root);
  const config = settings(store.config, env);
  if (!config.enabled) return { store, config };
  const ref = parseRef(text);
  if (!ref || (ref.clone && ref.clone !== store.clone())) throw new Error(`Not a local story: ${text}`);
  const item = store.read().items.find((one) => one.id === ref.id);
  if (!item) throw new Error(`No story #${ref.id}`);
  return { store, config, item };
}

// Resolve existing ancestors: a junction cannot put a nominally external clone back inside the source repository.
function outside(root, wanted) {
  const resolvedRoot = fs.realpathSync.native(root);
  let ancestor = path.resolve(root, wanted); // a relative worktreeRoot is the repository's, never the cwd's
  const tail = [];
  while (!fs.existsSync(ancestor)) { tail.unshift(path.basename(ancestor)); ancestor = path.dirname(ancestor); }
  const target = path.join(fs.realpathSync.native(ancestor), ...tail);
  const rel = path.relative(resolvedRoot, target);
  if (!rel || (!rel.startsWith(`..${path.sep}`) && rel !== ".." && !path.isAbsolute(rel))) throw new Error("codex.worktreeRoot must be outside the repository");
  return target;
}

async function run(root, text, { env = process.env, timeoutMinutes: flag } = {}) {
  const ctx = context(root, text, env);
  const { store, config, item } = ctx;
  if (!config.enabled) return { off: true };
  // Away's time ran out (switch part D, value 3): no new Codex job until the owner is back; the read records an unnoticed end
  currentMode(root, store.config);
  if (require("../lib/workflow-mode").awayEndedAt(root, Date.now(), { lapse: false })) throw new Error("Away's time is up: nothing new starts until the owner is back (their next message clears this)");
  const timeoutMinutes = flag ?? config.timeoutMinutes; // the --timeout-minutes flag, else config codex.timeoutMinutes, else 45
  if (!(timeoutMinutes > 0 && timeoutMinutes <= 1440)) throw new Error("timeout-minutes must be greater than 0 and at most 1440");
  const card = Cards.readCard(store.dir, item.id);
  const lacks = card && card.for !== "builder" ? Cards.check(card.text, store.config, { for: card.for }).missing : null;
  if (!lacks || lacks.length) throw new Error(`A complete Codex or either job card is required${lacks ? `: save it again (missing ${lacks.join(", ")})` : ""}`);
  const gate = require("../story/round-cap").startRefusal(item) || Cards.batchRefusal(store, item) || require("../story/points").pointsRefusal(store, item) || Cards.gateRefusal(store, item, { for: "codex" });
  if (gate) throw new Error(gate);
  const never = require("./kinds").refusal(item.id, card.text, store.config, root);
  if (never) throw new Error(never);
  const launch = executable(config.bin);
  const source = require("../lib/main-checkout").mainCheckout(root);
  const baseRoot = outside(source, config.worktreeRoot);
  const { kind } = require("./kinds").kindOf(card.text, store.config, root);
  const rules = Cards.rules("codex", { root, config: store.config, kind }); // before the job is saved: a refusal leaves no running job
  const lock = acquireCoordinator(path.join(store.dir, "codex.lock"));
  let job;
  // The lock covers choosing and saving the job only: a second run then sees it running and is refused
  try {
    const old = readJob(store, item.id);
    if (old && !(await replaceable(old))) throw new Error("This story already has a Codex job; collect and review it before creating another story");
    const folder = path.join(store.dir, "codex");
    let running;
    for (const name of fs.existsSync(folder) ? fs.readdirSync(folder).filter((one) => /^\d+\.json$/.test(one)) : []) {
      const one = readJson(path.join(folder, name), null);
      if (one?.state === "running" && await runs(one)) { running = one; break; }
    }
    if (running) throw new Error(`This project already has a running Codex job (#${running.id}); wait for it to finish`);
    const branch = item.link?.branch || Cards.testsWrittenOf(store, item.id)?.data.branch || branchName(item, store.clone(), store.config.branches.prefixes, store.kinds);
    if (store.config.branches.protected.includes(branch)) throw new Error(`Codex cannot use protected branch ${branch}`);
    // no local story branch: start from origin/<base>; clone() creates the branch in the clone
    const base = [`refs/heads/${branch}`, `refs/remotes/origin/${store.config.branches.base}`].map((ref) => {
      try { return git(source, ["rev-parse", "--verify", `${ref}^{commit}`]).trim(); } catch { return null; }
    }).find(Boolean);
    if (!base) throw new Error(`Neither branch ${branch} nor origin/${store.config.branches.base} exists: push or create one`);
    if (old) setAside(store, old);
    fs.mkdirSync(baseRoot, { recursive: true });
    const worktree = fs.mkdtempSync(path.join(baseRoot, `story-${store.clone() || "local"}-${item.id}-`));
    try {
      clone(source, worktree, base, branch);
      fs.appendFileSync(path.join(worktree, ".git", "info", "exclude"), "\n.trickster/\n");
      fs.mkdirSync(path.join(worktree, ".trickster"), { recursive: true });
    } catch (error) {
      fs.rmSync(worktree, { recursive: true, force: true }); // only the clone made just now
      throw error;
    }
    const report = path.join(store.dir, "codex", `${item.id}-report.md`);
    // the clone's own git setup, as made here: the Changes view and collect refuse a job that changed it
    const building = require("../story/steps-ship").openPartStep(item);
    job = { id: item.id, branch, base, worktree, report, ...(building ? { part: require("../story/spec-parts").partLetter(building) } : {}), gitPrint: gitPrint(worktree), tests: require("./excused").cardTests(card.text), runnerPid: process.pid, runnerStart: await starts.ownStart(), state: "running", startedAt: new Date().toISOString() };
    saveJob(store, job); record(store, job, "codex-started");
  } finally { lock(); }
  // This live runner marker lets its agent's checks skip admission; it consumes no heavy-job slot.
  const marker = path.join(lockFolder(), `codex-run-${randomUUID()}.json`);
  writeJson(marker, { pid: process.pid, job: "codex-run", story: item.id, start: job.runnerStart });
  let result;
  try {
    const area = require("../docs/pages").areaLines(job.worktree, Cards.filesOf(card.text)).join("\n");
    result = await require("../lanes/runner").attempt(job.worktree, { executable: launch.executable,
      args: [...launch.prefix, ...codexArgs(job.worktree, job.report)], input: `${card.text.replace(/^[ \t]*\|[ \t]*Work in[ \t]*\|.*\n?/gim, "")}\n\n${area}\n${rules}\n`, timeoutMinutes, // no `Work in` row: Codex works in its own clone
      lowerPriority: require("../lib/workflow-mode").profileOf(root, store.config).priority === "low" },
    { ...require("../lanes/environment").scrubEnvironment(env), TRICKSTER_HEAVY_HELD: String(process.pid), TRICKSTER_AGENT: "codex" }, undefined, undefined, 1, null, { root: source, agent: true }); // the job counts as one run (#1260)
  } finally { fs.rmSync(marker, { force: true }); }
  let reason = result.reason || result.error || (result.code !== 0 ? `exit ${result.code}` : !fs.existsSync(job.report) ? "no report" : null);
  // A red or timed-out attempt may leave processes (test servers) that lock the clone; a failed sweep never turns it green
  if (reason) try { require("./sweep").sweep(job.worktree); } catch (error) { reason += ` (sweep failed: ${error.message})`; }
  const done = { ...job, state: reason ? "red" : "done", reason, finishedAt: new Date().toISOString() };
  require("../lib/artifacts").writeText(path.join(store.dir, "codex", `${item.id}.log`), result.output);
  const lastTokens = [...result.output.matchAll(/tokens used\s*\r?\n\s*([\d,]+)/g)].at(-1)?.[1];
  const total = lastTokens === undefined ? null : Number(lastTokens.replace(/,/g, ""));
  require("../lib/cost").safely(() => require("../lib/runs").appendRun({ root, state: store.dir, config: store.config, branch: job.branch }, "codex", {
    started: Date.parse(job.startedAt), status: reason ? "red" : "green",
    extra: { story: item.id, job: job.startedAt, tokens: Number.isSafeInteger(total) && total >= 0 ? { total } : null } }));
  // Needs reads this instead of cloning the job (#1175); a diff that is refused or fails saves no answer
  if (!reason) try { const set = changeSet(done); done.changed = set.length > 0; done.files = { names: set.slice(0, 3).map((one) => one.path), total: set.length }; } catch (error) { done.changeError = error.message; } // Needs then reads the job itself
  saveJob(store, done); record(store, done, reason ? "codex-red" : "codex-done", { reason, report: job.report });
  return done;
}

/** The job's own runner lives: its pid, with the saved start when both can be read (Windows reuses pids) */
async function runs({ runnerPid: pid, runnerStart }) {
  if (!Number.isInteger(pid) || pid <= 0 || !pidAlive(pid)) return false;
  if (!runnerStart) return true;
  const start = pid === process.pid ? await starts.ownStart() : await starts.processStart(pid).catch(() => null);
  return !start || starts.sameStart(start, runnerStart);
}

/** A red or collected job, or a running one whose runner died, may be replaced; live running and done jobs may not */
const replaceable = async (job) => job.state === "red" || job.state === "collected" || (job.state === "running" && !(await runs(job)));

/** The replaced job kept for review: its clone, report, log and record renamed with one suffix. Returns where the clone and report are now, when they exist */
function setAside(store, job) {
  const suffix = `replaced-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const move = (from, to) => { if (!from || !fs.existsSync(from)) return undefined; fs.renameSync(from, to); return to; };
  const worktree = move(job.worktree, `${job.worktree}-${suffix}`);
  const report = move(job.report, job.report?.replace(/\.md$/, `-${suffix}.md`));
  move(path.join(store.dir, "codex", `${job.id}.log`), path.join(store.dir, "codex", `${job.id}-${suffix}.log`));
  move(jobFile(store, job.id), path.join(store.dir, "codex", `${job.id}-${suffix}.json`));
  return { worktree, report };
}

module.exports = { context, jobFile, readJob, saveJob, record, run, outside, setAside };
