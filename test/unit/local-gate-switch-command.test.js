// #749 part 1 (docs/specs/local-gate-switch.md, values 1-3, 9, 11-13; Test plan rows 11, 16, 18, 19, 20): `trickster switch` lists,
// prints, sets and clears the per-clone switches, keeps them in <trustDir>/switches.json, writes the switch-set fact, refuses an
// agent, reads a bad file as the default, and `trickster doctor` warns of a switch left off. Printing every line in the other
// commands is local-gate-switch-prints.test.js. Choices of these tests (the spec leaves them): the list row is
// `<name>: <value> (default <default>)` with a trailing ` *` when not the default; the state value is the string "on"/"off".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, saveCopy } = require("../helpers/project");
const { switchProject, entry, OFF, cli, ghEnv } = require("../helpers/switch");

const T = { timeout: 180000 };
const LINE = (value) => new RegExp(`^local gate: ${value}$`, "gm");
const LOOSER = /the local merge gate no longer runs for config, workflow and risky-path PRs/;

test("switch: the list shows localGate with its value and default, no mark at the default, and heavySlots read-only from config", T, (t) => {
  const p = switchProject(t, { heavySlots: 3 });
  const done = p.run([]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /^localGate: on \(default on\)$/m);
  assert.match(done.stdout, /^heavySlots: config key, 3$/m);
});

test("switch <name>: prints that switch's one line, `local gate: on`, exactly once", T, (t) => {
  const p = switchProject(t);
  const done = p.run(["localGate"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal((done.stdout.match(LINE("on")) || []).length, 1, done.stdout);
});

test("switch <name> off: is kept for the clone with who and when, shown with the non-default mark, and says what got looser and how to restore", T, (t) => {
  const p = switchProject(t);
  const done = p.run(["localGate", "off"]);
  assert.equal(done.status, 0, done.stderr);
  const kept = p.saved().localGate;
  assert.equal(kept.value, "off");
  assert.ok(kept.by && Number.isFinite(Date.parse(kept.at)), JSON.stringify(kept));
  assert.match(done.stdout, LOOSER);
  assert.match(done.stdout, /trickster switch localGate --clear/);
  assert.match(p.run([]).stdout, /^localGate: off \(default on\) \*$/m);
  assert.match(p.run(["localGate"]).stdout, LINE("off"));
});

test("switch: the file is atomic JSON in the trust folder, shared with the clone's other worktrees", T, (t) => {
  const p = switchProject(t);
  p.run(["localGate", "off"]);
  assert.deepEqual(Object.keys(p.saved()), ["localGate"]);
  assert.deepEqual(p.leftovers(), { state: [], trust: ["switches.json"] }, "no temp file, nothing in the state folder");
  assert.match(p.run(["localGate"], {}, p.main).stdout, LINE("off"), "the main checkout reads the worktree's switch");
});

test("switch <name> --clear and switch <name> <default>: delete the key, a missing file is all defaults", T, (t) => {
  const p = switchProject(t);
  p.run(["localGate", "off"]);
  assert.equal(p.run(["localGate", "--clear"]).status, 0);
  assert.equal(p.saved()?.localGate, undefined);
  p.run(["localGate", "off"]);
  assert.equal(p.run(["localGate", "on"]).status, 0);
  assert.equal(p.saved()?.localGate, undefined, "a value equal to the default is not stored");
  assert.match(p.run(["localGate"]).stdout, LINE("on"));
});

test("switch: a change writes one switch-set fact with who, the name, the value before and after", T, (t) => {
  const p = switchProject(t);
  p.run(["localGate", "off"]);
  const [fact, ...rest] = p.setFacts();
  assert.equal(rest.length, 0);
  assert.deepEqual([fact.data.name, fact.data.from, fact.data.to], ["localGate", "on", "off"]);
  assert.ok(fact.data.by);
  p.run(["localGate", "--clear"]);
  assert.deepEqual(p.setFacts().map((one) => [one.data.from, one.data.to]), [["on", "off"], ["off", "on"]]);
});

test("switch: the same value writes no fact", T, (t) => {
  const p = switchProject(t);
  assert.equal(p.run(["localGate", "on"]).status, 0);
  assert.equal(p.run(["localGate", "--clear"]).status, 0);
  p.run(["localGate", "off"]);
  p.run(["localGate", "off"]);
  assert.equal(p.setFacts().length, 1);
});

test("switch: two clones keep separate switches, two worktrees of one clone share one", T, (t) => {
  const one = switchProject(t), two = switchProject(t);
  one.run(["localGate", "off"]);
  assert.match(two.run(["localGate"]).stdout, LINE("on"));
  assert.match(one.run(["localGate"], {}, one.main).stdout, LINE("off"));
  assert.match(one.run(["localGate"], {}, one.wt).stdout, LINE("off"));
});

test("switch: the usage and refusal texts of value 13, each saving nothing", T, (t) => {
  const p = switchProject(t);
  const cases = [
    [["--clear", "localGate"], /trickster switch: usage: trickster switch \[<name> \[<value>\|--clear\]\]/],
    [["--story", "1"], /trickster switch: (usage|unexpected argument "--story")/],
    [["localGate", "off", "extra"], /trickster switch: unexpected argument "extra"/],
    [["turbo", "off"], /trickster switch: unknown switch "turbo"; choose .*localGate/],
    [["on", "localGate"], /trickster switch: usage: trickster switch/],
    [["localGate", "maybe"], /trickster switch: localGate takes on\|off/],
  ];
  for (const [args, text] of cases) {
    const done = p.run(args);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, text, args.join(" "));
  }
  assert.equal(p.saved(), null);
  assert.equal(p.setFacts().length, 0);
});

test("switch: an agent cannot set, change or clear a switch and the file stays as it was; printing works", T, (t) => {
  const p = switchProject(t);
  p.run(["localGate", "off"]);
  const before = fs.readFileSync(p.file, "utf8");
  for (const args of [["localGate", "off"], ["localGate", "on"], ["localGate", "--clear"]]) {
    const done = p.run(args, { TRICKSTER_AGENT: "builder" });
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /only the owner sets a switch: an agent may only print it/, args.join(" "));
  }
  assert.equal(fs.readFileSync(p.file, "utf8"), before);
  assert.equal(p.setFacts().length, 1);
  assert.match(p.run(["localGate"], { TRICKSTER_AGENT: "builder" }).stdout, LINE("off"));
  assert.equal(p.run([], { TRICKSTER_AGENT: "builder" }).status, 0);
});

