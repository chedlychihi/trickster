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
const { stageOf } = require("../../scripts/story/stages"); // derived since #438 Fix 7
const ARTIFACTS = path.join(ROOT, "scripts", "lib", "artifacts.js");
const artifacts = () => require("../../scripts/lib/artifacts.js");
const REQ = "req" + "uire"; // the children below load it by path; a literal here would be an edge // inside each test: not built yet fails each test, not the file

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
  const script = `${REQ}(${JSON.stringify(ARTIFACTS)}).writeJson(${JSON.stringify(file)}, { stories: [1, 2] }, { io: { renameSync: () => process.kill(process.pid, "SIGKILL") } });`;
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

// 3. doctor --restore (built in phase 3 with the facts log it reads; ruling 24-11): GitHub faked through TRICKSTER_GH
const { project } = require("../helpers/project");
const CLI = path.join(ROOT, "bin", "trickster.js");
const ghEnv = (dir, prs) => {
  const file = path.join(dir, "prs.json");
  fs.writeFileSync(file, JSON.stringify(prs));
  return { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: file };
};
const trickster = (cwd, args, env) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, env });
const mergedPr = (number, title, branch) => ({ number, state: "MERGED", title, headRefName: branch, baseRefName: "main", mergedAt: new Date().toISOString(), mergeCommit: { oid: "f".repeat(40) } });

test("#1492 D: 3. the story list deleted: doctor --restore rebuilds the stories from the facts log and the merged PRs", (t) => {
  const p = project(t);
  const env = ghEnv(p.dir, [mergedPr(4, "a-2: Fix the login", "fix/a-2-fix-the-login"), mergedPr(5, "b-9: Their docs", "docs/b-9-their-docs")]);
  const run = (...args) => { const done = trickster(p.wt, args, env); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("story", "clone", "a");
  run("story", "add", "Add the cart page", "--details", "with totals");
  run("story", "add", "Fix the login");
  run("story", "fact", "1", "agent-started", "--force", "test setup: no tool wrote it", "--data", '{"role":"builder","branch":"feature/a-1-add-the-cart-page"}');
  const file = path.join(p.main, ".trickster", "stories.json");
  fs.rmSync(file);
  assert.match(run("doctor", "--restore"), /Restored 2 stories \(1 merged on GitHub\), 1 from the other clone/);
  const list = read(file);
  assert.deepEqual(list.items.map((item) => [item.id, item.title, stageOf(item)]), [[1, "Add the cart page", "todo"], [2, "Fix the login", "done"]]);
  assert.equal(list.items[0].details, "with totals");
  assert.equal(list.next, 3);
  assert.deepEqual(list.foreign || [], []); // #1492: no copy of another clone's story
  const again = trickster(p.wt, ["doctor", "--restore"], env);
  assert.equal(again.status, 1, "a list with stories is never written over");
  assert.match(again.stderr, /already holds 2 stories/);
});

test("3. .trickster/ deleted: doctor --restore needs the clone's letter, then rebuilds the merged stories from GitHub", (t) => {
  const p = project(t);
  const env = ghEnv(p.dir, [mergedPr(4, "a-2: Fix the login", "fix/a-2-fix-the-login"), mergedPr(6, "Untagged change", "chore/cleanup")]);
  const refused = trickster(p.wt, ["doctor", "--restore"], env);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /--clone <letter>/);
  const done = trickster(p.wt, ["doctor", "--restore", "--clone", "a"], env);
  assert.equal(done.status, 0, done.stderr);
  const list = read(path.join(p.main, ".trickster", "stories.json"));
  assert.deepEqual(list.items.map((item) => [item.id, item.title, stageOf(item), item.link.pr]), [[2, "Fix the login", "done", 4]]);
  assert.equal(list.next, 3, "a new story never reuses a merged one's id");
  assert.equal(read(path.join(p.main, ".trickster", "clone.json")).cloneId, "a");
});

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

test("4. a lock file Windows is still deleting (EPERM / EACCES / EBUSY on create) is waited on, never thrown", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "stories.json");
  let tries = 0;
  const pending = { writeFileSync: (...args) => { tries += 1; if (tries <= 3) throw Object.assign(new Error("operation not permitted"), { code: ["EPERM", "EACCES", "EBUSY"][tries - 1] }); return fs.writeFileSync(...args); } };
  assert.equal(artifacts().withLock(file, () => "ran", { timeoutMs: 2000, pause: () => {}, io: pending }), "ran");
  assert.equal(tries, 4);
  const never = { writeFileSync: () => { throw Object.assign(new Error("operation not permitted"), { code: "EPERM" }); } };
  assert.throws(() => artifacts().withLock(file, () => "ran", { timeoutMs: 100, pause: () => {}, io: never }), /locked|EPERM/);
});

test("4. six processes taking one lock 150 times each: every one exits 0, no update lost", async (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "stories.json");
  const script = `const a = ${REQ}(${JSON.stringify(ARTIFACTS)}); for (let i = 0; i < 150; i++) a.withLock(${JSON.stringify(file)}, () => { const n = a.readJson(${JSON.stringify(file)}, { n: 0 }).n; a.writeJson(${JSON.stringify(file)}, { n: n + 1 }); }, { timeoutMs: 60000 });`;
  const { spawn } = require("node:child_process");
  const runs = Array.from({ length: 6 }, () => new Promise((resolve) => {
    const child = spawn(process.execPath, ["-e", script], { windowsHide: true });
    t.after(() => child.kill());
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (code) => resolve({ code, stderr }));
  }));
  const done = await Promise.all(runs);
  assert.deepEqual(done.map((one) => one.code), [0, 0, 0, 0, 0, 0], done.map((one) => one.stderr).join("\n"));
  assert.equal(read(file).n, 900);
});

test("4. the lock is released when the work throws", (t) => {
  const dir = stateDir(t);
  const file = path.join(dir, "todos.json");
  assert.throws(() => artifacts().withLock(file, () => { throw new Error("work failed"); }), /work failed/);
  assert.equal(fs.existsSync(`${file}.lock`), false);
});
