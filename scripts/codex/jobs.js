const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson } = require("../lib/artifacts");
const { acquireCoordinator } = require("../lib/coordinator");
const { openStore } = require("../story/store");
const { parseRef, branchName } = require("../story/clone");
const Cards = require("../story/cards");
const { settings, executable, codexArgs } = require("./settings");
const { git, clone } = require("./tree");

const jobFile = (store, id) => path.join(store.dir, "codex", `${id}.json`);
const readJob = (store, id) => readJson(jobFile(store, id), null);
const saveJob = (store, job) => writeJson(jobFile(store, job.id), job);
const record = (store, job, kind, data = {}) => {
  const result = store.record({ story: job.id, kind, by: "codex", data: { branch: job.branch, worktree: job.worktree, ...data } });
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
  let ancestor = path.resolve(wanted);
  const tail = [];
  while (!fs.existsSync(ancestor)) { tail.unshift(path.basename(ancestor)); ancestor = path.dirname(ancestor); }
  const target = path.join(fs.realpathSync.native(ancestor), ...tail);
  const rel = path.relative(resolvedRoot, target);
  if (!rel || (!rel.startsWith(`..${path.sep}`) && rel !== ".." && !path.isAbsolute(rel))) throw new Error("codex.worktreeRoot must be outside the repository");
  return target;
}

async function run(root, text, { env = process.env, timeoutMinutes = 15 } = {}) {
  const ctx = context(root, text, env);
  const { store, config, item } = ctx;
  if (!config.enabled) return { off: true };
  if (!(timeoutMinutes > 0 && timeoutMinutes <= 1440)) throw new Error("timeout-minutes must be greater than 0 and at most 1440");
  const card = Cards.readCard(store.dir, item.id);
  if (!card || card.for === "builder" || !Cards.check(card.text, store.config).ok) throw new Error("A complete Codex or either job card is required");
  const gate = Cards.gateRefusal(store, item);
  if (gate) throw new Error(gate);
  const launch = executable(config.bin);
  const source = require("../lib/main-checkout").mainCheckout(root);
  const baseRoot = outside(source, config.worktreeRoot);
  const lock = acquireCoordinator(path.join(store.dir, "codex.lock"));
  try {
    if (readJob(store, item.id)) throw new Error("This story already has a Codex job; collect and review it before creating another story");
    const branch = Cards.testsWrittenOf(store, item.id)?.data.branch || item.link?.branch || branchName(item, store.clone(), store.config.branches.prefixes);
    if (store.config.branches.protected.includes(branch)) throw new Error(`Codex cannot use protected branch ${branch}`);
    const base = git(source, ["rev-parse", "--verify", `refs/heads/${branch}^{commit}`]).trim();
    fs.mkdirSync(baseRoot, { recursive: true });
    const worktree = fs.mkdtempSync(path.join(baseRoot, `story-${store.clone() || "local"}-${item.id}-`));
    clone(source, worktree, base, branch);
    fs.appendFileSync(path.join(worktree, ".git", "info", "exclude"), "\n.trickster/\n");
    fs.mkdirSync(path.join(worktree, ".trickster"), { recursive: true });
    const report = path.join(store.dir, "codex", `${item.id}-report.md`);
    const job = { id: item.id, branch, base, worktree, report, runnerPid: process.pid, state: "running", startedAt: new Date().toISOString() };
    saveJob(store, job); record(store, job, "codex-started");
    const rules = Cards.rules("codex", { root, config: store.config });
    const result = await require("../lanes/runner").attempt(worktree, { executable: launch.executable,
      args: [...launch.prefix, ...codexArgs(worktree, report)], input: `${card.text}\n\n${rules}\n`, timeoutMinutes },
    require("../lanes/environment").scrubEnvironment(env));
    const reason = result.reason || result.error || (result.code !== 0 ? `exit ${result.code}` : !fs.existsSync(report) ? "no report" : null);
    const done = { ...job, state: reason ? "red" : "done", reason, finishedAt: new Date().toISOString() };
    require("../lib/artifacts").writeText(path.join(store.dir, "codex", `${item.id}.log`), result.output);
    saveJob(store, done); record(store, done, reason ? "codex-red" : "codex-done", { reason, report });
    return done;
  } finally { lock(); }
}

module.exports = { context, jobFile, readJob, saveJob, record, run, outside };
