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
const { ROOT, PIN, minimalConfig, project, saveCopy, gitIn, tryGit } = require("./helpers/project");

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
  assert.equal(config.modes.default, "Normal");
  assert.equal(config.dashboard.port, 7777);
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
  assert.equal(loadConfig(p.main).modes.default, "Night");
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
  assert.match(one(valid({ modes: { default: "Fast" } }), "modes.default"), /Light.+Normal.+Turbo.+Night/);
  assert.match(one(valid({ codex: { enabled: "maybe" } }), "codex.enabled"), /auto/);
  assert.match(one(valid({ project: "shop" }), "project"), /object/);
  assert.match(one(valid({ env: { pass: ["DATABASE URL"] } }), "env.pass[0]"), /variable name/);
  assert.match(one(valid({ lanes: [{ name: "unit", command: "npm test", files: ["src/**"], failCount: "(" }] }), "lanes[0].failCount"), /regular expression/);
});

test("the pin: required, a version number", () => {
  assert.deepEqual(errorsOf({ version: 1 }), ["trickster: missing"]);
  assert.match(errorsOf(valid({ trickster: "latest" }))[0], /^trickster: .*version/);
  assert.match(errorsOf(valid({ version: 2 }))[0], /^version: /, "a config format newer than this package");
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

test("modes: this clone's git setting, else the config's modes.default", () => {
  const { withDefaults } = lib("config");
  const { resolveMode, MODES } = lib("workflow-mode");
  assert.deepEqual(MODES, ["Light", "Normal", "Turbo", "Night"]);
  assert.equal(resolveMode({ config: withDefaults(valid()) }), "Normal");
  const night = withDefaults(valid({ modes: { default: "Night" } }));
  assert.equal(resolveMode({ config: night }), "Night");
  assert.equal(resolveMode({ config: night, configured: "turbo" }), "Turbo");
  assert.equal(resolveMode({ config: night, configured: "fast" }), "Night", "an unknown setting: the default");
});

test("setMode stores the mode in this clone only; an unknown mode is refused", (t) => {
  const { withDefaults } = lib("config");
  const { setMode, currentMode } = lib("workflow-mode");
  const p = project(t);
  const config = withDefaults(valid());
  assert.equal(currentMode(p.wt, config), "Normal");
  setMode(p.wt, "Light");
  assert.equal(currentMode(p.main, config), "Light", "worktrees share the clone's setting");
  assert.throws(() => setMode(p.wt, "Fast"), /Light \| Normal \| Turbo \| Night/);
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

// --- retention ---------------------------------------------------------------------------------------------------

test("retention: check results, runs, screenshots and logs older than retentionDays go; stories, facts, hand-offs never", (t) => {
  const { cleanState, EXPIRING } = lib("retention");
  assert.deepEqual(EXPIRING, ["checks", "runs", "screenshots", "logs"]);
  const state = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-state "));
  t.after(() => fs.rmSync(state, { recursive: true, force: true }));
  const now = Date.now();
  const put = (rel, ageDays) => {
    const file = path.join(state, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "x");
    const at = new Date(now - ageDays * DAY);
    fs.utimesSync(file, at, at);
    if (path.dirname(rel) !== ".") fs.utimesSync(path.dirname(file), at, at);
  };
  put("checks/abc.json", 40);
  put("checks/new.json", 2);
  put("runs/old-run/result.json", 40);
  put("screenshots/old.png", 11);
  put("logs/x.log", 40);
  put("stories.json", 400);
  put("facts.jsonl", 400);
  put("handoffs/7.json", 400);
  const done = cleanState(state, { retentionDays: 10, now });
  assert.deepEqual(done.removed.sort(), ["checks/abc.json", "logs/x.log", "runs/old-run", "screenshots/old.png"]);
  assert.deepEqual(done.failed, []);
  for (const kept of ["checks/new.json", "stories.json", "facts.jsonl", "handoffs/7.json"]) assert.ok(fs.existsSync(path.join(state, kept)), kept);
  assert.deepEqual(cleanState(path.join(state, "missing"), { retentionDays: 10, now }), { removed: [], failed: [] });
});

// --- source, usage limit, parent watch ---------------------------------------------------------------------------

test("source: notices tracked and untracked edits, ignores gitignored files, never records contents", (t) => {
  const { sourceVersion, sameSource } = lib("source");
  const p = project(t);
  const original = sourceVersion(p.wt);
  assert.equal(original.dirty, false);
  assert.equal(original.branch, "feature/x");
  fs.mkdirSync(path.join(p.wt, ".trickster"));
  fs.writeFileSync(path.join(p.wt, ".trickster", "run.json"), "{}");
  assert.equal(sameSource(original, sourceVersion(p.wt)), true, "the gitignored state folder does not count");
  fs.writeFileSync(path.join(p.wt, "feature.js"), "module.exports = 2;");
  const changed = sourceVersion(p.wt);
  assert.equal(changed.dirty, true);
  assert.equal(sameSource(original, changed), false);
  assert.equal(JSON.stringify(changed).includes("module.exports"), false);
});

test("source: .env and .env.* files are never read, tracked or not", (t) => {
  const { sourceVersion, sameSource } = lib("source");
  const p = project(t);
  fs.mkdirSync(path.join(p.wt, "app"));
  fs.writeFileSync(path.join(p.wt, "app", ".env.test"), "TOKEN=1");
  gitIn(p.wt, "add", "-f", "app/.env.test");
  gitIn(p.wt, "commit", "-q", "--no-verify", "-m", "a tracked env file");
  const before = sourceVersion(p.wt);
  for (const name of [".env", ".env.local", path.join("app", ".env.test")]) fs.writeFileSync(path.join(p.wt, name), "TOKEN=secret");
  const after = sourceVersion(p.wt);
  assert.equal(sameSource(before, after), true, "a changed .env file changes nothing");
  assert.equal(after.dirty, false);
  fs.writeFileSync(path.join(p.wt, ".envrc-notes.md"), "x"); // only .env and .env.<suffix> are left out
  assert.equal(sameSource(before, sourceVersion(p.wt)), false);
});

test("usage limit: the reset time in the message, in its zone; none without one", () => {
  const { resetTime } = lib("usage-limit");
  const berlin = { timeZone: "Europe/Berlin" };
  assert.equal(resetTime("You've hit your limit · resets 12:40am (Europe/Berlin)", new Date("2026-11-13T22:00:00Z")).toISOString(), "2026-11-13T23:40:00.000Z");
  assert.equal(resetTime("You've hit your limit · resets 3pm", new Date("2026-11-13T10:00:00Z"), berlin).toISOString(), "2026-11-13T14:00:00.000Z");
  assert.equal(resetTime("You've hit your limit · resets 3pm", new Date("2026-11-13T15:00:00Z"), berlin).toISOString(), "2026-11-14T14:00:00.000Z");
  assert.equal(resetTime("You've hit your limit", new Date(), berlin), null);
});

test("a watched child exits when its parent is gone", () => {
  const { exitWithParent } = lib("parent-watch");
  const exits = [];
  const alive = exitWithParent({ ppid: 42, isAlive: () => true, exit: (code) => exits.push(code) });
  alive.check();
  clearInterval(alive.timer);
  assert.deepEqual(exits, []);
  const gone = exitWithParent({ ppid: 42, isAlive: () => false, exit: (code) => exits.push(code) });
  gone.check();
  clearInterval(gone.timer);
  assert.deepEqual(exits, [1]);
});

test("the watch takes its parent's pid from the spawner (TRICKSTER_PARENT_PID), never process.ppid", () => {
  const { exitWithParent, PARENT_ENV } = lib("parent-watch");
  assert.equal(PARENT_ENV, "TRICKSTER_PARENT_PID");
  const asked = [];
  const watch = exitWithParent({ env: { TRICKSTER_PARENT_PID: "4242" }, isAlive: (pid) => { asked.push(pid); return true; }, exit: () => {} });
  watch.check();
  clearInterval(watch.timer);
  assert.deepEqual(asked, [4242]);
  // An orphan on Linux has ppid 1, which always looks alive: without the spawner's pid there is nothing to watch
  for (const env of [{}, { TRICKSTER_PARENT_PID: "x" }, { TRICKSTER_PARENT_PID: "0" }]) {
    assert.throws(() => exitWithParent({ env, exit: () => {} }), /TRICKSTER_PARENT_PID/, JSON.stringify(env));
  }
});

test("a real child started with exitWithParent does not outlive its parent", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-orphan "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const child = path.join(dir, "child.js");
  const started = path.join(dir, "started");
  fs.writeFileSync(child, `require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "parent-watch.js"))}).exitWithParent({ everyMs: 100 });\nrequire("fs").writeFileSync(${JSON.stringify(started)}, "1");\nsetInterval(() => {}, 1000);\n`);
  const parent = path.join(dir, "parent.js");
  // The parent ends at once, often before the child runs a line: the child must still know whom to watch
  fs.writeFileSync(parent, `const c = require("child_process").spawn(process.execPath, [${JSON.stringify(child)}], { detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, TRICKSTER_PARENT_PID: String(process.pid) } });\nc.unref();\nconsole.log(c.pid);\n`);
  const pid = Number(spawnSync(process.execPath, [parent], { encoding: "utf8", windowsHide: true }).stdout.trim());
  assert.ok(pid > 0);
  const alive = () => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
  t.after(() => { if (alive()) process.kill(pid); });
  for (let i = 0; i < 50 && alive(); i += 1) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(fs.existsSync(started), "the child started its watch (it did not just crash)");
  assert.equal(alive(), false, "the child is still running after its parent ended");
});

// --- the Claude Code deny list -----------------------------------------------------------------------------------

test("deny rules: pushes to every guarded branch, --no-verify and core.hooksPath changes, for Bash and PowerShell", () => {
  const { withDefaults } = lib("config");
  const { denyRules, mergeDeny } = lib("settings-deny");
  const rules = denyRules(withDefaults(valid()));
  for (const rule of ["Bash(git push origin main:*)", "Bash(git push origin dev:*)", "Bash(git push --force origin dev:*)",
    "Bash(git push origin HEAD:main:*)", "Bash(git commit --no-verify:*)", "Bash(git commit -n:*)", "Bash(git push --no-verify:*)",
    "Bash(git config core.hooksPath:*)", "PowerShell(git push origin dev:*)", "PowerShell(git commit --no-verify:*)"]) {
    assert.ok(rules.includes(rule), rule);
  }
  const single = denyRules(withDefaults(valid({ branches: { base: "main", live: "main" } })));
  assert.equal(single.some((rule) => /\bdev\b/.test(rule)), false, "a single-main project guards main only");
  const merged = mergeDeny({ model: "x", permissions: { allow: ["Bash(ls)"], deny: ["Bash(rm -rf:*)", rules[0]] } }, rules);
  assert.equal(merged.model, "x");
  assert.deepEqual(merged.permissions.allow, ["Bash(ls)"]);
  assert.equal(merged.permissions.deny[0], "Bash(rm -rf:*)", "the project's own rules kept first");
  assert.equal(merged.permissions.deny.length, rules.length + 1, "no rule twice");
});

/**
 * Claude Code's rule matching, as its permissions docs state it (code.claude.com/docs/en/permissions, "Wildcard
 * patterns", 24-11): a `*` anywhere matches any text, spaces included; a trailing `:*` is the same as ` *`; a trailing
 * ` *` that is the rule's only wildcard also matches the bare command.
 */
function denies(rules, shell, command) {
  return rules.some((item) => {
    const found = /^(\w+)\((.*)\)$/.exec(item);
    if (!found || found[1] !== shell) return false;
    const pattern = found[2].endsWith(":*") ? `${found[2].slice(0, -2)} *` : found[2];
    const regex = pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    const bare = pattern.endsWith(" *") && pattern.indexOf("*") === pattern.length - 1 && command === pattern.slice(0, -2);
    return bare || new RegExp(`^${regex}$`, "s").test(command);
  });
}

// The forms an agent could use to skip the hooks or move core.hooksPath: the git hooks never see them
const DENIED = [
  ["git config --local core.hooksPath", "git config --local core.hooksPath /tmp/none"],
  ["git config --global core.hooksPath", "git config --global core.hooksPath /tmp/none"],
  ["git config --unset core.hooksPath", "git config --unset core.hooksPath"],
  ["git -c core.hooksPath= commit", "git -c core.hooksPath= commit -m x"],
  ["git -c core.hookspath (any case)", "git -c core.hookspath=/dev/null push origin feature/x"],
  ["git commit ... --no-verify", "git commit -m \"fix\" --no-verify"],
  ["git -C <dir> commit --no-verify", "git -C sub commit --no-verify -m x"],
  ["git commit ... -n", "git commit -a -n -m x"],
  ["git push ... --no-verify", "git push origin feature/x --no-verify"],
  ["git push --no-verify", "git push --no-verify origin feature/x"],
];
for (const [form, command] of DENIED) {
  test(`deny rules refuse ${form}, in Bash and PowerShell`, () => {
    const rules = lib("settings-deny").denyRules(lib("config").withDefaults(valid()));
    assert.equal(denies(rules, "Bash", command), true, command);
    assert.equal(denies(rules, "PowerShell", command), true, command);
  });
}

test("deny rules let ordinary commits, pushes and config changes through", () => {
  // (reading core.hooksPath with git config is refused too: over-refusing is the safe side)
  const rules = lib("settings-deny").denyRules(lib("config").withDefaults(valid()));
  for (const command of ["git commit -m \"no verify needed\"", "git push origin feature/x", "git config user.name t", "git commit -m x --amend"]) {
    assert.equal(denies(rules, "Bash", command), false, command);
  }
});

// --- the git safety hooks ----------------------------------------------------------------------------------------

const say = () => { const lines = []; return { lines, out: (line) => lines.push(line) }; };
const yes = async () => "yes";
const hooksPath = (cwd) => tryGit(cwd, "config", "--get", "core.hooksPath").stdout.trim();

/** A project with the pinned copy saved (what `trickster update` does) and the git hooks installed */
async function installed(t, options = {}) {
  const p = project(t, options);
  const copy = saveCopy(p.main, options.copy);
  const { installGitHooks } = lib("git-hooks");
  const log = say();
  assert.equal(await installGitHooks(p.wt, { isTTY: true, ask: yes, out: log.out }), true, log.lines.join("\n"));
  return { ...p, copy, log };
}

test("install: shows every change and every deny rule, then sets core.hooksPath and the deny list after the typed yes", async (t) => {
  const p = await installed(t);
  const summary = p.log.lines.join("\n");
  assert.match(summary, /core\.hooksPath/);
  assert.match(summary, /main.+dev|dev.+main/);
  assert.match(summary, /settings\.json/);
  const rules = lib("settings-deny").denyRules(lib("config").withDefaults(valid()));
  for (const item of rules) assert.ok(p.log.lines.some((line) => line.includes(item)), `not shown before the yes: ${item}`);
  const dir = hooksPath(p.wt);
  // real paths: git answers the long form, the temp folder may be an 8.3 short one (RUNNER~1 on CI)
  const real = (file) => fs.realpathSync.native(file).toLowerCase();
  assert.equal(real(dir), real(path.join(p.main, ".trickster", "githooks")), "in the clone's state folder");
  for (const hook of ["pre-commit", "pre-merge-commit", "pre-push"]) assert.ok(fs.existsSync(path.join(dir, hook)), hook);
  const settings = JSON.parse(fs.readFileSync(path.join(p.wt, ".claude", "settings.json"), "utf8"));
  assert.ok(settings.permissions.deny.includes("Bash(git push origin dev:*)"));
});

test("install: the stubs find the guard at hook time through the pinned copy, never a path of the installing package", async (t) => {
  const p = await installed(t);
  const slashes = (file) => file.split(/[\\/]/).join("/").toLowerCase();
  for (const hook of ["pre-commit", "pre-merge-commit", "pre-push"]) {
    const stub = fs.readFileSync(path.join(hooksPath(p.wt), hook), "utf8");
    // the whole stub, not only its target: no path of the installing package anywhere (an npx cache goes away)
    for (const root of [ROOT, fs.realpathSync.native(ROOT)]) assert.equal(slashes(stub).includes(slashes(root)), false, `${hook} names ${root}`);
    const target = /^node "([^"]+)" --git /m.exec(stub);
    assert.ok(target, hook);
    const real = (file) => fs.realpathSync.native(file);
    assert.equal(real(target[1]), real(path.join(p.main, ".trickster", "githooks", "pinned.js")), hook);
    assert.notEqual(real(target[1]), real(path.join(ROOT, "hooks", "pinned.js")), `${hook} names the installing package`);
  }
});

test("install: refused without a saved pinned copy, naming trickster update; nothing changed", async (t) => {
  const p = project(t);
  const { installGitHooks } = lib("git-hooks");
  await assert.rejects(installGitHooks(p.wt, { isTTY: true, ask: yes, out: () => {} }), /trickster update/);
  assert.equal(hooksPath(p.wt), "");
  assert.equal(fs.existsSync(path.join(p.wt, ".claude")), false);
});

test("install: any answer but yes, or no TTY, changes nothing; no flag approves", async (t) => {
  const p = project(t);
  saveCopy(p.main);
  const { installGitHooks } = lib("git-hooks");
  assert.equal(await installGitHooks(p.wt, { isTTY: true, ask: async () => "y", out: () => {} }), false);
  assert.equal(await installGitHooks(p.wt, { isTTY: false, ask: yes, out: () => {} }), false, "a non-TTY run is refused before asking");
  for (const args of [["doctor", "--git-hooks"], ["doctor", "--git-hooks", "--yes"]]) {
    const run = cli(args, { cwd: p.wt, input: "yes\n" });
    assert.equal(run.status, 1, args.join(" "));
    assert.match(run.stderr, /interactive terminal/);
  }
  assert.equal(hooksPath(p.wt), "");
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "githooks")), false);
  assert.equal(fs.existsSync(path.join(p.wt, ".claude")), false);
});

