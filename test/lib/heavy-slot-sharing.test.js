// Journey heavy-slot-sharing (#1107): a running Codex job holds no heavy slot and a
// project runs one at a time; a session with heavy 1 (a clone with all its worktrees) limits only itself; one queue across
// clones whose wait line gives place, length, holder and minutes. Fake codex, fake machine readings, private lock folders.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, HOME, templateSet, minimalConfig } = require("../helpers/project");
const lanes = require("../helpers/lanes");
const codex = require("../helpers/codex");
const sm = require("../helpers/slot-machine");

const BIN = path.join(ROOT, "bin", "trickster.js");
const WAIT = /waiting for a heavy/i;
const heavy = () => require(path.join(ROOT, "scripts", "lib", "heavy-slot.js"));
const repos = templateSet();
test.after(() => { try { repos.check(); } finally { repos.dispose(); } });

const pause = () => new Promise((resolve) => setTimeout(resolve, 25));
async function until(check, what, ms = 60000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) { if (await check()) return; await pause(); }
  throw new Error(`timed out waiting for ${what}`);
}

/** `node <trickster> <args>` with its output kept; stopped in cleanup */
function start(t, cwd, args, env) {
  const child = spawn(process.execPath, [BIN, ...args], { cwd, env, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const job = { child, output: "", ended: false, code: null };
  child.stdout.on("data", (data) => { job.output += data; }); child.stderr.on("data", (data) => { job.output += data; });
  child.on("close", (code) => { job.ended = true; job.code = code; });
  return job;
}

/** In-process heavy jobs. `ask(repo, more)` asks for a slot; `.lines` are its waiting lines, `.got` turns true.
 * Cleanup releases every slot until every ask has ended, so no waiter is left polling. */
function jobs(t) {
  const all = [];
  t.mock.method(console, "log", () => {}); // the decision lines
  t.after(async () => {
    const deadline = Date.now() + 30000;
    while (all.some((one) => !one.done) && Date.now() < deadline) {
      for (const one of all) if (one.slot && !one.done) await one.release();
      await pause();
    }
  });
  return (root, more = {}) => {
    const one = { lines: [], got: false, done: false, slot: null };
    one.release = async () => { if (one.slot && !one.done) { one.done = true; await one.slot.release(); } };
    heavy().acquireHeavy({ job: "ship-check", story: 7, heavySlots: 2, root, onWait: (line) => one.lines.push(line), ...more })
      .then((slot) => { one.slot = slot; one.got = true; }, (error) => { one.done = true; one.error = error; });
    all.push(one);
    return one;
  };
}
const got = (one, what) => until(() => one.got, what, 20000);
async function waits(one, what) {
  await until(() => one.lines.length > 0 || one.got, `${what}: the waiting line`, 20000);
  assert.equal(one.got, false, `${what}: it waits`);
}
/** `busy`: this clone's profile has heavy 1, so its session takes one slot */
function repo(t, busy, extra) {
  const p = repos.copy(t, { config: minimalConfig({ ...extra, ...(busy ? { work: { profiles: { normal: { heavy: 1 } } } } : {}) }) });
  p.clone = path.join(p.main, ".git", "trickster"); // a ship's `clone`
  return p;
}

test("a busy session takes a second slot beside another session's job, never beside its own", { timeout: 90000 }, async (t) => {
  const f = sm.locks(t); const machine = sm.fakeOs(t, { usable: 20, total: 20, busy: 10 }); f.put();
  const ask = jobs(t);
  const A = repo(t, true), B = repo(t, true), C = repo(t, false);
  const other = ask(B.main); await got(other, "B's job");
  const mine = ask(A.main); await got(mine, "A takes a second slot beside B's job");
  await mine.release();
  await other.release();

  const first = ask(A.main); await got(first, "A's job");
  const second = ask(A.wt, { clone: A.clone, branch: "feature/x" }); // same session, from a worktree; queued first
  await waits(second, "A's second job (a slot is free, but its session holds one)");
  const later = ask(B.main); await got(later, "B's later job passes A's waiter by");
  assert.equal(second.got, false);

  const third = ask(C.main);
  await waits(third, "both of 2 slots held");
  await later.release();
  await got(third, "a job of a session that is not busy, beside the busy one");
  await third.release();
  await first.release();
  await got(second, "A's second job once its first ended");
  await second.release();

  machine.usable = 2; // under load: one job in total
  const only = ask(B.main); await got(only, "the one job under load");
  const next = ask(A.main);
  await waits(next, "under load another session waits");
  await only.release();
  await got(next, "the slot once it is free");
});

test("two jobs of one busy session asking at once: one starts, one waits", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 20, total: 20, busy: 10 }); f.put();
  const ask = jobs(t);
  const A = repo(t, true, { heavySlots: 3 });
  f.holder(1); // another session's job (an old row, without a session)
  const a = ask(A.main), b = ask(A.wt);
  await until(() => (a.got || b.got) && (a.lines.length > 0 || b.lines.length > 0), "one winner and one waiting line", 20000);
  assert.equal(Number(a.got) + Number(b.got), 1);
});

