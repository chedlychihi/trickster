// #1126 (docs/specs/update-own-migration.md, Test plan 1-10): what `trickster update` itself wrote (the config, the settings,
// the workflow) is never the owner's uncommitted work: neither the merge's update (`afterMerge`, `busyReason`), the
// session-start `--latest` path nor `pullFirst` (the child update's own gate) skips on it, and no PR is needed. A hand edit
// still blocks. A fake project (git main checkout, origin, spaces and non-ASCII letters), the real update run as a child, the
// fake `claude` of the dev-pin tests (TRICKSTER_CLAUDE); never the real claude or codex.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, bareRemote, gitIn, ROOT, PIN } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { claudeHome, tagRepo, setCurrent, devPackage } = require("../helpers/dev-pin");
const { afterMerge, busyReason, main: latest } = require("../../scripts/install/latest");
const { FORMAT } = require("../../scripts/lib/config");

const slow = { timeout: 240000 };
const SETTINGS = ".claude/settings.json", CONFIG = "trickster.config.json", NOTES = "notes é.txt";
const PRIOR = PIN.replace(/-dev\.(\d+)$/, (_, n) => `-dev.${Number(n) - 1}`); // the dev version before this package: this clone's pin before the move
const MIGRATED = "migrated by the last update, left uncommitted: nothing to do";
const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const run = (cwd, args, pkg = ROOT) => {
  const done = spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000 });
  return { status: done.status, text: `${done.stdout}\n${done.stderr}` };
};
const dirty = (p) => p.git("status", "--porcelain", "--untracked-files=no").trim();
const trust = (p) => path.join(p.main, ".git", "trickster");

/** A dev project on main with origin, `version` as its config format, a tracked settings file and a tracked notes file;
 * its real update has run: the config and the settings are rewritten and uncommitted, nothing else is dirty */
function migrated(t, { version = 16, update = true } = {}) {
  assert.notEqual(PRIOR, PIN, "this package is a dev version with a number above 1");
  // `graph` is a key a later step removes (17): the update has a setting to replace, so it writes the config
  const p = project(t, { config: minimalConfig({ version, trickster: "dev", channel: "dev", branches: { base: "main" }, graph: { afterMerge: false } }) });
  p.config = path.join(p.main, CONFIG);
  fs.mkdirSync(path.join(p.main, ".claude"));
  fs.writeFileSync(path.join(p.main, SETTINGS), "{}\n");
  fs.writeFileSync(path.join(p.main, NOTES), "one\n");
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "settings and notes");
  p.remote = bareRemote(p);
  p.git("branch", "--set-upstream-to=origin/main", "main");
  p.src = sourceRepo(t).dir;
  p.update = (...args) => run(p.main, ["update", "--source", p.src, ...args]);
  p.head = p.git("rev-parse", "HEAD").trim();
  if (update) {
    const first = p.update();
    assert.equal(first.status, 0, first.text);
    assert.equal(JSON.parse(fs.readFileSync(p.config, "utf8")).version, FORMAT, "the update migrated the config");
    assert.deepEqual(dirty(p).split(/\r?\n/).map((line) => line.trim().replace(/^\S+\s+/, "")).sort(), [CONFIG, SETTINGS].sort(), "the update's own writes are all that is dirty");
  }
  return p;
}

/** The real update stands in for the new plugin's update, the fake claude in for claude, in this process's environment
 * (afterMerge and `update --latest` run in it); this clone is on PRIOR until the update moves it to this package */
