// Story #86: a CPU affinity cap (fewer than half the machine's CPUs usable) is named at the check's start and in a
// lane's timeout reason; an uncapped machine prints what it printed before. The counts are injected, never the
// machine's own.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const lib = () => require(path.join(ROOT, "scripts", "lib", "cpu.js")); // inside each test: a missing module fails its tests only
const CAPPED = { usable: 2, total: 20 };
const FREE = { usable: 20, total: 20 };
const CAUSE = /affinity|booster|game/i; // #714: no printed text names a cause of load

test("a capped machine gets the start warning naming the counts and no cause", { timeout: 5000 }, () => {
  const { cpuCap, capWarning } = lib();
  const cap = cpuCap(CAPPED);
  assert.equal(cap.capped, true);
  assert.ok(capWarning(cap).includes("2 of 20 CPUs usable"), capWarning(cap));
  assert.doesNotMatch(capWarning(cap), CAUSE);
});

test("a capped machine's lane timeout reason names the machine load, no cause", { timeout: 5000 }, () => {
  const { cpuCap, capReason } = lib();
  assert.equal(capReason("timeout", cpuCap(CAPPED)), "timeout (machine under load)");
});

test("doctor's cap line keeps the counts and names no cause", { timeout: 5000 }, () => {
  const { cpuCap, capLine } = lib();
  for (const platform of ["win32", "linux"]) {
    assert.ok(capLine(cpuCap(CAPPED), platform).includes("2 of 20 CPUs usable"));
    assert.doesNotMatch(capLine(cpuCap(CAPPED), platform), CAUSE);
  }
});

test("a capped machine keeps every other reason as it is", { timeout: 5000 }, () => {
  const { cpuCap, capReason } = lib();
  assert.equal(capReason("lock timeout", cpuCap(CAPPED)), "lock timeout");
  assert.equal(capReason(undefined, cpuCap(CAPPED)), undefined);
});

test("an uncapped machine gets neither the warning nor a changed reason", { timeout: 5000 }, () => {
  const { cpuCap, capWarning, capReason } = lib();
  const cap = cpuCap(FREE);
  assert.equal(cap.capped, false);
  assert.equal(capWarning(cap), "");
  assert.equal(capReason("timeout", cap), "timeout");
});

test("exactly half the CPUs usable is not a cap", { timeout: 5000 }, () => {
  const { cpuCap, capWarning } = lib();
  assert.equal(capWarning(cpuCap({ usable: 10, total: 20 })), "");
});

// Story #223: a capped check or ship starts its lane children on every CPU except 0-1 (Windows only); doctor names the
// cap. The mask math is pure; the cap is faked by a preload and the affinity call by TRICKSTER_AFFINITY (both
// test/helpers/fake-cpu.js), so the machine's own affinity is never set.
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const FAKE = path.join(ROOT, "test", "helpers", "fake-cpu.js");

test("a capped Windows process gets the lane mask of every CPU except 0-1", { timeout: 5000 }, () => {
  const { cpuCap, laneMask } = lib();
  assert.equal(laneMask(cpuCap(CAPPED), "win32"), 0xFFFFC);
  assert.equal(laneMask(cpuCap({ usable: 1, total: 8 }), "win32"), 0xFC);
});

test("an uncapped process or another platform gets no lane mask", { timeout: 5000 }, () => {
  const { cpuCap, laneMask } = lib();
  assert.equal(laneMask(cpuCap(FREE), "win32"), null);
  assert.equal(laneMask(cpuCap({ usable: 10, total: 20 }), "win32"), null, "exactly half is not a cap");
  assert.equal(laneMask(cpuCap(CAPPED), "linux"), null);
  assert.equal(laneMask(cpuCap(CAPPED), "darwin"), null);
});

/** The CLI with the fake cap ("<usable>/<total>") and the fake affinity call; returns its result and the calls made */
function cappedRun(t, cwd, args, cpus, spawnOptions = {}) {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster cpu é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const log = path.join(dir, "affinity.jsonl");
  // NODE_OPTIONS reads a backslash inside quotes as an escape: the preload's path uses forward slashes
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${FAKE.replace(/\\/g, "/")}"`.trim(), FAKE_CPUS: cpus,
    TRICKSTER_AFFINITY: FAKE, FAKE_AFFINITY_LOG: log, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"),
    FAKE_GH_FILE: path.join(path.dirname(log), "gh.json") };
  fs.writeFileSync(env.FAKE_GH_FILE, "[]");
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, env, encoding: "utf8",
    shell: false, windowsHide: true, timeout: 120000, ...spawnOptions });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
  return { run, calls };
}

function laneRun(t, cpus) {
  const { fixture, seed } = require("../helpers/lanes");
  const p = fixture(t);
  seed(p);
  const { run, calls } = cappedRun(t, p.wt, ["check", "--lane", "A"], cpus);
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  return calls;
}

test("a capped check starts its lane on the widened mask (Windows) and sets nothing elsewhere", { timeout: 180000 }, (t) => {
  const calls = laneRun(t, "2/20");
  if (process.platform !== "win32") return assert.deepEqual(calls, []);
  assert.equal(calls.length, 1, JSON.stringify(calls));
  assert.equal(calls[0].mask, 0xFFFFC);
  assert.ok(Number.isInteger(calls[0].pid) && calls[0].pid > 0 && calls[0].pid !== process.pid, `a child's pid: ${calls[0].pid}`);
});

test("an uncapped check sets no affinity on its lanes", { timeout: 180000 }, (t) => {
  assert.deepEqual(laneRun(t, "20/20"), []);
});

test("doctor names a capped machine with its counts, no cause, and prints nothing when uncapped", { timeout: 60000 }, (t) => {
  const { project, minimalConfig } = require("../helpers/project");
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  const capped = cappedRun(t, p.main, ["doctor"], "2/20").run;
  assert.match(capped.stdout, /2 of 20 CPUs usable/, capped.stdout + capped.stderr);
  assert.doesNotMatch(capped.stdout, CAUSE);
  const free = cappedRun(t, p.main, ["doctor"], "20/20").run;
  assert.ok(free.stdout.includes("trickster "), free.stdout + free.stderr);
  assert.doesNotMatch(free.stdout, /\d+ of \d+ CPUs usable/);
});

test("a failing affinity call is one warning line and never throws", { timeout: 30000 }, async (t) => {
  const { setAffinity } = lib();
  const written = [];
  t.mock.method(process.stderr, "write", (text) => { written.push(String(text)); return true; });
  await setAffinity(4242, 0xFFFFC, { ...process.env, TRICKSTER_AFFINITY: path.join(ROOT, "test", "helpers", "no such setter.js") });
  t.mock.restoreAll();
  assert.equal(written.length, 1, written.join(""));
  assert.match(written[0], /^warning: could not widen lane 4242's CPUs .*; it runs on as it is\n$/);
});
