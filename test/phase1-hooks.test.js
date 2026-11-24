// Phase 1 (docs/specs/trickster.md, Order 1): the plugin manifest, the `trickster` CLI, and the thin plugin hooks that
// run the pinned package's `hook <name>` from the SHA-verified copy in .trickster/pkg/v<pin>/, failing closed: a copy
// missing, failing its SHA check, or of another version refuses every commit and push, naming `trickster update`.
// The temp projects sit in folders with spaces and non-ASCII letters (the Windows path rules).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const PKG_FILE = path.join(ROOT, "package.json");
const PKG = fs.existsSync(PKG_FILE) ? JSON.parse(fs.readFileSync(PKG_FILE, "utf8")) : {}; // absent: each test fails on its own
const STUB = path.join(ROOT, "hooks", "pinned.js");
const CLI = path.join(ROOT, "bin", "trickster.js");
const PARTS = ["bin", "scripts", "hooks", ".claude-plugin", "package.json"];
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const { copyTree } = require("./helpers/project");

/** A git project (main checkout + one worktree) in a folder with spaces and non-ASCII letters */
function project(t, { config = JSON.stringify({ version: 1, trickster: PKG.version }) } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const main = path.join(dir, "my project");
  fs.mkdirSync(main);
  const git = (...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd: main, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  git("config", "commit.gpgsign", "false");
  if (config !== null) fs.writeFileSync(path.join(main, "trickster.config.json"), config);
  fs.writeFileSync(path.join(main, ".gitignore"), ".trickster/\n");
  git("add", "-A");
  git("commit", "-q", "-m", "start");
  const wt = path.join(dir, "wt one");
  git("worktree", "add", "-q", "-b", "feature/x", wt);
  return { dir, main, wt };
}

/** What `trickster update` does, without the fetch (test/journeys/update.test.js runs it): the package copied to .trickster/pkg/v<version>/ and its SHA recorded */
function saveCopy(main, version = PKG.version) {
  const { hashDir } = require(STUB);
  const copy = path.join(main, ".trickster", "pkg", `v${version}`);
  for (const part of PARTS) copyTree(path.join(ROOT, part), path.join(copy, part)); // never fs.cpSync: helpers/project.js
  fs.writeFileSync(path.join(main, ".trickster", "pkg", `v${version}.json`), JSON.stringify({ version, commit: "0".repeat(40), sha256: hashDir(copy) }));
  return copy;
}

const PROBE = "const input = require('fs').readFileSync(0, 'utf8');\nprocess.stdout.write(`pinned ${input} ${process.env.HOOK_PROBE}`);\nprocess.exit(2);\n";
const bash = (command, hook_event_name = "PreToolUse") => ({ hook_event_name, tool_name: "Bash", tool_input: { command } });
const fire = (cwd, name, payload, env = {}) => spawnSync(process.execPath, [STUB, name], {
  cwd, input: typeof payload === "string" ? payload : JSON.stringify(payload), encoding: "utf8", windowsHide: true,
  env: { ...process.env, CLAUDE_PROJECT_DIR: cwd, ...env },
});
const cli = (args, options = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", windowsHide: true, ...options });
const owner = () => /github\.com[/:]([^/]+)\//.exec(readJson(path.join(ROOT, ".claude-plugin", "plugin.json")).repository)[1];

test("the plugin manifest names trickster with the package's version and its GitHub repository", () => {
  const plugin = readJson(path.join(ROOT, ".claude-plugin", "plugin.json"));
  assert.equal(plugin.name, "trickster");
  assert.equal(plugin.version, PKG.version, "the plugin and the npm package share one version number");
  assert.match(plugin.repository, /^https:\/\/github\.com\/[^/]+\/trickster$/);
});

test("every plugin hook is the thin stub running a hook the package has", () => {
  const { hooks } = readJson(path.join(ROOT, "hooks", "hooks.json"));
  const names = (event, matcher) => hooks[event].filter((entry) => entry.matcher === matcher).flatMap((entry) => entry.hooks.map((hook) => {
    const found = /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/pinned\.js" ([\w-]+)$/.exec(hook.command);
    assert.ok(found, `not the thin stub: ${hook.command}`);
    assert.ok(fs.existsSync(path.join(ROOT, "scripts", "hooks", `${found[1]}.js`)), `no package hook ${found[1]}`);
    return found[1];
  }));
  assert.deepEqual(names("PreToolUse", "Bash|PowerShell").sort(), ["no-python", "pr-format", "shell-traps"]); // pr-format: phase 4
  assert.deepEqual(names("PreToolUse", "Agent"), ["agents-status"]); // phase 4, as the next four
  assert.deepEqual(names("SessionStart", undefined), ["welcome"]);
  assert.deepEqual(names("UserPromptSubmit", undefined), ["guided-collab"]);
  assert.deepEqual(names("SubagentStart", undefined), ["agents-status"]);
  assert.deepEqual(names("SubagentStop", undefined), ["agents-status"]);
  assert.deepEqual(names("PostToolUseFailure", "Bash|PowerShell"), ["known-errors"]);
});

test("package.json: the trickster bin, test, prepare, tools and test:tools, no dependencies, Node >= 22", () => {
  assert.equal(PKG.bin.trickster, "bin/trickster.js");
  assert.ok(fs.existsSync(CLI));
  for (const script of ["test", "prepare", "tools", "test:tools"]) assert.ok(PKG.scripts[script], script);
  assert.match(PKG.scripts.prepare, /scripts\/install-hooks\.js/);
  assert.match(PKG.scripts.tools, /scripts\/claude-tools\.js/);
  assert.equal(PKG.dependencies, undefined);
  assert.equal(PKG.engines.node, ">=22", "node --test takes a glob from Node 22");
  assert.equal(PKG.private, true, "never a public npm package");
});

test("every command not built yet names its phase and exits 2", () => {
  for (const [args, phase] of [
    [["import", "--from", "old-workflow"], 9], [["import", "--from", "old-workflow", "--dry-run"], 9]]) { // story and doctor --restore: phase 3; check: phase 5; dashboard: phase 6 (test/phase6-dashboard.test.js); init, update: phase 8
    const run = cli(args);
    assert.equal(run.status, 2, args.join(" "));
    assert.match(run.stdout + run.stderr, new RegExp(`not built yet \\(phase ${phase}\\)`), args.join(" "));
  }
  assert.equal(cli(["nope"]).status, 1);
  assert.equal(cli(["migrate"]).status, 1, "no project-specific migrate command (import --from is the way)");
  assert.match(cli([]).stdout, /init.+check.+story.+hook.+dashboard.+doctor.+update.+import --from <adapter>/s);
});

test("trickster hook <name> runs the package's hook with the same stdin; its refusal stays exit 2", () => {
  const run = (name, payload) => cli(["hook", name], { input: JSON.stringify(payload) });
  const sleep = run("shell-traps", bash("sleep 5"));
  assert.equal(sleep.status, 2);
  assert.match(sleep.stderr, /run_in_background/);
  assert.equal(run("no-python", bash("python -c 1")).status, 2);
  assert.equal(run("shell-traps", bash("ls")).status, 0);
  assert.equal(run("known-errors", { hook_event_name: "PostToolUseFailure", error: "kaboom" }).status, 0);
});

test("trickster hook with a path or an unknown name runs nothing", () => {
  for (const name of ["../bin/trickster", "nope", ""]) {
    const run = cli(["hook", name], { input: "{}" });
    assert.notEqual(run.status, 2, name);
    assert.match(run.stderr, /hook/, name);
  }
});

test("from a worktree the stub runs the main checkout's pinned copy: same stdin and env, refusal kept", (t) => {
  const p = project(t);
  const copy = saveCopy(p.main);
  // A hook only the pinned copy has, recorded with it: what runs is the copy, never the plugin's own folder
  fs.writeFileSync(path.join(copy, "scripts", "hooks", "probe.js"), PROBE);
  const { hashDir } = require(STUB);
  const recordFile = path.join(p.main, ".trickster", "pkg", `v${PKG.version}.json`);
  fs.writeFileSync(recordFile, JSON.stringify({ ...readJson(recordFile), sha256: hashDir(copy) }));
  const payload = bash("ls");
  const probe = fire(p.wt, "probe", payload, { HOOK_PROBE: "env-ok" });
  assert.equal(probe.stdout, `pinned ${JSON.stringify(payload)} env-ok`);
  assert.equal(probe.status, 2, probe.stderr);
  assert.equal(fire(p.wt, "shell-traps", bash("sleep 5")).status, 2);
  assert.equal(fire(p.wt, "shell-traps", bash("ls")).status, 0);
});

test("a copy that fails its SHA check: commit and push refused naming trickster update; nothing of it runs", (t) => {
  const p = project(t);
  const copy = saveCopy(p.main);
  fs.writeFileSync(path.join(copy, "scripts", "hooks", "probe.js"), PROBE); // changed after update recorded the SHA
  for (const command of ["git commit -m x", "git -C . push origin feature/x", "cd x && git commit --amend"]) {
    const run = fire(p.wt, "shell-traps", bash(command));
    assert.equal(run.status, 2, command);
    assert.match(run.stderr, /SHA/);
    assert.match(run.stderr, /trickster update/);
  }
  const other = fire(p.wt, "probe", bash("ls"));
  assert.equal(other.status, 0, "other commands pass");
  assert.equal(other.stdout, "", "the tampered copy never runs");
  assert.match(other.stderr, /trickster update/, "with a warning");
  assert.equal(fire(p.wt, "known-errors", bash("git commit -m x", "PostToolUseFailure")).status, 0, "a post-tool hook never blocks");
  const powershell = { hook_event_name: "PreToolUse", tool_name: "PowerShell", tool_input: { command: "git.exe commit -m x" } };
  assert.equal(fire(p.wt, "shell-traps", powershell).status, 2, "a PowerShell git.exe commit too");
});

test("a copy that cannot be hashed (a folder junction inside it): commit refused, never a crash that passes", (t) => {
  const p = project(t);
  const copy = saveCopy(p.main);
  fs.symlinkSync(path.join(p.main, ".trickster"), path.join(copy, "loop"), "junction"); // a junction on Windows, a symlink elsewhere
  const run = fire(p.wt, "shell-traps", bash("git commit -m x"));
  assert.equal(run.status, 2, run.stderr);
  assert.match(run.stderr, /cannot be hashed/);
  assert.match(run.stderr, /trickster update/);
});

test("CLAUDE_PROJECT_DIR in backslashes or forward slashes finds the same project", (t) => {
  const p = project(t);
  saveCopy(p.main);
  // backslashes are a path separator on Windows only (elsewhere they are part of a file name)
  for (const dir of [...(process.platform === "win32" ? [p.wt.replace(/\//g, "\\")] : []), p.wt.replace(/\\/g, "/")]) {
    assert.equal(fire(p.wt, "shell-traps", bash("sleep 5"), { CLAUDE_PROJECT_DIR: dir }).status, 2, dir);
  }
});

test("a missing copy: commit and push refused, naming the update command with the plugin's owner", (t) => {
  const p = project(t);
  const run = fire(p.wt, "shell-traps", bash("git push"));
  assert.equal(run.status, 2);
  assert.match(run.stderr, /missing/);
  assert.ok(run.stderr.includes(`npx github:${owner()}/trickster#v${PKG.version} update`), run.stderr);
  assert.doesNotMatch(run.stderr, /not built yet/, "update is built (phase 8)");
  assert.equal(fire(p.wt, "shell-traps", bash("ls")).status, 0);
});

test("a pin other than the plugin's version: commit refused naming the plugin, the package and the pin", (t) => {
  const p = project(t, { config: JSON.stringify({ version: 1, trickster: "9.9.9" }) });
  saveCopy(p.main, "9.9.9"); // a v9.9.9 folder holding this package (another version inside)
  const run = fire(p.main, "shell-traps", bash("git commit -m x"));
  assert.equal(run.status, 2);
  assert.match(run.stderr, new RegExp(`plugin ${PKG.version}.+package ${PKG.version}.+pin 9\\.9\\.9`));
});

test("a config with a BOM and CRLF line ends is read; an unreadable one fails closed", (t) => {
  const crlf = project(t, { config: `\uFEFF{\r\n  "version": 1,\r\n  "trickster": "${PKG.version}"\r\n}\r\n` });
  saveCopy(crlf.main);
  assert.equal(fire(crlf.wt, "shell-traps", bash("sleep 5")).status, 2, "the pinned hook ran");
  const broken = project(t, { config: "{ not json" });
  saveCopy(broken.main);
  const run = fire(broken.wt, "shell-traps", bash("git commit -m x"));
  assert.equal(run.status, 2);
  assert.match(run.stderr, /trickster\.config\.json/);
});

test("no trickster.config.json or no git checkout: the stub does nothing", (t) => {
  const p = project(t, { config: null });
  const run = fire(p.wt, "shell-traps", bash("sleep 5"));
  assert.equal(run.status, 0);
  assert.equal(run.stderr, "");
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-bare "));
  t.after(() => fs.rmSync(bare, { recursive: true, force: true }));
  assert.equal(fire(bare, "shell-traps", bash("git commit -m x"), { GIT_CEILING_DIRECTORIES: path.dirname(bare) }).status, 0);
  assert.equal(fire(p.wt, "../x", bash("ls")).status, 0, "a path is not a hook name");
});

test("trickster doctor names the pin and the pinned copy's state", (t) => {
  const p = project(t);
  saveCopy(p.main);
  const good = cli(["doctor"], { cwd: p.wt });
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.ok(good.stdout.includes(PKG.version));
  assert.match(good.stdout, /verified/);
  fs.writeFileSync(path.join(p.main, ".trickster", "pkg", `v${PKG.version}`, "extra.txt"), "x");
  const bad = cli(["doctor"], { cwd: p.wt });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout + bad.stderr, /trickster update/);
});

test("mainCheckout: the main checkout from a worktree, null outside git", (t) => {
  const { mainCheckout } = require("../scripts/lib/main-checkout");
  const p = project(t);
  // git answers the long path (runneradmin), the temp folder may be an 8.3 short one (RUNNER~1)
  const same = (dir) => fs.realpathSync.native(dir).toLowerCase();
  assert.equal(same(mainCheckout(p.wt)), same(p.main));
  assert.equal(mainCheckout(p.wt, { exec: () => { throw new Error("not a git repository"); } }), null);
});

test("install-hooks: sets core.hooksPath only in a git checkout with a .githooks folder; never throws", (t) => {
  const { installHooks } = require("../scripts/install-hooks");
  const p = project(t);
  const hooksPath = () => spawnSync("git", ["config", "--get", "core.hooksPath"], { cwd: p.main, encoding: "utf8" }).stdout.trim();
  assert.equal(installHooks(p.main), false, "no .githooks: nothing changed");
  assert.equal(hooksPath(), "");
  fs.mkdirSync(path.join(p.main, ".githooks"));
  assert.equal(installHooks(p.main), true);
  assert.equal(hooksPath(), ".githooks");
  assert.equal(installHooks(path.join(p.dir, "missing")), false);
});

/** Every file under the given repository folders and files */
function filesOf(...parts) {
  const files = [];
  const walk = (file) => (fs.statSync(file).isDirectory() ? fs.readdirSync(file).forEach((name) => walk(path.join(file, name))) : files.push(file));
  for (const part of parts) walk(path.join(ROOT, part));
  return files;
}

// Words of the first project trickster came from; spelled in pieces so this test names none of them itself
const FIRST_PROJECT_WORDS = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"],
  ["\\bb", "ot\\b"], ["\\bdev", ":up\\b"], ["\\bw", "ow\\b"], ["war", "craft"]].map((parts) => parts.join("")).join("|"), "i");

test("code, docs and README carry no first-project words", () => {
  for (const file of filesOf("bin", "scripts", "hooks", ".claude-plugin", "docs", "README.md", "package.json")) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), FIRST_PROJECT_WORDS, path.relative(ROOT, file));
  }
});

test("no personal paths in code, docs or tests", () => {
  for (const file of filesOf("bin", "scripts", "hooks", "docs", "test", "README.md")) {
    // a placeholder user `x` is fine; a real home or desk-top folder is not
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /[A-Za-z]:[\\/]+Users[\\/]+(?!x[\\/])\w|\/home\/\w|\bDesk[t]op\b/, path.relative(ROOT, file)); // [t]: never matches this line
  }
});
