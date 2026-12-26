// The PR head a late reviewer's verdict is judged against (#858): read from git first (a fetch
// of the PR's private head ref, never a branch or origin/* ref), from GitHub when that failed, then once more from git after a
// 2 s wait; every read bounded by the stop's anchored deadline (review-reads.js `budget`). Tests: test/ship/verdict-head-local.test.js.
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { readMs, ghReadMs, budget } = require("./review-reads");

const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The PR's head sha from git: fetch +refs/pull/<n>/head into a private ref, rev-parse it, delete it; throws with the cause */
function localHead(ctx, number, ms) {
  const ref = `refs/trickster-verdict/${process.pid}-${number}`;
  const git = (...args) => execFileSync("git", args, { cwd: ctx.root, encoding: "utf8", windowsHide: true, timeout: 5000, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "ignore"] });
  try {
    // the runner kills the whole git tree at its bound; its own backstop is a few seconds later
    const run = spawnSync(process.execPath, [path.join(__dirname, "head-fetch.js"), ctx.root, `+refs/pull/${number}/head:${ref}`, String(ms)], { encoding: "utf8", windowsHide: true, timeout: ms + 4000, killSignal: "SIGKILL" });
    if (run.status !== 0) throw new Error(run.error ? `cut after ${ms} ms` : clip(run.stderr, 100) || `git exit ${run.status}`);
    const head = git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`).trim();
    if (!/^[0-9a-f]{40}$/i.test(head)) throw new Error("no 40-hex head in its answer");
    return head;
  } finally { try { git("update-ref", "-d", ref); } catch (error) { process.stderr.write(`trickster: private ref ${ref} not deleted: ${clip(require("../checks/secrets").errorLine(error), 80)}\n`); } }
}

/** { head, branch, state } (git: branch and state are null, unknown) or { failed: "<causes>" } when neither source answered */
function liveHead(ctx, number) {
  const cause = {};
  const local = () => { try { return localHead(ctx, number, budget(readMs())()); } catch (error) { cause.fetch = clip(require("../checks/secrets").errorLine(error), 100); return null; } };
  const github = () => {
    try {
      const view = require("../lib/gh").ghJson(["pr", "view", number, "--json", "headRefOid,headRefName,state"], { cwd: ctx.root, timeout: budget(ghReadMs())() });
      if (typeof view?.headRefOid !== "string") throw new Error("no head in its answer");
      return { head: view.headRefOid, branch: view.headRefName, state: view.state };
    } catch (error) { cause.gh = clip(require("../checks/secrets").errorLine(error), 100); return null; }
  };
  const left = budget(Infinity); // what the stop's deadline still leaves
  let head = local();
  if (head) return { head, branch: null, state: null };
  const live = github();
  if (live) return live;
  let twice = false;
  if (left() > 4000) { // the retry only when the deadline leaves room for the wait and a read
    twice = true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
    head = local();
    if (head) return { head, branch: null, state: null };
  }
  const failed = `fetch: ${cause.fetch}; gh: ${cause.gh}${twice ? ", tried twice" : ""}`;
  process.stderr.write(`trickster: could not read PR #${number} (${failed}); no approval recorded, report again when gh answers\n`);
  return { failed };
}

module.exports = { liveHead };
