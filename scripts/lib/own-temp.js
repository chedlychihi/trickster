// One temp root (#920 values 7 and 8): `~/.trickster/tmp/<project key>/<process id>-<start time>/`, one folder per
// started trickster, with TEMP, TMP and TMPDIR pointing at it so every os.tmpdir() follows. It goes when the run ends; the sweep
// (`trickster cleanup`) removes the ones whose process is gone. Never throws: a root that cannot be used leaves the system's folder.
// Tests: test/unit/own-temp.test.js, test/*/own-temp*.test.js (the interface is the comment block of the unit test).
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const NAMES = ["TEMP", "TMP", "TMPDIR"];
const RUN = /^(\d+)-(\d{13})$/;
const KEY = /^[0-9a-f]{8}$/;
const SAME_START_MS = 2000;
let root = null; // useRoot's: only a test sets it
let lastWhy = null;
const gitChecked = new Map();
let hooked = false;
const open = new Set(); // the folders of this process still to remove at exit

/** In a GitHub job the job's own temp folder: a Windows runner's home is on a disk several times slower (#1276) */
function rootOf() {
  if (root) return root;
  const job = process.env.GITHUB_ACTIONS === "true" ? process.env.RUNNER_TEMP : null;
  return job && path.isAbsolute(job) ? path.join(job, "trickster") : path.join(os.userInfo().homedir, ".trickster", "tmp");
}
const useRoot = (dir) => { root = dir || null; };
const real = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } };

function keyOf(main) {
  const text = process.platform === "win32" ? real(main).toLowerCase() : real(main);
  return crypto.createHash("sha1").update(text).digest("hex").slice(0, 8);
}

const textOf = (file) => { try { return fs.readFileSync(file, "utf8"); } catch { return ""; } };

/** The main checkout of the folder `cwd` is in, read from the files (no git started): a `.git` folder, or a worktree's `.git` file */
function mainOf(cwd = process.cwd()) {
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    const git = path.join(dir, ".git");
    const stat = fs.statSync(git, { throwIfNoEntry: false });
    if (stat?.isDirectory()) return dir;
    if (stat) {
      const at = /^gitdir:\s*(.+)$/m.exec(textOf(git))?.[1].trim().replace(/\\/g, "/");
      const cut = at?.lastIndexOf("/.git/worktrees/");
      return cut > 0 ? path.resolve(at.slice(0, cut)) : dir;
    }
    if (path.dirname(dir) === dir) return path.resolve(cwd);
  }
}

/** a git repository holds `dir` (or the first folder of it that exists): read once per folder */
function insideGit(dir) {
  if (gitChecked.has(dir)) return gitChecked.get(dir);
  let at = path.resolve(dir), found = false;
  for (; ; at = path.dirname(at)) {
    if (fs.existsSync(path.join(at, ".git"))) { found = true; break; }
    if (path.dirname(at) === at) break;
  }
  gitChecked.set(dir, found);
  return found;
}

function remove(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); return true; } catch { return false; }
}

/** Only an empty folder goes: a run that starts this moment may have just made its own inside */
function removeEmpty(dir) {
  try { fs.rmdirSync(dir); return true; } catch { return false; }
}

/** The run's folder: → { dir, owned, why, end() }; sets TEMP, TMP, TMPDIR of `env` (and the system's values in TRICKSTER_SYSTEM_TEMP) */
function begin({ main = mainOf(), env = process.env, shortTemp = false } = {}) {
  const none = (why) => { lastWhy = why; return { dir: null, owned: false, why, end() {} }; };
  const starter = env.TRICKSTER_RUN_TEMP;
  if (starter && fs.existsSync(starter)) { lastWhy = null; return { dir: starter, owned: false, why: null, end() {} }; }
  const base = rootOf();
  if (insideGit(base)) return none("it lies inside a git repository");
  const start = Math.round(Date.now() - process.uptime() * 1000);
  const dir = path.join(base, keyOf(main), `${process.pid}-${start}`);
  try { fs.mkdirSync(dir, { recursive: true }); } catch (error) { return none(String(error.code || error.message).split("\n")[0]); }
  lastWhy = null;
  if (!env.TRICKSTER_SYSTEM_TEMP) { // a starter's folder that is gone: the system's values were kept already
    env.TRICKSTER_SYSTEM_TEMP = JSON.stringify(Object.fromEntries(NAMES.filter((name) => env[name] !== undefined).map((name) => [name, env[name]])));
  }
  let use = dir;
  if (shortTemp && process.platform === "win32") {
    try { use = require("../lanes/short-temp").shortTempEnv({ TEMP: dir }, { enabled: true, platform: "win32", log() {} }).TEMP; } catch { use = dir; }
  }
  for (const name of NAMES) env[name] = use;
  env.TRICKSTER_RUN_TEMP = dir;
  const end = () => { if (open.delete(dir)) remove(dir); };
  if (!hooked) process.on("exit", () => { for (const one of [...open]) { open.delete(one); remove(one); } });
  hooked = true;
  open.add(dir);
  return { dir, owned: true, why: null, end };
}

