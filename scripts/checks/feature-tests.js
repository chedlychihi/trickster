// Feature-tests gate: a branch changing code has its tests written first and changed too.
const { needsTests, testsWrittenOf, labelled } = require("../story/cards");
const { slash, under, matches, git, gitWith, names, couldNot } = require("./files");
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

const CODE_EXT = /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|swift|c|cc|cpp|h|hpp|cs|rb|php|sh|ps1|sql|vue|svelte|html|css|scss)$/i;

function isCodeFile(file, config) {
  if (isTestFile(file, config)) return false;
  const runtime = config.runtime || {};
  if ([...(runtime.paths || []), ...(runtime.protected || []), ...(runtime.scanRoots || [])].some((folder) => under(file, folder))) return true;
  return !/^docs?\//i.test(file) && CODE_EXT.test(file);
}

const DOC_EXT = /\.(?:md|txt|rst|adoc|png|jpe?g|gif|svg|webp|pdf)$/i;

/** A file of the docs/ or doc/ folder (any letter case) that is not code: a document extension (allow-list, all else is code), no runtime path */
function isDocsFile(file, config = {}) {
  file = slash(file);
  const runtime = config.runtime || {};
  const folders = [...(runtime.paths || []), ...(runtime.protected || []), ...(runtime.scanRoots || [])].map((one) => slash(one).toLowerCase());
  return /^docs?\//i.test(file) && DOC_EXT.test(file) && !isCodeFile(file, config) && !folders.some((folder) => under(file.toLowerCase(), folder));
}

/** The qualifying "Tests first:" commits (a test file added or changed before the first code commit) and the index of the first code commit (-1: none) */
function testsFirst(commits, config) {
  const firstCode = commits.findIndex((one) => !one.merge && one.files.some((file) => isCodeFile(file, config)));
  const tests = commits.filter((one, at) => labelled(one.message ?? one.subject) && !one.merge
    && (one.added || one.files).some((file) => isTestSource(file, config)) && (firstCode < 0 || at < firstCode));
  return { tests, firstCode };
}

/** #1121: a "Tests first:" commit after a sibling part's code still counts for its own part when it changes test files only */
const laterTests = (commits, hash, config = {}) => commits.some((one, at) => one.hash === hash && !one.merge && labelled(one.message ?? one.subject)
  && (() => { const code = testsFirst(commits, config).firstCode; return code >= 0 && at > code; })() // only after some code commit
  && one.files.length > 0 && one.files.every((file) => isTestFile(file, { runtime: config.runtime })) && one.files.some((file) => isTestSource(file, config)));

/** Fail closed: every file of every own commit is a test file by name or folder (no lane patterns), and a base sync differs from its base parents only in test files */
const testOnly = (commits, config = {}, net) => commits.some((one) => !one.merge)
  && commits.every((one) => (one.merge ? one.own || [] : one.files).every((file) => isTestFile(file, { runtime: config.runtime })))
  && (!net || net.every((file) => isTestFile(file, { runtime: config.runtime })));

/** Docs-only likewise (`links`: a symlink, submodule or any non-100644 entry, is never docs); `net` is the PR's whole diff */
const docsOnly = (commits, config = {}, net) => commits.some((one) => !one.merge)
  && commits.every((one) => !(one.links || []).length && (one.merge ? one.own || [] : one.files).every((file) => isDocsFile(file, config)))
  && (!net || net.every((file) => isDocsFile(file, config)));

/** #756: the one exemption from tests-first: every file of the branch (own commits and net diff) is a test file or a document, never a link */
const exempt = (commits, config = {}, net) => {
  const plain = (file) => isTestFile(file, { runtime: config.runtime }) || isDocsFile(file, config);
  return commits.some((one) => !one.merge) && commits.every((one) => !(one.links || []).length && (one.merge ? one.own || [] : one.files).every(plain)) && (!net || net.every(plain));
};

/** #973: a docs or chore story may grow code: where fixes are tested first, it counts as a fix */
const codeLike = (story, config) => ["docs", "chore"].includes(story.kind) && (config.prGate?.testsFirst || []).includes("fix");
/** Whether the branch's commits must be read to know if tests come first */
const mayNeedTests = (story, config) => Boolean(story.repair) || needsTests(story, config) || codeLike(story, config);

