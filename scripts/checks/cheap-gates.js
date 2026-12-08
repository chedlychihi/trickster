// The cheap gates of `trickster check`: feature tests, secret scan and the other no-lane checks run before the lanes.
const fs = require("node:fs");
const path = require("node:path");
const { SPEC_MARKS } = require("../audit/doc-templates");
const { inspectFeatureTests, baseRef } = require("./feature-tests");
const { scanText, scanSecrets, hitLine, isEnvFile } = require("./secrets");
const { docsImpact } = require("./docs-impact");
const { git } = require("../ship/context");
const { linkedStory } = require("../ship/story");
const { recordTestsWritten } = require("./tool-facts");

function cheapGates(ctx, files, { story: id, base = ctx.config.branches.base } = {}) {
  const { root, config, branch } = ctx;
  const { store, story } = linkedStory(root, config, { id, branch });
  if (story) {
    // Light mode: the Tests first commit is the tests-written fact (never blocks the check by itself)
    try { recordTestsWritten(root, store, story, { branch, base }); } catch (error) { console.error(`tests-written not recorded: ${error.message}`); }
    const problems = inspectFeatureTests(root, { ...store, config: { ...config, branches: { ...config.branches, base } } },
      { ...story, link: { ...story.link, branch: "HEAD" } }, { factBranch: branch });
    if (problems.length) { problems.forEach((line) => console.error(`#${story.id}: ${line}`)); return false; }
  }
  const fork = git(root, "merge-base", "HEAD", baseRef(root, base));
  const hits = scanSecrets(root, { staged: false });
  for (const file of files) {
    const diff = git(root, "diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--unified=0", fork, "--", file);
    const added = diff.split(/\r?\n/).filter((line) => line.startsWith("+") && !line.startsWith("+++"));
    hits.push(...scanText(file, added.map((line) => line.slice(1)).join("\n")));
    if (added.length && isEnvFile(file)) hits.push({ file, line: 1, rule: "env-file" });
    if (!diff && fs.existsSync(path.join(root, file)) && !git(root, "ls-files", "--", file)) {
      hits.push(...scanSecrets(root, { paths: [file], staged: false }));
      if (isEnvFile(file)) hits.push({ file, line: 1, rule: "env-file" });
    }
  }
  if (hits.length) { hits.forEach((hit) => console.error(hitLine(hit))); return false; }
  const churn = require("./rule-churn").ruleChurn(ctx, { base, story });
  if (churn) { console.error(churn); return false; }
  for (const note of docsImpact(files, config.runtime.docsMap)) console.log(`Docs note: ${note}`);
  return true;
}

/** Text lint of pre-commit, the merge gates and size tests, by the config's `lint` (off without it). Count lines, accepting a final newline. */
function lintFile(file, text, { maxLines = 0, specMarker = false } = {}) {
  file = file.replace(/\\/g, "/");
  if (!/\.(?:js|md)$/.test(file)) return [];
  const limit = file === "docs/specs/trickster.md" ? Math.max(800, maxLines) : maxLines;
  const lines = String(text).replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n").length;
  const problems = maxLines && lines > limit && file !== "CHANGELOG.md" ? [`${file}: ${lines} lines (limit ${limit})`] : [];
  if (specMarker && /^docs\/specs\/.*\.md$/.test(file) && !new RegExp(`^<!-- template: (?:${SPEC_MARKS.join("|")}) -->\\r?$`, "m").test(text)) problems.push(`${file}: missing marker (<!-- template: ${SPEC_MARKS.join(" | ")} -->)`);
  return problems;
}
module.exports = { cheapGates, lintFile };
