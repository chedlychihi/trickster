#!/usr/bin/env node
// A lane for the merge-gate and approval tests: `gate-lane.js <name> <dir>` logs one JSON line per run to
// <git common dir>/lane-runs.log (the folder a worktree of the project shares with its main checkout, so a test reads
// what ran, where, and what the lane could see, `seen`: the files under <dir>), and fails when a file under <dir> holds the word BROKEN.
// A file `lock-ref` in the folder it runs in makes it lock the private merge refs, so their removal fails; `hold` and
// `move-head` (below) keep a merge train running or push a PR's branch while it is gated (test/merge/merge-train-journey.test.js).
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const [name, dir = "."] = process.argv.slice(2);
const common = path.resolve(execFileSync("git", ["rev-parse", "--git-common-dir"], { encoding: "utf8" }).trim());
fs.appendFileSync(path.join(common, "lane-runs.log"), `${JSON.stringify({ lane: name, cwd: process.cwd(),
  secret: Boolean(process.env.GATE_SECRET), shared: fs.existsSync("shared"),
  seen: fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map((one) => String(one).replace(/\\/g, "/")).sort() : [] })}\n`);
if (fs.existsSync("lock-ref")) {
  const refs = path.join(common, "refs", "trickster-merge");
  if (fs.existsSync(refs)) for (const ref of fs.readdirSync(refs)) fs.writeFileSync(path.join(refs, `${ref}.lock`), "");
}
// A file `hold`: the lane writes <common>/lane-held and waits (60 s at most) for <common>/lane-release (a train kept running)
if (fs.existsSync("hold") && !fs.existsSync(path.join(common, "lane-release"))) {
  fs.writeFileSync(path.join(common, "lane-held"), String(process.pid));
  const end = Date.now() + 60000;
  while (!fs.existsSync(path.join(common, "lane-release")) && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
}
// A file `move-head` ({ remote, branch }): once per project, a commit is pushed on that branch (a push while in a train)
if (fs.existsSync("move-head") && !fs.existsSync(path.join(common, "moved-head"))) {
  const { remote, branch } = JSON.parse(fs.readFileSync("move-head", "utf8"));
  const inRemote = (...argv) => execFileSync("git", ["--git-dir", remote, ...argv], { encoding: "utf8", windowsHide: true,
    env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test" } }).trim();
  const before = inRemote("rev-parse", `refs/heads/${branch}`);
  const moved = inRemote("commit-tree", `${before}^{tree}`, "-p", before, "-m", "pushed while in the train");
  inRemote("update-ref", `refs/heads/${branch}`, moved, before);
  fs.writeFileSync(path.join(common, "moved-head"), moved);
}
const broken = (folder) => fs.existsSync(folder) && fs.readdirSync(folder, { withFileTypes: true }).some((entry) => {
  const full = path.join(folder, entry.name);
  return entry.isDirectory() ? broken(full) : fs.readFileSync(full, "utf8").includes("BROKEN");
});
if (broken(dir)) { console.error(`lane ${name}: BROKEN found under ${dir}`); process.exitCode = 1; }
