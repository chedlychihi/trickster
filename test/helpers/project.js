// A throwaway git project for the phase 2+ tests: a main checkout and one worktree (feature/x) in a folder with spaces
// and non-ASCII letters (the Windows path rules), deleted after the test.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const PIN = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
// A dev checkout (`<next>-dev.<N>`) updates fixtures to a dev version, which only a `channel: "dev"` project takes.
const DEV_CHANNEL = require("../../scripts/lib/dev-version").isRelease(PIN) ? {} : { channel: "dev" };
const minimalConfig = (extra = {}) => JSON.stringify({ version: 1, trickster: PIN, ...extra }, null, 2);

// A private home per test process (#275): update refreshes ~/.trickster/bin and doctor reads it, so no run, child or
// in-process, may see the owner's real home. Removed at exit; the removal never throws.
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), "trickster home é ü "));
process.env.HOME = HOME;
process.env.USERPROFILE = HOME;
// A Codex job sets this; tests run the CLI as the main conversation.
delete process.env.TRICKSTER_AGENT;
// #920: the own temp root of this test process and of every trickster it starts (a --require in NODE_OPTIONS, forward slashes: Node reads
// a backslash there as an escape) lies in the private home, so no sweep or run of a test touches the owner's real ~/.trickster/tmp
process.env.TRICKSTER_TEST_ROOT = process.env.TRICKSTER_TEST_ROOT || path.join(HOME, "own temp root");
process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ""} --require "${path.join(__dirname, "own-temp-root.js").replace(/\\/g, "/")}"`.trim();
require("../../scripts/lib/own-temp").useRoot(process.env.TRICKSTER_TEST_ROOT);
process.on("exit", () => { try { fs.rmSync(HOME, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });

// A killed run never reaches its removals: the test folders older than a day in the system's temp folder go here, at the next run.
// Only names no person gives (trickster or trk, an é standing alone, mkdtemp's six characters); a link is removed, never followed.
const OLD_FOLDER = /^(trickster|trk)\b.* é (.* )?[A-Za-z0-9]{6}$/;
function removeOldFolders() {
  const env = require("../../scripts/lib/own-temp").putBack({ ...process.env }), temp = env.TEMP || env.TMPDIR || os.tmpdir();
  let names;
  try { names = fs.readdirSync(temp).filter((name) => OLD_FOLDER.test(name)); } catch { return; }
  for (const name of names) {
    const dir = path.join(temp, name);
    try {
      const stat = fs.lstatSync(dir);
      if (stat.isDirectory() && Date.now() - stat.mtimeMs > 86400000) fs.rmSync(dir, { recursive: true, force: true });
    } catch { /* in use, or another test process removes it */ }
  }
}
removeOldFolders();

/** git in a folder; throws on failure (stdout returned) */
const gitIn = (cwd, ...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
/** git in a folder, never throws: { status, stdout, stderr } */
const tryGit = (cwd, ...args) => spawnSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true });

/** #1101: a kind of agent runs once at a time; a test that needs two of a kind raises its `most` */
function twoAtOnce(dirs, ...kinds) {
  for (const dir of dirs) {
    const file = path.join(dir, "trickster.config.json");
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    const agents = Object.fromEntries(kinds.map((kind) => [kind, { most: 2 }]));
    fs.writeFileSync(file, JSON.stringify({ ...config, work: { ...config.work, profiles: { normal: { agents } } } }, null, 2));
  }
}

function project(t, { config = minimalConfig() } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  // never throws: a throwing cleanup skips the later ones (a child left alive hangs npm test); Windows may still hold
  // the folder (EBUSY) after a killed child, and a leftover temp folder is harmless (#35)
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  // lane locks of this project (and of the lanes its children run) stay in it, never in the user's locks folder (#64)
  if (!process.env.TRICKSTER_LOCKS_DIR) {
    process.env.TRICKSTER_LOCKS_DIR = path.join(dir, "locks");
    t.after(() => { delete process.env.TRICKSTER_LOCKS_DIR; });
  }
  const main = path.join(dir, "my project");
  fs.mkdirSync(main);
  const git = (...args) => gitIn(main, ...args);
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  git("config", "commit.gpgsign", "false");
  git("config", "core.autocrlf", "false"); // gate worktrees must check out the same bytes the fixture writes
  git("config", "maintenance.auto", "false"); // a commit may start it detached: its lock file came and went inside a fixture listing
  if (config !== null) fs.writeFileSync(path.join(main, "trickster.config.json"), config);
  fs.writeFileSync(path.join(main, ".gitignore"), ".trickster/\n");
  git("add", "-A");
  git("commit", "-q", "-m", "start");
  const wt = path.join(dir, "wt one");
  git("worktree", "add", "-q", "-b", "feature/x", wt);
  return { dir, main, wt, git };
}

// A listing of a tree: { "<name>": sha256 } for every file, .git included (hooks/pinned.js's hashDir walk, per file)
function listTree(dir, rel = "", out = {}) {
  for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) listTree(dir, name, out);
    else out[name] = require("node:crypto").createHash("sha256").update(fs.readFileSync(path.join(dir, name))).digest("hex");
  }
  return out;
}
const removeQuietly = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } };

/**
 * The git fixture built once per test file (#711): the template holds the main
 * checkout only; `copy(t)` takes a private folder with a copy of it and one worktree add, the shape `project(t)` returns.
 * check() throws `fixture template changed: <names>` when a test wrote into the template; dispose() never throws.
 */
function projectTemplate({ config = minimalConfig() } = {}) {
  let built = null;
  let builds = 0;
  const template = { get builds() { return builds; }, get dir() { return built?.dir; }, get main() { return built?.main; } };
  const build = () => {
    if (built) return built;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü template "));
    const main = path.join(dir, "my project");
    fs.mkdirSync(main);
    const git = (...args) => gitIn(main, ...args);
    git("init", "-q", "-b", "main");
    git("config", "user.email", "t@example.com");
    git("config", "user.name", "t");
    git("config", "commit.gpgsign", "false");
    git("config", "core.autocrlf", "false");
    git("config", "maintenance.auto", "false"); // a commit may start it detached: its lock file came and went inside a fixture listing
    if (config !== null) fs.writeFileSync(path.join(main, "trickster.config.json"), config);
    fs.writeFileSync(path.join(main, ".gitignore"), ".trickster/\n");
    git("add", "-A");
    git("commit", "-q", "-m", "start");
    builds += 1;
    built = { dir, main, listing: listTree(main) };
    return built;
  };
  template.copy = (t) => {
    const source = build();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
    t.after(() => removeQuietly(dir));
    if (!process.env.TRICKSTER_LOCKS_DIR) {
      process.env.TRICKSTER_LOCKS_DIR = path.join(dir, "locks");
      t.after(() => { delete process.env.TRICKSTER_LOCKS_DIR; });
    }
    const main = path.join(dir, "my project");
    copyTree(source.main, main);
    const git = (...args) => gitIn(main, ...args);
    const wt = path.join(dir, "wt one");
    git("worktree", "add", "-q", "-b", "feature/x", wt);
    return { dir, main, wt, git };
  };
  template.check = () => {
    if (!built) return;
    const now = listTree(built.main);
    const names = [...new Set([...Object.keys(now), ...Object.keys(built.listing)])].filter((name) => now[name] !== built.listing[name]);
    if (names.length) throw new Error(`fixture template changed: ${names.join(", ")}`);
  };
  template.dispose = () => { if (built) removeQuietly(built.dir); };
  return template;
}

/** One projectTemplate per config, made on first use: for a file whose tests use a few configs (#711). Same
 * `copy(t, { config })` shape as `project`; check() and dispose() go to every template (dispose runs after a failing check). */
function templateSet() {
  const byConfig = new Map();
  const set = {
    get builds() { return [...byConfig.values()].reduce((sum, one) => sum + one.builds, 0); },
    copy(t, { config = minimalConfig() } = {}) {
      if (!byConfig.has(config)) byConfig.set(config, projectTemplate({ config }));
      return byConfig.get(config).copy(t);
    },
    check() { for (const one of byConfig.values()) one.check(); },
    dispose() { for (const one of byConfig.values()) one.dispose(); },
  };
  return set;
}

const PARTS = ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"].filter((part) => fs.existsSync(path.join(ROOT, part)));

// Never fs.cpSync: on Node 22 under Windows it left files out under 8.3 paths with accents (CI, PR #13)
const { copyTree } = require(path.join(ROOT, "scripts", "lib", "artifacts.js"));

/** What `trickster update` does (scripts/install/update.js), without the fetch: this package copied to <state>/pkg/v<pin>/
 * and its SHA recorded */
function saveCopy(main, { state = ".trickster", change } = {}) {
  const { hashDir } = require(path.join(ROOT, "hooks", "pinned.js"));
  const copy = path.join(main, state, "pkg", `v${PIN}`);
  for (const part of PARTS) copyTree(path.join(ROOT, part), path.join(copy, part));
  if (change) change(copy); // a change `update` recorded (the SHA below covers it)
  fs.writeFileSync(path.join(main, state, "pkg", `v${PIN}.json`), JSON.stringify({ version: PIN, commit: "0".repeat(40), sha256: hashDir(copy) }));
  return copy;
}

/**
 * The per-clone switch dashboardStart off (docs/features/screens.md). A fixture with a verified
 * pinned copy that runs the welcome hook calls it, so no test starts a real dashboard and leaves it behind.
 */
function dashboardStartOff(main) {
  const trust = require(path.join(ROOT, "scripts", "lib", "main-checkout.js")).trustDir(main);
  fs.mkdirSync(trust, { recursive: true });
  fs.writeFileSync(path.join(trust, "switches.json"), JSON.stringify({ dashboardStart: { value: "off", at: new Date().toISOString(), by: "owner" } }));
}

function bareRemote(p) {
  const remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "init", "--bare", "-q", remote);
  p.git("remote", "add", "origin", remote);
  p.git("push", "-q", "origin", "main");
  return remote;
}

/**
 * Cleanup for processes a test knows only by pids read from files (#288): by then a process may have exited and
 * Windows may have given its pid to another test's process. When one still runs, stop only what runs in or names a
 * path under `root` (scripts/codex/sweep.js's rule), never a pid as such. Never throws: it runs in t.after.
 */
function killIfOurs(pids, root) {
  const { pidAlive } = require(path.join(ROOT, "scripts", "lib", "parent-watch.js"));
  // shortcut: a removed root is not swept (POSIX removes the folder a process runs in, Windows refuses); scan command
  // lines alone if a POSIX leak ever shows
  if (!pids.some((pid) => Number.isInteger(pid) && pid > 0 && pidAlive(pid)) || !fs.existsSync(root)) return;
  try { require(path.join(ROOT, "scripts", "codex", "sweep.js")).sweep(root); } catch { /* a later cleanup still runs */ }
}

/** A CLI run's output without the "not tested on <os>" line bin/trickster.js writes first to stderr off Windows */
const withoutPlatformNote = (output) => output.replace(/^trickster: not tested on \S+\r?\n/, "");

/** The file name of the PATH shim's runner; installs from before #1241 used the non-Windows name everywhere */
const shimRunner = (platform = process.platform) => (platform === "win32" ? "trickster-shim-win.js" : "trickster-shim.js");

module.exports = { shimRunner, twoAtOnce, ROOT, PIN, HOME, DEV_CHANNEL, minimalConfig, project, projectTemplate, templateSet, saveCopy, dashboardStartOff, copyTree, gitIn, tryGit, bareRemote, killIfOurs, withoutPlatformNote };
