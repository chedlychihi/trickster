// Part A of docs/specs/dashboard-complete.md (#965, value 1): the fill of the short titles for the old stories. `trickster story short --list`
// prints a batch (default 50, `--limit <n>`) of the stories that have no `short`, done and open, newest first, one per line (the id, then the
// title); `trickster story short --set-file <json>` ([{id, short}]) writes a whole batch in ONE store change with ONE line in facts.jsonl,
// refuses (nothing written, one plain sentence) an id that does not exist, a short over 60 characters, an empty one and a file that is not an
// array, and writes nothing for a story that already has that short. The CLI runs as a child with an argument array (test/helpers/story-mgmt.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { legacyMove } = require("../helpers/stage-moves");
const { ROOT, withoutPlatformNote } = require("../helpers/project");

const { addStory } = require(path.join(ROOT, "scripts", "story", "stories.js"));
const ids = (text) => text.split("\n").map((line) => /^#?(\d+)\b/.exec(line.trim())?.[1]).filter(Boolean).map(Number);

/** A project with `count` stories titled "Story n" (1..count); the last is done, story 2 has a short already */
function sample(t, count = 6) {
  const p = storyProject(t);
  const store = require(path.join(ROOT, "scripts", "story", "store.js")).openStore(p.main);
  for (let n = 1; n <= count; n += 1) assert.ok(store.change((list) => addStory(list, { title: `Story ${n}`, doneWhen: ["x"] }, { by: "you" })).item);
  legacyMove(store, count, "done");
  assert.equal(p.run("set", "2", "--short", "Two").status, 0);
  const file = (name, body) => { const where = path.join(p.main, name); fs.writeFileSync(where, typeof body === "string" ? body : JSON.stringify(body)); return where; };
  const facts = () => fs.readFileSync(path.join(p.state, "facts.jsonl"), "utf8").split("\n").filter(Boolean).length;
  const shorts = () => Object.fromEntries(p.list().items.map((one) => [one.id, one.short]));
  return { p, file, facts, shorts, count };
}

test("short --list: the stories without a short title, done and open, newest first, with their titles", { timeout: 120000 }, (t) => {
  const { p } = sample(t);
  const done = p.run("short", "--list");
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(ids(done.stdout), [6, 5, 4, 3, 1], "story 2 has a short, 6 is done: both kinds are listed, the newest first");
  assert.match(done.stdout, /Story 6/);
  assert.doesNotMatch(done.stdout, /Story 2/);
});

test("short --list: a batch of 50 by default, --limit <n> for another size, and a bad limit is one plain sentence", { timeout: 120000 }, (t) => {
  const { p } = sample(t, 60);
  assert.equal(ids(p.run("short", "--list").stdout).length, 50, "the default batch");
  assert.deepEqual(ids(p.run("short", "--list", "--limit", "3").stdout), [60, 59, 58]);
  const bad = p.run("short", "--list", "--limit", "zero");
  assert.notEqual(bad.status, 0);
  assert.equal(withoutPlatformNote(bad.stderr).trim().split("\n").length, 1, bad.stderr);
});

test("short --set-file: the whole batch is written in one change with one line in the facts log", { timeout: 120000 }, (t) => {
  const { p, file, facts, shorts } = sample(t);
  const before = facts();
  const clocks = () => p.list().items.map((one) => [one.updatedAt, one.touchedAt]);
  const still = clocks();
  const done = p.run("short", "--set-file", file("batch.json", [{ id: 1, short: "One" }, { id: 3, short: "Three" }, { id: 6, short: "Six" }]));
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(shorts(), { 1: "One", 2: "Two", 3: "Three", 4: undefined, 5: undefined, 6: "Six" });
  assert.equal(facts() - before, 1, "one log line for the batch, not one per story");
  assert.deepEqual(clocks(), still, "a fill is no activity: updatedAt and touchedAt stay");
  assert.deepEqual(ids(p.run("short", "--list").stdout), [5, 4], "the filled ones leave the list");
});

test("short --set-file refuses a missing id, a title over 60 characters, an empty one and a file that is not an array: nothing is written", { timeout: 120000 }, (t) => {
  const { p, file, facts, shorts } = sample(t);
  const control = p.run("short", "--set-file", file("ok.json", [{ id: 6, short: "Six" }]));
  assert.equal(control.status, 0, `a good file is accepted first, so a refusal below is the file's: ${control.stderr}`);
  const before = { facts: facts(), shorts: shorts() };
  const good = { id: 1, short: "One" };
  const cases = {
    "no such id": [good, { id: 99, short: "Ghost" }],
    "over 60": [good, { id: 3, short: "x".repeat(61) }],
    "empty": [good, { id: 3, short: "  " }],
    "not an array": { id: 1, short: "One" },
    "not json": "{ nope",
    "missing id": [good, { short: "Three" }],
    "missing short": [good, { id: 3 }],
    "not text": [good, { id: 3, short: 42 }],
    "not an entry": [good, null],
    "two lines": [good, { id: 3, short: "Three\nlines" }],
  };
  for (const [name, body] of Object.entries(cases)) {
    const done = p.run("short", "--set-file", file("bad.json", body));
    assert.notEqual(done.status, 0, name);
    assert.equal(withoutPlatformNote(done.stderr).trim().split("\n").length, 1, `${name}: one plain sentence, got: ${done.stderr}`);
    assert.doesNotMatch(done.stderr, /\bat .*\.js:\d+|SyntaxError|TypeError/, `${name}: no stack`);
    assert.deepEqual(shorts(), before.shorts, `${name}: nothing written, not even the good entry`);
    assert.equal(facts(), before.facts, `${name}: no log line`);
  }
  assert.notEqual(p.run("short", "--set-file", path.join(p.main, "missing.json")).status, 0, "a missing file is refused too");
});

test("short --set-file: a story that already has the same short is a no-op (no write, no log line)", { timeout: 120000 }, (t) => {
  const { p, file, facts, shorts } = sample(t);
  assert.equal(p.run("short", "--set-file", file("a.json", [{ id: 1, short: "One" }])).status, 0);
  const stored = path.join(p.state, "stories.json"), log = path.join(p.state, "facts.jsonl");
  const bytes = fs.readFileSync(stored), logBytes = fs.readFileSync(log), modified = fs.statSync(stored).mtimeMs;
  const before = { facts: facts(), updated: p.list().items.find((one) => one.id === 1).updatedAt, shorts: shorts() };
  const again = p.run("short", "--set-file", file("b.json", [{ id: 1, short: "One" }, { id: 2, short: "Two" }]));
  assert.equal(again.status, 0, again.stderr);
  assert.equal(facts(), before.facts, "nothing changed, nothing logged");
  assert.equal(p.list().items.find((one) => one.id === 1).updatedAt, before.updated);
  assert.deepEqual(shorts(), before.shorts);
  assert.ok(fs.readFileSync(stored).equals(bytes), "the store bytes stay identical");
  assert.ok(fs.readFileSync(log).equals(logBytes), "the log bytes stay identical");
  assert.equal(fs.statSync(stored).mtimeMs, modified, "the store is not rewritten");
  assert.equal(p.run("short", "--set-file", file("empty.json", [])).status, 0);
  assert.equal(fs.statSync(stored).mtimeMs, modified, "an empty batch is a no-op too");
});
