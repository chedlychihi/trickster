// Run a branch's test files through an approved lane runner, including files outside its original list or glob.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("../ship/context");
const { refusal, testParts, pathProblem } = require("./approval");
const { runnerWords } = require("./globs");

const testFiles = (root, changed) => changed.filter((file) => file.endsWith(".test.js") && fs.existsSync(path.join(root, file)));

/** Approval covers the original runner and flags; each substituted file must also pass the free-path rule. */
function testLane(root, all, files, { trust, pass = [] }) {
  const runners = all.filter((lane) => testParts(lane.command) || lane.testGlob);
  const lane = runners.find((one) => refusal(trust, one.command, pass, root, one.testGlob) === null) || runners[0];
  if (!lane) throw new Error("Cannot run the job's test files: configure an approved `<runner> --test --test-timeout=N test/...` lane");
  for (const file of files) {
    const problem = git(root, "ls-files", "--stage", "--", file).startsWith("120000") ? "link" : pathProblem(root, file, null);
    if (problem) throw new Error(`Job test file ${file}: ${problem}`);
  }
  const head = testParts(lane.command)?.head || lane.command;
  const command = [head, ...files].join(" ");
  const why = refusal(trust, command, pass, root, lane.testGlob);
  if (why !== null) throw new Error(`Lane ${lane.name}: unapproved ${why}`);
  const [executable, ...args] = runnerWords(head);
  return { ...lane, command, executable, args: [...args, ...files] };
}

module.exports = { testFiles, testLane };
