const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pile, fresh, open, main, ids, due } = require("../helpers/triage-pass");

test("answers validate all lines, including repeated ids, exits, homes and the 15-word reason", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), main(10)]);
  p.pack();
  for (const lines of [
    [{ id: 1, exit: "keep" }, { id: 1, exit: "keep" }], [{ id: 1, exit: "delete" }],
    [{ id: 1, exit: "home", track: "missing" }], [{ id: 1, exit: "home", parent: 777 }],
    [{ id: 1, exit: "keep", reason: "word ".repeat(16) }],
  ]) {
    const before = p.bytes();
    assert.equal(p.check(lines).status, 1, JSON.stringify(lines));
    assert.deepEqual(p.bytes(), before);
  }
});

test("apply requires the checked answer; the merged PR that check read stands for apply of the same round, even when gh fails", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1, { details: "src/cart.js" }), fresh(2), open(99)]);
  const answers = [{ id: 1, exit: "close", proof: "built", pr: 12 }, { id: 2, exit: "duplicate", to: 99 }];
  p.prs([{ number: 12, title: "Cart fixed", files: [{ path: "src/cart.js" }] }]);
  p.pack();
  assert.equal(p.apply(answers).status, 1, "owner sees a checked list first");
  assert.equal(p.check(answers).status, 0);
  const changed = [{ ...answers[0], pr: 13 }, answers[1]];
  const before = p.bytes();
  assert.equal(p.apply(changed).status, 1, "the owner cannot approve different answers accidentally");
  assert.deepEqual(p.bytes(), before);
  const done = p.cli(["triage", "apply", p.answer(answers)], { FAKE_GH_DOWN: "1" });
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual([p.stage(1), p.stage(2)], ["done", "done"]);
});

test("unreadable gh, a self proof and a declined duplicate are keeps even when the item is due", { timeout: 120000 }, (t) => {
  const p = pile(t, [due(1, 20), open(50, { doneAt: new Date().toISOString(), resolution: { kind: "wont-do", by: "you" } })]);
  p.prs([{ number: 12, title: "Built", files: [] }]);
  p.pack();
  for (const answer of [{ id: 1, exit: "close", proof: "built", pr: 12 }, { id: 1, exit: "close", proof: "outdated", story: 1 }, { id: 1, exit: "duplicate", to: 50 }]) {
    const shown = p.cli(["triage", "check", p.answer([answer])], { FAKE_GH_DOWN: "1" });
    assert.equal(shown.status, 0, shown.stderr);
    assert.deepEqual(ids(shown.stdout), []);
  }
});

test("ask applies homes only with the owner's picks; accept shares aim, gain and track with #855", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), main(10)], { config: { work: { profiles: { normal: { triage: "ask" } } } } });
  const answers = [{ id: 1, exit: "home", track: "alpha" }, { id: 2, exit: "accept", main: 10, aim: "cheap", gain: "large", track: "alpha" }];
  p.pack(); p.check(answers);
  assert.equal(p.homeOf(1), undefined);
  assert.equal(p.apply(answers).status, 0);
  assert.equal(p.homeOf(1), "alpha");
  assert.equal(p.stage(1), "inbox");
  assert.equal(p.stage(2), "todo");
  assert.deepEqual([p.item(2).aim, p.item(2).gain, p.homeOf(2)], ["cheap", "large", "alpha"]);
});

test("undo reverses only the last round, including related steps and duplicate logs; reconcile keeps it undone", { timeout: 120000 }, (t) => {
  const p = pile(t, [...Array.from({ length: 22 }, (_, at) => fresh(at + 1)), open(99)]);
  const answers = Array.from({ length: 22 }, (_, at) => ({ id: at + 1, exit: at === 21 ? "step" : "duplicate", to: 99, story: 99 }));
  p.pack(); p.check(answers); p.apply(answers);
  const firstLogs = p.item(99).log.length;
  assert.equal(p.apply(answers).status, 0);
  assert.equal(p.item(99).steps.length, 22);
  assert.equal(p.tri("undo").status, 0);
  p.store().reconcile();
  assert.deepEqual([p.stage(1), p.stage(20), p.stage(21), p.stage(22)], ["done", "done", "inbox", "inbox"]);
  assert.equal(p.item(99).steps.length, 20);
  assert.equal(p.item(99).log.length, firstLogs);
});

