// Story #714 part 1 (docs/specs/slots-follow-machine.md, "Rules part 1"): `machine(root)`'s verdict, count, shared
// sample and refusals, with injected `read` and a 0 ms wait; one test runs the real 2000 ms timer. Choices of these
// tests (spec silent): see the header of test/helpers/slot-machine.js. Nothing here reads the machine's real load.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { fixture } = require("../helpers/lanes");
const sm = require("../helpers/slot-machine");

const T = { timeout: 30000 };
const FREE = { usable: 20, total: 20, busy: 10 };
const run = (f, state, over = {}) => require(path.join(ROOT, "scripts", "lib", "machine.js")).machine(f.root, { read: sm.readOf(state), wait: 0, heavySlots: 3, ...over });
const setup = (t, state) => ({ f: sm.locks(t), state: { ...FREE, ...state } });

for (const [name, state, free] of [
  ["exactly half the CPUs (10 of 20) is free", { usable: 10 }, true],
  ["49% busy is free", { busy: 49 }, true],
  ["9 of 20 CPUs is under load", { usable: 9 }, false],
  ["exactly 50% busy is under load", { busy: 50 }, false]]) {
  test(`verdict: ${name}`, T, async (t) => {
    const { f, state: s } = setup(t, state);
    const got = await run(f, s);
    assert.equal(got.free, free);
    assert.equal(got.count, free ? 3 : 1, "free gives the ceiling, load gives 1");
  });
}

for (const [name, read] of [
  ["an empty CPU list", () => ({ usable: 20, cpus: [] })],
  ["a zero delta (equal readings)", () => ({ usable: 20, cpus: Array.from({ length: 20 }, () => ({ times: { user: 5, nice: 0, sys: 5, idle: 5, irq: 0 } })) })],
  ["a throwing read", () => { throw new Error("no cpus"); }]]) {
  test(`an unreadable machine (${name}) is under load, 1 slot, never a throw`, T, async (t) => {
    const f = sm.locks(t);
    const got = await run(f, FREE, { read });
    assert.equal(got.free, false);
    assert.equal(got.count, 1);
    assert.equal(got.line, "machine under load: CPU reading failed, 1 slot");
  });
}

test("unknown busy (a live holder and no readable sample) is under load and takes no sample", T, async (t) => {
  const { f, state } = setup(t);
  f.holder(1);
  const got = await run(f, state);
  assert.equal(got.free, false);
  assert.equal(got.busy, null);
  assert.equal(f.text(), null, "no sample while a holder lives");
});

test("busy formula: user, nice and sys over all four, irq left out, rounded", T, async (t) => {
  const { f, state } = setup(t);
  const step = (user, nice, sys, idle, irq) => () => ({ user, nice, sys, idle, irq });
  assert.equal((await run(f, state, { read: sm.readOf(state, step(10, 10, 10, 70, 500)) })).busy, 30);
  fs.rmSync(f.file, { force: true });
  assert.equal((await run(f, state, { read: sm.readOf(state, step(2, 0, 0, 1, 0)) })).busy, 67);
});

test("os.loadavg is never called", T, async (t) => {
  const { f, state } = setup(t);
  const spy = t.mock.method(os, "loadavg", () => { throw new Error("loadavg used"); });
  await run(f, state);
  assert.equal(spy.mock.callCount(), 0);
});

test("a holder-free sample is written as raw numbers only: at, usable, total, busy, holders 0", T, async (t) => {
  const { f, state } = setup(t);
  await run(f, state);
  const row = f.sample();
  assert.deepEqual(Object.keys(row).sort(), ["at", "busy", "holders", "total", "usable"]);
  assert.deepEqual({ ...row, at: 0 }, { at: 0, usable: 20, total: 20, busy: 10, holders: 0 });
  assert.ok(Number.isInteger(row.at) && row.at <= Date.now());
});

test("a sample under 5 s old with no holder is reused", T, async (t) => {
  const { f, state } = setup(t, { busy: 90 });
  f.put({ at: Date.now() - 1000, busy: 33 }); const before = f.text();
  const got = await run(f, state);
  assert.equal(got.busy, 33);
  assert.equal(f.text(), before);
});