test("one queue across clones and projects: the wait line gives place, length, holder and minutes", { timeout: 180000 }, async (t) => {
  const p = lanes.fixture(t, { work: { profiles: { normal: { heavy: 1 } } } }); lanes.seed(p);
  const f = sm.locks(t); sm.fakeOs(t, { usable: 2, total: 20, busy: 10 });
  const ask = jobs(t);
  lanes.put(p.wt, "A/input.txt", "two");
  const A = repo(t, true), B = repo(t, true);
  const holder = f.holder(1, { job: "check", story: 1092, startedAt: new Date(Date.now() - 12 * 60000 - 2000).toISOString() });
  const line = (place) => `waiting for a heavy-job slot: ${place}, held by check #1092 for 12 min`;

  const x = ask(A.main); await waits(x, "A's job");
  assert.equal(x.lines[0], line("1st of 1"));
  const env = { ...sm.freeEnv(), FAKE_CPUS: "2/20" };
  delete env.TRICKSTER_HEAVY_HELD;
  const y = start(t, p.wt, ["check"], env);
  await until(() => WAIT.test(y.output) || y.ended, "the check's waiting line");
  assert.ok(y.output.split(/\r?\n/).includes(line("2nd of 2")), y.output);
  const z = ask(B.main); await waits(z, "B's job");
  assert.equal(z.lines[0], line("3rd of 3"));

  holder.stop();
  await got(x, "the oldest request first");
  assert.equal(z.got, false);
  assert.equal(lanes.count(p, "A"), 0, "the check still waits");
  await x.release();
  await until(() => y.ended, "the check once it is its turn");
  assert.equal(y.code, 0, y.output);
  await got(z, "the last request");
  assert.equal(lanes.count(p, "A"), 1, "the check ran before the later request");
});

test("inside one clone ship rank reorders only that clone's own places", { timeout: 90000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 2, total: 20, busy: 10 });
  const ask = jobs(t);
  const A = repo(t, true), B = repo(t, true);
  const holder = f.holder(1);
  const order = [];
  const all = [];
  const ship = (rank) => ({ clone: A.clone, branch: `feature/rank${rank}`, rank });
  // the place at each request: rank1 takes its own clone's first place, never the other clone's
  for (const [name, p, more, place] of [["rank2", A, ship(2), "1st of 1"], ["other", B, {}, "2nd of 2"], ["rank1", A, ship(1), "1st of 3"]]) {
    const one = ask(p.main, more);
    await waits(one, name);
    assert.match(one.lines[0], new RegExp(`^waiting for a heavy-job slot: ${place}, held by `), name);
    all.push(until(() => one.got, `${name}'s slot`, 60000).then(async () => { order.push(name); await one.release(); }));
  }
  holder.stop();
  await Promise.all(all);
  assert.deepEqual(order, ["rank1", "other", "rank2"]);
});

test("a dead waiter's row and an unreadable wait file are skipped, never first", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 2, total: 20, busy: 10 });
  const ask = jobs(t);
  const A = repo(t, true);
  fs.mkdirSync(A.clone, { recursive: true }); // the store's folder, as a ship has it
  fs.writeFileSync(path.join(f.dir, "heavy-wait-dead.json"), JSON.stringify({ id: "dead", pid: 999999999, clone: fs.realpathSync.native(A.clone), branch: "feature/dead", story: 1, rank: 1, at: 0 }));
  fs.writeFileSync(path.join(f.dir, "heavy-wait-bad.json"), "{ not json");
  const one = ask(A.main, { clone: A.clone, branch: "feature/x", rank: 2 });
  await until(() => one.got || one.lines.length > 0, "the slot or a waiting line", 20000);
  assert.deepEqual(one.lines, [], "nothing is ahead of it");
  assert.equal(one.got, true);
});