test("pre-commit: refused on main and on dev, allowed on a story branch", async (t) => {
  const p = await installed(t);
  const onMain = tryGit(p.main, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(onMain.status, 0);
  assert.match(onMain.stderr + onMain.stdout, /main/);
  assert.match(onMain.stderr + onMain.stdout, /protected/);
  gitIn(p.main, "switch", "-q", "-c", "dev");
  assert.notEqual(tryGit(p.main, "commit", "--allow-empty", "-m", "x").status, 0, "dev is guarded too");
  const story = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.equal(story.status, 0, story.stderr);
});

test("pre-merge-commit: a local merge into main refused", async (t) => {
  const p = await installed(t);
  fs.writeFileSync(path.join(p.wt, "a.txt"), "a");
  gitIn(p.wt, "add", "a.txt");
  gitIn(p.wt, "commit", "-q", "-m", "a");
  fs.writeFileSync(path.join(p.main, "b.txt"), "b"); // main moved too: a real merge commit, not a fast-forward
  gitIn(p.main, "add", "b.txt");
  assert.notEqual(tryGit(p.main, "commit", "-q", "-m", "b").status, 0);
  gitIn(p.main, "-c", "core.hooksPath=", "commit", "-q", "-m", "b"); // the test's own setup step, around the hook
  const merge = tryGit(p.main, "merge", "--no-ff", "--no-edit", "feature/x");
  assert.notEqual(merge.status, 0);
  assert.match(merge.stderr + merge.stdout, /Merge refused/);
});

test("pre-push: pushing to main or dev refused, a story branch allowed", async (t) => {
  const p = await installed(t);
  const remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "init", "-q", "--bare", remote);
  gitIn(p.main, "remote", "add", "origin", remote);
  assert.equal(tryGit(p.wt, "push", "-q", "origin", "feature/x").status, 0);
  for (const target of ["feature/x:main", "feature/x:dev", "HEAD:refs/heads/dev"]) {
    const push = tryGit(p.wt, "push", "-q", "origin", target);
    assert.notEqual(push.status, 0, target);
    assert.match(push.stderr, /Push refused/, target);
  }
  assert.equal(tryGit(p.dir, "--git-dir", remote, "rev-parse", "--verify", "--quiet", "refs/heads/dev").status, 1, "dev never reached the remote");
});

