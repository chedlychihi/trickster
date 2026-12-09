// #706 (docs/specs/parallel-lanes.md): `trickster check` runs independent lanes side by side.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { check, command, put } = require("../helpers/lanes");
const { lane, project, marks, records, failFast } = require("../helpers/parallel-lanes");
const { pidAlive } = require("../../scripts/lib/parent-watch");

const LIMIT = { timeout: 180000 };
const out = (run) => `${run.stdout}${run.stderr}`;
const starts = (stdout) => [...stdout.matchAll(/^([\w-]+): running /gm)].map((found) => found[1]);
const results = (stdout) => [...stdout.matchAll(/^([\w-]+): (?:green|red|unrun|stopped|skipped)\b/gm)].map((found) => found[1]);
async function until(ok, what) {
  const end = Date.now() + 60000;
  while (!ok()) {
    assert.ok(Date.now() < end, `never happened: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
const pidIn = (p, file) => Number(fs.readFileSync(path.join(p.wt, file), "utf8"));
const hold = (name, pid) => ({ name, command: `${command("hold.js")} ${name} ${pid}`, files: [`${name}/**`] });

test("on: the lanes overlap, each result prints when its lane ends, and each record keeps its own output", LIMIT, (t) => {
  const p = project(t, 3, [lane("A", 3, "C"), lane("B", 3), lane("C", 3, "B")]);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 0, out(run));
  assert.ok(marks(p).includes("B saw 3 running"), `the record shows all three running: ${marks(p)}`);
  assert.deepEqual(starts(run.stdout), ["A", "B", "C"]);
  assert.deepEqual(results(run.stdout), ["B", "C", "A"], "in the order the lanes ended, not the config's");
  assert.ok(run.stdout.indexOf("C: running ") < run.stdout.indexOf("B: green"), "each running line prints at its start");
  const record = records(p);
  for (const name of ["A", "B", "C"]) {
    assert.equal(record[name].status, "green");
    assert.deepEqual(record[name].output.match(/\w says \w+/g), [`${name} says hello`, `${name} says bye`]);
  }
});

test("off: the lanes run one after another in config order", LIMIT, (t) => {
  const p = project(t, false, [lane("A"), lane("B"), lane("C")]);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 0, out(run));
  assert.deepEqual(marks(p), ["start A", "end A", "start B", "end B", "start C", "end C"]);
});

test("a number is the most lanes at once: the next one starts only after one ended", LIMIT, (t) => {
  const p = project(t, 2, [lane("A", 2), lane("B", 2), lane("C")]);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 0, out(run));
  assert.ok(run.stdout.indexOf("C: running ") > run.stdout.search(/^[AB]: green/m), run.stdout);
  assert.ok(!marks(p).some((line) => line.startsWith("late")), `A and B overlapped: ${marks(p)}`);
});

test("an alone lane never overlaps: the others run first, then the alone lanes one at a time", LIMIT, (t) => {
  const alone = { alone: true };
  const p = project(t, 4, [lane("A", 2), lane("B", 0, "-", 0, alone), lane("C", 2), lane("D", 0, "-", 0, alone)]);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 0, out(run));
  const flow = marks(p).filter((line) => /^(start|end) /.test(line));
  assert.deepEqual(flow.slice(0, 2).sort(), ["start A", "start C"], String(flow));
  assert.deepEqual(flow.slice(2, 4).sort(), ["end A", "end C"], String(flow));
  assert.deepEqual(flow.slice(4), ["start B", "end B", "start D", "end D"]);
});

const localCheck = { config: { prGate: { localCheck: `${command("lane.js")} local-check 0 - 0` } } };

test("the local check runs alone, after the other lanes", LIMIT, (t) => {
  const p = project(t, 3, [lane("A", 2), lane("B", 2)], localCheck);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 0, out(run));
  const flow = marks(p).filter((line) => /^(start|end) /.test(line));
  assert.deepEqual(flow.slice(4), ["start local-check", "end local-check"], String(flow));
  assert.ok(!marks(p).some((line) => line.startsWith("late")), String(marks(p)));
});

test("the local check never starts after a red lane", LIMIT, (t) => {
  const p = project(t, 3, [lane("A", 2, "-", 1), lane("B", 2, "A")], localCheck);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 1, out(run));
  assert.equal(records(p)["local-check"].status, "unrun");
  assert.equal(records(p).B.status, "green", out(run));
  assert.ok(!marks(p).includes("start local-check"));
});

test("a red lane stops neither the running lanes nor the waiting ones, and the check is red", LIMIT, (t) => {
  const p = project(t, 2, [lane("A", 2, "-", 1), lane("B", 2, "A"), lane("C")]);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 1, out(run));
  const record = records(p);
  assert.deepEqual(["A", "B", "C"].map((name) => record[name].status), ["red", "green", "green"], out(run));
});

test("stop at the first red (ship): the running lane finishes and no new lane starts", LIMIT, (t) => {
  const p = project(t, 2, [lane("A", 2, "-", 1), lane("B", 2, "A"), lane("C")]);
  const run = failFast(p);
  assert.equal(run.status, 1, out(run));
  const record = records(p);
  assert.deepEqual(["A", "B", "C"].map((name) => record[name].status), ["red", "green", "unrun"], out(run));
  assert.equal(record.C.reason, "an earlier lane is red");
  assert.ok(!marks(p).includes("start C"));
});

test("lanes start longest first, from the last recorded wall time", LIMIT, (t) => {
  const wait = (name, ms) => ({ name, command: `${command("wait.js")} ${ms}`, files: [`${name}/**`] });
  const p = project(t, 2, [wait("A", 0), wait("B", 3000), wait("C", 6000)], { files: { "wait.js": "setTimeout(() => {}, Number(process.argv[2]));" } });
  const first = check(p, ["--all"]);
  assert.equal(first.status, 0, out(first));
  assert.deepEqual(starts(first.stdout), ["A", "B", "C"], "no recorded times yet: config order");
  const second = check(p, ["--all"]);
  assert.equal(second.status, 0, out(second));
  assert.deepEqual(starts(second.stdout), ["C", "B", "A"], second.stdout);
});

test("a stop from the dashboard stops every running lane, starts no other and leaves no child", LIMIT, async (t) => {
  const p = project(t, 2, [hold("A", "lane.pid"), hold("B", "child.pid"), hold("C", "late.pid")]);
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", "--all"], { cwd: p.wt, windowsHide: true });
  let output = "", code = null;
  child.stdout.on("data", (chunk) => { output += chunk; }); child.stderr.on("data", (chunk) => { output += chunk; });
  child.on("close", (status) => { code = status; });
  try {
    await until(() => code !== null || ["start A", "start B"].every((line) => marks(p).includes(line)), "A and B running at once");
    assert.equal(code, null, output);
    const dir = path.join(p.state, "checks");
    const id = fs.readdirSync(dir).find((name) => name.endsWith(".json")).slice(0, -5);
    put(dir, `${id}.stop`, JSON.stringify({ at: new Date().toISOString(), by: "you" }));
    await until(() => code !== null, "the check ending after the stop");
    assert.equal(code, 1, output);
    assert.match(output, /Stopped from the dashboard/);
    const record = records(p);
    assert.deepEqual(["A", "B", "C"].map((name) => record[name].status), ["stopped", "stopped", "stopped"]);
    await until(() => !pidAlive(pidIn(p, "lane.pid")) && !pidAlive(pidIn(p, "child.pid")), "the lane processes gone");
    assert.deepEqual(marks(p).sort(), ["start A", "start B"]);
  } finally { if (code === null) child.kill(); }
});

// B turns the lane cache into a folder once A runs, so saving B's result throws inside the check
const BREAK = `const fs = require("node:fs");
const end = Date.now() + 30000;
(function wait() { if (!fs.existsSync("lane.pid") && Date.now() < end) return setTimeout(wait, 25);
  const cache = "../my project/.git/trickster/lane-cache.json";
  fs.rmSync(cache, { force: true }); fs.mkdirSync(cache, { recursive: true }); })();`;

test("a lane that throws starts nothing new and stops the running ones before the error goes on", LIMIT, async (t) => {
  const breaker = { name: "B", command: command("break.js"), files: ["B/**"] };
  const p = project(t, 2, [hold("A", "lane.pid"), breaker, hold("C", "late.pid")], { files: { "break.js": BREAK } });
  const run = check(p, ["--all"]);
  assert.notEqual(run.status, 0, out(run));
  assert.notEqual(run.status, null, "the check ended by itself");
  assert.match(out(run), /EISDIR|lane-cache/);
  assert.deepEqual(marks(p), ["start A"], "C never started and A was stopped before its end");
  await until(() => !pidAlive(pidIn(p, "lane.pid")), "A's process gone");
});
