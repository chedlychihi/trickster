// Helpers of the rtk setup journeys (#908, docs/specs/only-rtk.md; test/journeys/rtk-setup.test.js and rtk-setup-2.test.js).
// Nothing real: a local server on 127.0.0.1, a fake `rtk` and a fake `tar` (this file run as a program), a fake registry as in
// test/setup-install-shim.test.js, every home variable in temp. Loading this file blocks every non-loopback connection of the process.
//
// THE INTERFACE THE BUILDER MUST MEET (scripts/install/rtk.js; the tests fix names, the spec leaves them):
//   TABLE = { version: "1.2.1", edition: "rtk-oss", systems: { "<process.platform>-<process.arch>": { file, sha256 } } }
//     one row for each of win32-x64, darwin-x64, darwin-arm64, linux-x64, linux-arm64; the file names, e.g. "...musl.tar.gz" or "....zip"
//   installRtk(options), removeRtk(options), main(args, options) (`--rtk`, `--remove-rtk`): each returns an exit code (0 or 1) or a promise of it
//     options: { home, env, platform, arch, cwd, table = TABLE, address, registry, broadcast, tar, timeoutMs = 120000, out }
//     home: the user's home folder; env: the environment of every program it starts and the one it reads (CLAUDE_CONFIG_DIR, APPDATA,
//     XDG_CONFIG_HOME, PATH, SystemRoot, TRICKSTER_AGENT); platform and arch pick the table row ("<platform>-<arch>"); cwd: the folder the
//     command runs in (the project: its .claude/settings.json and settings.local.json count for an rtk hook, value 5); out(line): every line
//     printed, never console.log; a failure prints exactly ONE line; the success lines end with one that says to restart Claude Code.
//     address: where the file is fetched from, `<address>/v<table.version>/<table row file>`; default https://github.com/rtk-ai/rtk/releases/download;
//     only that default and `http://127.0.0.1:<port>` are accepted (anything else: refused, no connection); timeoutMs: the whole run's limit.
//     registry: as installShim's { get(), set(value, type) } plus optional getMachine() -> { value, type } | null (Windows only);
//     tar: path of the unpacker (test seam; default %SystemRoot%\System32\tar.exe, else /usr/bin/tar, by the full path).
//   rtkConfigFile({ home, env, platform }) -> the path of rtk's own config.toml (under APPDATA / XDG_CONFIG_HOME / the home; the tests
//     assert it lies inside the test's temp root). The default config the command writes (only when there is none) holds, as strings of an
//     `exclude_commands` list: "git diff", "git show", "git log -p", "git format-patch", "gh pr diff", "gh api".
//   Files: <home>/.trickster/bin/rtk[.exe]; <home>/.trickster/rtk.json = { version, edition, program (null for the user's own rtk), pathAdded,
//     hooks: [{ file, command }], config: { file, sha256 } | null }; the hook entry in <CLAUDE_CONFIG_DIR or home/.claude>/settings.json is
//     { matcher: "Bash", hooks: [{ type: "command", command: `"<program, forward slashes>" hook claude` quoted for sh, timeout: <number> }] }
//     in hooks.PreToolUse. Windows: `rtk.exe` is looked up in the registry's user then machine Path (never the process's PATH); elsewhere in env.PATH.
//   Failures print one line naming the cause: "checksum", "download", "tar", "time" (limit), the settings file's path (unreadable), "version".
//   scripts/install/suggested.js toolStates(root, { env, home }) -> rtk row { name, installed, version } ("1.2.1" from the record, installed
//     when ~/.trickster/bin/rtk is there); `trickster tools` prints `✅ rtk 1.2.1`.
//   scripts/install/shim.js removeShim keeps the PATH entry while rtk is installed (a record or the program in the folder).
const fs = require("node:fs");
const os = require("node:os");
const net = require("node:net");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const WIN = process.platform === "win32";
const HOST = `${process.platform}-${process.arch}`;
const PROG = WIN ? "rtk.exe" : "rtk";
const SYSTEM32 = path.join(process.env.SystemRoot || "C:\\Windows", "System32");
const REAL_TAR = WIN ? path.join(SYSTEM32, "tar.exe") : "/usr/bin/tar";
const CSC = path.join(process.env.SystemRoot || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const HOST_OK = ["win32-x64", "darwin-x64", "darwin-arm64", "linux-x64", "linux-arm64"].includes(HOST) && (!WIN || (fs.existsSync(CSC) && fs.existsSync(REAL_TAR)));
const SKIP = HOST_OK ? false : `no table row for ${HOST}, or no csc.exe/tar.exe to build the fake Windows program`;
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const sh = (() => { // the shell Claude runs a hook with: Git Bash on Windows, sh elsewhere
  if (!WIN) return "/bin/sh";
  const exec = spawnSync("git", ["--exec-path"], { encoding: "utf8", windowsHide: true }).stdout?.trim();
  const found = exec && path.join(exec, "..", "..", "..", "usr", "bin", "sh.exe");
  return found && fs.existsSync(found) ? found : null;
})();

// a non-loopback connection of the test process is a real download: it fails here
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function blocked(...args) {
  const host = typeof args[0] === "object" && args[0] ? args[0].host : args[1];
  if (host && !/^(127\.0\.0\.1|localhost)$/.test(host)) throw new Error(`net blocked in tests: ${host}`);
  return connect.apply(this, args);
};

const cleanup = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } };
const own = fs.mkdtempSync(path.join(os.tmpdir(), "trickster rtk helper é "));
process.on("exit", () => cleanup(own));

