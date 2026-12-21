// Story #64 step 14 (owner decision 28-11): acquiring a lane lock also removes the other lane-*.json files whose holder
// pid is dead (and unreadable ones older than 1 hour); the locks folder follows TRICKSTER_LOCKS_DIR. HOME/USERPROFILE
// point to the test's temp folder, so no test writes the user's locks folder; every lock taken is released.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project } = require("../helpers/project");

const lib = () => require(path.join(ROOT, "scripts", "lib", "artifacts.js"));

/** A temp project with a private HOME and no TRICKSTER_LOCKS_DIR, restored after the test */
function setup(t) {
  const p = project(t);
  p.home = path.join(p.dir, "home é");
  fs.mkdirSync(p.home);
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, TRICKSTER_LOCKS_DIR: process.env.TRICKSTER_LOCKS_DIR };
  process.env.HOME = p.home; process.env.USERPROFILE = p.home; delete process.env.TRICKSTER_LOCKS_DIR;
  t.after(() => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  return p;
}

/** A pid that has exited: a node child run to its end */
const deadPid = () => spawnSync(process.execPath, ["-e", ""], { windowsHide: true }).pid;

/** A lock file of another project's lane in the current locks folder */
function lockOf(name, holder) {
  const dir = lib().lockFolder();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `lane-aaaaaaaaaaaa-${name}.json`);
  fs.writeFileSync(file, typeof holder === "string" ? holder : JSON.stringify({ worktree: "x", startedAt: new Date().toISOString(), start: "1", ...holder }));
  return file;
}

async function acquire(t, p, name) {
  const lock = await lib().acquireLane(name, { root: p.wt, waitSeconds: 10, onWait: () => {} });
  t.after(() => lock.release());
  return lock;
}

test("acquiring a lane removes another lane's lock whose holder pid is dead", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const dead = lockOf("B", { pid: deadPid() });
  await acquire(t, p, "A");
  assert.equal(fs.existsSync(dead), false, "the dead lane lock is reaped");
});

test("acquiring a lane keeps another lane's lock whose holder pid is alive", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const dead = lockOf("B", { pid: deadPid() });
  const live = lockOf("C", { pid: process.pid });
  await acquire(t, p, "A");
  assert.equal(fs.existsSync(dead), false, "the sweep ran");
  assert.equal(fs.existsSync(live), true, "a live holder's lock stays");
});

test("acquiring a lane removes an unreadable lock older than 1 hour and keeps a fresh one", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const old = lockOf("B", "{ not json");
  const past = new Date(Date.now() - 2 * 3600 * 1000);
  fs.utimesSync(old, past, past);
  const fresh = lockOf("C", "{ still writ");
  await acquire(t, p, "A");
  assert.equal(fs.existsSync(old), false, "an old unreadable lock is reaped");
  assert.equal(fs.existsSync(fresh), true, "a fresh one may be a writer still writing");
});

test("a lock the sweep cannot remove is skipped and the sweep goes on", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const stuck = path.join(lib().lockFolder(), "lane-aaaaaaaaaaaa-B.json");
  fs.mkdirSync(stuck, { recursive: true }); // a folder: unlink fails (EPERM or EISDIR)
  const past = new Date(Date.now() - 2 * 3600 * 1000);
  fs.utimesSync(stuck, past, past);
  const dead = lockOf("C", { pid: deadPid() });
  await acquire(t, p, "A");
  assert.equal(fs.existsSync(dead), false, "the dead lock after the stuck one is reaped");
});

test("two acquirers sweeping the same dead lock both get their lanes", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const dead = lockOf("C", { pid: deadPid() });
  const [a, b] = await Promise.all([acquire(t, p, "A"), acquire(t, p, "B")]);
  assert.ok(a.release && b.release, "both lanes acquired");
  assert.equal(fs.existsSync(dead), false, "the dead lock is reaped");
});

test("the locks folder follows TRICKSTER_LOCKS_DIR", { timeout: 30000 }, async (t) => {
  const p = setup(t);
  const dir = path.join(p.dir, "own locks ü");
  process.env.TRICKSTER_LOCKS_DIR = dir;
  assert.equal(lib().lockFolder(), dir);
  await acquire(t, p, "A");
  assert.deepEqual(fs.readdirSync(dir).filter((name) => /^lane-.*-a\.json$/.test(name)).length, 1, "the lane lock is in TRICKSTER_LOCKS_DIR");
  assert.equal(fs.existsSync(path.join(p.home, ".trickster", "locks")), false, "nothing in HOME's locks folder");
});
