// #1153 (docs/specs/two-ships-at-once-do-not-share-one-test-.md): lanes with one `lockGroup` share one lock, so a second
// ship waits. In-process runLane in two worktrees; the fake db lane holds until the test releases it, the others end at
// once; HOME points to a temp folder so no test touches the real lock folder. Short lockWaitSeconds: no long waits.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { ROOT, PIN, gitIn } = require("../helpers/project");
const { fixture, seed, put, command } = require("../helpers/lanes");
const { deadPid } = require("../helpers/merge-gate");
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const ENV = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, TRICKSTER_LOCKS_DIR: process.env.TRICKSTER_LOCKS_DIR };
// the flag folder (started-<name>, release) lies outside the project, so a late release still finds it in cleanup
const GATE = (name, dir) => `const fs = require("node:fs"), path = require("node:path"); const dir = ${JSON.stringify(dir)};
fs.writeFileSync(path.join(dir, "started-${name}"), "x"); const end = Date.now() + 60000;
(function poll() { if (fs.existsSync(path.join(dir, "release")) || Date.now() > end) return; setTimeout(poll, 50); })();`;
const QUICK = (name) => `require("node:fs").appendFileSync(".trickster-count-${name}", "run\\n");`;

async function until(check, what, ms = 20000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)); }
  throw new Error(`timed out waiting for ${what}`);
}

/** A project with two worktrees (wt, wt2), a private HOME (shared when `home` is given) and lane scripts gate-<n>.js (hold) and quick-<n>.js (end) */
function setup(t, home) {
  const p = fixture(t);
  const flags = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "flags é "));
  p.flags = flags;
  for (const name of ["db", "unit"]) put(p.wt, `gate-${name}.js`, GATE(name, p.flags));
  for (const name of ["db", "unit", "lint"]) put(p.wt, `quick-${name}.js`, QUICK(name));
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "lane scripts");
  p.wt2 = path.join(p.dir, "wt two");
  p.git("worktree", "add", "-q", "-b", "feature/y", p.wt2, "feature/x");
  p.home = home || path.join(p.dir, "home é");
  fs.mkdirSync(p.home, { recursive: true });
  Object.assign(process.env, { HOME: p.home, USERPROFILE: p.home });
  delete process.env.TRICKSTER_LOCKS_DIR;
  t.after(() => { for (const [key, value] of Object.entries(ENV)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  p.release = () => { if (fs.existsSync(p.flags)) fs.writeFileSync(path.join(p.flags, "release"), "x"); };
  t.after(p.release); // a lane still holding never outlives its test
  t.after(() => fs.rmSync(flags, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })); // retries cover a lane still ending
  seed(p, ["db", "unit", "lint"].flatMap((name) => [command(`gate-${name}.js`), command(`quick-${name}.js`)]));
  p.lane = (name, file, extra = {}) => ({ name, command: command(file), ...extra });
  p.run = (root, lane, options = {}) => lib("lanes", "runner.js").runLane(root, lane, { trust: p.trust, ...options });
  p.locks = () => { const dir = path.join(p.home, ".trickster", "locks"); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => /^lane-.*\.json$/.test(name)) : []; };
  p.ran = (root, name) => fs.existsSync(path.join(root, `.trickster-count-${name}`));
  p.started = (name) => fs.existsSync(path.join(p.flags, `started-${name}`));
  return p;
}

/** A holding db lane in wt, started and holding its lock */
async function holder(p, extra = {}) {
  const run = p.run(p.wt, p.lane("db", "gate-db.js", extra));
  await until(() => p.started("db"), "the holder's lane to start");
  return { run }; // wrapped: an async function returning the promise would wait for the lane to end
}

/** A lane run not awaited: { lines (waiting lines), state.done, result } */
function waiter(p, root, lane, options = {}) {
  const w = { lines: [], state: { done: false } };
  w.result = p.run(root, lane, { onWait: (line) => w.lines.push(line), ...options }).then((value) => { w.state.done = true; return value; });
  w.settled = () => until(() => w.lines.length || w.state.done, "a waiting line or the lane's end");
  return w;
}

const names = (p) => p.locks().map((name) => name.replace(/^lane-[0-9a-f]+-/, ""));

// ---------- red today: the feature is missing

