// Helpers of the rtk journeys (#908, docs/features/install-and-update.md; test/install/rtk-setup*.test.js and rtk-step.test.js).
// Nothing real, and NO PROGRAM OF OUR OWN IS EVER COMPILED OR STARTED (Windows' Smart App Control blocks unsigned programs on the owner's PC):
// a fake program is a plain file with any bytes; the code starts every program through the option `start`, and the `start` here runs
// `process.execPath` (node) with THIS file, the program's path and its arguments; this file then plays rtk or tar. Only the system's own
// signed tar may run for real. A local server on 127.0.0.1, a fake registry as in test/install/setup-install-shim.test.js, every home variable in temp.
// Loading this file blocks every non-loopback connection of the process.
//
// THE INTERFACE THE BUILDER MUST MEET (scripts/install/rtk.js, rtk-fetch.js, rtk-hook.js, rtk-step.js; the tests fix names, the spec leaves them):
//   TABLE = { version: "1.2.1", edition: "rtk-oss", systems: { "<process.platform>-<process.arch>": { file, sha256 } } }
//   installRtk(options), removeRtk(options), main(args, options) (`--rtk`, `--remove-rtk`): each returns an exit code (0 or 1) or a promise of it
//     options: { home, env, platform, arch, cwd, table = TABLE, address, registry, broadcast, tar, start, timeoutMs = 120000, out }
//     start(file, args, options) -> a spawnSync result ({ status, stdout, stderr, error }): EVERY program (tar, the unpacked rtk, the rtk found on
//     the PATH) is started through it with options { cwd, env, timeout, encoding, windowsHide, maxBuffer }; default spawnSync. Only a caller in the
//     process passes it: no variable, no setting, no command-line word changes what is started. A start that fails (`error` set: Windows refuses the
//     program) ends as one line and nothing installed. Programs are started by absolute path only, never from the project folder.
//     home, env (every variable the code reads: CLAUDE_CONFIG_DIR, APPDATA, XDG_CONFIG_HOME, PATH, SystemRoot, TRICKSTER_AGENT), platform, arch
//     ("<platform>-<arch>" picks the row), cwd (the project: its .claude/settings.json and settings.local.json count for an rtk hook, value 5),
//     out(line) for every line printed, never console.log; a failure prints exactly ONE line; the success lines end with one that says to restart
//     Claude Code. address: `<address>/v<table.version>/<row file>`, only the real one and `http://127.0.0.1:<port>` accepted (else refused, no connection).
//     registry: as installShim's { get(), set(value, type) } plus optional getMachine(); tar: path of the unpacker (default the system's, by full path).
//   rtkConfigFile({ home, env, platform }) -> the path of rtk's own config.toml; the default config holds, as strings of an `exclude_commands` list:
//     "git diff", "git show", "git log -p", "git format-patch", "gh pr diff", "gh api".
//   Files: <home>/.trickster/bin/rtk[.exe]; the safety step <home>/.trickster/bin/rtk-step.js (a copy of scripts/install/rtk-step.js, byte for byte);
//     <home>/.trickster/rtk.json = { version, edition, program (null for the user's own rtk), step (the copy's path), pathAdded,
//     hooks: [{ file, command }], config: { file, sha256 } | null }; `--remove-rtk` takes the copy away with the rest.
//     The hook entry in <CLAUDE_CONFIG_DIR or home/.claude>/settings.json is { matcher: "Bash", hooks: [{ type: "command", timeout: <number>,
//     command }] } in hooks.PreToolUse, and the command is `node '<step copy>' '<rtk program>'` for sh (both paths quoted, forward slashes): the step
//     reads Claude Code's hook JSON on stdin and takes the rtk program's full path as its ONE argument (the user's own rtk's path when that is the one used).
//   Failures print one line naming the cause: "checksum", "download", "tar", "time" (limit), the settings file's path (unreadable), "version".
//   scripts/install/suggested.js toolStates -> rtk row { name, installed, version }; scripts/install/shim.js removeShim keeps the PATH entry while rtk is installed.
// The fake rtk (this file run through `start`) answers `--version` ("rtk <v>"), `hook check <cmd>` (prints `rtk <cmd>`, or the command unchanged when
// the program's `hook` mode is not "ok") and `hook claude` (reads the hook JSON on stdin; answers by its `claude` mode, see below). Every start is logged.
// What a fake rtk answers comes from `<file>.fake.json` ({ version, hook, claude }) beside it, else the environment's FAKE_RTK_VERSION / FAKE_RTK_HOOK /
// FAKE_RTK_CLAUDE. `claude`: "allow" (permissionDecision allow and the rewritten command in updatedInput: `cat X` -> `rtk read X`, else `rtk <command>`),
// "none" (prints nothing), "rubbish", "fail" (exit 1), "hang" (waits 30 s).
// For the safety step (it starts rtk itself, with no `start`): with FAKE_STEP_PRELOAD=1 and NODE_OPTIONS=--require <this file>, the step's own
// child_process starts of an existing file named rtk become `node <this file> <file> <args>`; every start is logged as { name: "spawn", file }.
// That is node's own preload: it needs control of the step's environment, which the step never reads; it adds no way into the step.
const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const cp = require("node:child_process");

