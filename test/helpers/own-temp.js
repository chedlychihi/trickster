// Fixture of the own-temp tests (#920, docs/specs/own-cleanup.md values 7 and 8): a private base folder (spaces, non-ASCII) with the
// test's own temp root and a stand-in "system temp"; runs of test/helpers/own-temp-run.js; a spawned bin/trickster.js kept out of
// the real home by `--require test/helpers/own-temp-root.js` (the child takes the root through useRoot, in-process). Nothing here
// writes below the owner's real ~/.trickster.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT } = require("./project");

const RUN = path.join(__dirname, "own-temp-run.js");
const PRELOAD = path.join(__dirname, "own-temp-root.js");
const own = () => require(path.join(ROOT, "scripts", "lib", "own-temp"));

const STOP_MS = 10000, END_MS = 60000; // the longest waits for a child to stop and for a run to end

/** a pid no process holds (never an exited child's: Windows reuses those) */
function freePid() {
  for (let pid = 2147483000; ; pid -= 1) {
    try { process.kill(pid, 0); } catch (error) { if (error.code !== "EPERM") return pid; }
  }
}

function scene(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "own temp é ü "));
  const s = { base, root: path.join(base, "own root"), system: path.join(base, "system temp"), log: path.join(base, "seen.json") };
  fs.mkdirSync(s.system);
  const kids = [];
  s.pids = []; // programs a run left behind (a detached one), stopped by their pid
  t.after(async () => { // stop every child first, then remove (a throwing cleanup skips the later ones)
    for (const pid of s.pids) { try { process.kill(pid); } catch { /* already gone */ } }
    for (const kid of kids) {
      if (kid.exitCode === null && kid.signalCode === null) await new Promise((resolve) => { kid.once("exit", resolve); kid.kill(); setTimeout(resolve, STOP_MS).unref(); });
    }
    try { fs.rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  });
  /** the environment of a child: no starter's folder, the system's temp values of this scene */
  s.env = (more = {}, root = s.root) => {
    const env = { ...process.env, TEMP: s.system, TMP: s.system, TMPDIR: s.system, TRICKSTER_TEST_ROOT: root, TRICKSTER_TEST_LOG: s.log, ...more };
    delete env.TRICKSTER_RUN_TEMP; delete env.TRICKSTER_SYSTEM_TEMP;
    return env;
  };
  /** a run (mode of own-temp-run.js) with its first line read: { child, info, lines, exited } */
  s.start = async (mode, main, { root = s.root } = {}) => {
    const child = spawn(process.execPath, [RUN, root, main, mode], { env: s.env({}, root), windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    kids.push(child);
    let out = "", err = "";
    child.stdout.on("data", (data) => { out += data; });
    child.stderr.on("data", (data) => { err += data; });
    const exited = new Promise((resolve) => child.once("exit", (code) => resolve(code)));
    for (let n = 0; n < 1200 && !out.includes("\n") && child.exitCode === null; n += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    const code = mode === "wait" ? null : await Promise.race([exited, new Promise((resolve) => setTimeout(() => resolve(null), END_MS))]);
    const lines = out.split("\n").filter(Boolean).map((line) => JSON.parse(line));
    if (!lines.length) throw new Error(`the run printed no line: ${err.slice(0, 400)}`);
    return { child, info: lines[0], lines, code, err, kill: async () => { child.kill(); await exited; } };
  };
  /** bin/trickster.js with the root and the log of the preload; `root` another root; → spawnSync's result and `seen()` */
  s.bin = (args, { cwd, root = s.root, input = "" } = {}) => {
    fs.rmSync(s.log, { force: true });
    return spawnSync(process.execPath, ["--require", PRELOAD, path.join(ROOT, "bin", "trickster.js"), ...args], {
      cwd, env: s.env({}, root), input, encoding: "utf8", windowsHide: true, timeout: 110000 });
  };
  s.seen = () => (fs.existsSync(s.log) ? JSON.parse(fs.readFileSync(s.log, "utf8")) : null);
  /** the folders under the root, `<key>/<name>` */
  s.runs = () => (fs.existsSync(s.root) ? fs.readdirSync(s.root).flatMap((key) => (fs.statSync(path.join(s.root, key)).isDirectory()
    ? fs.readdirSync(path.join(s.root, key)).map((name) => `${key}/${name}`) : [])) : []);
  /** makes <root>/<key>/<name> with a file in it → its path */
  s.make = (key, name) => {
    const dir = path.join(s.root, key, name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "file é.txt"), "x");
    return dir;
  };
  return s;
}

/** a link to `target` (a junction on Windows: no privilege needed) */
const link = (target, at) => fs.symlinkSync(target, at, process.platform === "win32" ? "junction" : "dir");
const real = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } }; // a folder already gone compares by its text
const same = (a, b) => real(a) === real(b);
/** the start in a run folder's name `<pid>-<start>` */
const startOf = (dir) => Number(path.basename(dir).split("-")[1]);

module.exports = { scene, freePid, link, same, startOf, own };
