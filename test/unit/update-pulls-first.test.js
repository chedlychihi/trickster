// #885 (docs/features/install-and-update.md): the update command in the main checkout fast-forwards it to the base before
// it migrates anything; dirty or diverged: no tracked write and a cause record; changes the base already has: reset,
// with a diff backup under the trust folder. Real CLI runs on temp git repos (spaces and non-ASCII in the paths).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, ROOT, gitIn, bareRemote } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

const OLD = minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }); // format 1: the update migrates it
const NOTES = "notes é.txt";
const run = (cwd, source) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", source], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000 });
const trust = (p) => path.join(p.main, ".git", "trickster");
const status = (cwd) => gitIn(cwd, "status", "--porcelain");
const files = (dir) => { try { return fs.readdirSync(dir); } catch { return []; } };

/** main at the old commit (format-1 config, a tracked notes file), origin one commit ahead: what another clone's
 * update committed (the migrated config and settings). Returns { p, src, ahead } */
function behindMain(t) {
  const p = project(t, { config: OLD });
  fs.writeFileSync(path.join(p.main, NOTES), "one\n");
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "notes");
  const remote = bareRemote(p);
  p.git("branch", "--set-upstream-to=origin/main", "main");
  const src = sourceRepo(t);
  const other = path.join(p.dir, "other clone ñ");
  gitIn(p.dir, "clone", "-q", "-b", "main", remote, other);
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"]]) gitIn(other, "config", key, value);
  const done = run(other, src.dir);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  gitIn(other, "add", "-A");
  gitIn(other, "commit", "-q", "-m", "update");
  gitIn(other, "push", "-q", "origin", "main");
  const ahead = fs.readFileSync(path.join(other, "trickster.config.json"), "utf8");
  assert.notEqual(ahead, OLD, "the other clone's update migrated the config");
  return { p, src, ahead };
}
const tip = (p) => { gitIn(p.main, "fetch", "-q", "origin"); return gitIn(p.main, "rev-parse", "origin/main").trim(); };

test("a behind-and-clean main is fast-forwarded to the base before the migration: no leftover change", (t) => {
  const { p, src, ahead } = behindMain(t);
  const ran = run(p.main, src.dir);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(gitIn(p.main, "rev-parse", "HEAD").trim(), tip(p), "HEAD is the base's tip");
  assert.equal(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"), ahead);
  assert.equal(status(p.main), "", "the update left no tracked change: later pulls are not skipped");
});

test("a dirty main: no tracked write, exit 1, the files named, a cause record", (t) => {
  const { p, src } = behindMain(t);
  fs.appendFileSync(path.join(p.main, NOTES), "mine\n");
  const head = gitIn(p.main, "rev-parse", "HEAD").trim(), before = status(p.main);
  const ran = run(p.main, src.dir);
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
  assert.ok(ran.stderr.includes(NOTES), `names the dirty file:\n${ran.stderr}`);
  assert.equal(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"), OLD, "the config stays as it was");
  assert.equal(gitIn(p.main, "rev-parse", "HEAD").trim(), head, "no pull");
  assert.equal(status(p.main), before, "no tracked or new file written (config, settings, workflow)");
  const causes = files(path.join(trust(p), "causes")).filter((name) => name.endsWith(".json"));
  assert.equal(causes.length, 1, "one cause record");
  assert.ok(JSON.parse(fs.readFileSync(path.join(trust(p), "causes", causes[0]), "utf8")).reason.includes(NOTES));
});

test("a main whose only changes equal the base's is reset to it, the diff backed up under the trust folder", (t) => {
  const { p, src, ahead } = behindMain(t);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), ahead); // what an earlier update left, the base has it
  const ran = run(p.main, src.dir);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(gitIn(p.main, "rev-parse", "HEAD").trim(), tip(p), "fast-forwarded");
  assert.equal(status(p.main), "", "clean after the reset");
  const backups = files(path.join(trust(p), "update-reset"));
  assert.equal(backups.length, 1, "one backup");
  assert.match(fs.readFileSync(path.join(trust(p), "update-reset", backups[0]), "utf8"), /trickster\.config\.json/);
});

