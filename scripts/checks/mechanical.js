// #996 (docs/specs/mechanical-check.md): the cheap known reds, one table of checks. A check is the `mechanical(root, files)` function
// a source test exports; a fifth check is one entry here plus one exported function. Prints `ok` or `red` per touched check.
const fs = require("node:fs");
const path = require("node:path");
const { changedFiles } = require("../lanes/plan");
const { git } = require("../ship/context");

const isTest = (file) => /\.test\.js$/.test(file) && !/^test\/(helpers|fixtures)\//.test(file);
const TABLE = {
  docs: { source: "test/phase4b-docs.test.js", touched: (file) => /^(skills|docs)\//.test(file) },
  lane: { source: "test/lane-guard.test.js", touched: isTest },
  budget: { source: "test/fixture-budget.test.js", touched: isTest },
  refusal: { source: "test/unit/hook-refusal-texts.test.js", touched: (file) => file.startsWith("scripts/hooks/") },
};

/** The checks of the table over the changed files: [{ name, status: "ok" | "red" | "not applicable", problems }] */
function run(root, files) {
  return Object.entries(TABLE).filter(([, one]) => files.some(one.touched)).map(([name, one]) => {
    if (!fs.existsSync(path.join(root, one.source))) return { name, status: "not applicable", problems: [] };
    const problems = require(path.join(root, one.source)).mechanical(root, files.filter(one.touched));
    return { name, status: problems.length ? "red" : "ok", problems };
  });
}

/** `trickster check --mechanical`: prints, returns the exit code */
function main(ctx) {
  const files = changedFiles(ctx.root, ctx.config.branches.base);
  const fresh = git(ctx.root, "ls-files", "--others", "--exclude-standard", "-z").split("\0").filter(isTest); // lane-guard reads git ls-files
  if (fresh.length) {
    for (const file of fresh) console.log(`red: ${file} is not tracked yet, so the lane check cannot see it\nfix: git add -N ${file}, then run again`);
    return 1;
  }
  const results = run(ctx.root, files);
  for (const { name, status, problems } of results) {
    console.log(`${name}: ${status}`);
    for (const one of problems) console.log(`  ${one.problem}\n  fix: ${one.fix}`);
  }
  return results.some((one) => one.status === "red") ? 1 : 0;
}

module.exports = { main, run, TABLE };