test("pack keeps five passes; batch done points to a pass without running it at orchestrate", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), open(99, { doneAt: new Date().toISOString(), resolution: { kind: "done", by: "you" } })], { list: { batch: { name: "round", ids: [99] } } });
  const done = p.cli(["batch", "done"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /story triage pack/);
  assert.deepEqual(p.passFiles(), []);
  for (let at = 0; at < 7; at++) p.pack();
  assert.equal(p.passFiles().length, 5);
});

test("Away blocks check, apply and undo with no writes, and excludes punch lists and session problems", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2, { kind: "punch-list" }), fresh(3, { title: "Session problems" })]);
  p.pack();
  const file = p.answer([{ id: 1, exit: "home", track: "alpha" }]);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
  const before = p.bytes();
  for (const args of [["check", file], ["apply", file], ["undo"]]) {
    const done = p.tri(...args);
    assert.match(done.stdout + done.stderr, /Triage waits: 1 stories, 0 notes/);
    assert.deepEqual(p.bytes(), before);
  }
});

// --- #713 fix round: --none, undo of check's homes, a throwing Batch done line, a home refused in Away ---------------

const homes = [{ id: 1, exit: "home", track: "alpha" }, { id: 2, exit: "duplicate", to: 99 }];

test("apply --none writes nothing, moves on and prints the next 20", { timeout: 120000 }, (t) => {
  const p = pile(t, [...Array.from({ length: 22 }, (_, at) => fresh(at + 1)), open(99)]);
  const answers = Array.from({ length: 22 }, (_, at) => ({ id: at + 1, exit: "duplicate", to: 99 }));
  p.pack(); p.check(answers);
  const before = p.bytes();
  const done = p.apply(answers, "--none");
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(ids(done.stdout), [21, 22]);
  assert.deepEqual(p.bytes(), before);
});

for (const [name, between] of [["the round ended with --none", (p, answers) => p.apply(answers, "--none")], ["no list followed", () => {}], ["a new pack came in between", (p) => p.pack()]]) {
  test(`undo takes back the homes check set when ${name}`, { timeout: 120000 }, (t) => {
    const p = pile(t, [fresh(1), fresh(2), open(99)]);
    const answers = name === "no list followed" ? [homes[0]] : homes;
    p.pack(); p.check(answers); between(p, answers);
    assert.equal(p.homeOf(1), "alpha");
    const done = p.tri("undo");
    assert.equal(done.status, 0, done.stdout + done.stderr);
    assert.equal(p.homeOf(1), undefined);
    assert.equal(p.stage(2), "inbox");
  });
}

test("undo names a story changed since its home was set and keeps it", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2)]);
  p.pack(); p.check([{ id: 1, exit: "home", track: "alpha" }, { id: 2, exit: "home", track: "alpha" }]);
  assert.equal(p.cli(["set", "2", "--details", "changed by hand"]).status, 0);
  const done = p.tri("undo");
  assert.match(done.stdout, /\(#2\): changed since apply/);
  assert.deepEqual([p.homeOf(1), p.homeOf(2)], [undefined, "alpha"]);
});

test("Batch done still succeeds when its triage line cannot be made", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), open(99, { doneAt: new Date().toISOString(), resolution: { kind: "done", by: "you" } })], { list: { batch: { name: "round", ids: [99] } } });
  fs.writeFileSync(p.planFile, "{ not json");
  const done = p.cli(["batch", "done"]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout, /triage not read/i);
});

test("Away refuses `set --parent` and `track move` with code 1, names that nothing changed, and keeps the other fields and verbs", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), main(10)]);
  p.away();
  const before = p.bytes();
  for (const args of [["set", "1", "--parent", "10", "--details", "other field"], ["track", "move", "1", "alpha"]]) {
    const done = p.cli(args);
    assert.equal(done.status, 1, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, /nothing was changed/i);
    assert.deepEqual(p.bytes(), before);
  }
  assert.equal(p.cli(["set", "1", "--details", "plain field"]).status, 0, "other set fields are not a home");
  assert.equal(p.cli(["track", "add", "Beta Ω", "--direction", "beta direction"]).status, 0, "track add is not a home");
  assert.equal(p.plan().tracks.some((one) => one.id === "beta-ω" || one.name === "Beta Ω"), true);
});

