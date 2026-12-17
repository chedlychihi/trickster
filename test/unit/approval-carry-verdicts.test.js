// #611 Part 1: approvedShas (H per role, a verdict overturned at the same H is no H) and the switch row. Rule tests: approval-carry.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { repo, T } = require("../helpers/carry-repo");

// ---------- approvedShas: H per role

const verdict = (role, value, sha, story = "1") => ({ story, kind: "verdict", by: "hook", via: "hook", data: { role, verdict: value, sha } });
const shas = (r, facts, head) => require("../../scripts/ship/approval-carry").approvedShas(facts, ["1"], head, { root: r.work });

test("approvedShas returns the latest APPROVED verdict that is an ancestor of the head, per role", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const second = r.mergeIn();
  const facts = [verdict("card-reviewer", "APPROVED", r.H), verdict("card-reviewer", "APPROVED", second), verdict("security-reviewer", "APPROVED", r.H)];
  assert.deepEqual(shas(r, facts, second), { card: second, security: r.H, isolation: null });
});

test("approvedShas gives null for a role with no APPROVED ancestor: a CHANGES, a verdict of another story or of a head not behind it", T, (t) => {
  const r = repo(t);
  r.git("switch", "-q", "-c", "side", "main"); r.put("src/side.txt", "side\n"); const side = r.commit("side work");
  r.git("switch", "-q", "feature/x");
  const facts = [verdict("card-reviewer", "CHANGES", r.H), verdict("security-reviewer", "APPROVED", side), verdict("card-reviewer", "APPROVED", r.H, "2")];
  assert.deepEqual(shas(r, facts, r.H), { card: null, security: null, isolation: null });
});

test("an APPROVED overturned by a CHANGES at the same H is not H: no carry over a clean merge-in (2e)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const second = r.mergeIn(); r.publish(second);
  const facts = [verdict("card-reviewer", "APPROVED", r.H), verdict("card-reviewer", "CHANGES", r.H)];
  const got = shas(r, facts, second);
  assert.deepEqual(got, { card: null, security: null, isolation: null });
  r.refused(r.carry(second, { verdictShas: got }), "2e");
});

test("an APPROVED then a CHANGES at H, with H the PR head: nothing to carry, the carry refuses (2e)", T, (t) => {
  const r = repo(t);
  const facts = [verdict("card-reviewer", "APPROVED", r.H), verdict("card-reviewer", "CHANGES", r.H)];
  assert.deepEqual(shas(r, facts, r.H), { card: null, security: null, isolation: null });
  r.refused(r.carry(r.H, { verdictShas: { card: r.H } }), "2e");
});

// ---------- the switch row

test("the switch approvalCarry is an owner onoff row, default on, never one of the gates that cannot be switched", T, (t) => {
  const S = require("../../scripts/lib/switches");
  const row = S.SWITCHES.find((one) => one.name === "approvalCarry");
  assert.ok(row, "a row approvalCarry");
  assert.deepEqual([row.type, row.default, row.owner], ["onoff", "on", true]);
  assert.ok(!S.NOT_SWITCHABLE.includes("approvalCarry"));
  assert.equal(row.line("off"), "approval carry: off");
  assert.equal(row.line("on"), "approval carry: on");
});