// Commits are the branch's own (first-parent), oldest first: { hash, subject, message?, files, added?, merge? }. `added` lists
// the added or modified files (default: files); a merge brings the base's work in, so it is never "first code".
// factCommit is the hash resolved as a git commit by the caller.
// `branch`: the branch shipped; a fact of another branch is no fact. `net`: the PR's whole diff file list.
function checkFeatureTests({ story, config, commits, fact, factCommit, branch, net }) {
  // #973: a base sync counts only with the branch's own changes
  const code = codeLike(story, config) ? commits.flatMap((one) => (one.merge ? one.own || [] : one.files)).find((file) => isCodeFile(file, { runtime: config.runtime })) : undefined;
  if (!needsTests(story, config) && code === undefined) return [];
  if (exempt(commits, config, net)) return [];
  if (branch && fact?.data?.branch !== branch) fact = factCommit = null;
  const problems = [];
  if (!fact) problems.push(UNRECORDED);
  else if (!factCommit) problems.push("tests-written commit does not exist in git");
  const { tests } = testsFirst(commits, config);
  if (!tests.length) problems.push('branch needs a commit with a "Tests first:" line adding or changing a test file before its first code commit');
  if (factCommit && !tests.some((one) => one.hash === factCommit) && !laterTests(commits, factCommit, config)) problems.push("tests-written commit is not a qualifying Tests first: commit on this branch");
  if (problems.length && code !== undefined && !needsTests(story, config)) problems.unshift(`a ${story.kind} story that holds code (${code}) counts as a fix: tests first`);
  return problems;
}