test("the hooks read the branches from the config: a single-main project guards main only", async (t) => {
  const p = await installed(t, { config: minimalConfig({ branches: { base: "main", live: "main" } }) });
  gitIn(p.wt, "switch", "-q", "-c", "dev");
  assert.equal(tryGit(p.wt, "commit", "--allow-empty", "-m", "x").status, 0, "dev is a normal branch here");
  assert.notEqual(tryGit(p.main, "commit", "--allow-empty", "-m", "x").status, 0);
});

test("fail closed: a bad or missing config refuses every commit, naming the problem", async (t) => {
  const p = await installed(t);
  const config = path.join(p.wt, "trickster.config.json");
  fs.writeFileSync(config, minimalConfig({ branchez: {} }));
  const bad = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr + bad.stdout, /branchez: unknown key/);
  fs.rmSync(config);
  const missing = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr + missing.stdout, /trickster\.config\.json/);
});

test("fail closed: a guard that crashes refuses the commit, even on a story branch", async (t) => {
  const crash = (copy) => fs.writeFileSync(path.join(copy, "scripts", "git-guard.js"), "throw new Error('kaboom');\n");
  const p = await installed(t, { copy: { change: crash } });
  assert.notEqual(tryGit(p.wt, "commit", "--allow-empty", "-m", "x").status, 0);
});

