// #1208 part A (docs/features/reviews-and-building.md value 1, Test plan "Journey start-list"): everything that stops a builder or
// test-writer is said at once, by the Agent hook and by `trickster story can-start`, which writes nothing and takes no
// place. Story #1 (a risky feature) has no spec and no tests; story #2 (docs) is what fills the builders' places.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, templateSet } = require("../helpers/project");
const { intake } = require("../helpers/retro-intake");
const { seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const CLI = path.join(ROOT, "bin", "trickster.js");
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const SPEC = /the spec is not ready/;
const TESTS = /has no tests-written fact/;
const PLACE = /\bbuilder places? (?:is|are) taken: #2/;
const YES = /can start \(not checked: Away, the brief\)/;
const ROUND = /no first round: ask 1-3 questions/;

/** p.canStart(id, ...args) → { status, text }; p.startAgent(role, id) → the hook's run (claimed when it passes); p.set(key, value) */
function world(t) {
  const p = intake(t, { story: false, config: { template: tpls, prGate: { testsFirst: ["feature", "fix"] } } });
  p.ok("add", "Target é", "--kind", "feature");
  p.ok("add", "Busy é", "--kind", "docs");
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items.find((one) => one.id === 1).route = { path: "risky" };
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  const cli = (args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "", ...env } });
  p.set = (key, value) => { const done = cli(["set", `work.profiles.normal.${key}`, String(value)]); assert.equal(done.status, 0, `set ${key}: ${done.stderr}`); };
  p.canStart = (id, args = ["--as", "builder"], env) => { const done = cli(["story", "can-start", String(id), ...args], env); return { status: done.status, text: `${done.stdout}${done.stderr}` }; };
  let count = 0;
  p.startAgent = (role, id, env = {}) => {
    const done = p.hook("agents-status", { hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent",
      tool_input: { subagent_type: `trickster:${role}`, description: `job ${count += 1}`, prompt: `Job card on story #${id}, branch feature/x.` } }, env);
    if (done.status === 0) p.hook("agents-status", { hook_event_name: "SubagentStart", session_id: "s1", agent_id: `a${count}`, agent_type: `trickster:${role}` }, env);
    return done;
  };
  p.mark = (id) => p.ok("log", String(id), "--kind", "decision", "--first-round", "--source", "their words é", "what they want é");
  p.snapshot = () => ["stories.json", "facts.jsonl", "agents-active.json"].map((name) => { try { return fs.readFileSync(path.join(p.state, name), "utf8"); } catch { return ""; } }).join("\u0000");
  return p;
}

/** The one line of `text` that matches, without the list's own marks */
const lineOf = (text, pattern) => {
  const found = text.split("\n").find((line) => pattern.test(line));
  assert.ok(found, `no line with ${pattern} in:\n${text}`);
  return found.replace(/^(?:Blocked: |- )/, "").trim();
};

test("three things missing: the hook and can-start print the same three lines, and only the hook records something", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.set("builders", 1);
  assert.equal(p.startAgent("builder", 2).status, 0, "the one place is taken");
  p.ok("list");
  const before = p.snapshot();
  const asked = p.canStart(1);
  assert.equal(asked.status, 1, asked.text);
  assert.equal(p.snapshot(), before, "can-start writes nothing and takes no place");
  const hook = p.startAgent("builder", 1);
  assert.equal(hook.status, 2, hook.stderr);
  assert.match(hook.stderr, /^Blocked: 3 things are missing for a builder on #1:/m);
  for (const pattern of [SPEC, TESTS, PLACE]) assert.equal(lineOf(asked.text, pattern), lineOf(hook.stderr, pattern), String(pattern));
  assert.equal(p.entries().filter((one) => one.signal === "brief-refused" && one.story === 1).length, 1, "the hook leaves its record");
});

