// Collection compares actual file bytes, including untracked binary files and deletions; never follows a link.
// The job clone's .git/config is the agent's to write: every git call here turns off what it could make git run
// (hooks, fsmonitor, an external diff or textconv).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { scrubEnvironment } = require("../lanes/environment");

let noHooks;
/** An empty folder for core.hooksPath, made once per process and removed at its exit */
function emptyHooks() {
  if (!noHooks) {
    noHooks = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-no-hooks-"));
    process.on("exit", () => fs.rmSync(noHooks, { recursive: true, force: true }));
  }
  return noHooks;
}
const safe = () => ["--no-replace-objects", "-c", "core.autocrlf=false", "-c", "core.fsmonitor=false", "-c", `core.hooksPath=${emptyHooks()}`, "-c", "diff.external="];

function git(root, args, options = {}) {
  return execFileSync("git", [...safe(), ...args], { cwd: root, encoding: "utf8", windowsHide: true,
    env: scrubEnvironment(process.env, ["GIT_OPTIONAL_LOCKS"]), stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, ...options });
}

function snapshot(root) {
  const names = git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0").filter(Boolean);
  const files = new Map();
  for (const name of new Set(names)) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    // All ancestors as well as the leaf: a changed parent must never redirect a read outside the clone.
    let part = root;
    for (const segment of name.split("/")) {
      part = path.join(part, segment);
      if (fs.lstatSync(part).isSymbolicLink()) throw new Error(`Job tree contains a link: ${name}`);
    }
    if (!fs.lstatSync(file).isFile()) throw new Error(`Job tree contains a non-file (submodules are unsupported): ${name}`);
    files.set(name, fs.readFileSync(file));
  }
  return files;
}

function sameTree(left, right) {
  const names = new Set([...left.keys(), ...right.keys()]);
  const different = [...names].filter((name) => !left.get(name)?.equals(right.get(name) || Buffer.alloc(0)) || !right.has(name));
  if (different.length) throw new Error(`Patches do not match the job working tree byte for byte: ${different.join(", ")}`);
}

function clone(root, target, base, branch, start = base) {
  // run from the target's parent, never inside `root`: its config is not read; a clone copies no config, info or hooks
  git(path.dirname(target), ["clone", "--no-hardlinks", "--no-checkout", "--", root, target]);
  git(target, ["checkout", "-B", branch, start]);
  for (const key of ["user.name", "user.email"]) {
    const value = git(root, ["config", "--get", key]).trim();
    if (value) git(target, ["config", key, value]);
  }
  git(target, ["config", "commit.gpgsign", "false"]);
}

// What git itself changes in a clone (objects, refs, logs, the index, FETCH_HEAD and the like): left out of the print
const MOVING = new Set(["objects", "refs", "logs", "index", "packed-refs"]);

/**
 * A SHA-256 of the job clone's own git setup: every entry under .git but what git itself moves, so any new
 * config-bearing file changes it. A .git that is not a real folder, or one with commondir or gitdir (they send git's
 * config lookup elsewhere), is refused.
 */
function gitPrint(worktree) {
  const dir = path.join(worktree, ".git");
  if (!fs.existsSync(dir) || !fs.lstatSync(dir).isDirectory()) throw new Error("the job changed its own git config: review by hand (.git is not a folder)");
  for (const name of ["commondir", "gitdir"]) if (fs.existsSync(path.join(dir, name))) throw new Error(`the job changed its own git config: review by hand (.git/${name})`);
  const hash = require("node:crypto").createHash("sha256");
  const add = (rel) => {
    const file = path.join(dir, rel);
    const stat = fs.lstatSync(file);
    if (stat.isDirectory()) { for (const name of fs.readdirSync(file).sort()) add(path.join(rel, name)); return; }
    hash.update(`${rel.replace(/\\/g, "/")}\0`).update(stat.isFile() ? fs.readFileSync(file) : `link ${fs.readlinkSync(file)}`).update("\0");
  };
  for (const name of fs.readdirSync(dir).sort()) if (!MOVING.has(name) && !/^(COMMIT_EDITMSG|AUTO_MERGE|MERGE_\w+|\w+_HEAD)$/.test(name)) add(name);
  return hash.digest("hex");
}

