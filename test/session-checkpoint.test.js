// #249 the checkpoint (docs/specs/session-checkpoint.md, Flow 3-5): hook checkpoint (PreCompact) saves a hand-off from the
// state alone into session.json's `checkpoint` field; story orchestrate and hook welcome (SessionStart, compact) give it
// back. The warning: test/session-checkpoint-warn.test.js. Every hook and CLI runs as a child that ends before the test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, saveCopy } = require("./helpers/project");
const { checkpointProject, compactOf, hookFile, ENV } = require("./helpers/checkpoint");

const CLI = path.join(ROOT, "bin", "trickster.js");
const orchestrate = (p) => spawnSync(process.execPath, [CLI, "story", "orchestrate"], { cwd: p.main, encoding: "utf8", windowsHide: true, env: ENV(p), timeout: 60000 });
const writeSession = (p, session) => { fs.mkdirSync(path.dirname(p.sessionFile), { recursive: true }); fs.writeFileSync(p.sessionFile, JSON.stringify(session)); };
const CHECKPOINT = { text: "Checkpoint (auto compact, 2026-11-29T10:00:00.000Z)\nGoal: ship it", at: "2026-11-29T10:00:00.000Z", trigger: "auto" };

/** a story in building (a branch, two steps), one in tests (neither), a third not started, a batch and an agent */
function busy(t) {
  const p = checkpointProject(t);
  const one = p.add("Build one", { stage: "building", branch: "feature/one", steps: ["write the hook", "ship it"] });
  const two = p.add("Build two", { stage: "tests" });
  const three = p.add("Later one", { stage: "todo" });
  p.ok("batch", "set", "plan", String(one), String(two), String(three), "--goal", "Ship the checkpoint");
  p.agent("builder", `#${one} Build one`);
  return { p, one, two, three };
}

test("checkpoint: the PreCompact payload (auto) saves the template, from the state alone", (t) => {
  const { p, one, two, three } = busy(t);
  const done = p.hook("checkpoint", compactOf("auto"));
  assert.equal(done.status, 0, done.stderr);
  const saved = p.session().checkpoint;
  assert.equal(saved.trigger, "auto");
  assert.match(saved.at, /^\d{4}-\d\d-\d\dT/);
  assert.deepEqual(saved.text.split("\n"), [
    `Checkpoint (auto compact, ${saved.at})`,
    "Goal: Ship the checkpoint",
    `Path left: #${one} (Build one), #${two} (Build two), #${three} (Later one)`,
    `In flight: #${one} (Build one): building, feature/one, next: write the hook`,
    `In flight: #${two} (Build two): tests, feature/legacy-2, next: none`,
    `Agents: builder on #${one}`,
  ]);
});

test("checkpoint: no batch and no agent say none", (t) => {
  const p = checkpointProject(t);
  assert.equal(p.hook("checkpoint", compactOf("manual")).status, 0);
  const lines = p.session().checkpoint.text.split("\n");
  assert.match(lines[0], /^Checkpoint \(manual compact, /);
  assert.ok(lines.includes("Goal: none") && lines.includes("Agents: none"), lines.join(" | "));
});

test("checkpoint: the person's hand-off text and history stay as they were", (t) => {
  const { p } = busy(t);
  p.ok("handoff", "session", "first");
  p.ok("handoff", "session", "Next: the human one");
  const before = p.session();
  assert.equal(p.hook("checkpoint", compactOf("auto")).status, 0);
  const after = p.session();
  assert.ok(after.checkpoint, "the checkpoint is saved");
  assert.deepEqual({ text: after.text, at: after.at, history: after.history }, { text: before.text, at: before.at, history: before.history });
});

test("checkpoint: a second one replaces the first", (t) => {
  const { p } = busy(t);
  assert.equal(p.hook("checkpoint", compactOf("auto")).status, 0);
  assert.equal(p.hook("checkpoint", compactOf("manual")).status, 0);
  const saved = p.session().checkpoint;
  assert.equal(saved.trigger, "manual");
  assert.match(saved.text, /^Checkpoint \(manual compact, /);
});

test("checkpoint: 60 stories in progress stay within 4000 characters and end with the count left out", (t) => {
  const { p } = busy(t);
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  const model = list.items.find((item) => item.title === "Build one");
  const extra = Array.from({ length: 58 }, (_, at) => ({ ...model, stage: "building", id: 100 + at, title: `Story ${at} ${"title ".repeat(10)}`.trim(), link: { ...model.link, branch: `feature/${"long-branch-name-".repeat(3)}${at}` }, steps: [{ ...model.steps?.[0], text: `step ${"words ".repeat(8)}${at}` }] }));
  fs.writeFileSync(file, JSON.stringify({ ...list, items: [...list.items, ...extra] }));
  const done = p.hook("checkpoint", compactOf("auto"));
  assert.equal(done.status, 0, done.stderr);
  const text = p.session().checkpoint.text;
  assert.ok(text.length <= 4000, `${text.length} characters`);
  const lines = text.split("\n");
  const more = /^\+(\d+) more \(trickster story list\)$/.exec(lines.at(-1));
  assert.ok(more, `last line: ${lines.at(-1)}`);
  const shown = lines.filter((line) => line.startsWith("In flight: ")).length;
  assert.equal(shown + Number(more[1]), 60, "every in-progress story is shown or counted");
  assert.match(lines.find((line) => line.startsWith("In flight: ")), /Build one/, "the first lines stay");
});

test("checkpoint: handoff.checkpoint false writes nothing", (t) => {
  const p = checkpointProject(t, { handoff: { checkpoint: false } });
  const done = p.hook("checkpoint", compactOf("auto"));
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.session(), null);
});

test("checkpoint: a broken session.json exits 0 with no output and logs the hook failing", (t) => {
  const { p } = busy(t);
  fs.mkdirSync(path.dirname(p.sessionFile), { recursive: true });
  fs.writeFileSync(p.sessionFile, "{not json");
  const done = p.hook("checkpoint", compactOf("auto"));
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.stdout, "");
  assert.ok(p.facts().some((one) => one.kind === "hook-failed" && one.data?.hook === "checkpoint"), "a hook-failed fact names checkpoint");
});

