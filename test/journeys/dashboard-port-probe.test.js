// Journey dashboard-port, failure and recovery (docs/specs/two-projects-on-one-pc-each-get-a-dashbo.md, #1065, Spec values 3, 4, 7):
// a taken, reserved or colliding port goes to the next free one, 20 taken ports refuse with the exact line, an explicit port is never
// probed, another clone's or a foreign program's answer is never stopped, adopted or sent the key. The range is the env knob and a
// preload tripwire fails any listen on 7777-8776; every dashboard and fake server a test starts is stopped by it.
const test = require("node:test");
const assert = require("node:assert/strict");
const { project, minimalConfig } = require("../helpers/project");
const { freeBase, hold, recordOf, until, start, run } = require("../helpers/dashboard-port");

const clone = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, ...extra }) });
const NO_FREE = /trickster dashboard: no free port in \d+-\d+ \(20 tried\): --port <N> or dashboard\.port in trickster\.config\.json/;

/** The port a clone starts on in this range, learned by one start and stop */
async function learn(t, p, range) {
  const one = start(t, p, [], range);
  const port = await one.up();
  await one.stop();
  return port;
}

test("a foreign server on the derived port makes the clone start on a free port, and the line names it", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const derived = await learn(t, a, { base });
  await hold(t, [derived]);
  const again = start(t, a, [], { base });
  const port = await again.up();
  assert.notEqual(port, derived);
  assert.ok(port > derived - 1000 && port <= base + 1020, `${port} is near the range`);
  await until(() => again.output().includes(`:${port}`), "the start line");
  assert.ok(!again.output().includes(`:${derived}`), again.output());
});

test("a listen error EACCES on the derived port (a reserved range) goes to the next port", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const derived = await learn(t, a, { base });
  const again = start(t, a, [], { base, eacces: derived });
  assert.notEqual(await again.up(), derived);
});

test("span 1 makes every clone collide: the second probes on to another port and both run", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const [a, b] = [clone(t), clone(t)];
  const first = start(t, a, [], { base, span: 1 });
  const portA = await first.up();
  const second = start(t, b, [], { base, span: 1 });
  const portB = await second.up();
  assert.equal(portA, base, "the one port of the range");
  assert.ok(portB !== portA && portB > base && portB < base + 20, `second on ${portB}`);
  assert.equal(recordOf(a).port, portA, "the first was not stopped");
});

test("20 taken ports refuse with the exact line and exit 1, starting nothing", { timeout: 90000 }, async (t) => {
  const base = await freeBase(40);
  const a = clone(t);
  await hold(t, Array.from({ length: 40 }, (_, at) => base + at));
  const done = run(a, [], { base, span: 1 });
  assert.equal(done.status, 1, done.out);
  assert.match(done.out, NO_FREE);
  assert.equal(recordOf(a), null, "no pid file");
});

test("--port N taken is refused as today and no other port is tried", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  await hold(t, [base + 5]);
  const done = run(a, ["--port", String(base + 5)], { base });
  assert.equal(done.status, 1);
  assert.ok(done.out.includes(`port ${base + 5} is taken by another program`), done.out);
  assert.equal(recordOf(a), null, "nothing started on another port");
});

test("--ensure with --port is refused and starts nothing", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const done = run(a, ["--ensure", "--port", String(base + 5)], { base });
  assert.notEqual(done.status, 0);
  assert.ok(done.out.includes("--port goes with a start, not --ensure"), done.out);
  assert.equal(recordOf(a), null);
});

test("a dashboard.port in the config is honoured and never probed: taken, it refuses with that port", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t, { dashboard: { port: base + 7 } });
  const free = start(t, a, [], { base });
  assert.equal(await free.up(), base + 7);
  await free.stop();
  await hold(t, [base + 7]);
  const done = run(a, [], { base });
  assert.equal(done.status, 1);
  assert.ok(done.out.includes(`port ${base + 7} is taken by another program`) && recordOf(a)?.port !== base + 8, done.out);
});

test("another clone's dashboard on the derived port is never stopped or adopted, and this clone starts on another port", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const [a, b] = [clone(t), clone(t)];
  const theirs = start(t, b, [], { base });
  const taken = await theirs.up();
  const mine = start(t, a, [], { base: taken, span: 1 }); // a derives exactly the port b holds
  const port = await mine.up();
  assert.notEqual(port, taken);
  assert.ok(!mine.output().includes("already running"), mine.output());
  assert.equal(recordOf(b).pid, theirs.child.pid, "b's record is untouched");
  assert.equal(theirs.child.exitCode, null, "b's dashboard still runs");
});

test("a foreign program answering /api/ping on a probed port is skipped and never sent the key", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const derived = await learn(t, a, { base }); // the key file exists now
  const seen = await hold(t, [derived], { answer: () => ({ app: "trickster-dashboard", pid: process.pid, main: a.main, proof: "0".repeat(64) }) });
  const again = start(t, a, [], { base });
  assert.notEqual(await again.up(), derived);
  assert.ok(!again.output().includes("already running"), again.output());
  assert.ok(seen.every((one) => one.token === undefined), `a request carried the key: ${JSON.stringify(seen)}`);
  assert.ok(seen.every((one) => one.url.startsWith("/api/ping")), "only GET /api/ping was sent");
});