test("fail closed: a pinned copy gone or changed after the install refuses commit and push, naming trickster update", async (t) => {
  const p = await installed(t);
  fs.writeFileSync(path.join(p.copy, "scripts", "extra.js"), "// changed after update recorded the SHA\n");
  const changed = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(changed.status, 0);
  assert.match(changed.stderr, /SHA/);
  assert.match(changed.stderr, /trickster update/);
  fs.rmSync(p.copy, { recursive: true, force: true });
  const gone = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(gone.status, 0);
  assert.match(gone.stderr, /missing/);
  assert.match(gone.stderr, /trickster update/);
  const remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "init", "-q", "--bare", remote);
  gitIn(p.main, "remote", "add", "origin", remote);
  assert.notEqual(tryGit(p.wt, "push", "-q", "origin", "feature/x").status, 0, "a push too");
});

test("the plugin stub reads state.dir from the config", (t) => {
  const { inspect } = require(path.join(ROOT, "hooks", "pinned.js"));
  const p = project(t, { config: minimalConfig({ state: { dir: ".state/trickster" } }) });
  assert.match(inspect(p.wt).problem, /[\\/]\.state[\\/]trickster[\\/]pkg[\\/]/);
  const outside = project(t, { config: minimalConfig({ state: { dir: "../x" } }) });
  assert.match(inspect(outside.wt).problem, /state\.dir/);
});