const WIN = process.platform === "win32";
const HOST = `${process.platform}-${process.arch}`;
const PROG = WIN ? "rtk.exe" : "rtk";
const REAL_TAR = WIN ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "/usr/bin/tar";
const HOST_OK = ["win32-x64", "darwin-x64", "darwin-arm64", "linux-x64", "linux-arm64"].includes(HOST) && fs.existsSync(REAL_TAR);
const SKIP = HOST_OK ? false : `no table row for ${HOST}, or no system tar to build the fake archive`;
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const forward = (file) => file.replace(/\\/g, "/");
const sh = (() => { // the shell Claude runs a hook with: Git Bash on Windows, sh elsewhere
  if (!WIN) return "/bin/sh";
  const exec = cp.spawnSync("git", ["--exec-path"], { encoding: "utf8", windowsHide: true }).stdout?.trim();
  const found = exec && path.join(exec, "..", "..", "..", "usr", "bin", "sh.exe");
  return found && fs.existsSync(found) ? found : null;
})();
const logLine = (entry) => { if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, `${JSON.stringify(entry)}\n`); };

// a non-loopback connection of the test process is a real download: it fails here
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function blocked(...args) {
  const host = typeof args[0] === "object" && args[0] ? args[0].host : args[1];
  if (host && !/^(127\.0\.0\.1|localhost)$/.test(host)) throw new Error(`net blocked in tests: ${host}`);
  return connect.apply(this, args);
};

const cleanup = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } };

/** The `start` of the tests: node runs this file, which plays the program at `file` (a plain file) or the real, signed tar */
const start = (file, args, options) => cp.spawnSync(process.execPath, [__filename, file, ...args], options);
/** A fake program at `file`: a plain file; `sidecar` ({ version, hook, claude }) sets what it answers */
function program(file, sidecar) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "fake program: plain bytes, never started by the system\n");
  if (sidecar) fs.writeFileSync(`${file}.fake.json`, JSON.stringify(sidecar));
  return file;
}

/** A local server: routes = { "<file name>": Buffer | { hang: true } | { cut: Buffer } | { big: bytes } }; hits lists every requested path */
async function serve(t, routes) {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url);
    const route = routes[decodeURIComponent(req.url.split("?")[0]).split("/").pop()];
    if (!route) { res.writeHead(404); return res.end(); }
    if (route.hang) return;
    if (route.cut) { res.writeHead(200, { "content-length": route.cut.length + 5000 }); res.write(route.cut); return setTimeout(() => req.socket.destroy(), 50); }
    if (route.big) { res.writeHead(200, { "content-length": route.big }); const chunk = Buffer.alloc(1 << 20); let left = route.big; const more = () => { while (left > 0) { const n = Math.min(left, chunk.length); left -= n; if (!res.write(chunk.subarray(0, n))) return res.once("drain", more); } res.end(); }; return more(); }
    res.writeHead(200, { "content-length": route.length }); res.end(route);
  });
  t.after(() => new Promise((done) => { server.closeAllConnections(); server.close(done); }));
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return { address: `http://127.0.0.1:${server.address().port}`, hits };
}

