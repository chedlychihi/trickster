// Reads shared by review-gate.js and review-settle.js (#715): checks.json (read only, never `readJson`: it moves a bad file aside),
// the story's facts, built or not, the bound of every gh and git read. Tests: test/journeys/review-gate.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Facts = require("../story/facts");
const { refOf } = require("../story/clone");
const { trustDir } = require("../lib/main-checkout");
const { retainLanes } = require("../lib/retention");

const BUILDS = ["builder", "codex"];
/** The bound of every gh call and git read of the review path: 8 s, TRICKSTER_REVIEW_READ_MS (the tests' seam) */
const readMs = () => (Number(process.env.TRICKSTER_REVIEW_READ_MS) > 0 ? Number(process.env.TRICKSTER_REVIEW_READ_MS) : 8000);
/** The bound of the GitHub read of a verdict's PR head (#858): 30 s, its own unit (the env key moves only the git bound) */
const ghReadMs = () => 30000;
/** The stop hook's anchor (#858): every read of that stop ends 38 s after it (hook limit 60 s) */
let anchor = null;
const anchorAt = (at) => { anchor = at; };
/** One read budget: 38 s from the anchor, else 32 s from now; a function each read asks anew: at most one bound, never more than is left (1 ms once spent) */
const budget = (ms = readMs()) => { const end = anchor === null ? Date.now() + 32000 : anchor + 38000; return () => Math.max(1, Math.min(ms, end - Date.now())); };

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

/** Built as recordBuilt tests it: a non-merge commit with a code file up to `sha`; a failed or cut read: built (the check is asked); no base branch: not built */
function codeAt(ctx, sha, timeout = budget()) {
  const { branchCommits, isCodeFile } = require("../checks/feature-tests");
  try { return branchCommits(ctx.root, ctx.store, sha, { timeout }).some((one) => !one.merge && one.files.some((file) => isCodeFile(file, ctx.store.config))); } catch (error) { return !/^base branch not found/.test(error.message); }
}

module.exports = { BUILDS, readMs, ghReadMs, anchorAt, budget, greensOf, facts, triggered, codeAt };
