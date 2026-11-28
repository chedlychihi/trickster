// Fixtures of the dev pin's tests (docs/specs/dev-pin.md): a later dev version, saved copies of any version, a trickster
// package tagged at a version (the plugin that runs an update and the source it fetches), a repository of bare tags
// (what `update --latest` lists), a temp home with the fake `claude` (TRICKSTER_CLAUDE) and the new plugin in Claude
// Code's plugin cache: a stand-in for that plugin's `trickster update` that records its run and moves current.json.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, PIN, copyTree, gitIn } = require("./project");

const PARTS = ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"];
const VERSION_FILES = ["package.json", path.join(".claude-plugin", "plugin.json")];
const FAKE_CLAUDE = path.join(__dirname, "fake-claude.js");

/** The dev version after `version`: N+1 of a dev version, else <next patch>-dev.1 */
function devAfter(version) {
  const [, major, minor, patch, n] = /^(\d+)\.(\d+)\.(\d+)(?:-dev\.(\d+))?$/.exec(version);
  return n ? `${major}.${minor}.${patch}-dev.${Number(n) + 1}` : `${major}.${minor}.${Number(patch) + 1}-dev.1`;
}
const NEWER = devAfter(PIN);

/** A temp folder with spaces and non-ASCII letters, removed after the test (never throws) */
function temp(t, prefix = "trickster dev é ") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}

/** This package with its two version files at `version`, copied into `dir` */
function packageAt(dir, version) {
  for (const part of PARTS) copyTree(path.join(ROOT, part), path.join(dir, part));
  for (const file of VERSION_FILES) {
    const json = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    fs.writeFileSync(path.join(dir, file), `${JSON.stringify({ ...json, version }, null, 2)}\n`);
  }
  return dir;
}

/** What `trickster update` leaves for `version` in <main>/.trickster/pkg: the copy and its SHA record */
function saveVersion(main, version) {
  const { hashDir } = require(path.join(ROOT, "hooks", "pinned.js"));
  const copy = packageAt(path.join(main, ".trickster", "pkg", `v${version}`), version);
  fs.writeFileSync(path.join(main, ".trickster", "pkg", `v${version}.json`), JSON.stringify({ version, commit: "0".repeat(40), sha256: hashDir(copy) }));
  return copy;
}

/** <main>/.trickster/pkg/current.json at `version` */
function setCurrent(main, version) {
  const file = path.join(main, ".trickster", "pkg", "current.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ version, at: new Date().toISOString() }));
  return file;
}
const currentOf = (main) => JSON.parse(fs.readFileSync(path.join(main, ".trickster", "pkg", "current.json"), "utf8"));

const initRepo = (dir) => {
  const git = (...args) => gitIn(dir, ...args);
  git("init", "-q", "-b", "main"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t");
  git("config", "commit.gpgsign", "false");
  return git;
};

/** A trickster package at `version` in a git repository tagged v<version> */
function devPackage(t, version) {
  const dir = packageAt(temp(t), version);
  const git = initRepo(dir);
  git("add", "-A"); git("commit", "-q", "-m", `trickster ${version}`); git("tag", "-a", `v${version}`, "-m", `v${version}`);
  return dir;
}

/** A repository with one commit and these tags (what `git ls-remote --tags` of the update source lists) */
function tagRepo(t, tags) {
  const dir = temp(t, "trickster tags é ");
  const git = initRepo(dir);
  fs.writeFileSync(path.join(dir, "readme.txt"), "tags");
  git("add", "-A"); git("commit", "-q", "-m", "tags");
  for (const tag of tags) git("tag", tag);
  return dir;
}

/** A home with the fake claude wired in: { home, env, calls(), updates() }; `moves` false makes the CLI fallback run */
function claudeHome(t, { main, from = PIN, to, moves = true, extra = {} }) {
  const home = temp(t, "trickster home é ");
  const files = { log: path.join(home, "claude-calls.jsonl"), state: path.join(home, "claude-state.json"), updates: path.join(home, "plugin-updates.jsonl") };
  fs.writeFileSync(files.log, "");
  fs.writeFileSync(files.updates, "");
  fs.writeFileSync(files.state, JSON.stringify({ version: from, target: to, moves }));
  // the new plugin's `trickster update` (plugin-update.js defaultUpdate runs it from the cache): recorded, current.json moved
  const bin = path.join(home, ".claude", "plugins", "cache", "trickster", "trickster", to, "bin", "trickster.js");
  fs.mkdirSync(path.dirname(bin), { recursive: true });
  fs.writeFileSync(bin, `const fs = require("node:fs"), path = require("node:path");
fs.appendFileSync(${JSON.stringify(files.updates)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }) + "\\n");
const file = path.join(process.cwd(), ".trickster", "pkg", "current.json");
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ version: ${JSON.stringify(to)}, at: new Date().toISOString() }));
`);
  // the install record of the main checkout on the target (what the final check of update from chat reads, #316)
  fs.writeFileSync(path.join(home, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: { "trickster@trickster": [{ scope: "project", projectPath: main, version: to }] } }));
  const env = { HOME: home, USERPROFILE: home, TRICKSTER_LOCKS_DIR: path.join(home, ".trickster", "locks"), TRICKSTER_CLAUDE: FAKE_CLAUDE, FAKE_CLAUDE_LOG: files.log, FAKE_CLAUDE_STATE: files.state,
    FAKE_CLAUDE_SETTINGS: path.join(main, ".claude", "settings.json"), ...extra };
  const lines = (file) => fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return { home, env, calls: () => lines(files.log).filter((one) => one.args[1] !== "list"), updates: () => lines(files.updates) };
}

/** A lane lock of a live check (this process) naming `main` as its worktree, in `home`'s lock folder: main is busy */
function laneLock(home, main) {
  const real = fs.realpathSync.native(main);
  const key = require("node:crypto").createHash("sha256").update(real).digest("hex").slice(0, 12);
  const file = path.join(home, ".trickster", "locks", `lane-${key}-parked.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ pid: process.pid, worktree: real, startedAt: new Date().toISOString() }));
}

module.exports = { laneLock, NEWER, devAfter, temp, packageAt, saveVersion, setCurrent, currentOf, devPackage, tagRepo, claudeHome, VERSION_FILES };
