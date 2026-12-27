// early: reads every script, to keep git's messages about a remote address cleaned (#1233)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

// Git quotes the remote address, password and all. A file that runs one of these four commands takes the text through
// scripts/lib/address.js, or through ship/context's git and no git process of its own, or says here why nothing can show.
const COMMAND = /[[(,]\s*["'](?:fetch|push|clone|ls-remote)["']\s*[,\]]/;
const CLEANS = /require\(["'][^"']*\/address["']\)/;
const CONTEXT = /require\(["'](?:\.\.\/ship|\.)\/context["']\)/;
const OWN_GIT = /\b(?:spawn|spawnSync|execFile|execFileSync|exec|execSync)\(\s*["']git["']/;

const LOCAL = "fetches and clones local folders only, never a remote address";
const UNREAD = "git's stderr and the error are never quoted: only the status or stdout";
const WORD = "the word is data here: no network command is run";
const EXCEPTIONS = {
  "codex/collect.js": LOCAL, "codex/moved.js": LOCAL, "codex/partial.js": LOCAL, "codex/tree.js": LOCAL,
  "git-guard.js": UNREAD, "install/ci-workflow.js": UNREAD, "ship/approval-carry.js": UNREAD,
  "story/checklist.js": UNREAD, "story/cloud.js": UNREAD, "story/drawings-current.js": UNREAD, "story/facts.js": UNREAD,
  "story/git-done.js": UNREAD, "story/orchestrate.js": UNREAD, "story/points-apply.js": UNREAD, "story/typed-set.js": UNREAD,
  "takeover/check.js": UNREAD, "takeover/remote.js": UNREAD,
  "ship/dev-release.js": "its own git runs local plumbing; the fetch and push go through ship/context",
  "install/first-push.js": "quotes git's message through repo-state's redact",
  "hooks/git-flags-nest.js": WORD, "hooks/git-flags.js": WORD, "hooks/lost-worktree.js": WORD, "lanes/lane-times.js": WORD,
  "lib/profile.js": WORD, "story/cli.js": WORD,
};

const scripts = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? scripts(path.join(dir, one.name))
  : one.name.endsWith(".js") ? [path.join(dir, one.name)] : []));
const cleaned = (text) => CLEANS.test(text) || (CONTEXT.test(text) && !OWN_GIT.test(text));
const open = [path.join(ROOT, "scripts"), path.join(ROOT, "bin")].flatMap(scripts).flatMap((file) => {
  const text = fs.readFileSync(file, "utf8");
  return COMMAND.test(text) && !cleaned(text) ? [path.relative(path.join(ROOT, "scripts"), file).replace(/\\/g, "/")] : [];
});

test("refuses a file that runs a git network command and neither cleans git's message nor is excepted", () => {
  assert.deepEqual(open.filter((file) => !EXCEPTIONS[file]), []);
});

test("refuses an exception no file needs any more", () => {
  assert.deepEqual(Object.keys(EXCEPTIONS).filter((file) => !open.includes(file)), []);
});
