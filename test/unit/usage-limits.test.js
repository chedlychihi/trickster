// Journey usage-limits (#1417, docs/specs/typed-setting-at-night.md part B, Test plan): one usage limit, modes.usageCap, set
// by the owner's night run phrase too, and `trickster story orchestrate --limits` that prints it with the night run. The real
// chat hook and CLI in throwaway projects. Skill texts: test/lib/attended-away-rules.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const { chatProject, HOOK } = require("../helpers/switch-chat");
const { cli, entry, ghEnv, nightEntry } = require("../helpers/switch");

const said = (p, prompt) => { const done = p.say(prompt); assert.equal(done.status, 0, `${prompt}: ${done.stderr}`); return done.context; };
const trickster = (p, args, cwd = p.wt, env = {}) => cli(args, cwd, { TRICKSTER_AGENT: "", ...ghEnv(p.dir), ...env });
const linesOf = (run) => run.stdout.split(/\r?\n/).filter(Boolean);
/** what `story orchestrate --limits` prints, the whole of it */
const limits = (p, cwd) => { const run = trickster(p, ["story", "orchestrate", "--limits"], cwd); assert.equal(run.status, 0, run.stdout + run.stderr); return linesOf(run); };
const set = (p, ...args) => { const run = trickster(p, ["set", ...args]); assert.equal(run.status, 0, `set ${args.join(" ")}: ${run.stderr}`); };
const STOP = (value) => `weekly stop: ${value} (modes.usageCap)`;

/** the first line the phrase with a cap answers */
const MOVED = (from, to) => `weekly stop: ${from} -> ${to} (modes.usageCap). It stays after the night run.`;
const WRONG = "Switch not set: modes.usageCap: a whole number from 50 to 100, or off";
const settingsFile = (p) => path.join(p.trust, "settings.json");
const settings = (p) => (fs.existsSync(settingsFile(p)) ? JSON.parse(fs.readFileSync(settingsFile(p), "utf8")) : {});
const capOf = (p) => settings(p)["modes.usageCap"]?.value;

test("sets modes.usageCap from the night run phrase and replies old and new value", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  const [first, second] = said(p, "night run until 12:00, cap 75%").split("\n");
  assert.equal(first, MOVED("85%", "75%"));
  assert.equal(second, "night run: until 12:00");
  assert.equal(capOf(p), 75);
  assert.equal(settings(p)["modes.usageCap"].by, "owner");
  assert.equal(p.saved().nightRun.value, "12:00");
  assert.equal(p.saved().nightRun.cap, undefined);
  assert.deepEqual(limits(p), [STOP("75%"), "night run: until 12:00"]);
});

test("turns the weekly stop off with cap off, and a phrase without a cap leaves it alone", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  assert.equal(said(p, "night run until 12:00 cap off").split("\n")[0], MOVED("85%", "off"));
  assert.equal(limits(p)[0], STOP("off"));
  assert.doesNotMatch(said(p, "night run until 13:00"), /weekly stop/);
  assert.equal(capOf(p), "off");
});

test("refuses a cap of 30, 101 or a word with the setting's words, writes neither, and takes 60 sent again", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  for (const cap of ["30", "101", "abc"]) {
    assert.equal(said(p, `night run until 12:00, cap ${cap}`), WRONG, cap);
    p.unchanged(cap);
    assert.deepEqual(settings(p), {}, cap);
  }
  const low = trickster(p, ["set", "modes.usageCap", "49"]);
  assert.equal(low.status, 1, low.stdout);
  assert.match(low.stderr, /modes\.usageCap: a whole number from 50 to 100, or off/);
  const agent = trickster(p, ["set", "modes.usageCap", "100"], p.wt, { TRICKSTER_AGENT: "builder" });
  assert.equal(agent.status, 1, agent.stdout);
  assert.match(agent.stderr, /only the owner/);
  assert.deepEqual(limits(p), [STOP("85%"), "night run: off"]);
  assert.equal(said(p, "night run until 12:00, cap 60").split("\n")[0], MOVED("85%", "60%"));
});