/** The fake `rtk` and `tar`: one script; Windows runs it through a tiny exe built once with csc.exe (copies of that exe are the programs) */
let stubFile;
function stub() {
  if (stubFile || !WIN) return stubFile;
  const source = path.join(own, "stub.cs");
  fs.writeFileSync(source, 'using System;using System.Diagnostics;using System.Text;class P{static int Main(string[] a){var s=new StringBuilder();'
    + 'Action<string> add=x=>s.Append(\'"\').Append(x.Replace("\\"","\\\\\\"")).Append("\\" ");add(Environment.GetEnvironmentVariable("FAKE_JS"));'
    + 'add(Process.GetCurrentProcess().MainModule.FileName);foreach(var x in a)add(x);var i=new ProcessStartInfo(Environment.GetEnvironmentVariable("FAKE_NODE")){UseShellExecute=false,Arguments=s.ToString()};'
    + "var p=Process.Start(i);p.WaitForExit();return p.ExitCode;}}");
  // on some Windows machines the copies of a freshly built exe are refused at launch (spawn error UNKNOWN) for the whole process: built again until a copy starts
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const built = spawnSync(CSC, ["/nologo", `/out:${path.join(own, "stub.exe")}`, source], { encoding: "utf8", windowsHide: true, timeout: 60000 });
    if (built.status !== 0) throw new Error(`csc failed: ${built.stdout}${built.stderr}`);
    const probeEnv = { ...process.env, FAKE_NODE: process.execPath, FAKE_JS: __filename, FAKE_LOG: path.join(own, "probe.log"), FAKE_REAL_TAR: REAL_TAR };
    let probe = { error: null };
    for (const [n, wait] of [[1, 0], [2, 2500]]) { // a copy at once, then another after the scanner had its time
      if (wait) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait);
      fs.copyFileSync(path.join(own, "stub.exe"), path.join(own, `probe${n}.exe`));
      probe = spawnSync(path.join(own, `probe${n}.exe`), [], { env: probeEnv, windowsHide: true, timeout: 20000 });
      if (probe.error) break;
    }
    if (!probe.error) break;
  }
  return (stubFile = path.join(own, "stub.exe"));
}
/** A fake program at `file`; `sidecar` ({ version, hook }) sets what it answers, else the environment's FAKE_RTK_VERSION / FAKE_RTK_HOOK */
function program(file, sidecar) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (WIN) fs.copyFileSync(stub(), file);
  else fs.writeFileSync(file, '#!/bin/sh\nexec "$FAKE_NODE" "$FAKE_JS" "$0" "$@"\n', { mode: 0o755 });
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
  w.settings = path.join(w.claude, "settings.json"); w.registry = WIN ? fakeRegistry() : null;
  w.env = { HOME: w.home, USERPROFILE: w.home, CLAUDE_CONFIG_DIR: w.claude, APPDATA: w.appdata, XDG_CONFIG_HOME: w.xdg, TRICKSTER_LOCKS_DIR: path.join(root, "locks"),
    SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, PATHEXT: process.env.PATHEXT, PATH: [path.dirname(process.execPath), ...(WIN ? [] : ["/usr/bin", "/bin"])].join(path.delimiter),
    FAKE_NODE: process.execPath, FAKE_JS: __filename, FAKE_LOG: w.log, FAKE_REAL_TAR: REAL_TAR, FAKE_RTK_VERSION: "1.2.1", FAKE_RTK_HOOK: "ok" };
  const saved = Object.fromEntries(["HOME", "USERPROFILE", "CLAUDE_CONFIG_DIR", "APPDATA", "XDG_CONFIG_HOME", "TRICKSTER_LOCKS_DIR"].map((key) => [key, process.env[key]]));
  for (const key of Object.keys(saved)) process.env[key] = w.env[key];
  const cwd = process.cwd();
  t.after(() => { process.chdir(cwd); for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } cleanup(root); });
  w.tar = program(path.join(w.shells, WIN ? "tar.exe" : "tar"));
  w.configFile = () => require("../../scripts/install/rtk").rtkConfigFile({ home: w.home, env: w.env, platform: process.platform });
  /** Puts `dir` on the PATH the code reads: the registry's user Path on Windows, env.PATH elsewhere */
  w.onPath = (dir) => { if (WIN) w.registry.set(`${w.registry.get().value};${dir}`, "REG_EXPAND_SZ"); else w.env.PATH = `${dir}${path.delimiter}${w.env.PATH}`; };
  /** Builds a release archive with the fake program, serves it and keeps the table that names it */
  w.offer = async (routes = {}, { version = "1.2.1", tableVersion = "1.2.1", hook = "ok", server } = {}) => {
    const dir = path.join(w.root, `release ${tableVersion}`);
    program(path.join(dir, PROG)); fs.writeFileSync(path.join(dir, "evil.txt"), "must not be unpacked");
    const name = `rtk-fake-${tableVersion}${WIN ? ".zip" : ".tar.gz"}`;
    const made = spawnSync(REAL_TAR, WIN ? ["-a", "-cf", path.join(dir, name), "-C", dir, PROG, "evil.txt"] : ["-czf", path.join(dir, name), "-C", dir, PROG, "evil.txt"], { windowsHide: true });
    if (made.status !== 0) throw new Error(`fake archive: ${made.stderr}`);
    w.archive = fs.readFileSync(path.join(dir, name)); w.file = name; w.server = server || await serve(t, { [name]: w.archive, ...routes });
    w.table = { version: tableVersion, edition: "rtk-oss", systems: { [HOST]: { file: name, sha256: sha256(w.archive) } } };
    Object.assign(w.env, { FAKE_RTK_VERSION: version, FAKE_RTK_HOOK: hook });
    return w;
  };
  /** The options of installRtk/removeRtk/main for this world, `more` over them */
  w.options = (more = {}) => ({ home: w.home, env: w.env, platform: process.platform, arch: process.arch, cwd: w.project, table: w.table, address: w.server?.address,
    registry: w.registry, broadcast: w.registry?.broadcast, tar: w.tar, timeoutMs: 120000, out: (line) => w.lines.push(line), ...more });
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
const forward = (file) => file.replace(/\\/g, "/");

