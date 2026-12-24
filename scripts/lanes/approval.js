// Per-clone command approvals in `<dir>/approvals.json`, dir = the clone's trust folder (main-checkout.js trustDir).
// The owner approves a lane with `trickster approve <lane>` (approve-cli.js), which setup's `ask` permission rule puts
// behind Claude Code's own prompt; a check only reads approvals and never asks (#42).
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { stateDir } = require("../lib/main-checkout");
const { git } = require("../ship/context");

// Control characters (C0, DEL, C1) and invisible or direction-changing marks can hide text in the prompt.
const HIDING = /[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/;
const passNames = (pass) => [...new Set(pass)].sort();

/** The approval covers the command and the env.pass names it gets (a PR adding a secret name asks again). */
function commandHash(command, pass = []) {
  const hash = createHash("sha256").update(command);
  if (pass.length) hash.update(`\0env.pass=${passNames(pass).join(",")}`);
  return hash.digest("hex");
}

// #315: a `<runner> --test --test-timeout=N test/...` lane's head is approved
// apart from its paths, and each path must be a free path. The rule is code, never config.
const FLAGS = / --test --test-timeout=\d+$/;

/** { head, paths } of a free-path eligible command (head: the text before the first `test/` token); null otherwise */
function testParts(command) {
  const words = command.split(" ");
  const at = words.findIndex((word) => word.startsWith("test/"));
  const head = words.slice(0, at).join(" ");
  return at > 0 && FLAGS.test(head) ? { head, paths: words.slice(at) } : null;
}

/** The keys an approval of this command saves: the exact command, and for an eligible one its head */
function keys(command, pass = [], testGlob) {
  if (testGlob) return [commandHash(`${testParts(command)?.head || command}\0testGlob=${JSON.stringify(testGlob)}`, pass)];
  const parts = testParts(command);
  return [commandHash(command, pass), ...(parts ? [commandHash(`${parts.head}\0test-files`, pass)] : [])];
}

/** Why a path is not free, or null: `test/<name>.test.js`, letters, digits and `._-/` only, no `..`, tracked, no link */
// untracked (#1260, `tests run` only): the file need not be in git, and may hold a space (it runs as one argument)
function pathProblem(root, file, tracked, untracked) {
  if (file.split("/").includes("..")) return "..";
  if (!untracked && tracked && !tracked.has(file)) return "not tracked"; // said first: a new name may hold a space
  if ((untracked ? /[^\p{L}\p{Nd}._/ -]/u : /[^\p{L}\p{Nd}._/-]/u).test(file)) return "shell character";
  if (!/^test\/.+\.test\.js$/.test(file)) return "not a .test.js under test/";
  if (!tracked && !untracked) return null;
  const missing = untracked ? "no such file" : "not tracked";
  for (let at = file.indexOf("/"); ; at = file.indexOf("/", at + 1)) {
    const part = at < 0 ? file : file.slice(0, at);
    let stat;
    try { stat = fs.lstatSync(path.join(root, part)); } catch { return missing; } // tracked but deleted
    if (stat.isSymbolicLink()) return "link"; // a junction too
    if (at < 0) return stat.isFile() ? null : missing;
  }
}

// Checking approval must never create state or move a corrupt file.
function readSaved(dir) {
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(dir, "approvals.json"), "utf8").replace(/^﻿/, ""));
    return saved && typeof saved === "object" ? saved : {};
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return {};
    throw error;
  }
}

/** null when approved; else the reason for the refusal line ("" for none). Free paths count only given `root`, the checkout */
// untracked: the file list of a `tests run`, taken as given instead of the command's words
function refusal(dir, command, pass = [], root, testGlob, untracked) {
  if (HIDING.test(command)) return "";
  const saved = readSaved(dir), [exact, head] = keys(command, pass, testGlob);
  if (saved[exact] === true && !testGlob) return null;
  if (testGlob && saved[exact] !== true) return "(the runner, flags or testGlob changed)";
  const parts = root && (head || testGlob) && testParts(command);
  if (testGlob && !parts) return null; // unexpanded lane: expansion validates every path before running
  if (!parts) return "";
  if (!testGlob && saved[head] !== true) return "(the runner or flags changed)";
  if (untracked && command !== [parts.head, ...untracked].join(" ")) return "";
  const first = (tracked) => (untracked || parts.paths).map((file) => ({ file, problem: pathProblem(root, file, tracked, Boolean(untracked)) })).find((one) => one.problem);
  let bad = first(null); // the shape first: git sees only well-formed paths
  if (!bad && !untracked) {
    let tracked;
    try { tracked = new Set(git(root, "--literal-pathspecs", "ls-files", "-z", "--", ...parts.paths).split("\0")); } catch { tracked = new Set(); }
    bad = first(tracked);
  }
  return bad ? `(test file paths may change; ${bad.file}: ${bad.problem})` : null;
}

const isApproved = (dir, command, pass = [], root, testGlob) => refusal(dir, command, pass, root, testGlob) === null;

/** Records the approval of this command (with these env.pass names); throws on a command that can hide text */
function record(dir, command, pass = [], testGlob) {
  if (HIDING.test(command)) throw new Error(`refused command ${JSON.stringify(command)}: it holds a control character or invisible mark that can hide text`);
  const file = path.join(dir, "approvals.json");
  fs.mkdirSync(dir, { recursive: true });
  withLock(file, () => writeJson(file, { ...readJson(file, {}), ...Object.fromEntries(keys(command, pass, testGlob).map((key) => [key, true])) }));
}

/**
 * The one line that approves a lane: `node "<abs>/bin/trickster.js" approve <lane>` (forward slashes), the CLI that is
 * running; a pinned copy inside a worktree names the main checkout's pinned copy (setup's `ask` rule covers the line).
 */
function approveLine(lane, root) {
  let cli = path.resolve(__dirname, "..", "..", "bin", "trickster.js");
  const copy = /[\\/]pkg[\\/](v[^\\/]+)[\\/]bin[\\/]trickster\.js$/.exec(cli);
  if (copy && root) {
    try {
      const main = path.join(stateDir(root), "pkg", copy[1], "bin", "trickster.js");
      if (fs.existsSync(main)) cli = main;
    } catch { /* no config here: the running copy it is */ }
  }
  return `node "${cli.replace(/\\/g, "/")}" approve ${lane}`;
}

/** true when approved; otherwise names the command and how the owner approves it (never asks) */
async function approve(dir, command, { pass = [], lane, root, testGlob, untracked, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  const why = refusal(dir, command, pass, root, testGlob, untracked);
  if (why === null) return true;
  const names = passNames(pass);
  const how = lane ? approveLine(lane, root) : "trickster approve <lane>";
  err(`trickster: unapproved command ${JSON.stringify(command)}${why ? ` ${why}` : ""}${names.length ? ` with env.pass ${JSON.stringify(names)}` : ""}; the owner approves it in this clone: ${how} (Claude Code asks them first).`);
  return false;
}

module.exports = { HIDING, commandHash, isApproved, refusal, record, approve, approveLine, passNames, keys, readSaved, testParts, pathProblem };
