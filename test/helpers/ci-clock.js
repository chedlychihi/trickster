// A fake clock for the GitHub route's wait in a CLI process (test/merge/ci-route-merge.test.js): a 15 s setTimeout fires at
// once and moves Date.now 15 s on; `p.waits()` counts them; a wait that never ends exits 97.
const fs = require("node:fs");
const path = require("node:path");

/** Runs inside the CLI process; `on(n, tools)` is called at the n-th 15 s wait */
function fastClock(p, on = () => {}) {
  const preload = path.join(p.dir, "fast clock.js");
  fs.writeFileSync(preload, `const fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");
const file = process.env.FAKE_GH_FILE, timer = global.setTimeout, now = Date.now;
const inRemote = (...argv) => execFileSync("git", ["--git-dir", process.env.FAKE_GH_REMOTE, ...argv], { encoding: "utf8", windowsHide: true,
  env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test" } }).trim();
const tools = {
  checks: (list) => fs.writeFileSync(file + ".checks", JSON.stringify({ 1: list })),
  green: () => tools.checks(${JSON.stringify(both())}),
  mark: (name) => fs.writeFileSync(file + name, ""),
  moveBase: () => { const before = inRemote("rev-parse", "refs/heads/main"); inRemote("update-ref", "refs/heads/main", inRemote("commit-tree", before + "^{tree}", "-p", before, "-m", "moved")); },
  moveHead: () => { const prs = JSON.parse(fs.readFileSync(file, "utf8")); prs[0].headRefOid = "b".repeat(40); prs[0].stale = true; fs.writeFileSync(file, JSON.stringify(prs)); },
  lock: () => fs.appendFileSync(file + ".locked", String(fs.existsSync(${JSON.stringify(path.join(p.main, ".git", "trickster", "merge"))})) + " "),
};
const on = ${on.toString()};
let skipped = 0, waits = 0;
Date.now = () => now() + skipped;
global.setTimeout = (done, ms, ...args) => {
  if (ms === 15000) {
    skipped += ms; waits += 1;
    if (waits > 600) process.exit(97);
    fs.appendFileSync(file + ".waits", "w");
    on(waits, tools);
    ms = 0;
  }
  return timer(done, ms, ...args);
};
`);
  p.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ""} --require ${JSON.stringify(preload.replace(/\\/g, "/"))}`.trim();
  p.waits = () => (fs.existsSync(`${p.file}.waits`) ? fs.readFileSync(`${p.file}.waits`, "utf8").length : 0);
}

/** The two required check runs of the generated workflow, in `bucket` */
const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];
const LINK = "https://github.com/acme/shop/actions/runs/1/job/2";
const run = (name, bucket = "pass", extra = {}) => ({ name, bucket, workflow: "trickster-ci", event: "pull_request", link: LINK, ...extra });
const both = (bucket = "pass") => NAMES.map((name) => run(name, bucket));

module.exports = { fastClock, NAMES, LINK, run, both };