function wire(t, p) {
  const claude = claudeHome(t, { main: p.main, from: PRIOR, to: PIN });
  claude.setBin(`Promise.resolve(require(${JSON.stringify(path.join(ROOT, "bin", "trickster.js"))}).main(["update", "--source", ${JSON.stringify(p.src)}, ...process.argv.slice(2).filter((arg) => arg === "--auto")])).then((code) => { process.exitCode = code; });\n`);
  const saved = Object.fromEntries(Object.keys(claude.env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, claude.env);
  t.after(() => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  p.claude = claude;
  p.rewind = () => setCurrent(p.main, PRIOR);
  p.rewind();
  return claude;
}

/** afterMerge on the main checkout; { code, lines } */
function merged(p) {
  const lines = [];
  const code = afterMerge(p.main, { version: PIN, base: "main", out: (line) => lines.push(line) });
  return { code, lines, text: lines.join("\n") };
}
const skipped = (text) => /^(Update|pin update) skipped/m.test(text);

/** another clone of origin: its update's files committed (only these two) and pushed; `edit` may change the config first */
function upstream(t, p, edit) {
  const other = path.join(p.dir, "other clone ñ");
  gitIn(p.dir, "clone", "-q", "-b", "main", p.remote, other);
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"]]) gitIn(other, "config", key, value);
  const done = run(other, ["update", "--source", p.src]);
  assert.equal(done.status, 0, done.text);
  if (edit) { const file = path.join(other, CONFIG); fs.writeFileSync(file, `${JSON.stringify(edit(JSON.parse(fs.readFileSync(file, "utf8"))), null, 2)}\n`); }
  gitIn(other, "add", CONFIG, SETTINGS);
  gitIn(other, "commit", "-q", "-m", "the update's files");
  gitIn(other, "push", "-q", "origin", "main");
  return gitIn(other, "rev-parse", "HEAD").trim();
}


test("the merge's update takes a main whose only change is the last update's migrated config: the line, the update, exit 0", slow, (t) => {
  const p = migrated(t);
  wire(t, p);
  const run1 = merged(p);
  assert.equal(run1.code, 0, run1.text);
  assert.ok(!skipped(run1.text), run1.text);
  assert.equal(run1.lines.filter((line) => line === MIGRATED).length, 1, `the line once:\n${run1.text}`);
  assert.ok(run1.lines.at(-1).startsWith(`Updated this clone to ${PIN}:`), run1.text);
});

test("session start (update --latest) takes the same main: no refusal, no 'needs the owner'", slow, (t) => {
  const p = migrated(t);
  wire(t, p);
  const lines = [], errors = [];
  const code = latest(["--source", tagRepo(t, [`v${PRIOR}`, `v${PIN}`])], { cwd: p.main, out: (line) => lines.push(line), err: (line) => errors.push(line) });
  const text = [...lines, ...errors].join("\n");
  assert.equal(code, 0, text);
  assert.ok(!/needs the owner|uncommitted|failed/i.test(text), text);
  assert.ok(lines.some((line) => line.startsWith(`Updated to ${PIN}:`)), text);
});


test("a config edited by hand after the migration still blocks and is named, the update's own settings are not", slow, (t) => {
  const p = migrated(t);
  wire(t, p);
  fs.appendFileSync(p.config, " ");
  const { code, text } = merged(p);
  assert.equal(code, 0, text);
  assert.ok(skipped(text), text);
  assert.ok(text.includes(CONFIG), `names the config:\n${text}`);
  assert.ok(!text.includes("settings.json"), `does not name the update's own settings:\n${text}`);
  assert.deepEqual(p.claude.calls(), [], "no claude call");
});

test("the migrated config plus another dirty file: the skip names only the other file", slow, (t) => {
  const p = migrated(t);
  wire(t, p);
  fs.appendFileSync(path.join(p.main, NOTES), "mine\n");
  const { code, text } = merged(p);
  assert.equal(code, 0, text);
  assert.ok(skipped(text), text);
  assert.ok(text.includes(NOTES), `names the notes file:\n${text}`);
  assert.ok(!text.includes(CONFIG) && !text.includes("settings.json"), `names none of the update's own files:\n${text}`);
});


test("a settings file the update wrote and left dirty is not a blocker", slow, (t) => {
  const p = migrated(t);
  p.git("checkout", "--", CONFIG); // only the settings are dirty now
  assert.equal(dirty(p), `M ${SETTINGS}`);
  assert.equal(busyReason(p.main, "main"), null);
});

test("a failed update restores the config and the settings from the backup (guard)", slow, (t) => {
  const p = migrated(t, { update: false });
  const config = fs.readFileSync(p.config), settings = fs.readFileSync(path.join(p.main, SETTINGS));
  fs.mkdirSync(path.join(p.main, ".trickster", "githooks", "pinned.js"), { recursive: true }); // the git hooks' refresh fails after both writes
  const failed = p.update();
  assert.equal(failed.status, 1, failed.text);
  assert.ok(fs.readFileSync(p.config).equals(config), "the config is as it was");
  assert.ok(fs.readFileSync(path.join(p.main, SETTINGS)).equals(settings), "the settings are as they were");
  assert.equal(dirty(p), "");
  assert.equal(busyReason(p.main, "main"), null);
});


test("upstream committed the same bytes: the pull succeeds, the leftovers saved in a diff backup, the checkout clean", slow, (t) => {
  const p = migrated(t);
  const tip = upstream(t, p);
  wire(t, p);
  const { code, text } = merged(p);
  assert.equal(code, 0, text);
  assert.ok(!skipped(text), text);
  assert.equal(p.git("rev-parse", "HEAD").trim(), tip, "fast-forwarded to origin's tip");
  assert.equal(dirty(p), "", "clean");
  const backups = fs.existsSync(path.join(trust(p), "update-reset")) ? fs.readdirSync(path.join(trust(p), "update-reset")) : [];
  assert.equal(backups.length, 1, "one diff backup");
  assert.match(fs.readFileSync(path.join(trust(p), "update-reset", backups[0]), "utf8"), /trickster\.config\.json/);
});

test("upstream changed the config differently: refused with the pull's own line, the working file untouched", slow, (t) => {
  const p = migrated(t);
  upstream(t, p, (config) => ({ ...config, project: { name: "upstream é" } }));
  wire(t, p);
  const config = fs.readFileSync(p.config);
  const { code, text } = merged(p);
  assert.equal(code, 0, text);
  assert.match(text, /git pull --ff-only failed in the main checkout/);
  assert.ok(fs.readFileSync(p.config).equals(config), "the working config is untouched");
  assert.equal(p.git("rev-parse", "HEAD").trim(), p.head, "nothing pulled");
  assert.deepEqual(p.claude.calls(), [], "no claude call");
});


test("a second merge update and a second session start with the files still uncommitted: the line again, no 'needs the owner'", slow, (t) => {
  const p = migrated(t);
  wire(t, p);
  const first = merged(p);
  assert.equal(first.code, 0, first.text);
  assert.ok(first.lines.includes(MIGRATED), first.text);
  assert.ok(dirty(p), "the files are still uncommitted");
  p.rewind();
  const second = merged(p);
  assert.equal(second.code, 0, second.text);
  assert.equal(second.lines.filter((line) => line === MIGRATED).length, 1, `the line again:\n${second.text}`);
  assert.ok(!skipped(second.text), second.text);
  p.rewind();
  const lines = [], errors = [];
  const code = latest(["--source", tagRepo(t, [`v${PRIOR}`, `v${PIN}`])], { cwd: p.main, out: (line) => lines.push(line), err: (line) => errors.push(line) });
  const text = [...lines, ...errors].join("\n");
  assert.equal(code, 0, text);
  assert.ok(!/needs the owner|uncommitted|failed/i.test(text), text);
});


{
  test("an update two formats or more behind: one update, each file it wrote has one record of its sha256 in the state folder", slow, (t) => {
    const p = migrated(t, { version: 1 });
    const state = path.join(p.main, ".trickster");
    const found = (needle) => {
      let count = 0;
      const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (dir === state && entry.name === "backups") continue; // the backup holds the old bytes
          const file = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(file);
          else count += fs.readFileSync(file, "latin1").split(needle).length - 1;
        }
      };
      walk(state);
      return count;
    };
    for (const file of [p.config, path.join(p.main, SETTINGS)]) assert.equal(found(sha(file)), 1, `one record of ${path.basename(file)}`);
    assert.equal(busyReason(p.main, "main"), null, "so the main is not busy");
  });
}

