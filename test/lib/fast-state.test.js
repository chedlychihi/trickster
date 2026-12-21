// #843, docs/specs/dashboard-base.md value 1 ("Journey fast-state", lines 1 and 2): the server reads its state once.
// Work is counted (reads of clone.json, parses of the facts and of the check files, PowerShell starts), never seconds.
// An unchanged result must equal a fresh read, and "does it still run" is asked anew on every read.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const childProcess = require("node:child_process");
const { ROOT, copyTree } = require("../helpers/project");
const { big } = require("../helpers/new-state-sample");

const MODULE = path.join(ROOT, "scripts", "lib", "process-start.js");
const { readChecks, isRunning, alive } = require(path.join(ROOT, "scripts", "lib", "check-runs.js"));
const WIN = process.platform === "win32";

/** Runs fn with fs.readFileSync and JSON.parse counted; `reads(re)` and `parses(text)` are the counts of what matched */
function counting(t) {
  const seen = { files: [], parses: [] };
  const read = fs.readFileSync;
  const parse = JSON.parse;
  fs.readFileSync = function patched(file, ...rest) { seen.files.push(String(file)); return read.call(this, file, ...rest); };
  JSON.parse = function patched(text, ...rest) { if (typeof text === "string") seen.parses.push(text); return parse.call(this, text, ...rest); };
  const stop = () => { fs.readFileSync = read; JSON.parse = parse; };
  t.after(stop);
  return {
    stop,
    reads: (re) => seen.files.filter((file) => re.test(file)).length,
    parses: (mark) => seen.parses.filter((text) => text.includes(mark)).length,
    reset: () => { seen.files.length = 0; seen.parses.length = 0; },
  };
}

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é fast "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}

const MARK = '"branch":"fast-state"';
const record = (n, fields = {}) => ({ at: new Date(Date.UTC(2026, 11, 1, 10, n)).toISOString(), branch: "fast-state", lanes: [{ name: "unit", status: "green", seconds: 1 }], ...fields });
/** <dir>/checks with `count` unchanged records (ids 1000-fast, 1001-fast, …) */
function checksIn(t, count = 30) {
  const dir = tempDir(t);
  fs.mkdirSync(path.join(dir, "checks"));
  for (let n = 0; n < count; n++) fs.writeFileSync(path.join(dir, "checks", `${1000 + n}-fast.json`), JSON.stringify(record(n)));
  return dir;
}
const checkFile = (dir, name) => path.join(dir, "checks", `${name}.json`);
const later = (file, seconds) => { const when = new Date(fs.statSync(file).mtimeMs + seconds * 1000); fs.utimesSync(file, when, when); };
const deadline = async (condition, ms = 15000) => {
  const end = Date.now() + ms;
  while (!condition()) { if (Date.now() > end) throw new Error("timed out waiting"); await new Promise((resolve) => setTimeout(resolve, 50)); }
};
function child(t) {
  const one = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", windowsHide: true, cwd: os.tmpdir() });
  t.after(() => { try { one.kill("SIGKILL"); } catch { /* gone */ } });
  return one;
}
const stopped = async (one) => { one.kill("SIGKILL"); await deadline(() => !alive(one.pid)); };
const withoutWritten = (runs) => runs.map(({ written, ...rest }) => rest);

/** 40 stories, the clone's letter set, 400 facts (marked `by: "fast-state"`) on the building ones */
function listOf(t) {
  const where = big(t, { stories: 40, facts: 0 });
  assert.equal(where.store.setClone("a").status, 200);
  const at = Date.now();
  const lines = Array.from({ length: 400 }, (_, n) => JSON.stringify({ ts: new Date(at - (400 - n) * 60000).toISOString(), story: `a-${where.building[n % where.building.length].id}`, kind: n % 2 ? "agent-stopped" : "agent-started", by: "fast-state", data: { role: "builder" } }));
  fs.writeFileSync(where.store.factsFile, `${lines.join("\n")}\n`);
  return where;
}

test("one read of the story list opens clone.json once and parses each fact once", { timeout: 120000 }, (t) => {
  const where = listOf(t);
  const count = counting(t);
  const list = where.store.read();
  count.stop();
  assert.equal(list.items.length, 40);
  assert.equal(count.reads(/clone\.json$/), 1, "clone.json reads per read");
  assert.equal(count.reads(/facts\.jsonl$/), 1, "facts file reads per read");
  assert.equal(count.parses('"by":"fast-state"'), 400, "fact parses per read");
});

test("a fact written between two reads shows in the second, which is as cheap as the first", { timeout: 120000 }, (t) => {
  const where = listOf(t);
  const first = where.store.read().next;
  fs.appendFileSync(where.store.factsFile, `${JSON.stringify({ ts: new Date().toISOString(), story: "a-77", kind: "agent-started", by: "fast-state", data: { role: "builder" } })}\n`);
  const count = counting(t);
  const second = where.store.read().next;
  count.stop();
  assert.equal([first, second].join(" "), "41 78", "a fact naming story 77 lifts the next id");
  assert.equal(count.reads(/clone\.json$/), 1);
  assert.equal(count.parses('"by":"fast-state"'), 401);
});

