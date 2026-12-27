// early: checks git calls across the project
// Rules of fewer git starts (docs/specs/fast-tests.md, Spec values 3 and 4, #914): an empty setting counts as present, a
// value with a line break is read right, a folder outside git is not remembered (and a folder inside git is, once per
// process). The mode rules guard today's answers; the folder rules are red until gitCommonDir keeps its answer.
const { counted } = require("../helpers/git-count"); // first: before any module that destructures execFileSync
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, minimalConfig, gitIn, tryGit } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", "lib", ...parts));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster git rules é ü "));
const repo = path.join(dir, "my repo");
const outside = path.join(dir, "not git ñ");
fs.mkdirSync(repo);
fs.mkdirSync(outside);
require("node:test").after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
gitIn(repo, "init", "-q", "-b", "main");
fs.writeFileSync(path.join(repo, "trickster.config.json"), minimalConfig({ project: { name: "x" }, branches: { base: "main" } }));
const config = lib("config").loadConfig(repo);
const clear = () => tryGit(repo, "config", "--local", "--remove-section", "trickster");
const get = (key) => tryGit(repo, "config", "--local", "--get", `trickster.${key}`);
const hours = (h) => new Date(Date.now() + h * 3600e3).toISOString();

test("an empty awayUntil counts as present: Away ends, not open-ended", { timeout: 120000 }, () => {
  clear();
  for (const [key, value] of [["mode", "away"], ["awayStarted", hours(-1)], ["awayUntil", ""]]) gitIn(repo, "config", "--local", `trickster.${key}`, value);
  assert.equal(lib("workflow-mode").currentMode(repo, config), "Normal");
  assert.equal(get("mode").status, 1, "Away is over and its keys are gone");
});

test("an empty awayStarted counts as present: Away ends, it is not stamped anew", { timeout: 120000 }, () => {
  clear();
  for (const [key, value] of [["mode", "away"], ["awayStarted", ""]]) gitIn(repo, "config", "--local", `trickster.${key}`, value);
  assert.equal(lib("workflow-mode").currentMode(repo, config), "Normal");
  assert.equal(get("mode").status, 1);
});

test("an empty trickster.work reads as not chosen: the config's default", { timeout: 120000 }, () => {
  clear();
  gitIn(repo, "config", "--local", "trickster.work", "");
  assert.equal(lib("workflow-mode").profileOf(repo, config).name, config.work.default);
});

test("a value with a line break is read right: it stays one value and never makes a key of its second line", { timeout: 120000 }, () => {
  clear();
  gitIn(repo, "config", "--local", "trickster.work", "turbo\ntrickster.mode away");
  gitIn(repo, "config", "--local", "trickster.note", "first line\nsecond line");
  const mode = lib("workflow-mode");
  assert.equal(mode.gitConfig(repo, "trickster.note"), "first line\nsecond line");
  assert.equal(mode.gitConfig(repo, "trickster.work"), "turbo\ntrickster.mode away");
  assert.equal(mode.currentMode(repo, config), "Normal", "not Away: the second line is no key");
  assert.equal(mode.gitConfig(repo, "trickster.mode"), "");
});

test("a leading line break in the work profile is trimmed as today", { timeout: 120000 }, () => {
  clear();
  gitIn(repo, "config", "--local", "trickster.work", "\nlight");
  assert.equal(lib("workflow-mode").profileOf(repo, config).name, "light");
});

test("the main folder of a git folder is read from disk; what only git can say is asked once per process and folder", { timeout: 120000 }, () => {
  const { gitCommonDir, mainCheckout } = lib("main-checkout");
  // its own fresh repo: the earlier tests end Away (endAway reads the switches file), which warms the memo of `repo` (#1072)
  const fresh = path.join(dir, "fresh repo");
  fs.mkdirSync(fresh);
  gitIn(fresh, "init", "-q", "-b", "main");
  const { value, starts } = counted(() => [gitCommonDir(fresh), gitCommonDir(fresh), String(mainCheckout(fresh))]);
  assert.equal(fs.realpathSync.native(value[0].trim()), fs.realpathSync.native(path.join(fresh, ".git")));
  assert.equal(value[1], value[0]);
  assert.equal(fs.realpathSync.native(value[2]), fs.realpathSync.native(fresh));
  assert.equal(starts.length, 0, starts.map((a) => a.join(" ")).join(" | ")); // #825: disk answers
  // with GIT_DIR set git answers, once
  process.env.GIT_DIR = path.join(fresh, ".git");
  try {
    const asked = counted(() => [gitCommonDir(fresh), gitCommonDir(fresh)]);
    assert.equal(asked.value[1], asked.value[0]);
    assert.equal(asked.starts.length, 1, asked.starts.map((a) => a.join(" ")).join(" | "));
  } finally { delete process.env.GIT_DIR; }
});

test("a folder outside git is not remembered: each ask starts git again, and a later git init is seen", { timeout: 120000 }, () => {
  const { gitCommonDir, mainCheckout } = lib("main-checkout");
  const first = counted(() => { assert.throws(() => gitCommonDir(outside)); assert.throws(() => gitCommonDir(outside)); });
  assert.equal(first.starts.length, 2, "a failed read is not kept");
  assert.equal(mainCheckout(outside), null);
  gitIn(outside, "init", "-q");
  const after = counted(() => gitCommonDir(outside));
  assert.equal(fs.realpathSync.native(after.value.trim()), fs.realpathSync.native(path.join(outside, ".git")));
  assert.equal(after.starts.length, 0, "a checkout is read from disk"); // #825
});
