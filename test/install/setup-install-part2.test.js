// Setup and install, part 2 (docs/features/install-and-update.md, Flow 3-4, Test plan): update from chat (the plugin lines in
// the main checkout, in order, through a fake `claude` script) and the PATH shim (a fake registry; never the real
// HKCU, user PATH or `claude`). Interfaces the tests fix (the spec leaves the names to the build):
//   scripts/install/plugin-update.js  updateFromChat(cwd, { version, claude: [cmd, ...prefix], home, runUpdate(cwd), out }) -> exit code
//   scripts/install/shim.js           installShim({ home, platform, registry, broadcast }) and removeShim(same) -> { file, dir }
//   registry: { get() -> { value, type } | null, set(value, type) }, the user `Path` under HKCU\Environment
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, saveCopy, PIN, ROOT, gitIn, minimalConfig, DEV_CHANNEL } = require("../helpers/project");
const { tagRepo } = require("../helpers/dev-pin");
const { OWNER } = require(path.join(ROOT, "hooks", "pinned.js"));

const FAKE = path.join(__dirname, "..", "helpers", "fake-claude.js");
const real = (dir) => fs.realpathSync.native(dir).toLowerCase();
const temp = (t, prefix = "trickster é ü ") => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};


// ---------- update from chat

/** The fake claude wired in: its log, its state, and the env it reads (restored after the test) */
function chatSetup(t, { moves, installed = [], extraEnv = {} }) {
  const p = project(t);
  const home = temp(t);
  const files = { log: path.join(home, "calls.jsonl"), state: path.join(home, "state.json") };
  fs.writeFileSync(files.state, JSON.stringify({ version: "0.0.1", target: PIN, moves }));
  fs.writeFileSync(files.log, "");
  fs.mkdirSync(path.join(home, ".claude", "plugins"), { recursive: true });
  fs.writeFileSync(path.join(home, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "trickster@trickster": [{ scope: "project", projectPath: p.main, version: "0.0.1" }, ...installed.map((projectPath) => ({ scope: "project", projectPath, version: "0.0.1" }))] } }));
  const env = { TRICKSTER_SOURCE: tagRepo(t, [`v${PIN}`]), ...extraEnv, FAKE_CLAUDE_RECORDS: path.join(home, ".claude", "plugins", "installed_plugins.json"), FAKE_CLAUDE_LOG: files.log, FAKE_CLAUDE_STATE: files.state, FAKE_CLAUDE_SETTINGS: path.join(p.main, ".claude", "settings.json") };
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const entries = () => fs.readFileSync(files.log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((one) => one.args[1] !== "list");
  const said = [];
  const updates = [];
  const runUpdate = (cwd) => { updates.push({ cwd, after: entries().length }); return 0; };
  const go = (from) => require(path.join(ROOT, "scripts", "install", "plugin-update.js")).updateFromChat(from, { version: PIN, claude: [process.execPath, FAKE], home, runUpdate, out: (line) => said.push(line) });
  const records = (list) => fs.writeFileSync(env.FAKE_CLAUDE_RECORDS, JSON.stringify({ version: 2, plugins: { "trickster@trickster": list } }));
  return { p, home, entries, updates, go, said, records };
}

const lines = (calls) => calls.map((one) => one.args.join(" "));
const UPDATE = ["plugin marketplace update trickster", "plugin update trickster@trickster"];

test("update from chat, run from a worktree: the marketplace and plugin update in the main checkout, then trickster update", (t) => {
  const c = chatSetup(t, { moves: true });
  assert.equal(c.go(c.p.wt), 0);
  const calls = c.entries();
  assert.deepEqual(lines(calls), UPDATE, "no remove/add/install when the version moved");
  for (const call of calls) assert.equal(real(call.cwd), real(c.p.main), `${call.args.join(" ")} ran in ${call.cwd}`);
  assert.equal(calls[0].ref, "stable", "the marketplace ref in the main checkout's settings moves before the first claude line");
  assert.equal(c.updates.length, 1);
  assert.equal(real(c.updates[0].cwd), real(c.p.main), "trickster update runs in the main checkout");
  assert.equal(c.updates[0].after, calls.length, "trickster update runs last");
});

test("update from chat: when the version did not move, remove --scope project, add at the tag, install, then trickster update", (t) => {
  const c = chatSetup(t, { moves: false });
  assert.equal(c.go(c.p.wt), 0);
  const calls = c.entries();
  assert.deepEqual(lines(calls), [...UPDATE,
    "plugin marketplace remove trickster --scope project",
    `plugin marketplace add ${OWNER}/trickster#stable --scope project --sparse .claude-plugin agents bin hooks rules scripts skills`,
    "plugin install trickster@trickster --scope project"]);
  for (const call of calls) assert.equal(real(call.cwd), real(c.p.main));
  for (const call of calls.filter((one) => one.args.includes("remove"))) assert.ok(call.args.includes("--scope") && call.args.includes("project"), "remove never runs without --scope project");
  assert.equal(c.updates.length, 1);
  assert.equal(c.updates[0].after, calls.length, "trickster update runs after the reinstall");
});

