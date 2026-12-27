// #1078 (docs/specs/light-one-builder.md values 6 and 7, data file "Migration"): an update moves a project or clone from
// Light and Turbo into Normal, and `trickster work light|turbo` are shortcuts for a builders number. Real update from a
// local source in throwaway projects (spaces and non-ASCII letters in the path); every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, PIN, ROOT, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { seedState, entry } = require("../helpers/switch");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const run = (p, args, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], {
  cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "", CLAUDECODE: "", ...env },
});
const ok = (p, ...args) => { const done = run(p, args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stdout}${done.stderr}`); return `${done.stdout}${done.stderr}`; };
const key = (p, name) => { const done = spawnSync("git", ["config", "--local", "--get", `trickster.${name}`], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 }); return done.status === 0 ? done.stdout.trim() : null; };

/** A project at `format`; `clone`: this clone's trickster.work (or ["mode", value] for the older key), saved before the update */
function scene(t, src, { work, clone, format = 25 } = {}) {
  const p = project(t, { config: minimalConfig({ version: format, ...DEV_CHANNEL, branches: { base: "main" }, ...(work ? { work } : {}) }) });
  p.state = path.join(p.main, ".trickster");
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "format.json"), JSON.stringify({ format: 25, version: PIN }));
  if (clone) p.git("config", "--local", ...(Array.isArray(clone) ? [`trickster.${clone[0]}`, clone[1]] : ["trickster.work", clone]));
  p.config = path.join(p.wt, "trickster.config.json");
  p.settings = path.join(p.main, ".git", "trickster", "settings.json");
  p.update = () => ok(p, "update", "--source", src.dir);
  p.saved = () => (fs.existsSync(p.settings) ? Object.fromEntries(Object.entries(read(p.settings)).map(([name, one]) => [name, one.value])) : {});
  p.result = () => ({ config: read(p.config), saved: p.saved(), work: key(p, "work"), mode: key(p, "mode") });
  /** the numbers this clone works by in the daytime */
  p.daytime = () => {
    const night = key(p, "work") === "night";
    if (night) p.git("config", "--local", "--unset", "trickster.work");
    const { builders, heavy, priority } = lib("workflow-mode").profileOf(p.wt, lib("config").loadConfig(p.wt));
    if (night) p.git("config", "--local", "trickster.work", "night");
    return { builders, heavy, priority };
  };
  return p;
}

const NUMBERS = {
  normal: { builders: 2, heavy: "heavySlots", priority: "normal" },
  light: { builders: 1, heavy: 1, priority: "low" }, // value 7: one builder, PC busy
  turbo: { builders: 3, heavy: "heavySlots", priority: "normal" },
};

for (const [from, after, busy] of [["light", { builders: 1 }, true], ["turbo", { builders: 3 }, undefined], ["normal", undefined, undefined]]) {
  test(`a project on ${from} updates to Normal with the numbers of that way of working; a second update changes nothing`, { timeout: 300000 }, (t) => {
    const p = scene(t, sourceRepo(t), { work: { default: from } });
    const said = p.update();
    const config = read(p.config);
    assert.equal(config.version, lib("config").FORMAT);
    assert.equal(config.version, 26);
    assert.equal(config.work?.default, undefined);
    assert.deepEqual(Object.keys(config.work?.profiles || {}).filter((name) => name !== "normal"), []);
    assert.deepEqual(config.work?.profiles?.normal, after);
    assert.equal(config.pcBusy, busy);
    assert.deepEqual(p.daytime(), NUMBERS[from]);
    if (from !== "normal") assert.match(said, /notice:[^\n]*\bnormal\b/i, "the update says what moved");
    const once = p.result();
    p.update();
    assert.deepEqual(p.result(), once);
  });
}

test("Light's saved numbers win, 0 builders stays 0 and builds itself, PC busy is not set; the old normal settings are dropped and named", { timeout: 300000 }, (t) => {
  const p = scene(t, sourceRepo(t), { work: { default: "light", profiles: { light: { builders: 0, heavy: 2 }, normal: { messageLines: 9 } } } });
  const said = p.update();
  const config = read(p.config);
  assert.deepEqual(config.work.profiles.normal, { builders: 0, heavy: 2 });
  assert.equal(config.pcBusy, undefined, "heavy was saved");
  assert.match(said, /messageLines\D*\b9\b/);
  assert.equal(lib("workflow-mode").profileOf(p.wt, lib("config").loadConfig(p.wt)).builders, 0);
});

test("the saved numbers of the profile in use win; those of another are dropped, each named with its value", { timeout: 300000 }, (t) => {
  const p = scene(t, sourceRepo(t), { work: { default: "turbo", profiles: { turbo: { builders: 4, stories: 9 }, normal: { messageLines: 9 }, light: { codexNever: ["screen"] } } } });
  const said = p.update();
  assert.deepEqual(read(p.config).work.profiles, { normal: { builders: 4, stories: 9 } });
  assert.match(said, /messageLines\D*\b9\b/);
  assert.match(said, /codexNever[^\n]*screen/);
});

const PAIRS = { normal: ["normal", "light", "turbo", "night", ["mode", "turbo"]], light: ["normal", "light", "turbo", "night"], turbo: ["normal", "light", "turbo", "night"] };
for (const [team, clones] of Object.entries(PAIRS)) {
  test(`a clone on any profile in a project on ${team} has the same daytime numbers after the update`, { timeout: 600000 }, (t) => {
    const src = sourceRepo(t);
    for (const clone of clones) {
      const own = Array.isArray(clone) ? clone[1] : clone;
      const p = scene(t, src, { work: { default: team }, clone });
      p.update();
      assert.deepEqual(p.daytime(), NUMBERS[own === "night" ? team : own], `clone ${clone} of ${team}`);
      assert.deepEqual([key(p, "work"), key(p, "mode")], [own === "night" ? "night" : null, null], `clone ${clone} of ${team}: the old keys`);
      assert.deepEqual(Object.keys(p.saved()).filter((name) => !/^(work\.profiles\.normal\.|pcBusy$)/.test(name)), [], `clone ${clone} of ${team}`);
    }
  });
}

test("a clone settings file that cannot be read: the update ends normally and says so", { timeout: 300000 }, (t) => {
  const p = scene(t, sourceRepo(t), { work: { default: "light" }, clone: "turbo" });
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  fs.writeFileSync(p.settings, "{ not json");
  const said = p.update();
  assert.match(said, /settings\.json/);
  assert.equal(read(p.config).version, 26);
});

/** the update run in a child that dies as it renames a file over `target` (a crash at that write) */
function stopAt(p, src, target) {
  const script = `
    const fs = require("node:fs"), path = require("node:path");
    const [top, source, root, target] = process.argv.slice(1);
    const real = (dir) => fs.realpathSync.native(dir).toLowerCase();
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (path.basename(to) === path.basename(target) && fs.existsSync(path.dirname(to)) && real(path.dirname(to)) === real(path.dirname(target))) process.exit(77);
      return rename(from, to);
    };
    process.exitCode = require(path.join(root, "scripts/install/update")).main(["--source", source], { cwd: top, out: () => {} });
  `;
  const done = spawnSync(process.execPath, ["-e", script, p.wt, src.dir, ROOT, target], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(done.status, 77, `the update writes ${path.basename(target)}: ${done.stdout}${done.stderr}`);
}

for (const [name, target, kept] of [["the clone's settings write", (p) => p.settings, "turbo"], ["the config write", (p) => p.config, undefined]]) {
  test(`an update stopped at ${name} and run again ends as one run does`, { timeout: 300000 }, (t) => {
    const src = sourceRepo(t);
    const make = () => scene(t, src, { work: { default: "light" }, clone: "turbo" });
    const once = make();
    once.update();
    const p = make();
    fs.mkdirSync(path.dirname(p.settings), { recursive: true }); // the folder exists, the file not yet
    stopAt(p, src, target(p));
    if (kept) assert.equal(key(p, "work"), kept, "the clone's settings are written before trickster.work is removed");
    p.update();
    assert.deepEqual(p.result(), once.result());
    assert.deepEqual(p.daytime(), NUMBERS.turbo);
  });
}

test("the night profile's settings and a running night run stay as they are", { timeout: 300000 }, (t) => {
  const night = { builders: 4, stories: 5 };
  const p = scene(t, sourceRepo(t), { work: { default: "turbo", profiles: { night } }, clone: "night" });
  const trust = path.dirname(p.settings);
  const file = seedState(trust, { nightRun: entry("23:59") });
  const before = fs.readFileSync(file, "utf8");
  p.update();
  assert.deepEqual(read(p.config).work.profiles.night, night);
  assert.equal(key(p, "work"), "night");
  assert.equal(fs.readFileSync(file, "utf8"), before);
  assert.deepEqual(p.daytime(), NUMBERS.turbo);
});

for (const [clone, builders] of [["turbo", 3], [undefined, 2]]) {
  test(`a clone that pulls an already migrated config with ${clone || "nothing"} chosen works with ${builders} builders`, { timeout: 300000 }, (t) => {
    const p = scene(t, sourceRepo(t), { clone, format: 26 });
    p.update();
    assert.equal(p.daytime().builders, builders);
    assert.equal(key(p, "work"), null);
  });
}

test("before its update a clone on light reads as normal, and doctor names it", { timeout: 300000 }, (t) => {
  const p = scene(t, sourceRepo(t), { clone: "light", format: 26 });
  assert.equal(lib("workflow-mode").profileName(p.wt, lib("config").loadConfig(p.wt)), "normal");
  const done = run(p, ["doctor"]);
  assert.match(`${done.stdout}${done.stderr}`, /trickster\.work[^\n]*light/i);
});

test("work light and work turbo set 1 and 3 builders of normal and say the old number; work normal changes no number and leaves Away", { timeout: 300000 }, (t) => {
  const p = scene(t, sourceRepo(t), { format: lib("config").FORMAT });
  const builders = () => lib("workflow-mode").profileOf(p.wt, lib("config").loadConfig(p.wt)).builders;
  const says = (text, now, old) => assert.ok(text.split("\n").some((line) => /builder/i.test(line) && new RegExp(`\\b${now}\\b`).test(line) && new RegExp(`\\b${old}\\b`).test(line)), `builders ${now}, was ${old}: ${text}`);
  says(ok(p, "work", "light"), 1, 2);
  assert.equal(builders(), 1);
  assert.equal(key(p, "work"), null, "no mode is chosen");
  says(ok(p, "work", "turbo"), 3, 1);
  assert.equal(builders(), 3);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  ok(p, "work", "normal");
  assert.equal(builders(), 3);
  assert.equal(key(p, "mode"), "away");
});

test("during night, work light sets normal's builders, says it counts by day and leaves night as it is", { timeout: 300000 }, (t) => {
  const p = scene(t, sourceRepo(t), { clone: "night", format: lib("config").FORMAT });
  assert.match(ok(p, "work", "light"), /counts by day/);
  assert.equal(key(p, "work"), "night");
  assert.equal(p.saved()["work.profiles.normal.builders"], 1);
  assert.equal(lib("workflow-mode").profileOf(p.wt, lib("config").loadConfig(p.wt)).builders, 2, "night's own number");
});
