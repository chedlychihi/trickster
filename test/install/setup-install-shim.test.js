// Split of setup-install-part2.test.js (#634, 260-line limit): setup-install-shim.
// Setup and install, part 2 (docs/specs/setup-install.md, Flow 3-4, Test plan): update from chat (the plugin lines in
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
const { OWNER } = require(path.join(ROOT, "hooks", "pinned.js"));

const FAKE = path.join(__dirname, "..", "helpers", "fake-claude.js");
const real = (dir) => fs.realpathSync.native(dir).toLowerCase();
const temp = (t, prefix = "trickster é ü ") => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};


// ---------- the PATH shim

const shim = () => require(path.join(ROOT, "scripts", "install", "shim.js"));
/** A fake user Path: every write kept, never the real registry */
function fakeRegistry(start) {
  const reg = { value: start, writes: [], broadcasts: 0 };
  reg.get = () => reg.value;
  reg.set = (value, type) => { reg.value = { value, type }; reg.writes.push({ value, type }); };
  reg.broadcast = () => { reg.broadcasts += 1; };
  return reg;
}
const options = (home, reg, platform = "win32") => ({ home, platform, registry: reg, broadcast: reg.broadcast });

test("the PATH shim (Windows): the folder is appended once, REG_EXPAND_SZ kept, one settings-change broadcast; a second run changes nothing", (t) => {
  const home = temp(t);
  const reg = fakeRegistry({ value: "%USERPROFILE%\\bin;C:\\Tools;", type: "REG_EXPAND_SZ" });
  const { dir, file } = shim().installShim(options(home, reg));
  assert.equal(real(dir), real(path.join(home, ".trickster", "bin")));
  assert.ok(fs.existsSync(file) && path.basename(file) === "trickster.cmd", file);
  assert.equal(reg.writes.length, 1);
  assert.equal(reg.writes[0].type, "REG_EXPAND_SZ");
  assert.equal(reg.writes[0].value, `%USERPROFILE%\\bin;C:\\Tools;${dir}`, "appended, the existing entries untouched, no empty entry");
  assert.equal(reg.broadcasts, 1);
  shim().installShim(options(home, reg));
  assert.equal(reg.writes.length, 1, "already on the PATH: no second write");
  assert.equal(reg.broadcasts, 1);
});

test("the PATH shim (Windows): an empty user Path becomes just the folder, as REG_EXPAND_SZ", (t) => {
  const home = temp(t);
  const reg = fakeRegistry(null);
  const { dir } = shim().installShim(options(home, reg));
  assert.deepEqual(reg.writes, [{ value: dir, type: "REG_EXPAND_SZ" }]);
});

test("removeShim takes the shim file and the folder off the user Path, keeping the other entries; nothing to remove writes nothing", (t) => {
  const home = temp(t);
  const reg = fakeRegistry({ value: "C:\\Tools", type: "REG_EXPAND_SZ" });
  const { dir, file } = shim().installShim(options(home, reg));
  const runners = ["trickster-shim.js", "trickster-shim-win.js"].map((name) => path.join(dir, name));
  fs.writeFileSync(runners[0], "old runner");
  shim().removeShim(options(home, reg));
  assert.equal(fs.existsSync(file), false);
  assert.ok(runners.every((runner) => !fs.existsSync(runner)), "both generations of Windows runner are removed");
  assert.equal(fs.existsSync(dir), false, "no runner leaves an otherwise empty shim folder behind");
  assert.deepEqual(reg.value, { value: "C:\\Tools", type: "REG_EXPAND_SZ" });
  assert.equal(reg.broadcasts, 2);
  const writes = reg.writes.length;
  shim().removeShim(options(home, reg));
  assert.equal(reg.writes.length, writes, `${dir} was not on the Path: no write`);
});

/** The installed shim run in `cwd` with args; { status, out } */
function runShim(file, cwd, args) {
  const ran = process.platform === "win32"
    ? spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `""${file}" ${args.join(" ")}"`], { cwd, encoding: "utf8", windowsHide: true, windowsVerbatimArguments: true, timeout: 30000 })
    : spawnSync(file, args, { cwd, encoding: "utf8", windowsHide: true, timeout: 30000 });
  return { status: ran.status, out: `${ran.stdout}${ran.stderr}` };
}