test("update from chat: a stale install record for a worktree is uninstalled from that worktree first, its settings restored", (t) => {
  const outside = temp(t, "other project ");
  const c = chatSetup(t, { moves: true });
  const record = { permissions: { allow: ["Read"] }, enabledPlugins: { "trickster@trickster": true } };
  const file = path.join(c.p.wt, ".claude", "settings.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(record, null, 2));
  gitIn(c.p.wt, "add", "-A");
  gitIn(c.p.wt, "commit", "-q", "-m", "settings");
  // the plugin list names the worktree and a folder that is no worktree of this repository
  fs.writeFileSync(path.join(c.home, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "trickster@trickster": [
    { scope: "project", projectPath: c.p.main, version: "0.0.1" }, { scope: "project", projectPath: c.p.wt, version: "0.0.1" }, { scope: "project", projectPath: outside, version: "0.0.1" }] } }));
  assert.equal(c.go(c.p.main), 0);
  const calls = c.entries();
  assert.deepEqual(lines(calls), ["plugin uninstall trickster@trickster --scope project", ...UPDATE], "one uninstall, before the update lines");
  assert.equal(real(calls[0].cwd), real(c.p.wt), "uninstalled from the worktree's own folder");
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), record, "the worktree's tracked settings are back");
  assert.equal(gitIn(c.p.wt, "diff", "--ignore-cr-at-eol", "--stat").trim(), "", "nothing left changed in the worktree");
});

// ---------- #316: every install record on the target (docs/features/install-and-update.md, "Fix #316")

const rec = (scope, projectPath, version, more = {}) => ({ scope, projectPath, version, ...more });
const UNINSTALL = (scope) => `plugin uninstall trickster@trickster --scope ${scope}`;

test("update from chat (#316): a worktree's local record is uninstalled with --scope local, from that worktree", (t) => {
  const c = chatSetup(t, { moves: true });
  c.records([rec("project", c.p.main, "0.0.1"), rec("local", c.p.wt, "0.0.1")]);
  assert.equal(c.go(c.p.main), 0, c.said.join(" | "));
  const calls = c.entries();
  assert.deepEqual(lines(calls), [UNINSTALL("local"), ...UPDATE]);
  assert.equal(real(calls[0].cwd), real(c.p.wt), "uninstalled from the worktree's own folder");
});

test("update from chat (#316): a main project record on an older version beside a local one on the target is uninstalled with --scope project, settings stay clean", (t) => {
  const c = chatSetup(t, { moves: true });
  c.records([rec("project", c.p.main, "0.0.1", { stuck: true }), rec("local", c.p.main, PIN)]);
  assert.equal(c.go(c.p.main), 0, c.said.join(" | "));
  const calls = c.entries();
  assert.deepEqual(lines(calls), [...UPDATE, UNINSTALL("project")], "the older record goes after the update");
  assert.equal(real(calls[2].cwd), real(c.p.main), "uninstalled from the main checkout");
  const settings = JSON.parse(fs.readFileSync(path.join(c.p.main, ".claude", "settings.json"), "utf8"));
  assert.equal(settings.extraKnownMarketplaces?.trickster?.source?.ref, "stable", "the uninstall's edit of the tracked settings is undone");
  assert.equal(c.updates.length, 1);
});

test("update from chat (#316): an uninstall that does nothing ends with the FAIL line, exit 1, and trickster update does not run", (t) => {
  const c = chatSetup(t, { moves: true, extraEnv: { FAKE_CLAUDE_KEEP: "1" } });
  c.records([rec("project", c.p.main, "0.0.1", { stuck: true }), rec("local", c.p.main, PIN)]);
  assert.equal(c.go(c.p.main), 1);
  assert.ok(c.said.includes(`FAIL install record project is on 0.0.1, not ${PIN}`), c.said.join(" | "));
  assert.equal(c.updates.length, 0, "the pinned copy is not saved");
});

test("update from chat (#316): one record already on the target is left alone: no uninstall", (t) => {
  const c = chatSetup(t, { moves: true });
  c.records([rec("project", c.p.main, PIN)]);
  assert.equal(c.go(c.p.main), 0, c.said.join(" | "));
  assert.deepEqual(lines(c.entries()), UPDATE);
});

test("update from chat (#316): a user-scope record alone on the target counts: exit 0, no uninstall", (t) => {
  const c = chatSetup(t, { moves: true });
  c.records([{ scope: "user", version: PIN }]);
  assert.equal(c.go(c.p.main), 0, c.said.join(" | "));
  assert.deepEqual(lines(c.entries()), UPDATE);
});

test("update from chat (#316): a user-scope record on the target beside an older main record: the main one is uninstalled, the user one kept", (t) => {
  const c = chatSetup(t, { moves: true });
  c.records([rec("project", c.p.main, "0.0.1", { stuck: true }), { scope: "user", version: PIN }]);
  assert.equal(c.go(c.p.main), 0, c.said.join(" | "));
  assert.deepEqual(lines(c.entries()), [...UPDATE, UNINSTALL("project")]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(c.home, ".claude", "plugins", "installed_plugins.json"), "utf8")).plugins["trickster@trickster"], [{ scope: "user", version: PIN }]);
});

