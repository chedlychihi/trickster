// A real first `Tests first:` commit on `branch` in the project's worktree (#997: a tests-written line is judged against its
// branch, so fixtures cannot send a made-up commit) → the fact line the test-writer reports. The worktree starts on an empty
// feature/x: that branch gets the commit itself, any other branch is made from it and the worktree goes back. A project whose
// base branch (config `branches.base`) does not exist yet gets it at the starting commit.
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./project");

function testsLine(p, branch = "feature/x", failing = 3) {
  const was = gitIn(p.wt, "branch", "--show-current").trim();
  const base = require("../../scripts/lib/config").loadConfig(p.main).branches.base;
  try { gitIn(p.wt, "rev-parse", "--verify", "--quiet", base); } catch { gitIn(p.wt, "branch", base); }
  if (branch !== was) gitIn(p.wt, "switch", "-q", "-c", branch);
  fs.mkdirSync(path.join(p.wt, "test"), { recursive: true });
  fs.writeFileSync(path.join(p.wt, "test", "cart.test.js"), "// failing\n");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "Tests first: cart (failing)");
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  if (branch !== was) gitIn(p.wt, "switch", "-q", was);
  return `fact: tests-written branch=${branch} commit=${sha} failing=${failing}`;
}

module.exports = { testsLine };
