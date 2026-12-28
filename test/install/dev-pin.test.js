// The dev pin (docs/features/install-and-update.md, Test plan 1-3 and 5; 4 is test/merge/dev-pin-merge.test.js, 6 the update journey):
// on `channel: "dev"` the committed config says `"trickster": "dev"`, the exact version lives in the clone's
// <state>/pkg/current.json, and every reader (the hooks' `inspect`, the shim, the git hooks, `update`) takes it from
// there. Interfaces the tests fix (the spec leaves the names to the build): `trickster update --latest [--source <repo>]`;
// TRICKSTER_CLAUDE names a node script run in `claude`'s place (as TRICKSTER_GH does for gh); the new plugin's update
// runs from Claude Code's plugin cache under the home (plugin-update.js defaultUpdate). Never the real claude.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, saveCopy, PIN, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { NEWER, temp, packageAt, saveVersion, setCurrent, currentOf, devPackage, tagRepo, claudeHome } = require("../helpers/dev-pin");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const bytes = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const OLDER = "0.0.1-dev.1";
const devConfig = (extra = {}) => JSON.stringify({ version: 3, trickster: "dev", channel: "dev", branches: { base: "main" }, ...extra }, null, 2);
const devProject = (t) => project(t, { config: devConfig() });
const cli = (pkg, cwd, args, env = {}) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], {
  cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...env },
});
const bash = (command) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
const prompt = (session_id) => ({ hook_event_name: "UserPromptSubmit", session_id, prompt: "hello" });
const fire = (cwd, name, payload) => spawnSync(process.execPath, [path.join(ROOT, "hooks", "pinned.js"), name], {
  cwd, input: JSON.stringify(payload), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
});
const RELOAD = (version) => `trickster ${version} is installed: type /reload-plugins (unknown changed)`;
const PR_LINE = "commit trickster.config.json and .claude/settings.json in a PR";

// ---------- 1. the config check

test("config check: \"dev\" with channel dev is valid; with channel release (or none) it is refused, naming the channel", { timeout: 240000 }, () => {
  const { validateConfig } = require(path.join(ROOT, "scripts", "lib", "config.js"));
  assert.deepEqual(validateConfig({ version: 3, trickster: "dev", channel: "dev" }), []);
  for (const channel of [{ channel: "release" }, {}]) {
    const errors = validateConfig({ version: 3, trickster: "dev", ...channel });
    assert.ok(errors.some((one) => one.includes('"trickster": "dev" needs "channel": "dev"')), errors.join("; "));
  }
});

// ---------- 2. update on the dev channel

test("first update of a dev project drops the exact version, follows branch main, records current.json; a newer dev tag moves only current.json", { timeout: 240000 }, (t) => {
  const p = project(t, { config: minimalConfig({ channel: "dev", branches: { base: "main" } }) });
  const config = path.join(p.wt, "trickster.config.json"), settings = path.join(p.wt, ".claude", "settings.json");
  const first = cli(ROOT, p.wt, ["update", "--source", sourceRepo(t).dir]);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(read(config).trickster, undefined, "no exact version in the config (#846)");
  const source = read(settings).extraKnownMarketplaces.trickster.source;
  assert.equal(source.ref, "main", JSON.stringify(source));
  assert.equal(currentOf(p.main).version, PIN);
  assert.ok(Number.isFinite(Date.parse(currentOf(p.main).at)), "current.json says when");
  assert.ok(first.stdout.includes(PR_LINE), `both files changed: the line names them, on the dev channel too\n${first.stdout}`);
  const [configBefore, settingsBefore] = [bytes(config), bytes(settings)];
  const pkg = devPackage(t, NEWER);
  const second = cli(pkg, p.wt, ["update", "--source", pkg]);
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.ok(bytes(config).equals(configBefore), "the config unchanged, byte for byte");
  assert.ok(bytes(settings).equals(settingsBefore), ".claude/settings.json unchanged, byte for byte");
  assert.equal(currentOf(p.main).version, NEWER);
  const { verifyCopy } = require(path.join(ROOT, "hooks", "pinned.js"));
  assert.equal(verifyCopy(path.join(p.main, ".trickster"), NEWER).version, NEWER, "the new copy saved and verified");
  assert.ok(!second.stdout.includes(PR_LINE), `nothing to commit after a dev move\n${second.stdout}`);
});

