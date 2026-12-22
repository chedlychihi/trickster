// Phase 8 review fixes (docs/specs/trickster.md, Flow 7 and "Claude's defaults"): `update` passes its source to git
// only as a repository (never an option), copies and hashes no link, fetches the tag's own commit with no git hook
// running, puts the old copy back when the new one fails to land, recovers a crash from its in-progress marker, names
// the backup when a restore fails, and clears stale staging folders; init's .gitignore edit is atomic and once.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, PIN, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const cli = (cwd, args, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], {
  cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...env },
});
const fresh = (t) => project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
const temp = (t, name) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), `trickster-${name} é `)); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const slash = (file) => file.replace(/\\/g, "/");

test("the story list's copies (backups/list, #376) stay out of the update backup and its prune", (t) => {
  const p = fresh(t);
  const state = path.join(p.main, ".trickster");
  const copies = path.join(state, "backups", "list");
  fs.mkdirSync(path.join(copies, "daily"), { recursive: true });
  fs.writeFileSync(path.join(copies, "2026-11-30T10-00-00-000Z.json"), "{\"items\":[]}");
  fs.writeFileSync(path.join(copies, "daily", "2026-11-30.json"), "{\"items\":[]}");
  fs.writeFileSync(path.join(state, "stories.json"), "{\"items\":[]}");
  const { backUp, prune } = require("../../scripts/install/backup");
  const backup = backUp(state, path.join(p.wt, "trickster.config.json"), { from: PIN, to: PIN });
  assert.ok(fs.existsSync(path.join(backup.dir, "state", "stories.json")), "the list itself is backed up");
  assert.equal(fs.existsSync(path.join(backup.dir, "state", "backups")), false, "its copies are not");
  prune(state, backup);
  assert.ok(fs.existsSync(path.join(copies, "2026-11-30T10-00-00-000Z.json")), "prune leaves the copies");
  assert.ok(fs.existsSync(path.join(copies, "daily", "2026-11-30.json")));
});

test("a --source that is a git option is refused; git never reads it as one", (t) => {
  const p = fresh(t);
  const marker = path.join(temp(t, "marker"), "ran.txt");
  const evil = `--upload-pack=node -e "require('fs').writeFileSync('${slash(marker)}','x')"`;
  const run = cli(p.wt, ["update", "--source", evil]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /source/i);
  assert.equal(fs.existsSync(marker), false, "the option never ran");
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg")), false);
  const { tagCommit, fetchTag } = require("../../scripts/install/source");
  assert.throws(() => tagCommit(evil, PIN), /source/i);
  assert.throws(() => fetchTag(evil, PIN, "0".repeat(40), temp(t, "into")), /source/i);
  assert.equal(fs.existsSync(marker), false);
});

test("copyTree refuses a link (a junction, a loop) instead of copying what it points at", (t) => {
  const { copyTree } = require("../../scripts/lib/artifacts");
  const outside = temp(t, "outside");
  fs.writeFileSync(path.join(outside, "secret.txt"), "outside");
  const from = temp(t, "from");
  fs.writeFileSync(path.join(from, "a.txt"), "a");
  fs.symlinkSync(outside, path.join(from, "out"), "junction");
  const to = path.join(temp(t, "to"), "copy");
  assert.throws(() => copyTree(from, to), /link/);
  assert.equal(fs.existsSync(path.join(to, "out", "secret.txt")), false);
  const loop = temp(t, "loop");
  fs.symlinkSync(loop, path.join(loop, "self"), "junction");
  assert.throws(() => copyTree(loop, path.join(temp(t, "to2"), "copy")), /link/);
});

test("a link in the tag's tree is refused before anything is copied", (t) => {
  const p = fresh(t);
  const src = sourceRepo(t);
  const blob = spawnSync("git", ["hash-object", "-w", "--stdin"], { cwd: src.dir, input: "../../outside", encoding: "utf8" }).stdout.trim();
  src.git("update-index", "--add", "--cacheinfo", `120000,${blob},skills/linked`);
  src.git("commit", "-q", "-m", "a link");
  src.git("tag", "-f", "-a", `v${PIN}`, "-m", "with a link");
  const run = cli(p.wt, ["update", "--source", src.dir]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /link/);
  assert.match(run.stderr, /skills\/linked/);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg", `v${PIN}`)), false);
});

test("hashDir refuses a link inside the copy (never hashes what it points at)", (t) => {
  const { hashDir } = require("../../hooks/pinned");
  const dir = temp(t, "hash");
  fs.writeFileSync(path.join(dir, "a.txt"), "a");
  fs.symlinkSync(temp(t, "elsewhere"), path.join(dir, "link"), "junction");
  assert.throws(() => hashDir(dir), /link/);
});

test("the tag's commit is saved even when a branch has the tag's name; no global git hook runs", (t) => {
  const p = fresh(t);
  const src = sourceRepo(t);
  const tagged = src.commitOf(`refs/tags/v${PIN}`);
  src.git("checkout", "-q", "-b", "other");
  fs.writeFileSync(path.join(src.dir, "bin", "branch-only.txt"), "not the tag");
  src.git("add", "-A");
  src.git("commit", "-q", "-m", "branch");
  src.git("branch", `v${PIN}`);
  const hooks = temp(t, "hooks");
  const marker = path.join(temp(t, "hook-marker"), "ran.txt");
  fs.writeFileSync(path.join(hooks, "post-checkout"), `#!/bin/sh\necho ran > "${slash(marker)}"\n`, { mode: 0o755 });
  const global = path.join(temp(t, "global"), "gitconfig");
  fs.writeFileSync(global, `[core]\n\thooksPath = ${slash(hooks)}\n`);
  const run = cli(p.wt, ["update", "--source", src.dir], { GIT_CONFIG_GLOBAL: global });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(read(path.join(p.main, ".trickster", "pkg", `v${PIN}.json`)).commit, tagged);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg", `v${PIN}`, "bin", "branch-only.txt")), false);
  assert.equal(fs.existsSync(marker), false, "the global post-checkout hook never ran");
});

