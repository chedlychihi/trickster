// #1256 Part A, journey github-route (docs/specs/next-step-starts.md, Spec values 1-3): a built head is shipped once, by
// no agent. Choices of the helper: test/helpers/next-step.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, gitIn } = require("../helpers/next-step");

const T = { timeout: 240000 };

test("a builder's built ships its head once, with no agent, and next calls the reviewer", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  p.builds();
  await p.settle();
  assert.equal(p.created().length, 1, "one pull request opened");
  assert.deepEqual(p.rows().map((row) => [String(row.story), row.status]), [["1", "green"]], "the ship row keeps its story");
  assert.match(p.next(), /"A change" \(#1\).*Start trickster:card-reviewer/);
  p.builds(); // the same head again: a resumed builder
  await p.settle();
  assert.equal(p.rows().length, 1, "the same head is not shipped twice");
});

test("a new head after a fix round ships again; the linked pull request gets the newer text", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff(); p.builds();
  await p.settle();
  p.work("three");
  fs.writeFileSync(p.body, "## Changes\nA newer text.\n");
  p.builds();
  await p.settle();
  assert.equal(p.rows().length, 2, "the new head got its ship");
  assert.equal(p.rows()[1].sha, p.head());
  assert.equal(p.created().length, 1, "still one pull request");
  assert.match(JSON.parse(fs.readFileSync(p.file, "utf8"))[0].body, /newer text/);
});

test("two agent ends in a row, the first ship not yet over, start one ship", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  p.builds(); p.builds();
  await p.settle();
  assert.equal(p.rows().length, 1);
});

test("with no saved hand-off the worktree and the text come from git and the hand-off folder", T, async (t) => {
  const p = world(t);
  p.work("two");
  const text = path.join(p.main, ".trickster", "handoffs", "1-pr-body.md");
  fs.mkdirSync(path.dirname(text), { recursive: true });
  fs.copyFileSync(p.body, text);
  p.builds();
  await p.settle();
  assert.equal(p.created().length, 1);
});

test("with no text to ship with, the main conversation is called", T, (t) => {
  const p = world(t);
  p.work("two");
  p.builds();
  assert.equal(p.created().length, 0);
  assert.match(p.next(), /"A change" \(#1\).*(text|pr-body)/i);
});

test("built recorded by the re-read of a report ships too", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  const one = p.agent("builder");
  assert.equal(one.start().status, 0);
  one.stop(`PARTIAL: reported\nopen: none\nfact: built branch=feature/x commit=${p.head()}\nand a line after it`); // the stop takes no fact from it
  assert.equal(p.factsOf("built").length, 0);
  const done = p.run("story", ["refact", "1"], { cwd: p.main });
  assert.equal(done.status, 0, p.say(done));
  await p.settle();
  assert.equal(p.created().length, 1);
});

const held = [
  ["the worktree has uncommitted changes", (p) => fs.writeFileSync(path.join(p.wt, "A", "input.txt"), "dirty"), /uncommitted changes/],
  ["another agent works on the story", (p) => { assert.equal(p.agent("test-writer").start().status, 0); }, /agent is still working/],
];
for (const [name, hold, reason] of held) {
  test(`no ship while ${name}; the story's log says why, once`, T, async (t) => {
    const p = world(t);
    p.work("two"); p.handoff(); hold(p);
    p.builds(); p.builds();
    await p.settle();
    assert.equal(p.rows().length, 0);
    const said = (p.item().log || []).filter((one) => /^auto-ship/i.test(one.text) && reason.test(one.text));
    assert.equal(said.length, 1, JSON.stringify(p.item().log));
  });
}

test("built with concerns ships nothing: the fact keeps the word and the main conversation is called", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  const one = p.agent("builder");
  assert.equal(one.start().status, 0);
  one.stop(p.report().replace(/^DONE: built/, "DONE_WITH_CONCERNS: one doubt"));
  await p.settle();
  assert.equal(p.factsOf("built")[0]?.data.concerns, true);
  assert.equal(p.rows().length, 0);
  assert.match(p.next(), /"A change" \(#1\).*concerns/i);
});

test("a ship that died without a row is started once more at that head, then pr-shipper is called", T, async (t) => {
  const p = world(t);
  const die = path.join(p.dir, "die.js");
  fs.writeFileSync(die, 'if (process.argv[2] === "ship") { console.log("boom at the start"); process.exit(9); }\n');
  p.env.NODE_OPTIONS = `--require "${die.replace(/\\/g, "/")}"`;
  p.work("two"); p.handoff();
  for (let end = 0; end < 3; end++) { p.builds(); await p.settle(); }
  const starts = (p.item().log || []).filter((one) => /^auto-ship.*started/i.test(one.text));
  assert.equal(starts.length, 2, JSON.stringify(p.item().log));
  assert.match(p.next(), /Start trickster:pr-shipper.*boom at the start/);
});

test("old state on the first day fires nothing: only the live story ships and is called", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  const sha = p.head();
  p.add("Done long ago"); p.add("Merged, no recap"); p.add("On hold");
  for (const id of [2, 3, 4]) p.fact(id, "built", { branch: `feature/old-${id}`, commit: sha }, 100 * 24 * 60);
  p.fact(2, "resolved", { kind: "done" }, 60);
  p.fact(3, "merged", { sha }, 90 * 24 * 60, "merge");
  p.story("hold", "4", "later", "--until", "2099-01-01");
  p.builds();
  await p.settle();
  assert.deepEqual(p.rows().map((row) => String(row.story)), ["1"]);
  const said = `${p.next()}\n${p.welcome()}`;
  assert.match(said, /"A change" \(#1\)/);
  assert.doesNotMatch(said, /(Done long ago|Merged, no recap|On hold)"? \(#\d\).*(Start|recap)/);
});

test("a dirty worktree at the builder's end is a call line, not only a log line", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  fs.writeFileSync(path.join(p.wt, "A", "input.txt"), "dirty");
  p.builds();
  await p.settle();
  assert.match(p.next(), /"A change" \(#1\).*uncommitted changes/);
});

/** the built head is on main without a ship row here: merged on GitHub's page, or from another clone (#1462) */
const mergedElsewhere = (p) => { gitIn(p.wt, "push", "origin", "HEAD:main"); gitIn(p.main, "fetch", "origin"); };

test("a built head that is already on main is not shipped again and asks for nothing; a newer commit ships", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff(); mergedElsewhere(p);
  p.builds();
  await p.settle();
  assert.equal(p.rows().length, 0, "a merged head is not shipped");
  assert.doesNotMatch(p.next(), /ship/i);
  p.work("three"); p.builds();
  await p.settle();
  assert.deepEqual(p.rows().map((row) => row.sha), [p.head()], "the next build ships");
});

test("a skipped ship of a head already on main is not asked for after every turn", T, async (t) => {
  const p = world(t);
  p.work("two"); mergedElsewhere(p); // no hand-off and no text: the ship would call the pr-shipper
  p.builds();
  await p.settle();
  assert.doesNotMatch(p.next(), /ship|text/i);
  assert.deepEqual((p.item().log || []).filter((one) => /^auto-ship/.test(one.text)), []);
});
