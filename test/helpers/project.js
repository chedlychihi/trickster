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
process.on("exit", () => { try { fs.rmSync(HOME, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });

/** git in a folder; throws on failure (stdout returned) */
const gitIn = (cwd, ...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
/** git in a folder, never throws: { status, stdout, stderr } */
const tryGit = (cwd, ...args) => spawnSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true });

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
  if (config !== null) fs.writeFileSync(path.join(main, "trickster.config.json"), config);
  fs.writeFileSync(path.join(main, ".gitignore"), ".trickster/\n");
  git("add", "-A");
  git("commit", "-q", "-m", "start");
  const wt = path.join(dir, "wt one");
  git("worktree", "add", "-q", "-b", "feature/x", wt);
  return { dir, main, wt, git };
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

module.exports = { ROOT, PIN, HOME, DEV_CHANNEL, minimalConfig, project, saveCopy, copyTree, gitIn, tryGit, bareRemote, killIfOurs, withoutPlatformNote };