test("one thing missing prints as today; with nothing missing can-start says so and the start passes; every role that needs a story is asked", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.set("builders", 1);
  assert.equal(p.startAgent("builder", 2).status, 0);
  p.ok("add", "Second é", "--kind", "docs");
  const one = p.canStart(3);
  assert.equal(one.status, 1, one.text);
  assert.match(one.text, PLACE);
  assert.doesNotMatch(one.text, /things are missing/);
  const hook = p.startAgent("builder", 3);
  assert.equal(hook.status, 2);
  assert.match(hook.stderr, /^Blocked: 1 builder places? (?:is|are) taken: #2/m, "the place line");
  p.set("builders", 2);
  const yes = p.canStart(3);
  assert.equal(yes.status, 0, yes.text);
  assert.match(yes.text, YES);
  assert.equal(p.startAgent("builder", 3).status, 0);
  const writer = p.canStart(3, ["--as", "spec-writer"]);
  assert.equal(writer.status, 0, writer.text);
  const reviewer = p.canStart(3, ["--as", "card-reviewer"]);
  assert.equal(reviewer.status, 0, reviewer.text);
  assert.match(reviewer.text, YES);
  const other = p.canStart(3, ["--as", "explore-cheap"]);
  assert.notEqual(other.status, 0, "a role that needs no story: " + other.text);
});

test("--model, --effort and --stronger stand for what the start and its brief would say", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.set("agents.builder.model", "haiku");
  const model = p.canStart(2, ["--as", "builder", "--model", "sonnet"]);
  assert.equal(model.status, 1, model.text);
  assert.match(model.text, /haiku/);
  const stronger = p.canStart(2, ["--as", "builder", "--model", "sonnet", "--stronger"]);
  assert.equal(stronger.status, 0, stronger.text);
  const effort = p.canStart(2, ["--as", "builder", "--model", "haiku", "--effort", "high"]);
  assert.equal(effort.status, 1, effort.text);
  assert.match(effort.text, /above medium/);
});

test("a locked list of agents keeps today's answer; an error no gate handles is a reason, so no start", { timeout: 300000 }, (t) => {
  const p = world(t);
  const lock = path.join(p.state, "agents-active.json.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const locked = p.startAgent("builder", 2);
  assert.equal(locked.status, 0, locked.stderr);
  const asked = p.canStart(2);
  assert.equal(asked.status, 0, asked.text);
  assert.match(asked.text, YES);
  fs.rmSync(lock, { force: true });

  // the in-flight cap's gate (one-list.js heldBy) throws: nothing handles that
  const fault = path.join(p.dir, "gate fault é.js");
  fs.writeFileSync(fault, `const Module = require("node:module"), load = Module._load;
Module._load = function (request) { const out = load.apply(this, arguments); if (/(^|[\\\\/])one-list(\\.js)?$/.test(request) && out.heldBy) out.heldBy = () => { throw new Error("injected gate fault"); }; return out; };
`);
  const env = { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fault.replace(/\\/g, "/")}"`.trim() };
  const hook = p.startAgent("builder", 2, env);
  assert.equal(hook.status, 2, `the start is refused: ${hook.stderr}`);
  assert.match(hook.stderr, /^Blocked: /m);
  const faulty = p.canStart(2, ["--as", "builder"], env);
  assert.equal(faulty.status, 1, faulty.text);
});

test("can-start says yes, another agent takes the last place: the hook still refuses", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.ok("add", "Second é", "--kind", "docs");
  p.set("builders", 1);
  const yes = p.canStart(3);
  assert.equal(yes.status, 0, yes.text);
  assert.equal(p.startAgent("builder", 2).status, 0);
  const hook = p.startAgent("builder", 3);
  assert.equal(hook.status, 2);
  assert.match(hook.stderr, PLACE);
});

test("a start below the line is told the command that exists: story accept", { timeout: 300000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "2");
  p.ok("idea", "An idea é");
  const hook = p.startAgent("builder", 3);
  assert.equal(hook.status, 2, hook.stderr);
  assert.match(hook.stderr, /below the line: trickster story accept 3\b/);
  assert.doesNotMatch(hook.stderr, /story triage/);
});

