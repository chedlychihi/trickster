// #337 (docs/features/install-and-update.md, Test plan): "type /reload-plugins" shows only when the new version changed what a
// running session loads (skills/, agents/, hooks/, plugin.json without its version, .mcp.json).
// Interfaces the tests fix: scripts/lib/reload-needed.js `reloadNeeded(stateDir, from, to)` -> { needed, area } with area one of
// skills, agents, hooks, plugin, unknown; the texts `(<area> changed)` and `no reload needed for this update` (spec "Contract").
// Fake pinned copies in temp folders (spaces, non-ASCII letters); no network, no real claude.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project } = require("../helpers/project");
const { NEWER, packageAt, temp, setCurrent, claudeHome, tagRepo } = require("../helpers/dev-pin");
const { storyProject } = require("../helpers/story-mgmt");
const { scene, real, PRIOR } = require("../helpers/update-finishes");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: a missing module fails its test only
const put = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
const MID = "0.1.4-dev.90"; // a version between PIN and NEWER for the chain

// ---------- 1. the compare (pure: small fake copies)

const PLUGIN = (extra = {}) => JSON.stringify({ name: "trickster", version: "1.0.0", description: "d", ...extra }, null, 2);
/** <state>/pkg/v1.0.0 and v1.0.1 with the same small tree; `change(copy)` edits the second */
function pair(t, change) {
  const state = temp(t, "reload état é ");
  for (const v of ["1.0.0", "1.0.1"]) {
    const dir = path.join(state, "pkg", `v${v}`);
    put(dir, "skills/a/SKILL.md", "skill a\n"); put(dir, "agents/b.md", "agent b\n"); put(dir, "hooks/hooks.json", "{}\n");
    put(dir, "hooks/pinned.js", "// stub\n"); put(dir, "scripts/x.js", "// script\n"); put(dir, ".mcp.json", "{}\n");
    put(dir, ".claude-plugin/plugin.json", PLUGIN({ version: v }));
  }
  change(path.join(state, "pkg", "v1.0.1"));
  return state;
}
const needed = (state) => lib("lib", "reload-needed.js").reloadNeeded(state, "1.0.0", "1.0.1");

test("a scripts-only diff and a version-only plugin.json diff need no reload", { timeout: 240000 }, (t) => {
  assert.equal(needed(pair(t, (dir) => put(dir, "scripts/x.js", "// changed script\n"))).needed, false);
  assert.equal(needed(pair(t, () => {})).needed, false, "only plugin.json's version differs");
  assert.equal(needed(pair(t, (dir) => put(dir, ".claude-plugin/plugin.json", `${PLUGIN({ version: "1.0.1" })}\n\n`))).needed, false, "plugin.json compares as parsed JSON, not bytes");
});

test("a changed, added or removed file in a watched place needs a reload, naming the area", { timeout: 240000 }, (t) => {
  const cases = [
    ["skills", (dir) => put(dir, "skills/a/SKILL.md", "skill a, changed\n")],
    ["skills", (dir) => put(dir, "skills/new/SKILL.md", "added\n")],
    ["skills", (dir) => fs.rmSync(path.join(dir, "skills", "a"), { recursive: true })],
    ["agents", (dir) => put(dir, "agents/b.md", "agent b, changed\n")],
    ["hooks", (dir) => put(dir, "hooks/hooks.json", '{"hooks":{}}\n')],
    ["hooks", (dir) => put(dir, "hooks/pinned.js", "// stub, changed\n")],
    ["plugin", (dir) => put(dir, ".claude-plugin/plugin.json", PLUGIN({ version: "1.0.1", description: "other" }))],
    ["plugin", (dir) => put(dir, ".mcp.json", '{"mcpServers":{}}\n')],
  ];
  for (const [area, change] of cases) {
    const got = needed(pair(t, change));
    assert.deepEqual([got.needed, got.area], [true, area], `${area}: ${change}`);
  }
});

test("two changed areas name the first in the fixed order (skills, agents, hooks, plugin)", { timeout: 240000 }, (t) => {
  const state = pair(t, (dir) => { put(dir, "hooks/hooks.json", '{"x":1}\n'); put(dir, ".mcp.json", '{"y":1}\n'); put(dir, "agents/b.md", "changed\n"); });
  assert.equal(needed(state).area, "agents");
  const both = pair(t, (dir) => { put(dir, ".mcp.json", '{"y":1}\n'); put(dir, "skills/a/SKILL.md", "changed\n"); });
  assert.equal(needed(both).area, "skills");
});

