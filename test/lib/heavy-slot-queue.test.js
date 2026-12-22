// The shared wait queue's guards (docs/specs/heavy-slot-sharing.md, #1107): the admission lock asks no process start,
// and a wait row without a recent heartbeat holds nothing. Private lock folders, fake machine readings.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sm = require("../helpers/slot-machine");
const starts = require("../../scripts/lib/process-start");

const heavy = () => require("../../scripts/lib/heavy-slot");
const DEAD = 999999999;
async function until(check, what, ms = 20000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) { if (check()) return; await new Promise((resolve) => setTimeout(resolve, 25)); }
  throw new Error(`timed out waiting for ${what}`);
}

/** A free fake machine with one slot; `ask()` asks for it. Cleanup stops the holders and releases until every ask ended. */
function setup(t) {
  const all = [], asked = [];
  t.after(async () => { // before the folder's own cleanup: registered first
    // never throws: a failed case still has live holders, so their rows are dropped until every ask ends
    const end = Date.now() + 20000;
    while (all.some((one) => !one.done) && Date.now() < end) {
      try { for (const name of fs.readdirSync(f.dir)) if (/^heavy-.+\.json$/.test(name)) fs.rmSync(path.join(f.dir, name), { force: true }); } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  const f = sm.locks(t); sm.fakeOs(t, { usable: 20, total: 20, busy: 10 }); f.put();
  t.mock.method(console, "log", () => {});
  const ask = () => {
    const one = { lines: [], slot: null, done: false };
    heavy().acquireHeavy({ mode: "Normal", job: "check", story: 7, heavySlots: 1, root: f.root, onWait: (line) => one.lines.push(line) })
      .then(async (slot) => { one.slot = slot; await slot.release(); one.done = true; });
    all.push(one);
    return one;
  };
  const admission = path.join(f.dir, "heavy-queue.json");
  const stub = (answer) => t.mock.method(starts, "processStart", async (pid) => {
    asked.push({ pid, locked: fs.existsSync(admission) });
    return answer(pid);
  });
  const put = (name, value) => fs.writeFileSync(path.join(f.dir, name), JSON.stringify(value));
  const row = (id, pid, more) => put(`heavy-wait-${id}.json`, { id, pid, at: Date.now() + 3600000, seenAt: Date.now(), ...more });
  return { f, ask, asked, admission, stub, put, row };
}

test("three waiters meeting a held admission lock ask no process start and wait for it", { timeout: 60000 }, async (t) => {
  const s = setup(t);
  const holder = s.f.holder(2); // only its live pid is used
  fs.rmSync(path.join(s.f.dir, "heavy-2.json"));
  s.put("heavy-queue.json", { pid: holder.pid, start: "queue holder", startedAt: new Date().toISOString() });
  s.stub(() => "queue holder");
  let tries = 0;
  const write = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", (file, ...rest) => { if (file === s.admission) tries += 1; return write(file, ...rest); });
  const jobs = [s.ask(), s.ask(), s.ask()];
  await until(() => tries >= 9, "each waiter trying the lock again");
  assert.deepEqual(s.asked, []);
  assert.ok(jobs.every((one) => !one.slot), "nobody passes a held admission lock");
  holder.stop();
  await until(() => jobs.every((one) => one.done), "all three once the lock's holder died");
});

test("holder and waiter starts are asked before the admission lock is taken", { timeout: 60000 }, async (t) => {
  const s = setup(t);
  const holder = s.f.holder(1, { start: "holder" }), waiter = s.f.holder(2);
  fs.rmSync(path.join(s.f.dir, "heavy-2.json"));
  s.row("other", waiter.pid, { start: "waiter" });
  s.stub((pid) => (pid === holder.pid ? "holder" : "waiter"));
  const one = s.ask();
  await until(() => one.lines.length > 0 && s.asked.some((call) => call.pid === waiter.pid), "the wait and both queries");
  assert.deepEqual(s.asked.filter((call) => call.locked), []);
  holder.stop(); waiter.stop();
  await until(() => one.done, "the slot");
});

test("a ghost row (live pid, no start readable, old heartbeat) and dead leftovers hold nothing and are removed", { timeout: 60000 }, async (t) => {
  const s = setup(t);
  const ghost = s.f.holder(2);
  fs.rmSync(path.join(s.f.dir, "heavy-2.json"));
  s.row("ghost", ghost.pid, { start: "1", at: 0, seenAt: Date.now() - 120000 });
  s.row("gone", DEAD);
  s.put("codex-run-gone.json", { pid: DEAD });
  s.stub(() => null);
  const one = s.ask();
  await until(() => one.done || one.lines.length > 0, "the slot or a waiting line");
  assert.deepEqual(one.lines, []);
  assert.deepEqual(fs.readdirSync(s.f.dir).filter((name) => /^(heavy-wait|codex-run)-/.test(name)), []);
});

test("a waiting job refreshes its row's seenAt", { timeout: 60000 }, async (t) => {
  const s = setup(t);
  const holder = s.f.holder(1);
  const one = s.ask();
  const seen = () => {
    const name = fs.readdirSync(s.f.dir).find((file) => file.startsWith("heavy-wait-"));
    try { return JSON.parse(fs.readFileSync(path.join(s.f.dir, name), "utf8")).seenAt; } catch { return undefined; }
  };
  await until(() => one.lines.length > 0 && seen(), "the waiting row's heartbeat");
  const first = seen();
  await until(() => seen() > first, "a newer heartbeat");
  holder.stop();
  await until(() => one.done, "the slot");
});