// #1289 part B
test("in a night run a risky story without the owner's yes says so to can-start and the hook; by day, or with tests written, it does not", { timeout: 300000 }, (t) => {
  const p = world(t);
  const held = /risky: its spec needs your yes/;
  p.mark(1);
  assert.doesNotMatch(p.canStart(1).text, held, "by day");
  seedState(trustDir(p.main), { nightRun: entry("12:00") });
  const asked = p.canStart(1);
  assert.equal(asked.status, 1, asked.text);
  assert.equal(lineOf(p.startAgent("builder", 1).stderr, held), lineOf(asked.text, held));
  p.ok("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234", failing: 1 }));
  assert.doesNotMatch(p.canStart(1).text, held, "work already begun goes on");
});

// #1406 (docs/features/reviews-and-building.md, journeys first-round and first-round-build)
test("first-round: a spec start is refused until the owner's answers are recorded; a subagent or any other decision does not count", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.ok("add", "Asked é", "--kind", "feature");
  for (const role of ["spec-writer", "spec-reviewer"]) {
    const done = p.startAgent(role, 3);
    assert.equal(done.status, 2, `${role}: ${done.stderr}`);
    assert.match(done.stderr, /#3: no first round: ask 1-3 questions \(goal, what you get, what stays out\), then: trickster story log 3 --kind decision --first-round --source /);
  }
  assert.equal(p.facts().filter((one) => one.kind === "agent-started").length, 0);
  const sub = p.hook("fact-guard", { hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: "ag-1", agent_type: "trickster:builder", tool_input: { command: 'trickster story log 3 --kind decision --first-round --source "x" "y"' } });
  assert.equal(sub.status, 2, sub.stderr);
  p.ok("log", "3", "--kind", "decision", "--source", "round cap: more", "another decision é");
  assert.match(p.startAgent("spec-writer", 3).stderr, ROUND, "an unmarked decision is no first round");
  p.mark(3);
  for (const role of ["spec-writer", "spec-reviewer"]) {
    const done = p.startAgent(role, 3);
    assert.equal(done.status, 0, `${role}: ${done.stderr}`);
  }
});

test("first-round-build: in a night run builder, test-writer and Codex wait for the first round, also on a chore; a mark, built work or a recovery passes", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.set("builders", 3);
  p.ok("add", "Marked é", "--kind", "docs");
  p.ok("add", "Built é", "--kind", "docs");
  seedState(trustDir(p.main), { nightRun: entry("12:00") });
  for (const role of ["builder", "test-writer", "codex"]) {
    const done = p.startAgent(role, 2);
    assert.equal(done.status, 2, `${role}: ${done.stderr}`);
    assert.match(done.stderr, ROUND, role);
  }
  const { storyReasons } = require("../../scripts/hooks/start-list");
  const store = require("../../scripts/story/store").openStore(p.main);
  const reasons = (recovering) => storyReasons({ root: store.root, store, now: Date.now(), agentsFile: path.join(store.dir, "agents-active.json") }, "builder", store.read().items.find((one) => one.id === 2), undefined, { recovering }).reasons.join("\n");
  assert.match(reasons(false), ROUND);
  assert.doesNotMatch(reasons(true), ROUND, "a lost start being recovered");
  p.mark(3);
  p.ok("fact", "4", "built", "--force", "test setup: no tool wrote it", "--by", "builder", "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234" }));
  for (const id of [3, 4]) {
    const done = p.startAgent("builder", id);
    assert.equal(done.status, 0, `#${id}: ${done.stderr}`);
  }
});

test("an error reading the unattended state is one reason, and the other gates are still asked", { timeout: 300000 }, (t) => {
  const p = world(t);
  const store = require("../../scripts/story/store").openStore(p.main);
  const item = store.read().items.find((one) => one.id === 1);
  const { storyReasons } = require("../../scripts/hooks/start-list");
  const ctx = { root: store.root, store, now: Date.now(), agentsFile: path.join(p.state, "agents-active.json") };
  const before = storyReasons(ctx, "builder", item).reasons;
  assert.ok(before.length, "the other gates have something to say");
  t.mock.method(require("../../scripts/story/round-cap"), "unattendedSince", () => { throw new Error("broken switch é"); });
  assert.deepEqual(storyReasons(ctx, "builder", item).reasons, ["the first round gate failed: broken switch é", ...before]);
});
