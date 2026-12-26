// Hand-offs as files (the builder's report is read from them, never from prose): a builder's hand-off of a story
// (status, branch, worktree, PR body, test count; each checked, naming its flag) saved as <state>/handoffs/<id>.json,
// a second one (a fix round) replacing it; and the session's hand-off (what the next session resumes from) in
// <state>/handoffs/session.json with the last 20 before it. Written atomically: a crash leaves the old file or none.
// #1386: a reviewer's or critic's hand-back as <story>-r<n>-<role>.md in the profile's hand-off folder, its first line
// naming the review (docs/specs/review-notes.md). Tests: test/story/phase3-stories.test.js, review-notes.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { readJson, writeJson, writeText, withLock } = require("../lib/artifacts");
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

const NOTE_BYTES = 32000, NOTES_KEPT = 3;

/** Measured on the raw report, cut at a line end (one giant line: at a space, so no token is cut in half) */
function clipNote(text) {
  const bytes = Buffer.from(String(text));
  if (bytes.length <= NOTE_BYTES) return String(text);
  const head = bytes.subarray(0, NOTE_BYTES + 1).toString("utf8");
  const line = head.lastIndexOf("\n");
  return head.slice(0, Math.max(0, line > 0 ? line : head.lastIndexOf(" ")));
}

// scrub first: hide cuts a value at `&` or a zero-width character, and scrub would no longer find the rest
const cleanNote = (text) => require("../../hooks/pinned.js").hide(require("../checks/secrets").scrub(text));

/** The saved notes of one role on one story, oldest first: { n, file, head } (head: the first line's key=value fields) */
function notesOf(folder, id, role) {
  const name = new RegExp(`^${Number(id)}-r(\\d+)-${role}\\.md$`);
  let names = [];
  try { names = fs.readdirSync(folder); } catch (error) { if (error.code !== "ENOENT") throw error; }
  return names.flatMap((one) => {
    const found = name.exec(one);
    if (!found) return [];
    const file = path.join(folder, one), first = fs.readFileSync(file, "utf8").split("\n")[0];
    return [{ n: Number(found[1]), file, head: Object.fromEntries([...first.matchAll(/(\w+)=(\S+)/g)].map((hit) => [hit[1], hit[2]])) }];
  }).sort((a, b) => a.n - b.n);
}

/** One file per agent (`overwrite` false: an existing one stays); the newest 3 per role and story are kept. A cleaner that throws writes nothing.
 *  `via`: handback or stop. A stop's last message never replaces a hand-back's text, unless the harness `refused` that hand-back */
function saveNote(folder, { id, role, lens, verdict, sha, branch, start, agent, at, via = "stop", refused }, text, { overwrite = true, clean = cleanNote } = {}) {
  const body = clean(clipNote(text));
  fs.mkdirSync(folder, { recursive: true });
  withLock(path.join(folder, `${Number(id)}-${role}.notes`), () => {
    const all = notesOf(folder, id, role), mine = all.find((one) => one.head.agent === agent);
    if (mine && (!overwrite || (via === "stop" && mine.head.via === "handback" && !refused))) return;
    const file = mine?.file || path.join(folder, `${Number(id)}-r${(all.at(-1)?.n || 0) + 1}-${role}.md`);
    const head = `${role} lens=${lens || "none"} verdict=${verdict || "none"} sha=${sha || "unknown"} branch=${branch || "unknown"} date=${iso(at)} start=${start || iso(at)} agent=${agent} via=${via}`;
    writeText(file, `${head}\n\n${body}\n`);
    for (const one of notesOf(folder, id, role).slice(0, -NOTES_KEPT)) fs.rmSync(one.file, { force: true });
  });
}

/** The newest note of this role, lens and branch after `since` (ms), or null; a critic's note with no branch counts for the story. The reviewer's
 *  own <id>-<role>.md is named instead when written during that review and no other lens's or branch's review ran over it */
function earlierNote(folder, { id, role, lens, branch, since }) {
  const all = notesOf(folder, id, role);
  const found = all.findLast(({ head }) => head.lens === (lens || "none") && Date.parse(head.date) > since
    && (head.branch === branch || (role === "spec-reviewer" && head.branch === "unknown"))); // a critic's brief often names none
  if (!found) return null;
  const own = path.join(folder, `${Number(id)}-${role}.md`);
  const start = Date.parse(found.head.start), written = isFile(own) ? fs.statSync(own).mtimeMs : 0;
  const theirs = written > start && written <= Date.parse(found.head.date)
    && !all.some(({ head }) => (head.lens !== found.head.lens || head.branch !== found.head.branch) && Date.parse(head.date) >= start);
  return { file: theirs ? own : found.file, ...found.head };
}

/** Generated when printed, from the clone's own stories; session.json never holds a snapshot of the notes. */
function punchText(list) {
  const Notes = require("./list-notes"), counts = new Map();
  const notes = list.items.filter(Notes.isPunch).flatMap(Notes.openNotes);
  for (const note of notes) for (const file of new Set(note.files.length ? note.files : ["(no file)"])) counts.set(file, (counts.get(file) || 0) + 1);
  const clean = (text) => text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "");
  return [`Open punch-list notes: ${notes.length}`, ...[...counts].sort(([a], [b]) => a.localeCompare(b)).map(([file, n]) => `  ${clean(file)}: ${n}`)].join("\n");
}

module.exports = { saveNote, earlierNote, STATUSES, problemsOf, writeHandoff, readHandoff, saveSession, readSession, punchText };