test("a missing old or new copy (pruned by trimVersions too) counts as needed, area unknown", { timeout: 240000 }, (t) => {
  const state = pair(t, () => {});
  fs.rmSync(path.join(state, "pkg", "v1.0.0"), { recursive: true });
  const old = needed(state);
  assert.deepEqual([old.needed, old.area], [true, "unknown"]);
  const none = lib("lib", "reload-needed.js").reloadNeeded(temp(t, "reload état é "), "1.0.0", "1.0.1");
  assert.deepEqual([none.needed, none.area], [true, "unknown"]);
});

// ---------- 2. the hooks: TRICKSTER_LOADED from hooks/pinned.js, the first prompt, the chain

const devConfig = () => JSON.stringify({ version: 3, trickster: "dev", channel: "dev", branches: { base: "main" } }, null, 2);
const { hashDir } = require(path.join(ROOT, "hooks", "pinned.js"));
/** What `update` leaves for `version` in <main>/.trickster/pkg: this package at that version, `change(copy)` applied before the SHA record */
function save(main, version, change) {
  const copy = packageAt(path.join(main, ".trickster", "pkg", `v${version}`), version);
  if (change) change(copy);
  fs.writeFileSync(path.join(main, ".trickster", "pkg", `v${version}.json`), JSON.stringify({ version, commit: "0".repeat(40), sha256: hashDir(copy) }));
  return copy;
}
const addSkill = (copy) => put(copy, "skills/reload-test/SKILL.md", "a new skill\n");
const prompt = (session_id) => ({ hook_event_name: "UserPromptSubmit", session_id, prompt: "hello" });
// the plugin that runs here is this package at PIN (hooks/pinned.js reads ../.claude-plugin/plugin.json): the loaded version
const fire = (cwd, payload) => spawnSync(process.execPath, [path.join(ROOT, "hooks", "pinned.js"), "guided-collab"], {
  cwd, input: JSON.stringify(payload), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd, TRICKSTER_RELOAD: undefined, TRICKSTER_LOADED: undefined },
});
const said = (p, session) => {
  const ran = fire(p.wt, prompt(session));
  assert.equal(ran.status, 0, ran.stderr);
  return ran.stdout.trim() ? JSON.parse(ran.stdout).hookSpecificOutput.additionalContext : "";
};

test("first prompt after a scripts-only update: no reload line; after a skill change: the line names skills, once per session", { timeout: 240000 }, (t) => {
  const quiet = project(t, { config: devConfig() });
  save(quiet.main, PIN); save(quiet.main, NEWER); setCurrent(quiet.main, NEWER);
  assert.doesNotMatch(said(quiet, "session é 1"), /reload-plugins/, "scripts-only: nothing to reload");

  const loud = project(t, { config: devConfig() });
  save(loud.main, PIN); save(loud.main, NEWER, addSkill); setCurrent(loud.main, NEWER);
  assert.match(said(loud, "session é 1"), /type \/reload-plugins \(skills changed\)/);
  assert.doesNotMatch(said(loud, "session é 1"), /reload-plugins/, "the same pair in the same session: said once");
  assert.match(said(loud, "session é 2"), /reload-plugins/, "another session is told too");
});

test("an old copy missing: the first prompt says reload, area unknown", { timeout: 240000 }, (t) => {
  const p = project(t, { config: devConfig() });
  save(p.main, NEWER); setCurrent(p.main, NEWER); // no copy of the loaded PIN
  const line = said(p, "session é 1");
  assert.match(line, /type \/reload-plugins/);
  assert.match(line, /unknown/);
});

test("a chain: a skill update, then a scripts-only one, the owner never reloaded: the next prompt still says reload", { timeout: 240000 }, (t) => {
  const p = project(t, { config: devConfig() });
  save(p.main, PIN); save(p.main, MID, addSkill); save(p.main, NEWER, addSkill); // MID -> NEWER changes only the version
  setCurrent(p.main, NEWER);
  assert.match(said(p, "session é 1"), /type \/reload-plugins \(skills changed\)/, "the loaded PIN against the pin NEWER, not MID against NEWER");
});