test("a second read of unchanged check files parses none and equals a fresh read", { timeout: 60000 }, (t) => {
  const dir = checksIn(t);
  const first = readChecks(dir);
  assert.equal(first.length, 30);
  const count = counting(t);
  const second = readChecks(dir);
  count.stop();
  assert.equal(count.parses(MARK), 0, "unchanged check files parsed again");
  assert.deepEqual(second, first);
  const copy = tempDir(t);
  copyTree(path.join(dir, "checks"), path.join(copy, "checks"));
  assert.deepEqual(withoutWritten(second), withoutWritten(readChecks(copy)), "equal to a read with nothing kept");
});

test("a check file rewritten with the same size is read again, and only that one", { timeout: 60000 }, (t) => {
  const dir = checksIn(t);
  readChecks(dir);
  const file = checkFile(dir, "1007-fast");
  const before = fs.statSync(file).size;
  fs.writeFileSync(file, JSON.stringify(record(7, { lanes: [{ name: "unit", status: "green", seconds: 2 }] })));
  later(file, 5);
  assert.equal(fs.statSync(file).size, before, "the fixture keeps the size");
  const count = counting(t);
  const runs = readChecks(dir);
  count.stop();
  assert.equal(runs.find((run) => run.id === "1007-fast").seconds, 2, "the new content shows");
  assert.equal(runs.find((run) => run.id === "1008-fast").seconds, 1);
  assert.equal(count.parses(MARK), 1, "only the rewritten file parsed");
});

test("a half-written check file is left out, the others stay unparsed, and the finished file shows", { timeout: 60000 }, (t) => {
  const dir = checksIn(t);
  readChecks(dir);
  const half = checkFile(dir, "2000-half");
  fs.writeFileSync(half, JSON.stringify(record(50, { branch: "half" })).slice(0, 40));
  const count = counting(t);
  const during = readChecks(dir);
  assert.equal(count.parses(MARK), 0, "the unchanged files stay unparsed beside a half-written one");
  count.stop();
  assert.equal(during.length, 30);
  assert.equal(during.some((run) => run.id === "2000-half"), false);
  fs.writeFileSync(checkFile(dir, "2001-half"), JSON.stringify(record(51, { branch: "half" })));
  assert.equal(readChecks(dir).some((run) => run.id === "2001-half"), true);
});

test("a check whose process has ended never shows as running, though its file is unchanged", { timeout: 60000 }, async (t) => {
  const dir = tempDir(t);
  fs.mkdirSync(path.join(dir, "checks"));
  const one = child(t);
  fs.writeFileSync(checkFile(dir, "3000-fast"), JSON.stringify(record(0, { pid: one.pid, lanes: [{ name: "unit", status: "running", seconds: 0 }] })));
  const alone = readChecks(dir).find((run) => run.id === "3000-fast");
  assert.equal(isRunning(alone), true, "alive: running");
  await stopped(one);
  const count = counting(t);
  const again = readChecks(dir).find((run) => run.id === "3000-fast");
  count.stop();
  assert.equal(count.parses(MARK), 0, "the unchanged file is not parsed again");
  assert.equal(isRunning(again), false, "ended: not running, asked anew");
});

test("a process number's kept start time is dropped when the process ends, so a program reusing it is not mistaken", { timeout: 60000, skip: !["win32", "linux"].includes(process.platform) && "start times are read on Windows and Linux only" }, async (t) => {
  const { startedAtSync } = require(MODULE);
  const one = child(t);
  assert.ok(Number.isFinite(startedAtSync(one.pid)), "alive: the start time is read");
  await stopped(one);
  assert.equal(startedAtSync(one.pid), null, "the start time of an ended process is not served from the kept one");
});

test("the start time of a process still alive is not asked again, a second look starts no PowerShell", { timeout: 90000, skip: !WIN && "PowerShell starts only on Windows" }, async (t) => {
  const real = childProcess.execFileSync;
  const clock = Date.now;
  const seen = { starts: 0 };
  childProcess.execFileSync = function counted(file, ...rest) { if (/powershell/i.test(String(file))) seen.starts += 1; return real.call(this, file, ...rest); };
  delete require.cache[MODULE];
  t.after(() => { childProcess.execFileSync = real; Date.now = clock; delete require.cache[MODULE]; });
  const { startedAtSync } = require(MODULE);
  const one = child(t);
  const first = startedAtSync(one.pid);
  assert.equal(typeof first, "number");
  assert.equal(seen.starts, 1);
  Date.now = () => clock() + 61000; // the old 60 s keep has run out; the process still lives
  assert.equal(startedAtSync(one.pid), first);
  assert.equal(seen.starts, 1, "PowerShell starts for a second look at a live process");
});
