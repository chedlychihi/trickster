// #1265 values 2, 3 and 6 outside the gate itself: the call lines of `trickster next`, the ship and the round count.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { carrying } = require("../helpers/carry-merge");
const { gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { appendFact, readFacts } = require("../../scripts/story/facts");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 60000 };

test("values 2, 3 and 6: the call lines and the ship ask the gate's rule; a call alone is no fix round", T, (t) => {
  const p = carrying(t, { risky: [1], files: { 1: { "app/hooks/guard.js": "// guard\n", "src/plain.js": "// plain\n" } } }), H = p.heads[0];
  p.say = (id, role, value, sha, classes) => appendFact(path.join(p.state, "facts.jsonl"), { story: String(id), kind: "verdict", by: "hook", via: "hook", data: { role: `${role}-reviewer`, verdict: value, sha, classes } });
  p.edit = (id, file, text) => p.onBranch(id, () => { put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", file); });
  const store = openStore(p.main), item = store.read().items.find((one) => one.id === 1);
  const Review = require("../../scripts/story/steps-review");
  const facts = () => readFacts(path.join(p.state, "facts.jsonl")).facts.filter((one) => String(one.story) === "1");
  const needed = (head, route = "risky") => Review.reviewersFor(store, item, { route }, facts(), head).needed;

  const H2 = p.edit(1, "src/plain.js", "// fixed\n");
  assert.deepEqual(needed(H2), ["card-reviewer"], "the approval counts: no call names the security-reviewer");
  const H3 = p.edit(1, "app/hooks/guard.js", "// changed\n");
  assert.deepEqual(needed(H3), ["card-reviewer", "security-reviewer"]);

  p.fact(1, "approved", "hook", { sha: H, branch: "feature/pr1" });
  const Ship = require("../../scripts/story/steps-ship"), local = { ...store, config: { ...store.config, prGate: { ...store.config.prGate, ci: "local" } } };
  const due = () => Ship.triggerOf(local, { id: 1, stage: "doing", log: [] }, facts());
  assert.ok(due(), "an approved fact asks for the ship (guard)");

  p.say(1, "card", "CHANGES", H3, ["needs-security-look"]);
  assert.equal(due(), null, "a call ends the approved fact");
  assert.ok(needed(H3, "normal").includes("security-reviewer"), "a call names the security-reviewer on a normal route too");
  assert.deepEqual(Review.callRound(store, facts(), H3), ["security-reviewer"]);
  const { rounds } = require("../../scripts/story/route");
  assert.equal(rounds(facts()).changes, 0, "the call alone is no round");
  p.say(1, "security", "APPROVED", H3);
  assert.deepEqual(Review.callRound(store, facts(), H3), ["card-reviewer"]);
  p.say(1, "card", "CHANGES", H3, ["needs-security-look", "wrong path"]);
  assert.equal(Review.callRound(store, facts(), H3), null, "another class: a fix round");
  assert.equal(rounds(facts()).changes, 1);
});
