#!/usr/bin/env node
// A lane for the merge-gate and approval tests: `gate-lane.js <name> <dir>` logs one JSON line per run to
// <git common dir>/lane-runs.log (the folder a worktree of the project shares with its main checkout, so a test reads
// what ran, where, and what the lane could see), and fails when a file under <dir> holds the word BROKEN.
// A file `lock-ref` in the folder it runs in makes it lock the private merge refs, so their removal fails.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const [name, dir = "."] = process.argv.slice(2);
const common = path.resolve(execFileSync("git", ["rev-parse", "--git-common-dir"], { encoding: "utf8" }).trim());
fs.appendFileSync(path.join(common, "lane-runs.log"), `${JSON.stringify({ lane: name, cwd: process.cwd(),
  secret: Boolean(process.env.GATE_SECRET), shared: fs.existsSync("shared") })}\n`);
if (fs.existsSync("lock-ref")) {
  const refs = path.join(common, "refs", "trickster-merge");
  if (fs.existsSync(refs)) for (const ref of fs.readdirSync(refs)) fs.writeFileSync(path.join(refs, `${ref}.lock`), "");
}
const broken = (folder) => fs.existsSync(folder) && fs.readdirSync(folder, { withFileTypes: true }).some((entry) => {
  const full = path.join(folder, entry.name);
  return entry.isDirectory() ? broken(full) : fs.readFileSync(full, "utf8").includes("BROKEN");
});
if (broken(dir)) { console.error(`lane ${name}: BROKEN found under ${dir}`); process.exitCode = 1; }
