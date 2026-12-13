// The fixture of the own-cleanup journeys (docs/specs/own-cleanup.md, part 1: values 1 to 3 and 9): the merge train's
// project (fake gh, a bare remote) with story #1 linked to PR #1 and branch feature/pr1, a worktree folder of that
// story made by plain git (the code under test makes none), main's `node_modules` linked into it, and helpers to age
// it, to merge on "GitHub" by hand and to let something happen right after `gh pr merge` (a late commit, a late push).
// Interface chosen by these tests (the spec leaves the wording): the merge prints `Cleaned up #1: worktree, branch,
// GitHub branch`, and for what stayed `Kept #1: <what> (<reason>)`; `worktree remove` says the reason on stderr.
const fs = require("node:fs");
const path = require("node:path");
const { train, say } = require("./merge-train");
const { put, read } = require("./ship");

const FAKE = path.join(__dirname, "fake-gh.js");
const J = JSON.stringify;
const old = new Date(Date.now() - 5 * 3600e3);

/** every file and folder of `dir` five hours old (links and .git folders are not followed): the "changed in the last 2 hours" wait is over */
function age(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink() || (entry.name === ".git" && entry.isDirectory())) continue;
    if (entry.isDirectory()) age(file);
    fs.utimesSync(file, old, old);
  }
  fs.utimesSync(dir, old, old);
}

/** `config`: more config keys; `worktree: false` makes no folder for the story */
function cleaning(t, { config = {}, worktree = true } = {}) {
  const p = train(t, [{}], { devEnv: { linkDirs: ["node_modules"], worktreeRoot: "../trees é" }, ...config });
  put(p.main, "node_modules/marker.txt", "main's own\n");
  fs.mkdirSync(path.join(p.main, ".git", "info"), { recursive: true });
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "node_modules\n.env\nlinked-out\n");
  const set = p.run("story", ["set", "1", "--pr", "1"]);
  if (set.status !== 0) throw new Error(`story set: ${set.stderr}`);
  p.say = say;
  p.tree = path.join(p.dir, "story é");
  p.age = (dir = p.tree) => age(dir);
  p.branches = () => p.git("for-each-ref", "--format=%(refname:short)", "refs/heads").split(/\r?\n/);
  p.remoteBranches = () => p.remoteGit("for-each-ref", "--format=%(refname:short)", "refs/heads").split(/\r?\n/);
  p.trees = () => p.git("worktree", "list", "--porcelain").split(/\r?\n/).filter((line) => line.startsWith("worktree ")).length;
  /** a builder is listed on story #1 (younger than 12 hours) */
  p.hold = () => p.run("story", ["fact", "1", "agent-started", "--force", "test setup: no tool wrote it", "--data", J({ role: "builder", branch: "feature/pr1" })]);
  /** PR #1 is merged on GitHub: its state, and the base on the remote holds its head (`move: false`: it does not, a squash) */
  p.mergedOnGitHub = ({ move = true } = {}) => {
    const prs = read(p.file), at = new Date().toISOString();
    prs[0] = { ...prs[0], state: "MERGED", mergedAt: at, closedAt: at, mergeCommit: { oid: p.heads[0] } };
    put(p.dir, "github.json", J(prs));
    if (move) p.remoteGit("update-ref", "refs/heads/main", p.heads[0]);
  };
  /** more PRs on the fake GitHub */
  p.addPrs = (...more) => put(p.dir, "github.json", J([...read(p.file), ...more]));
  if (worktree) {
    p.git("worktree", "add", "-q", p.tree, "feature/pr1");
    fs.symlinkSync(path.join(p.main, "node_modules"), path.join(p.tree, "node_modules"), "junction");
  }
  /** `body` (JS, with git(...args), remote, tree, fs) runs right after `gh pr merge` ended; later gh calls fail once <file>.down exists */
  p.afterMerge = (body) => {
    const router = path.join(p.dir, "after merge router.js");
    fs.writeFileSync(router, `const fs = require("node:fs"), { execFileSync } = require("node:child_process"), args = process.argv.slice(2);
const git = (...a) => execFileSync("git", a, { encoding: "utf8", windowsHide: true, env: { ...process.env, GIT_AUTHOR_NAME: "gh", GIT_AUTHOR_EMAIL: "gh@example.test", GIT_COMMITTER_NAME: "gh", GIT_COMMITTER_EMAIL: "gh@example.test" } }).trim();
const remote = ${J(p.remote)}, tree = ${J(p.tree)};
if (fs.existsSync(${J(p.file)} + ".down")) { process.stderr.write("fake gh: down\\n"); process.exit(1); }
if (args[0] === "pr" && args[1] === "merge") process.on("exit", () => { try { ${body} } catch (error) { fs.appendFileSync(${J(p.file)} + ".router-error", String(error)); } });
require(${J(FAKE)});
`);
    p.env.TRICKSTER_GH = router;
  };
  p.routerError = () => (fs.existsSync(`${p.file}.router-error`) ? fs.readFileSync(`${p.file}.router-error`, "utf8") : "");
  return p;
}

module.exports = { cleaning, age, J };
