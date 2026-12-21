// #407 (docs/specs/story-management.md, "Parent loops and unknown flags (#407)"): the story CLI in a temp project (spaces,
// non-ASCII letters). `story set|add --parent` refuses a self-parent and any parent loop (exit 1, nothing changed, the
// message names the loop); `trickster doctor` clears a self-parent or loop already in the store, naming each; `story set`
// refuses a flag it doesn't know and names the close match.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");

/** A project with stories "Cart é" (#1), "Other ü" (#2), "Third ñ" (#3); p.bytes() the list and facts */
function setup(t) {
  const p = storyProject(t);
  for (const title of ["Cart é", "Other ü", "Third ñ"]) p.ok("add", title);
  p.bytes = () => ["stories.json", "facts.jsonl"].map((name) => (fs.existsSync(path.join(p.state, name)) ? fs.readFileSync(path.join(p.state, name), "utf8") : ""));
  return p;
}

/** stories.json rewritten by parse and write: each [id, parent] pair becomes that story's parent */
function link(p, ...pairs) {
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [id, parent] of pairs) list.items.find((item) => item.id === id).parent = parent;
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
}
const doctor = (p) => spawnSync(process.execPath, [CLI, "doctor"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });

test("set --parent refuses a story as its own parent, naming the loop, and changes nothing", (t) => {
  const p = setup(t);
  const before = p.bytes();
  const run = p.run("set", "1", "--parent", "1");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /loop/i);
  assert.match(run.stderr, /#1/);
  assert.deepEqual(p.bytes(), before);
});

test("set --parent refuses a parent loop between two stories, naming it, and changes nothing", (t) => {
  const p = setup(t);
  p.ok("set", "1", "--parent", "2");
  const before = p.bytes();
  const run = p.run("set", "2", "--parent", "1");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /loop/i);
  assert.match(run.stderr, /#1.*#2|#2.*#1/);
  assert.deepEqual(p.bytes(), before);
  assert.equal(p.item(2).parent, undefined);
});

test("set --parent refuses a longer loop already half in the store (1 under 2, 2 under 3, then 3 under 1)", (t) => {
  const p = setup(t);
  link(p, [1, 2], [2, 3]);
  const before = p.bytes();
  const run = p.run("set", "3", "--parent", "1");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /loop/i);
  assert.deepEqual(p.bytes(), before);
});

test("add --parent refuses the number the new story would get (its own), naming the loop, and adds nothing", (t) => {
  const p = setup(t);
  const before = p.bytes();
  const run = p.run("add", "Fourth", "--parent", "4");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /loop/i);
  assert.deepEqual(p.bytes(), before);
  assert.equal(p.list().items.length, 3);
});

test("doctor clears a story's parent link to itself and names it", (t) => {
  const p = setup(t);
  link(p, [1, 1]);
  const run = doctor(p);
  assert.match(run.stdout, /loop/i);
  assert.match(run.stdout, /#1/);
  assert.equal(p.item(1).parent, undefined);
});

test("doctor clears a parent loop between two stories, names both, and keeps a sound link", (t) => {
  const p = setup(t);
  p.ok("add", "Fourth");
  link(p, [2, 3], [3, 2], [4, 1]);
  const run = doctor(p);
  assert.match(run.stdout, /loop/i);
  assert.match(run.stdout, /#2/);
  assert.match(run.stdout, /#3/);
  const items = p.list().items;
  assert.ok(!(items.find((i) => i.id === 2).parent === 3 && items.find((i) => i.id === 3).parent === 2), "the loop is gone");
  assert.equal(p.item(4).parent, 1);
});

test("doctor run a second time finds no loop and leaves the store as it was", (t) => {
  const p = setup(t);
  link(p, [1, 1]);
  doctor(p);
  assert.equal(p.item(1).parent, undefined);
  const settled = p.bytes();
  const again = doctor(p);
  assert.doesNotMatch(again.stdout, /loop/i);
  assert.deepEqual(p.bytes(), settled);
});

test("set refuses an unknown flag with its close match and changes nothing", (t) => {
  const p = setup(t);
  const before = p.bytes();
  const run = p.run("set", "1", "--untag");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /unknown flag --untag \(did you mean --tag none\?\)/);
  assert.deepEqual(p.bytes(), before);
});

test("set refuses an unknown flag with no close match, naming it, even beside a good field", (t) => {
  const p = setup(t);
  const before = p.bytes();
  const run = p.run("set", "1", "--tag", "auth", "--zzqx", "1");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /unknown flag --zzqx/);
  assert.deepEqual(p.bytes(), before);
  assert.equal(p.item(1).tag, undefined);
});

test("doctor names one note when the store can't be written (locked), never silence", (t) => {
  const p = setup(t);
  link(p, [1, 1]);
  const lock = path.join(p.state, "stories.json.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); // a live holder: this test
  t.after(() => fs.rmSync(lock, { force: true }));
  const run = doctor(p);
  const notes = run.stdout.split(/\r?\n/).filter((line) => /^note: .*parent loops/i.test(line));
  assert.equal(notes.length, 1, run.stdout);
  assert.match(notes[0], /^note: parent loops not cleared: .*stories\.json is locked by pid \d+ \(.*stories\.json\.lock\)$/, "the error text keeps its letter s");
  assert.equal(p.item(1).parent, 1, "nothing changed");
});
