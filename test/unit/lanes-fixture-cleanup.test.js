// early: reads every lane fixture
// #288: the lane fixture's cleanup (helpers/lanes.js) killed the pids named in lane.pid and child.pid after every lane
// test. By then those processes had exited and Windows can give their pids to new processes (#274 saw it under
// load), so the kill hit another test's process: a concurrent update journey's
// `git ls-remote` died with exit 1 and no message ("cannot read <source>: exit 1"). Node's kill on Windows is
// TerminateProcess(pid, 1): exit 1, no stderr, the exact failure.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { fixture } = require("../helpers/lanes");

/** A process this test owns that answers over IPC: what got a lane's dead pid back from Windows */
function bystander(t) {
  const child = spawn(process.execPath, ["-e", "process.on('message', () => process.send('here'))"], {
    stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true,
  });
  child.on("error", () => {});
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); });
  return child;
}

const ANSWER_BOUND_MS = 20000; // the bound on a reply, never a wait: an answer or an exit ends it at once
/** "answered" while it runs, "killed" once it has exited; bounded, never a fixed wait */
function answers(child) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve("killed");
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve("no answer in 20 s"), ANSWER_BOUND_MS);
    child.once("exit", () => { clearTimeout(timer); resolve("killed"); });
    child.once("message", () => { clearTimeout(timer); resolve("answered"); });
    try { child.send("ping"); } catch { /* exited: the exit event answers */ }
  });
}

test("the lane fixture's cleanup leaves alone a process its lane did not start (a dead lane's pid reused, #288)", { timeout: 90000 }, async (t) => {
  const other = bystander(t);
  await new Promise((resolve) => other.once("spawn", resolve));
  await t.test("a lane test whose lane has exited and whose pid Windows gave to another process", (lane) => {
    const p = fixture(lane);
    fs.writeFileSync(path.join(p.wt, "lane.pid"), String(other.pid));
  }); // the subtest's end runs the fixture's cleanup
  assert.equal(await answers(other), "answered", `the fixture's cleanup killed pid ${other.pid}, a process its lane never started`);
});

test("the lane fixture's cleanup still stops a lane process its failed test left running in the worktree", { timeout: 90000 }, async (t) => {
  let left;
  await t.test("a lane test that ends with its lane still running", async (lane) => {
    const p = fixture(lane);
    left = spawn(process.execPath, ["-e", "process.on('message', () => process.send('here'))"], {
      cwd: p.wt, stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true,
    });
    left.on("error", () => {});
    t.after(() => { if (left.exitCode === null && left.signalCode === null) left.kill(); });
    await new Promise((resolve) => left.once("spawn", resolve));
    fs.writeFileSync(path.join(p.wt, "lane.pid"), String(left.pid));
  }); // the subtest's end runs the fixture's cleanup
  assert.equal(await answers(left), "killed", `the lane process ${left.pid} still runs after the fixture's cleanup`);
});

// #1065: a dashboard --ensure left running has no handle in the test, so the helper that makes the clone owns its stop
test("the dashboard journeys' clone stops what still runs in it before its folder goes", { timeout: 200000 }, async (t) => {
  const { clone } = require("../helpers/dashboard-port");
  let left;
  await t.test("a journey that ends with a process its clone never recorded still running", async (journey) => {
    const p = clone(journey);
    left = spawn(process.execPath, ["-e", "process.on('message', () => process.send('here'))"], { cwd: p.main, stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true });
    left.on("error", () => {});
    t.after(() => { if (left.exitCode === null && left.signalCode === null) left.kill(); });
    await new Promise((resolve) => left.once("spawn", resolve));
  });
  assert.equal(await answers(left), "killed", `process ${left.pid} still runs after the clone's cleanup`);
});

test("a file that uses the dashboard journeys' helper makes its clones with that helper only", () => {
  const direct = testSources().filter(([file, text]) => /require\("\.\.\/helpers\/dashboard-port"\)/.test(text) && /\bproject\(\w/.test(text)).map(([file]) => file);
  assert.deepEqual(direct, [], "project() registers the folder's removal first, so a later stop finds nothing: use clone(t) from helpers/dashboard-port");
});

/** Every test file under test/ (helpers too), as [relative path, text] */
function testSources(dir = path.join(__dirname, "..")) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return testSources(file);
    return entry.name.endsWith(".js") ? [[path.relative(path.join(__dirname, ".."), file), fs.readFileSync(file, "utf8")]] : [];
  });
}

// t.after hooks run in the order they were registered: a killIfOurs cleanup registered after project(), fixture() or
// shipping() finds the folder already removed and stops nothing (killIfOurs sweeps only an existing root).
test("every killIfOurs cleanup is registered before the call that registers its folder's removal", () => {
  const late = [];
  for (const [file, text] of testSources()) {
    // one block per top-level test or function; its first line (a helper's own header, e.g. fixture(t, …)) is skipped
    for (const block of text.split(/^(?=test\(|(?:async )?function )/m)) {
      const body = block.slice(block.indexOf("\n") + 1);
      const kill = body.search(/killIfOurs\(/);
      if (kill < 0) continue;
      const before = body.slice(0, kill).match(/\b\w+\(t[,)]/);
      if (before) late.push(`${file}: ${before[0]} comes before killIfOurs in ${block.split("\n")[0].trimEnd().slice(0, 80)}`);
    }
  }
  assert.deepEqual(late, []);
});

test("the scans above read more than their own folder", () => {
  const seen = new Set(testSources().filter(([file]) => file.endsWith(".test.js")).map(([file]) => file.split(path.sep)[0]));
  assert.ok(seen.size >= 2, `test files of one folder only: ${[...seen]}`);
});
