// Journey usage-limits (#1003, docs/specs/usage-cap-profile-knob.md, Test plan): the night cap on the owner's night run
// phrase, the weekly stop as a clone setting, and `trickster story orchestrate --limits` that prints both. The real chat
// hook and CLI in throwaway projects. Skill texts: test/lib/attended-away-rules.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { chatProject } = require("../helpers/switch-chat");
const { cli, entry, ghEnv } = require("../helpers/switch");
const { fixClock } = require("../helpers/fixed-clock");

const said = (p, prompt) => { const done = p.say(prompt); assert.equal(done.status, 0, `${prompt}: ${done.stderr}`); return done.context; };
const trickster = (p, args, cwd = p.wt, env = {}) => cli(args, cwd, { TRICKSTER_AGENT: "", ...ghEnv(p.dir), ...env });
const linesOf = (run) => run.stdout.split(/\r?\n/).filter(Boolean);
/** what `story orchestrate --limits` prints, the whole of it */
const limits = (p, cwd) => { const run = trickster(p, ["story", "orchestrate", "--limits"], cwd); assert.equal(run.status, 0, run.stdout + run.stderr); return linesOf(run); };
const set = (p, ...args) => { const run = trickster(p, ["set", ...args]); assert.equal(run.status, 0, `set ${args.join(" ")}: ${run.stderr}`); };
const STOP = (value) => `weekly stop: ${value} (modes.usageCap)`;

test("a night run takes a night cap, --limits prints it, a cap over the weekly stop never applies, a new phrase without one drops it", { timeout: 180000 }, (t) => {
  fixClock(t, 8); // near the night's end --limits also prints the wrap-up line (#1415)
  const p = chatProject(t);
  const reply = said(p, "night run until 12:00, cap 75%");
  assert.match(reply, /night run: until 12:00, night cap 75%/);
  assert.doesNotMatch(reply, /never applies/);
  assert.equal(p.saved().nightRun.cap, 75);
  assert.deepEqual(limits(p), [STOP("85%"), "night run: until 12:00, night cap 75%"]);
  assert.match(said(p, "night run until 12:00, cap 90"), /night cap 90% never applies: weekly stop 85% stops first/);
  assert.equal(p.saved().nightRun.cap, 90, "stored all the same");
  said(p, "night run until 12:00");
  assert.equal(p.saved().nightRun.cap, undefined);
  assert.deepEqual(limits(p), [STOP("85%"), "night run: until 12:00"]);
});

test("a night cap of 0, 101 or a word, a weekly stop of 49 and an agent's set are refused and store nothing", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  for (const cap of ["0", "101", "abc"]) {
    assert.match(said(p, `night run until 12:00, cap ${cap}`), /Switch not set: the night cap is a whole number from 1 to 100/, cap);
    p.unchanged(cap);
  }
  const low = trickster(p, ["set", "modes.usageCap", "49"]);
  assert.equal(low.status, 1, low.stdout);
  assert.match(low.stderr, /modes\.usageCap: a whole number from 50 to 100, or off/);
  const agent = trickster(p, ["set", "modes.usageCap", "100"], p.wt, { TRICKSTER_AGENT: "builder" });
  assert.equal(agent.status, 1, agent.stdout);
  assert.match(agent.stderr, /only the owner/);
  assert.deepEqual(limits(p), [STOP("85%"), "night run: off"]);
});

test("the night cap needs no comma and takes a spaced percent sign; other text after cap is refused", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  for (const tail of ["cap", "cap 75 percent", "cap: 75", "cap75x"]) {
    assert.match(said(p, `night run until 12:00 ${tail}`), /Switch not set: the night cap is a whole number from 1 to 100/, tail);
    p.unchanged(tail);
  }
  assert.match(said(p, "night run until 12:00 cap 75 %"), /night run: until 12:00, night cap 75%/);
});

test("the switch-set fact names the night cap", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  said(p, "night run until 12:00, cap 75");
  assert.equal(p.setFacts().at(-1).data.cap, 75);
});

test("night run off or a passed clock time leaves no night cap; both limits print even when another coordinator holds the clone", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  said(p, "night run until 12:00, cap 75");
  said(p, "night run off");
  assert.deepEqual(limits(p), [STOP("85%"), "night run: off"]);
  p.seed({ nightRun: { ...entry("12:00", 48), cap: 75 } });
  const [, lapsed] = limits(p);
  assert.match(lapsed, /^night run: off/);
  assert.doesNotMatch(lapsed, /cap/);
  fs.mkdirSync(p.state, { recursive: true });
  const lock = path.join(p.state, "coordinator.json");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const held = trickster(p, ["story", "orchestrate"]);
  assert.equal(held.status, 1, held.stdout + held.stderr);
  assert.match(held.stdout, /Another coordinator/);
  assert.deepEqual(linesOf(held).slice(0, 2), [STOP("85%"), lapsed]);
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