test("a dev update that wrote the files names them for the commit", slow, (t) => {
  const p = migrated(t, { update: false });
  const done = p.update();
  assert.equal(done.status, 0, done.text);
  assert.match(done.text, /commit trickster\.config\.json and \.claude\/settings\.json in a PR/);
});


test("a release-channel project keeps its exact pin and the PR line", slow, (t) => {
  const p = project(t, { config: minimalConfig({ version: FORMAT - 1, trickster: "0.8.0", pin: "0.8.0", branches: { base: "main" } }) });
  fs.mkdirSync(path.join(p.main, ".claude"));
  fs.writeFileSync(path.join(p.main, SETTINGS), "{}\n");
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "settings");
  const pkg = devPackage(t, "0.9.0");
  const done = run(p.main, ["update", "--source", pkg], pkg);
  assert.equal(done.status, 0, done.text);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.main, CONFIG), "utf8")).pin, "0.9.0", "the pin moved");
  assert.match(done.text, /commit trickster\.config\.json.* in a PR/);
});


// The installed hook refuses a config newer than itself, so the PR that raises FORMAT cannot carry it: one step behind, never
// two. One exception that ends by itself at format 26: #1255 ships format 25 while this file is still at 23
test("this repository's committed config is in the update's format, one step behind it, or at 23 while the format is 25", () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, CONFIG), "utf8"));
  assert.ok(version === FORMAT || version === FORMAT - 1 || (FORMAT === 25 && version === 23), `format ${version}, the package writes ${FORMAT}`);
});
