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
  assert.equal(after.dirty, true, "an edited tracked .env file makes the tree dirty");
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
  let pid = 0;
  t.after(() => killIfOurs([pid], dir)); // before the folder's removal: the child names child.js in it
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const child = path.join(dir, "child.js");
  const started = path.join(dir, "started");
  fs.writeFileSync(child, `require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "parent-watch.js"))}).exitWithParent({ everyMs: 100 });\nrequire("fs").writeFileSync(${JSON.stringify(started)}, "1");\nsetInterval(() => {}, 1000);\n`);
  const parent = path.join(dir, "parent.js");
  // The parent ends at once, often before the child runs a line: the child must still know whom to watch
  fs.writeFileSync(parent, `const c = require("child_process").spawn(process.execPath, [${JSON.stringify(child)}], { detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, TRICKSTER_PARENT_PID: String(process.pid) } });\nc.unref();\nconsole.log(c.pid);\n`);
  pid = Number(spawnSync(process.execPath, [parent], { encoding: "utf8", windowsHide: true }).stdout.trim());
  assert.ok(pid > 0);
  const alive = () => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
  for (let i = 0; i < 300 && alive(); i += 1) await new Promise((resolve) => setTimeout(resolve, 100)); // up to 30 s: ends once gone (#64)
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

// The forms an agent could use to skip the hooks or move core.hooksPath: the git hooks never see them. The flag
// anywhere in a command moved to hook git-flags (test/setup-install.test.js); the prefix rules stay for a skipped hook
const DENIED = [
  ["git config --local core.hooksPath", "git config --local core.hooksPath /tmp/none"],
  ["git config --global core.hooksPath", "git config --global core.hooksPath /tmp/none"],
  ["git config --unset core.hooksPath", "git config --unset core.hooksPath"],
  ["git -c core.hooksPath= commit", "git -c core.hooksPath= commit -m x"],
  ["git -c core.hookspath (any case)", "git -c core.hookspath=/dev/null push origin feature/x"],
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