/** origin/<base> first (a local base branch is often stale), then the local one; neither: a named error */
function baseRef(root, base, run = git) {
  for (const ref of [remoteBase(base), `refs/heads/${base}`]) {
    // #1184: only exit 1 says "not there"; any other failure stops
    try { run(root, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`); return ref; } catch (error) { if (error.status !== 1) throw couldNot(error); }
  }
  throw new Error(`base branch not found: neither origin/${base} nor ${base} exists here (git fetch, or set branches.base)`);
}

/** The branch's own commits since its fork from the base, oldest first (checkFeatureTests' shape) */
function branchCommits(root, store, branch, { timeout } = {}) {
  if (branch.startsWith("-") || !/^[\w./-]+$/.test(branch)) throw new Error("invalid story branch");
  const git = gitWith(timeout); // every read bound by `timeout` (none: unbounded)
  const base = baseRef(root, store.config.branches.base, git);
  const fork = git(root, "merge-base", base, branch).trim();
  const inBase = (hash) => { try { git(root, "merge-base", "--is-ancestor", hash, base); return true; } catch { return false; } };
  // The branch's own line: a base sync merge's second parent is the base's history, not this branch's work.
  const name = branch === "HEAD" ? git(root, "rev-parse", "--abbrev-ref", "HEAD").trim() : branch;
  // #1273: what a saved shared commit reaches is the lower story's work (story/on-top.js), not this branch's own
  // a lower story on the same branch hides nothing: its commits are this branch's own
  const items = store.read?.().items || [], theirs = (entry) => entry.commit && items.find((one) => one.id === entry.id)?.link?.branch !== name;
  const lower = items.filter((one) => one.link?.branch === name).flatMap((one) => (one.after || []).filter(theirs).map((entry) => `^${entry.commit}`));
  const lines = git(root, "rev-list", "--reverse", "--first-parent", "--parents", "--ignore-missing", `${fork}..${branch}`, ...lower, "--").trim().split(/\r?\n/).filter(Boolean);
  return lines.map((line) => {
    const [hash, parent, ...others] = line.split(" ");
    const raw = names(git(root, "diff-tree", "--no-commit-id", "--raw", "--no-renames", "-r", "-z", parent, hash, "--"));
    const changes = [], links = [];
    for (let at = 0; at + 1 < raw.length; at += 2) {
      const [from, to, , , kind] = raw[at].slice(1).split(" ");
      changes.push([kind, raw[at + 1]]);
      if ([from, to].some((mode) => mode !== "100644" && !/^0+$/.test(mode))) links.push(raw[at + 1]);
    }
    // only a base sync is exempt: a merged side branch's code counts (its diff against the first parent holds it)
    const own = [...new Set(others.flatMap((other) => names(git(root, "diff-tree", "--name-only", "--no-renames", "-r", "-z", other, hash, "--"))))];
    // a sync's first-parent diff holds the base's own changes: only links also in `own` are the branch's
    const [subject, message] = git(root, "show", "-s", "--format=%s%x00%B", hash).split("\0");
    return { hash, own, links: others.length && others.every(inBase) ? links.filter((file) => own.includes(file)) : links, subject: subject.trim(), message, merge: others.length > 0 && others.every(inBase),
      files: changes.map(([, file]) => file), added: changes.filter(([kind]) => /^[AM]/.test(kind)).map(([, file]) => file) };
  });
}

/** The PR's whole diff, merge-base of base and branch to the branch, no renames */
function netFiles(root, store, branch) {
  const fork = git(root, "merge-base", baseRef(root, store.config.branches.base), branch).trim();
  return names(git(root, "diff", "--name-only", "--no-renames", "-z", fork, branch, "--"));
}

/** Whether the branch is exempt from tests-first (test-only or docs-only); an unreadable diff throws, the caller refuses */
const branchExempt = (root, store, branch) => exempt(branchCommits(root, store, branch), store.config, netFiles(root, store, branch));

const UNRECORDED = "missing tests-written fact";
/** #1386: the missing recorded fact is the only cause (the "counts as a fix" heading line does not count) */
const onlyUnrecorded = (problems) => problems.includes(UNRECORDED) && problems.every((line) => line === UNRECORDED || / counts as a fix: tests first$/.test(line));

// `endCheck`: asked by the builder's end check, which runs before the report that records the fact (off the full chain only)
function inspectFeatureTests(root, store, story, { factBranch, endCheck = false } = {}) {
  if (!mayNeedTests(story, store.config)) return [];
  const named = factBranch || (story.link?.branch !== "HEAD" ? story.link?.branch : undefined);
  const fact = testsWrittenOf(store, story.id, named);
  let factCommit = null;
  if (/^[a-f0-9]{4,40}$/i.test(fact?.data?.commit || "")) {
    try { factCommit = git(root, "rev-parse", "--verify", `${fact.data.commit}^{commit}`).trim(); } catch { /* absent commits refuse below */ }
  }
  const ref = story.link?.branch || fact?.data?.branch || "HEAD";
  // #1288: the mark spares the tests only for work of after its red, merged at any time
  if (story.repair && !["new", "none"].includes(require("../ship/main-red").repairOf(store, story, ref))) story = { ...story, repair: undefined };
  const problems = checkFeatureTests({ story, config: store.config, commits: branchCommits(root, store, ref), fact, factCommit, branch: named, net: netFiles(root, store, ref) });
  // #1314: a hotfix needs no stored fact, and only while its diff at this ref still fits: a branch that grew is judged again
  if (problems.length && !fact && require("./hotfix").hotfixOf(root, store, story, ref).fits) return [];
  if (!endCheck || !onlyUnrecorded(problems) || require("../story/cards").fullChain(store, story)) return problems;
  const first = testsFirst(branchCommits(root, store, ref), store.config).tests[0];
  console.log(`#${story.id}: tests-written not recorded yet; your report must end with fact: tests-written branch=${named || ref} commit=${first.hash} failing=<n>; ship asks for it`);
  return [];
}

function run(root, store, id, { out = console.log, err = console.error } = {}) {
  const story = store.read().items.find((one) => String(one.id) === String(id));
  if (!story) { err(`No story #${id}`); return 1; }
  const problems = inspectFeatureTests(root, store, story);
  if (problems.length) { for (const line of problems) err(`#${id}: ${line}`); return 1; }
  out(`#${id}: tests-first check passed${needsTests(story, store.config) ? "" : " (skipped for this kind)"}`);
  return 0;
}

module.exports = { laterTests, isTestFile, isTestSource, isCodeFile, checkFeatureTests, testsFirst, branchCommits, testOnly, docsOnly, exempt, isDocsFile, mayNeedTests, branchExempt, inspectFeatureTests, onlyUnrecorded, baseRef, run };
