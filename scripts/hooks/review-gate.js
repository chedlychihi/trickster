// #420 Part 1 (docs/specs/faster-stories.md, Spec values 1-4): a card-reviewer or security-reviewer starts on a built story
// run `trickster check --light` in the worktree, then the reviewers: the head needs a green in checks.json; the judge's approval hold
// (agent-gates.js) asks the same. checks.json is read here, read-only (never `readJson`, which moves a bad file aside).
// Tests: test/journeys/review-gate.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Facts = require("../story/facts");
const { refOf } = require("../story/clone");
const { trustDir } = require("../lib/main-checkout");
const { retainLanes } = require("../lib/retention");

const GATED = ["card-reviewer", "security-reviewer"];
const BUILDS = ["builder", "codex"];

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

/** { head } of refs/heads/<branch> only (never a tag or HEAD), or null when it does not resolve */
function headOf(ctx, branch) {
  if (!/^[\w./][\w./-]*$/.test(branch)) return null;
  try { return execFileSync("git", ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}^{commit}`], { cwd: ctx.root, encoding: "utf8", windowsHide: true, timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim().toLowerCase() || null; } catch { return null; }
}

/** Whether the judge holds an APPROVED at `sha`: the story was built and no green is saved at that full sha (unreadable = none) */
function holdsApproval(ctx, id, role, sha) {
  if (!GATED.includes(role) || !triggered(facts(ctx, id))) return false;
  try { return !Object.hasOwn(greensOf(ctx), sha); } catch { return true; }
}

/**
 * The start of a reviewer: null (not gated or nothing to judge), { head } (allowed on that head), { failed } (unreadable
 * checks.json: allowed, a hook-failed fact) or { refused } (the refusal text)
 */
function atStart(ctx, { role, story, prompt }) {
  if (!GATED.includes(role)) return null;
  const list = facts(ctx, story.id);
  if (!triggered(list)) return null;
  const card = /card on story #(\d+), branch ([\w./-]*[\w-])/i.exec(prompt);
  const brief = card && Number(card[1]) === story.id ? card[2] : null;
  const lastBranch = (kinds, roles) => list.findLast((one) => kinds.includes(one.kind) && (!roles || roles.includes(one.data?.role)) && one.data?.branch)?.data.branch || null;
  const built = lastBranch(["built"]);
  const branch = brief || built || lastBranch(["agent-started"], BUILDS);
  if (!branch) return null;
  const { base, protected: guarded = [] } = ctx.store.config.branches || {};
  // the base, a protected branch or HEAD, however spelled (case, `refs/heads/`, `heads/`)
  const plain = (name) => String(name).replace(/^(?:refs\/)?heads\//i, "").toLowerCase();
  if (plain(branch) === "head" || [base, ...guarded].some((one) => one && plain(one) === plain(branch))) return { refused: `#${story.id} brief names ${branch}, the base, a protected branch or HEAD: the reviewers start on the story's own branch` };
  const head = headOf(ctx, branch);
  if (!head) return null; // no such branch: the judge's approval hold still applies at the stop
  const own = built || lastBranch(["agent-started"], BUILDS);
  if (own && branch !== own) return { refused: `#${story.id} brief names ${branch}, built fact says ${own}` };
  let greens;
  try { greens = greensOf(ctx); } catch (error) { return { head, failed: error.message }; }
  if (!Object.hasOwn(greens, head)) return { refused: `#${story.id} head ${head.slice(0, 9)} on ${branch} has no green \`trickster check --light\`: run \`trickster check --light\` in the worktree, then the reviewers` };
  return { head };
}

module.exports = { atStart, holdsApproval, headOf };
