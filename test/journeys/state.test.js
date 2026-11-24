// Journey state (docs/specs/trickster.md, Test plan): every state write is atomic (temp file + rename), a file that
// fails to parse is moved aside as `<name>.corrupt-<time>` and named (never overwritten), and a stale lock left by a
// dead pid is removed while a live one is waited on.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const ARTIFACTS = path.join(ROOT, "scripts", "lib", "artifacts.js");
const artifacts = () => require(ARTIFACTS); // inside each test: not built yet fails each test, not the file

function stateDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster state é "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

test("1. a crash between the temp file and the rename leaves the old file intact", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  artifacts().writeJson(file, { stories: [1] });
  // A child process killed at the rename: the moment a crash would hurt most
  const script = `require(${JSON.stringify(ARTIFACTS)}).writeJson(${JSON.stringify(file)}, { stories: [1, 2] }, { io: { renameSync: () => process.kill(process.pid, "SIGKILL") } });`;
  const run = spawnSync(process.execPath, ["-e", script], { encoding: "utf8", windowsHide: true });
  assert.notEqual(run.status, 0, "the child was killed");
  assert.deepEqual(read(file), { stories: [1] });
  assert.ok(fs.readdirSync(dir).some((name) => name.endsWith(".tmp")), "the half-done write stayed in its temp file");
});

test("1. a write replaces the file whole and leaves no temp file", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "deep", "facts.json");
  artifacts().writeJson(file, { a: 1 });
  artifacts().writeJson(file, { b: 2 });
  assert.deepEqual(read(file), { b: 2 });
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["facts.json"]);
});

test("1. a rename a Windows scanner briefly denies is retried; another error removes the temp file and throws", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  let tries = 0;
  const busy = { renameSync: (from, to) => { tries += 1; if (tries < 3) throw Object.assign(new Error("busy"), { code: "EBUSY" }); fs.renameSync(from, to); } };
  artifacts().writeJson(file, { ok: true }, { io: busy, pause: () => {} });
  assert.equal(tries, 3);
  assert.deepEqual(read(file), { ok: true });
  const broken = { renameSync: () => { throw Object.assign(new Error("disk gone"), { code: "EIO" }); } };
  assert.throws(() => artifacts().writeJson(file, { ok: false }, { io: broken, pause: () => {} }), /disk gone/);
  assert.deepEqual(read(file), { ok: true });
  assert.deepEqual(fs.readdirSync(dir), ["todos.json"]);
});

test("2. a corrupt todos.json is moved aside as .corrupt-<time> and named; nothing is overwritten", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  fs.writeFileSync(file, '{ "stories": [1, ');
  const warnings = [];
  const value = artifacts().readJson(file, { stories: [] }, { warn: (line) => warnings.push(line) });
  assert.deepEqual(value, { stories: [] }, "the caller gets its fallback");
  const aside = fs.readdirSync(dir).filter((name) => /^todos\.json\.corrupt-\d{4}-\d\d-\d\dT[\d-]+Z$/.test(name));
  assert.equal(aside.length, 1, fs.readdirSync(dir).join(", "));
  assert.equal(fs.readFileSync(path.join(dir, aside[0]), "utf8"), '{ "stories": [1, ', "the bytes kept as they were");
  assert.equal(fs.existsSync(file), false);
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes(aside[0]), warnings[0]);
  assert.ok(warnings[0].includes("todos.json"), warnings[0]);
});

test("2. two corrupt files set aside in the same millisecond keep both", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  const at = new Date("2026-11-24T10:00:00.000Z");
  for (const bytes of ["{ one", "{ two"]) {
    fs.writeFileSync(file, bytes);
    artifacts().readJson(file, null, { warn: () => {}, now: () => at });
  }
  const aside = fs.readdirSync(dir).sort();
  assert.equal(aside.length, 2, aside.join(", "));
  assert.deepEqual(aside.map((name) => fs.readFileSync(path.join(dir, name), "utf8")).sort(), ["{ one", "{ two"]);
});

test("2. a missing file is the fallback, quietly; a BOM is read", (t) => {
  const dir = stateDir(t);
  const warnings = [];
  assert.deepEqual(artifacts().readJson(path.join(dir, "none.json"), [], { warn: (line) => warnings.push(line) }), []);
  fs.writeFileSync(path.join(dir, "bom.json"), "\uFEFF{\"a\":1}");
  assert.deepEqual(artifacts().readJson(path.join(dir, "bom.json"), null, { warn: (line) => warnings.push(line) }), { a: 1 });
  assert.deepEqual(warnings, []);
});

// shortcut: phase 3 builds the facts log and the story list; this journey step waits for them (open question in PR)
test.todo("3. .trickster/ deleted: doctor --restore rebuilds the stories from the facts log and the merged PRs (phase 3)");

/** The pid of a process that has ended */
function deadPid() {
  const run = spawnSync(process.execPath, ["-e", "console.log(process.pid)"], { encoding: "utf8", windowsHide: true });
  return Number(run.stdout.trim());
}

test("4. a stale lock from a dead pid is removed and the work runs", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  fs.writeFileSync(`${file}.lock`, JSON.stringify({ pid: deadPid(), at: new Date().toISOString() }));
  const result = artifacts().withLock(file, () => "ran", { timeoutMs: 2000 });
  assert.equal(result, "ran");
  assert.equal(fs.existsSync(`${file}.lock`), false, "released after the work");
});

test("4. a live lock is waited on, then taken", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  const lock = `${file}.lock`;
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  let waits = 0;
  const pause = () => { waits += 1; if (waits === 3) fs.rmSync(lock); }; // the holder finishes after three waits
  assert.equal(artifacts().withLock(file, () => "ran", { timeoutMs: 5000, pause }), "ran");
  assert.equal(waits, 3);
});

test("4. a live lock never released: a timeout naming the holder's pid", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  fs.writeFileSync(`${file}.lock`, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  let ran = false;
  assert.throws(() => artifacts().withLock(file, () => { ran = true; }, { timeoutMs: 200 }), new RegExp(`locked by pid ${process.pid}`));
  assert.equal(ran, false);
  assert.ok(fs.existsSync(`${file}.lock`), "someone else's live lock is never removed");
});

test("4. the lock is released when the work throws", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  assert.throws(() => artifacts().withLock(file, () => { throw new Error("work failed"); }), /work failed/);
  assert.equal(fs.existsSync(`${file}.lock`), false);
});
