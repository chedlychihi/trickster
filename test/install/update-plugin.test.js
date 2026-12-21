// /trickster:update (#42): the owner updates the plugin first, then `trickster update` (run from the plugin) checks the
// plugin's own files against the tag's commit before it saves the pinned copy. A plugin whose files differ from the
// tag is refused, naming the file; a difference in line endings only (git's autocrlf in the plugin cache) is not one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, PIN, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

const update = (p, src) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], {
  cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000,
});
const FILE = path.join("scripts", "lib", "branches.js");

test("update refuses a plugin whose files differ from the tag, naming the file; nothing saved", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t, { change: (dir) => fs.appendFileSync(path.join(dir, FILE), "\n// changed after the tag\n") });
  const run = update(p, src);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /differ/);
  assert.ok(run.stderr.includes(FILE.replace(/\\/g, "/")), run.stderr);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg", `v${PIN}.json`)), false);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg", `v${PIN}`)), false);
});

test("update accepts a plugin that differs from the tag only in line endings", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const crlf = (file) => fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/\r?\n/g, "\r\n"));
  const lf = (file) => fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"));
  const ours = fs.readFileSync(path.join(ROOT, FILE), "utf8");
  const src = sourceRepo(t, { change: (dir) => (ours.includes("\r\n") ? lf : crlf)(path.join(dir, FILE)) });
  const run = update(p, src);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(fs.existsSync(path.join(p.main, ".trickster", "pkg", `v${PIN}.json`)));
});
