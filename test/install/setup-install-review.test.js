// Story #19 part 2, review fix round (spec setup-install): the shim never wipes the user Path when `reg query` fails for
// a reason other than "not found", and the installed version is read from trickster's own `plugin list` entry.
// The real reg.exe is never run: a copy of node.exe named reg.exe, handed to the shim by its full path, preloads test/helpers/fake-reg-preload.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { project, PIN, ROOT } = require("../helpers/project");
const { tagRepo } = require("../helpers/dev-pin");
const { OWNER } = require(path.join(ROOT, "hooks", "pinned.js"));

const temp = (t, prefix = "trickster é ü ") => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};
const shim = () => require(path.join(ROOT, "scripts", "install", "shim.js"));

/** Sets env vars for this test and restores them after */
function withEnv(t, env) {
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}

/** The fake reg first on PATH; returns the reader of its call log */
function fakeReg(t, mode) {
  const dir = temp(t, "fake reg é ");
  fs.copyFileSync(process.execPath, path.join(dir, "reg.exe"));
  shim().useRegProgram(path.join(dir, "reg.exe")); // #908 rule a: the shim runs reg by its full path, never by a PATH lookup
  t.after(() => shim().useRegProgram(null));
  const log = path.join(dir, "calls.jsonl");
  fs.writeFileSync(log, "");
  const preload = path.join(__dirname, "..", "helpers", "fake-reg-preload.js");
  withEnv(t, { PATH: `${dir}${path.delimiter}${process.env.PATH}`, NODE_OPTIONS: `--require "${preload.split(path.sep).join("/")}"`, FAKE_REG_MODE: mode, FAKE_REG_LOG: log });
  return () => fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
}
const winOptions = (home) => ({ home, platform: "win32", broadcast: () => {} });
const adds = (calls) => calls.filter((args) => args[0] === "add");
const win = { skip: process.platform !== "win32" && "the registry reader is Windows only" };

test("installShim: a reg query failure other than not-found refuses and never writes the user Path", win, (t) => {
  const calls = fakeReg(t, "denied");
  assert.throws(() => shim().installShim(winOptions(temp(t))), (error) => /registry|Path/i.test(error.message), "refuses with a message naming the registry or the Path");
  assert.equal(adds(calls()).length, 0, "reg add was never run: the user's Path is not replaced by the shim folder alone");
});

test("installShim: a user Path value that is absent (not found) still creates the Path with the shim folder", win, (t) => {
  const calls = fakeReg(t, "notfound");
  const { dir } = shim().installShim(winOptions(temp(t)));
  const written = adds(calls());
  assert.equal(written.length, 1);
  assert.equal(written[0][written[0].indexOf("/d") + 1], dir);
  assert.equal(written[0][written[0].indexOf("/t") + 1], "REG_EXPAND_SZ");
});

test("removeShim: a reg query failure other than not-found refuses (the Path is neither read as empty nor written)", win, (t) => {
  const calls = fakeReg(t, "denied");
  assert.throws(() => shim().removeShim(winOptions(temp(t))), (error) => /registry|Path/i.test(error.message));
  assert.equal(adds(calls()).length, 0);
});

test("removeShim: a user Path value that is absent (not found) is nothing to remove: no error, no write", win, (t) => {
  const calls = fakeReg(t, "notfound");
  shim().removeShim(winOptions(temp(t)));
  assert.equal(adds(calls()).length, 0);
});

test("update from chat: the version is read from trickster's own plugin list entry, never a later plugin's Version line", (t) => {
  const p = project(t);
  const home = temp(t);
  const files = { log: path.join(home, "calls.jsonl"), state: path.join(home, "state.json") };
  // trickster@trickster has no Version line; the next plugin shows exactly the target version
  const list = `Installed plugins:\n\n  ❯ trickster@trickster\n    Scope: project\n    Status: ✔ enabled\n\n  ❯ other@market\n    Version: ${PIN}\n    Scope: user\n    Status: ✔ enabled\n`;
  fs.writeFileSync(files.state, JSON.stringify({ version: "0.0.1", target: PIN, moves: true, list }));
  fs.writeFileSync(files.log, "");
  fs.mkdirSync(path.join(home, ".claude", "plugins"), { recursive: true });
  fs.writeFileSync(path.join(home, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "trickster@trickster": [{ scope: "project", projectPath: p.main, version: PIN }] } }));
  withEnv(t, { TRICKSTER_SOURCE: tagRepo(t, [`v${PIN}`]), FAKE_CLAUDE_LOG: files.log, FAKE_CLAUDE_STATE: files.state, FAKE_CLAUDE_SETTINGS: path.join(p.main, ".claude", "settings.json") });
  const code = require(path.join(ROOT, "scripts", "install", "plugin-update.js")).updateFromChat(p.main, { version: PIN, claude: [process.execPath, path.join(__dirname, "..", "helpers", "fake-claude.js")], home, runUpdate: () => 0, out: () => {} });
  assert.equal(code, 0);
  const lines = fs.readFileSync(files.log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line).args.join(" ")).filter((line) => line !== "plugin list");
  assert.ok(lines.includes(`plugin marketplace add ${OWNER}/trickster#stable --scope project --sparse .claude-plugin agents bin hooks rules scripts skills`),`the version is unknown, so the fallback runs: ${lines.join(" | ")}`);
});
