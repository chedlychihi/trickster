// Phase 2 (docs/specs/trickster.md, Order 2): the config loader and its schema (unknown keys and bad types refused,
// naming the key), branch names from the config (dev -> main by default, a single main allowed), the orchestration
// modes, the owner, retention, the source and usage-limit helpers, a child that never outlives its parent, the Claude
// Code deny list, and the git safety hooks (pre-commit, pre-merge-commit, pre-push) that read the branches from the
// config and fail closed. The state files themselves: test/journeys/state.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, minimalConfig, project, saveCopy, gitIn, tryGit, killIfOurs } = require("./helpers/project");

// Required inside each test: a module not built yet fails its own tests, never the whole file
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const CLI = path.join(ROOT, "bin", "trickster.js");
const cli = (args, options = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", windowsHide: true, ...options });
const valid = (extra = {}) => ({ version: 1, trickster: PIN, ...extra });
const errorsOf = (raw) => lib("config").validateConfig(raw);
const DAY = 24 * 3600e3;

// --- the config loader -------------------------------------------------------------------------------------------

test("a minimal config gets every default", () => {
  const config = lib("config").withDefaults(valid());
  assert.deepEqual(config.branches, { base: "dev", live: "main", protected: ["main", "dev"], prefixes: ["feature", "fix", "chore", "docs"] });
  assert.deepEqual(config.state, { dir: ".trickster", retentionDays: 30 });
  assert.equal(config.work?.default, "normal");
  assert.equal(config.dashboard.port, null); // #1065: the port is derived per clone
  assert.equal(config.prGate.status, "local checks");
  assert.deepEqual(config.lanes, []);
  assert.deepEqual(config.extensions, []);
  assert.equal(config.trickster, PIN);
});

test("the spec's example config is valid", () => {
  const spec = fs.readFileSync(path.join(ROOT, "docs", "specs", "trickster.md"), "utf8");
  const jsonc = /```jsonc\r?\n([\s\S]+?)```/.exec(spec)[1];
  // the example's comments: `//` to the line end, outside strings
  const json = jsonc.split(/\r?\n/).map((line) => line.replace(/^((?:[^"/]|"(?:[^"\\]|\\.)*")*)\/\/.*$/, "$1")).join("\n");
  assert.deepEqual(errorsOf(JSON.parse(json)), []);
});

test("loadConfig reads a BOM and CRLF config from the project root; no config: null", (t) => {
  const { loadConfig } = lib("config");
  const p = project(t, { config: `\uFEFF{\r\n  "version": 1,\r\n  "trickster": "${PIN}",\r\n  "modes": { "default": "Night" }\r\n}\r\n` });
  assert.equal(loadConfig(p.main).work?.default, "normal", "Away is time-boxed, never a default: Night reads as normal");
  const bare = project(t, { config: null });
  assert.equal(loadConfig(bare.main), null);
});

test("unknown keys are refused, naming the key path", () => {
  assert.deepEqual(errorsOf(valid({ branchez: {} })), ["branchez: unknown key"]);
  assert.deepEqual(errorsOf(valid({ branches: { bse: "dev" } })), ["branches.bse: unknown key"]);
  assert.deepEqual(errorsOf(valid({ lanes: [{ name: "unit", command: "npm test", files: ["src/**"], comand: "x" }] })), ["lanes[0].comand: unknown key"]);
  assert.deepEqual(errorsOf(valid({ state: { dir: ".trickster", keepDays: 3 } })), ["state.keepDays: unknown key"]);
});

test("bad types are refused, naming the key and what it must be", () => {
  const one = (raw, key) => {
    const errors = errorsOf(raw);
    assert.equal(errors.length, 1, JSON.stringify(errors));
    assert.ok(errors[0].startsWith(`${key}: `), errors[0]);
    return errors[0];
  };
  assert.match(one(valid({ dashboard: { port: "7777" } }), "dashboard.port"), /integer/);
  assert.match(one(valid({ dashboard: { port: 70000 } }), "dashboard.port"), /65535/);
  assert.match(one(valid({ state: { retentionDays: 0 } }), "state.retentionDays"), /integer/);
  assert.match(one(valid({ lanes: {} }), "lanes"), /list/);
  assert.match(one(valid({ releaseRunsAll: "yes" }), "releaseRunsAll"), /true or false/);
  assert.match(one(valid({ work: { default: "Fast" } }), "work.default"), /light.+normal.+turbo/);
  assert.match(one(valid({ codex: { enabled: "maybe" } }), "codex.enabled"), /auto/);
  assert.match(one(valid({ project: "shop" }), "project"), /object/);
  assert.match(one(valid({ env: { pass: ["DATABASE URL"] } }), "env.pass[0]"), /variable name/);
  assert.match(one(valid({ lanes: [{ name: "unit", command: "npm test", files: ["src/**"], failCount: "(" }] }), "lanes[0].failCount"), /regular expression/);
});

test("the pin: optional (format 13 only), a version number", () => {
  // #846: the exact pin lives in <state>/pkg/current.json; `trickster` is the format-13 pin until migrated, so it may be absent
  assert.deepEqual(errorsOf({ version: 1 }), []);
  assert.match(errorsOf(valid({ trickster: "latest" }))[0], /^trickster: .*version/);
  assert.match(errorsOf(valid({ version: 99 }))[0], /^version: /, "a config format newer than this package");
});

test("lanes: name, command and files required; names unique; the fallback lane exists", () => {
  assert.deepEqual(errorsOf(valid({ lanes: [{ name: "unit", files: ["src/**"] }] })), ["lanes[0].command: missing"]);
  assert.deepEqual(errorsOf(valid({ lanes: [{ name: "unit", command: " ", files: ["src/**"] }] })), ["lanes[0].command: must be a non-empty string"]);
  const lane = { name: "unit", command: "npm test", files: ["src/**"] };
  assert.deepEqual(errorsOf(valid({ lanes: [lane, lane] })), ["lanes[1].name: lane unit twice"]);
  assert.deepEqual(errorsOf(valid({ lanes: [lane], fallbackLane: "e2e" })), ["fallbackLane: no lane e2e"]);
  assert.deepEqual(errorsOf(valid({ lanes: [lane], fallbackLane: "unit" })), []);
  // a lane name is a cache key: no prototype names
  for (const name of ["__proto__", "_x", ".x", "a b"]) {
    assert.match(errorsOf(valid({ lanes: [{ ...lane, name }] })).join(), /^lanes\[0\]\.name: /, name);
    assert.match(errorsOf(valid({ extensions: [{ kind: "lane", ...lane, name }] })).join(), /^extensions\[0\]\.name: /, name);
  }
});

test("branch names: git-valid names and simple prefixes", () => {
  for (const bad of ["my branch", "-x", "a..b", "x.lock", "x/", "a:b", ""]) {
    assert.match(errorsOf(valid({ branches: { base: bad } })).join(), /^branches\.base: /, JSON.stringify(bad));
  }
  assert.match(errorsOf(valid({ branches: { protected: ["main", "re lease"] } })).join(), /^branches\.protected\[1\]: /);
  assert.match(errorsOf(valid({ branches: { prefixes: ["feature/x"] } })).join(), /^branches\.prefixes\[0\]: /);
  assert.deepEqual(errorsOf(valid({ branches: { base: "release/next", live: "main" } })), []);
});

test("state.dir: a folder inside the main checkout", () => {
  for (const bad of ["../elsewhere", "/abs", "C:\\abs", "a/../../b"]) assert.match(errorsOf(valid({ state: { dir: bad } })).join(), /^state\.dir: /, bad);
  assert.deepEqual(errorsOf(valid({ state: { dir: ".state/trickster" } })), []);
});

test("extensions: a known kind with its own keys", () => {
  assert.match(errorsOf(valid({ extensions: [{ kind: "theme", name: "x" }] })).join(), /^extensions\[0\]\.kind: .*page/);
  assert.deepEqual(errorsOf(valid({ extensions: [{ kind: "stage", name: "Waiting for deploy", endsWith: "deployed" }] })), ["extensions[0].after: missing"]);
  assert.deepEqual(errorsOf(valid({ extensions: [{ kind: "agents", dir: ".claude/agents", module: "x.js" }] })), ["extensions[0].module: unknown key"]);
});

test("extensions: an override names a core agent, skill or rule and a file inside the project (spec, Overrides)", () => {
  const override = (replaces, file = ".claude/skills/ship-a-branch/SKILL.md") => errorsOf(valid({ extensions: [{ kind: "override", replaces, file }] }));
  for (const good of ["skill:ship-a-branch", "agent:builder", "rule:no-shortcuts"]) assert.deepEqual(override(good), [], good);
  for (const bad of ["ship-a-branch", "hook:pr-format", "skill:", "skill:a b"]) assert.match(override(bad).join(), /^extensions\[0\]\.replaces: /, bad);
  assert.match(override("skill:x", "../outside.md").join(), /^extensions\[0\]\.file: /);
  assert.deepEqual(errorsOf(valid({ extensions: [{ kind: "override", file: "x.md" }] })), ["extensions[0].replaces: missing"]);
});

test("loadConfig refuses an invalid config naming the file and every bad key", (t) => {
  const { loadConfig, ConfigError } = lib("config");
  const p = project(t, { config: minimalConfig({ branchez: {}, dashboard: { port: "x" } }) });
  assert.throws(() => loadConfig(p.main), (error) => error instanceof ConfigError && /trickster\.config\.json/.test(error.message)
    && /branchez: unknown key/.test(error.message) && /dashboard\.port: /.test(error.message));
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), "{ not json");
  assert.throws(() => loadConfig(p.main), (error) => error instanceof ConfigError && /not valid JSON/.test(error.message));
});

test("trickster doctor names a config problem and exits 1", (t) => {
  const p = project(t, { config: minimalConfig({ branches: { bse: "dev" } }) });
  const run = cli(["doctor"], { cwd: p.wt });
  assert.equal(run.status, 1);
  assert.match(run.stdout + run.stderr, /branches\.bse: unknown key/);
});

// --- branches ----------------------------------------------------------------------------------------------------

test("branches: dev -> main by default, both guarded; a single main allowed", () => {
  const { withDefaults } = lib("config");
  const { branches, isProtected } = lib("branches");
  const normal = withDefaults(valid());
  assert.deepEqual(branches(normal).protected, ["main", "dev"]);
  assert.equal(isProtected(normal, "dev"), true);
  assert.equal(isProtected(normal, "feature/x"), false);
  const single = withDefaults(valid({ branches: { base: "main", live: "main" } }));
  assert.deepEqual(branches(single), { base: "main", live: "main", protected: ["main"], prefixes: ["feature", "fix", "chore", "docs"] });
  assert.equal(isProtected(single, "dev"), false);
});

test("branches: the base and live branch stay guarded even when `protected` leaves them out", () => {
  const config = lib("config").withDefaults(valid({ branches: { base: "staging", live: "prod", protected: ["release"] } }));
  assert.deepEqual(lib("branches").branches(config).protected, ["prod", "staging", "release"]);
});

test("baseBranch: the config's base; TRICKSTER_BASE_BRANCH only for the live branch (a hotfix) or the base", () => {
  const config = lib("config").withDefaults(valid());
  const { baseBranch } = lib("branches");
  assert.equal(baseBranch(config, { env: {} }), "dev");
  assert.equal(baseBranch(config, { env: { TRICKSTER_BASE_BRANCH: "main" } }), "main");
  assert.equal(baseBranch(config, { env: { TRICKSTER_BASE_BRANCH: "feature/x" } }), "dev");
});

// --- modes and the owner -----------------------------------------------------------------------------------------

test("modes: this clone's git setting, else the config's work.default", () => {
  const { withDefaults } = lib("config");
  const { resolveMode, MODES } = lib("workflow-mode");
  assert.deepEqual(MODES, ["Light", "Normal", "Turbo", "Away"]);
  assert.equal(resolveMode({ config: withDefaults(valid()) }), "Normal");
  const light = withDefaults(valid({ work: { default: "light" } }));
  assert.equal(resolveMode({ config: light }), "Light");
  assert.equal(resolveMode({ config: light, configured: "turbo" }), "Turbo");
  assert.equal(resolveMode({ config: light, configured: "fast" }), "Light", "an unknown setting: the default");
});

test("setMode stores the mode in this clone only; an unknown mode is refused", (t) => {
  const { withDefaults } = lib("config");
  const { setMode, currentMode } = lib("workflow-mode");
  const p = project(t);
  const config = withDefaults(valid());
  assert.equal(currentMode(p.wt, config), "Normal");
  setMode(p.wt, "Light");
  assert.equal(currentMode(p.main, config), "Light", "worktrees share the clone's setting");
  assert.throws(() => setMode(p.wt, "Fast"), /Light \| Normal \| Turbo \| Away/);
});

test("the owner: the playbook's owner part on the owner's clone only (project.owner, any case)", () => {
  const { withDefaults } = lib("config");
  const { ownerPlaybook, isOwner } = lib("workflow-mode");
  const config = withDefaults(valid({ project: { name: "shop", owner: "Alice" } }));
  assert.equal(isOwner({ config, user: "alice" }), true);
  assert.equal(ownerPlaybook({ config, user: "alice" }), "docs/rules/owner-playbook.md");
  assert.equal(ownerPlaybook({ config, user: "bob" }), null);
  assert.equal(ownerPlaybook({ config, user: "" }), null, "an unread login is not the owner");
  assert.equal(ownerPlaybook({ config: withDefaults(valid()), user: "" }), null, "no owner named: nobody");
});

test("test health (#704): tests.slowFileSeconds, tests.onFinding and lanes[].junit, with defaults and format 12", () => {
  const lanes = [{ name: "u", command: "run", files: ["src/**"], junit: "reports/u.xml" }];
  assert.deepEqual(errorsOf(valid({ lanes, tests: { slowFileSeconds: 5, onFinding: "report" } })), []);
  for (const onFinding of ["story", "off"]) assert.deepEqual(errorsOf(valid({ tests: { onFinding } })), []);
  assert.match(errorsOf(valid({ tests: { onFinding: "red" } })).join(), /tests\.onFinding/);
  assert.match(errorsOf(valid({ tests: { slowFileSeconds: 0 } })).join(), /tests\.slowFileSeconds/);
  assert.deepEqual(lib("config").withDefaults(valid()).tests, { slowFileSeconds: 100, onFinding: "story" });
  const step = lib("migrations").MIGRATIONS.find((one) => one.to === 12);
  assert.ok(step, "a migration step to format 12");
  assert.deepEqual(step.config(valid({ version: 11 })), valid({ version: 11 }), "the new keys are optional: none written");
});
