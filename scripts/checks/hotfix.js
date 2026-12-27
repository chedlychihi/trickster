// #1314 (docs/specs/hotfix-suggestion.md, value 5): one rule decides from the diff whether a fix is a hotfix: no label
// or text counts, and the base's config decides, never the head's. Tests: test/unit/hotfix.test.js, test/ship/hotfix.test.js.
const { git } = require("../ship/context");
const { branchCommits, testsFirst, isTestFile, baseRef } = require("./feature-tests");
const { names } = require("./files");
const { riskyHit, matches, lightFile } = require("../story/route");
const { extensionKinds, likeOf } = require("../story/stages");
const { parseConfig, CONFIG_FILE } = require("../lib/config");

const NOTE = /^(?:CHANGELOG\.md|docs\/changes\/.*)$/;
const GUARDED_FOLDER = /auth|secret|permission/i;

/** The first broken row's sentence, in the spec's table order; null: every row holds */
function broken(root, store, story, branch) {
  const kinds = extensionKinds(store.config);
  if (![story.kind, likeOf(story.kind, kinds)].includes("fix")) return `this story is a ${story.kind}; a hotfix is a fix`;
  if (story.route?.path === "risky") return "the story is on the risky route; a hotfix never is";
  const ref = baseRef(root, store.config.branches.base);
  const config = parseConfig(git(root, "show", `${ref}:${CONFIG_FILE}`), `${ref}:${CONFIG_FILE}`);
  const router = config.prGate.router;
  if (router === false) return "there is no hotfix here: prGate.router is false";
  if (!router.tinyMaxLines) return "there is no hotfix here: prGate.router.tinyMaxLines is 0";

  const fork = git(root, "merge-base", ref, branch).trim();
  const rows = names(git(root, "diff", "--numstat", "--no-renames", "-z", fork, branch, "--")).map((row) => {
    const [added, removed, ...file] = row.split("\t");
    return { added: Number(added), removed: Number(removed), file: file.join("\t") };
  });
  const before = new Set(names(git(root, "ls-tree", "-r", "-z", "--name-only", fork)));
  const byName = { runtime: config.runtime }; // no lane patterns: a lane that lists code must not turn it into a test (fail closed)
  const test = (file) => isTestFile(file, byName);
  const code = rows.filter((row) => !test(row.file) && !NOTE.test(row.file));
  if (code.length !== 1) return `${code.length} code files changed${code.length ? ` (${code.map((row) => row.file).join(", ")})` : ""}; a hotfix changes one`;
  const [{ file, added, removed }] = code;
  if (!before.has(file)) return `1 code file changed (${file}); a hotfix changes one that existed before`;
  // 120000 a link, 160000 a submodule, anywhere in the diff: the line count says nothing of what is behind one
  const raw = names(git(root, "diff", "--raw", "--no-renames", "-z", fork, branch, "--")); // pairs: modes and hashes, then the path
  const linked = raw.find((one, at) => at % 2 && raw[at - 1].slice(1).split(" ", 2).some((mode) => mode === "120000" || mode === "160000"));
  if (linked !== undefined) return `${linked} is a link or a submodule; a hotfix changes a file`;
  if (Number.isNaN(added + removed)) return `the change could not be read: ${file} is binary`;
  if (added + removed > router.tinyMaxLines) return `${added + removed} lines changed in ${file}; a hotfix changes at most ${router.tinyMaxLines}`;

  const commits = branchCommits(root, store, branch);
  const fixed = commits.findIndex((one) => !one.merge && one.files.includes(file));
  const gained = rows.some((row) => test(row.file) && row.added > 0);
  if (!gained || !testsFirst(commits, byName).tests.some((one) => commits.indexOf(one) < fixed)) return "no failing test was committed before the fix";
  const lost = rows.find((row) => test(row.file) && before.has(row.file) && row.removed !== 0);
  if (lost) return `${lost.file} loses a line; a hotfix changes nothing agreed`;
  const guarded = riskyHit(rows.map((row) => row.file), config, root) ?? (file.split("/").slice(0, -1).some((folder) => GUARDED_FOLDER.test(folder)) ? file : null);
  if (guarded !== null) return `${guarded} is guarded; a hotfix never changes it`;
  // a rule, skill or agent text steers the agents, so it is gate code too (#973's list)
  const files = rows.map((row) => row.file);
  const steers = require("./short-path").steeringSet(root, config, [ref, branch], files);
  const text = files.find(steers);
  if (text !== undefined) return `${text} is guarded; a hotfix never changes it`;
  // an allow list: a project whose gate code no name tells apart says where a hotfix may be (a new file there is its own call)
  const allowed = config.prGate.hotfixPaths;
  if (allowed === undefined || allowed.some((one) => matches(lightFile(root, one), lightFile(root, file)))) return null;
  return `${file} is not on this project's hotfix list (prGate.hotfixPaths)`;
}

/** → { fits: true } | { fits: false, why } for `branch` (a branch, ref or commit) */
function hotfixOf(root, store, story, branch) {
  let why;
  try { why = broken(root, store, story, branch); } catch (error) { why = `the change could not be read: ${error.message.split("\n")[0]}`; }
  return why === null ? { fits: true } : { fits: false, why };
}

module.exports = { hotfixOf };