// run as a program (through the exe stub or the sh wrapper): the fake rtk and the fake tar
if (require.main === module && process.argv[2] === "--run-install") { // a second process: installRtk with the options in a JSON file (two runs at once)
  const given = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  const reg = WIN ? fakeRegistry({ file: given.registryFile }) : null;
  Promise.resolve(require("../../scripts/install/rtk").installRtk({ ...given, platform: process.platform, arch: process.arch, registry: reg, broadcast: reg?.broadcast, out: console.log }))
    .then((code) => { process.exitCode = code; }, (error) => { console.log(`crashed: ${error.stack}`); process.exitCode = 9; });
} else if (require.main === module) {
  const [exe, ...args] = process.argv.slice(2);
  const name = path.basename(exe).toLowerCase().replace(/\.exe$/, "");
  fs.appendFileSync(process.env.FAKE_LOG, `${JSON.stringify({ name, exe, args, cwd: process.cwd() })}\n`);
  if (name === "tar") process.exitCode = spawnSync(process.env.FAKE_REAL_TAR, args, { stdio: "inherit", windowsHide: true }).status;
  else {
    const side = fs.existsSync(`${exe}.fake.json`) ? JSON.parse(fs.readFileSync(`${exe}.fake.json`, "utf8")) : {};
    const version = side.version || process.env.FAKE_RTK_VERSION, hook = side.hook || process.env.FAKE_RTK_HOOK;
    if (args[0] === "--version") console.log(`rtk ${version}`);
    else if (args[0] === "hook" && args[1] === "check") { // as the real 1.2.1: a rewrite prints `rtk <command>`; a command it leaves alone prints this and exits 1
    if (hook === "ok") console.log(`rtk ${args.slice(2).join(" ")}`); else { console.log(`No rewrite for: ${args.slice(2).join(" ")}`); process.exitCode = 1; }
  }
    else if (args[0] === "hook" && args[1] === "claude") console.log("{}");
    else process.exitCode = 2;
  }
}

module.exports = { WIN, HOST, PROG, SKIP, sh, world, serve, fakeRegistry, program, snapshot, hookCommands, forward, sha256, cleanup };