test("the shim runs the pinned copy of the nearest project: from the main checkout, a subfolder and a worktree", (t) => {
  const p = project(t);
  saveCopy(p.main, { change: (copy) => fs.writeFileSync(path.join(copy, "bin", "trickster.js"), 'console.log("PINNED-COPY " + process.argv.slice(2).join(" "));') });
  const home = temp(t);
  const reg = fakeRegistry(null); // the fake registry also on Windows: the real HKCU is never touched
  const { file } = shim().installShim({ home, registry: reg, broadcast: reg.broadcast });
  const deep = path.join(p.main, "sub folder", "deeper");
  fs.mkdirSync(deep, { recursive: true });
  for (const cwd of [p.main, deep, p.wt]) {
    const ran = runShim(file, cwd, ["story", "list"]);
    assert.equal(ran.status, 0, `${cwd}: ${ran.out}`);
    assert.match(ran.out, /PINNED-COPY story list/, `${cwd}: ${ran.out}`);
  }
});

test("the shim outside a project says so and fails", (t) => {
  const home = temp(t);
  const reg = fakeRegistry(null);
  const { file } = shim().installShim({ home, registry: reg, broadcast: reg.broadcast });
  // A workspace-write sandbox can put its temp folders inside this checkout.
  const ran = runShim(file, path.parse(home).root, ["doctor"]);
  assert.notEqual(ran.status, 0, ran.out);
  assert.match(ran.out, /trickster\.config\.json|trickster project/i, ran.out);
});

// ---------- update refreshes the shim (#275): a runner copied by an older version is replaced, never the PATH

const RUNNER_SRC = path.join(ROOT, "scripts", "install", "shim-run.js");
const STALE = 'process.stderr.write("OLD-RUNNER\n"); process.exitCode = 1;\n';
/** A home whose shim was installed by an older version: its runner stale. Returns { home, file, runner } */
function staleShim(t, platform = process.platform) {
  const home = temp(t);
  const reg = fakeRegistry(null);
  const { file, dir } = shim().installShim({ home, platform, registry: reg, broadcast: reg.broadcast });
  const runner = path.join(dir, platform === "win32" ? "trickster-shim-win.js" : "trickster-shim.js");
  fs.writeFileSync(runner, STALE);
  return { home, file, runner };
}
const homeEnv = (home) => ({ ...process.env, USERPROFILE: home, HOME: home });
const cli = (cwd, args, home) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: homeEnv(home) });
const untouched = { get() { throw new Error("the user Path was read"); }, set() { throw new Error("the user Path was written"); } };

test("Windows launchers keep identical capture lines, CRLF and the exit at byte 45", { timeout: 120000 }, (t) => {
  const home = temp(t), reg = fakeRegistry(null);
  const { file } = shim().installShim(options(home, reg));
  const source = fs.readFileSync(path.join(ROOT, "bin", "trickster.cmd"), "utf8");
  const installed = fs.readFileSync(file, "utf8");
  assert.equal(installed, source.replace("trickster.js", "trickster-shim-win.js"));
  for (const text of [source, installed]) {
    assert.doesNotMatch(text.replace(/\r\n/g, ""), /[\r\n]/, "only CRLF line endings");
    assert.ok(Buffer.from(text).subarray(45).toString().startsWith("exit /b %errorlevel%\r\n"));
    assert.match(text, /setlocal enabledelayedexpansion\r\nset "TRICKSTER_RAW=!cmdcmdline!"\r\nsetlocal disabledelayedexpansion\r\nnode /);
  }
});

