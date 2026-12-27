// Journey dashboard-port, failure and recovery (docs/specs/two-projects-on-one-pc-each-get-a-dashbo.md, #1065, Spec values 3, 4, 7):
// a taken, reserved or colliding port goes to the next free one, 20 taken ports refuse with the exact line, an explicit port is never
// probed, another clone's or a foreign program's answer is never stopped, adopted or sent the key. The range is the env knob and a
// preload tripwire fails any listen on 7777-8776; every dashboard and fake server a test starts is stopped by it.
const test = require("node:test");
const assert = require("node:assert/strict");
const { minimalConfig, saveCopy } = require("../helpers/project");
const { freeBase, hold, holdFree, recordOf, until, start, run, env, clone: cloneOf, atCleanup } = require("../helpers/dashboard-port");

const clone = (t, extra = {}) => cloneOf(t, minimalConfig({ project: { name: "shop", owner: "alice" }, ...extra }));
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
  const a = clone(t);
  const base = await holdFree(t, 40);
  const done = run(a, [], { base, span: 1 });
  assert.equal(done.status, 1, done.out);
  assert.match(done.out, NO_FREE);
  assert.equal(recordOf(a), null, "no pid file");
});

test("--port N taken is refused as today and no other port is tried", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const port = await holdFree(t);
  const done = run(a, ["--port", String(port)], { base });
  assert.equal(done.status, 1);
  assert.ok(done.out.includes(`port ${port} is taken by another program`), done.out);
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
  const port = await holdFree(t); // chosen and held in one step: the freed base + 7 could be grabbed in between
  const b = clone(t, { dashboard: { port } });
  const done = run(b, [], { base });
  assert.equal(done.status, 1);
  assert.ok(done.out.includes(`port ${port} is taken by another program`) && recordOf(b) === null, done.out);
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

test("a held block whose first pick is taken is picked again, and nothing of the failed try stays held", async (t) => {
  const taken = await holdFree(t);
  const picks = [taken - 1, await freeBase(3)]; // the first block's second port is held
  const answer = () => "held by this test";
  const got = await holdFree(t, 3, { answer, pick: () => picks.shift() ?? 20000 + Math.floor(Math.random() * 20000) });
  assert.equal(picks.length, 0, "the first pick was taken, so it picked again");
  assert.notEqual(got, taken - 1);
  const text = await fetch(`http://127.0.0.1:${taken - 1}/`).then((res) => res.text(), () => "refused");
  assert.notEqual(text, answer(), "the failed try released its first port");
});

// Spec value 7 / R4: an orphan of this clone (no pid file) on the legacy port (the base under the knob) is found by ensure.decide through the lookup
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const PIN = require("../../package.json").version;

async function orphanOnBase(t, { fromCopy }) {
  const base = await freeBase();
  const a = clone(t, { pin: PIN });
  const copy = saveCopy(a.main);
  const cli = fromCopy ? path.join(copy, "bin", "trickster.js") : path.join(__dirname, "..", "..", "bin", "trickster.js");
  const child = spawn(process.execPath, [cli, "dashboard", "--watcher", "--port", String(base)], { cwd: a.main, env: env({ base }), windowsHide: true, stdio: "ignore" });
  const gone = new Promise((resolve) => child.on("exit", resolve));
  atCleanup(t, async () => { try { child.kill(); } catch { /* gone */ } await gone; });
  const first = await until(() => recordOf(a)?.pid === child.pid && recordOf(a), "the orphan's pid file");
  fs.rmSync(path.join(a.main, ".trickster", "dashboard.json"), { force: true }); // an orphan: no pid file
  return { a, base, child, first, gone };
}

test("an orphan of this clone on the legacy port is kept at the pinned sha", { timeout: 150000 }, async (t) => {
  const { a, base, child, first } = await orphanOnBase(t, { fromCopy: true });
  const done = run(a, ["--ensure"], { base });
  assert.equal(done.status, 0, done.out);
  assert.ok(first.port === base && done.out.includes(`:${base}`), done.out);
  assert.equal(child.exitCode, null, "kept, not stopped");
});

test("an orphan of this clone on the legacy port at another sha is replaced on the derived port", { timeout: 150000 }, async (t) => {
  const { a, base, gone } = await orphanOnBase(t, { fromCopy: false });
  const ensure = start(t, a, ["--ensure"], { base }); // async, so this process reaps the orphan the command stops
  const status = await ensure.exited, out = ensure.output();
  assert.equal(status, 0, out);
  const port = Number(/:(\d+)/.exec(ensure.stdout())?.[1]);
  assert.notEqual(port, base, out);
  await gone;
  assert.equal(recordOf(a)?.port, port);
});

test("--restart that cannot prove the port owner refuses and starts no second dashboard", { timeout: 90000 }, async (t) => {
  const base = await freeBase();
  const a = clone(t);
  const victim = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { windowsHide: true, stdio: "ignore" });
  const victimGone = new Promise((resolve) => victim.on("exit", resolve));
  t.after(async () => { try { victim.kill(); } catch { /* gone */ } await victimGone; });
  const port = await holdFree(t, 1, { answer: () => ({ app: "trickster-dashboard", pid: victim.pid, main: a.main }) });
  fs.mkdirSync(path.join(a.main, ".trickster"), { recursive: true });
  const file = path.join(a.main, ".trickster", "dashboard.json");
  fs.writeFileSync(file, JSON.stringify({ pid: victim.pid, port, url: `http://127.0.0.1:${port}/` })); // a pid file naming a live process that vouches
  const one = start(t, a, ["--restart"], { base }); // async: the fake answers from this very process, which a sync run would block
  const status = await one.exited, out = one.output();
  assert.equal(status, 1, out);
  assert.match(out, /is not stopped: pid \d+ does not own the listening socket/);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).pid, victim.pid, "no second dashboard started: the record is still the fake's");
  assert.equal(victim.exitCode, null, "the other process is still alive");
});
