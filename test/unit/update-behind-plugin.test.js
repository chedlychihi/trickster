// A plugin newer than the pinned copy (an update that failed halfway) never blocks the clone
// (docs/features/install-and-update.md, Test plan 3 and 4; story #429). Fakes only: a temp project, copies saved by the
// dev-pin helpers; the hook stub runs as a child, never the real claude.
// 3: no exact version in the config: the copy runs, `inspect` says `behind`, the session is told once.
// 4: one row per unchanged refusal: each still exit 2 on `git commit`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT, PIN } = require("../helpers/project");
const { saveVersion, setCurrent, packageAt, NEWER } = require("../helpers/dev-pin");
const { inspect, hashDir } = require(path.join(ROOT, "hooks", "pinned.js"));

const OLDER = "0.0.1-dev.1";
const devConfig = (extra = {}) => JSON.stringify({ version: 3, trickster: "dev", channel: "dev", branches: { base: "main" }, ...extra }, null, 2);
const bash = (command) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
const prompt = (session_id) => ({ hook_event_name: "UserPromptSubmit", session_id, prompt: "hello" });
const fire = (cwd, name, payload) => spawnSync(process.execPath, [path.join(ROOT, "hooks", "pinned.js"), name], {
  cwd, input: JSON.stringify(payload), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
});
const NOTICE = (pin) => `trickster: the update to ${PIN} did not finish; the hooks run ${pin}. Type /trickster:update`;

/** A dev clone whose plugin (this package, PIN) is newer than its saved copy OLDER */
function behind(t, config = devConfig()) {
  const p = project(t, { config });
  saveVersion(p.main, OLDER);
  setCurrent(p.main, OLDER);
  return p;
}

// ---------- 3. the copy runs

test("a plugin newer than the pin in a clone with no exact version: inspect names the copy and `behind`", { timeout: 60000 }, (t) => {
  const p = behind(t);
  const found = inspect(p.wt);
  assert.equal(found.problem, undefined, found.problem);
  assert.equal(found.pin, OLDER);
  assert.equal(found.behind, PIN);
  assert.ok(found.dir.endsWith(`v${OLDER}`) && found.sha, JSON.stringify(found));
});

test("a plugin newer than the pin: a guarded commit passes through the copy's hooks", { timeout: 60000 }, (t) => {
  const p = behind(t);
  assert.equal(fire(p.wt, "shell-traps", bash("git commit -m x")).status, 0, "a commit is no longer refused");
  assert.equal(fire(p.wt, "shell-traps", bash("sleep 5")).status, 2, "the copy's shell-traps ran");
});

test("a plugin newer than the pin: the session is told the update did not finish, once per session", { timeout: 60000 }, (t) => {
  const p = behind(t);
  const said = (session) => {
    const ran = fire(p.wt, "guided-collab", prompt(session));
    assert.equal(ran.status, 0, ran.stderr);
    return ran.stdout.trim() ? JSON.parse(ran.stdout).hookSpecificOutput.additionalContext : "";
  };
  assert.ok(said("session é 1").includes(NOTICE(OLDER)), "the first prompt is told");
  assert.ok(!said("session é 1").includes(NOTICE(OLDER)), "the second prompt of that session: no line");
  assert.ok(said("session é 2").includes(NOTICE(OLDER)), "another session is told once too");
});

// ---------- 4. the unchanged refusals

const commit = (p) => fire(p.wt, "shell-traps", bash("git commit -m x"));
const refused = (p, pattern) => {
  const ran = commit(p);
  assert.equal(ran.status, 2, ran.stderr);
  assert.match(ran.stderr, pattern);
};

test("a config that names an exact version still refuses a newer plugin", { timeout: 60000 }, (t) => {
  const p = project(t, { config: minimalConfig({ trickster: OLDER, channel: "release" }) });
  saveVersion(p.main, OLDER);
  refused(p, /versions differ/);
});

test("a missing copy still refuses", { timeout: 60000 }, (t) => {
  const p = project(t, { config: devConfig() });
  setCurrent(p.main, OLDER);
  refused(p, /is missing/);
});

test("a changed copy (SHA differs) still refuses", { timeout: 60000 }, (t) => {
  const p = behind(t);
  fs.appendFileSync(path.join(p.main, ".trickster", "pkg", `v${OLDER}`, "package.json"), "\n ");
  refused(p, /SHA check/);
});

test("a copy whose package version is not the pin still refuses", { timeout: 60000 }, (t) => {
  const p = project(t, { config: devConfig() });
  const copy = packageAt(path.join(p.main, ".trickster", "pkg", `v${OLDER}`), "0.0.2-dev.5");
  fs.writeFileSync(path.join(p.main, ".trickster", "pkg", `v${OLDER}.json`), JSON.stringify({ version: OLDER, commit: "0".repeat(40), sha256: hashDir(copy) }));
  setCurrent(p.main, OLDER);
  refused(p, /versions differ/);
});

test("a pin below minVersion still refuses", { timeout: 60000 }, (t) => {
  const p = behind(t, devConfig({ minVersion: NEWER }));
  refused(p, /below minVersion/);
});

test("a config of a format newer than the copy reads still refuses", { timeout: 60000 }, (t) => {
  const p = behind(t, devConfig({ version: 999 }));
  refused(p, /newer than trickster/);
});

test("a state of a format newer than the copy reads still refuses", { timeout: 60000 }, (t) => {
  const p = behind(t);
  fs.writeFileSync(path.join(p.main, ".trickster", "format.json"), JSON.stringify({ format: 999, version: PIN }));
  refused(p, /migrated to format 999/);
});
