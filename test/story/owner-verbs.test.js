// #756 parts 1 and 2 (docs/specs/agent-mark.md, Spec values 1-2; Test plan "Journey owner-verbs"): an owner command typed by the
// main conversation goes through while agents run, and an agent's own owner verb is still refused. Fake hook payloads, the real
// fact-guard hook and the real CLI, a temp project (spaces, non-ASCII letters), nothing shared.
// Choices of these tests (the spec leaves them): the log's `cmd` holds the verb's words (`switch autoMerge on`, `profile quick`);
// the `$` refusal is the hook's, for every caller (exit 2, the line on stderr), since the shell expands the variable before the CLI
// runs and the CLI cannot see it; a call 120 s old is outside the 30 s window.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { guard, calls, loggedCmd } = require("../helpers/story-facts-setup");
const { cli } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const mine = (t) => { const p = storyProject(t, { template: tpls }); fs.mkdirSync(p.state, { recursive: true }); return p; };
/** a trickster command inside Claude Code, run by the main conversation (no TRICKSTER_AGENT mark) */
const inside = (p, args) => cli(args, p.wt, { CLAUDECODE: "1", CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "" });
const said = (run) => `${run.stdout}\n${run.stderr}`;
const switched = (p) => { const file = path.join(trustDir(p.main), "switches.json"); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).autoMerge?.value : undefined; };
const logged = (p, words) => calls(p).some((one) => Array.isArray(one.cmd) && one.cmd.some((part) => part.includes(words)));
const WINDOW_AGO = 120000; // outside the 30 s window
const IN_WINDOW = 1000;

test("1. the hook logs a `switch` typed by the main conversation with its words", { timeout: 120000 }, (t) => {
  const p = mine(t);
  assert.equal(guard(p, "trickster switch autoMerge on").status, 0);
  assert.ok(logged(p, "switch autoMerge on"), JSON.stringify(calls(p)));
});

test("1. the hook logs a `profile` choice typed by the main conversation with its words", { timeout: 120000 }, (t) => {
  const p = mine(t);
  assert.equal(guard(p, "trickster profile quick").status, 0);
  assert.ok(logged(p, "profile quick"), JSON.stringify(calls(p)));
});

test("1. the other owner verbs stay logged with their words (work, story set, sweep apply, fact --force, traps flush)", { timeout: 120000 }, (t) => {
  const p = mine(t);
  const words = ["work --away 5", "story set 1 --title x", "story sweep apply plan.json", "story fact 1 built --force repair", "traps flush"];
  for (const one of words) assert.equal(guard(p, `trickster ${one}`).status, 0, one);
  for (const one of words) assert.ok(logged(p, one), `${one} in ${JSON.stringify(calls(p).map((call) => call.cmd))}`);
});

test("1. an agent's call older than 30 s does not refuse the owner's switch inside Claude Code", { timeout: 120000 }, (t) => {
  const p = mine(t);
  loggedCmd(p, "builder", WINDOW_AGO, null);
  assert.equal(guard(p, "trickster switch autoMerge on").status, 0);
  const run = inside(p, ["switch", "autoMerge", "on"]);
  assert.equal(run.status, 0, said(run));
  assert.equal(switched(p), "on");
});

test("1. an agent's call inside the 30 s window still refuses a switch, and nothing is written", { timeout: 120000 }, (t) => {
  const p = mine(t);
  loggedCmd(p, "builder", IN_WINDOW, null);
  const run = inside(p, ["switch", "autoMerge", "on"]);
  assert.equal(run.status, 1, said(run));
  assert.match(said(run), /only the owner sets a switch/);
  assert.equal(switched(p), undefined);
});

test("1. an agent's call older than 30 s does not refuse the owner's profile choice", { timeout: 120000 }, (t) => {
  const p = mine(t);
  loggedCmd(p, "builder", WINDOW_AGO, null);
  assert.equal(guard(p, "trickster profile quick").status, 0);
  const run = inside(p, ["profile", "quick"]);
  assert.equal(run.status, 0, said(run));
  assert.match(run.stdout, /profile: quick/);
});

test("1. `story sweep apply` by the main conversation applies while an agent's call is in the window", { timeout: 120000 }, (t) => {
  const p = mine(t);
  const file = path.join(p.dir, "sweep apply é.json");
  fs.writeFileSync(file, JSON.stringify({ sweepAt: new Date().toISOString(), goal: "Clean board é", items: [] }));
  loggedCmd(p, "builder", IN_WINDOW, null);
  assert.equal(guard(p, `trickster story sweep apply "${file}"`).status, 0);
  const run = inside(p, ["story", "sweep", "apply", file]);
  assert.equal(run.status, 0, said(run));
});

test("2. an owner verb holding a variable is refused with the literal-value line, whoever types it", { timeout: 120000 }, (t) => {
  const p = mine(t);
  for (const command of ["trickster profile $p", "trickster switch autoMerge $env:V", "trickster work --away $n", "trickster story sweep apply $file", "trickster traps flush $x"]) {
    const run = guard(p, command);
    assert.equal(run.status, 2, `${command}: ${said(run)}`);
    assert.match(run.stderr, /run it with the literal value/, command);
  }
  assert.ok(!logged(p, "$"), "a refused call is never logged");
});

test("2. the same verbs with literal values, and other commands holding a variable, pass", { timeout: 120000 }, (t) => {
  const p = mine(t);
  for (const command of ["trickster profile quick", "trickster switch autoMerge on", "echo $HOME", "node -e \"console.log(process.env.HOME)\" $x"]) {
    const run = guard(p, command);
    assert.equal(run.status, 0, `${command}: ${said(run)}`);
  }
});

test("1. fix round: a hidden call in the window is no owner's verb: only the logged words clear an agent's call", { timeout: 120000 }, (t) => {
  const p = mine(t);
  assert.equal(guard(p, "trickster switch autoMerge on").status, 0); // the owner's own, logged
  loggedCmd(p, "builder", IN_WINDOW, null);
  const run = inside(p, ["switch", "autoMerge", "off"]); // other words (a script or node -e): no logged match
  assert.equal(run.status, 1, said(run));
  assert.equal(switched(p), undefined);
  const same = inside(p, ["switch", "autoMerge", "on"]); // the words the owner's call logged
  assert.equal(same.status, 0, said(same));
  assert.equal(switched(p), "on");
});