/**
 * The job clone's real head: the base itself, or a chain of merges of `<main>` (as the source repo has it) on it,
 * each with the tree git's own merge of its parents gives. Any other commit: the refusal.
 */
function jobHead(job, main, source) {
  // the trusted base shas come from the source repo: the job clone's own refs are the agent's to write
  const trusted = [`refs/remotes/origin/${main}`, `refs/heads/${main}`].flatMap((ref) => { try { return [git(source, ["rev-parse", "--verify", `${ref}^{commit}`]).trim()]; } catch { return []; } });
  const head = git(job.worktree, ["rev-parse", "HEAD"]).trim();
  const hold = new Error(`Job HEAD moved since start; review its commits before collection. ${wayOut(job.id)}`);
  if (head === job.base) return head;
  const rows = git(job.worktree, ["rev-list", "--first-parent", "--parents", `${job.base}..${head}`]).split(/\r?\n/).filter(Boolean).map((line) => line.split(" "));
  const ok = (cmd) => { try { return git(job.worktree, cmd); } catch { return null; } };
  // #1184: asked of the source repo: the job clone's grafts and objects are the agent's, and a commit the source lacks refuses
  const inSource = (commit, tip) => { try { git(source, ["merge-base", "--is-ancestor", commit, tip]); return true; } catch { return false; } };
  if (rows.at(-1)?.[1] !== job.base) throw hold;
  for (const [sha, first, second, ...more] of rows) {
    if (!second || more.length || !trusted.some((one) => inSource(second, one))) throw hold;
    const merged = ok(["merge-tree", "--write-tree", first, second])?.split("\n")[0].trim();
    if (!merged || merged !== git(job.worktree, ["rev-parse", `${sha}^{tree}`]).trim()) throw hold;
  }
  return head;
}

/** Refuses a job whose clone's git setup differs from the one recorded at `run` (it could make git run its code) */
function checkGitSetup(job) {
  if (!job.gitPrint || gitPrint(job.worktree) !== job.gitPrint) throw new Error("the job changed its own git config: review by hand");
}

/**
 * The job's diff, without running git in the job clone (its config could name filters, which no flag turns off): its
 * files as bytes (snapshot: ls-files and fs reads), laid over a fresh clone at the base, staged and diffed there.
 */
