// Helpers of the #668 changelog-fragment tests: a throwaway git repo (spaces, non-ASCII, fixed author, no global git
// config) holding a CHANGELOG.md and a fragments folder, and the config builders. Nothing here starts a process that outlives its call.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ROOT, PIN } = require("./project");

// Required inside each test: a module not built yet fails its own tests, never the whole file
const mod = (...parts) => require(path.join(ROOT, ...parts));
const join = (...args) => mod("scripts", "story", "changelog.js").join(...args);
const valid = (extra = {}) => ({ version: 1, trickster: PIN, ...extra });
const cfg = (fragments) => mod("scripts", "lib", "config.js").withDefaults(valid(fragments === undefined ? {} : { changelog: { fragments } }));
// an empty file, not the null device: git refuses the Windows null device as a config path
const CFG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "changelog cfg é "));
const EMPTY = path.join(CFG_DIR, "gitconfig");
fs.writeFileSync(EMPTY, "");
process.on("exit", () => { try { fs.rmSync(CFG_DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: EMPTY, GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com", GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z" };
const g = (cwd, ...args) => execFileSync("git", ["-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...args], { cwd, env: ENV, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
const INTRO = "# Changelog\n\nHistory of the project é.\n\n";
const BASE = `${INTRO}## 0.1.0\n\nEarlier entry.\n`;

/** A committed repo with a CHANGELOG.md (text), the folder holding README.md; repo.add(files, message) commits files */
function repo(t, { changelog = BASE, folder = "docs/changes" } = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  const root = path.join(temp, "my project");
  t.after(() => { try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  fs.mkdirSync(root);
  g(root, "init", "-q", "-b", "main");
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  const add = (files, message) => { for (const [file, text] of Object.entries(files)) write(file, text); g(root, "add", "-A"); g(root, "commit", "-q", "-m", message); };
  const out = [];
  const err = [];
  const run = (config, version) => ({ code: join(root, { version, config, out: (s) => out.push(s), err: (s) => err.push(s) }), text: out.concat(err).join("\n") });
  const read = (file = "CHANGELOG.md") => fs.readFileSync(path.join(root, file), "utf8");
  if (changelog !== null) write("CHANGELOG.md", changelog);
  write(`${folder}/README.md`, "A fragment is one story's history entry. Join: trickster changelog join.\n");
  g(root, "add", "-A");
  g(root, "commit", "-q", "-m", "start");
  return { root, add, write, run, read, out, err, d: (name) => `${folder}/${name}` };
}
/** Every file of the tree but .git, as text (the "tree is unchanged" proof) */
function snap(root, dir = root) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.name !== ".git")
    .map((e) => (e.isDirectory() ? snap(root, path.join(dir, e.name)) : `${path.relative(root, path.join(dir, e.name))}=${fs.readFileSync(path.join(dir, e.name), "latin1")}`)).join("|");
}


module.exports = { mod, join, valid, cfg, g, repo, snap, ENV, INTRO, BASE };
