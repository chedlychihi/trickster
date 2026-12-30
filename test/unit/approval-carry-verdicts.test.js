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
  assert.deepEqual(shas(r, facts, second), { card: second, security: r.H });
});

test("approvedShas gives null for a role with no APPROVED ancestor: a CHANGES, a verdict of another story or of a head not behind it", T, (t) => {
  const r = repo(t);
  r.git("switch", "-q", "-c", "side", "main"); r.put("src/side.txt", "side\n"); const side = r.commit("side work");
  r.git("switch", "-q", "feature/x");
  const facts = [verdict("card-reviewer", "CHANGES", r.H), verdict("security-reviewer", "APPROVED", side), verdict("card-reviewer", "APPROVED", r.H, "2")];
  assert.deepEqual(shas(r, facts, r.H), { card: null, security: null });
});

test("old role/lens and lens-field verdicts never approve or carry, and leave the plain CHANGES open", { timeout: 120000 }, (t) => {
  const r = repo(t);
  const Facts = require("../../scripts/story/facts"), AC = require("../../scripts/ship/approval-carry");
  for (const role of ["card-reviewer", "security-reviewer"]) {
    for (const data of [{ role: `${role}/performance` }, { role, lens: "performance" }, { role, lens: null }]) {
      const old = verdict(role, "APPROVED", r.H);
      Object.assign(old.data, data);
      assert.equal(Facts.verdictAt([old], ["1"], role, r.H), null, JSON.stringify(data));
      assert.deepEqual(shas(r, [old], r.H), { card: null, security: null }, JSON.stringify(data));
      assert.equal(AC.openChanges([verdict(role, "CHANGES", r.H), old], ["1"], r.work, r.H).length, 1, JSON.stringify(data));
    }
  }
});

test("an APPROVED overturned by a CHANGES at the same H is not H: no carry over a clean merge-in (2e)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const second = r.mergeIn(); r.publish(second);
  const facts = [verdict("card-reviewer", "APPROVED", r.H), verdict("card-reviewer", "CHANGES", r.H)];
  const got = shas(r, facts, second);
  assert.deepEqual(got, { card: null, security: null });
  r.refused(r.carry(second, { verdictShas: got }), "2e");
});

test("an APPROVED then a CHANGES at H, with H the PR head: nothing to carry, the carry refuses (2e)", T, (t) => {
  const r = repo(t);
  const facts = [verdict("card-reviewer", "APPROVED", r.H), verdict("card-reviewer", "CHANGES", r.H)];
  assert.deepEqual(shas(r, facts, r.H), { card: null, security: null });
  r.refused(r.carry(r.H, { verdictShas: { card: r.H } }), "2e");
});

// ---------- #1092: an old isolation CHANGES has one successor

const HEAD = "b".repeat(40), OLD = "a".repeat(40);
const open = (...later) => require("../../scripts/ship/approval-carry")
  .openChanges([verdict("isolation-reviewer", "CHANGES", OLD), ...later], ["1"], __dirname, HEAD).length;

test("an isolation CHANGES is answered by a security APPROVED recorded after it at the PR head", () => {
  assert.equal(open(verdict("security-reviewer", "APPROVED", HEAD)), 0);
});

test("an isolation CHANGES is not answered by a later isolation APPROVED at the head", () => {
  assert.equal(open(verdict("isolation-reviewer", "APPROVED", HEAD)), 1);
});

test("an isolation CHANGES is not answered by another role, a lens, another sha or an earlier approval", () => {
  // #1028 note 20: exact counts. The open CHANGES stays the isolation one at OLD; the security CHANGES (at another sha, then at the head) is open too.
  const list = (...later) => require("../../scripts/ship/approval-carry").openChanges([verdict("isolation-reviewer", "CHANGES", OLD), ...later], ["1"], __dirname, HEAD);
  for (const [later, count] of [[verdict("card-reviewer", "APPROVED", HEAD), 1], [verdict("security-reviewer/performance", "APPROVED", HEAD), 1],
    [verdict("security-reviewer", "APPROVED", OLD), 1], [verdict("security-reviewer", "CHANGES", "c".repeat(40)), 2], [verdict("security-reviewer", "CHANGES", HEAD), 2]]) {
    assert.equal(open(later), count, JSON.stringify(later.data));
    assert.ok(list(later).some((one) => one.data.role === "isolation-reviewer" && one.data.sha === OLD), "the isolation CHANGES at OLD stays open");
  }
  const left = require("../../scripts/ship/approval-carry").openChanges([verdict("isolation-reviewer", "CHANGES", OLD), verdict("security-reviewer", "CHANGES", "c".repeat(40))], ["1"], __dirname, HEAD);
  assert.ok(left.some((one) => one.data.role === "isolation-reviewer"), "a security CHANGES leaves the isolation one open");
  const { openChanges } = require("../../scripts/ship/approval-carry");
  assert.equal(openChanges([verdict("security-reviewer", "APPROVED", HEAD), verdict("isolation-reviewer", "CHANGES", OLD)], ["1"], __dirname, HEAD).length, 1);
});

test("an isolation CHANGES is answered by the owner's forced accept", () => {
  assert.equal(open({ story: "1", kind: "approved", by: "owner", via: "forced", data: { sha: HEAD } }), 0);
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
