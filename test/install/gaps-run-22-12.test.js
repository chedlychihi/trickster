// #1172 value 7 (workflow-gaps-run-22-12 spec, folded): the old-key notice prints only while git key trickster.autoMerge is
// true and the switch autoMerge is not on. The real `trickster update` from a worktree, a local source, no network.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, ROOT, gitIn, minimalConfig, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

/** `trickster update` of a project whose old key is true, with the switch autoMerge at `value` */
function updated(t, value) {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t);
  gitIn(p.wt, "config", "--local", "trickster.autoMerge", "true");
  seedState(trustDir(p.main), { autoMerge: entry(value), ...(value === "on" ? { riskyMerge: entry("on") } : {}) });
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 100000 });
  assert.equal(done.status, 0, done.stdout + done.stderr);
  return done.stdout;
}

test("update says nothing about the old key once the switch autoMerge is on", { timeout: 120000 }, (t) => {
  assert.doesNotMatch(updated(t, "on"), /no longer read/);
});

test("update still prints the switch line while the old key is true and the switch is off", { timeout: 120000 }, (t) => {
  assert.match(updated(t, "off"), /trickster\.autoMerge is no longer read: run `trickster switch autoMerge on`/);
});
