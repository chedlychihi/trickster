// #1265 (docs/specs/risk-follows-change.md values 1 to 4): the one place that says what a security approval covers: the files
// that ask for the look again, whether it counts at a head, and the reading list. Every doubt means the look is asked.
// A file of the approval gate (approval-carry.js GATE_FILES). Tests: test/merge/risk-follows.test.js, test/unit/risk-names.test.js.
const { riskyHit } = require("../story/route");
const { HARMLESS } = require("../lib/config-router");
const { steeringSet } = require("../checks/short-path");
const { isDocsFile, baseRef } = require("../checks/feature-tests");
const { gitWith } = require("./context");
const Facts = require("../story/facts");
const { refOf } = require("../story/clone");
const { get } = require("../lib/switches");
const { lookCalled, openChanges, CALLED } = require("./accept");
const SD = require("./settings-diff");

/** Decides for a gate without being on the risky list: for the stay only */
const SECOND = new Set([...["facts", "round-cap", "verdict", "verdict-record", "verdict-lows", "verdict-lens", "fact-lines", "call-log", "clone"].map((one) => `scripts/story/${one}.js`),
  ...["config", "config-check", "config-base", "branches", "source", "main-checkout"].map((one) => `scripts/lib/${one}.js`),
  "scripts/lanes/runner.js", "scripts/lanes/approve-cli.js", "bin/trickster.js"]);
/** SECOND, the files that judge an approval (GATE_FILES, read late: the two modules require each other) and every step list */
const second = (file) => SECOND.has(file) || require("./approval-carry").GATE_FILES.includes(file) || /^scripts\/story\/steps[^/]*\.js$/.test(file);
/** Installs, builds or starts something, by name in any folder (a version-only package.json is no changed path) */
const BY_NAME = /(?:^|\/)(?:\.claude-plugin|\.trickster-baselines)\/|(?:^|\/)(?:package\.json|npm-shrinkwrap\.json|go\.sum|\.mcp\.json|\.npmrc|\.gitattributes|dockerfile[^/]*|makefile|[^/]*[.-]lock(?:\.json|\.yaml|b)?|[^/]*\.(?:ya?ml|toml|sh|ps1|cmd|bat|config\.[^/]*))$/i;
const specsAndTests = (file, config) => /\.md$/i.test(file) || isDocsFile(file, config) || HARMLESS.test.test(file);

/** → (file) => must the security-reviewer look at `file` again; `revs`: the commits its mode and the steering imports are read at; throws when unread;
 * `settled`: the settings file's change is ordinary (value 7) */
function asker(root, config, revs, files, git, settled) {
  if (!files.length) return () => false;
  const steers = steeringSet(root, config, revs, files, git);
  const odd = new Set(); // any mode but 100644: a link, a submodule, an executable file, a folder
  for (const rev of revs) for (const row of git(root, "--literal-pathspecs", "ls-tree", "-z", rev, "--", ...files).split("\0").filter(Boolean)) {
    if (!row.startsWith("100644 ")) odd.add(row.slice(row.indexOf("\t") + 1));
  }
  return (file) => {
    if (odd.has(file) || steers(file)) return true;
    if (settled && file === SD.FILE) return riskyHit([file], config, root, { settings: true }) !== null; // its name is a by-name one
    return second(file.toLowerCase()) || BY_NAME.test(file) || riskyHit([file], config, root) !== null;
  };
}

/** Did an approval of these PR paths look at the build at all: one is on the risky list and not all are specs, docs and tests */
const covered = (root, config, files, settled) => files.some((file) => riskyHit([file], config, root, { settings: settled }) !== null) && !files.every((file) => specsAndTests(file, config));

/** Value 1: (file of `delta`) => is the approval at `from` asked again for it at `head`; `before`: the PR's paths at `from` */
function asksSince(root, config, { from, head, tip }, before, delta, git) {
  if (!covered(root, config, before, before.includes(SD.FILE) && SD.sinceFork(root, tip, from, git))) return () => true; // never covered the build: every file
  return asker(root, config, [from, head], delta, git, delta.includes(SD.FILE) && SD.since(root, from, head, tip, git));
}

/** Value 4: the PR's files at `head` the security approval would be asked again for → { risky, files }; null: not read */
function readsOf(root, config, head) {
  try {
    const git = gitWith(8000);
    const { base, live } = config.branches;
    let ref;
    try { ref = baseRef(root, base, git); } catch { ref = baseRef(root, live, git); } // as short-path.js: a single-branch repository
    const tip = git(root, "rev-parse", ref);
    const files = [...require("./approval-carry").pathsOf(root, head, tip).keys()];
    const settled = files.includes(SD.FILE) && SD.sinceFork(root, tip, head, git);
    const risky = files.some((file) => riskyHit([file], config, root, { settings: settled }) !== null);
    return { risky, files: risky ? files.filter(asker(root, config, [git(root, "merge-base", head, tip), head], files, git, settled)) : [] };
  } catch { return null; }
}

/** Value 2: does `role`'s ("card" | "security") approval count at `head`, as the merge asks it → { from } | { why } */
function countsAt(ctx, store, story, role, head, read) {
  const refs = [String(story.id), refOf(story.id, store.clone())];
  const list = Facts.readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
  if (role === "security" && lookCalled(list, refs, ctx.root)) return { why: CALLED };
  const counted = require("../story/steps-ship").sinceBuilt(story, list);
  if (Facts.verdictAt(counted, refs, `${role}-reviewer`, head) === "APPROVED") return { from: head };
  if (get(ctx.root, "approvalCarry").value !== "on") return { why: "approvalCarry is off" };
  const got = require("./approval-carry").atHead(ctx, store, story, head, read);
  return got?.roles[role] ? { from: got.roles[role] } : { why: got?.refused[role] || "the approval is not readable here or not behind the head" };
}

/** Value 3: the sha whose security approval makes a new look at `head` change nothing (the start gate and the call lines ask it);
 * null: not readable in time, or an open CHANGES waits for it */
function lookStands(ctx, store, story, head, list, read) {
  try {
    const at = countsAt(ctx, store, story, "security", head, read);
    if (!at.from) return null;
    const refs = [String(story.id), refOf(story.id, store.clone())];
    const waits = openChanges(list, refs, ctx.root, head).some((one) => /^(security|isolation)-reviewer(\/|$)/.test(one.data.role));
    return waits ? null : at.from;
  } catch { return null; }
}

module.exports = { asksSince, readsOf, countsAt, lookStands };
