// Where a version comes from (spec "Claude's defaults": hooks and scripts): the tag v<version> of the trickster
// repository, whose owner is read from this package's plugin manifest, never from the config. `--source` names another
// repository (a mirror; the tests' local fixture, so no test needs the network). git runs with argument arrays, no shell.
// Tests: test/journeys/update.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { OWNER } = require("../../hooks/pinned");
const { copyTree } = require("../lib/artifacts");

// What a saved copy holds: the package as the plugin hooks and the git hooks run it (no tests, no docs)
const PARTS = ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"];
const defaultSource = () => `https://github.com/${OWNER}/trickster.git`;

function git(args, cwd) {
  const ran = spawnSync("git", ["-c", "core.autocrlf=false", ...args], {
    cwd, encoding: "utf8", windowsHide: true, timeout: 180000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  if (ran.error || ran.status !== 0) throw new Error((ran.stderr || ran.error?.message || `exit ${ran.status}`).trim().split(/\r?\n/).pop());
  return ran.stdout;
}

/** The commit tag v<version> points at in `source` (an annotated tag peeled to its commit) */
function tagCommit(source, version) {
  const tag = `refs/tags/v${version}`;
  let listed;
  try { listed = git(["ls-remote", source, tag, `${tag}^{}`]); } catch (error) { throw new Error(`cannot read ${source}: ${error.message}`); }
  const refs = listed.trim().split(/\r?\n/).filter(Boolean).map((line) => line.split(/\s+/));
  const found = refs.find(([, ref]) => ref === `${tag}^{}`) || refs.find(([, ref]) => ref === tag);
  if (!found) throw new Error(`${source} has no tag v${version}`);
  return found[0];
}

/** Tag v<version>'s package parts copied into `into`; refused when the tag no longer points at `commit` */
function fetchTag(source, version, commit, into) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-fetch-"));
  try {
    git(["clone", "--quiet", "--depth", "1", "--branch", `v${version}`, source, tmp]);
    const head = git(["rev-parse", "HEAD"], tmp).trim();
    if (head !== commit) throw new Error(`refused: the tag v${version} moved while it was fetched (${commit}, then ${head})`);
    for (const part of PARTS) if (fs.existsSync(path.join(tmp, part))) copyTree(path.join(tmp, part), path.join(into, part));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

module.exports = { PARTS, defaultSource, tagCommit, fetchTag };