test("Windows install and refresh write the isolated runner before publishing the launcher", { timeout: 120000 }, (t) => {
  const home = temp(t), reg = fakeRegistry(null);
  const dir = path.join(home, ".trickster", "bin"), file = path.join(dir, "trickster.cmd");
  const runner = path.join(dir, "trickster-shim-win.js"), legacy = path.join(dir, "trickster-shim.js");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(legacy, STALE);
  const write = fs.writeFileSync;
  let published = 0;
  t.mock.method(fs, "writeFileSync", function (name, ...args) {
    if (name === file) {
      assert.deepEqual(fs.readFileSync(runner), fs.readFileSync(RUNNER_SRC), "the runner is ready when the launcher becomes visible");
      published += 1;
    }
    return write.call(this, name, ...args);
  });
  shim().installShim(options(home, reg));
  assert.equal(published, 1);
  write(runner, STALE);
  write(file, '@echo off\r\nnode "%~dp0trickster-shim.js" %*\r\n');
  published = 0;
  shim().refreshShim({ home, platform: "win32" });
  assert.equal(published, 1);
  assert.match(fs.readFileSync(file, "utf8"), /trickster-shim-win\.js/);
  assert.equal(fs.readFileSync(legacy, "utf8"), STALE, "old versions retain their own runner");
});

test("shimNote follows the active runner name on each platform and flags a missing Windows runner", { timeout: 120000 }, (t) => {
  for (const platform of ["win32", "linux"]) {
    const home = temp(t), reg = fakeRegistry(null);
    const { dir, file } = shim().installShim(options(home, reg, platform));
    const name = platform === "win32" ? "trickster-shim-win.js" : "trickster-shim.js";
    const runner = path.join(dir, name);
    assert.ok(fs.readFileSync(file, "utf8").includes(name));
    assert.equal(shim().shimNote({ home, platform }), null);
    if (platform === "win32") fs.writeFileSync(path.join(dir, "trickster-shim.js"), STALE);
    assert.equal(shim().shimNote({ home, platform }), null, "an unused old runner is not stale active state");
    fs.rmSync(runner);
    const note = shim().shimNote({ home, platform });
    assert.ok(note?.includes(runner), String(note));
    assert.match(note, /trickster setup --shim/);
    shim().refreshShim({ home, platform });
    assert.equal(shim().shimNote({ home, platform }), null);
  }
});

test("refreshShim re-copies the runner and rewrites the .cmd of an installed shim, without reading or writing the user Path", (t) => {
  const { home, file, runner } = staleShim(t, "win32"); // the Windows shim on every system: refresh never touches the Path
  const installed = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, '@echo off\r\nrem stale\r\n'); // an older version's
  shim().refreshShim({ home, platform: "win32", registry: untouched, broadcast: () => { throw new Error("broadcast"); } });
  assert.equal(fs.readFileSync(runner, "utf8"), fs.readFileSync(RUNNER_SRC, "utf8"), "the runner is the package's");
  assert.equal(fs.readFileSync(file, "utf8"), installed, "the .cmd is the one this version installs");
});

test("refreshShim installs nothing when the home holds no shim", (t) => {
  const home = temp(t);
  shim().refreshShim({ home, platform: "win32", registry: untouched, broadcast: () => { throw new Error("broadcast"); } });
  assert.equal(fs.existsSync(path.join(home, ".trickster")), false, "no shim folder created");
});

test("trickster update refreshes a stale shim runner: the shim then runs the dev-pinned copy", (t) => {
  const { sourceRepo } = require("../helpers/source");
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const { home, file, runner } = staleShim(t);
  const done = cli(p.wt, ["update", "--source", sourceRepo(t).dir], home);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(fs.readFileSync(runner, "utf8"), fs.readFileSync(RUNNER_SRC, "utf8"), "update re-copied the runner");
  const ran = runShim(file, p.wt, ["story", "list"]);
  assert.equal(ran.status, 0, ran.out);
  assert.doesNotMatch(ran.out, /OLD-RUNNER/);
});

test("doctor flags a shim runner that differs from the package's", (t) => {
  const p = project(t);
  const { home, runner } = staleShim(t);
  const ran = cli(p.wt, ["doctor"], home);
  assert.ok(ran.stdout.split(/\r?\n/).some((line) => line.includes(runner) || line.includes("trickster-shim.js")), ran.stdout + ran.stderr);
});

test("doctor says nothing about a shim runner that matches the package's", (t) => {
  const p = project(t);
  const { home, runner } = staleShim(t);
  fs.copyFileSync(RUNNER_SRC, runner);
  const ran = cli(p.wt, ["doctor"], home);
  assert.doesNotMatch(ran.stdout, /trickster-shim(?:-win)?\.js/, ran.stdout);
});
