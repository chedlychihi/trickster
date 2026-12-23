// Journey hooks-again (#1212, value 6): an install points core.hooksPath back to the project's own folder; session start
// chains the agreed folder again and says so, and leaves every other folder alone.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, minimalConfig, projectTemplate, saveCopy, dashboardStartOff, tryGit } = require("../helpers/project");

const template = projectTemplate({ config: minimalConfig() });
test.after(() => template.dispose());
const LINE = /Git hooks: an install had switched them to \.husky; trickster's run first again, then yours\./;
const hooksPath = (p) => tryGit(p.main, "config", "--get", "core.hooksPath").stdout.trim();

/** The project's own .husky hooks chained at setup, as the user agreed */
async function chained(t) {
  const p = template.copy(t);
  for (const dir of [".husky", "other"]) {
    fs.mkdirSync(path.join(p.main, dir));
    fs.writeFileSync(path.join(p.main, dir, "pre-commit"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  }
  p.git("config", "core.hooksPath", ".husky");
  saveCopy(p.main);
  dashboardStartOff(p.main);
  await require("../../scripts/lib/git-hooks").installGitHooks(p.main, { chain: true, out: () => {} });
  p.ours = hooksPath(p);
  p.state = path.join(p.main, ".trickster");
  // the setup check's lock is held by this test: the session start runs no runner child
  fs.writeFileSync(path.join(p.state, "setup-check.lock"), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
  return p;
}
const session = (p) => {
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], {
    cwd: p.main, input: JSON.stringify({ cwd: p.main, source: "startup" }), encoding: "utf8", windowsHide: true, timeout: 90000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, GH_CONFIG_DIR: path.join(p.dir, "gh"), GH_TOKEN: "", GITHUB_TOKEN: "" },
  });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout || "{}").systemMessage || "";
};

test("session start chains the agreed folder again with one line, and leaves another folder to the user", { timeout: 120000 }, async (t) => {
  const p = await chained(t);
  p.git("config", "core.hooksPath", "other");
  assert.doesNotMatch(session(p), /Git hooks: an install/);
  assert.equal(hooksPath(p), "other", "not touched");
  const fix = require("../../scripts/checks/setup").setupLines(p.main).find((line) => line.includes("core.hooksPath"));
  assert.match(fix, /--chain/);

  p.git("config", "core.hooksPath", ".husky"); // what husky's install does
  const said = session(p);
  assert.match(said, LINE);
  assert.equal(said.split("\n").filter((line) => LINE.test(line)).length, 1);
  assert.equal(hooksPath(p), p.ours);
  assert.doesNotMatch(session(p), LINE, "said once: nothing left to chain");
});

test("Away chains too, and a missing stub changes nothing", { timeout: 120000 }, async (t) => {
  const p = await chained(t);
  const start = () => require("../../scripts/hooks/setup-check").startSetupCheck({ root: p.main, state: p.state, mode: "Away", ensure: null });
  const stub = path.join(p.state, "githooks", "pre-push");
  const kept = fs.readFileSync(stub);
  p.git("config", "core.hooksPath", ".husky");
  fs.rmSync(stub);
  await start();
  assert.equal(hooksPath(p), ".husky", "a half install is never switched on");
  fs.writeFileSync(stub, kept, { mode: 0o755 });
  await start();
  assert.equal(hooksPath(p), p.ours);
});

test("a hook the user added after setup still runs once session start chains again", { timeout: 120000 }, async (t) => {
  const p = await chained(t);
  fs.writeFileSync(path.join(p.main, ".husky", "post-checkout"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  p.git("config", "core.hooksPath", ".husky");
  assert.match(session(p), LINE);
  const dir = path.join(p.state, "githooks");
  assert.match(fs.readFileSync(path.join(dir, "post-checkout"), "utf8"), /\.husky\/post-checkout/);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, "chain.json"), "utf8")).names.includes("post-checkout"));
});