test("a Codex run holds no heavy slot, one runs per project, and its collect still takes a slot", { timeout: 180000 }, async (t) => {
  const share = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é codex share "));
  const saved = process.env.TRICKSTER_LOCKS_DIR;
  // the job's environment is scrubbed: only HOME reaches it, so the whole test uses the private home's lock folder
  const locks = path.join(HOME, ".trickster", "locks");
  process.env.TRICKSTER_LOCKS_DIR = locks;
  const at = (name) => path.join(share, name);
  const flag = (name) => fs.writeFileSync(at(name), "");
  t.after(async () => { // first, while the folders still exist: every fake codex ends on its go file
    for (const name of ["go-1", "go-2"]) flag(name);
    await until(() => [1, 2].every((n) => !fs.existsSync(at(`started-${n}`)) || fs.existsSync(at(`ended-${n}`))), "the fake codex runs to end", 20000).catch(() => {});
    if (saved === undefined) delete process.env.TRICKSTER_LOCKS_DIR; else process.env.TRICKSTER_LOCKS_DIR = saved;
    sm.rm(share);
  });
  const p = codex.fixture(t);
  p.store.change((list) => require(path.join(ROOT, "scripts", "story", "stories")).addStory(list, { title: "Second", kind: "chore" }));
  require(path.join(ROOT, "scripts", "story", "cards")).saveCard(p.store.dir, 2, codex.CARD);
  p.git("update-ref", "refs/remotes/origin/main", "HEAD"); // story 2 has no branch yet: its job starts from the base
  // the fake codex: records its marker, on `check` runs `trickster check` in its clone, ends (red) on its story's go file
  fs.writeFileSync(path.join(p.bin, "codex"), `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process');
const at = (name) => path.join(${JSON.stringify(share)}, name);
const id = /story-[^-]+-(\\d+)-/.exec(process.cwd())[1];
fs.writeFileSync(at('started-' + id), process.env.TRICKSTER_HEAVY_HELD || '');
let inner = null, deadline = Date.now() + 120000;
process.stdin.resume();
const poll = setInterval(() => {
  if (id === '1' && !inner && fs.existsSync(at('check'))) {
    inner = spawn(process.execPath, [${JSON.stringify(BIN)}, 'check'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const keep = (data) => fs.appendFileSync(at('inner.log'), data);
    inner.stdout.on('data', keep); inner.stderr.on('data', keep);
    inner.on('close', () => fs.writeFileSync(at('inner.done'), ''));
  }
  if (!fs.existsSync(at('go-' + id)) && Date.now() < deadline && fs.existsSync(${JSON.stringify(share)})) return;
  clearInterval(poll);
  if (inner) inner.kill();
  fs.writeFileSync(at('ended-' + id), '');
  process.exit(7);
}, 50);
`);
  const env = sm.freeEnv(p.env);
  delete env.TRICKSTER_HEAVY_HELD;
  const slots = () => (fs.existsSync(locks) ? fs.readdirSync(locks).filter((name) => /^heavy-\d+\.json$/.test(name)) : []);

  // a crashed runner's record whose pid Windows gave to another process: it refuses no run
  const reused = sm.holder(t, share, 1);
  fs.mkdirSync(path.join(p.store.dir, "codex"), { recursive: true });
  fs.writeFileSync(path.join(p.store.dir, "codex", "9.json"), JSON.stringify({ id: 9, state: "running", runnerPid: reused.pid, runnerStart: "1" }));
  const one = start(t, p.main, ["codex", "run", "1"], env);
  await until(() => fs.existsSync(at("started-1")) || one.ended, "the first Codex job");
  assert.ok(fs.existsSync(at("started-1")), one.output);
  assert.deepEqual(slots(), [], "a running Codex job holds no heavy slot");

  const holders = [1, 2].map((n) => sm.holder(t, locks, n));
  flag("check");
  const inner = () => (fs.existsSync(at("inner.log")) ? fs.readFileSync(at("inner.log"), "utf8") : "");
  await until(() => fs.existsSync(at("inner.done")) || WAIT.test(inner()) || one.ended, "the check inside the job");
  assert.doesNotMatch(inner(), WAIT, "a check inside the job takes no slot, even with every slot held");
  assert.ok(fs.existsSync(at("inner.done")), inner());
  for (const holder of holders) holder.stop();

  let two = start(t, p.main, ["codex", "run", "2"], env);
  await until(() => two.ended || fs.existsSync(at("started-2")) || /codex/i.test(two.output), "the second run's answer");
  assert.equal(fs.existsSync(at("started-2")), false, `one Codex run per project at a time: ${two.output}`);

  one.child.kill(); // the first runner dies: it blocks nothing
  await until(() => one.ended, "the killed runner");
  flag("go-1");
  await until(() => two.ended || fs.existsSync(at("started-2")), "the second job, waiting or refused");
  if (!fs.existsSync(at("started-2"))) two = start(t, p.main, ["codex", "run", "2"], env); // refused: asked again
  await until(() => fs.existsSync(at("started-2")) || two.ended, "the second Codex job");
  assert.ok(fs.existsSync(at("started-2")), two.output);
  flag("go-2");
  await until(() => two.ended, "the second run's end");

  [1, 2].forEach((n) => sm.holder(t, locks, n));
  const collect = start(t, p.main, ["codex", "collect", "2", "--yes"], env);
  await until(() => WAIT.test(collect.output) || collect.ended, "collect's waiting line");
  assert.match(collect.output, WAIT, "collect runs tests here: it takes a slot");
});
