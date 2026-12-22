// Journey light-upkeep (docs/specs/keep-light.md, values 8 and 9): broken update backups go by themselves, and nothing
// else does. The daily run is driven by `trickster story watch --once` (GitHub faked) and by `trickster cleanup`.
// Every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, DEV_CHANNEL, minimalConfig, projectTemplate } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const template = projectTemplate();
test.after(() => { template.check(); template.dispose(); });

const BROKEN = "2026-01-02T00-00-00-000Z-v0.1.1", NEWEST = "2026-01-03T00-00-00-000Z-v0.1.2", RUNNING = "2026-01-04T00-00-00-000Z-v0.1.3";
const UNREADABLE = "2026-01-05T00-00-00-000Z-v0.1.4", LINKED = "2026-01-06T00-00-00-000Z-v0.1.5", OTHER = "kept by hand";

/** A clone with update backups; `ran`: its first `trickster cleanup` is behind it */
function fixture(t, { ran = true, config } = {}) {
  const p = template.copy(t);
  if (config) fs.writeFileSync(path.join(p.main, "trickster.config.json"), config);
  const state = path.join(p.main, ".trickster"), backups = path.join(state, "backups");
  const backup = (name, meta) => {
    fs.mkdirSync(path.join(backups, name, "state"), { recursive: true });
    fs.writeFileSync(path.join(backups, name, "state", "stories.json"), name);
    if (meta !== undefined) fs.writeFileSync(path.join(backups, name, "backup.json"), meta);
  };
  const complete = (name) => backup(name, JSON.stringify({ from: name.split("-v")[1], to: "0.2.0", at: "2026-01-03T00:00:00.000Z" }));
  backup(BROKEN);
  if (ran) fs.writeFileSync(path.join(state, "cleanup-ran.json"), JSON.stringify({ at: "2026-01-01T00:00:00.000Z" }));
  const prs = path.join(p.dir, "prs.json");
  fs.writeFileSync(prs, "[]");
  const run = (...args) => {
    const done = spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: prs } });
    assert.equal(done.status, 0, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
    return done.stdout;
  };
  const watch = () => run("story", "watch", "--once");
  const there = (name) => fs.existsSync(path.join(backups, name, "state", "stories.json"));
  return { ...p, state, backups, backup, complete, run, watch, there };
}
const updateLock = (p) => path.join(p.main, ".git", "trickster", "update.lock");
const hold = (p) => {
  fs.mkdirSync(path.dirname(updateLock(p)), { recursive: true });
  fs.writeFileSync(updateLock(p), JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
};

test("cleanup removes only broken backups: the newest complete, a running update's, a linked, an unreadable and a hand-named one stay", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.complete(NEWEST);
  p.backup(RUNNING);
  p.backup(UNREADABLE, "{ half");
  p.backup(OTHER);
  fs.writeFileSync(path.join(p.state, "update-in-progress.json"), JSON.stringify({ backup: path.join(p.backups, RUNNING), from: "0.1.3", to: "0.2.0" }));
  const outside = path.join(p.dir, "outside");
  fs.mkdirSync(path.join(outside, "state"), { recursive: true });
  fs.writeFileSync(path.join(outside, "state", "stories.json"), "not ours");
  fs.symlinkSync(outside, path.join(p.backups, LINKED), "junction");
  p.run("cleanup");
  assert.ok(!fs.existsSync(path.join(p.backups, BROKEN)), "the broken backup is gone");
  for (const name of [NEWEST, RUNNING, UNREADABLE, OTHER, LINKED]) assert.ok(p.there(name), `${name} stays`);
  assert.equal(fs.readFileSync(path.join(outside, "state", "stories.json"), "utf8"), "not ours", "a link is never followed");
});

test("no backup is removed until a complete one exists", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.backup(UNREADABLE, "{ half");
  p.run("cleanup");
  assert.ok(p.there(BROKEN), "no complete backup: nothing goes");
  p.complete(NEWEST);
  p.run("cleanup");
  assert.ok(!p.there(BROKEN) && p.there(NEWEST) && p.there(UNREADABLE));
});

test("the watcher runs the upkeep once a day: broken backups and expired logs go", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.complete(NEWEST);
  const log = path.join(p.state, "logs", "old.log");
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.writeFileSync(log, "x");
  const old = new Date(Date.now() - 40 * 86400000);
  fs.utimesSync(log, old, old);
  p.watch();
  assert.ok(!p.there(BROKEN), "the broken backup is gone");
  assert.ok(!fs.existsSync(log), "the expired log is gone");
  p.backup(BROKEN);
  p.watch();
  assert.ok(p.there(BROKEN), "the second run of the day does nothing");
});

test("the watcher deletes nothing before the clone's first cleanup, nor with cleanup off", { timeout: 120000 }, (t) => {
  const fresh = fixture(t, { ran: false });
  const off = fixture(t, { config: minimalConfig({ work: { profiles: { normal: { cleanup: "off" } } } }) });
  for (const p of [fresh, off]) {
    p.complete(NEWEST);
    p.watch();
    assert.ok(p.there(BROKEN));
  }
  fresh.run("cleanup");
  assert.ok(!fresh.there(BROKEN), "the first cleanup by hand removes it");
});

test("upkeep deletes no backup while an update holds the lock", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.complete(NEWEST);
  hold(p);
  p.run("cleanup");
  assert.ok(p.there(BROKEN), "under an update's lock a missing backup.json may be a backup being made");
  fs.rmSync(updateLock(p));
  p.run("cleanup");
  assert.ok(!p.there(BROKEN));
});

test("an update that finds the upkeep's lock held waits for it, then runs", { timeout: 120000 }, (t) => {
  const config = minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } });
  const p = fixture(t, { config });
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), config); // the update reads the checkout it runs in
  const src = require("../helpers/source").sourceRepo(t);
  hold(p);
  // in the update's process: the holder lets go once the update has tried the lock a second time, so it did wait
  const release = path.join(p.dir, "release.js");
  fs.writeFileSync(release, `const fs = require("node:fs"); const write = fs.writeFileSync; let tries = 0;
fs.writeFileSync = (file, ...rest) => { try { return write(file, ...rest); } catch (error) { if (error.code === "EEXIST" && String(file).endsWith("update.lock") && ++tries === 2) fs.rmSync(file); throw error; } };`);
  const done = spawnSync(process.execPath, ["--require", release, CLI, "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 90000 });
  assert.equal(done.status, 0, done.stdout + done.stderr);
});
