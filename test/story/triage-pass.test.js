// The triage pass, part 1 (docs/specs/triage-pass.md, story #713; Test plan: journeys triage-filing, triage-pass,
// triage-pass-bad, triage-away). A throwaway project, the story CLI as the main conversation runs it; no agent runs:
// the agent's answer is a file the test writes (answer format: test/helpers/triage-pass.js). The rules: test/unit/triage-rules.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { pile, track, fresh, due, open, main, listed, ids } = require("../helpers/triage-pass");

const dups = (from, to, target = 99) => Array.from({ length: to - from + 1 }, (_, at) => ({ id: from + at, exit: "duplicate", to: target }));
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, at) => from + at);

// --- triage-filing ------------------------------------------------------------------------------------------------

test("filing: an idea is placed in a track and stays in the Inbox, in no plan and no quick win", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1, { size: "S", title: "Placed Ω idea" })]);
  const moved = p.cli(["set", "1", "--track", "alpha"]);
  assert.equal(moved.status, 0, moved.stderr);
  assert.equal(p.homeOf(1), "alpha");
  assert.equal(p.stage(1), "inbox", "a home is never an acceptance");
  assert.equal(p.item(1).order, undefined, "an idea has no place in the list");
  assert.ok(!JSON.parse(p.cli(["sweep", "--json"]).stdout).quickWins.some((win) => win.id === 1), "no quick win because of a home");
});

test("filing: `story idea` prints the active tracks' names on one line", { timeout: 120000 }, (t) => {
  const p = pile(t, [], { tracks: [{ ...track("alpha"), name: "Alpha Ω" }, track("beta")] });
  const done = p.cli(["idea", "A new idea ü", "--why", "Why and what", "--track", "alpha"]);
  assert.equal(done.status, 0, done.stderr);
  assert.ok(done.stdout.split(/\r?\n/).some((line) => line.includes("Alpha Ω") && /beta/i.test(line)), done.stdout);
});

test("filing: an agent that places a story is told to propose it, and nothing changes", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), main(10)]);
  const before = p.bytes();
  for (const args of [["set", "1", "--track", "alpha"], ["set", "1", "--parent", "10"]]) {
    const done = p.cli(args, { TRICKSTER_AGENT: "tracker" });
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, args.includes("--track") ? /only the main conversation/ : /propos/i, args.join(" "));
  }
  assert.deepEqual(p.bytes(), before);
});

test("filing: an idea untouched for 14 days stays open, and the next list says accept or close", { timeout: 120000 }, (t) => {
  const p = pile(t, [due(1, 20)]);
  assert.equal(p.cli(["sweep"]).status, 0);
  assert.equal(p.cli(["orchestrate", "--no-status"]).status, 0);
  assert.equal(p.stage(1), "inbox", "nothing is closed silently");
  assert.ok(!p.facts().includes('"triaged"'), p.facts());
  p.pack();
  const shown = p.check([{ id: 1, exit: "keep" }]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.match(listed(shown.stdout).find((one) => one.id === 1)?.text ?? "", /accept or close: untouched for 20 days/);
});

// --- triage-pass --------------------------------------------------------------------------------------------------

test("pass: pack, answer and check set the homes, list the rest in at most 20 lines, and close nothing", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), fresh(3), fresh(4), fresh(5), main(10), open(99)]);
  p.pack();
  const shown = p.check([{ id: 1, exit: "home", track: "alpha" }, { id: 2, exit: "home", parent: 10 }, { id: 3, exit: "accept", main: 10 },
    { id: 4, exit: "duplicate", to: 99 }, { id: 5, exit: "step", story: 99 }]);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.equal(p.homeOf(1), "alpha");
  assert.equal(p.item(2).parent, 10);
  assert.deepEqual(listed(shown.stdout).map((one) => one.n), [1, 2, 3]);
  assert.deepEqual(ids(shown.stdout).sort(), [3, 4, 5]);
  for (const id of [1, 2, 3, 4, 5]) assert.equal(p.stage(id), "inbox", `#${id} is not closed or accepted by a check`);
});

