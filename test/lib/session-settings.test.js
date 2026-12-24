// #631 (docs/specs/session-settings.md): `trickster set` and `trickster settings`, the clone layer in the trust folder. Journeys:
// first and daily, refusals, a clone apart, leaving. The readers (loadConfig, loadBaseConfig, hand-edits) are in session-settings-readers.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { CLI } = require("../helpers/story-mgmt");
const { gitIn } = require("../helpers/project");
const { settingsProject } = require("../helpers/session-settings");

const COMMITTED = { heavySlots: 2, work: { profiles: { normal: { codexNever: ["screen"], stories: 5 }, turbo: { stories: 7 } } } };
const out = (done) => `${done.stdout}${done.stderr}`;
const NEVER = "work.profiles.normal.codexNever";

test("set writes one owner entry in the trust folder; every worktree reads it, the branch and the config stay untouched", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  const config = fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8");
  const done = p.set([NEVER, "[]"]);
  assert.equal(done.status, 0, out(done));
  const saved = p.saved();
  assert.deepEqual(Object.keys(saved), [NEVER]);
  assert.deepEqual(saved[NEVER].value, []);
  assert.equal(saved[NEVER].by, "owner");
  assert.ok(Number.isFinite(Date.parse(saved[NEVER].at)), "an ISO time");
  for (const cwd of [p.wt, p.main]) assert.deepEqual(p.read(cwd).local.codexNever, [], `read from ${cwd}`);
  assert.equal(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"), config);
  assert.equal(gitIn(p.main, "status", "--porcelain").trim(), "", "nothing reaches the branch");
});

test("another clone keeps the committed values", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED), other = settingsProject(t, COMMITTED);
  assert.equal(p.set([NEVER, "[]"]).status, 0);
  assert.deepEqual(other.read().local.codexNever, ["screen"]);
  assert.equal(other.saved(), null);
});

test("set parses a value as JSON, else a bare word; work.<knob> means the clone's current profile", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  gitIn(p.main, "config", "trickster.work", "turbo");
  for (const args of [["work.stories", "4"], ["heavySlots", "3"], ["work.profiles.normal.priority", "low"], ["work.profiles.normal.codexReviews", '["card"]']]) {
    const done = p.set(args);
    assert.equal(done.status, 0, `${args.join(" ")}: ${out(done)}`);
  }
  const saved = p.saved();
  assert.deepEqual(Object.keys(saved).sort(), ["heavySlots", "work.profiles.normal.codexReviews", "work.profiles.normal.priority", "work.profiles.turbo.stories"]);
  assert.equal(saved["work.profiles.turbo.stories"].value, 4);
  assert.equal(saved.heavySlots.value, 3);
  assert.equal(saved["work.profiles.normal.priority"].value, "low");
  assert.deepEqual(saved["work.profiles.normal.codexReviews"].value, ["card"]);
});

test("set refuses a key that is not tunable with its reason, and writes nothing", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  const refused = [["prGate.requiredChecks", /gate/i], ["branches.protected", /safety/i], ["version", /format/i], ["bogus.thing", /unknown/i],
    ["work.awayMerge", /./], ["work.profiles.normal.nope", /./], ["work.profiles.nobody.stories", /./]];
  for (const [key, reason] of refused) {
    const done = p.set([key, "[]"]);
    assert.notEqual(done.status, 0, key);
    assert.match(done.stderr, new RegExp(`${key.replace(/\./g, "\\.")}: not tunable: .*`), key);
    assert.match(done.stderr.split("not tunable:")[1] || "", reason, `${key}: the reason`);
  }
  assert.equal(p.saved(), null);
});

test("set refuses a bad value with the key's own message, and writes nothing", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  for (const [key, value] of [["work.profiles.normal.stories", "99"], ["heavySlots", "99"], [NEVER, '["bogus"]'], ["work.profiles.normal.priority", "loud"]]) {
    const done = p.set([key, value]);
    assert.notEqual(done.status, 0, `${key} ${value}`);
    assert.ok(done.stderr.includes(key), `${key}: names the key: ${done.stderr}`);
  }
  assert.equal(p.saved(), null);
});

