// #1491 (docs/specs/one-away-data.md, Rollout): `trickster update` carries what an older format stored into the one Away
// state, drops the night's keys with a notice each and adds the deny rule. Real update from a local source in throwaway
// projects; every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, PIN, ROOT, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { seedState, entry, HOUR } = require("../helpers/switch");

const OLD = 27; // a format before this step
const T = { timeout: 300000 };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const src = sourceRepo(null); // one for the file: an update only reads it
test.after(src.cleanup);

const clock = (ms) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const KEYS = ["trickster.mode", "trickster.awayUntil", "trickster.awayStarted", "trickster.awayEndedAt", "trickster.awayEndedFrom", "trickster.awayCap", "trickster.work"];

/** a project of format 27 with this clone's switches, git keys and own settings */
function scene(t, { switches, keys = {}, saved, config = {} } = {}) {
  const p = project(t, { config: minimalConfig({ version: OLD, ...DEV_CHANNEL, branches: { base: "main" }, ...config }) });
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".trickster", "format.json"), JSON.stringify({ format: OLD, version: PIN }));
  p.trust = path.join(p.main, ".git", "trickster");
  fs.mkdirSync(p.trust, { recursive: true });
  if (switches) seedState(p.trust, switches);
  for (const [key, value] of Object.entries(keys)) p.git("config", "--local", key, value);
  const settings = path.join(p.trust, "settings.json");
  if (saved) fs.writeFileSync(settings, JSON.stringify(Object.fromEntries(Object.entries(saved).map(([name, value]) => [name, { value, by: "owner", at: new Date().toISOString() }]))));
  const stored = (name) => (fs.existsSync(path.join(p.trust, name)) ? read(path.join(p.trust, name)) : null);
  p.away = () => stored("away.json");
  p.switches = () => stored("switches.json") || {};
  p.saved = () => Object.fromEntries(Object.entries(stored("settings.json") || {}).map(([name, one]) => [name, one.value]));
  p.config = path.join(p.wt, "trickster.config.json");
  p.claude = path.join(p.wt, ".claude", "settings.json");
  p.key = (key) => spawnSync("git", ["config", "--local", "--get", key], { cwd: p.main, encoding: "utf8", windowsHide: true }).stdout.trim();
  p.update = () => {
    const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "", CLAUDECODE: "" } });
    assert.equal(done.status, 0, done.stdout + done.stderr);
    return done.stdout + done.stderr;
  };
  return p;
}
const night = (ms, ago) => ({ value: clock(Date.now() + ms), at: new Date(Date.now() - ago).toISOString(), by: "owner" });

test("carries a running night run into Away with the same start and end, and a second run changes nothing", T, (t) => {
  const run = night(3 * HOUR, HOUR);
  const p = scene(t, { switches: { autoMerge: entry("on"), riskyMerge: entry("on"), nightRun: run } });
  p.update();
  const away = p.away();
  assert.ok(away, "away.json written");
  assert.equal(Date.parse(away.at), Date.parse(run.at));
  assert.equal(clock(Date.parse(away.until)), run.value);
  assert.ok(Date.parse(away.until) > Date.now());
  assert.equal(p.switches().nightRun, undefined);
  assert.equal(p.switches().riskyMerge, undefined);
  assert.equal(p.switches().autoMerge.value, "on", "risky merge was on: auto merge stays");
  const files = () => [path.join(p.trust, "away.json"), path.join(p.trust, "switches.json"), p.config, p.claude].map((file) => fs.readFileSync(file, "utf8"));
  const once = files();
  p.update();
  assert.deepEqual(files(), once);
});

test("removes a lapsed night run and riskyMerge, and says riskyMerge went", T, (t) => {
  const p = scene(t, { switches: { autoMerge: entry("on"), riskyMerge: entry("on"), nightRun: night(-5 * HOUR, 10 * HOUR) } });
  const said = p.update();
  assert.equal(p.away(), null);
  assert.deepEqual([p.switches().nightRun, p.switches().riskyMerge], [undefined, undefined]);
  assert.match(said, /notice:[^\n]*riskyMerge/);
});

test("sets auto merge off where risky merge was off, with the sentence that turns it on again", T, (t) => {
  const p = scene(t, { switches: { autoMerge: entry("on") } });
  const said = p.update();
  assert.notEqual(p.switches().autoMerge?.value, "on");
  assert.match(said, /type "auto merge on" again: it now covers risky PRs/);
});

test("ends a running work --away with a notice, and unsets the old git keys", T, (t) => {
  const until = new Date(Date.now() + HOUR).toISOString();
  const p = scene(t, { keys: { ...Object.fromEntries(KEYS.map((key) => [key, until])), "trickster.mode": "away", "trickster.work": "night" } });
  const said = p.update();
  assert.equal(p.away(), null, "an agent could have written those keys");
  assert.match(said, /send "away" again/);
  assert.deepEqual(KEYS.filter((key) => p.key(key)), []);
});

test("drops the night profile, modes.default and modes.awayLengths from config and clone, keeps morning and the clone's weekly stop with a notice, and adds the deny rule", T, (t) => {
  const p = scene(t, {
    config: { work: { profiles: { night: { builders: 4 }, normal: { builders: 2 } } }, modes: { default: "Away", awayLengths: [2], morning: "07:00" } },
    saved: { "work.profiles.night.stories": 5, "modes.usageCap": 97, "work.profiles.normal.heavy": 2 },
  });
  const said = p.update();
  const config = read(p.config);
  assert.equal(config.version, require("../../scripts/lib/config").FORMAT);
  assert.ok(config.version > OLD, "one format step");
  assert.equal(config.work.profiles.night, undefined);
  assert.equal(config.work.profiles.normal.builders, 2);
  assert.deepEqual(config.modes, { morning: "07:00" });
  for (const key of ["work.profiles.night", "modes.default", "modes.awayLengths"]) assert.ok(said.includes(key), `a notice names ${key}: ${said}`);
  assert.deepEqual(p.saved(), { "modes.usageCap": 97, "work.profiles.normal.heavy": 2 });
  assert.ok(said.includes("weekly stop here is 97%, the project's is 85%: trickster set modes.usageCap --unset"), said);
  assert.ok(read(p.claude).permissions.deny.some((rule) => rule.includes("away.json")), "deny rule");
});

test("reads a config that still names the removed keys without them", T, (t) => {
  const p = scene(t, { config: { work: { profiles: { night: { builders: 4 } } }, modes: { default: "Away", awayLengths: [2] } } });
  const config = require("../../scripts/lib/config").loadConfig(p.wt);
  assert.equal(config.work?.profiles?.night, undefined);
  assert.deepEqual([config.modes.default, config.modes.awayLengths], [undefined, undefined]);
});