/** A refused CLI run must preserve tracked bytes and the index, and save the update's cause. */
function refused(p, src, reason) {
  const head = p.git("rev-parse", "HEAD"), before = status(p.main);
  const diff = p.git("diff", "HEAD"), staged = p.git("diff", "--cached");
  const config = fs.readFileSync(path.join(p.main, "trickster.config.json"));
  const ran = run(p.main, src.dir);
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
  assert.match(ran.stderr, reason);
  assert.equal(p.git("rev-parse", "HEAD"), head);
  assert.equal(status(p.main), before);
  assert.equal(p.git("diff", "HEAD"), diff);
  assert.equal(p.git("diff", "--cached"), staged);
  assert.deepEqual(fs.readFileSync(path.join(p.main, "trickster.config.json")), config);
  const causes = files(path.join(trust(p), "causes")).filter((name) => name.endsWith(".json"));
  assert.equal(causes.length, 1);
  const cause = JSON.parse(fs.readFileSync(path.join(trust(p), "causes", causes[0]), "utf8"));
  assert.equal(cause.command, "update");
  assert.match(cause.reason, reason);
  assert.deepEqual(files(path.join(trust(p), "update-reset")), []);
}

test("a diverged main refuses without writing or resetting, including leftovers equal to the base", (t) => {
  const { p, src, ahead } = behindMain(t);
  fs.appendFileSync(path.join(p.main, NOTES), "local commit\n");
  p.git("add", NOTES);
  p.git("commit", "-qm", "local divergence");
  refused(p, src, /diverg|fast-forward/i);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), ahead);
  // Cause records are distinct for these two different refusals.
  for (const name of files(path.join(trust(p), "causes"))) fs.unlinkSync(path.join(trust(p), "causes", name));
  refused(p, src, /diverg|fast-forward/i);
});

test("a failing fetch refuses with the git reason and no tracked write", (t) => {
  const { p, src } = behindMain(t);
  const missing = path.join(p.dir, "missing origin.git");
  p.git("remote", "set-url", "origin", missing);
  refused(p, src, /git fetch origin main.*(?:repository|remote)/i);
});

/** A tiny main whose tracked binary file has a newer version on origin, also left uncommitted locally. */
function leftover(t) {
  const p = project(t, { config: OLD });
  p.file = path.join(p.main, NOTES);
  fs.writeFileSync(p.file, Buffer.from([0, 0x80, 0xff, 10]));
  p.git("add", NOTES);
  p.git("commit", "-qm", "old bytes");
  bareRemote(p);
  p.next = Buffer.from([0, 0x81, 0xfe, 13, 10]);
  fs.writeFileSync(p.file, p.next);
  p.git("add", NOTES);
  p.git("commit", "-qm", "base bytes");
  p.git("push", "-q", "origin", "main");
  p.tip = p.git("rev-parse", "HEAD");
  p.git("reset", "--hard", "HEAD~1");
  fs.writeFileSync(p.file, p.next);
  return p;
}
const pull = (p, config = {}) => require("../../scripts/install/pull-first").pullFirst({ top: p.main, main: p.main }, config, () => {});

test("staged binary leftovers are compared as bytes, backed up and reset before fast-forward", (t) => {
  const p = leftover(t);
  p.git("add", NOTES);
  pull(p); // no branches.base: defaults to main
  assert.equal(p.git("rev-parse", "HEAD"), p.tip);
  assert.equal(status(p.main), "");
  assert.deepEqual(fs.readFileSync(p.file), p.next);
  const backups = files(path.join(trust(p), "update-reset"));
  assert.equal(backups.length, 1);
  assert.match(fs.readFileSync(path.join(trust(p), "update-reset", backups[0]), "latin1"), /GIT binary patch/);
});

test("a byte mismatch refuses all leftovers without a reset or backup", (t) => {
  const p = leftover(t);
  const mine = Buffer.from([0, 0x82, 0xfe, 13, 10]); // both invalid UTF-8 bytes must stay distinct
  fs.writeFileSync(p.file, mine);
  const head = p.git("rev-parse", "HEAD");
  assert.throws(() => pull(p), { name: "Error", message: /commit or stash them, then run trickster update/ });
  assert.equal(p.git("rev-parse", "HEAD"), head);
  assert.deepEqual(fs.readFileSync(p.file), mine);
  assert.deepEqual(files(path.join(trust(p), "update-reset")), []);
});

test("a failed backup write refuses before resetting any file", (t) => {
  const p = leftover(t), head = p.git("rev-parse", "HEAD");
  fs.mkdirSync(trust(p), { recursive: true });
  fs.writeFileSync(path.join(trust(p), "update-reset"), "blocked\n");
  assert.throws(() => pull(p), /backup|back up/i);
  assert.equal(p.git("rev-parse", "HEAD"), head);
  assert.deepEqual(fs.readFileSync(p.file), p.next);
  assert.equal(fs.readFileSync(path.join(trust(p), "update-reset"), "utf8"), "blocked\n");
});

