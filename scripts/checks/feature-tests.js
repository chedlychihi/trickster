const { needsTests, testsWrittenOf } = require("../story/cards");
const { slash, under, matches, git, names } = require("./files");

function isTestFile(file, config = {}) {
  file = slash(file);
  const lanes = [...(config.lanes || []), ...(config.extensions || []).filter((item) => item.kind === "lane")];
  return /(^|\/)(?:test|tests)\//.test(file) || /(?:\.test\.|_test\.)[^/]+$/.test(file)
    || lanes.some((lane) => (lane.files || []).some((pattern) => matches(file, pattern) || (pattern.endsWith("/") && under(file, pattern))));
}

function isCodeFile(file, config) {
  if (isTestFile(file, config)) return false;
  const runtime = config.runtime || {};
  if ([...(runtime.paths || []), ...(runtime.protected || []), ...(runtime.scanRoots || [])].some((folder) => under(file, folder))) return true;
  return !/^docs?\//i.test(file) && /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|swift|c|cc|cpp|h|hpp|cs|rb|php|sh|ps1|sql|vue|svelte|html|css|scss)$/i.test(file);
}

// Commits are oldest first; factCommit is the hash resolved as a git commit by the caller.
function checkFeatureTests({ story, config, commits, fact, factCommit }) {
  if (!needsTests(story, config)) return [];
  const problems = [];
  if (!fact) problems.push("missing tests-written fact");
  else if (!factCommit) problems.push("tests-written commit does not exist in git");
  const firstCode = commits.findIndex((one) => one.files.some((file) => isCodeFile(file, config)));
  const tests = commits.filter((one, at) => /^Tests first:/i.test(one.subject)
    && one.files.some((file) => isTestFile(file, config)) && (firstCode < 0 || at < firstCode));
  if (!tests.length) problems.push('branch needs a "Tests first:" commit touching a test file before its first code commit');
  if (factCommit && !tests.some((one) => one.hash === factCommit)) problems.push("tests-written commit is not a qualifying Tests first: commit on this branch");
  return problems;
}

function inspectFeatureTests(root, store, story) {
  if (!needsTests(story, store.config)) return [];
  const fact = testsWrittenOf(store, story.id);
  let factCommit = null;
  if (/^[a-f0-9]{4,40}$/i.test(fact?.data?.commit || "")) {
    try { factCommit = git(root, "rev-parse", "--verify", `${fact.data.commit}^{commit}`).trim(); } catch { /* absent commits refuse below */ }
  }
  const branch = story.link?.branch || fact?.data?.branch || "HEAD";
  if (branch.startsWith("-") || !/^[\w./-]+$/.test(branch)) throw new Error("invalid story branch");
  const fork = git(root, "merge-base", store.config.branches.base, branch).trim();
  const hashes = git(root, "rev-list", "--reverse", "--topo-order", `${fork}..${branch}`, "--").trim().split(/\r?\n/).filter(Boolean);
  const commits = hashes.map((hash) => ({
    hash, subject: git(root, "show", "-s", "--format=%s", hash).trim(),
    files: names(git(root, "diff-tree", "--root", "-m", "--no-commit-id", "--name-only", "--no-renames", "-r", "-z", hash, "--")),
  }));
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

module.exports = { isTestFile, isCodeFile, checkFeatureTests, inspectFeatureTests, run };