test("1. two lanes of group testdb: the second ship's unit waits for db, names the group, the holder lane and worktree, then runs", { timeout: 60000 }, async (t) => {
  const p = setup(t);
  const first = await holder(p, { lockGroup: "testdb" });
  const w = waiter(p, p.wt2, p.lane("unit", "quick-unit.js", { lockGroup: "testdb", lockWaitSeconds: 30 }));
  await w.settled();
  assert.equal(w.lines.length, 1, "unit waits: one waiting line");
  assert.match(w.lines[0], new RegExp(`^waiting for testdb \\(lane db, held by [^\\n]*wt one, pid ${process.pid}, since \\S+\\)$`));
  assert.equal(p.ran(p.wt2, "unit"), false, "unit did not run beside db");
  assert.deepEqual(names(p), ["testdb.json"], "one shared lock file");
  p.release();
  assert.equal((await first.run).status, "green");
  assert.equal((await w.result).status, "green");
  assert.equal(p.ran(p.wt2, "unit"), true, "unit ran after db ended");
  assert.deepEqual(p.locks(), [], "no lock left");
});

test("2. a wait past lockWaitSeconds is red `lock timeout` naming the holder lane and worktree", { timeout: 60000 }, async (t) => {
  const p = setup(t);
  const first = await holder(p, { lockGroup: "testdb" });
  const second = await p.run(p.wt2, p.lane("unit", "quick-unit.js", { lockGroup: "testdb", lockWaitSeconds: 1 }));
  assert.equal(second.status, "red");
  assert.equal(second.reason, "lock timeout");
  assert.match(second.output, /lane db, held by [^\n]*wt one/);
  assert.equal(p.ran(p.wt2, "unit"), false);
  p.release();
  await first.run;
});

test("3. lanes of one group wait each their own lockWaitSeconds", { timeout: 60000 }, async (t) => {
  const p = setup(t);
  const first = await holder(p, { lockGroup: "testdb" });
  const short = waiter(p, p.wt2, p.lane("unit", "quick-unit.js", { lockGroup: "testdb", lockWaitSeconds: 1 }));
  const long = waiter(p, p.wt2, p.lane("lint", "quick-lint.js", { lockGroup: "testdb", lockWaitSeconds: 30 }));
  const one = await short.result;
  assert.equal(one.status, "red", "the short wait ends red");
  assert.equal(one.reason, "lock timeout");
  assert.equal(long.state.done, false, "the long wait is still waiting");
  assert.equal(p.ran(p.wt2, "lint"), false);
  p.release();
  await first.run;
  assert.equal((await long.result).status, "green");
});

test("4. one ship, two lanes of one group side by side: the second waits for the first", { timeout: 60000 }, async (t) => {
  const p = setup(t);
  const first = await holder(p, { lockGroup: "testdb" });
  const w = waiter(p, p.wt, p.lane("unit", "quick-unit.js", { lockGroup: "testdb", lockWaitSeconds: 30 }));
  await w.settled();
  assert.equal(w.lines.length, 1, "the same runner's second lane waits");
  assert.equal(p.ran(p.wt, "unit"), false);
  p.release();
  await first.run;
  assert.equal((await w.result).status, "green");
});

