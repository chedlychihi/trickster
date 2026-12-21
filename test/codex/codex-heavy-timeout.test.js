// #1107 (docs/specs/heavy-slot-sharing.md, value 1; was #438 Fix 9a's "the clock starts after the slot"): a Codex run asks
// for no heavy slot, so no slot wait eats its timeoutMinutes. In process: the slot function and the runner are stand-ins
// that record what they were given; no codex runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { fixture } = require("../helpers/codex");

test("a Codex run waits for no heavy slot and gets its full timeoutMinutes", { timeout: 120000 }, async (t) => {
  const p = fixture(t, true, "dirty");
  const heavy = require(path.join(ROOT, "scripts", "lib", "heavy-slot.js"));
  const runner = require(path.join(ROOT, "scripts", "lanes", "runner.js"));
  const realSlot = heavy.acquireHeavy, realAttempt = runner.attempt;
  const seen = {};
  heavy.acquireHeavy = async () => { seen.asked = true; return { release: async () => {} }; }; // before jobs.js is loaded: it binds the export
  runner.attempt = async (_dir, options) => { seen.timeoutMinutes = options.timeoutMinutes; return { code: 0, output: "" }; };
  t.after(() => { heavy.acquireHeavy = realSlot; runner.attempt = realAttempt; });
  const jobs = require(path.join(ROOT, "scripts", "codex", "jobs.js"));
  await jobs.run(p.main, "1", { env: p.env, timeoutMinutes: 7 });
  assert.equal(seen.asked, undefined, "no heavy slot is asked for");
  assert.equal(seen.timeoutMinutes, 7, "the runner gets the whole 7 minutes");
});