/** A user Path in a fake registry, never HKCU; `file` shares it between processes; ignoreSet: a write that does not stick */
function fakeRegistry({ user = { value: "C:\\Tools", type: "REG_EXPAND_SZ" }, machine = null, ignoreSet = false, file } = {}) {
  let memory = { user, writes: [] };
  const state = () => (file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : memory);
  const save = (next) => { memory = next; if (file) fs.writeFileSync(file, JSON.stringify(next)); };
  const reg = { broadcasts: 0, get: () => state().user, getMachine: () => machine, broadcast() { reg.broadcasts += 1; } };
  reg.set = (value, type) => { const now = state(); save({ user: ignoreSet ? now.user : { value, type }, writes: [...now.writes, { value, type }] }); };
  Object.defineProperty(reg, "writes", { get: () => state().writes });
  return reg;
}

/** A test's whole world in temp; every home variable the card names is temp, in the env given to the code AND in this process */
function world(t, { name = "hôme é ü", claude = "claude é ü" } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trickster rtk é ü "));
  const w = { root, home: path.join(root, name), claude: path.join(root, claude), project: path.join(root, "project é"), lines: [] };
  Object.assign(w, { appdata: path.join(root, "AppData", "Roaming"), xdg: path.join(root, "xdg"), log: path.join(root, "calls.log"), shells: path.join(root, "shells") });
  for (const dir of [w.home, w.claude, w.project, w.appdata, w.xdg]) fs.mkdirSync(dir, { recursive: true });
  w.bin = path.join(w.home, ".trickster", "bin"); w.program = path.join(w.bin, PROG); w.record = path.join(w.home, ".trickster", "rtk.json");
  w.step = path.join(w.bin, "rtk-step.js"); w.settings = path.join(w.claude, "settings.json"); w.registry = WIN ? fakeRegistry() : null;
  w.env = { HOME: w.home, USERPROFILE: w.home, CLAUDE_CONFIG_DIR: w.claude, APPDATA: w.appdata, XDG_CONFIG_HOME: w.xdg, TRICKSTER_LOCKS_DIR: path.join(root, "locks"),
    SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, PATHEXT: process.env.PATHEXT, PATH: [path.dirname(process.execPath), ...(WIN ? [] : ["/usr/bin", "/bin"])].join(path.delimiter),
    FAKE_LOG: w.log, FAKE_REAL_TAR: REAL_TAR, FAKE_RTK_VERSION: "1.2.1", FAKE_RTK_HOOK: "ok" };
  const saved = Object.fromEntries(["HOME", "USERPROFILE", "CLAUDE_CONFIG_DIR", "APPDATA", "XDG_CONFIG_HOME", "TRICKSTER_LOCKS_DIR"].map((key) => [key, process.env[key]]));
  for (const key of Object.keys(saved)) process.env[key] = w.env[key];
  const cwd = process.cwd();
  t.after(() => { process.chdir(cwd); for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } cleanup(root); });
  w.tar = program(path.join(w.shells, WIN ? "tar.exe" : "tar")); // a plain file: only its existence counts, `start` runs the real tar
  w.configFile = () => require("../../scripts/install/rtk").rtkConfigFile({ home: w.home, env: w.env, platform: process.platform });
  /** Puts `dir` on the PATH the code reads: the registry's user Path on Windows, env.PATH elsewhere */
  w.onPath = (dir) => { if (WIN) w.registry.set(`${w.registry.get().value};${dir}`, "REG_EXPAND_SZ"); else w.env.PATH = `${dir}${path.delimiter}${w.env.PATH}`; };
  /** Builds a release archive with the fake program (the real tar), serves it and keeps the table that names it */
  w.offer = async (routes = {}, { version = "1.2.1", tableVersion = "1.2.1", hook = "ok", server } = {}) => {
    const dir = path.join(w.root, `release ${tableVersion}`);
    program(path.join(dir, PROG)); fs.writeFileSync(path.join(dir, "evil.txt"), "must not be unpacked");
    const name = `rtk-fake-${tableVersion}${WIN ? ".zip" : ".tar.gz"}`;
    const made = cp.spawnSync(REAL_TAR, WIN ? ["-a", "-cf", path.join(dir, name), "-C", dir, PROG, "evil.txt"] : ["-czf", path.join(dir, name), "-C", dir, PROG, "evil.txt"], { windowsHide: true });
    if (made.status !== 0) throw new Error(`fake archive: ${made.stderr}`);
    w.archive = fs.readFileSync(path.join(dir, name)); w.file = name; w.server = server || await serve(t, { [name]: w.archive, ...routes });
    w.table = { version: tableVersion, edition: "rtk-oss", systems: { [HOST]: { file: name, sha256: sha256(w.archive) } } };
    Object.assign(w.env, { FAKE_RTK_VERSION: version, FAKE_RTK_HOOK: hook });
    return w;
  };
  /** The options of installRtk/removeRtk/main for this world, `more` over them */
  w.options = (more = {}) => ({ home: w.home, env: w.env, platform: process.platform, arch: process.arch, cwd: w.project, table: w.table, address: w.server?.address,
    registry: w.registry, broadcast: w.registry?.broadcast, tar: w.tar, start, timeoutMs: 120000, out: (line) => w.lines.push(line), ...more });
  const run = (fn) => async (more) => { w.lines.length = 0; const code = await require("../../scripts/install/rtk")[fn](w.options(more)); return { code, lines: [...w.lines], text: w.lines.join("\n") }; };
  w.install = run("installRtk"); w.remove = run("removeRtk");
  w.main = async (args, more) => { w.lines.length = 0; const code = await require("../../scripts/install/rtk").main(args, w.options(more)); return { code, lines: [...w.lines], text: w.lines.join("\n") }; };
  w.calls = (name) => (fs.existsSync(w.log) ? fs.readFileSync(w.log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((call) => !name || call.name === name) : []);
  w.snapshot = () => snapshot([w.home, w.claude, w.appdata, w.xdg, w.project]);
  return w;
}

