#!/usr/bin/env node
// gate-lane.js, plus: a file `move-base` in the tree it runs in makes the lane push one commit on the remote's base, once per
// project (a push to main while the merge gate runs; #870 Test plan 8). The remote is found through the `url.<path>.insteadOf`
// that test/helpers/ship.js sets, so the PR's tree needs to name nothing.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

if (fs.existsSync("move-base")) {
  const common = path.resolve(execFileSync("git", ["rev-parse", "--git-common-dir"], { encoding: "utf8" }).trim());
  const marker = path.join(common, "base-moved");
  if (!fs.existsSync(marker)) {
    const line = execFileSync("git", ["config", "--get-regexp", "^url\\..*\\.insteadof$"], { encoding: "utf8" }).trim().split("\n")[0];
    const remote = line.replace(/^url\./, "").replace(/\.insteadof .*$/i, "");
    const inRemote = (...argv) => execFileSync("git", ["--git-dir", remote, ...argv], { encoding: "utf8", windowsHide: true,
      env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test" } }).trim();
    const before = inRemote("rev-parse", "refs/heads/main");
    inRemote("update-ref", "refs/heads/main", inRemote("commit-tree", `${before}^{tree}`, "-p", before, "-m", "moved while gated"));
    fs.writeFileSync(marker, "1");
  }
}
require("./gate-lane.js");
