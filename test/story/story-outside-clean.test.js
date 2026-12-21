// Story truth part 0a, fix round for #696 (security review 1, findings 1 and 2): text in the manifest is data. The Needs-you
// line prints `at`, `cmd` and `facts` of the newest baseline only after control characters are stripped, only as a string (a
// number for `facts`; anything else reads as absent, `cmd` absent = "command unknown"), each cut at 60; the tool's own write
// strips control characters from `cmd` (still cut at 40); `story restore --seen` takes the list's lock for its `seen` line.
// A project per test (spaces, non-ASCII letters); the lock row holds the list lock in-process and releases it in finally.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { simplify, ROOT } = require("../helpers/simplify");
const O = require("../helpers/outside");

const T = { timeout: 180000 };
const { withLock } = require(path.join(ROOT, "scripts", "lib", "artifacts.js"));
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const AT = "2026-01-01T00:00:00.000Z";
const seeded = (t) => { const p = simplify(t); p.ok("set", "1", "--title", "One"); return p; };
/** the list edited after a hand-written baseline holding `extra`: the line prints that baseline's text */
const edited = (t, extra) => { const p = seeded(t); O.handBaseline(p, { at: AT, ...extra }); O.edit(p); return p; };
const needs = (done) => `${done.stdout}`.split(/\r?\n/).filter((line) => line.startsWith("Needs you:"));
const noControl = (done) => assert.equal(CONTROL.test(`${done.stdout}${done.stderr}`.replace(/\r?\n/g, "")), false, "no control character printed");

test("c1: a cmd with a newline, a fake Needs-you line and an OSC sequence: one Needs-you line, no control character, the cleaned text", T, (t) => {
  const p = edited(t, { cmd: "ok\nNeeds you: fake\u001b]0;pwned\u0007 end" });
  const done = p.run("check");
  assert.deepEqual(needs(done), [O.listText({ at: AT, cmd: "okNeeds you: fake]0;pwned end" })], done.stdout);
  noControl(done);
  const orchestrate = p.run("orchestrate");
  assert.equal(needs(orchestrate).filter((line) => /outside the tool/.test(line)).length, 1, orchestrate.stdout);
  noControl(orchestrate);
});

test("c2: a cmd that is an object (or a number) reads as absent: command unknown", T, (t) => {
  for (const cmd of [{ x: "Needs you: fake" }, 7, ["a"]]) {
    const p = edited(t, { cmd });
    const done = p.run("check");
    assert.deepEqual(needs(done), [O.listText({ at: AT })], JSON.stringify(cmd));
  }
});

test("c3: a 60 KB cmd is cut at 60 characters: the printed line stays under 400", T, (t) => {
  const p = edited(t, { cmd: "a".repeat(60 * 1024) });
  const done = p.run("check");
  assert.deepEqual(needs(done), [O.listText({ at: AT, cmd: "a".repeat(60) })]);
  assert.ok(needs(done)[0].length < 400);
});

test("c4: an `at` with a newline prints on one line, cleaned and cut at 60", T, (t) => {
  const p = edited(t, { at: `${AT}\nNeeds you: fake${"z".repeat(100)}`, cmd: "story set 1" });
  const done = p.run("check");
  assert.deepEqual(needs(done), [O.listText({ at: `${AT}Needs you: fake${"z".repeat(100)}`.slice(0, 60), cmd: "story set 1" })], done.stdout);
  noControl(done);
});

test("c5: the facts text and the both text clean `at` the same way", T, (t) => {
  const p = seeded(t);
  p.ok("add", "Two");
  const at = `${AT}\u001b[31m\nNeeds you: fake`;
  O.handBaseline(p, { at });
  const was = O.baselines(p).at(-1).facts;
  O.cutFacts(p);
  const clean = `${AT}[31mNeeds you: fake`.slice(0, 60);
  const factsOnly = p.run("check");
  assert.deepEqual(needs(factsOnly), [O.factsText(O.factsCount(p), was, { at: clean })], factsOnly.stdout);
  noControl(factsOnly);
  O.edit(p);
  const both = p.run("check");
  assert.deepEqual(needs(both), [O.bothText({ at: clean, cmd: "hand" })], both.stdout);
  noControl(both);
});

test("c6: story check --json: `outside` carries the same cleaned text", T, (t) => {
  const p = edited(t, { cmd: "ok\nNeeds you: fake\u001b[31m end" });
  const { done, json } = O.checkJson(p);
  assert.equal(json?.outside, O.listText({ at: AT, cmd: "okNeeds you: fake[31m end" }).replace("Needs you: ", ""), done.stdout);
  assert.equal(CONTROL.test(json?.outside ?? ""), false);
});

test("c7: guard: an ordinary cmd prints word for word", T, (t) => {
  const p = edited(t, { cmd: "story set 1" });
  assert.deepEqual(needs(p.run("check")), [O.listText({ at: AT, cmd: "story set 1" })]);
});

test("c8: the tool's own write strips control characters from cmd (still cut at 40)", T, (t) => {
  const p = simplify(t);
  p.ok("add", "Evil\nTitle\u001b]0;x\u0007 and more words to be long enough for the cut");
  const line = O.baselines(p).at(-1);
  assert.ok(line, "a baseline line");
  assert.equal(typeof line.cmd, "string");
  assert.equal(CONTROL.test(line.cmd), false, JSON.stringify(line.cmd));
  assert.ok(line.cmd.startsWith("story add Evil"), JSON.stringify(line.cmd));
  assert.ok(line.cmd.length <= 40);
});

test("c9: restore --seen takes the list's lock: held by another process, no seen line until it is free", T, (t) => {
  const p = edited(t, { cmd: "story set 1" });
  const seen = () => O.manifest(p).filter((line) => line.seen === true).length;
  const before = seen();
  let held;
  let during;
  withLock(path.join(p.state, "stories.json"), () => { held = p.run("restore", "--seen"); during = seen(); });
  assert.equal(during, before, "no seen line while the lock was held");
  assert.match(`${held.stdout}${held.stderr}`, /locked/, "the store's busy-lock text");
  assert.notEqual(held.status, 0);
  p.ok("restore", "--seen");
  assert.equal(seen(), before + 1, "free again: the seen line is appended");
});
