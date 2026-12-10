// #885 (docs/specs/update-pulls-first.md): the update command in the main checkout fast-forwards it to the base before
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