test("session start (orchestrate): a scripts-only gap prints no reload line, a skill gap prints it with the area", { timeout: 240000 }, (t) => {
  const run = (p) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "orchestrate"], {
    cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: ghFile(p), TRICKSTER_RELOAD: NEWER, TRICKSTER_LOADED: PIN },
  });
  const ghFile = (p) => { const file = path.join(p.dir, "gh.json"); fs.writeFileSync(file, "[]"); fs.writeFileSync(`${file}.issues`, "[]"); return file; };
  const quiet = storyProject(t);
  save(quiet.main, PIN); save(quiet.main, NEWER);
  const none = run(quiet);
  assert.equal(none.status, 0, none.stderr);
  assert.doesNotMatch(none.stdout, /reload-plugins/);
  const loud = storyProject(t);
  save(loud.main, PIN); save(loud.main, NEWER, addSkill);
  const some = run(loud);
  assert.equal(some.status, 0, some.stderr);
  assert.match(some.stdout, /reload-plugins.*skills changed|skills changed.*reload-plugins/);
});

// ---------- 3. the update-time line and the rollback

test("update --latest: a scripts-only update says no reload needed for this update; a skill change says reload with the area", { timeout: 240000 }, (t) => {
  const go = (change) => {
    const p = project(t, { config: devConfig() });
    save(p.main, PIN); save(p.main, NEWER, change); setCurrent(p.main, PIN);
    const claude = claudeHome(t, { main: p.main, from: PIN, to: NEWER });
    const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--latest", "--source", tagRepo(t, [`v${PIN}`, `v${NEWER}`])], {
      cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...claude.env },
    });
    assert.equal(ran.status, 0, ran.stdout + ran.stderr);
    return ran.stdout.split(/\r?\n/).filter((line) => line.trim()).at(-1);
  };
  assert.equal(go(null), `Updated to ${NEWER}: no reload needed for this update`);
  assert.equal(go(addSkill), `Updated to ${NEWER}: type /reload-plugins (skills changed)`);
});

/** The PATH of a session that loaded plugin `version` (none given: a terminal without the plugin) */
const session = (version) => ({ PATH: [...process.env.PATH.split(path.delimiter).filter((one) => !/[\\/]plugins[\\/]cache[\\/]trickster[\\/]/.test(one)),
  ...(version ? [path.join(os.homedir(), ".claude", "plugins", "cache", "trickster", "trickster", version, "bin")] : [])].join(path.delimiter) });

test("the update from the chat ends by saying whether the loaded plugin needs a reload", { timeout: 240000 }, (t) => {
  const last = (ran) => { assert.equal(ran.status, 0, ran.text); return ran.lines.filter((line) => line.trim()).at(-1); };
  const same = real(t);
  assert.equal(last(same.update(["--from-chat", PIN], session(PIN))), `Updated to ${PIN}: no reload needed for this update`);
  const behind = real(t); // the command's own code is PIN already (the PATH shim runs the pinned copy), the session loaded PRIOR
  save(behind.main, PRIOR, addSkill);
  assert.equal(last(behind.update(["--from-chat", PIN], session(PRIOR))), `Updated to ${PIN}: type /reload-plugins (skills changed)`);
  assert.equal(last(real(t).update(["--from-chat", PIN], session())), `Updated to ${PIN}: type /reload-plugins (unknown changed)`, "no loaded plugin found: never 'no reload needed'");
  const late = scene(t, { to: "0.3.0-dev.3" }); // newer than the one asked for
  assert.match(last(late.update(["--from-chat", "0.3.0-dev.2"])), /^Updated to 0\.3\.0-dev\.3: /);
  const failed = scene(t, { moves: false, extra: { FAKE_CLAUDE_FAIL: "install" } }).update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(failed.status, 1, failed.text);
  assert.doesNotMatch(failed.text, /^Updated to /m);
});

test("update --rollback compares the current copy to the previous one the same way", { timeout: 240000 }, (t) => {
  const go = (change) => {
    const p = project(t, { config: devConfig() });
    save(p.main, PIN); save(p.main, NEWER, change);
    fs.writeFileSync(path.join(p.main, ".trickster", "pkg", "current.json"), JSON.stringify({ version: NEWER, at: new Date().toISOString(), previous: PIN }));
    const lines = [];
    const code = lib("install", "update-parts.js").rollbackNow(p.wt, { out: (line) => lines.push(line) });
    assert.equal(code, 0, lines.join("\n"));
    return lines.at(-1);
  };
  assert.equal(go(null), `Rolled back to ${PIN}: no reload needed for this update`);
  assert.equal(go(addSkill), `Rolled back to ${PIN}: type /reload-plugins (skills changed)`);
});
