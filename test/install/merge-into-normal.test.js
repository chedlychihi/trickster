// #1078 (docs/specs/light-one-builder.md, build item 2): an update moves a project and a clone from Light and Turbo into
// Normal. Real update from a local source in throwaway projects; every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, PIN, ROOT, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

const src = sourceRepo(null); // one for the file: an update only reads it
test.after(src.cleanup);

/** a format-25 project (`version`: its config's); `clone`: this clone's trickster.work, `saved`: its own settings, both there before the update */
function scene(t, { work, clone, saved, version = 25 } = {}) {
  const p = project(t, { config: minimalConfig({ version, ...DEV_CHANNEL, branches: { base: "main" }, work }) });
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".trickster", "format.json"), JSON.stringify({ format: 25, version: PIN }));
  if (clone) p.git("config", "--local", "trickster.work", clone);
  p.settings = path.join(p.main, ".git", "trickster", "settings.json");
  if (saved) {
    fs.mkdirSync(path.dirname(p.settings), { recursive: true });
    fs.writeFileSync(p.settings, JSON.stringify(Object.fromEntries(Object.entries(saved).map(([name, value]) => [name, { value, by: "owner", at: new Date().toISOString() }]))));
  }
  p.config = path.join(p.wt, "trickster.config.json");
  p.saved = () => (fs.existsSync(p.settings) ? Object.fromEntries(Object.entries(read(p.settings)).map(([name, one]) => [name, one.value])) : {});
  p.run = () => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "", CLAUDECODE: "" } });
  p.update = () => {
    const done = p.run();
    assert.equal(done.status, 0, done.stdout + done.stderr);
    return done.stdout + done.stderr;
  };
  return p;
}

for (const [from, numbers] of [["light", { builders: 1, heavy: 1, priority: "low" }], ["turbo", { builders: 3 }], ["normal", undefined]]) {
  test(`a project on ${from} updates to the newest format with that way's numbers in normal; a second run changes nothing`, { timeout: 300000 }, (t) => {
    const p = scene(t, { work: { default: from } });
    const said = p.update();
    const config = read(p.config);
    assert.equal(config.version, require("../../scripts/lib/config").FORMAT);
    assert.equal(config.work?.default, undefined);
    assert.deepEqual(config.work?.profiles?.normal, numbers);
    assert.deepEqual(Object.keys(config.work?.profiles || {}).filter((name) => name !== "normal"), []);
    if (from !== "normal") assert.match(said, /notice:[^\n]*\bnormal\b/i, "the update says what moved");
    const once = fs.readFileSync(p.config, "utf8");
    p.update();
    assert.equal(fs.readFileSync(p.config, "utf8"), once);
  });
}

test("a clone on light keeps its own number in normal, loses the old settings keys, and night stays as it is", { timeout: 300000 }, (t) => {
  const night = { builders: 4 };
  const p = scene(t, { work: { profiles: { night } }, clone: "light", saved: { "work.profiles.light.builders": 2, "work.profiles.night.stories": 5 } });
  p.update();
  assert.deepEqual(p.saved(), { "work.profiles.normal.builders": 2, "work.profiles.normal.heavy": 1, "work.profiles.normal.priority": "low" });
  assert.equal(read(p.config).work.profiles?.night, undefined); // #1491: the night profile goes at format 29
});

test("a clone naming no profile, in a project on light with builders 3, stays at 3 and gets none of light's start numbers in its own settings", { timeout: 300000 }, (t) => {
  const p = scene(t, { work: { default: "light", profiles: { light: { builders: 3 } } } });
  p.update();
  assert.deepEqual(read(p.config).work.profiles.normal, { builders: 3, heavy: 1, priority: "low" });
  assert.deepEqual(p.saved(), {});
});

test("the clone's step runs again with trickster.work still light: its own number stays", { timeout: 300000 }, (t) => {
  const p = scene(t, { work: { default: "light" }, clone: "light", saved: { "work.profiles.light.builders": 2 } });
  p.update();
  const own = read(p.settings);
  own["work.profiles.normal.builders"].value = 4;
  fs.writeFileSync(p.settings, JSON.stringify(own));
  fs.writeFileSync(path.join(p.main, ".trickster", "format.json"), JSON.stringify({ format: 25, version: PIN })); // the step again, as after a crash
  p.update();
  assert.equal(p.saved()["work.profiles.normal.builders"], 4);
});

test("a settings write that fails fails the update, and the old settings and config are back", { timeout: 300000 }, (t) => {
  const p = scene(t, { work: { default: "light" }, clone: "light", saved: { "work.profiles.light.builders": 2 } });
  const config = fs.readFileSync(p.config, "utf8"), settings = fs.readFileSync(p.settings, "utf8");
  fs.writeFileSync(path.join(path.dirname(p.settings), "switches.json.lock"), JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); // the settings writer's lock, held by a live process
  const done = p.run();
  assert.notEqual(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout + done.stderr, /\.json is locked[\s\S]*backup is restored/i);
  assert.equal(fs.readFileSync(p.config, "utf8"), config);
  assert.equal(fs.readFileSync(p.settings, "utf8"), settings);
});

test("night on at the update, in a project on light: the clone's own light numbers move", { timeout: 300000 }, (t) => {
  const p = scene(t, { work: { default: "light" }, clone: "night", saved: { "work.profiles.light.builders": 2 } });
  p.update();
  assert.deepEqual(p.saved(), { "work.profiles.normal.builders": 2 });
});

test("a project already on format 26, a clone still on Light keys: its own number stays and light's start numbers fill the rest", { timeout: 300000 }, (t) => {
  const p = scene(t, { version: 26, clone: "light", saved: { "work.profiles.light.builders": 2 } });
  p.update();
  assert.deepEqual(p.saved(), { "work.profiles.normal.builders": 2, "work.profiles.normal.heavy": 1, "work.profiles.normal.priority": "low" });
});

test("a clone on light copies none of the project's removed light keys into its own settings", { timeout: 300000 }, (t) => {
  const p = scene(t, { work: { profiles: { light: { triage: "cheap", weeklyCap: 90 } } }, clone: "light" });
  p.update();
  assert.deepEqual(p.saved(), { "work.profiles.normal.builders": 1, "work.profiles.normal.heavy": 1, "work.profiles.normal.priority": "low" });
});