test("a 6 s old sample with no holder is sampled again and overwritten", T, async (t) => {
  const { f, state } = setup(t, { busy: 20 });
  f.put({ at: Date.now() - 6000, busy: 33 });
  const got = await run(f, state);
  assert.equal(got.busy, 20);
  assert.equal(f.sample().busy, 20);
});

test("with a live holder the last holder-free sample is reused whatever its age, never re-sampled", T, async (t) => {
  const { f, state } = setup(t, { busy: 90 });
  f.put({ at: Date.now() - 3600000, busy: 12 }); const before = f.text(); f.holder(1);
  const got = await run(f, state);
  assert.equal(got.busy, 12);
  assert.equal(got.free, true);
  assert.equal(f.text(), before);
});

for (const [name, over] of [["a broken file", "{ broken"], ["busy 140", { busy: 140 }], ["busy -1", { busy: -1 }], ["a non-integer busy", { busy: 10.5 }],
  ["usable over total", { usable: 30, total: 20 }], ["usable 0", { usable: 0 }], ["a future at", { at: Date.now() + 3600000 }], ["a text at", { at: "now" }]]) {
  test(`machine.json with ${name} is ignored, sampled again and overwritten`, T, async (t) => {
    const { f, state } = setup(t, { busy: 20 });
    if (typeof over === "string") fs.writeFileSync(f.file, over); else f.put({ at: Date.now() - 6000, ...over });
    const got = await run(f, state);
    assert.equal(got.busy, 20);
    assert.ok(got.count >= 1 && got.count <= 3);
    assert.deepEqual({ ...f.sample(), at: 0 }, { at: 0, usable: 20, total: 20, busy: 20, holders: 0 });
  });
}

test("a forged machine.json (count 99, free true) never lifts the count above the ceiling or reads a verdict", T, async (t) => {
  const { f, state } = setup(t, { usable: 2 });
  f.put({ at: Date.now() - 1000, count: 99, free: true, ceiling: 99, usable: 20 });
  const got = await run(f, state);
  assert.equal(got.count, 1, "its own live usable count says load");
  const open = setup(t);
  open.f.put({ at: Date.now() - 1000, busy: 0, count: 99, slots: 99 });
  assert.equal((await run(open.f, open.state)).count, 3);
});

test("a stale slot file (live pid, another start) is not a live holder: the machine is sampled", T, async (t) => {
  const { f, state } = setup(t);
  f.holder(1, { start: "1" });
  const got = await run(f, state);
  assert.equal(got.busy, 10);
  assert.equal(got.free, true);
});

test("the ceiling comes from the main checkout's config, the passed heavySlots only when it cannot be read", { timeout: 120000 }, async (t) => {
  const p = fixture(t, { heavySlots: 5 }), f = sm.locks(t), state = { ...FREE };
  const { machine } = require(path.join(ROOT, "scripts", "lib", "machine.js"));
  const own = path.join(p.wt, "trickster.config.json");
  fs.writeFileSync(own, JSON.stringify({ ...JSON.parse(fs.readFileSync(own, "utf8")), heavySlots: 2 }));
  assert.equal((await machine(p.wt, { read: sm.readOf(state), wait: 0, heavySlots: 2 })).count, 5);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), "{ broken");
  fs.rmSync(f.file, { force: true });
  assert.equal((await machine(p.wt, { read: sm.readOf(state), wait: 0, heavySlots: 2 })).count, 2);
});

test("the real 2000 ms timer: two real os.cpus() reads, an integer busy, the sample written (Node facts of the CI)", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t);
  assert.equal(typeof os.availableParallelism(), "number");
  for (const key of ["user", "nice", "sys", "idle", "irq"]) assert.equal(typeof os.cpus()[0].times[key], "number", key);
  const saved = process.env.TRICKSTER_SAMPLE_MS; delete process.env.TRICKSTER_SAMPLE_MS;
  t.after(() => { if (saved !== undefined) process.env.TRICKSTER_SAMPLE_MS = saved; });
  const began = Date.now();
  const got = await require(path.join(ROOT, "scripts", "lib", "machine.js")).machine(f.root, { heavySlots: 2 });
  assert.ok(Date.now() - began >= 1900, "waited about 2 s between the two reads");
  assert.ok(Number.isInteger(got.busy) && got.busy >= 0 && got.busy <= 100, JSON.stringify(got));
  assert.equal(f.sample().busy, got.busy);
});