test("checkpoint: a state folder that cannot be read exits 0 with no output", (t) => {
  const p = checkpointProject(t);
  fs.writeFileSync(p.state, "a file where the folder should be");
  const done = p.hook("checkpoint", compactOf("auto"));
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.stdout, "");
});

test("checkpoint: four saves at once leave session.json valid with one checkpoint", async (t) => {
  const { p } = busy(t);
  p.ok("handoff", "session", "Next: the human one");
  const runs = ["auto", "manual", "auto", "manual"].map((trigger) => new Promise((resolve) => {
    const child = spawn(process.execPath, [hookFile("checkpoint")], { cwd: p.main, env: ENV(p), windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
    t.after(() => { try { child.kill(); } catch { /* already ended */ } });
    child.on("close", (code) => resolve(code));
    child.stdin.end(JSON.stringify({ cwd: p.main, ...compactOf(trigger) }));
  }));
  assert.deepEqual(await Promise.all(runs), [0, 0, 0, 0]);
  const session = p.session();
  assert.equal(session.text, "Next: the human one");
  assert.match(session.checkpoint.text, /^Checkpoint \((auto|manual) compact, /);
});

test("resume: orchestrate prints the checkpoint after the hand-off when it is newer", (t) => {
  const p = checkpointProject(t);
  writeSession(p, { text: "Next: the human one", at: "2026-11-29T09:00:00.000Z", history: [], checkpoint: CHECKPOINT });
  const out = orchestrate(p).stdout;
  assert.ok(out.includes("Next: the human one"), out);
  assert.ok(out.indexOf("Goal: ship it") > out.indexOf("Next: the human one"), "the checkpoint comes after the hand-off");
});

test("resume: a newer human hand-off leaves the checkpoint out", (t) => {
  const p = checkpointProject(t);
  writeSession(p, { text: "Next: the human one", at: "2026-11-29T09:00:00.000Z", history: [], checkpoint: CHECKPOINT });
  assert.ok(orchestrate(p).stdout.includes("Goal: ship it"), "an older hand-off: the checkpoint is printed");
  writeSession(p, { text: "Next: the newer human one", at: "2026-11-29T11:00:00.000Z", history: [], checkpoint: CHECKPOINT });
  const out = orchestrate(p).stdout;
  assert.ok(out.includes("Next: the newer human one"), out);
  assert.ok(!out.includes("Goal: ship it"), "the older checkpoint is not printed");
});

test("resume: a checkpoint with no hand-off at all is printed alone", (t) => {
  const p = checkpointProject(t);
  writeSession(p, { checkpoint: CHECKPOINT });
  const out = orchestrate(p).stdout;
  assert.ok(out.includes("Goal: ship it"), out);
  assert.doesNotMatch(out, /Hand-off \(saved/);
});

test("resume: a checkpoint with no hand-off prints no What changed list, and the first hand-off saves none", (t) => {
  const p = checkpointProject(t);
  const old = p.add("Merged long ago", { stage: "todo" });
  p.ok("fact", String(old), "merged", "--force", "test setup: no tool wrote it", "--data", '{"pr":5}');
  writeSession(p, { checkpoint: CHECKPOINT });
  const out = orchestrate(p).stdout;
  assert.doesNotMatch(out, /What changed/, "with no hand-off there is no 'since' to list changes from");
  const saved = spawnSync(process.execPath, [CLI, "story", "handoff", "session", "Next: go"], { cwd: p.main, encoding: "utf8", windowsHide: true, env: ENV(p), timeout: 60000 });
  assert.equal(saved.status, 0, saved.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(p.sessionFile, "utf8")).changes || [], []);
});

/** a welcome run as a non-owner (the first-run lines apply to them) with a saved checkpoint */
function welcome(t, source) {
  const p = checkpointProject(t, { project: { name: "x", owner: "somebody-else" } });
  saveCopy(p.main);
  writeSession(p, { checkpoint: CHECKPOINT });
  const run = p.hook("welcome", { hook_event_name: "SessionStart", source }, { TRICKSTER_LOAD_FACTOR: "3" });
  assert.equal(run.status, 0, run.stderr);
  return run.context;
}

test("welcome: source compact skips the first-run and non-owner lines and shows the checkpoint", (t) => {
  const context = welcome(t, "compact");
  assert.ok(context.includes("Goal: ship it"), "the compacted session gets the checkpoint back");
  assert.doesNotMatch(context, /Welcome\. How we work here|New here\?/);
});

test("welcome: source startup keeps the non-owner lines as today", (t) => {
  const context = welcome(t, "startup");
  assert.match(context, /Welcome\. How we work here/);
  assert.match(context, /New here\?/);
});
