// The ratchet of story #711 (docs/specs/fixture-once-per-file.md, value 7): how many places a test file of the merge and
// ship lanes may build a full git fixture. Each build costs 8 to 25 git starts; a file builds once with
// projectTemplate (test/helpers/project.js) and copies it per test. BUDGET only shrinks: a conversion lowers its entry
// (test/unit/fixture-budget.test.js fails on a file over its entry, a file without one that builds, and a stale entry).
const fs = require("node:fs");
const path = require("node:path");

// project and the test helpers that build a fixture through it (found by scanning test/helpers/*.js for functions that
// call project( or another builder; names that are also plain words in the tests are left out)
const BUILDERS = ["project", "fixture", "gating", "train", "shipping", "storyProject", "board3", "configured", "devMerge", "gtrain", "inbox", "nodeApp",
  "checkpointProject", "learnProject", "specProject", "profileProject", "intake", "switchProject", "uiProject", "lanesProject", "junitProject",
  "approving", "panel4"];

// { "<test file>": most builder call sites }; only shrinks. A new file in the merge or ship lanes starts at 0.
const BUDGET = {
  "test/ship/approval-carry-merge.test.js": 0,
  "test/merge/away-merge.test.js": 9,
  "test/merge/gates-read-profile-ci.test.js": 4,
  "test/merge/gates-read-profile-line.test.js": 6,
  "test/merge/gates-read-profile.test.js": 4,
  "test/ship/heavy-slots-config.test.js": 3,
  "test/merge/github-merge-train-frame.test.js": 10,
  "test/merge/github-merge-train-refusals.test.js": 15,
  "test/merge/github-merge-train-review.test.js": 6,
  "test/merge/github-merge-train.test.js": 8,
  "test/merge/local-gate-switch-prints.test.js": 4,
  "test/merge/merge-train-split-2.test.js": 6,
  "test/merge/merge-train-split.test.js": 6,
  "test/merge/merge-train-journey-2.test.js": 3,
  "test/merge/merge-train-journey.test.js": 3,
  "test/merge/red-evidence-train.test.js": 4,
  "test/ship/retro-intake-signals.test.js": 6,
  "test/ship/review-release-github.test.js": 1,
  "test/ship/risky-approval.test.js": 2,
  "test/merge/train-skips-green-lanes.test.js": 1,
  "test/merge/lane-reuse-guards.test.js": 16,
  "test/merge/lane-reuse-provenance.test.js": 4,
  "test/merge/lane-reuse-review.test.js": 17,
  "test/merge/local-gate-switch-merge.test.js": 1,
  "test/merge/lane-folder-gate.test.js": 1,
  "test/merge/merge-train.test.js": 15,
  "test/merge/check-git-calls.test.js": 2,
  "test/merge/ci-result.test.js": 10,
  "test/merge/dev-ordinary.test.js": 3,
  "test/merge/github-merge-train-left-out.test.js": 1,
  "test/merge/github-merge-train-red.test.js": 4,
  "test/merge/merge-train-lock.test.js": 6,
  "test/merge/merge-train-races.test.js": 3,
  "test/merge/merge-wait.test.js": 1,
  "test/ship/night-gaps.test.js": 3,
  "test/merge/phase5b-merge.test.js": 8,
  "test/ship/phase5b-ship.test.js": 16,
  "test/ship/phase5b2-security.test.js": 2,
  "test/ship/phase5b2.test.js": 5,
  "test/ship/red-evidence-writers.test.js": 2,
  "test/merge/required-ci-run-merge.test.js": 4,
  "test/merge/required-ci-run-readers.test.js": 1,
  "test/merge/review-release-merge.test.js": 6,
  "test/ship/setup-install-part3.test.js": 13,
  "test/ship/ship-approvals.test.js": 9,
  "test/ship/ship-audit-github.test.js": 1,
  "test/ship/ship-gates.test.js": 13,
  "test/merge/ship-merge-fixes.test.js": 9,
  "test/merge/ship-merge-test-only-train.test.js": 3,
  "test/merge/ship-merge-test-only.test.js": 1,
  "test/merge/ship-merge.test.js": 19,
  "test/ship/ship-reship.test.js": 4,
  "test/ship/ship-undeclared-touches.test.js": 3,
  "test/ship/story-branch-gates.test.js": 2,
  "test/ship/trial1-gaps.test.js": 6,
  "test/merge/version-only-checks-2.test.js": 5,
  "test/merge/version-only-checks.test.js": 6,
};

