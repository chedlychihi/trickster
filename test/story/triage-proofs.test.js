// The proofs a close needs (docs/specs/triage-pass.md value 7; story #713): `built` names a merged PR that changed a file the
// story names, or is shown as `built? (your look)` when it names none; `outdated` names the story or merged PR that replaced it;
// `duplicate` names an open story or one closed as done. The proof's title stands in the line; a proof the command cannot
// confirm is a keep, never offered. Merged PRs come from the fake gh (test/helpers/triage-pass.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { pile, fresh, open, listed, ago } = require("../helpers/triage-pass");

const PRS = [{ number: 12, title: "Fix cart rounding Ω", files: [{ path: "src/cart.js" }] }, { number: 13, title: "Rename the badge", files: [{ path: "src/badge.js" }] }];
const cart = (id = 1) => fresh(id, { details: "src/cart.js rounds down" });
const lineOf = (p, answer) => { p.pack(); const shown = p.check([answer]); assert.equal(shown.status, 0, shown.stdout + shown.stderr); return listed(shown.stdout).find((one) => one.id === answer.id); };

test("built: a merged PR that changed a file the story names is offered, with the PR's title in the line", { timeout: 120000 }, (t) => {
  const p = pile(t, [cart()]);
  p.prs(PRS);
  assert.match(lineOf(p, { id: 1, exit: "close", proof: "built", pr: 12 })?.text ?? "", /Fix cart rounding Ω/);
});

test("built: a merged PR that changed none of the story's files is a keep", { timeout: 120000 }, (t) => {
  const p = pile(t, [cart()]);
  p.prs(PRS);
  assert.equal(lineOf(p, { id: 1, exit: "close", proof: "built", pr: 13 }), undefined);
});

test("built: a story that names no file shows `built? (your look)`", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1, { details: "the totals round down" })]);
  p.prs(PRS);
  assert.match(lineOf(p, { id: 1, exit: "close", proof: "built", pr: 12 })?.text ?? "", /built\? \(your look\)/);
});

test("built: a PR that is not merged, or does not exist, is a keep", { timeout: 120000 }, (t) => {
  const p = pile(t, [cart()]);
  p.prs([{ ...PRS[0], state: "OPEN", mergedAt: null }]);
  assert.equal(lineOf(p, { id: 1, exit: "close", proof: "built", pr: 12 }), undefined);
  assert.equal(lineOf(p, { id: 1, exit: "close", proof: "built", pr: 999 }), undefined);
});

test("outdated: the story that replaced it is named in the line; an unknown story is a keep", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), open(50, { title: "Replacement Ω story" })]);
  assert.match(lineOf(p, { id: 1, exit: "close", proof: "outdated", story: 50 })?.text ?? "", /Replacement Ω story/);
  assert.equal(lineOf(p, { id: 1, exit: "close", proof: "outdated", story: 777 }), undefined);
});

test("outdated: a merged PR that replaced it is named in the line", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1)]);
  p.prs(PRS);
  assert.match(lineOf(p, { id: 1, exit: "close", proof: "outdated", pr: 12 })?.text ?? "", /Fix cart rounding Ω/);
});

test("duplicate: an open story or one closed as done is offered with its title; an unknown story is a keep", { timeout: 120000 }, (t) => {
  const done = open(60, { title: "Built twin Ω", doneAt: ago(2), resolution: { kind: "done", by: "you", at: ago(2) } });
  const p = pile(t, [fresh(1), fresh(2), open(50, { title: "Open twin Ω" }), done]);
  assert.match(lineOf(p, { id: 1, exit: "duplicate", to: 50 })?.text ?? "", /Open twin Ω/);
  assert.match(lineOf(p, { id: 2, exit: "duplicate", to: 60 })?.text ?? "", /Built twin Ω/);
  assert.equal(lineOf(p, { id: 1, exit: "duplicate", to: 777 }), undefined);
});
