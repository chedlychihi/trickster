// #1142 Part D (docs/specs/workflow-gaps-run-21-12-hook-caller-iden.md values 7, 8): a story agreed on a shared docs branch (links.sharedBranch)
// gets its own branch at `card brief`: cut from origin/<base>, the story's spec files copied from the shared branch as its first commit
// (`Spec: <title> (<ref>)`), built with git plumbing and a temp index so no checkout moves. The link then moves with a note (typedSet).
// Tests: test/story/gaps-run-21-12-links.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { sharedBranch } = require("./links");
const { branchName, refOf } = require("./clone");
const { unseen } = require("../lib/commit-words");

/** One git call (argument array); throws the first line of its error */
function git(root, args, { env, input } = {}) {
  const done = spawnSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 20000, input, env: { ...process.env, ...env } });
  if (done.error || done.status !== 0) throw new Error(String(done.error?.message || done.stderr || `git ${args[0]} failed`).trim().split("\n")[0]);
  return done.stdout.trim();
}
const exists = (root, ref) => { try { git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]); return true; } catch { return false; } };

/** The story with its own branch: unchanged when it is not on a shared branch; throws a one-line reason when the own branch cannot be made */
function moveOwn(store, item) {
  if (!sharedBranch(item, store)) return item;
  const root = store.root, shared = item.link.branch, base = store.config.branches?.base || "main";
  const from = [shared, `origin/${shared}`].find((ref) => exists(root, ref));
  const cut = [`origin/${base}`, base].find((ref) => exists(root, ref));
  if (!from || !cut) throw new Error(`the shared branch ${shared} or the base ${base} is not readable here`);
  const own = branchName(item, store.clone(), store.config.branches.prefixes, store.kinds);
  if (!exists(root, own)) {
    const files = new Set(), seen = new Set();
    let headed = "";
    try { headed = git(root, ["grep", "-n", "-z", "-E", "^# ", from, "--", "docs/specs/"]); } catch (error) { if (git(root, ["ls-tree", from, "--", "docs/specs/"])) throw error; } // no spec folder there: none
    for (const line of headed.split("\n")) {
      const [name, , text] = line.split("\0");
      const file = name?.startsWith(`${from}:`) ? name.slice(from.length + 1) : null;
      if (!file || !/^docs\/specs\/[^/]+\.md$/.test(file) || seen.has(file)) continue;
      seen.add(file);
      if (require("./specs").ownersOf(text).includes(item.id)) files.add(file);
    }
    if (!files.size) return item; // #1512: a branch named by hand that holds no spec of the story is its own already
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-own-branch-")), env = { GIT_INDEX_FILE: path.join(dir, "index") };
    try {
      git(root, ["read-tree", cut], { env });
      for (const file of files) git(root, ["update-index", "--add", "--cacheinfo", `100644,${git(root, ["rev-parse", `${from}:${file}`])},${file}`], { env });
      const words = unseen(require("../lib/main-checkout").mainCheckout(root), { subject: `Spec: ${item.title} (${refOf(item.id, store.clone())})` });
      if (words.refused) console.log(`commit rule refused both forms, committed as chore: ${words.refused}`);
      const commit = git(root, ["commit-tree", git(root, ["write-tree"], { env }), "-p", cut, "-m", words.message]);
      git(root, ["update-ref", `refs/heads/${own}`, commit, ""]);
    } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
  }
  const done = require("./typed-set").typedSet(store, item.id, { branch: own }, { by: "claude" });
  if (done.error) throw new Error(done.error);
  return done.item;
}

module.exports = { moveOwn };
