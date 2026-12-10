const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, read, put, snapshot, ok } = require("../helpers/import");

test("import recovery: doctor rebuilds a deleted story list from imported facts", (t) => {
  const p = fixture(t);
  ok(p.import());
  fs.rmSync(path.join(p.state, "stories.json"));
  const gh = path.join(p.dir, "github.json");
  put(gh, []);
  const env = { ...process.env, TRICKSTER_GH: path.join(__dirname, "../helpers/fake-gh.js"), FAKE_GH_FILE: gh };
  ok(p.run(["doctor", "--restore"], p.main, env));
  assert.deepEqual(read(path.join(p.state, "stories.json")).items.map((s) => s.id), [7, 42]);
  assert.match(ok(p.run(["story", "list"])), /Keep the open change/);
});

test("import recovery: a list rebuilt by doctor keeps the maxId floor of the stories the adapter left out", (t) => {
  const p = fixture(t);
  p.data.maxId = 120;
  put(path.join(p.old, "state.json"), p.data);
  ok(p.import());
  fs.rmSync(path.join(p.state, "stories.json"));
  const gh = path.join(p.dir, "github.json");
  put(gh, []);
  const env = { ...process.env, TRICKSTER_GH: path.join(__dirname, "../helpers/fake-gh.js"), FAKE_GH_FILE: gh };
  ok(p.run(["doctor", "--restore"], p.main, env));
  ok(p.run(["story", "add", "Past the done ids", "--kind", "chore"]));
  assert.deepEqual(read(path.join(p.state, "stories.json")).items.map((s) => s.id), [7, 42, 121]);
});

test("import recovery: a story read refuses a corrupt import.json and leaves the id floor in place", (t) => {
  const p = fixture(t);
  ok(p.import());
  const marker = path.join(p.state, "import.json");
  fs.writeFileSync(marker, "{ not json");
  const done = p.run(["story", "list"]);
  assert.equal(done.status, 1, done.stderr);
  assert.match(done.stderr, /import\.json could not be read/);
  assert.match(done.stderr.trimEnd().split(/\r?\n/).pop(), /^cause: /);
  assert.equal(fs.readFileSync(marker, "utf8"), "{ not json");
});

for (const evidence of ["import.json", "facts.jsonl"]) {
  test(`import recovery: ${evidence} alone allows restoring a clone`, (t) => {
    const p = fixture(t);
    ok(p.import());
    fs.rmSync(path.join(p.state, "stories.json"));
    fs.rmSync(path.join(p.state, evidence === "import.json" ? "facts.jsonl" : "import.json"));
    assert.doesNotThrow(() => require("../../scripts/story/store").openStore(p.main));
  });
}

test("import recovery: same hash repairs a missing queue without replacing state or an existing queue", (t) => {
  const p = fixture(t);
  ok(p.import());
  ok(p.run(["story", "add", "After import", "--kind", "chore"]));
  const before = snapshot(p.state);
  fs.rmSync(p.queue);
  assert.match(ok(p.import()), /already imported/);
  assert.deepEqual(read(p.queue).items, p.data.shipQueue);
  assert.deepEqual(snapshot(p.state), before);
  put(p.queue, { items: [] });
  const held = snapshot(p.dir);
  ok(p.import());
  assert.deepEqual(snapshot(p.dir), held);
});

test("import recovery: a crash between the state rename and the queue write over an empty queue loses no entry (#30)", (t) => {
  const p = fixture(t);
  put(p.queue, { items: [] });
  ok(p.import());
  // The crash: state published (import.json still queued: false), the earlier empty queue never rewritten.
  const marker = path.join(p.state, "import.json");
  put(marker, { ...read(marker), queued: false });
  put(p.queue, { items: [] });
  assert.match(ok(p.import()), /already imported/);
  assert.deepEqual(read(p.queue).items, p.data.shipQueue);
  assert.equal(read(marker).queued, true);
});

test("import recovery: a queue drained after a finished import is not refilled", (t) => {
  const p = fixture(t);
  ok(p.import());
  put(p.queue, { items: [] });
  assert.match(ok(p.import()), /already imported/);
  assert.deepEqual(read(p.queue).items, []);
});

test("import recovery: an import from before the queued mark whose queue was drained is not refilled", (t) => {
  const p = fixture(t);
  ok(p.import());
  const marker = path.join(p.state, "import.json");
  const { queued, ...old } = read(marker);
  put(marker, old);
  put(p.queue, { items: [] });
  assert.match(ok(p.import()), /already imported/);
  assert.deepEqual(read(p.queue).items, [], "the shipped entries are not queued again");
  assert.equal(read(marker).queued, true);
});

test("import recovery: abandoned stages are removed under the lock, including on a rerun", (t) => {
  const p = fixture(t);
  const orphan = `${p.state}.import-11111111-1111-4111-8111-111111111111`;
  const unrelated = `${p.state}.important`;
  put(path.join(unrelated, "keep.json"), { keep: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    put(path.join(orphan, "partial.json"), { incomplete: true });
    ok(p.import());
    assert.equal(fs.existsSync(orphan), false);
    assert.deepEqual(read(path.join(unrelated, "keep.json")), { keep: true });
  }
});

test("import recovery: a crash between state renames retains the previous package directory", (t) => {
  const p = fixture(t);
  const stage = `${p.state}.import-11111111-1111-4111-8111-111111111111`;
  put(path.join(p.state, "pkg/keep.json"), { keep: true });
  fs.renameSync(p.state, `${stage}.previous`);
  put(path.join(stage, "partial.json"), { incomplete: true });
  ok(p.import());
  assert.deepEqual(read(path.join(p.state, "pkg/keep.json")), { keep: true });
  assert.equal(fs.existsSync(stage), false);
  assert.equal(fs.existsSync(`${stage}.previous`), false);
});