test("a dirty file deleted by the base refuses", (t) => {
  const p = leftover(t);
  p.git("reset", "--hard", p.tip.trim());
  p.git("rm", NOTES);
  p.git("commit", "-qm", "base deletes file");
  p.git("push", "-q", "origin", "main");
  p.git("reset", "--hard", "HEAD~1");
  const mine = Buffer.concat([p.next, Buffer.from([1])]);
  fs.writeFileSync(p.file, mine);
  assert.throws(() => pull(p), /commit or stash them/);
  assert.deepEqual(fs.readFileSync(p.file), mine);
  assert.deepEqual(files(path.join(trust(p), "update-reset")), []);
});

test("dirty refusals name at most ten files and count the rest", (t) => {
  const p = project(t, { config: OLD });
  const names = Array.from({ length: 12 }, (_, i) => `dirty ${String(i).padStart(2, "0")} é.txt`);
  for (const name of names) fs.writeFileSync(path.join(p.main, name), "old\n");
  p.git("add", "-A");
  p.git("commit", "-qm", "files");
  bareRemote(p);
  for (const name of names) fs.appendFileSync(path.join(p.main, name), "mine\n");
  assert.throws(() => pull(p), (error) => {
    for (const name of names.slice(0, 10)) assert.ok(error.message.includes(name));
    for (const name of names.slice(10)) assert.ok(!error.message.includes(name));
    assert.match(error.message, /and 2 more/);
    return true;
  });
});

test("a rename must also preserve the dirty source, even when its destination equals the base", (t) => {
  const p = project(t, { config: OLD }), target = "renamed é.txt";
  fs.writeFileSync(path.join(p.main, NOTES), "same\n");
  p.git("add", NOTES);
  p.git("commit", "-qm", "source");
  bareRemote(p);
  fs.writeFileSync(path.join(p.main, target), "same\n");
  p.git("add", target);
  p.git("commit", "-qm", "base also has destination");
  p.git("push", "-q", "origin", "main");
  p.git("reset", "--hard", "HEAD~1");
  p.git("mv", NOTES, target);
  const before = status(p.main);
  assert.throws(() => pull(p), /commit or stash them/);
  assert.equal(status(p.main), before);
  assert.equal(fs.existsSync(path.join(p.main, NOTES)), false);
  assert.equal(fs.readFileSync(path.join(p.main, target), "utf8"), "same\n");
});

test("staged content hidden behind base bytes in the worktree (MM) refuses, nothing reset", (t) => {
  const p = leftover(t);
  fs.writeFileSync(p.file, "PRECIOUS\n");
  p.git("add", NOTES);
  fs.writeFileSync(p.file, p.next);
  assert.throws(() => pull(p), /commit or stash them/);
  assert.equal(p.git("show", `:${NOTES}`), "PRECIOUS\n");
  assert.deepEqual(files(path.join(trust(p), "update-reset")), []);
});

test("a merge in progress and a mode-only change refuse before any reset", (t) => {
  const p = leftover(t), head = p.git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(p.main, ".git", "MERGE_HEAD"), `${head}\n`);
  assert.throws(() => pull(p), /merge is in progress/);
  fs.unlinkSync(path.join(p.main, ".git", "MERGE_HEAD"));
  p.git("update-index", "--chmod=+x", NOTES);
  assert.throws(() => pull(p), /commit or stash them/);
  assert.equal(p.git("rev-parse", "HEAD"), head);
  assert.deepEqual(files(path.join(trust(p), "update-reset")), []);
});

test("no origin, a different branch and a feature worktree skip the pull", (t) => {
  const p = project(t, { config: OLD });
  fs.appendFileSync(path.join(p.main, "trickster.config.json"), "\n");
  assert.doesNotThrow(() => pull(p));
  bareRemote(p);
  p.git("remote", "set-url", "origin", path.join(p.dir, "missing.git"));
  assert.doesNotThrow(() => pull(p, { branches: { base: "other" } }));
  const { pullFirst } = require("../../scripts/install/pull-first");
  assert.doesNotThrow(() => pullFirst({ top: p.wt, main: p.main }, {}, () => {}));
  assert.equal(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"), `${OLD}\n`);
});
