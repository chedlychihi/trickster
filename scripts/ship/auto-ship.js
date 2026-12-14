// Auto-ship (#228): a card-reviewer's APPROVED (hook agents-status, SubagentStop) starts a detached
// `trickster ship --story <id>` in the builder's hand-off worktree; the ship queue orders it (queue.js). Not started:
// no shippable hand-off (the story log says to ship by hand), a PR already linked (shipped by hand or before), or a
// live ship of that branch in the queue (a resumed reviewer). Skipped (#392): another agent still works on the story, or the
// worktree has uncommitted changes, a merge, rebase, cherry-pick or revert in progress, or is on another branch. Tests: test/ship-gates.test.js, test/journeys/risky-approval.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const { trustDir } = require("../lib/main-checkout");
const { readHandoff } = require("../story/handoffs");
const { editQueue } = require("./queue");
const { readJson } = require("../lib/artifacts");

const PAUSED = ["MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD"];
const git = (cwd, args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).trim();

/** Why the hand-off worktree is not safe to ship from now, else null */
function busy(store, id, worktree, branch, except = null) {
  const agents = readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} });
  if (Array.isArray(agents) && agents.some((one) => String(one?.job ?? "").startsWith(`#${id} `) && !(except && one.agentId === except))) return `an agent is still working there; ship it after (trickster ship --story ${id})`;
  try {
    if (git(worktree, ["branch", "--show-current"]) !== branch) return "the worktree is not on that branch";
    const paused = git(worktree, ["rev-parse", "--path-format=absolute", ...PAUSED.flatMap((name) => ["--git-path", name])]).split(/\r?\n/);
    if (paused.some((one) => fs.existsSync(one)) || git(worktree, ["status", "--porcelain", "--untracked-files=no"]))
      return "the worktree has uncommitted changes or a merge in progress";
  } catch { return "the worktree has uncommitted changes or a merge in progress"; } // git cannot read it: never ship blind
  return null;
}

/** A fresh draft read; null means GitHub is unread, so the existing local ship checks decide. */
function draftOnGithub(root, branch) {
  try {
    const repo = require("./context").originRepo(root);
    const prs = require("../lib/gh").ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "open", "--head", branch,
      "--json", "headRefName,isDraft,isCrossRepository"], { cwd: root, timeout: 10000 });
    return prs?.some((one) => one.isDraft && !one.isCrossRepository && one.headRefName === branch);
  } catch { return null; }
}

/** Starts the ship of story `id` or says why not → the line for the story's log */
function autoShip(root, store, id, except = null) {
  const story = store.read().items.find((one) => one.id === id);
  if (require("../story/draft-prs").forStory(story, require("../story/view").readView(store.dir))) return "";
  if (story?.link?.pr) return `auto-ship: PR #${story.link.pr} is already linked; not shipped again`;
  const handoff = readHandoff(store.dir, id);
  if (!handoff || handoff.status === "BLOCKED" || !fs.existsSync(handoff.worktree || "") || !fs.existsSync(handoff.prBody || ""))
    return `auto-ship: no shippable hand-off saved; ship it by hand (trickster ship --story ${id})`;
  if (draftOnGithub(root, handoff.branch)) return "";
  const why = busy(store, id, handoff.worktree, handoff.branch, except); // except: the reviewer whose own verdict command asks (still running)
  if (why) return `auto-ship: ${handoff.branch} skipped: ${why}`;
  let outcome = "running";
  // Checked and reserved under the queue's lock: a second APPROVED before the ship's own start sees the reservation
  editQueue(trustDir(root), (items) => {
    if (items.some((item) => item.branch === handoff.branch)) return items;
    const log = fs.openSync(path.join(store.dir, `auto-ship-${id}.log`), "w");
    let child;
    try {
      // TRICKSTER_AUTO_SHIP_EXEC: the tests' seam for a spawn that fails
      child = spawn(process.env.TRICKSTER_AUTO_SHIP_EXEC || process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "ship", "--title", story?.title || `Story ${id}`,
        "--body", handoff.prBody, "--story", String(id)], { cwd: handoff.worktree, env: require("../lib/own-temp").putBack({ ...process.env }), detached: true, stdio: ["ignore", log, log], windowsHide: true, shell: false });
      child.on("error", () => {}); // a failed spawn has no pid (below); its error event must not crash the hook
      child.unref();
    } finally { fs.closeSync(log); }
    if (!child.pid) { outcome = "failed"; return items; }
    outcome = "started";
    return [...items, { id: `auto-ship-${child.pid}`, pid: child.pid, branch: handoff.branch, at: new Date().toISOString() }];
  });
  if (outcome === "failed") return `auto-ship: trickster ship of ${handoff.branch} could not start; ship it by hand (trickster ship --story ${id})`;
  return outcome === "started" ? `auto-ship: trickster ship of ${handoff.branch} started (log: auto-ship-${id}.log)` : `auto-ship: a ship of ${handoff.branch} is already running`;
}

module.exports = { autoShip };