test("pass: --except leaves the named numbers untouched and the next 20 follow", { timeout: 120000 }, (t) => {
  const p = pile(t, [...range(1, 25).map((id) => fresh(id)), open(99)]);
  p.pack();
  const answers = dups(1, 25);
  const shown = p.check(answers);
  assert.deepEqual(listed(shown.stdout).map((one) => one.n), range(1, 20), "at most 20 lines, oldest first");
  const applied = p.apply(answers, "--except", "2,5");
  assert.equal(applied.status, 0, applied.stdout + applied.stderr);
  for (const id of range(1, 20).filter((id) => ![2, 5].includes(id))) assert.equal(p.stage(id), "done", `#${id} applied`);
  for (const id of [2, 5, 21, 22, 23, 24, 25]) assert.equal(p.stage(id), "inbox", `#${id} untouched`);
  for (const id of range(21, 25)) assert.ok(ids(applied.stdout).includes(id), `#${id} is in the next list`);
});

test("pass: --none writes nothing", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), open(99)]);
  p.pack();
  p.check([{ id: 1, exit: "duplicate", to: 99 }]);
  const before = p.bytes();
  const done = p.apply([{ id: 1, exit: "duplicate", to: 99 }], "--none");
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.deepEqual(p.bytes(), before);
  assert.equal(p.stage(1), "inbox");
});

test("pass: a story changed after the pack is dropped and named at check, the others get their homes", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), main(10)]);
  p.pack();
  assert.equal(p.cli(["set", "1", "--details", "edited while the agent read é"]).status, 0);
  const shown = p.check([{ id: 1, exit: "home", track: "alpha" }, { id: 2, exit: "home", parent: 10 }]);
  assert.match(shown.stdout + shown.stderr, /#1\b[^\n]*changed/i);
  assert.equal(p.homeOf(1), undefined);
  assert.equal(p.item(2).parent, 10);
});

test("pass: a story changed between check and apply is dropped and named, the others apply", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), fresh(3), open(99)]);
  p.pack();
  const answers = dups(1, 3);
  p.check(answers);
  assert.equal(p.cli(["set", "2", "--details", "edited after the check ü"]).status, 0);
  const applied = p.apply(answers);
  assert.match(applied.stdout + applied.stderr, /#2\b[^\n]*changed/i);
  assert.deepEqual([1, 2, 3].map((id) => p.stage(id)), ["done", "inbox", "done"]);
});

test("pass: during a plan an accept under a planned feature needs no why", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), main(10)]);
  assert.equal(p.cli(["line", "after", "10"]).status, 0);
  p.pack();
  const answers = [{ id: 1, exit: "accept", main: 10, reason: "" }, { id: 2, exit: "accept", main: 10, reason: "same area é" }];
  p.check(answers);
  const applied = p.apply(answers);
  assert.equal(applied.status, 0, applied.stdout + applied.stderr);
  assert.deepEqual([p.item(1).parent, p.item(2).parent], [10, 10]); // parts are a checklist (#1191)
});

test("pass: undo takes back the homes and closings, and names a story that changed since", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), fresh(3), fresh(4), main(10), open(99)]);
  p.pack();
  const answers = [{ id: 1, exit: "home", track: "alpha" }, { id: 2, exit: "home", parent: 10 }, ...dups(3, 4)];
  p.check(answers);
  p.apply(answers);
  assert.deepEqual([3, 4].map((id) => p.stage(id)), ["done", "done"]);
  assert.equal(p.cli(["set", "2", "--details", "edited after the apply ü"]).status, 0);
  const undone = p.tri("undo");
  assert.equal(undone.status, 0, undone.stdout + undone.stderr);
  assert.deepEqual([3, 4].map((id) => p.stage(id)), ["inbox", "inbox"]);
  assert.equal(p.homeOf(1), undefined);
  assert.match(undone.stdout + undone.stderr, /#2\b/, "the changed story is named");
  assert.equal(p.item(2).parent, 10, "and left as it is");
});

// --- triage-pass-bad ----------------------------------------------------------------------------------------------

test("bad answer: text that does not parse writes nothing and says what to run again", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), open(99)]);
  p.pack();
  const before = p.bytes();
  const file = path.join(p.dir, "bad answer é.jsonl");
  fs.writeFileSync(file, `${JSON.stringify({ id: 1, exit: "home", track: "alpha" })}\nthis is not json\n`);
  const done = p.tri("check", file);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /story triage (pack|check)/);
  assert.deepEqual(p.bytes(), before);
});