test("5. a group named like another lane shares that lane's lock", { timeout: 60000 }, async (t) => {
  const p = setup(t);
  const first = await holder(p); // lane db, no group: lock name db
  const w = waiter(p, p.wt2, p.lane("unit", "quick-unit.js", { lockGroup: "db", lockWaitSeconds: 30 }));
  await w.settled();
  assert.equal(w.lines.length, 1, "unit waits for lane db");
  assert.match(w.lines[0], /^waiting for db \(lane db, held by /);
  p.release();
  await first.run;
  assert.equal((await w.result).status, "green");
});

test("6. group names differing only in case are one lock file, named in lower case", { timeout: 60000 }, async (t) => {
  const p = setup(t);
  const first = await holder(p, { lockGroup: "TestDB" });
  assert.deepEqual(names(p), ["testdb.json"], "lower-cased file name");
  const w = waiter(p, p.wt2, p.lane("unit", "quick-unit.js", { lockGroup: "testdb", lockWaitSeconds: 30 }));
  await w.settled();
  assert.equal(w.lines.length, 1, "TestDB and testdb are one lock");
  p.release();
  await first.run;
  assert.equal((await w.result).status, "green");
});

const errorsOf = (lanes) => lib("lib", "config.js").validateConfig({ version: 1, trickster: PIN, lanes }).map(String).join("\n");
const LANE = { name: "unit", command: "npm test", files: ["src/**"] };

test("7. config: lockGroup is accepted as a lane word", { timeout: 10000 }, () => {
  assert.equal(errorsOf([{ ...LANE, lockGroup: "testdb" }, { ...LANE, name: "db", lockGroup: "TestDB" }]), "");
});

test("8. config: a lockGroup that is no lane name is refused naming the key", { timeout: 10000 }, () => {
  for (const bad of ["bad name", "__proto__", "../x"]) assert.match(errorsOf([{ ...LANE, lockGroup: bad }]), /lanes\[0\]\.lockGroup[^\n]*must be a word/, String(bad));
  for (const bad of ["", 5]) assert.match(errorsOf([{ ...LANE, lockGroup: bad }]), /lanes\[0\]\.lockGroup: must be a non-empty string/, String(bad)); // the type check comes first, as for `name`
});

test("9. a lock taken without a lane (an older runner) prints `lane unknown` in the wait line", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const { acquireLane } = lib("lib", "artifacts.js");
  const mine = await acquireLane("db", { root: p.wt, onWait: () => {} });
  t.after(() => mine.release());
  const lines = [];
  await assert.rejects(acquireLane("db", { root: p.wt2, waitSeconds: 1, onWait: (line) => lines.push(line) }), /timed out/);
  assert.match(lines[0], /^waiting for db \(lane unknown, held by /);
});

// ---------- guards: pass today, kept

test("guard: no lockGroup, lanes db and unit hold at once, each its own lock", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const runs = [p.run(p.wt, p.lane("db", "gate-db.js")), p.run(p.wt2, p.lane("unit", "gate-unit.js"))];
  await until(() => p.started("db") && p.started("unit"), "both lanes to run at once");
  assert.equal(p.locks().length, 2);
  p.release();
  assert.deepEqual((await Promise.all(runs)).map((one) => one.status), ["green", "green"]);
});

test("guard: lock false takes no lock and ignores the group", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const runs = [p.run(p.wt, p.lane("db", "gate-db.js", { lock: false, lockGroup: "testdb" })), p.run(p.wt2, p.lane("unit", "gate-unit.js", { lock: false, lockGroup: "testdb" }))];
  await until(() => p.started("db") && p.started("unit"), "both lanes to run at once");
  assert.deepEqual(p.locks(), []);
  p.release();
  assert.deepEqual((await Promise.all(runs)).map((one) => one.status), ["green", "green"]);
});

test("guard: a lock of a dead holder is taken over and removed", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const key = createHash("sha256").update(fs.realpathSync.native(p.main)).digest("hex").slice(0, 12);
  const file = path.join(p.home, ".trickster", "locks", `lane-${key}-unit.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ pid: deadPid(), worktree: p.wt2, startedAt: new Date().toISOString(), start: "gone" }));
  const w = waiter(p, p.wt, p.lane("unit", "quick-unit.js", { lockWaitSeconds: 30 }));
  assert.equal((await w.result).status, "green");
  assert.deepEqual(p.locks(), [], "the dead lock is gone");
});

test("guard: another main checkout has its own lock key and does not wait", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const q = setup(t, p.home);
  const first = await holder(p, { lockGroup: "testdb" });
  const w = waiter(q, q.wt, q.lane("unit", "quick-unit.js", { lockGroup: "testdb", lockWaitSeconds: 30 }));
  assert.equal((await w.result).status, "green");
  assert.deepEqual(w.lines, [], "no waiting line");
  p.release();
  await first.run;
});

test("guard: after a wait, reuse may return the other ship's green and the lane does not run", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const first = await holder(p);
  const w = waiter(p, p.wt2, p.lane("db", "quick-db.js", { lockWaitSeconds: 30 }), { reuse: async () => ({ status: "green" }) });
  await w.settled();
  assert.equal(w.lines.length, 1, "the same lane waits");
  p.release();
  await first.run;
  assert.equal((await w.result).status, "green");
  assert.equal(p.ran(p.wt2, "db"), false, "reused, not run");
});
