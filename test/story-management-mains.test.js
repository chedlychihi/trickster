// Story management, PR 1, part 2 (docs/specs/story-management.md): main stories, milestones, caps, steps as to-dos,
// the log, and the facts rebuilt by doctor --restore. Part 1: story-management.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./helpers/project");
const { storyProject, CLI } = require("./helpers/story-mgmt");

const refused = (done, pattern) => { assert.equal(done.status, 1, `expected a refusal, got exit ${done.status}: ${done.stdout}`); if (pattern) assert.match(done.stderr, pattern); };
const kinds = (p) => p.facts().map((fact) => fact.kind);

test("main stories: add, rename, merge and retire (a retired one needs its open stories moved first), each with its fact", (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Core");
  p.ok("main", "add", "Docs");
  const [core, docs] = [p.id("Core"), p.id("Docs")];
  p.ok("add", "Login", "--parent", String(core));
  const login = p.id("Login");
  p.ok("main", "rename", String(core), "Platform");
  assert.equal(p.item(core).title, "Platform");
  p.ok("main", "merge", String(core), String(docs));
  assert.equal(p.item(login).parent, docs, "its stories move to the other main story");
  const gone = p.item(core);
  assert.ok(!gone || gone.resolution || gone.stage === "done", "the merged main story is no longer active");
  refused(p.run("main", "retire", String(docs)), new RegExp(`#${login}`));
  p.ok("set", String(login), "--parent", "none");
  p.ok("main", "retire", String(docs));
  assert.deepEqual(["main-added", "main-renamed", "main-merged", "main-retired"].filter((kind) => !kinds(p).includes(kind)), []);
  refused(p.run("main", "rename", "999", "Nope"), /999/);
  refused(p.run("main", "add", ""), undefined);
  refused(p.run("main", "retire", String(login)), /main/i); // a story is not a main story
});

test("caps: caps.mains refuses another main story; planned stories are uncapped and wait in To do, never the Inbox", (t) => {
  const p = storyProject(t, { stories: { caps: { mains: 2 } } });
  p.ok("main", "add", "One");
  p.ok("main", "add", "Two");
  refused(p.run("main", "add", "Three"), /2\/2/);
  p.ok("main", "retire", String(p.id("Two")));
  p.ok("main", "add", "Three"); // a retired main story no longer counts
  const one = String(p.id("One"));
  for (const title of ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"]) p.ok("add", title, "--parent", one);
  assert.deepEqual(["First", "Sixth"].map((title) => p.byTitle(title).stage), ["todo", "todo"], "a sixth planned story is not queued in the Inbox");
  p.ok("add", "Elsewhere");
  p.ok("set", String(p.id("Elsewhere")), "--parent", one); // a typed move into a main with six planned stories is not refused
  assert.equal(p.byTitle("Elsewhere").parent, Number(one));
  p.ok("main", "merge", one, String(p.id("Three"))); // seven open stories join another main without a refusal
});

test("milestones: story set --milestone, and story milestones prints done of total; done with its last story", (t) => {
  const p = storyProject(t);
  p.ok("add", "A");
  p.ok("add", "B");
  p.ok("add", "C");
  p.ok("set", "1", "--milestone", "v0.2.0");
  p.ok("set", "2", "--milestone", "v0.2.0");
  assert.equal(p.item(1).milestone, "v0.2.0");
  assert.equal(p.item(3).milestone, null);
  p.ok("done", "1");
  const half = p.ok("milestones");
  assert.match(half, /v0\.2\.0.*1\/2/);
  assert.doesNotMatch(half, /v0\.2\.0.*done/i);
  p.ok("done", "2");
  assert.match(p.ok("milestones"), /v0\.2\.0.*2\/2.*done/i);
});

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
  p.ok("tick", "1", "3", "--by", "builder");
  const step = p.item(1).steps[2];
  assert.deepEqual([step.done, step.doneBy, typeof step.doneAt, typeof step.addedAt], [true, "builder", "string", "string"]);
  p.ok("untick", "1", "3");
  assert.equal(p.item(1).steps[2].done, false);
  p.ok("step-done", "1", "2");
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

test("restore: resolved, triaged and main-story facts rebuild the Inbox, the resolutions and the main stories", (t) => {
  const p = storyProject(t);
  const prs = path.join(p.dir, "prs.json");
  fs.writeFileSync(prs, "[]");
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: prs };
  p.ok("clone", "a");
  p.ok("main", "add", "Core");
  p.ok("add", "Keep me");
  p.ok("idea", "An idea");
  p.ok("idea", "A declined idea");
  p.ok("triage", String(p.id("A declined idea")), "decline", "--reason", "no fit");
  p.ok("add", "Park me");
  p.ok("resolve", String(p.id("Park me")), "parked", "--until", "2026-12-31");
  fs.rmSync(path.join(p.state, "stories.json"));
  const restored = spawnSync(process.execPath, [CLI, "doctor", "--restore"], { cwd: p.wt, encoding: "utf8", windowsHide: true, env });
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(p.byTitle("Core").level, "main", "a main story is still one");
  assert.equal(p.byTitle("An idea").stage, "inbox", "an idea is still in the Inbox");
  assert.equal(p.byTitle("Keep me").stage, "todo");
  const declined = p.byTitle("A declined idea");
  assert.deepEqual([declined.stage, declined.resolution?.kind, declined.resolution?.reason], ["done", "wont-do", "no fit"]);
  assert.deepEqual([p.byTitle("Park me").stage, p.byTitle("Park me").resolution?.until], ["hold", "2026-12-31"]);
});
