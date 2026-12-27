// Whole-project node:test files opt in with a reason in an early: comment in their first five lines (#1282).
const fs = require("node:fs");
const path = require("node:path");
const { git, source } = require("../ship/context");
const { allLanes, changedFiles } = require("../lanes/plan");
const { testLane } = require("../lanes/test-files");
const { runLane } = require("../lanes/runner");
const { appendRun, read } = require("../lib/runs");
const { pathProblem } = require("../lanes/approval");

const NOTE = "early: not finished here, GitHub runs them";
const plain = (value) => require("../checks/secrets").scrub(String(value)).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").replace(/[\p{C}]/gu, "").slice(0, 200);
const key = (one) => `${one.file}\0${one.test}`;

function marked(root) {
  return git(root, "ls-files", "-z", "--", "test").split("\0").filter((file) => file.endsWith(".test.js")
    && !pathProblem(root, file, null, true) && /^\s*(?:\/\/|\/\*|\*)\s*early:\s*\S[^\r\n]*/m.test(fs.readFileSync(path.join(root, file), "utf8").split(/\r?\n/).slice(0, 5).join("\n")));
}

const failures = (result, name = plain) => (result.failed || []).flatMap((one) => one.tests.map((test) => ({ file: one.file, test: name(test.name) })));
const unfinished = (result) => ["timeout", "memory", "unapproved", "lock timeout"].includes(result.reason) || result.status === "stopped";
const sameFiles = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const saved = (ctx, kind, sha, files) => read(path.join(ctx.state, "runs.jsonl"))
  .findLast((row) => row.kind === kind && row.sha === sha && !row.dirty && sameFiles(row.files, files));

/** An approved runner and the ordinary memory watcher; no heavy slot or lane lock, one minute for these files. */
async function attempt(ctx, root, files) {
  const trusted = { trust: ctx.trust, pass: ctx.config.env.pass };
  let lane;
  try { lane = testLane(root, allLanes(ctx.config), files, trusted); }
  catch { return { status: "stopped", reason: "unapproved" }; }
  const env = require("../lanes/short-temp").shortTempEnv(process.env, { enabled: ctx.config.runtime.shortTemp });
  return runLane(root, { ...lane, lock: false, timeoutMinutes: 1 }, { ...trusted, env });
}

/** Look at the base only after a real red; keep its complete test names once for this base and file list. */
async function baseFailures(ctx, base, files) {
  const sha = git(ctx.root, "rev-parse", require("./feature-tests").baseRef(ctx.root, base));
  const cached = saved(ctx, "early-base", sha, files);
  if (cached && cached.status !== "stopped") return cached.failures; // an unfinished base run is no answer
  const started = Date.now();
  let red = [], status = "stopped";
  try {
    const result = await require("../lanes/base-worktree").withBase(ctx, base, async (root) => {
      const present = files.filter((file) => fs.existsSync(path.join(root, file)));
      return present.length ? attempt(ctx, root, present) : { status: "green" };
    }, { commit: sha, prefix: "trickster-early-", label: "early" });
    if (!unfinished(result) && !result.reason && !result.error && (result.status === "green" || result.failed?.whole === true)) {
      red = failures(result); status = result.status;
    }
  } catch { status = "stopped"; } // no comparison can excuse a known failure on the branch
  appendRun(ctx, "early-base", { sha, status, started, extra: { files, failures: red } });
  return red;
}

function show(row) {
  if (row.status === "stopped") { console.log(NOTE); return []; }
  if (row.baseRed) console.log("early: already red on the base; those failures do not stop the push");
  const red = row.failures || [];
  const lines = red.slice(0, 5).flatMap((one) => [`early: ${one.file} "${one.test}"`, `fix: trickster tests run ${one.file}`]);
  if (red.length > 5) lines.push(`+${red.length - 5} more`);
  return lines;
}

/** Stop lines, or []: the end check and a ship share this evidence across resumed processes at a clean commit. */
async function run(ctx, { base = ctx.config.branches.base, files = changedFiles(ctx.root, base) } = {}) {
  if (!files.length) return [];
  const tests = marked(ctx.root);
  if (!tests.length) return [];
  const before = source(ctx.root), cached = !before.dirty && saved(ctx, "early", before.sha, tests);
  if (cached && cached.status !== "red") return show(cached); // a red runs again: the environment may be fixed
  const started = Date.now(), result = await attempt(ctx, ctx.root, tests);
  if (result.reason === "unapproved") return show({ status: "stopped" });
  const row = { status: unfinished(result) ? "stopped" : result.status, failures: [] };
  if (row.status === "red") {
    const red = failures(result);
    const there = result.failed?.whole === true ? new Set((await baseFailures(ctx, base, tests)).map(key)) : new Set();
    row.failures = red.filter((one) => !there.has(key(one)));
    row.baseRed = row.failures.length < red.length;
    if (!red.length) row.failures = [{ file: tests[0], test: plain(result.error || result.reason || "test runner failed") }];
    if (!row.failures.length) row.status = "green";
  }
  const after = source(ctx.root);
  const dirty = Boolean(before.dirty || after.dirty || after.sha !== before.sha);
  appendRun(ctx, "early", { sha: before.sha, status: row.status, started, extra: { files: tests, failures: row.failures, baseRed: row.baseRed, ...(dirty ? { dirty: true } : {}) } });
  return show(row);
}

module.exports = { marked, run, failures, key };