/** The entry point's call (bin/trickster.js): the run's folder for the project the working folder is in; with runtime.shortTemp (Windows) in its short form */
function enter(cwd = process.cwd()) {
  const main = mainOf(cwd);
  let shortTemp = false;
  if (process.platform === "win32") { try { shortTemp = !!require("./config").loadConfig(main)?.runtime?.shortTemp; } catch { shortTemp = false; } } // a config that cannot be read is reported by its own check
  return begin({ main, shortTemp });
}

const problem = () => (lastWhy ? `own temp root unusable (${lastWhy}): the system's temp folder is used` : null);

/** The system's temp values back in `out` (from `from`'s TRICKSTER_SYSTEM_TEMP), the run folder's variables dropped: for a program that outlives its starter */
function putBack(out, from = out) {
  let system = null;
  try { system = JSON.parse(from.TRICKSTER_SYSTEM_TEMP); } catch { system = null; } // not under an entry point
  if (system) for (const name of NAMES) { if (typeof system[name] === "string") out[name] = system[name]; else delete out[name]; }
  delete out.TRICKSTER_RUN_TEMP; delete out.TRICKSTER_SYSTEM_TEMP;
  return out;
}

/** pid -> start in epoch ms (null: unreadable) of the live ones among `pids`; a pid not in it is gone */
function listProcesses(pids) {
  return require("./process-start").startsOf(pids);
}

const lstat = (file) => { try { return fs.lstatSync(file); } catch { return null; } };

/** The sweep: the run folders whose process is gone go, in doubt they stay; → { removed, kept: [[what, why]] } */
function sweep({ dry = false, processes = listProcesses } = {}) {
  const out = { removed: 0, kept: [] };
  const base = rootOf();
  let keys;
  try { keys = fs.readdirSync(base).filter((name) => KEY.test(name) && lstat(path.join(base, name))?.isDirectory()); } catch { return out; }
  const found = [];
  const empties = [];
  for (const key of keys) {
    let names;
    try { names = fs.readdirSync(path.join(base, key)); } catch { continue; }
    if (!names.length) empties.push(key);
    for (const name of names) { const m = RUN.exec(name); if (m) found.push({ key, name, pid: Number(m[1]), start: Number(m[2]) }); }
  }
  const alive = found.length ? processes([...new Set(found.map((one) => one.pid))]) : new Map();
  const left = new Map(keys.map((key) => [key, 0]));
  for (const one of found) {
    const dir = path.join(base, one.key, one.name), label = `temp folder ${one.key}/${one.name}`;
    const now = alive.get(one.pid);
    const doubt = alive.has(one.pid) && (now === null || now === undefined || now - one.start <= SAME_START_MS); // a pid used again started later; a slow start reads earlier
    if (doubt) { out.kept.push([label, now == null ? "its process's start cannot be read" : "current run: its process runs"]); left.set(one.key, left.get(one.key) + 1); continue; }
    if (!dry && !remove(dir)) { out.kept.push([label, "not removed (in use)"]); left.set(one.key, left.get(one.key) + 1); continue; }
    out.removed += 1;
  }
  for (const key of keys) {
    const dir = path.join(base, key);
    if (empties.includes(key)) { if (dry || removeEmpty(dir)) out.removed += 1; continue; }
    if (!dry && left.get(key) === 0) removeEmpty(dir);
  }
  return out;
}

module.exports = { rootOf, useRoot, keyOf, mainOf, begin, enter, problem, putBack, sweep };
