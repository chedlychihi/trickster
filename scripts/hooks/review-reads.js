// The reads the review gate shares (#715, docs/specs/reviews-beside-check.md): checks.json's greens, the story's facts, whether it was built,
// and the bound of every gh call and git read on the review path. checks.json is read here, read-only (never `readJson`, which moves a bad
// file aside). Used by review-gate.js (the start) and review-settle.js (greenAt, settle). Tests: test/journeys/review-gate.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Facts = require("../story/facts");
const { refOf } = require("../story/clone");
const { trustDir } = require("../lib/main-checkout");
const { retainLanes } = require("../lib/retention");

const BUILDS = ["builder", "codex"];
/** The bound of every gh call and git read of the review path: 8 s, TRICKSTER_REVIEW_READ_MS (the tests' seam) */
const readMs = () => (Number(process.env.TRICKSTER_REVIEW_READ_MS) > 0 ? Number(process.env.TRICKSTER_REVIEW_READ_MS) : 8000);
/** One shared read budget of 32 s (the stop hook's 60 s limit minus its lock wait and live head read): a function every git read and
 * gh call asks anew, getting at most one bound and never more than what is left (1 ms once spent: the call is cut at once) */
const budget = (ms = readMs()) => { const end = Date.now() + 32000; return () => Math.max(1, Math.min(ms, end - Date.now())); };

/** checks.json's greens by sha: throws when the file is unreadable; a missing file has none. EBUSY and EPERM retry a few times */
function greensOf(ctx) {
  const dir = trustDir(ctx.root);
  if (!dir) throw new Error("checks.json: no git checkout");
  const file = path.join(dir, "checks.json");
  let text;
  for (let tries = 0; ; tries++) {
    try { text = fs.readFileSync(file, "utf8"); break; } catch (error) {
      if (error.code === "ENOENT") return {};
      if (!["EBUSY", "EPERM"].includes(error.code) || tries >= 4) throw new Error(`checks.json: ${error.code || error.message}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error("checks.json: bad JSON"); }
  const all = { ...(parsed?.greens && typeof parsed.greens === "object" ? parsed.greens : {}) };
  if (parsed?.sha && !all[parsed.sha]) all[parsed.sha] = parsed;
  return retainLanes(all, ctx.store.config?.state);
}

const facts = (ctx, id) => { const refs = [String(id), refOf(id, ctx.store.clone())]; return Facts.readFacts(ctx.store.factsFile).facts.filter((one) => refs.includes(String(one.story))); };

/** The story was built: a built fact, or a builder's or Codex's stop (a tests-written fact alone does not count) */
const triggered = (list) => list.some((one) => one.kind === "built" || (one.kind === "agent-stopped" && BUILDS.includes(one.data?.role)));

/** Built as recordBuilt tests it, in every mode: a non-merge commit with a code file up to `sha`; a read that failed or was cut: built
 * (the check is asked); a repository with no base branch to compare with: not built, as recordBuilt cannot tell either */
function codeAt(ctx, sha, timeout = budget()) {
  const { branchCommits, isCodeFile } = require("../checks/feature-tests");
  try { return branchCommits(ctx.root, ctx.store, sha, { timeout }).some((one) => !one.merge && one.files.some((file) => isCodeFile(file, ctx.store.config))); } catch (error) { return !/^base branch not found/.test(error.message); }
}

module.exports = { BUILDS, readMs, budget, greensOf, facts, triggered, codeAt };
