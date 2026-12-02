// #438 Fix 9a, Codex clock (docs/specs/workflow-simplify-part3.md, "Unchanged": a Codex job's timeout clock starts after its
// slot; Test plan 9a): a job that waited 5 minutes for a slot (a fake clock, no real wait) still gets its full timeoutMinutes.
// In process: the slot is taken by a stand-in that moves the fake clock 5 minutes, and the runner is a stand-in that records
// what it was given; no codex runs. A guard of unchanged behaviour (it passes before Fix 9a): Fix 9a must not move the clock.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { fixture } = require("./helpers/codex");

const WAIT_MS = 5 * 60 * 1000;

test("a Codex job that waited 5 minutes for its slot (fake clock) still gets its full timeoutMinutes", { timeout: 120000 }, async (t) => {
  const p = fixture(t, true, "dirty");
  const heavy = require(path.join(ROOT, "scripts", "lib", "heavy-slot.js"));
  const runner = require(path.join(ROOT, "scripts", "lanes", "runner.js"));
  const realSlot = heavy.acquireHeavy, realAttempt = runner.attempt;
  const seen = {};
  heavy.acquireHeavy = async () => { t.mock.timers.tick(WAIT_MS); seen.afterSlot = Date.now(); return { release: async () => {} }; }; // before jobs.js is loaded: it binds the export
  runner.attempt = async (_dir, options) => { seen.timeoutMinutes = options.timeoutMinutes; seen.startedAt = Date.now(); return { code: 0, output: "" }; };
  t.after(() => { heavy.acquireHeavy = realSlot; runner.attempt = realAttempt; });
  const jobs = require(path.join(ROOT, "scripts", "codex", "jobs.js"));
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-02T10:00:00Z") });
  const begun = Date.now();
  await jobs.run(p.main, "1", { env: p.env, timeoutMinutes: 7 });
  assert.equal(seen.afterSlot - begun, WAIT_MS, "the slot wait was 5 minutes on the fake clock");
  assert.equal(seen.timeoutMinutes, 7, "the runner gets the whole 7 minutes after the wait");
  assert.equal(seen.startedAt, seen.afterSlot, "its clock starts when the slot was taken");
});
