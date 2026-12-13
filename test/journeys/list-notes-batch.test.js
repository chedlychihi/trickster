// Punch lists at Batch done, part 2 of the triage pass (docs/specs/triage-pass.md value 11 and the knob and Away of 12 and 13,
// story #917). The pass of part 1 is reused as it is (test/helpers/triage-pass.js: pack, answer, check, apply, undo); the
// journey of values 9 and 10 is test/journeys/list-notes.test.js.
//
// Interface assumed:
//   `story triage pack` also packs the open notes older than the batch (a note's `at` before the batch's `at`), one line each:
//     `#<list> note <n> (<file>): <text>`, a file the repository no longer tracks as `... (<file>, missing): <text>`; a newer note is left out
//   the agent's answer lines about notes name the PUNCH LIST as `id` and the notes by number:
//     { id, exit: "fix", notes: [n...], title, doneWhen: ["..."] }   3 to 8 notes on the same file, older than the batch, open, in one group only;
//                                                                    at most 2 groups in one answer; `doneWhen` is required
//     { id, exit: "outdated", notes: [n...] }                        only for notes whose file is no longer tracked; else it is a keep
//   `check` lists a fix group as `<k>. #<list> fix: <title> ...` and an outdated note as `<k>. #<list> outdated: ...` and writes nothing;
//   `apply` makes the story (title, doneWhen) and closes its notes as `taken by #<new id>`, or closes the outdated ones as `outdated`;
//   `undo` reopens the notes and takes the made stories off the board (deleted or Done), naming a made story changed since and leaving it
//   `story status` shows `To triage: <n> notes` (the notes the pass would pack); Away prints `Triage waits: <n> stories, <n> notes`.
const test = require("node:test");
const assert = require("node:assert/strict");
const { open, note, punch, track, notesProject, notesOf, openOf, group, listed } =require("../helpers/list-notes");

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, at) => from + at);
/** 1 to 9 on src/cart.js, 10 to 14 on src/badge.js (all 10 days old), 15 and 16 newer than the batch (1 day) */
const notes = () => [...range(1, 9).map((n) => note(`src/cart.js: old ${n}`, { days: 10, from: 21 })), ...range(10, 14).map((n) => note(`src/badge.js: old ${n}`, { days: 10, from: 22 })),
  note("src/cart.js: new 15", { days: 1 }), note("src/badge.js: new 16", { days: 1 })];
// story 20 has a home, so it is not untreated (value 4) and only the notes wait
const world = (t, options) => notesProject(t, [punch(50, notes()), open(20)], { tracks: [track("alpha", { stories: [20] })], ...options });
const CART = group(50, range(1, 8), { title: "Fix cart leftovers", doneWhen: ["the cart rounds to cents"] });
const BADGE = group(50, range(10, 14), { title: "Fix badge leftovers", doneWhen: ["the badge is blue"] });

test("pack: the notes older than the batch are packed, one line each with their file; newer ones are left out", { timeout: 120000 }, (t) => {
  const p = world(t);
  const { text } = p.pack();
  assert.match(text, /#50 note 1 \(src\/cart\.js\): src\/cart\.js: old 1/);
  assert.match(text, /#50 note 14 \(src\/badge\.js\)/);
  assert.doesNotMatch(text, /new 15|new 16/);
});

test("check: two fix groups are two numbered lines and write nothing; apply makes both stories and closes their notes as taken", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.pack();
  const before = p.bytes();
  const shown = p.check([CART, BADGE]);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.deepEqual(listed(shown.stdout).map((one) => [one.id, /fix/i.test(one.text), /leftovers/.test(one.text)]), [[50, true, true], [50, true, true]]);
  assert.deepEqual(p.bytes(), before, "check writes nothing");
  assert.equal(p.apply([CART, BADGE]).status, 0);
  const [cart, badge] = ["Fix cart leftovers", "Fix badge leftovers"].map((title) => p.saved().items.find((one) => one.title === title));
  assert.deepEqual(cart.doneWhen, ["the cart rounds to cents"]);
  assert.deepEqual(notesOf(p, 50).filter((one) => one.closed).map((one) => [one.n, one.closed]),
    [...range(1, 8).map((n) => [n, `taken by #${cart.id}`]), ...range(10, 14).map((n) => [n, `taken by #${badge.id}`])]);
  assert.deepEqual(openOf(p, 50), [9, 15, 16], "the rest stays open, the punch list is not Done");
});

test("limits: at most 2 groups, 3 to 8 notes on one file, older, open, once, with a Done when; each refusal writes nothing", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.pack();
  assert.equal(p.check([CART, BADGE]).status, 0, "the limits' own edges (8 and 5 notes) are accepted");
  const edge = p.check([group(50, [10, 11, 12], { doneWhen: ["x"] })]);
  assert.equal(edge.status, 0, "3 notes are accepted");
  const before = p.bytes();
  const refused = [[[group(50, range(1, 9))], /3 to 8/], [[group(50, [10, 11])], /3 to 8/], [[group(50, range(1, 3)), group(50, range(4, 6)), BADGE], /at most 2/],
    [[group(50, [9, 10, 11])], /same file/i], [[{ ...CART, doneWhen: [] }], /done when/i], [[group(50, range(1, 4)), group(50, range(4, 7))], /(twice|more than one|once)/i],
    [[group(50, [12, 13, 16])], /older/i]];
  for (const [answer, why] of refused) {
    const done = p.check(answer);
    assert.notEqual(done.status, 0, why.source);
    assert.match(done.stderr, why);
    assert.deepEqual(p.bytes(), before, why.source);
  }
});