test("update from chat on the dev pin: a busy git index does not stop it, the settings keep their bytes (#1193)", { timeout: 240000 }, (t) => {
  const p = devProject(t);
  fs.mkdirSync(path.join(p.main, ".claude"));
  fs.writeFileSync(path.join(p.main, ".claude", "settings.json"), "{}\n");
  p.git("add", ".claude/settings.json"); p.git("commit", "-qm", "settings");
  fs.writeFileSync(path.join(p.main, ".git", "index.lock"), ""); // another git holds the index: `git checkout --` would fail
  setCurrent(p.main, PIN);
  const claude = claudeHome(t, { main: p.main, to: NEWER, moves: false, extra: { FAKE_CLAUDE_DIRTY: "1" } });
  const ran = cli(ROOT, p.main, ["update", "--from-chat", NEWER], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(read(path.join(p.main, ".claude", "settings.json")).edited, undefined, "the claude CLI's edit is gone");
  assert.equal(claude.updates().length, 1, "the new plugin's update ran");
});

// ---------- 3. the hooks (`inspect`)

test("hooks on the dev pin: a plugin on current.json's version runs the copy, and inspect's pin is that version", { timeout: 240000 }, (t) => {
  const p = devProject(t);
  saveVersion(p.main, PIN);
  setCurrent(p.main, PIN);
  const state = require(path.join(ROOT, "hooks", "pinned.js")).inspect(p.wt);
  assert.equal(state.problem, undefined, state.problem);
  assert.equal(state.pin, PIN);
  assert.equal(fire(p.wt, "shell-traps", bash("sleep 5")).status, 2, "the copy's shell-traps ran");
});

test("hooks on the dev pin: a plugin older than current.json runs the copy and says to reload once per session", { timeout: 240000 }, (t) => {
  const p = devProject(t);
  saveVersion(p.main, NEWER);
  setCurrent(p.main, NEWER);
  assert.equal(fire(p.wt, "shell-traps", bash("sleep 5")).status, 2, "not refused: the copy of current.json's version ran");
  assert.equal(fire(p.wt, "shell-traps", bash("git commit -m x")).status, 0, "a commit is not refused for the reload");
  const said = (session) => {
    const ran = fire(p.wt, "guided-collab", prompt(session));
    assert.equal(ran.status, 0, ran.stderr);
    return ran.stdout.trim() ? JSON.parse(ran.stdout).hookSpecificOutput.additionalContext : ""; // one JSON: the copy's own
  };
  assert.ok(said("session é 1").includes(RELOAD(NEWER)), "the first prompt is told");
  assert.ok(!said("session é 1").includes(RELOAD(NEWER)), "the second prompt of that session: no line");
  assert.ok(said("session é 2").includes(RELOAD(NEWER)), "another session is told once too");
});

test("hooks on the dev pin: a plugin newer than current.json runs the copy and is no refusal (docs/features/install-and-update.md)", { timeout: 240000 }, (t) => {
  const p = devProject(t);
  saveVersion(p.main, OLDER);
  setCurrent(p.main, OLDER);
  const ran = fire(p.wt, "shell-traps", bash("git commit -m x"));
  assert.equal(ran.status, 0, ran.stderr);
  assert.doesNotMatch(ran.stderr, /versions differ/);
  assert.equal(fire(p.wt, "shell-traps", bash("sleep 5")).status, 2, "the copy's shell-traps ran");
});

test("hooks on the dev pin: no current.json in this clone is refused, naming /trickster:update", { timeout: 240000 }, (t) => {
  const p = devProject(t);
  saveVersion(p.main, PIN);
  const ran = fire(p.wt, "shell-traps", bash("git commit -m x"));
  assert.equal(ran.status, 2, ran.stderr);
  assert.ok(ran.stderr.includes("no version is installed in this clone: type /trickster:update"), ran.stderr);
});

test("hooks on the release channel: a plugin older than the pin is refused as today (no reload warning)", { timeout: 240000 }, (t) => {
  const p = project(t, { config: minimalConfig({ trickster: NEWER, channel: "release" }) });
  saveVersion(p.main, NEWER);
  const ran = fire(p.wt, "shell-traps", bash("git commit -m x"));
  assert.equal(ran.status, 2, ran.stderr);
  assert.match(ran.stderr, /versions differ/);
});

test("the fix line and the git hooks' lines name the version from current.json, never vdev", { timeout: 240000 }, async (t) => {
  const missing = devProject(t);
  setCurrent(missing.main, NEWER); // no copy of it saved: a problem whose fix line names the version
  const ran = fire(missing.wt, "shell-traps", bash("git commit -m x"));
  assert.equal(ran.status, 2, ran.stderr);
  assert.ok(ran.stderr.includes(`v${NEWER}`), ran.stderr);
  assert.doesNotMatch(ran.stderr, /vdev/);
  const p = devProject(t);
  saveVersion(p.main, PIN);
  setCurrent(p.main, PIN);
  const lines = [];
  const { installGitHooks } = require(path.join(ROOT, "scripts", "lib", "git-hooks.js"));
  assert.equal(await installGitHooks(p.wt, { out: (line) => lines.push(line) }), true);
  assert.ok(lines.some((line) => line.includes(`the pinned copy v${PIN}`)), lines.join("\n"));
  assert.doesNotMatch(lines.join("\n"), /vdev/);
});

// ---------- 5. the shim, update --latest, setup

test("the shim on the dev pin runs pkg/v<current.json's version>/bin/trickster.js", { timeout: 240000 }, (t) => {
  const p = devProject(t);
  const copy = saveCopy(p.main, { change: (dir) => fs.writeFileSync(path.join(dir, "bin", "trickster.js"), 'console.log("PINNED-COPY " + process.argv.slice(2).join(" "));') });
  assert.equal(path.basename(copy), `v${PIN}`);
  setCurrent(p.main, PIN);
  const ran = spawnSync(process.execPath, [path.join(ROOT, "scripts", "install", "shim-run.js"), "story", "list"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(ran.stdout, /PINNED-COPY story list/);
});

test("update --latest with nothing newer says so and changes nothing (no claude call)", { timeout: 240000 }, (t) => {
  const p = devProject(t);
  const current = setCurrent(p.main, PIN);
  const claude = claudeHome(t, { main: p.main, to: NEWER });
  const files = [path.join(p.main, "trickster.config.json"), current, path.join(p.main, ".claude", "settings.json")];
  const before = files.map(bytes);
  const ran = cli(ROOT, p.main, ["update", "--latest", "--source", tagRepo(t, ["v0.0.1", `v${PIN}`])], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.ok(ran.stdout.includes(`On trickster ${PIN}, the newest.`), ran.stdout);
  assert.deepEqual(files.map(bytes), before, "the config, current.json and the settings unchanged");
  assert.deepEqual(claude.calls(), []);
});

test("update --latest in a release project never takes a dev tag", { timeout: 240000 }, (t) => {
  const p = project(t, { config: minimalConfig({ trickster: "0.1.3", channel: "release" }) });
  const claude = claudeHome(t, { main: p.main, from: "0.1.3", to: "0.1.4-dev.1" });
  const config = bytes(path.join(p.main, "trickster.config.json"));
  const ran = cli(ROOT, p.main, ["update", "--latest", "--source", tagRepo(t, ["v0.1.3", "v0.1.4-dev.1"])], claude.env);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.ok(ran.stdout.includes("On trickster 0.1.3, the newest."), ran.stdout);
  assert.doesNotMatch(ran.stdout + ran.stderr, /0\.1\.4-dev\.1/);
  assert.ok(bytes(path.join(p.main, "trickster.config.json")).equals(config));
  assert.deepEqual(claude.calls(), []);
});

test("a re-run of setup on the dev channel keeps channel dev and follows branch main", { timeout: 240000 }, (t) => {
  const p = project(t, { config: devConfig({ project: { name: "shop" } }) });
  setCurrent(p.main, PIN);
  const answers = { project: { name: "shop", clone: "a" }, branches: { base: "main", live: "main" }, lanes: [], extras: { codex: false } };
  const lines = [];
  const code = require(path.join(ROOT, "scripts", "install", "setup.js")).apply(p.main, answers, { out: (line) => lines.push(line), err: (line) => lines.push(line) });
  assert.equal(code, 0, lines.join("\n"));
  assert.deepEqual([read(path.join(p.main, "trickster.config.json")).channel, read(path.join(p.main, "trickster.config.json")).trickster], ["dev", undefined]);
  const source = read(path.join(p.main, ".claude", "settings.json")).extraKnownMarketplaces.trickster.source;
  assert.equal(source.ref, "main", JSON.stringify(source));
});

// ---------- #762: the installed plugin's own version picks the channel a first setup writes

function setupWith(p, plugin) {
  const file = path.join(p.dir, "answers é.json");
  fs.writeFileSync(file, JSON.stringify({ project: { name: "shop", clone: "a" }, branches: { base: "main", live: "main" }, lanes: [], extras: { codex: false } }));
  const ran = cli(plugin, p.main, ["setup", "--answers", file]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  return ran.stdout;
}
const configOf = (p) => read(path.join(p.main, "trickster.config.json"));

test("setup on a dev version writes the dev channel and says so, so update saves the pinned copy", { timeout: 180000 }, (t) => {
  const p = project(t, { config: null });
  const plugin = devPackage(t, "9.0.0-dev.1");
  const summary = setupWith(p, plugin);
  assert.deepEqual([configOf(p).channel, configOf(p).trickster], ["dev", undefined], summary);
  assert.equal(read(path.join(p.main, ".claude", "settings.json")).extraKnownMarketplaces.trickster.source.ref, "main");
  assert.match(summary, /channel[^\n]*\bdev\b|\bdev\b[^\n]*channel/i);
  const update = cli(plugin, p.main, ["update", "--source", plugin]);
  assert.equal(update.status, 0, update.stdout + update.stderr);
  assert.equal(currentOf(p.main).version, "9.0.0-dev.1");
});

test("setup on a release version writes channel stable and the version as the floor", { timeout: 120000 }, (t) => {
  const p = project(t, { config: null });
  setupWith(p, packageAt(temp(t), "9.0.0"));
  assert.deepEqual([configOf(p).channel, configOf(p).minVersion, configOf(p).trickster], ["stable", "9.0.0", undefined]);
});

test("a re-run of setup on a dev version writes the dev channel into a config that holds none", { timeout: 120000 }, (t) => {
  const p = project(t, { config: JSON.stringify({ version: 3, trickster: "9.0.0-dev.1" }) });
  setupWith(p, packageAt(temp(t), "9.0.0-dev.1"));
  assert.deepEqual([configOf(p).channel, configOf(p).trickster], ["dev", undefined]);
});

test("a re-run of setup keeps the channel the config holds, whatever the plugin's version", { timeout: 120000 }, (t) => {
  for (const [version, channel] of [["9.0.0-dev.1", "release"], ["9.0.0", "dev"]]) {
    const p = project(t, { config: JSON.stringify({ version: 3, trickster: channel === "dev" ? "dev" : "9.0.0", channel }) });
    setupWith(p, packageAt(temp(t), version));
    assert.equal(configOf(p).channel, channel === "release" ? "stable" : channel, version); // "release" is the old name of stable
  }
});