test("ignores the night cap an older version stored on the night run", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  const night = nightEntry();
  p.seed({ nightRun: { ...night, cap: 75 } });
  assert.deepEqual(limits(p), [STOP("85%"), `night run: until ${night.value}`]);
});

test("prints both limits, a lapsed night run too, even when another coordinator holds the clone", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  p.seed({ nightRun: entry("12:00", 48) });
  const [, lapsed] = limits(p);
  assert.match(lapsed, /^night run: off/);
  fs.mkdirSync(p.state, { recursive: true });
  const lock = path.join(p.state, "coordinator.json");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const held = trickster(p, ["story", "orchestrate"]);
  assert.equal(held.status, 1, held.stdout + held.stderr);
  assert.match(held.stdout, /Another coordinator/);
  assert.deepEqual(linesOf(held).slice(0, 2), [STOP("85%"), lapsed]);
});

test("keeps the limit after night run off, until the owner sets it again", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  said(p, "night run until 12:00 cap 60");
  said(p, "night run off");
  assert.deepEqual(limits(p), [STOP("60%"), "night run: off"]);
  assert.match(said(p, "set modes.usageCap 85"), /60 -> 85\. Done by the hook/);
  assert.equal(limits(p)[0], STOP("85%"));
});

test("answers busy and writes nothing while the lock is held", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  const lock = `${p.file}.lock`; // the settings and the switches share it
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  t.after(() => fs.rmSync(lock, { force: true }));
  assert.match(said(p, "night run until 12:00, cap 60"), /^(Switch n|N)ot set: busy\. Say it again\.$/);
  p.unchanged("lock held");
  assert.deepEqual(settings(p), {});
});

test("says the limit is set and the night run is not when only the night run cannot be written", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  // the shared lock turns busy once the limit is on disk
  const busy = path.join(p.dir, "busy.js");
  fs.writeFileSync(busy, `const fs = require("node:fs"), artifacts = require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "artifacts.js"))});
const real = artifacts.withLock;
artifacts.withLock = (file, fn, options) => {
  if (file.endsWith("switches.json") && fs.existsSync(${JSON.stringify(settingsFile(p))})) throw new Error(file + " is locked");
  return real(file, fn, options);
};
`);
  const input = JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: p.wt, prompt: "night run until 12:00, cap 60" });
  const env = { ...process.env, CLAUDECODE: "1", CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_LOAD_FACTOR: "3" };
  delete env.TRICKSTER_AGENT;
  const run = spawnSync(process.execPath, ["--require", busy, HOOK], { cwd: p.wt, input, encoding: "utf8", windowsHide: true, timeout: 120000, env });
  assert.equal(run.status, 0, run.stderr);
  const [first, ...rest] = JSON.parse(run.stdout).hookSpecificOutput.additionalContext.split("\n");
  assert.equal(first, MOVED("85%", "60%"));
  assert.match(rest.join("\n"), /not set[^\n]*busy|busy[^\n]*not set/i);
  assert.equal(capOf(p), 60);
  p.unchanged("night run not written");
});

test("the owner turns the weekly stop off, to a number and back to the team's value, on this clone only", { timeout: 180000 }, (t) => {
  const p = chatProject(t, { modes: { usageCap: 70 } });
  const config = () => fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8");
  const committed = config();
  assert.equal(limits(p)[0], STOP("70%"), "the committed team value with no clone entry");
  set(p, "modes.usageCap", "off");
  assert.equal(limits(p)[0], STOP("off"));
  const other = path.join(p.dir, "zweiter Klön");
  gitIn(p.dir, "clone", "-q", p.main, other);
  assert.equal(limits(p, other)[0], STOP("70%"), "a second clone keeps the team's stop");
  set(p, "modes.usageCap", "60");
  assert.equal(limits(p)[0], STOP("60%"));
  set(p, "--unset", "modes.usageCap");
  assert.equal(limits(p)[0], STOP("70%"));
  assert.equal(config(), committed);
});
