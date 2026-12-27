// Journey update-keeps-file (docs/specs/update-keeps-shared-file.md, Test plan 1-5): an update writes the project's config
// only when a setting is replaced. Made-up projects and packages in temp folders; no network.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, PIN, ROOT, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { devPackage, packageAt, temp, saveVersion, setCurrent, currentOf } = require("../helpers/dev-pin");
const { prepareSettings } = require("../../scripts/install/plugin-settings");
const { playbooks } = require("../../scripts/lib/playbooks");
const { FORMAT, withDefaults } = require("../../scripts/lib/config");

const slow = { timeout: 55000 };
const CONFIG = "trickster.config.json";
const RELEASE = "0.9.0", NEXT_RELEASE = "0.9.1", OLDER = "0.1.3";

/** A committed project at config format `version`: today's guard rules and playbooks in place, the clone's marker at `marker` */
function scene(t, { version = 23, marker = version, channel = DEV_CHANNEL.channel, ...extra } = {}) {
  const config = minimalConfig({ version, trickster: undefined, channel, branches: { base: "main" }, ...extra });
  const p = project(t, { config });
  prepareSettings(p.main, PIN, channel ?? "stable")();
  playbooks(p.main, withDefaults(JSON.parse(config)), { create: true });
  p.git("add", "-A"); p.git("commit", "-qm", "as this version installs it");
  p.state = path.join(p.main, ".trickster");
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "format.json"), JSON.stringify({ format: marker, version: PIN }));
  p.bytes = () => fs.readFileSync(path.join(p.main, CONFIG), "utf8");
  p.config = () => JSON.parse(p.bytes());
  p.status = () => p.git("status", "--porcelain").trim();
  return p;
}
const cli = (pkg, p, args) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 50000 });
/** `trickster update` of package `pkg` in the project; asserted to pass → its stdout */
function update(p, pkg, source, ...flags) {
  const done = cli(pkg, p, ["update", ...flags, "--source", source]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  return done.stdout;
}
const commitLines = (out) => out.split(/\r?\n/).filter((line) => /commit .* in a PR/.test(line));
const notices = (out) => out.split(/\r?\n/).filter((line) => line.startsWith("notice:") || line.startsWith("Workflow transition"));
const hook = (pkg, p, name, payload) => spawnSync(process.execPath, [path.join(pkg, "hooks", "pinned.js"), name], {
  cwd: p.main, input: JSON.stringify(payload), encoding: "utf8", windowsHide: true, timeout: 30000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main },
});
const sleepCall = { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "sleep 5" } };

test("an update with nothing to replace leaves the config's bytes, a clean git status and no commit line", slow, (t) => {
  const p = scene(t, { channel: "stable" }), pkg = devPackage(t, RELEASE), before = p.bytes();
  const out = update(p, pkg, pkg);
  assert.equal(currentOf(p.main).version, RELEASE, "the update did run");
  assert.equal(p.bytes(), before);
  assert.equal(p.status(), "");
  assert.deepEqual(commitLines(out), []);
});

test("a second update with the number left behind prints no notice again", slow, (t) => {
  const p = scene(t), src = sourceRepo(t).dir, before = p.bytes();
  assert.notDeepEqual(notices(update(p, ROOT, src)), [], "the new step's notice, once");
  assert.equal(p.bytes(), before);
  assert.deepEqual(notices(update(p, ROOT, src)), []);
});

test("a second update prints no Workflow transition line again", slow, (t) => {
  const p = scene(t, { version: 15, prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] } }), src = sourceRepo(t).dir, before = p.bytes();
  assert.ok(update(p, ROOT, src).includes("Workflow transition: run trickster update --workflow"));
  assert.equal(p.bytes(), before);
  assert.deepEqual(notices(update(p, ROOT, src)), []);
});

test("the version before still reads the file and its hooks run after the update", slow, (t) => {
  const p = scene(t);
  update(p, ROOT, sourceRepo(t).dir);
  // the version before in a clone that has not updated: this package reading format 23, named by current.json, the marker at 23
  fs.writeFileSync(path.join(p.state, "format.json"), JSON.stringify({ format: 23, version: OLDER }));
  const older = packageAt(temp(t), OLDER);
  const saved = saveVersion(p.main, OLDER);
  for (const dir of [older, saved]) {
    const file = path.join(dir, "scripts", "lib", "config.js");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(`const FORMAT = ${FORMAT};`, "const FORMAT = 23;"));
  }
  fs.writeFileSync(path.join(p.state, "pkg", `v${OLDER}.json`), JSON.stringify({ version: OLDER, commit: "0".repeat(40), sha256: require("../../hooks/pinned").hashDir(saved) }));
  setCurrent(p.main, OLDER);
  const listed = cli(older, p, ["story", "list"]);
  assert.equal(listed.status, 0, listed.stdout + listed.stderr);
  const start = hook(older, p, "welcome", { hook_event_name: "SessionStart" });
  assert.equal(start.status, 0, start.stderr);
  assert.doesNotMatch(start.stdout + start.stderr, /newer than|refused/i);
});