// --- #713 PR 440 fix round: the answer's fields and numbers, GitHub down, ambiguous names, plan.json back ------------

const MARKUP = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

test("check keeps the known fields of each exit; an unknown field never reaches the story, and the accept line shows aim, gain, size and track", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), main(10)]);
  const answer = { id: 1, exit: "accept", main: 10, aim: "cheap", gain: "large", size: "S", track: "alpha", route: "risky", evil: "x" };
  p.pack();
  const shown = p.check([answer]);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.match(shown.stdout, /aim cheap.*gain large.*size S.*alpha|alpha.*aim cheap/);
  assert.equal(p.apply([answer]).status, 0);
  assert.equal(p.item(1).route, undefined, "the owner's route is never an agent's field");
  assert.doesNotMatch(p.raw(), /"evil"/);
});

for (const [name, bad] of [
  ["a string as a PR number", { exit: "close", proof: "built", pr: "--web" }], ["zero", { exit: "duplicate", to: 0 }], ["a fraction", { exit: "step", story: 1.5 }],
  ["a negative serves", { exit: "step", story: 99, serves: -1 }], ["a string as main", { exit: "accept", main: "10" }], ["a string as parent", { exit: "home", parent: "10" }],
  ["a reason of 201 characters", { exit: "keep", reason: "x".repeat(201) }],
]) {
  test(`check refuses ${name} and writes nothing`, { timeout: 120000 }, (t) => {
    const p = pile(t, [fresh(1), main(10), open(99)]);
    p.pack();
    const before = p.bytes();
    const done = p.check([{ id: 1, ...bad }]);
    assert.equal(done.status, 1, done.stdout + done.stderr);
    assert.deepEqual(p.bytes(), before);
  });
}

test("check refuses an answer file over 1 MB", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1)]);
  p.pack();
  const file = path.join(p.dir, "big.jsonl");
  fs.writeFileSync(file, `${JSON.stringify({ id: 1, exit: "keep" })}\n${" ".repeat(1024 * 1024)}\n`);
  assert.equal(p.tri("check", file).status, 1);
});

test("control characters of an answer never reach the printed line", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), main(10)]);
  p.pack();
  const shown = p.check([{ id: 1, exit: "accept", main: 10, track: "al\u001b[31mpha" }]);
  assert.doesNotMatch(shown.stdout, MARKUP);
});

test("when GitHub cannot be read, the first failure ends the asking: one call, the rest counted as unread", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), fresh(3)]);
  p.pack();
  const shown = p.cli(["triage", "check", p.answer([12, 13, 14].map((pr, at) => ({ id: at + 1, exit: "close", proof: "built", pr })))], { FAKE_GH_DOWN: "1" });
  assert.match(shown.stdout, /GitHub cannot be read: 3 proofs not confirmed/);
  assert.equal(p.ghCalls().filter((args) => args[1] === "view").length, 1);
});

test("a bare file name that several tracked files end with proves nothing: `built? (your look)`", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1, { details: "index.js drops the last row" })], { files: ["a/index.js", "b/index.js"] });
  p.prs([{ number: 30, title: "Other index Ω", files: [{ path: "b/index.js" }] }]);
  p.pack();
  const shown = p.check([{ id: 1, exit: "close", proof: "built", pr: 30 }]);
  assert.match(shown.stdout, /built\? \(your look\)/);
});

for (const [name, failure] of [["refused", (fn) => { fn(); return { error: "refused" }; }], ["throws", (fn) => { fn(); throw new Error("disk full"); }]]) {
  test(`plan.json goes back to what it was when the list write is ${name}`, { timeout: 120000 }, (t) => {
    const p = pile(t, [fresh(1)]);
    const store = p.store(), State = require("../../scripts/story/triage-state"), P = require("../../scripts/story/triage-proofs");
    const before = fs.readFileSync(p.planFile, "utf8"), item = store.read().items[0];
    const expected = { 1: P.stamp(item, State.planOf(store)) };
    const real = store.change.bind(store);
    store.change = (fn) => failure(() => real((list) => { fn(list); return { status: 400, error: "not saved" }; }));
    try { State.write(store, [{ id: 1, exit: "home", track: "alpha" }], expected, { prs: [], unread: 0, tracked: [] }); } catch { /* the throwing variant */ }
    assert.equal(fs.readFileSync(p.planFile, "utf8"), before);
  });
}
