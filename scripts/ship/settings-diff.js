// #1265 value 7 (docs/specs/risk-follows-change.md, data file item 7): is the change of the settings file between two commits
// ordinary: only `version` up, or plain test files added to a lane's `files` and `testGlob` that the lane then runs. Read from
// git, never from the folder; every doubt is no. A file of the approval gate. Tests: test/merge/settings-and-day-merge.test.js.
const { isDeepStrictEqual } = require("node:util");
const { gitWith } = require("./context");
const { matches } = require("../lanes/plan");
const { HARMLESS } = require("../lib/config-router");
const { baseRef } = require("../checks/feature-tests");

const FILE = "trickster.config.json";

/** The file at `rev`; throws unless the parser read every byte of it (a key written twice is such a case) */
function read(root, rev, git) {
  const text = git(root, "show", `${rev}:${FILE}`).replace(/^\uFEFF/, "");
  const json = JSON.parse(text);
  if (text.replace(/("(?:\\.|[^"\\])*")|\s+/g, (_, word) => word || "") !== JSON.stringify(json)) throw new Error(`${FILE} is not read in full`);
  return json;
}

const listOf = (value) => (value === undefined ? [] : [].concat(value));
const testName = (file) => typeof file === "string" && !/^\/|[*?[\]{}!\\]|(^|\/)\.\.(\/|$)/.test(file) && HARMLESS.test.test(file);

/** Is `now` the list `old`, in its order, with only new test files that `runs` added */
function grew(old, now, runs) {
  let at = 0;
  const added = [];
  for (const one of now) if (at < old.length && one === old[at]) at += 1; else added.push(one);
  return at === old.length && added.every((one) => testName(one) && !old.includes(one) && now.indexOf(one) === now.lastIndexOf(one) && runs(one));
}

/** All of the file but `version` and the lanes' two lists */
function rest(json) {
  const copy = structuredClone(json);
  delete copy.version;
  for (const lane of copy.lanes || []) { delete lane.files; delete lane.testGlob; }
  return JSON.stringify(copy);
}

function ordinary(root, from, to, git) {
  const [a, b] = [from, to].map((rev) => read(root, rev, git));
  if (!isDeepStrictEqual(a.version, b.version) && !(b.version > a.version)) return false;
  // the same content in other bytes (white space, say) is neither of the two ordinary moves
  if (isDeepStrictEqual(a, b)) return git(root, "rev-parse", `${from}:${FILE}`) === git(root, "rev-parse", `${to}:${FILE}`);
  if (rest(a) !== rest(b)) return false; // so both have the same lanes, in the same order
  return (b.lanes || []).every((lane, at) => {
    const old = a.lanes[at];
    if (old.testGlob === undefined && lane.testGlob !== undefined) return false; // a first testGlob replaces what the command ran
    const words = String(lane.command).split(/\s+/).filter((word) => !word.startsWith("-")).map((word) => word.replace(/["']/g, ""));
    const runs = (file) => matches(file, [...words, ...listOf(lane.testGlob)]);
    return grew(listOf(old.files), listOf(lane.files), runs) && grew(listOf(old.testGlob), listOf(lane.testGlob), runs);
  });
}

const tried = (ask) => { try { return ask(); } catch { return false; } };

/** The pull request's own change at `head`, from its fork with `base` (a commit or ref) */
const sinceFork = (root, base, head, git = gitWith(8000)) => tried(() => ordinary(root, git(root, "merge-base", base, head), head, git));

/** The change since the approved commit `from`, with what main (at `tip`) changed since taken out first; a conflict: no */
const since = (root, from, head, tip, git = gitWith(8000)) => tried(() => {
  const main = git(root, "merge-base", head, tip);
  return ordinary(root, git(root, "merge-tree", "--write-tree", from, main).split("\n")[0].trim(), head, git);
});

/** A checkout's own branch against the base named `base`; a change not yet committed: no */
const ofWork = (root, base, git = gitWith(5000)) => tried(() => !git(root, "status", "--porcelain", "--", FILE) && sinceFork(root, baseRef(root, base, git), "HEAD", git));

module.exports = { FILE, sinceFork, since, ofWork };
