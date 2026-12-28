// `trickster story catch-up --merged <sha>` (Contract 3, story #742): after a merge, brings each open story
// branch (in its worktree) up to the base its PR targets with syncBase(..., { abort: true }). Never pushes; a conflict is aborted and
// named, a dirty worktree or a merge in progress is left alone. Settings: merge.syncMax, merge.syncScope, merge.syncTimeoutSeconds.
// Tests: test/story/catch-up.test.js, test/story/catch-up-wait.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("./context");
const { syncBase } = require("./base");
const { remoteBase } = require("../lib/branches");
const { prsByBranch } = require("../lib/gh");
const { isOpen } = require("../story/planner");

const short = (sha) => sha.slice(0, 9);
const tryGit = (root, ...args) => { try { return git(root, ...args); } catch { return null; } };
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** The worktree of each branch → Map(branch → real path), from `git worktree list --porcelain` */
function worktrees(root) {
  const found = new Map();
  let dir = null;
  for (const line of String(tryGit(root, "worktree", "list", "--porcelain") || "").split(/\r?\n/)) {
    if (line.startsWith("worktree ")) dir = line.slice(9);
    else if (line.startsWith("branch refs/heads/") && dir) found.set(line.slice(18), fs.realpathSync.native(dir));
  }
  return found;
}

/** Fetch each base until one holds `sha` (or `seconds` pass): the bases that do, [] when none */
function waitFor(root, bases, sha, seconds) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const held = [...bases].filter((base) => {
      tryGit(root, "fetch", "--quiet", "origin", `refs/heads/${base}:${remoteBase(base)}`);
      return tryGit(root, "merge-base", "--is-ancestor", sha, remoteBase(base)) !== null;
    });
    if (held.length || Date.now() >= deadline) return held;
    pause(1000);
  }
}

/** → the exit code: 0 synced, skipped or in conflict; 1 when no base holds the sha; 2 when a worktree was dirty */
function catchUp(store, { merged, env = process.env, out = console.log, err = console.error } = {}) {
  if (!/^[0-9a-f]{7,64}$/i.test(merged || "")) { err("Usage: trickster story catch-up --merged <sha>"); return 1; }
  const { syncMax = 6, syncScope = "touching", syncTimeoutSeconds = 60 } = store.config.merge || {};
  const none = syncScope === "none"; // #866: no open branch is brought up to the base
  const root = store.root, baseOf = store.config.branches.base;
  const read = none ? null : prsByBranch(root, env, { unread: true }), prs = read || new Map(), trees = worktrees(root); // gh unread: no PR is known, and the claim guard says so
  const stories = store.read().items.filter((item) => !none && isOpen(item) && item.link?.branch).sort((a, b) => a.id - b.id)
    .map((item) => ({ item, branch: item.link.branch, pr: prs.get(item.link.branch) || { base: baseOf, state: "OPEN" } }));
  const held = waitFor(root, new Set(stories.map((one) => one.pr.base).concat(baseOf)), merged, syncTimeoutSeconds);
  // #1172: the waiting specs this merge touches are named, whatever syncScope says
  const full = held.length && tryGit(root, "rev-parse", "--verify", `${merged}^{commit}`);
  if (full) require("../story/stale-specs").rechecked(store, full.trim()).forEach((line) => out(line));
  if (none) { out("skipped: syncScope none"); return 0; }
  if (!held.length) { err(`catch-up: origin/${baseOf} does not hold ${short(merged)} after ${syncTimeoutSeconds} s; nothing synced`); return 1; }
  const files = syncScope === "all" ? null : String(tryGit(root, "diff", "--name-only", `${merged}^`, merged) || "").split(/\r?\n/).filter(Boolean);
  const overlap = files ? require("../story/overlap").scan(store, 0, files, { env, prs, prsUnread: !read, exact: true }) : null;
  const freed = new Set(stories.filter((one) => one.item.freed).map((one) => one.item.id));
  const touching = overlap ? new Set([...overlap.hits, ...overlap.drafts.filter((hit) => !freed.has(hit.other))].map((hit) => hit.other)) : null;
  let updated = 0, conflicts = 0, tried = 0, dirty = false;
  for (const { item, branch, pr } of stories) {
    const line = (text) => out(`#${item.id} ${text}`);
    if (!held.includes(pr.base)) continue; // this merge did not move that base
    if (pr.state !== "OPEN") { line("skipped: PR closed"); continue; }
    const tree = trees.get(branch);
    if (!tree) { line("skipped: no worktree"); continue; }
    if (touching && !touching.has(item.id)) { line("skipped: no file in common with the merge"); continue; }
    if (fs.existsSync(path.resolve(tree, tryGit(tree, "rev-parse", "--git-path", "MERGE_HEAD") || "MERGE_HEAD"))) { line("skipped: merge in progress"); continue; }
    if (tryGit(tree, "status", "--porcelain")) { line("left alone: dirty worktree"); dirty = true; continue; }
    if (tried >= syncMax) { line(`not synced: merge.syncMax ${syncMax} reached (ship syncs it later)`); continue; }
    tried += 1;
    const before = git(tree, "rev-parse", "HEAD");
    let result;
    try { result = syncBase(tree, pr.base, { abort: true }); } catch (error) { line(`failed: ${error.message.split("\n")[0]}`); continue; }
    if (result.conflicts) { conflicts += 1; line(`conflict: ${result.conflicts.join(", ")}`); continue; }
    updated += 1;
    line(result.behind ? `updated ${short(before)}..${short(git(tree, "rev-parse", "HEAD"))}` : "up to date");
  }
  out(`base moved: ${updated} ${updated === 1 ? "branch" : "branches"} updated, ${conflicts} ${conflicts === 1 ? "conflict" : "conflicts"}`);
  return dirty ? 2 : 0;
}

module.exports = { catchUp };