test("switch: inside Claude Code, an agent whose last logged call is within 30 s is an agent (#756 value 1: the window is 30 s for every owner verb)", T, (t) => {
  const p = switchProject(t);
  p.agentCalled(5);
  const done = p.run(["localGate", "off"], { CLAUDECODE: "1" });
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /only the owner sets a switch/);
  assert.equal(p.saved(), null);
});

test("switch: scripts/switch/cli.js run directly saves nothing; bin/trickster.js is the only entry", T, (t) => {
  const p = switchProject(t);
  assert.equal(p.run(["localGate", "off"]).status, 0);
  const before = fs.readFileSync(p.file, "utf8");
  for (const args of [["localGate", "on"], ["localGate", "--clear"]]) {
    spawnSync(process.execPath, [path.join(ROOT, "scripts", "switch", "cli.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 90000 });
    assert.equal(fs.readFileSync(p.file, "utf8"), before, `direct: ${args.join(" ")}`);
  }
});

// --- row 16: a failing read gives the default for the failing entry (every entry when the file is unreadable) ----------
const UNREADABLE = /^local gate: on \(switches\.json unreadable: .+\)$/m;
test("switch: an unreadable file (bad JSON, a non-object, a directory) gives the default and the unreadable line, never off", T, (t) => {
  const p = switchProject(t);
  const states = { "bad JSON": "{not json", "an array": "[1]", "a string": '"off"', "a directory": null };
  for (const [name, text] of Object.entries(states)) {
    if (text === null) { fs.rmSync(p.file, { recursive: true, force: true }); fs.mkdirSync(p.file, { recursive: true }); } else p.seed(text);
    const done = p.run(["localGate"]);
    assert.equal(done.status, 0, `${name}: ${done.stderr}`);
    assert.match(done.stdout, UNREADABLE, name);
  }
});

test("switch: a wrong-type value for localGate gives on with the unreadable line; an unknown name beside it changes no other entry", T, (t) => {
  const p = switchProject(t);
  p.seed({ localGate: entry(7) });
  assert.match(p.run(["localGate"]).stdout, UNREADABLE);
  p.seed({ localGate: entry("off"), bogus: entry("off") });
  const done = p.run(["localGate"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /^local gate: off \(switches\.json unreadable: unknown switch "bogus"\)$/m, "the good entry still counts, and the unknown name is named");
});

test("switch: the last switch-set fact is shown by `story status`, and heavySlots without a config value prints no `undefined`", T, (t) => {
  const p = switchProject(t);
  p.run(["localGate", "off"]);
  const done = cli(["story", "status", "--no-file"], p.wt, ghEnv(p.dir));
  assert.match(done.stdout, /^last switch change: localGate on -> off at \S+ by owner$/m, done.stdout + done.stderr);
  assert.doesNotMatch(p.run([]).stdout, /undefined/);
});

test("switch: a missing trust folder is all defaults: localGate on", T, (t) => {
  const p = switchProject(t);
  fs.rmSync(p.trust, { recursive: true, force: true });
  const done = p.run(["localGate"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /^local gate: on/m);
});

test("switch: a write that fails changes nothing and exits 1 (a directory named switches.json)", T, (t) => {
  const p = switchProject(t);
  fs.mkdirSync(p.file, { recursive: true });
  const done = p.run(["localGate", "off"]);
  assert.equal(done.status, 1, done.stderr);
  assert.equal(fs.statSync(p.file).isDirectory(), true);
  assert.equal(p.setFacts().length, 0);
});

// --- row 19: doctor warns, never fails ------------------------------------------------------------------------------
function doctor(t, state) {
  const p = switchProject(t);
  saveCopy(p.main);
  if (state) p.seed(state);
  return cli(["doctor"], p.main, ghEnv(p.dir));
}
test("doctor: a switch non-default for 25 h warns with its name, value, age and the way back; exit stays 0", T, (t) => {
  const done = doctor(t, OFF(25));
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout, /warning: switch localGate is off since \S+ \(25 h; default on\): trickster switch localGate --clear/);
});

test("doctor: the warning starts after 24 h: 23 h and a value at its default do not warn, 25 h does", T, (t) => {
  assert.match(doctor(t, OFF(25)).stdout, /warning: switch localGate/, "25 h warns");
  const recent = doctor(t, OFF(23));
  assert.equal(recent.status, 0, recent.stdout + recent.stderr);
  assert.doesNotMatch(recent.stdout, /warning: switch/);
  const plain = doctor(t, { localGate: entry("on", 30) });
  assert.equal(plain.status, 0);
  assert.doesNotMatch(plain.stdout, /warning: switch/);
});
