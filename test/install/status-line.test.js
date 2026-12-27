// #785 status line, installing it (docs/specs/status-line.md, Test plan: the journeys).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, HOME, DEV_CHANNEL, minimalConfig, project, saveCopy, tryGit } = require("../helpers/project");

const T = { timeout: 120000 };
const LOCAL = ".claude/settings.local.json";
const THEIRS = { type: "command", command: "echo theirs" };

const env = () => { const out = { ...process.env }; for (const key of ["CLAUDE_CONFIG_DIR", "CLAUDE_PROJECT_DIR", "COLUMNS"]) delete out[key]; return out; };
const node = (args, cwd, input = "") => spawnSync(process.execPath, args, { cwd, input, env: env(), encoding: "utf8", windowsHide: true, timeout: 60000 });
const put = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value, null, 2)); };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/** An installed project (config and pinned copy, no git hooks) */
function installed(t, { state = ".trickster" } = {}) {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, ...(state === ".trickster" ? {} : { state: { dir: state } }) }) });
  saveCopy(p.main, { state });
  p.state = path.join(p.main, state);
  p.local = path.join(p.main, LOCAL);
  p.setup = (cwd = p.main, ...more) => {
    const ran = node([path.join(ROOT, "bin", "trickster.js"), "setup", "--statusline", ...more], cwd);
    // off Windows the CLI warns first ("not tested on"): not setup's own output
    return { code: ran.status, text: `${ran.stdout}${ran.stderr}`.replace(/^trickster: not tested on .*\n/m, "").trim() };
  };
  return p;
}

/** The script the written command runs, unquoted */
function scriptOf(command) {
  const found = /^node "((?:\\.|[^"\\])+)" statusline$/.exec(command);
  assert.ok(found, `the command: ${command}`);
  return found[1].replace(/\\(.)/g, "$1");
}

test("setup --statusline writes the status line in local settings, keeps every other key and ignores the file in git", T, (t) => {
  const p = installed(t);
  put(p.local, { permissions: { allow: ["Bash(ls)"] }, env: { A: "1" } });
  const done = p.setup();
  assert.equal(done.code, 0, done.text);
  const { statusLine, ...rest } = read(p.local);
  assert.deepEqual(rest, { permissions: { allow: ["Bash(ls)"] }, env: { A: "1" } });
  assert.equal(statusLine.type, "command");
  assert.equal(statusLine.refreshInterval, 10);
  assert.equal(fs.realpathSync.native(scriptOf(statusLine.command)), fs.realpathSync.native(path.join(p.state, "githooks", "pinned.js")));
  assert.match(fs.readFileSync(path.join(p.main, ".gitignore"), "utf8"), /^\/?\.claude\/settings\.local\.json$/m);
});

test("setup --statusline makes pinned.js and plugin.json without installing the git hooks", T, (t) => {
  const p = installed(t);
  const done = p.setup();
  assert.equal(done.code, 0, done.text);
  for (const name of ["pinned.js", "plugin.json"]) assert.equal(fs.existsSync(path.join(p.state, "githooks", name)), true, name);
  assert.equal(tryGit(p.main, "config", "--get", "core.hooksPath").stdout.trim(), "");
});

test("setup --statusline from a worktree writes the main checkout's local settings", T, (t) => {
  const p = installed(t);
  const done = p.setup(p.wt);
  assert.equal(done.code, 0, done.text);
  assert.match(read(p.local).statusLine.command, /statusline$/);
  assert.equal(fs.existsSync(path.join(p.wt, LOCAL)), false);
});

test("the path in the command is quoted for the shell", T, (t) => {
  const p = installed(t, { state: ".trick$ter" });
  const done = p.setup();
  assert.equal(done.code, 0, done.text);
  const { command } = read(p.local).statusLine;
  assert.ok(command.includes(".trick\\$ter/githooks/pinned.js"), command);
});

for (const [where, fileOf] of [
  ["local", (p) => p.local],
  ["project", (p) => path.join(p.main, ".claude", "settings.json")],
  ["user", () => path.join(HOME, ".claude", "settings.json")],
]) {
  test(`setup --statusline keeps a status line from the ${where} settings and says so in one line; --replace writes ours`, T, (t) => {
    const p = installed(t);
    const file = fileOf(p);
    // HOME is this test process's own (test/helpers/project.js)
    t.after(() => { try { fs.rmSync(path.join(HOME, ".claude"), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
    put(file, { statusLine: THEIRS });
    const before = fs.readFileSync(file, "utf8");
    const kept = p.setup();
    assert.equal(kept.code, 0, kept.text);
    assert.match(kept.text, /status ?line/i);
    assert.equal(kept.text.split("\n").length, 1, kept.text);
    assert.equal(fs.readFileSync(file, "utf8"), before);
    if (file !== p.local) assert.equal(fs.existsSync(p.local) && "statusLine" in read(p.local), false);
    const replaced = p.setup(p.main, "--replace");
    assert.equal(replaced.code, 0, replaced.text);
    assert.match(read(p.local).statusLine.command, /pinned\.js" statusline$/);
    if (file !== p.local) assert.equal(fs.readFileSync(file, "utf8"), before);
  });
}

test("an invalid local settings file is named and left unchanged, with --replace too", T, (t) => {
  const p = installed(t);
  put(p.local, "{ \"env\": ");
  for (const more of [[], ["--replace"]]) {
    const done = p.setup(p.main, ...more);
    assert.equal(done.code, 1, done.text);
    assert.match(done.text, /settings\.local\.json/);
    assert.equal(fs.readFileSync(p.local, "utf8"), "{ \"env\": ");
  }
});

test("the written command, run with Claude Code's input, prints a listed agent", T, (t) => {
  const p = installed(t);
  const done = p.setup();
  assert.equal(done.code, 0, done.text);
  put(path.join(p.state, "agents-active.json"), [{ role: "builder", job: "#785 Status line", since: new Date().toISOString(), session_id: "s1" }]);
  const script = scriptOf(read(p.local).statusLine.command);
  const ran = node([script, "statusline"], p.main, JSON.stringify({ session_id: "s1", cwd: p.main, workspace: { current_dir: p.main }, model: { display_name: "Opus 9" } }));
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout, /Opus 9/);
  assert.match(ran.stdout, /Builder.*Status line.*#785/);
});

test("the setup skill carries the status line step", T, () => {
  assert.match(fs.readFileSync(path.join(ROOT, "skills", "setup", "SKILL.md"), "utf8"), /trickster setup --statusline/);
});
