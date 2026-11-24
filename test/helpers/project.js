// A throwaway git project for the phase 2+ tests: a main checkout and one worktree (feature/x) in a folder with spaces
// and non-ASCII letters (the Windows path rules), deleted after the test.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const PIN = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const minimalConfig = (extra = {}) => JSON.stringify({ version: 1, trickster: PIN, ...extra }, null, 2);

/** git in a folder; throws on failure (stdout returned) */
const gitIn = (cwd, ...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
/** git in a folder, never throws: { status, stdout, stderr } */
const tryGit = (cwd, ...args) => spawnSync("git", ["-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true });

function project(t, { config = minimalConfig() } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const main = path.join(dir, "my project");
  fs.mkdirSync(main);
  const git = (...args) => gitIn(main, ...args);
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
  return { dir, main, wt, git };
}

const PARTS = ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"].filter((part) => fs.existsSync(path.join(ROOT, part)));

/** A file or folder copied, folder by folder. Never fs.cpSync: on Node 22 under Windows it left the files out when the
 * target path had an 8.3 short name (RUNNER~1) and accents, without an error (CI, PR #13) */
function copyTree(from, to) {
  if (!fs.statSync(from).isDirectory()) return fs.copyFileSync(from, to);
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) copyTree(path.join(from, name), path.join(to, name));
}

/** What `trickster update` does (scripts/install/update.js), without the fetch: this package copied to <state>/pkg/v<pin>/ and its SHA recorded */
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

module.exports = { ROOT, PIN, minimalConfig, project, saveCopy, copyTree, gitIn, tryGit, bareRemote };