test("an agent's set, unset and reset are refused and the file stays as it was", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  assert.equal(p.set([NEVER, "[]"]).status, 0);
  const before = fs.readFileSync(p.file, "utf8");
  for (const args of [["work.profiles.normal.stories", "4"], ["--unset", NEVER], ["--reset"]]) {
    const done = p.set(args, { TRICKSTER_AGENT: "builder" });
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(out(done), /owner/i);
  }
  assert.equal(fs.readFileSync(p.file, "utf8"), before);
});

test("settings prints every tunable key with its effective value and source; a clone entry adds its date", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  assert.equal(p.set(["work.profiles.normal.stories", "4"]).status, 0);
  const done = p.settings();
  assert.equal(done.status, 0, out(done));
  assert.match(done.stdout, /^work\.profiles\.normal\.stories 4 \(clone\).*\bset \d{4}-\d{2}-\d{2}/m);
  assert.match(done.stdout, /^work\.profiles\.turbo\.stories 7 \(config\)$/m);
  assert.match(done.stdout, /^work\.profiles\.normal\.builders 2 \(default\)$/m);
  assert.match(done.stdout, /^heavySlots 2 \(config\)$/m);
  assert.doesNotMatch(done.stdout.replace(/^end check:.*$/m, ""), /prGate|branches\./, "only tunable keys"); // #1260: the place line names prGate.ci
  const json = p.settings(["--json"]);
  assert.equal(json.status, 0, out(json));
  assert.ok(JSON.stringify(JSON.parse(json.stdout)).includes("work.profiles.normal.stories"));
});

test("--unset removes one entry, --reset all; the team values come back", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  for (const [key, value] of [[NEVER, "[]"], ["work.profiles.normal.stories", "4"], ["heavySlots", "3"]]) assert.equal(p.set([key, value]).status, 0);
  assert.equal(p.set(["--unset", NEVER]).status, 0);
  assert.deepEqual(Object.keys(p.saved()).sort(), ["heavySlots", "work.profiles.normal.stories"]);
  assert.deepEqual(p.read().local.codexNever, ["screen"]);
  assert.equal(p.set(["--reset"]).status, 0);
  assert.deepEqual(p.saved() || {}, {});
  const back = p.read().local;
  assert.deepEqual([back.codexNever, back.stories, back.heavySlots], [["screen"], 5, 2]);
  assert.doesNotMatch(p.settings().stdout, /\(clone\)/);
});

test("two sets racing leave valid JSON holding both entries", { timeout: 180000 }, async (t) => {
  const p = settingsProject(t, COMMITTED);
  assert.equal(p.set([NEVER, "[]"]).status, 0); // the folder and the first read exist
  const run = (args) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, "set", ...args], { cwd: p.wt, env: { ...process.env, CLAUDECODE: "", TRICKSTER_AGENT: "" }, windowsHide: true });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    let text = ""; child.stderr.on("data", (x) => { text += x; }); child.stdout.on("data", (x) => { text += x; });
    child.on("error", reject); child.on("close", (status) => resolve({ status, text }));
  });
  const done = await Promise.all([run(["work.profiles.normal.stories", "4"]), run(["heavySlots", "3"]), run(["work.profiles.turbo.stories", "9"])]);
  for (const one of done) assert.equal(one.status, 0, one.text);
  assert.deepEqual(Object.keys(p.saved()).sort(), [NEVER, "heavySlots", "work.profiles.normal.stories", "work.profiles.turbo.stories"].sort());
});

test("work --checks writes through the layer: git config stays empty, the profile counts as set, the print says clone", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  const work = (...args) => require("node:child_process").spawnSync(process.execPath, [CLI, "work", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "", CLAUDECODE: "" } });
  const set = work("--checks", "github");
  assert.equal(set.status, 0, out(set));
  assert.match(set.stdout, /^checks: github \(clone\)$/m);
  assert.equal(p.saved()?.["work.profiles.normal.builderCheckOn"]?.value, "github");
  assert.equal(require("../helpers/project").tryGit(p.main, "config", "--local", "--get", "trickster.builderCheckOn").status, 1, "no git value written");
  const read = p.read().local;
  assert.equal(read.builderCheckOn, "github");
  assert.deepEqual(read.builderCheckOnSet, ["normal"]);
  assert.equal(work("--checks", "default").status, 0);
  assert.equal(p.saved()?.["work.profiles.normal.builderCheckOn"], undefined);
  assert.match(work().stdout, /^checks: pc \(default\)$/m);
});
