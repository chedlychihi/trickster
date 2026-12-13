// #805: an idea with work never expires as an old idea, whether its facts are not reconciled yet or an older version
// already consumed them; the three callers of the expiry (the function, the sweep, the orchestrator).
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox, idea, line, PAST } = require("../helpers/inbox-work");
const { expireIdeas } = require("../../scripts/story/findings");

const T = { timeout: 180000 };
const due = (id, fields = {}) => idea(id, { expiresAt: PAST, addedAt: PAST, updatedAt: PAST, touchedAt: PAST, ...fields });
// #1 built, #2 merged, #3 a finding, #4 snoozed, #5 a probe follow-up (all worked); #6 never worked: untouched, no longer declined (#713, triage-pass.md value 3)
const items = () => [due(1), due(2), due(3, { from: 6 }), due(4, { snoozeUntil: "2999-01-01" }), due(5, { probe: true }), due(6)];
const facts = [line(1, "built"), line(2, "merged", { pr: 61 }), line(3, "built"), line(4, "built"), line(5, "built")];
const declined = (p) => p.facts().split("\n").filter(Boolean).map((one) => { try { return JSON.parse(one); } catch { return {}; } })
  .filter((one) => one.kind === "triaged").map((one) => Number(String(one.story).replace(/^[a-z]-/, ""))).sort();

const CALLERS = [
  ["expireIdeas", (p) => assert.equal(expireIdeas(p.store()).error, undefined)],
  ["story sweep", (p) => { const done = p.cli(["sweep"]); assert.equal(done.status, 0, done.stderr); }],
  ["story orchestrate", (p) => { const done = p.cli(["orchestrate", "--no-status"]); assert.equal(done.status, 0, done.stdout + done.stderr); }],
];

for (const [caller, run] of CALLERS) {
  for (const [state, unseen] of [["already seen (stuck)", false], ["not reconciled yet", true]]) {
    test(`${caller} declines no idea whose work is ${state}`, T, (t) => {
      const p = inbox(t, items(), { facts, unseen });
      run(p);
      assert.deepEqual(declined(p), []);
      p.store().reconcile();
      assert.deepEqual(p.saved().items.filter((one) => one.inbox).map((one) => one.id), [6], "only the idea nobody worked on is left, still open");
    });
  }
}