function readChanges(job, read) {
  checkGitSetup(job);
  const files = snapshot(job.worktree);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-changes-"));
  try {
    const stage = path.join(tmp, "clone");
    clone(job.worktree, stage, job.base, job.branch);
    for (const name of snapshot(stage).keys()) if (!files.has(name)) fs.unlinkSync(path.join(stage, name));
    for (const [name, bytes] of files) {
      fs.mkdirSync(path.dirname(path.join(stage, name)), { recursive: true });
      fs.writeFileSync(path.join(stage, name), bytes);
    }
    git(stage, ["add", "-A", "-f"]);
    return read(stage);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const changes = (job) => readChanges(job, (stage) => git(stage, ["diff", "--cached", "--binary", "--no-ext-diff", "--no-textconv", job.base]) || "No changes.");

/** File names come from NUL-delimited numstat, never the quoted headers; both git reads use the same staged bytes. */
function changeSet(job) {
  return readChanges(job, (stage) => {
    const args = ["diff", "--cached", "--no-renames", "--no-ext-diff", "--no-textconv", job.base];
    const text = git(stage, [...args, "--binary"]);
    const diffs = text.split(/(?=^diff --git )/m).filter(Boolean);
    return git(stage, [...args, "--numstat", "-z"]).split("\0").filter(Boolean).map((line, at) => {
      const [, added, removed, name] = /^(\d+|-)\t(\d+|-)\t([\s\S]*)$/.exec(line);
      const diff = diffs[at] || "";
      const kind = added === "-" ? "binary" : /^new file mode /m.test(diff) ? "new" : /^deleted file mode /m.test(diff) ? "deleted" : "changed";
      return { path: name, added: added === "-" ? 0 : Number(added), removed: removed === "-" ? 0 : Number(removed), kind, diff };
    });
  });
}

const wayOut = (id) => `Run trickster codex discard ${id} --yes, then trickster codex run ${id}`;
const bothText = (branch, tip, jobHeadSha) => `the story's branch ${branch} is at ${tip}, the job's head is ${jobHeadSha}`;
const dirtyText = (both) => `The story's checkout has uncommitted changes; ${both}. Commit or stash them, then collect again`;
/** A refusal that says its own way out */
const refusal = (message) => Object.assign(new Error(message), { wayOut: true });
const isDirty = (dir) => Boolean(git(dir, ["status", "--porcelain", "--untracked-files=no"]).trim());

/** The branch's commit in `repo`, or null when it has no such branch */
function tipOf(repo, branch) {
  try { return git(repo, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}^{commit}`]).trim(); } catch (error) {
    if (error.status !== 1) throw error;
    return null;
  }
}

/** The checkout that holds the branch; one whose folder was deleted counts as none */
function holderOf(main, branch) {
  const lines = git(main, ["worktree", "list", "--porcelain", "-z"]).split("\0");
  const at = lines.findIndex((line) => line === `branch refs/heads/${branch}`);
  const dir = at < 0 ? null : lines.slice(0, at).findLast((line) => line.startsWith("worktree "))?.slice(9);
  return dir && fs.existsSync(dir) ? dir : null;
}

/**
 * #1283 value 3: throws while an agent on the story still works: a live background command of its own, or life
 * (start, last tool, logged call) within the profile's `collectQuietMinutes`. A list that cannot be read refuses (#1184).
 */
function freeOfAgents(root, store, storyId, both) {
  const list = require("../story/worktree-below").agentsOf({ state: store.dir });
  if (!list) throw new Error(`the agent list cannot be read: ${path.join(store.dir, "agents-active.json")}`);
  const { rowsOf, listed, callsOf } = require("../story/agent-pulse");
  const now = Date.now(), rows = rowsOf(store.dir, now), calls = callsOf(store.dir);
  const limit = require("../lib/workflow-mode").profileOf(root, store.config).collectQuietMinutes;
  for (const one of list) {
    if (one.cloud || !new RegExp(`^#${storyId}(?!\\d)`).test(String(one.job))) continue;
    const seen = [one.since, one.doingAt, ...calls.filter((call) => call.agentId && call.agentId === one.agentId).map((call) => call.at)];
    const quiet = Math.max(0, Math.floor((now - Math.max(...seen.map((at) => Date.parse(at)).filter(Number.isFinite))) / 60000));
    const runs = rows.some((row) => row.agentId && row.agentId === one.agentId);
    if (runs || (listed(one, [], now) && quiet < limit)) throw new Error(`A ${one.role || "local"} agent still runs on the story (${one.job}, quiet ${quiet} min); ${both}. Wait for it to finish, then collect again`);
  }
}

/**
 * R5 (#1123): the story's branch moves to `head`, in the checkout that holds it (`merge --ff-only`) or by its ref, made
 * when missing; nothing pushed. `tip` is the branch as it was checked, `before` runs right before the move.
 * `from` is a repo with `head`.
 */
function fastForward(main, branch, from, head, jobHeadSha, storyId, { tip, before }) {
  git(main, ["fetch", "--no-tags", "--", from, head]);
  const own = tipOf(main, branch), dir = holderOf(main, branch);
  const both = bothText(branch, own, jobHeadSha);
  if (own !== tip) throw refusal(`The story's branch moved while the lanes ran; ${both}. Run trickster codex collect ${storyId} again`);
  if (dir && isDirty(dir)) throw refusal(dirtyText(both));
  before();
  if (dir) git(dir, ["merge", "--ff-only", "-q", head]);
  else git(main, ["update-ref", `refs/heads/${branch}`, head, tip || "0".repeat(head.length)]);
}

module.exports = { fastForward, freeOfAgents, git, snapshot, sameTree, clone, changes, changeSet, gitPrint, checkGitSetup, jobHead,
  tipOf, holderOf, isDirty, bothText, dirtyText, wayOut, refusal };
