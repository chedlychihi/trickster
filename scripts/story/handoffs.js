// Hand-offs as files (the builder's report is read from them, never from prose): a builder's hand-off of a story
// (status, branch, worktree, PR body, test count; each checked, naming its flag) saved as <state>/handoffs/<id>.json,
// a second one (a fix round) replacing it; and the session's hand-off (what the next session resumes from) in
// <state>/handoffs/session.json with the last 20 before it. Written atomically: a crash leaves the old file or none.
// Tests: test/phase3-stories.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { iso } = require("./text");

const STATUSES = ["DONE", "DONE_WITH_CONCERNS", "BLOCKED"];
const MAX_SESSION = 4000;
const KEEP = 20;

const folderOf = (stateDir) => path.join(stateDir, "handoffs");
const isDir = (target) => fs.existsSync(target) && fs.statSync(target).isDirectory();
const isFile = (target) => fs.existsSync(target) && fs.statSync(target).isFile();
// real paths: git answers the long form (runneradmin) of an 8.3 short folder (RUNNER~1)
const real = (target) => { try { return fs.realpathSync.native(target); } catch { return path.resolve(target); } };
const same = (a, b) => real(a).toLowerCase() === real(b).toLowerCase();

/** The branch a git worktree folder is on; null when the folder is no worktree top of its own */
function branchOf(worktree) {
  const git = (...args) => spawnSync("git", args, { cwd: worktree, encoding: "utf8", windowsHide: true });
  const top = git("rev-parse", "--show-toplevel");
  if (top.status !== 0 || !same(top.stdout.trim(), worktree)) return null;
  const head = git("rev-parse", "--abbrev-ref", "HEAD");
  return head.status === 0 ? head.stdout.trim() : null;
}

/** The problems of a hand-off's values, each naming its flag; none: [] */
function problemsOf(id, values) {
  const found = [];
  if (!/^\d+$/.test(String(id)) || Number(id) < 1) found.push(`story: "${id}" is not a story number`);
  if (!STATUSES.includes(values.status)) found.push(`--status: ${values.status ? `"${values.status}"` : "missing"}, one of ${STATUSES.join(", ")}`);
  if (!values.branch || /\s/.test(values.branch)) found.push(`--branch: ${values.branch ? `"${values.branch}" is not a branch name` : "missing"}`);
  if (!/^\d+\/\d+$/.test(values.tests || "")) found.push(`--tests: ${values.tests ? `"${values.tests}"` : "missing"}, passed/total like "29/29"`);
  if (!values.worktree || !path.isAbsolute(values.worktree) || !isDir(values.worktree)) found.push(`--worktree: ${values.worktree ? `"${values.worktree}"` : "missing"}, an absolute path of an existing folder`);
  else if (values.branch) {
    const on = branchOf(values.worktree);
    if (on && on !== values.branch) found.push(`--worktree: ${values.worktree} is on ${on}, not ${values.branch}`);
  }
  if (!values.prBody || !path.isAbsolute(values.prBody) || !isFile(values.prBody)) found.push(`--pr-body: ${values.prBody ? `"${values.prBody}"` : "missing"}, an absolute path of an existing file`);
  return found;
}

/** Saves a story's hand-off → { saved: path } or { problems } (nothing written) */
function writeHandoff(stateDir, id, values, { now = Date.now() } = {}) {
  const problems = problemsOf(id, values);
  if (problems.length) return { problems };
  const file = path.join(folderOf(stateDir), `${Number(id)}.json`);
  const { status, branch, worktree, prBody, tests } = values;
  writeJson(file, { id: Number(id), status, branch, worktree, prBody, tests, at: iso(now) });
  return { saved: file };
}

/** A story's saved hand-off, or null */
const readHandoff = (stateDir, id) => (/^\d+$/.test(String(id)) ? readJson(path.join(folderOf(stateDir), `${Number(id)}.json`), null) : null);

/** The session's hand-off saved; the one before goes to its history (the last 20) → { status, session } or a refusal */
function saveSession(stateDir, text, { now = Date.now(), changes = [] } = {}) {
  const words = String(text ?? "").trim();
  if (!words) return { status: 400, error: "Write the hand-off first" };
  if (words.length > MAX_SESSION) return { status: 400, error: `A hand-off is ${MAX_SESSION} characters at most (long output goes to a file it names)` };
  const file = path.join(folderOf(stateDir), "session.json");
  const before = readJson(file, null);
  const session = { text: words, at: iso(now), ...(changes.length ? { changes } : {}), history: [...(before?.history || []), ...(before?.text ? [{ text: before.text, at: before.at }] : [])].slice(-KEEP) };
  writeJson(file, session);
  return { status: 200, session };
}

const readSession = (stateDir) => readJson(path.join(folderOf(stateDir), "session.json"), null);

/**
 * The checkpoint (a hook's hand-off, docs/specs/session-checkpoint.md) saved into session.json's own `checkpoint` field,
 * replacing the last one; the person's text and history stay. Under the file's lock; a file that does not parse throws
 * (it is left as it is, never set aside by a hook)
 */
function saveCheckpoint(stateDir, checkpoint) {
  const file = path.join(folderOf(stateDir), "session.json");
  return withLock(file, () => {
    let before = {};
    try { before = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")); } catch (error) { if (error.code !== "ENOENT") throw error; }
    writeJson(file, { ...before, checkpoint });
  });
}

module.exports = { STATUSES, problemsOf, writeHandoff, readHandoff, saveSession, readSession, saveCheckpoint };
