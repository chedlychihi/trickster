// #1078 (docs/specs/light-one-builder.md values 4 and 5): stories in flight follow the builders number, and a clone may only
// turn Codex off. Throwaway projects; every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const owned = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, ...extra }) });
const profile = (p) => lib("workflow-mode").profileOf(p.main, lib("config").loadConfig(p.main));

test("stories in flight are twice the builders plus 2, at most 20; a saved number wins, then the project's cap; night keeps 8", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const config = (extra) => require("node:fs").writeFileSync(path.join(p.main, "trickster.config.json"), minimalConfig({ version: lib("config").FORMAT, branches: { base: "main" }, ...extra }));
  const found = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((builders) => { config({ work: { profiles: { normal: { builders } } } }); return profile(p).stories; });
  assert.deepEqual(found, [2, 4, 6, 8, 10, 12, 14, 16, 18]);
  config({ stories: { caps: { inFlight: 30 } }, work: { profiles: { normal: { builders: 1 } } } });
  assert.equal(profile(p).stories, 20, "at most 20");
  config({ stories: { caps: { inFlight: 5 } }, work: { profiles: { normal: { builders: 1 } } } });
  assert.equal(profile(p).stories, 5, "the project's cap");
  config({ stories: { caps: { inFlight: 5 } }, work: { profiles: { normal: { builders: 1, stories: 11 } } } });
  assert.equal(profile(p).stories, 11, "a saved number");
  p.git("config", "--local", "trickster.work", "night");
  config({ stories: { caps: { inFlight: 5 } }, work: { profiles: { normal: { builders: 1 } } } });
  assert.equal(profile(p).stories, 8, "night");
});

test("a clone may turn Codex off and back, and may not turn it on where the project says off", { timeout: 120000 }, (t) => {
  const cli = (p, ...args) => spawnSync(process.execPath, [CLI, "set", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "" }, timeout: 60000 });
  const enabled = (p) => lib("config").loadConfig(p.main).codex.enabled;
  const on = owned(t, { codex: { enabled: true } });
  const off = cli(on, "codex.enabled", "false");
  assert.equal(off.status, 0, off.stderr);
  assert.equal(enabled(on), false);
  assert.equal(cli(on, "--unset", "codex.enabled").status, 0);
  assert.equal(enabled(on), true);
  const never = owned(t, { codex: { enabled: false } });
  const refused = cli(never, "codex.enabled", "true");
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, /Codex is off for this project: its config turns it on \(codex\.enabled\)\./);
  assert.equal(enabled(never), false);
});
