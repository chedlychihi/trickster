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
const { GITHUB } = require("./ci-hosted");
const { savedPin, publicEnv, flowFiles } = require("./ci-flow");
const { fastClock, both } = require("./ci-clock");
const { gtrain } = require("./github-train");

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

/**
 * `config`: more config keys; `worktree: false` makes no folder for the story; `prs`: the PRs (each a story with its
 * folder, `p.treeOf(n)`); `github`: the GitHub route (prGate.ci "github", saved pin, green runs); `dev`: the dev channel (with `github`: on its route), so the merge puts a Version commit on the PR's branch; `train`: the GitHub merge train's fixture
 */
function cleaning(t, { config = {}, worktree = true, prs = 1, github = false, dev = false, ghTrain = false, template } = {}) {
  const hub = github || ghTrain;
  const extra = { devEnv: { linkDirs: ["node_modules"], worktreeRoot: "../trees é" }, ...(template ? { template } : {}), ...config };
  const list = Array.isArray(prs) ? prs : Array.from({ length: prs }, () => ({}));
  prs = list.length;
  let p;
  if (ghTrain) p = gtrain(t, list, { dev, ...extra });
  else p = train(t, list, { dev, ...(hub ? { prGate: GITHUB, base: flowFiles() } : {}), ...extra });
  if (hub && !ghTrain) {
    savedPin(p.main);
    Object.assign(p.env, publicEnv());
    put(p.dir, "github.json.statuses", "{}");
    put(p.dir, "github.json.checks", JSON.stringify(Object.fromEntries(list.map((one, at) => [at + 1, both()]))));
    fastClock(p);
  }
  put(p.main, "node_modules/marker.txt", "main's own\n");
  fs.mkdirSync(path.join(p.main, ".git", "info"), { recursive: true });
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "node_modules\n.env\nlinked-out\n");
  for (let n = 1; n <= prs; n += 1) {
    const set = p.run("story", ["set", String(n), "--pr", String(n)]);
    if (set.status !== 0) throw new Error(`story set: ${set.stderr}`);
  }
  p.say = say;
  p.treeOf = (n) => path.join(p.dir, n === 1 ? "story é" : `story ${n} é`);
  p.tree = p.treeOf(1);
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
    for (let n = 1; n <= prs; n += 1) {
      p.git("worktree", "add", "-q", p.treeOf(n), `feature/pr${n}`);
      fs.symlinkSync(path.join(p.main, "node_modules"), path.join(p.treeOf(n), "node_modules"), "junction");
    }
  }
  /** a teammate's commit on PR #n's branch, pushed before the merge (approved at its head); the local branch does not have it */
  p.teammate = (n = 1) => {
    const head = p.heads[n - 1], sha = p.git("commit-tree", `${head}^{tree}`, "-p", head, "-m", "a teammate's commit").trim();
    p.git("push", "-q", "origin", `${sha}:refs/heads/feature/pr${n}`);
    p.fact(n, "approved", "reviewer", { sha });
    return sha;
  };
  /** the git starts of the CLI children (file `git-starts.log`, one JSON list per start): a preload wraps child_process; `p.starts()` reads them */
  p.countGit = () => {
    const preload = path.join(p.dir, "count git.js"), log = path.join(p.dir, "git-starts.log");
    fs.writeFileSync(preload, `const cp = require("node:child_process"), fs = require("node:fs");
for (const name of ["execFileSync", "spawnSync", "execFile", "spawn"]) {
  const real = cp[name];
  cp[name] = function (file, args) {
    if (/(^|[\\\\/])git(\\.exe)?$/i.test(String(file))) fs.appendFileSync(${J(log)}, JSON.stringify(Array.isArray(args) ? args : []) + "\\n");
    return real.apply(this, arguments);
  };
}
`);
    p.env.NODE_OPTIONS = `${p.env.NODE_OPTIONS || ""} --require ${J(preload.replace(/\\/g, "/"))}`.trim();
    p.starts = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
  };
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
