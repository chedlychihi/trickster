// Where a version comes from (spec "Claude's defaults": hooks and scripts): the tag v<version> of the trickster
// repository, whose owner is read from this package's plugin manifest, never from the config. `--source` names another
// repository (a mirror; the tests' local fixture, so no test needs the network). git runs with argument arrays, no
// shell, the source after `--` (never read as an option) and no git hook (a global post-checkout one included); the
// tag's own commit is fetched and checked out, never a branch of the same name, and a link in its tree is refused.
// Tests: test/install/update.test.js, test/install/phase8-update-safety.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { OWNER } = require("../../hooks/pinned");
const { copyTree } = require("../lib/artifacts");
const { redact } = require("../lib/address");

// What a saved copy holds: the package as the plugin hooks and the git hooks run it (no tests, no docs)
const PARTS = ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"];
// #1172: what Claude Code fetches for an install (sparsePaths, --sparse); frozen: new code goes inside one of these
const FOLDERS = PARTS.filter((part) => part !== "package.json").sort(); // the root files always come along
const defaultSource = () => `https://github.com/${OWNER}/trickster.git`;

/** A source git reads as a repository: a URL or a folder, never text starting with "-" (an option) */
function checkSource(source) {
  if (typeof source !== "string" || !source.trim() || source.trim().startsWith("-")) throw new Error(`refused source ${redact(JSON.stringify(source))}: a source is a repository URL or folder, never a git option`);
  return source;
}

function git(args, { cwd, hooks }) {
  const ran = spawnSync("git", ["-c", "core.autocrlf=false", "-c", "protocol.ext.allow=never", "-c", `core.hooksPath=${hooks}`, ...args], {
    cwd, encoding: "utf8", windowsHide: true, timeout: 180000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  if (ran.error || ran.status !== 0) throw new Error(redact((ran.stderr || ran.error?.message || `exit ${ran.status}`).trim().split(/\r?\n/).pop()));
  return ran.stdout;
}

/** fn(dir, hooks) with a throwaway folder holding an empty hooks folder; removed after */
function inTemp(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-fetch-"));
  const hooks = path.join(tmp, "no-hooks");
  fs.mkdirSync(hooks);
  try { return fn(tmp, hooks); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** The commit tag v<version> points at in `source` (an annotated tag peeled to its commit) */
function tagCommit(source, version) {
  checkSource(source);
  const tag = `refs/tags/v${version}`;
  return inTemp((tmp, hooks) => {
    let listed;
    try { listed = git(["ls-remote", "--", source, tag, `${tag}^{}`], { cwd: tmp, hooks }); } catch (error) { throw new Error(`cannot read ${redact(source)}: ${error.message}`); }
    const refs = listed.trim().split(/\r?\n/).filter(Boolean).map((line) => line.split(/\s+/));
    const found = refs.find(([, ref]) => ref === `${tag}^{}`) || refs.find(([, ref]) => ref === tag);
    if (!found) throw new Error(`${redact(source)} has no tag v${version}`);
    return found[0];
  });
}

/** The tags of `source` as `git ls-remote --tags` lists them (`v0.1.3`, `v0.1.4-dev.1`, …), never through gh */
function listTags(source) {
  checkSource(source);
  const listed = inTemp((tmp, hooks) => git(["ls-remote", "--tags", "--", source], { cwd: tmp, hooks }));
  return listed.split(/\r?\n/).map((line) => line.split(/\s+/)[1]).filter((ref) => ref && !ref.endsWith("^{}")).map((ref) => ref.replace(/^refs\/tags\//, ""));
}

/** Tag v<version>'s package parts copied into `into`; refused when the tag no longer points at `commit` or holds a link */
function fetchTag(source, version, commit, into) {
  checkSource(source);
  inTemp((tmp, hooks) => {
    const repo = path.join(tmp, "repo");
    git(["init", "--quiet", repo], { cwd: tmp, hooks });
    // the version only (#1251): no history, and no file before the checkout below asks for it (a source that cannot leave
    // files out sends them all). Such a fetch needs a named remote; checkSource keeps the source from being an option.
    git(["remote", "add", "origin", source], { cwd: repo, hooks });
    git(["fetch", "--quiet", "--no-tags", "--depth=1", "--filter=blob:none", "origin", `+refs/tags/v${version}:refs/tags/v${version}`], { cwd: repo, hooks });
    const head = git(["rev-parse", `refs/tags/v${version}^{commit}`], { cwd: repo, hooks }).trim();
    if (head !== commit) throw new Error(`refused: the tag v${version} moved while it was fetched (${commit}, then ${head})`);
    const links = git(["ls-tree", "-r", head], { cwd: repo, hooks }).split(/\r?\n/).filter((line) => line.startsWith("120000 ")).map((line) => line.split("\t")[1]);
    if (links.length) throw new Error(`refused: tag v${version} holds a link (${links.join(", ")}): a saved copy holds files only`);
    fs.mkdirSync(path.join(repo, ".git", "info"), { recursive: true });
    fs.writeFileSync(path.join(repo, ".git", "info", "sparse-checkout"), PARTS.map((part) => `/${part}\n`).join(""));
    git(["-c", "core.sparseCheckout=true", "checkout", "--quiet", "--detach", head], { cwd: repo, hooks });
    for (const part of PARTS) if (fs.existsSync(path.join(repo, part))) copyTree(path.join(repo, part), path.join(into, part));
  });
}

/** The package files (PARTS) that differ between two trees, as forward-slash paths; line endings do not count (a
 * plugin cache may be checked out with git's autocrlf) */
function differences(a, b) {
  const files = (root) => {
    const found = new Map();
    const walk = (rel) => {
      const full = path.join(root, rel);
      if (!fs.existsSync(full)) return;
      if (fs.statSync(full).isFile()) { found.set(rel.split(path.sep).join("/"), full); return; }
      for (const name of fs.readdirSync(full)) walk(path.join(rel, name));
    };
    for (const part of PARTS) walk(part);
    return found;
  };
  const left = files(a);
  const right = files(b);
  const text = (file) => fs.readFileSync(file, "latin1").replace(/\r\n/g, "\n");
  return [...new Set([...left.keys(), ...right.keys()])].sort().filter((rel) => !left.has(rel) || !right.has(rel) || text(left.get(rel)) !== text(right.get(rel)));
}

module.exports = { PARTS, FOLDERS, defaultSource, checkSource, tagCommit, fetchTag, listTags, differences, redact };