/** The source with comments and string contents blanked (code stays), so a pattern in text is not counted.
 * shortcut: a regex literal holding a quote is read as a string start; fix the scan if a test file ever shows it. */
function code(source) {
  let out = "";
  for (let i = 0; i < source.length;) {
    const two = source.slice(i, i + 2);
    if (two === "//") { while (i < source.length && source[i] !== "\n") i += 1; continue; }
    if (two === "/*") { const end = source.indexOf("*/", i + 2); i = end < 0 ? source.length : end + 2; continue; }
    const quote = source[i];
    if (quote === '"' || quote === "'" || quote === "`") {
      out += quote; i += 1;
      while (i < source.length && source[i] !== quote) { if (source[i] === "\\") i += 1; i += 1; }
      out += quote; i += 1; continue;
    }
    out += source[i]; i += 1;
  }
  return out;
}

/** The number of builder call sites in a test file's code (not a definition, not a method, not a call that names a
 * template on its own line: it takes its copy from one) */
function countBuilds(source) {
  const pattern = new RegExp(`(?<![.\\w$])(?<!function\\s)(?:${BUILDERS.join("|")})\\((?![^\\n]*template)`, "g");
  return (code(source).match(pattern) || []).length;
}

/** Problems as sentences: { "<file>": source } against { "<file>": budget } */
function violations(sources, budget) {
  const found = [];
  for (const [file, source] of Object.entries(sources)) {
    const count = countBuilds(source), allowed = budget[file] ?? 0;
    if (count > allowed) found.push(`${file} builds a git fixture in ${count} places, its budget is ${allowed}: use projectTemplate (test/helpers/project.js)`);
    else if (count < allowed) found.push(`${file}: the budget ${allowed} is stale, lower it to ${count} in test/helpers/fixture-budget.js`);
  }
  for (const file of Object.keys(budget)) if (!(file in sources)) found.push(`${file}: a budget entry of a test file that is not in the lanes (gone?): remove it`);
  return found;
}

/** The test files (relative, with /) of the named lanes of trickster.config.json */
function laneFiles(root, lanes) {
  const { matches } = require(path.join(root, "scripts", "lanes", "plan.js"));
  const config = JSON.parse(fs.readFileSync(path.join(root, "trickster.config.json"), "utf8"));
  const globs = config.lanes.filter((lane) => lanes.includes(lane.name)).flatMap((lane) => [].concat(lane.testGlob || []));
  const all = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const name = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(name); else if (entry.name.endsWith(".js")) all.push(name);
    }
  };
  walk("test");
  return all.filter((file) => matches(file, globs)).sort();
}

/** #996: the problems of the changed test files of the merge and ship lanes: [{ file, problem, fix }] */
function mechanical(root, files) {
  const lane = laneFiles(root, ["merge", "ship"]);
  return files.filter((file) => lane.includes(file)).flatMap((file) => {
    const found = violations({ [file]: fs.readFileSync(path.join(root, file), "utf8") }, { [file]: BUDGET[file] });
    const stale = found.some((one) => /stale/.test(one));
    return found.map((problem) => ({ file, problem, fix: stale ? `lower the entry of ${file} in BUDGET in test/helpers/fixture-budget.js` : `build the fixture of ${file} with projectTemplate (test/helpers/project.js)` }));
  });
}

module.exports = { BUILDERS, BUDGET, countBuilds, violations, laneFiles, mechanical };
