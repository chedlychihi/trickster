// docs/specs/story-pipeline.md part A (#1116), the update: it drops stories.caps.mains, keeps today's mains and open plan (R1),
// and waits for one yes before it closes finished mains (R11): `story upkeep` lists, `story upkeep --yes` closes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story, main, AT } = require("../helpers/simplify");
const { projectTemplate } = require("../helpers/project");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { FORMAT } = require("../../scripts/lib/config");

const base = projectTemplate();
test.after(() => { try { base.check(); } finally { base.dispose(); } });

const steps = () => MIGRATIONS.filter((one) => one.to > 19 && one.to <= 22); // step 23 ends main stories (#1192): these tests are about 20 to 22
const mentions = (text, id) => text.split(/\r?\n/).filter((line) => new RegExp(`#${id}\\b`).test(line)).length > 0;

/** A project just updated from format 19: main #2 with its only part done, main #4 with an open part #5, a plan over #4 */
function updated(t) {
  const p = simplify(t, { template: base });
  const finished = { resolution: { kind: "done", by: "you", at: AT }, doneAt: AT };
  p.seed([main(2), story(3, { parent: 2, ...finished }), main(4), story(5, { parent: 4 })], { batch: { name: "Old", goal: null, ids: [4], at: AT } });
  const marker = path.join(p.state, "format.json");
  fs.writeFileSync(marker, JSON.stringify({ format: 19 }));
  assert.ok(FORMAT >= 20, "a new state format");
  for (const step of steps().filter((one) => one.state)) step.state(p.state);
  fs.writeFileSync(marker, JSON.stringify({ format: FORMAT }));
  p.closed = () => [2, 4].map((id) => p.item(id).stage === "done");
  return p;
}

test("the update drops stories.caps.mains from the config, once, and keeps the other caps", { timeout: 180000 }, () => {
  assert.ok(FORMAT >= 20, "a new config format");
  const run = (raw) => steps().filter((one) => one.config).reduce((next, step) => step.config(next), structuredClone(raw));
  const once = run({ version: 19, trickster: "0.1.4", stories: { staleDays: 9, caps: { mains: 3, inFlightPerMain: 1 } } });
  assert.deepEqual(once.stories, { staleDays: 9, caps: { inFlightPerMain: 1 } });
  assert.deepEqual(run(once), once);
});

test("after the update today's mains and the open plan are kept, and upkeep only lists what it would close", { timeout: 180000 }, (t) => {
  const p = updated(t);
  assert.deepEqual(p.closed(), [false, false], "the update itself closes nothing");
  p.ok("watch", "--once");
  const said = p.ok("upkeep");
  assert.ok(mentions(said, 2), `lists #2:\n${said}`);
  assert.equal(mentions(said, 4), false, "not the one with an open part");
  p.ok("watch", "--once");
  assert.deepEqual(p.closed(), [false, false], "nothing closes before the yes");
  const list = p.list(), planned = list.items.find((one) => one.id === 4);
  assert.equal(list.line?.goal, "Old", "the plan is the line now (#1191)");
  assert.ok(planned.order < list.line.order, "its story stays above the line");
  assert.deepEqual([2, 4].map((id) => p.item(id).level), ["main", "main"]);
});

test("a subagent is refused the yes", { timeout: 180000 }, (t) => {
  const p = updated(t);
  const done = p.as("builder", "upkeep", "--yes");
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stderr, /main conversation/);
  assert.deepEqual(p.closed(), [false, false]);
});

test("the yes closes what was listed, and later mains close by themselves", { timeout: 180000 }, (t) => {
  const p = updated(t);
  p.ok("upkeep", "--yes");
  assert.deepEqual(p.closed(), [true, false]);
  p.ok("end", "5", "answered", "--why", "built é");
  p.ok("watch", "--once");
  assert.deepEqual(p.closed(), [true, true]);
});