test("outdated: a note whose file is gone is proposed as outdated and closed only on the yes; one whose file exists is a keep", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(52, [note("src/gone.js: renamed away", { days: 10 }), note("src/cart.js: still here", { days: 10 })]), open(20)]);
  assert.match(p.pack().text, /#52 note 1 \(src\/gone\.js, missing\)/);
  const answer = [{ id: 52, exit: "outdated", notes: [1] }];
  const shown = p.check(answer);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.match(listed(shown.stdout)[0].text, /outdated/i);
  assert.deepEqual(openOf(p, 52), [1, 2], "a check closes nothing");
  assert.equal(p.apply(answer).status, 0);
  assert.match(notesOf(p, 52)[0].closed, /outdated/);
  const kept = p.check([{ id: 52, exit: "outdated", notes: [2] }, { id: 20, exit: "keep" }]);
  assert.equal(kept.status, 0, kept.stderr);
  assert.deepEqual(listed(kept.stdout).filter((one) => one.id === 52), [], "the file still exists: not offered");
});

test("undo: a batch done answer is taken back, notes reopen and made stories leave the board; one changed since is named and left", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.pack();
  assert.equal(p.check([CART, BADGE]).status, 0);
  assert.equal(p.apply([CART, BADGE]).status, 0);
  const [cart, badge] = ["Fix cart leftovers", "Fix badge leftovers"].map((title) => p.saved().items.find((one) => one.title === title));
  assert.equal(p.cli(["set", String(cart.id), "--details", "edited after the apply é"]).status, 0);
  const undone = p.tri("undo");
  assert.equal(undone.status, 0, undone.stdout + undone.stderr);
  assert.match(undone.stdout + undone.stderr, new RegExp(`#${cart.id}\\b`), "the changed story is named");
  assert.deepEqual(openOf(p, 50).filter((n) => n >= 10), range(10, 16), "the unchanged group's notes are open again");
  assert.ok(!p.saved().items.some((one) => one.id === badge.id) || p.stage(badge.id) === "done", "its story is off the board");
  assert.notEqual(p.stage(cart.id), "done", "the changed story stays");
  assert.deepEqual(openOf(p, 50).filter((n) => n <= 8), [], "and keeps its notes");
});

// --- the knob and Away --------------------------------------------------------------------------------------------

const knob = (triage) => ({ config: { work: { profiles: { normal: { triage } } } } });

test("status: To triage counts the notes the pass would pack", { timeout: 120000 }, (t) => {
  const shown = world(t).cli(["status", "--no-file"]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.match(shown.stdout, /To triage: 14 notes(?!,)/);
});

test("triage ask: the fix groups are in the numbered list too", { timeout: 120000 }, (t) => {
  const p = world(t, knob("ask"));
  p.pack();
  assert.deepEqual(listed(p.check([CART, BADGE]).stdout).map((one) => one.id), [50, 50]);
});

test("triage off: no pack of notes, no pass file and no To triage line", { timeout: 120000 }, (t) => {
  assert.match(world(t).pack().text, /#50 note 1 /, "on: the notes are packed");
  const p = world(t, knob("off"));
  const before = p.bytes();
  assert.match(p.tri("pack").stdout, /off/i);
  assert.deepEqual(p.passFiles(), []);
  assert.deepEqual(p.bytes(), before);
  assert.doesNotMatch(p.cli(["status", "--no-file"]).stdout, /To triage/);
});

test("away: no pass runs and the notes are only counted", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.away();
  const before = p.bytes();
  assert.match(p.tri("pack").stdout, /Triage waits: 0 stories, 14 notes/);
  assert.deepEqual(p.passFiles(), []);
  assert.deepEqual(p.bytes(), before);
});
