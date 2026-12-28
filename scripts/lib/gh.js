// GitHub through `gh`, with gh's own login (spec "Who can do what": trickster never stores a token). TRICKSTER_GH names
// a node script run in gh's place (the tests' fake GitHub). Tests: test/unit/two-clones.test.js.
const { spawnSync, execFile } = require("node:child_process");

const commandOf = (args, env) => (env.TRICKSTER_GH ? [process.execPath, [env.TRICKSTER_GH, ...args]] : ["gh", args]);

/** gh's raw run: { status, stdout, stderr }; throws only when gh does not run (some commands exit non-zero with an answer) */
function ghRun(args, { cwd, env = process.env, timeout = 120000 } = {}) {
  const [command, argv] = commandOf(args, env);
  const run = spawnSync(command, argv, { cwd, env, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26, timeout });
  if (run.error) throw new Error(`gh did not run (${run.error.code || run.error.message})`);
  return run;
}

/** gh's answer to args; throws with gh's own first error line when it fails */
function gh(args, options) {
  const run = ghRun(args, options);
  if (run.status !== 0) throw new Error(String(run.stderr || `gh exited ${run.status}`).trim().split(/\r?\n/)[0]);
  return run.stdout || "";
}

const ghJson = (args, options) => JSON.parse(gh(args, options) || "null");

/** Each head branch's PR → Map(branch → { base, state }): its open PR, else the last listed; empty when gh is unreachable (one gh call) */
function prsByBranch(root, env = process.env, { unread = false } = {}) { // unread: null instead of an empty map when gh cannot be read (#931)
  const found = new Map();
  try {
    const repo = require("../ship/context").originRepo(root); // null without origin: gh decides
    const prs = ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "all", "--limit", "500", "--json", "baseRefName,state,headRefName"], { env, cwd: root }) || [];
    for (const pr of prs) if (!found.has(pr.headRefName) || (pr.state === "OPEN" && found.get(pr.headRefName).state !== "OPEN")) found.set(pr.headRefName, { base: pr.baseRefName, state: pr.state });
  } catch (error) {
    console.error(`note: PRs not read from GitHub (${error.message}): every story counts as open`);
    if (unread) return null;
  }
  return found;
}

/** gh without blocking (a server): resolves its stdout, or null when gh fails or does not run */
function ghAsync(args, { cwd, env = process.env, timeout = 10000, maxBuffer = 1 << 20 } = {}) {
  const [command, argv] = commandOf(args, env);
  return new Promise((resolve) => execFile(command, argv, { cwd, env, timeout, maxBuffer, windowsHide: true }, (error, stdout) => resolve(error ? null : String(stdout))));
}

module.exports = { gh, ghRun, ghJson, ghAsync, prsByBranch };
