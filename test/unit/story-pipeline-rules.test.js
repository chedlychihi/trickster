// Rules of the story window's pipeline (docs/specs/story-window-look.md, values 1, 2 and 7, Test plan "Rules").
// Names and shapes the spec leaves open, pinned here:
//   dashboard-src/shared/pipeline.js exports
//   pipelineOf(stage, life, needs, running, runs, facts) -> six { name, state: "done|now|next|red", at?, tone? } in pipeline order; `needs` and
//   `running` are booleans, `runs` and `facts` the story data's rows; `at` is the step's fact time; `tone` (blue|amber|grey) is the `now` step's.
//   holderOf(stage, needs, runs) -> { word, tone } with tone blue|amber|green (Nobody: not pinned).
//   It imports only what Node can load as it stands.
//   life.approved (scripts/dashboard/story-life.js) is the latest approval that is neither carried nor forced; life.sentBack the latest CHANGES run.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { ROOT } = require("../helpers/project");
const { lifeOf } = require("../../scripts/dashboard/story-life");

const FILE = path.join(ROOT, "dashboard-src", "shared", "pipeline.js");
const T = { timeout: 60000 };
const rules = async () => {
  assert.ok(fs.existsSync(FILE), "dashboard-src/shared/pipeline.js (pipelineOf, holderOf) is not built yet");
  return import(pathToFileURL(FILE).href);
};
const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const NAMES = ["spec", "tests", "build", "review", "ship", "merge"];
const states = (steps) => steps.map((step) => step.state).join(" ");
const running = (role = "builder") => [{ role, outcome: "running", at: at(0) }];

test("pipelineOf gives the six steps, the stage deciding which one is now", T, async () => {
  const { pipelineOf } = await rules();
  const table = { spec: 0, tests: 1, building: 2, checks: 3, look: 3, merge: 5 };
  for (const [stage, now] of Object.entries(table)) {
    const steps = pipelineOf(stage, {}, false, false, [], []);
    assert.deepEqual(steps.map((step) => step.name.toLowerCase()), NAMES, stage);
    assert.equal(states(steps), NAMES.map((_, n) => (n < now ? "done" : n === now ? "now" : "next")).join(" "), stage);
  }
  assert.equal(states(pipelineOf("done", {}, false, false, [], [])), "done done done done done done");
});

test("pipelineOf gives no now step for inbox, todo, hold or a stage it does not know", T, async () => {
  const { pipelineOf } = await rules();
  for (const stage of ["inbox", "todo", "hold", "ext-qa", "constructor"]) {
    const steps = pipelineOf(stage, {}, false, false, [], []);
    assert.equal(steps.length, 6, stage);
    assert.equal(states(steps), "next next next next next next", stage);
  }
});

test("pipelineOf takes only times from facts: out of order or missing, the stage still decides", T, async () => {
  const { pipelineOf } = await rules();
  const facts = [{ kind: "merged", by: "merge", at: at(9) }, { kind: "spec-agreed", by: "you", at: at(2) }];
  const steps = pipelineOf("building", {}, false, false, [], facts);
  assert.equal(states(steps), "done done now next next next");
  assert.equal(steps[0].at, at(2));
  assert.ok(!steps[1].at, "done with no fact: no time");
});

test("pipelineOf colours the now step: a running agent wins over a needs answer, else grey", T, async () => {
  const { pipelineOf } = await rules();
  const tone = (needs, on) => pipelineOf("building", {}, needs, on, on ? running() : [], [])[2].tone;
  assert.deepEqual([tone(false, true), tone(true, false), tone(true, true), tone(false, false)], ["blue", "amber", "blue", "grey"]);
});

test("pipelineOf marks Review red when the story was sent back after the latest approval, or without one", T, async () => {
  const { pipelineOf } = await rules();
  const review = (life) => pipelineOf("building", life, false, false, [{ role: "card-reviewer", outcome: "changes", at: life.sentBack }], [])[3].state;
  assert.equal(review({ sentBack: at(5) }), "red");
  assert.equal(review({ sentBack: at(5), approved: at(3) }), "red");
  assert.equal(review({ sentBack: at(5), approved: at(7) }), "next");
});

test("the life of a story counts its latest approval, never a carried or a forced one", T, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story life é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const approved = (minute, extra = {}) => ({ story: "a-1", kind: "approved", ts: at(minute), by: "hook", via: "hook", data: {}, ...extra });
  const facts = [approved(1), approved(3), approved(6, { by: "merge", via: "tool", data: { carried: true } }), approved(8, { by: "owner", via: "forced" })];
  const life = lifeOf({ store: { clone: () => "a", dir }, facts, now: Date.parse(at(30)) }, { id: 1, addedAt: at(0) });
  assert.equal(life.approved, at(3));
});

test("holderOf names the running agent or Codex, else who waits: you, Done or Nobody", T, async () => {
  const { holderOf } = await rules();
  const of = (stage, needs, runs) => { const { word, tone } = holderOf(stage, needs, runs); return [word, tone]; };
  assert.deepEqual(of("building", false, running()), ["builder", "blue"]);
  assert.deepEqual(of("building", true, running("codex")), ["Codex", "blue"]);
  assert.deepEqual(of("building", true, [{ role: "builder", outcome: "done", at: at(0) }]), ["Waits: you", "amber"]);
  assert.deepEqual(of("done", false, []), ["Done", "green"]);
  assert.equal(holderOf("todo", false, []).word, "Nobody");
});