test("bad answer: an unknown id writes nothing, not even the valid lines", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), open(99)]);
  p.pack();
  const before = p.bytes();
  const done = p.check([{ id: 1, exit: "home", track: "alpha" }, { id: 777, exit: "keep" }]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /777/);
  assert.deepEqual(p.bytes(), before);
});

test("bad answer: a close whose proof does not hold is a keep, never offered; the other lines stand", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1, { details: "src/cart.js rounds wrong" }), fresh(2), open(99)]);
  p.prs([{ number: 12, title: "Rename the badge", files: [{ path: "src/badge.js" }] }]);
  p.pack();
  const shown = p.check([{ id: 1, exit: "close", proof: "built", pr: 12 }, { id: 2, exit: "duplicate", to: 99 }]);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.deepEqual(ids(shown.stdout), [2]);
  assert.equal(p.apply([{ id: 1, exit: "close", proof: "built", pr: 12 }, { id: 2, exit: "duplicate", to: 99 }]).status, 0);
  assert.deepEqual([1, 2].map((id) => p.stage(id)), ["inbox", "done"]);
});

// --- triage-away --------------------------------------------------------------------------------------------------

/** Away as `trickster work night` leaves it, in the project's own git config */
function goAway(p) {
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayStarted", new Date(Date.now() - 3600000).toISOString());
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 8 * 3600000).toISOString());
}

test("away: no pass runs and no home is set; the pack says what waits", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2)]);
  goAway(p);
  const done = p.tri("pack");
  assert.match(done.stdout + done.stderr, /Triage waits: 2 stories, 0 notes/);
  assert.deepEqual(p.passFiles(), []);
});

test("away: the return report names what waits", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2)]);
  goAway(p);
  const env = { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "" };
  const back = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main, prompt: "back" }), encoding: "utf8", windowsHide: true, env, timeout: 60000 });
  assert.equal(back.status, 0, back.stderr);
  assert.match(back.stdout, /Triage waits: 2 stories, 0 notes/);
});

// --- the one list (#1191): a move renumbers, so no number of its own is part of an answer or its undo ------------------

/** The placed stories in the one order, and those above the line */
const ordered = (p) => {
  const list = JSON.parse(p.raw()), placed = list.items.filter((item) => !item.inbox).sort((a, b) => a.order - b.order);
  assert.equal(new Set(placed.map((item) => item.order)).size, placed.length, `no number twice: ${placed.map((item) => item.order)}`);
  return { all: placed.map((item) => item.id), above: placed.filter((item) => item.order < list.line.order).map((item) => item.id) };
};
const lined = (t) => {
  const p = pile(t, [main(10), open(11), open(12), open(13), open(99)]);
  assert.equal(p.cli(["line", "after", "10"]).status, 0);
  p.pack();
  return p;
};

test("one list: undo of a home puts the story back below the line it came from, every number once", { timeout: 120000 }, (t) => {
  const p = lined(t), lines = [{ id: 11, exit: "home", parent: 10 }];
  p.check(lines);
  assert.equal(p.apply(lines).status, 0);
  assert.deepEqual(ordered(p).above, [10, 11], "the part came above the line with its main story");
  assert.equal(p.tri("undo").status, 0);
  assert.deepEqual(ordered(p).above, [10]);
});

test("one list: a move after the pass loses no agreed answer", { timeout: 120000 }, (t) => {
  const p = lined(t), lines = dups(12, 12);
  p.check(lines);
  assert.equal(p.cli(["move", "99", "first"]).status, 0);
  const done = p.apply(lines);
  assert.doesNotMatch(done.stdout, /changed since/, done.stdout);
  assert.equal(p.item(12).resolution?.kind, "duplicate");
});

test("one list: undo after a move restores the story, below the line with every number once", { timeout: 120000 }, (t) => {
  const p = lined(t), lines = dups(12, 12);
  p.check(lines);
  assert.equal(p.apply(lines).status, 0);
  assert.equal(p.cli(["move", "99", "first"]).status, 0);
  const done = p.tri("undo");
  assert.doesNotMatch(done.stdout, /changed since/, done.stdout);
  assert.equal(p.item(12).resolution, undefined);
  const { all, above } = ordered(p);
  assert.ok(all.includes(12) && !above.includes(12), `#12 below the line: ${all} / ${above}`);
});
