// The fixture of the merge gate's tests (spec ship-merge, Test plan): a shipping project (fake gh, a bare remote) whose
// lanes are test/helpers/gate-lane.js runs, and a PR #1 of feature/x that `publish` puts on the remote the way GitHub
// does (the branch and refs/pull/1/head). `p.logs()` are the lane runs the gate made, `p.left()` what a gate left behind.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./project");
const { shipping, openPr, put } = require("./ship");

const LANE = path.join(__dirname, "gate-lane.js");
const laneOf = (name, dir, files, extra = {}) => ({ name, command: `"${process.execPath}" "${LANE}" ${name} ${dir}`, files, ...extra });
const lanesOf = () => [laneOf("docs", "docs", ["docs/**", "*.md"]), laneOf("A", "A", ["A/**"]), laneOf("B", "B", ["B/**"])];

function gating(t, extra = {}) {
  // #1307: no review unless a test asks (prGate.profiles.standard.review); strict stays "risky"
  const profiles = { ...extra.prGate?.profiles, standard: { review: "none", ...extra.prGate?.profiles?.standard } };
  const p = shipping(t, { fallbackLane: "B", ...extra, prGate: { ...extra.prGate, profiles }, lanes: extra.lanes || lanesOf() });
  const common = path.join(p.main, ".git");
  p.lane = laneOf;
  p.logs = () => (fs.existsSync(path.join(common, "lane-runs.log"))
    ? fs.readFileSync(path.join(common, "lane-runs.log"), "utf8").trim().split("\n").map(JSON.parse) : []);
  p.ran = () => p.logs().map((one) => one.lane);
  /** the branch's HEAD as GitHub shows it: pushed, refs/pull/1/head, the PR and its green local-checks status */
  p.publish = () => {
    p.push();
    const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
    gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/1/head", sha);
    openPr(p);
    return sha;
  };
  p.merged = () => p.calls().some((args) => args[0] === "pr" && args[1] === "merge");
  p.merge = (env = {}) => p.run("merge", ["1"], { env: { ...p.env, ...env } });
  p.say = (run) => `${run.stdout}\n${run.stderr}`;
  /** a commit on the base branch, pushed (the base's config and baselines are what the gate trusts) */
  p.onBase = (file, text) => {
    put(p.main, file, text); p.git("add", "-A"); p.git("commit", "-qm", `base: ${file}`); p.git("push", "-q", "origin", "main");
  };
  /** worktrees and private refs a gate left in the project */
  p.left = () => ({
    worktrees: p.git("worktree", "list", "--porcelain").split(/\r?\n/).filter((line) => line.startsWith("worktree ") && line.includes("trickster-merge-")),
    refs: p.git("for-each-ref", "--format=%(refname)", "refs/trickster-merge").split(/\r?\n/).filter(Boolean),
  });
  p.noApprovals = () => put(p.trust, "approvals.json", "{}");
  return p;
}

/** a pid that is surely dead: a child that ran to its end */
const deadPid = () => spawnSync(process.execPath, ["-e", ""], { windowsHide: true }).pid;

module.exports = { gating, laneOf, lanesOf, deadPid, ROOT };