/** Every file under the folders, by its bytes' hash (a folder left empty is not a trace) */
function snapshot(dirs) {
  const seen = {};
  const walk = (dir) => { if (fs.existsSync(dir)) for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, entry.name); if (entry.isDirectory()) walk(full); else seen[full] = sha256(fs.readFileSync(full)); } };
  dirs.forEach(walk);
  return seen;
}
/** The commands of every PreToolUse hook entry in a settings file */
const hookCommands = (file) => (fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")).hooks?.PreToolUse || []).flatMap((entry) => (entry.hooks || []).map((hook) => hook.command)) : []);

const HANG_MS = 30 * 1000; // longer than the step's own 5-second limit
const rewrite = (command) => (/^cat\s+(\S+)$/.test(command) ? `rtk read ${command.slice(4).trim()}` : `rtk ${command}`);
/** The fake rtk: what `hook claude` answers for the hook JSON `input` in `mode` */
function claudeAnswer(mode, input) {
  if (mode === "none") return;
  if (mode === "rubbish") return console.log("this is not json {{");
  if (mode === "fail") { console.error("rtk: broke"); process.exitCode = 1; return; }
  if (mode === "hang") return setTimeout(() => {}, HANG_MS);
  const command = input.tool_input?.command || "";
  if (!command.trim() || command.startsWith("rtk ")) return; // like the real 1.2.1: a command it leaves alone prints nothing
  // the real 1.2.1 says "allow" only when an allow rule names the command, and reads every rule as a PREFIX (`Bash(git push)` allows `git push --force`)
  const files = [path.join(process.env.CLAUDE_CONFIG_DIR || "", "settings.json"), ...(input.cwd ? ["settings.json", "settings.local.json"].map((name) => path.join(input.cwd, ".claude", name)) : [])];
  const prefixes = files.flatMap((file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")).permissions?.allow || []; } catch { return []; } })
    .map((rule) => /^Bash(?:\((.*)\))?$/.exec(rule)).filter(Boolean).map((found) => (found[1] || "").replace(/(?::\*|\*)$/, ""));
  const decision = prefixes.some((prefix) => command.startsWith(prefix)) ? { permissionDecision: "allow", permissionDecisionReason: "RTK auto-rewrite" } : {};
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", ...decision, updatedInput: { ...input.tool_input, command: rewrite(command) } } }));
}

/** The step's own starts of a file named rtk: node runs this file instead (FAKE_STEP_PRELOAD, see the top); every start is logged */
function patchStarts() {
  const redirect = (file, rest) => {
    const args = Array.isArray(rest[0]) ? rest[0] : [];
    if (path.basename(String(file)).toLowerCase().replace(/\.exe$/, "") === "reg") { // the step's read of the system policies: never the real registry
      logLine({ name: "policy", file: String(file), args });
      return [process.execPath, [__filename, String(file), ...args], rest.slice(1)];
    }
    logLine({ name: "spawn", file: String(file), args });
    if (path.basename(String(file)).toLowerCase().replace(/\.exe$/, "") !== "rtk" || !fs.existsSync(file)) return null;
    return [process.execPath, [__filename, String(file), ...args], Array.isArray(rest[0]) ? rest.slice(1) : rest];
  };
  for (const fn of ["spawnSync", "spawn", "execFileSync", "execFile", "fork"]) {
    const original = cp[fn];
    cp[fn] = function patched(file, ...rest) { const to = redirect(file, rest); return to ? original.call(this, to[0], to[1], ...to[2]) : original.call(this, file, ...rest); };
  }
  for (const fn of ["exec", "execSync"]) { const original = cp[fn]; cp[fn] = function patched(command, ...rest) { logLine({ name: "spawn", file: String(command), args: [] }); return original.call(this, command, ...rest); }; }
}
if (process.env.FAKE_STEP_PRELOAD === "1" && require.main !== module) patchStarts();

// run through `start`: the fake rtk and the fake tar; or a second process running installRtk (two runs at once)
if (require.main === module && process.argv[2] === "--run-install") {
  const given = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  const reg = WIN ? fakeRegistry({ file: given.registryFile }) : null;
  Promise.resolve(require("../../scripts/install/rtk").installRtk({ ...given, platform: process.platform, arch: process.arch, registry: reg, broadcast: reg?.broadcast, start, out: console.log }))
    .then((code) => { process.exitCode = code; }, (error) => { console.log(`crashed: ${error.stack}`); process.exitCode = 9; });
} else if (require.main === module) {
  const [exe, ...args] = process.argv.slice(2);
  const name = path.basename(exe).toLowerCase().replace(/\.exe$/, "");
  logLine({ name, exe, args, cwd: process.cwd() });
  if (name === "reg") { // the fake registry: HKLM holds FAKE_POLICY (a settings JSON text) as the policy value Settings, HKCU holds nothing
    if (args[1]?.toUpperCase().startsWith("HKLM") && process.env.FAKE_POLICY) console.log(`\n${args[1]}\n    Settings    REG_SZ    ${process.env.FAKE_POLICY}\n`);
    else process.exitCode = 1;
  } else if (name === "tar") process.exitCode = cp.spawnSync(process.env.FAKE_REAL_TAR, args, { stdio: "inherit", windowsHide: true }).status;
  else {
    const side = fs.existsSync(`${exe}.fake.json`) ? JSON.parse(fs.readFileSync(`${exe}.fake.json`, "utf8")) : {};
    const version = side.version || process.env.FAKE_RTK_VERSION, hook = side.hook || process.env.FAKE_RTK_HOOK, mode = side.claude || process.env.FAKE_RTK_CLAUDE || "allow";
    if (args[0] === "--version") console.log(`rtk ${version}`);
    else if (args[0] === "hook" && args[1] === "check") console.log(hook === "ok" ? `rtk ${args.slice(2).join(" ")}` : args.slice(2).join(" ")); // a working hook rewrites
    else if (args[0] === "hook" && args[1] === "claude") {
      let input = {};
      try { input = JSON.parse(fs.readFileSync(0, "utf8")); } catch { /* an empty or broken input: answered like an empty one */ }
      claudeAnswer(mode, input);
    } else process.exitCode = 2;
  }
}

module.exports = { WIN, HOST, PROG, SKIP, sh, world, serve, fakeRegistry, program, snapshot, hookCommands, forward, sha256, cleanup, start, REAL_TAR };
