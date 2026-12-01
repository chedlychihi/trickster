// Feature-tests gate: a branch changing code has its tests written first and changed too.
const { needsTests, testsWrittenOf } = require("../story/cards");
const { slash, under, matches, git, names } = require("./files");
const { remoteBase } = require("../lib/branches");

/** Test-side, never code: a top-level test/ or tests/ file (fixtures, helpers) or a test source; never under .claude/ or a runtime path */
const isTestFile = (file, config = {}) => {
  file = slash(file);
  const low = file.toLowerCase(); // a case-insensitive checkout writes .CLAUDE/ into .claude/
  if (under(low, ".claude/")) return false;
  const runtime = config.runtime || {};
  if ([...(runtime.paths || []), ...(runtime.protected || []), ...(runtime.scanRoots || [])].some((folder) => under(low, slash(folder).toLowerCase()))) return false;
  return /^(?:test|tests)\//.test(file) || isTestSource(file, config);
};

const lanePatterns = (config) => [...(config.lanes || []), ...(config.extensions || []).filter((item) => item.kind === "lane")]
  .flatMap((lane) => lane.files || []);
/** A file that holds tests by its name or a lane's patterns (a fixture or helper under test/ is not one) */
function isTestSource(file, config = {}) {
  file = slash(file);
  return /(?:\.test\.|_test\.|\.spec\.)[^/]+$|(?:^|\/)test_[^/]+\.py$/.test(file)
    || lanePatterns(config).some((pattern) => matches(file, pattern) || (pattern.endsWith("/") && under(file, pattern)));
}

function isCodeFile(file, config) {
  if (isTestFile(file, config)) return false;
  const runtime = config.runtime || {};
  if ([...(runtime.paths || []), ...(runtime.protected || []), ...(runtime.scanRoots || [])].some((folder) => under(file, folder))) return true;
  return !/^docs?\//i.test(file) && /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|swift|c|cc|cpp|h|hpp|cs|rb|php|sh|ps1|sql|vue|svelte|html|css|scss)$/i.test(file);
}

/** The qualifying "Tests first:" commits (a test file added or changed before the first code commit) and the index of the first code commit (-1: none) */
function testsFirst(commits, config) {
  const firstCode = commits.findIndex((one) => !one.merge && one.files.some((file) => isCodeFile(file, config)));
  const tests = commits.filter((one, at) => /^Tests first:/i.test(one.subject) && !one.merge
    && (one.added || one.files).some((file) => isTestSource(file, config)) && (firstCode < 0 || at < firstCode));
  return { tests, firstCode };
}

/** Fail closed: every file of every own commit is a test file by name or folder (no lane patterns), and a base sync differs from its base parents only in test files */
const testOnly = (commits, config = {}) => commits.some((one) => !one.merge)
  && commits.every((one) => (one.merge ? one.own || [] : one.files).every((file) => isTestFile(file, { runtime: config.runtime })));

// Commits are the branch's own (first-parent), oldest first: { hash, subject, files, added?, merge? }. `added` lists
// the added or modified files (default: files); a merge brings the base's work in, so it is never "first code".
// factCommit is the hash resolved as a git commit by the caller.
function checkFeatureTests({ story, config, commits, fact, factCommit }) {
  if (!needsTests(story, config)) return [];
  if (testOnly(commits, config)) return [];
  const problems = [];
  if (!fact) problems.push("missing tests-written fact");
  else if (!factCommit) problems.push("tests-written commit does not exist in git");
  const { tests } = testsFirst(commits, config);
  if (!tests.length) problems.push('branch needs a "Tests first:" commit adding or changing a test file before its first code commit');
  if (factCommit && !tests.some((one) => one.hash === factCommit)) problems.push("tests-written commit is not a qualifying Tests first: commit on this branch");
  return problems;
}

/** origin/<base> first (a local base branch is often stale), then the local one; neither: a named error */
function baseRef(root, base) {
  for (const ref of [remoteBase(base), `refs/heads/${base}`]) {
    try { git(root, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`); return ref; } catch { /* try the next */ }
  }
  throw new Error(`base branch not found: neither origin/${base} nor ${base} exists here (git fetch, or set branches.base)`);
}

/** The branch's own commits since its fork from the base, oldest first (checkFeatureTests' shape) */
function branchCommits(root, store, branch) {
  if (branch.startsWith("-") || !/^[\w./-]+$/.test(branch)) throw new Error("invalid story branch");
  const base = baseRef(root, store.config.branches.base);
  const fork = git(root, "merge-base", base, branch).trim();
  const inBase = (hash) => { try { git(root, "merge-base", "--is-ancestor", hash, base); return true; } catch { return false; } };
  // The branch's own line: a base sync merge's second parent is the base's history, not this branch's work.
  const lines = git(root, "rev-list", "--reverse", "--first-parent", "--parents", `${fork}..${branch}`, "--").trim().split(/\r?\n/).filter(Boolean);
  return lines.map((line) => {
    const [hash, parent, ...others] = line.split(" ");
    const status = names(git(root, "diff-tree", "--no-commit-id", "--name-status", "--no-renames", "-r", "-z", parent, hash, "--"));
    const changes = [];
    for (let at = 0; at + 1 < status.length; at += 2) changes.push([status[at], status[at + 1]]);
    // only a base sync is exempt: a merged side branch's code counts (its diff against the first parent holds it)
    const own = [...new Set(others.flatMap((other) => names(git(root, "diff-tree", "--name-only", "--no-renames", "-r", "-z", other, hash, "--"))))];
    return { hash, own, subject: git(root, "show", "-s", "--format=%s", hash).trim(), merge: others.length > 0 && others.every(inBase),
      files: changes.map(([, file]) => file), added: changes.filter(([kind]) => /^[AM]/.test(kind)).map(([, file]) => file) };
  });
}

function inspectFeatureTests(root, store, story) {
  if (!needsTests(story, store.config)) return [];
  const fact = testsWrittenOf(store, story.id);
  let factCommit = null;
  if (/^[a-f0-9]{4,40}$/i.test(fact?.data?.commit || "")) {
    try { factCommit = git(root, "rev-parse", "--verify", `${fact.data.commit}^{commit}`).trim(); } catch { /* absent commits refuse below */ }
  }
  const commits = branchCommits(root, store, story.link?.branch || fact?.data?.branch || "HEAD");
  return checkFeatureTests({ story, config: store.config, commits, fact, factCommit });
}

function run(root, store, id, { out = console.log, err = console.error } = {}) {
  const story = store.read().items.find((one) => String(one.id) === String(id));
  if (!story) { err(`No story #${id}`); return 1; }
  const problems = inspectFeatureTests(root, store, story);
  if (problems.length) { for (const line of problems) err(`#${id}: ${line}`); return 1; }
  out(`#${id}: tests-first check passed${needsTests(story, store.config) ? "" : " (skipped for this kind)"}`);
  return 0;
}

module.exports = { isTestFile, isTestSource, isCodeFile, checkFeatureTests, testsFirst, branchCommits, testOnly, inspectFeatureTests, baseRef, run };
