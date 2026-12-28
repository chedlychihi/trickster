// Updates without a chore PR (docs/features/install-and-update.md, Test plan 12-16): session start (`update --latest`) on the
// stable channel, and the hooks' floor. The source is a temp repository of bare tags, `claude` the fake script
// (TRICKSTER_CLAUDE): no network, no real claude. Interfaces the tests fix: `update --latest` hands `--auto` to the new
// plugin's update; a refused take prints `needs the owner`; an unreachable source prints `Update skipped:` and exits 0.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { saveVersion, setCurrent, tagRepo, claudeHome, temp } = require("../helpers/dev-pin");
const { PIN } = require("../helpers/project");
const { bytes, cli, stable, pinned, ROOT } = require("../helpers/update-no-pr");

const slow = { timeout: 240000 };
const pinnedHooks = require(path.join(ROOT, "hooks", "pinned.js"));

/** A stable project whose clone is on 0.1.3, with the fake claude moving it to `to` */
function onThree(t, to = "0.1.4") {
  const p = stable(t);
  saveVersion(p.main, "0.1.3"); setCurrent(p.main, "0.1.3");
  return { p, claude: claudeHome(t, { main: p.main, from: "0.1.3", to }) };
}

test("session start on stable takes the newest tag of the same major and hands --auto to the new plugin's update", slow, (t) => {
  const { p, claude } = onThree(t);
  const ran = cli(ROOT, p.main, ["update", "--latest", "--source", tagRepo(t, ["v0.1.3", "v0.1.4", "v0.1.5-dev.1"])], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(claude.updates().length, 1, "the new plugin's update ran once");
  assert.ok(claude.updates()[0].args.includes("--auto"), JSON.stringify(claude.updates()[0].args));
});

test("session start on stable registers no version ref and writes no settings (--auto writes no committed file)", slow, (t) => {
  const { p, claude } = onThree(t);
  const ran = cli(ROOT, p.main, ["update", "--latest", "--source", tagRepo(t, ["v0.1.3", "v0.1.4"])], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(claude.calls().some((one) => /#v\d/.test(one.args.join(" "))), false, "no `#v<version>` ref");
  assert.equal(fs.existsSync(path.join(p.main, ".claude", "settings.json")), false, "the settings are the owner's update");
});

test("session start on stable never takes a new major, nor a version below it (the plugin follows a branch, #1193): one line asks the owner, nothing runs", slow, (t) => {
  const { p, claude } = onThree(t);
  const before = bytes(p.config);
  const ran = cli(ROOT, p.main, ["update", "--latest", "--source", tagRepo(t, ["v0.1.3", "v0.1.4", "v1.0.0"])], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(ran.stdout, /needs the owner: trickster 1\.0\.0 is a new major/);
  assert.deepEqual(claude.calls(), []);
  assert.ok(bytes(p.config).equals(before));
});

test("session start with an unreachable source skips with one line and exits 0", slow, (t) => {
  const { p, claude } = onThree(t);
  const ran = cli(ROOT, p.main, ["update", "--latest", "--source", path.join(temp(t), "no such repository")], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(ran.stdout, /^Update skipped: .+; run \/trickster:update$/m);
  assert.deepEqual(claude.calls(), []);
});

test("the hooks read the clone's version from current.json on the stable channel", { timeout: 60000 }, (t) => {
  const p = stable(t);
  saveVersion(p.main, PIN); setCurrent(p.main, PIN);
  const state = pinnedHooks.inspect(p.wt);
  assert.equal(state.problem, undefined, state.problem);
  assert.equal(state.pin, PIN);
});

test("a clone below minVersion is refused until it updates", { timeout: 60000 }, (t) => {
  const p = stable(t, { minVersion: "99.0.0" });
  saveVersion(p.main, PIN); setCurrent(p.main, PIN);
  const state = pinnedHooks.inspect(p.wt);
  assert.match(state.problem || "", /below minVersion 99\.0\.0/);
  assert.match(state.problem || "", /\/trickster:update/);
});

test("a prerelease minVersion is refused: the hooks compare no prerelease, so they fail closed", { timeout: 60000 }, (t) => {
  const p = stable(t, { minVersion: "1.0.0-rc.1" });
  saveVersion(p.main, PIN); setCurrent(p.main, PIN);
  assert.match(pinnedHooks.inspect(p.wt).problem || "", /minVersion 1\.0\.0-rc\.1/);
});

test("session start on an unmigrated project leaves the settings, the config and the workflow untouched", slow, (t) => {
  const p = pinned(t, "0.1.3");
  saveVersion(p.main, "0.1.3"); setCurrent(p.main, "0.1.3");
  const claude = claudeHome(t, { main: p.main, from: "0.1.3", to: "0.1.4" });
  const files = ["trickster.config.json", ".claude/settings.json", ".github/workflows/trickster-ci.yml"].map((one) => path.join(p.wt, one));
  const before = files.map(bytes);
  const ran = cli(ROOT, p.main, ["update", "--latest", "--source", tagRepo(t, ["v0.1.3", "v0.1.4"])], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.deepEqual(files.map(bytes), before, "no committed file written");
});