/** A replaced key: the config is written whole at the newest format, the line names it alone, then a hook runs */
function written(p, pkg, source, gone) {
  const out = update(p, pkg, source);
  assert.equal(p.config().version, FORMAT);
  gone(p.config());
  assert.equal(p.status().replace(/^\S+\s+/, ""), CONFIG, "no other file changed");
  const ran = hook(pkg, p, "shell-traps", sleepCall);
  assert.equal(ran.status, 2, ran.stderr);
  assert.doesNotMatch(ran.stderr, /trickster:update/, "the guard's own answer, not a refusal of the project");
  const lines = commitLines(out);
  assert.equal(lines.length, 1, out);
  assert.ok(lines[0].includes(CONFIG), lines[0]);
  assert.ok(!lines[0].includes("settings.json"), `the settings did not change: ${lines[0]}`);
}

test("a file with graph is written whole and named in a dev project", slow, (t) => {
  const p = scene(t, { version: 16, graph: { afterMerge: false } });
  written(p, ROOT, sourceRepo(t).dir, (config) => assert.equal(config.graph, undefined));
});

test("a file with a list lane is written whole and named", slow, (t) => {
  const lane = { name: "unit", command: "node --test test/unit/lane-folders.test.js", files: ["test/unit/lane-folders.test.js", "src/**"] };
  const p = scene(t, { version: 7, lanes: [lane] });
  written(p, ROOT, sourceRepo(t).dir, (config) => assert.equal(config.lanes[0].testGlob, "test/unit/*.test.js"));
});

test("a stable file with the old exact version is written whole, and the line names no unchanged file", slow, (t) => {
  const p = scene(t, { version: 14, channel: "stable", trickster: "0.8.0" }), pkg = devPackage(t, RELEASE);
  written(p, pkg, pkg, (config) => assert.deepEqual([config.trickster, config.minVersion], [undefined, "0.8.0"]));
});

test("update --auto goes on when the clone's marker is at the newest format and only the file is behind", slow, (t) => {
  const p = scene(t, { marker: FORMAT, channel: "stable" }), pkg = devPackage(t, RELEASE), before = p.bytes();
  const out = update(p, pkg, pkg, "--auto");
  assert.doesNotMatch(out, /needs the owner/);
  assert.equal(currentOf(p.main).version, RELEASE);
  assert.equal(p.bytes(), before);
});

test("update --auto asks the owner while the clone's marker is behind (guard)", slow, (t) => {
  const p = scene(t, { channel: "stable" }), pkg = devPackage(t, RELEASE), before = p.bytes();
  assert.match(update(p, pkg, pkg, "--auto"), /needs the owner/);
  assert.equal(fs.existsSync(path.join(p.state, "pkg", "current.json")), false, "no version moved");
  assert.equal(p.bytes(), before);
});

test("update --auto asks the owner in a clone with no marker, whatever the file's number", slow, (t) => {
  const p = scene(t, { version: FORMAT, channel: "stable" }), pkg = devPackage(t, RELEASE);
  for (const marker of ["{ broken", null]) {
    const file = path.join(p.state, "format.json");
    if (marker) fs.writeFileSync(file, marker); else fs.rmSync(file, { force: true });
    assert.match(update(p, pkg, pkg, "--auto"), /needs the owner/);
  }
  assert.equal(fs.existsSync(path.join(p.state, "pkg", "current.json")), false, "no version moved");
});

test("neither the update skill nor the format 15 notice says that no update needs a PR", () => {
  const step = require("../../scripts/lib/migrations").MIGRATIONS.find((one) => one.to === 15);
  const texts = [fs.readFileSync(path.join(ROOT, "skills", "update", "SKILL.md"), "utf8"), step.notice({ channel: "dev" }), step.notice({ minVersion: "0.8.0" })];
  for (const text of texts) assert.doesNotMatch(text, /no update needs a PR|take no PR/);
});

test("update --rollback after an update leaves the file as it was before both", slow, (t) => {
  const p = scene(t, { channel: "stable" }), before = p.bytes();
  const [first, second] = [RELEASE, NEXT_RELEASE].map((version) => devPackage(t, version));
  update(p, first, first);
  update(p, second, second);
  update(p, second, second, "--rollback");
  assert.equal(currentOf(p.main).version, RELEASE);
  assert.equal(p.bytes(), before);
  assert.equal(p.status(), "");
});

test("update from a copy with the long menu says once that the menu is shorter (#1190)", slow, (t) => {
  const p = scene(t, { channel: "stable" }), pkg = devPackage(t, RELEASE);
  const old = path.join(saveVersion(p.main, PIN), "skills", "skills"); // skill `skills` marks a copy whose menu held every skill
  fs.mkdirSync(old, { recursive: true });
  fs.writeFileSync(path.join(old, "SKILL.md"), "# Skills\n");
  setCurrent(p.main, PIN);
  const said = (out) => notices(out).filter((line) => line.startsWith("notice: The menu is shorter: 8 commands."));
  const first = update(p, pkg, pkg);
  assert.equal(said(first).length, 1, first);
  assert.match(said(first)[0], /give me a checkup/);
  assert.deepEqual(said(update(p, pkg, pkg)), [], "once");
});