test("the new copy failing to land puts the old copy back; stale staging folders are cleared", async (t) => {
  const p = fresh(t);
  const src = sourceRepo(t);
  assert.equal(cli(p.wt, ["update", "--source", src.dir]).status, 0);
  const pkg = path.join(p.main, ".trickster", "pkg");
  const copy = path.join(pkg, `v${PIN}`);
  fs.mkdirSync(path.join(pkg, `.v${PIN}-99999`, "bin"), { recursive: true }); // a crashed update's staging
  const { update } = require("../../scripts/install/update");
  const rename = (from, to) => {
    // git's long path against the test's (maybe 8.3) one: compare the real folders, never the strings
    const real = (dir) => fs.realpathSync.native(dir).toLowerCase();
    if (path.basename(to) === path.basename(copy) && real(path.dirname(to)) === real(path.dirname(copy))) throw Object.assign(new Error("EPERM: rename denied"), { code: "EPERM" });
    fs.renameSync(from, to);
  };
  assert.throws(() => update(p.wt, { source: src.dir, out: () => {}, rename }), /rename denied/);
  const { verifyCopy } = require("../../hooks/pinned");
  assert.equal(verifyCopy(path.join(p.main, ".trickster"), PIN).version, PIN, "the old copy is back and verified");
  assert.deepEqual(fs.readdirSync(pkg).filter((name) => name.startsWith(".")), [], "no staging or aside folder left");
});

test("a crash mid-update is recovered from the in-progress marker: the backup comes back first", (t) => {
  const p = fresh(t);
  const src = sourceRepo(t);
  assert.equal(cli(p.wt, ["update", "--source", src.dir]).status, 0);
  const state = path.join(p.main, ".trickster");
  const configFile = path.join(p.wt, "trickster.config.json");
  const config = fs.readFileSync(configFile, "utf8");
  fs.writeFileSync(path.join(state, "seen-users.json"), "[\"before\"]");
  const { backUp } = require("../../scripts/install/backup");
  const backup = backUp(state, configFile, { from: PIN, to: PIN });
  fs.writeFileSync(path.join(state, "update-in-progress.json"), JSON.stringify({ backup: backup.dir, from: PIN, to: PIN }));
  fs.rmSync(path.join(state, "seen-users.json")); // half migrated when the process died
  fs.writeFileSync(configFile, JSON.stringify({ version: 1, trickster: PIN, ...DEV_CHANNEL, project: { name: "half" } }));
  const run = cli(p.wt, ["update", "--source", src.dir]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /stopped halfway/i);
  assert.equal(fs.readFileSync(path.join(state, "seen-users.json"), "utf8"), "[\"before\"]");
  assert.equal(fs.readFileSync(configFile, "utf8"), config);
  assert.equal(fs.existsSync(path.join(state, "update-in-progress.json")), false);
});

test("a restore that fails names the backup folder for a restore by hand", (t) => {
  const { restore } = require("../../scripts/install/backup");
  const state = temp(t, "state");
  const missing = path.join(state, "backups", "gone");
  assert.throws(() => restore(state, { dir: missing }), (error) => error.message.includes(missing) && /by hand/.test(error.message));
});

test("init's .gitignore edit: once, atomic, and none when git already ignores the state folder", (t) => {
  const { gitignore } = require("../../scripts/install/setup");
  const p = project(t, { config: null });
  const file = path.join(p.main, ".gitignore");
  fs.writeFileSync(file, "node_modules/\n.trick*\n");
  assert.equal(gitignore(p.main, ".trickster"), false, "already ignored by a pattern");
  assert.equal(fs.readFileSync(file, "utf8"), "node_modules/\n.trick*\n");
  fs.writeFileSync(file, "node_modules/");
  assert.equal(gitignore(p.main, ".trickster"), true);
  assert.equal(gitignore(p.main, ".trickster"), false);
  assert.equal(fs.readFileSync(file, "utf8"), "node_modules/\n.trickster/\n");
  assert.deepEqual(fs.readdirSync(p.main).filter((name) => name.includes(".tmp")), [], "no temp file left");
});

test("manual restore instructions map the saved settings to the project settings file", (t) => {
  const p = fresh(t), state = path.join(p.main, ".trickster");
  const config = path.join(p.wt, "trickster.config.json"), settings = path.join(p.wt, ".claude/settings.json");
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, "{}");
  const { backUp, restore } = require("../../scripts/install/backup");
  const backup = backUp(state, config, { from: PIN, to: PIN });
  fs.rmSync(path.join(backup.dir, "state"), { recursive: true });
  assert.throws(() => restore(state, backup, config), (error) => {
    assert.match(error.message, /restore by hand/);
    assert.ok(error.message.includes(backup.dir), error.message);
    assert.ok(error.message.includes(`its claude-settings.json over ${settings}`), error.message);
    return true;
  });
});
