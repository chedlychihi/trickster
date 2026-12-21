// Journey dashboard-port, first and daily use (docs/specs/two-projects-on-one-pc-each-get-a-dashbo.md, #1065, Spec values 1, 2, 5, 6):
// two clones get two ports, a restart keeps the port, --ensure keeps it, --address prints the live URL and nothing else.
// Real CLI runs in temp clones; the range is the env knob (TRICKSTER_DASHBOARD_PORT_BASE/_SPAN), a preload tripwire fails any
// listen on 7777-8776; every dashboard a test starts is stopped by it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig, saveCopy } = require("../helpers/project");
const { freeBase, hold, recordOf, until, start, run, stopEnsured } = require("../helpers/dashboard-port");

const PIN = require("../../package.json").version; // the dashboard names the pinned copy it runs from by `pin` (self-update.js reads the normalised config)
const clone = (t) => project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, pin: PIN }) });
const inRange = (port, base) => Number.isInteger(port) && port >= base && port < base + 1000 + 20;
const NONE = "trickster dashboard: no dashboard of this clone is running";

test("two clones each start on their own port in the range, and each line names its own port", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const [a, b] = [clone(t), clone(t)];
  const first = start(t, a, [], { base }), second = start(t, b, [], { base });
  const [portA, portB] = [await first.up(), await second.up()];
  assert.ok(inRange(portA, base) && inRange(portB, base), `ports ${portA} and ${portB} are in the range from ${base}`);
  assert.notEqual(portA, portB);
  await until(() => first.output().includes(`:${portA}`) && second.output().includes(`:${portB}`), "each start line");
  assert.ok(!first.output().includes(`:${portB}`) && !second.output().includes(`:${portA}`), "a line names only its own port");
  assert.match(recordOf(a).url, new RegExp(`^http://127\\.0\\.0\\.1:${portA}/?$`), "the pid file keeps port and url");
});

test("a clone that stopped gets the same port again on its next start", { timeout: 60000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const before = start(t, a, [], { base });
  const port = await before.up();
  await before.stop();
  const again = start(t, a, [], { base });
  assert.equal(await again.up(), port);
});

test("--ensure starts one dashboard per clone, a second --ensure keeps it, and the other clone's one is not touched", { timeout: 150000 }, async (t) => {
  const base = await freeBase();
  const [a, b] = [clone(t), clone(t)];
  for (const one of [a, b]) { saveCopy(one.main); stopEnsured(t, one); }
  const lineA = run(a, ["--ensure"], { base }), lineB = run(b, ["--ensure"], { base });
  const portOf = (done) => Number(/Dashboard: http:\/\/127\.0\.0\.1:(\d+)/.exec(done.out)?.[1]);
  assert.ok(inRange(portOf(lineA), base) && inRange(portOf(lineB), base), `${lineA.out} | ${lineB.out}`);
  assert.notEqual(portOf(lineA), portOf(lineB));
  const pids = [recordOf(a)?.pid, recordOf(b)?.pid];
  assert.equal(recordOf(a).port, portOf(lineA), "the line names the real port");
  const again = run(a, ["--ensure"], { base });
  assert.equal(portOf(again), portOf(lineA), again.out);
  assert.deepEqual([recordOf(a).pid, recordOf(b).pid], pids, "nothing was restarted");
});

test("--address prints the URL of this clone's running dashboard and nothing else", { timeout: 120000 }, async (t) => {
  const base = await freeBase();
  const [a, b] = [clone(t), clone(t)];
  const mine = start(t, a, [], { base }), other = start(t, b, [], { base });
  const [port, portB] = [await mine.up(), await other.up()];
  const done = run(a, ["--address"], { base });
  assert.equal(done.status, 0, done.out);
  assert.equal(done.stdout, `http://127.0.0.1:${port}/\n`, done.out); // stdout alone: off Windows stderr carries the platform note
  assert.notEqual(portB, port);
});

test("--address with no dashboard running prints the none line and exits 1", { timeout: 60000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const done = run(a, ["--address"], { base });
  assert.equal(done.status, 1);
  assert.equal(done.stdout.trim(), NONE, done.out);
  const running = start(t, a, [], { base });
  await running.up();
  await running.stop();
  assert.equal(run(a, ["--address"], { base }).stdout.trim(), NONE, "after it stopped");
});

test("--address never trusts a pid file that names a dead pid or a foreign answer", { timeout: 60000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const port = base + 3;
  await hold(t, [port], { answer: () => ({ app: "trickster-dashboard", pid: process.pid, main: a.main }) });
  fs.mkdirSync(path.join(a.main, ".trickster"), { recursive: true });
  for (const pid of [2147483646, process.pid]) { // a pid no process holds, then this very test (alive, but not the answering dashboard)
    fs.writeFileSync(path.join(a.main, ".trickster", "dashboard.json"), JSON.stringify({ pid, port, url: `http://127.0.0.1:${port}/` }));
    const one = start(t, a, ["--address"], { base }); // async: the fake answers from this very process, which a sync run would block
    const status = await one.exited;
    assert.deepEqual([status, one.stdout().trim()], [1, NONE], `pid ${pid}: ${one.output()}`);
  }
});
