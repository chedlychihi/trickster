// #631 (docs/specs/session-settings.md, values 2, 3, 8): who reads the layer. loadConfig applies it, loadBaseConfig and the committed file
// stay plain; a hand-edit, a corrupt file and an unreadable .git never fail a start; doctor names what it ignores.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { settingsProject, entry } = require("../helpers/session-settings");
const { cli, ghEnv } = require("../helpers/switch");
const { saveCopy } = require("../helpers/project");

const COMMITTED = { heavySlots: 2, work: { profiles: { normal: { codexNever: ["screen"], stories: 5 } } } };
const NEVER = "work.profiles.normal.codexNever", STORIES = "work.profiles.normal.stories";

test("loadConfig applies the layer in every worktree; loadBaseConfig reads the committed values only", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  p.seed({ [NEVER]: entry([]), [STORIES]: entry(4), heavySlots: entry(3) });
  for (const cwd of [p.wt, p.main]) {
    const read = p.read(cwd);
    assert.deepEqual([read.local.codexNever, read.local.stories, read.local.heavySlots], [[], 4, 3], `loadConfig in ${cwd}`);
    assert.deepEqual([read.base.codexNever, read.base.stories, read.base.heavySlots], [["screen"], 5, 2], `loadBaseConfig in ${cwd}`);
  }
});

test("a list in the layer replaces the committed list, never merges", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  p.seed({ [NEVER]: entry(["risky"]) });
  assert.deepEqual(p.read().local.codexNever, ["risky"]);
});

test("a hand-edited file: an entry without `by` is read and shown hand-edited; a gate key, an unknown key and a bad value are ignored and named", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  p.seed({ [STORIES]: { value: 4, at: "2026-12-01T10:00:00.000Z" }, "prGate.ci": entry("github"), "bogus.thing": entry(1), "work.profiles.normal.builders": entry(99), heavySlots: entry(3) });
  const read = p.read();
  assert.deepEqual([read.local.stories, read.local.heavySlots, read.local.ci], [4, 3, read.base.ci], "the good keys apply, the gate key does not");
  const shown = p.settings();
  assert.equal(shown.status, 0, `${shown.stdout}${shown.stderr}`);
  assert.match(shown.stdout, /^work\.profiles\.normal\.stories 4 \(clone\).*hand-edited/m);
  assert.doesNotMatch(shown.stdout, /^heavySlots 3 .*hand-edited/m, "an entry with `by` is not hand-edited");
  for (const key of ["prGate.ci", "bogus.thing", "work.profiles.normal.builders"]) assert.ok((shown.stdout + shown.stderr).includes(key), `settings names ${key}`);
  assert.doesNotMatch(shown.stdout, /^work\.profiles\.normal\.builders 99 /m);
});

test("doctor lists each override with the team value and names an ignored key, exit stays 0", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  saveCopy(p.main);
  p.seed({ [STORIES]: entry(4), "prGate.ci": entry("github") });
  const done = cli(["doctor"], p.main, { ...ghEnv(p.dir), TRICKSTER_AGENT: "" });
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.match(done.stdout, /work\.profiles\.normal\.stories 4 \(clone; team 5\)/);
  assert.match(done.stdout, /prGate\.ci/, "the ignored key is named");
});

test("a corrupt file reads as no overlay, never a failed start; doctor names the file", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  saveCopy(p.main);
  p.seed({ [STORIES]: entry(4) });
  assert.equal(p.read().local.stories, 4, "the layer works first");
  for (const text of ["{ not json", "[]", '"text"', "\u0000\u0000"]) {
    p.seed(text);
    const read = p.read();
    assert.equal(read.local.stories, 5, `loadConfig reads ${JSON.stringify(text)} as empty`);
    assert.equal(read.local.error, undefined);
  }
  const done = cli(["doctor"], p.main, { ...ghEnv(p.dir), TRICKSTER_AGENT: "" });
  assert.match(done.stdout, /settings\.json/, "doctor names the corrupt file");
  assert.equal(p.settings().status, 0);
});

test("an unreadable .git reads as no overlay, never a failed start", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  p.seed({ [STORIES]: entry(4) });
  assert.equal(p.read().local.stories, 4, "the layer works first");
  const link = path.join(p.wt, ".git");
  fs.rmSync(link); // git hides .git on Windows: a hidden file cannot be overwritten
  fs.writeFileSync(link, "gitdir: " + path.join(p.dir, "nowhere") + "\n");
  const read = p.read();
  assert.equal(read.local.error, undefined, "no failure");
  assert.equal(read.local.stories, 5);
});

test("loadConfig reads the layer once per process and starts no process for it", { timeout: 180000 }, (t) => {
  const p = settingsProject(t, COMMITTED);
  p.seed({ [STORIES]: entry(4) });
  const script = path.join(p.dir, "budget.js");
  fs.writeFileSync(script, `
    const fs = require("node:fs"), cp = require("node:child_process");
    const [root, lib] = process.argv.slice(2);
    let reads = 0, starts = 0;
    const read = fs.readFileSync; fs.readFileSync = (file, ...rest) => { if (/settings\\.json$/.test(String(file))) reads++; return read(file, ...rest); };
    for (const name of ["spawnSync", "execFileSync", "execSync", "spawn", "execFile", "exec"]) { const real = cp[name]; cp[name] = (...args) => { starts++; return real(...args); }; }
    const { loadConfig } = require(lib);
    let stories;
    for (let i = 0; i < 60; i++) stories = loadConfig(root).work.profiles.normal.stories;
    process.stdout.write(JSON.stringify({ reads, starts, stories }));`);
  const done = spawnSync(process.execPath, [script, p.wt, path.join(__dirname, "..", "..", "scripts", "lib", "config.js")], { cwd: p.dir, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.deepEqual(JSON.parse(done.stdout), { reads: 1, starts: 0, stories: 4 });
});
