// Story management, PR 1, part 2 (docs/specs/story-management.md): main stories, milestones, caps, steps as to-dos,
// the log, and the facts rebuilt by doctor --restore. Part 1: story-management.test.js.
const test = require("node:test");
const { commitFor } = require("../helpers/tick");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { storyProject, CLI } = require("../helpers/story-mgmt");

const refused = (done, pattern) => { assert.equal(done.status, 1, `expected a refusal, got exit ${done.status}: ${done.stdout}`); if (pattern) assert.match(done.stderr, pattern); };

test("steps are to-dos: the text stored whole (#345); task, tick and untick are aliases; the log keeps decisions", (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart", "--done-when", "it works");
  const long = `Wire the order form to the payment service ${"and then check the totals ".repeat(4)}end`;
  assert.ok(long.length > 120 && long.length < 200);
  p.ok("step", "add", "1", "task", long, "--serves", "1");
  assert.equal(p.item(1).steps[0].text, long, "stored whole, never cut");
  assert.equal(p.item(1).steps[0].details, undefined);
  p.ok("step", "add", "1", "task", "short one", "--serves", "1");
  assert.equal(p.item(1).steps[1].details, undefined);
  p.ok("step", "add", "1", "task", "via the task alias", "--serves", "1");
  assert.deepEqual(p.item(1).steps.map((step) => step.text).slice(1), ["short one", "via the task alias"]);
  assert.ok(!p.item(1).tasks?.length, "tasks merge into steps");
  p.ok("tick", "1.3", commitFor(p.wt, 1), "--by", "builder");
  const step = p.item(1).steps[2];
  assert.deepEqual([step.done, step.doneBy, typeof step.doneAt, typeof step.addedAt], [true, "builder", "string", "string"]);
  p.ok("untick", "1", "3");
  assert.equal(p.item(1).steps[2].done, false);
  p.ok("tick", "1.2", commitFor(p.wt, 1));
  assert.equal(p.item(1).steps[1].done, true);

  p.ok("log", "1", "--kind", "decision", "--source", "owner 28-11", "Use the hosted form"); // #313: a decision names its source
  const entry = p.item(1).log.at(-1);
  assert.deepEqual([entry.kind, entry.text, typeof entry.at, typeof entry.by], ["decision", "Use the hosted form", "string", "string"]);
  refused(p.run("log", "1", "--kind", "gossip", "x"), /decision|report|note|later|moved-in/);
  refused(p.run("log", "1", "--kind", "note", "x".repeat(2001)), /2000/);
  refused(p.run("log", "1", "--kind", "note", ""), undefined);
  assert.equal(p.item(1).steps.length, 3, "a decision is never a step");
  assert.equal(p.run("log", "1").status, 0, "story log without --kind still prints the stage log");
});

test("the stale clock: touchedAt moves with a step, a log entry, a fact or a set, and not with a read", (t) => {
  const p = storyProject(t);
  p.ok("add", "Clocked", "--done-when", "it works");
  const stamps = [p.item(1).touchedAt];
  assert.ok(Date.parse(stamps[0]) > 0, "a new story is touched");
  for (const args of [["step", "add", "1", "task", "one", "--serves", "1"], ["log", "1", "--kind", "note", "n"], ["fact", "1", "built", "--force", "test setup: no tool wrote it"], ["set", "1", "--about", "x"]]) {
    const before = Date.parse(p.item(1).touchedAt);
    const wait = Date.now() + 15;
    while (Date.now() < wait); // the clock must tick between two writes
    p.ok(...args);
    assert.ok(Date.parse(p.item(1).touchedAt) > before, `${args[0]} touches the story`);
  }
  const seen = p.item(1).touchedAt;
  p.ok("list");
  p.ok("show", "1");
  assert.equal(p.item(1).touchedAt, seen, "reading changes nothing");
});

test("restore: the facts of an old list (main-added and the rest, triaged) still rebuild it", (t) => {
  const p = storyProject(t);
  const prs = path.join(p.dir, "prs.json");
  fs.writeFileSync(prs, "[]");
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: prs };
  p.ok("clone", "a");
  p.ok("add", "Core");
  p.ok("add", "Docs");
  p.ok("add", "Keep me");
  p.ok("idea", "An idea", "--why", "Why and what");
  p.ok("idea", "A declined idea", "--why", "Why and what");
  p.ok("add", "Park me");
  p.ok("hold", String(p.id("Park me")), "later", "--until", "2099-12-31");
  // the facts an older version wrote for its main stories and its triage
  const store = require("../../scripts/story/store").openStore(p.wt);
  const { event } = require("../../scripts/story/management");
  const old = [["Core", "main-added", { title: "Core" }], ["Core", "main-renamed", { title: "Platform" }], ["Docs", "main-added", { title: "Docs" }],
    ["Docs", "main-retired", {}], ["A declined idea", "triaged", { exit: "decline", reason: "no fit" }]];
  for (const [title, kind, data] of old) {
    const id = p.id(title);
    const done = store.change((list) => event(list, list.items.find((one) => one.id === id), kind, data, { by: "you", now: store.now() }));
    assert.ok(!done.error, done.error);
  }
  fs.rmSync(path.join(p.state, "stories.json"));
  const restored = spawnSync(process.execPath, [CLI, "doctor", "--restore"], { cwd: p.wt, encoding: "utf8", windowsHide: true, env });
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(p.byTitle("Platform").level, "story", "an old main story comes back under its last name, converted");
  assert.equal(p.byTitle("Docs").resolution?.kind, "wont-do", "a retired one stays ended");
  assert.equal(p.byTitle("An idea").stage, "inbox", "an idea is still an idea");
  assert.equal(p.byTitle("Keep me").stage, "todo");
  const declined = p.byTitle("A declined idea");
  assert.deepEqual([declined.stage, declined.resolution?.kind, declined.resolution?.reason], ["done", "wont-do", "no fit"]);
  assert.equal(p.byTitle("Park me").stage, "hold");
});
