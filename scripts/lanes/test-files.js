// Run a branch's test files through an approved lane runner, including files outside its original list or glob.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("../ship/context");
const { refusal, testParts, pathProblem } = require("./approval");
const { runnerWords } = require("./globs");

/** `<runner> --test --test-timeout=N`, with its paths or (a testGlob lane) without: the only runner that takes a file list */
const takesFiles = (lane) => Boolean(testParts(lane.command) || (lane.testGlob && / --test --test-timeout=\d+$/.test(lane.command)));

// a test file by its name, in the languages a lane runner could be asked for
const TEST_NAME = /(?:\.test\.|_test\.|\.spec\.)[^/]+$|(?:^|\/)test_[^/]+\.py$|(?:^|\/)__tests__\/.*\.[cm]?[jt]sx?$/;
/** Why the branch's changed test files cannot run through such a lane (Jest, .test.ts, tests outside test/); null: they can */
function unrunnable(root, all, changed) {
  const tests = changed.filter((file) => TEST_NAME.test(file) && fs.existsSync(path.join(root, file)));
  if (!tests.length) return null;
  if (!all.some(takesFiles)) return `no \`<runner> --test\` lane can take ${tests.join(" ")}`;
  const other = tests.filter((file) => pathProblem(root, file, null));
  return other.length ? `not a .test.js under test/: ${other.join(" ")}` : null;
}

const testFiles = (root, changed) => changed.filter((file) => file.endsWith(".test.js") && fs.existsSync(path.join(root, file)));

/** Approval covers the original runner and flags; each substituted file must also pass the free-path rule. */
// untracked: `tests run` alone takes a file that is not in git yet (#1260)
function testLane(root, all, files, { trust, pass = [], untracked = false }) {
  const runners = all.filter(takesFiles);
  const lane = runners.find((one) => refusal(trust, one.command, pass, root, one.testGlob) === null) || runners[0];
  if (!lane) throw new Error("Cannot run the job's test files: configure an approved `<runner> --test --test-timeout=N test/...` lane");
  const rows = git(root, "--literal-pathspecs", "ls-files", "--stage", "-z", "--", ...files).split("\0").filter(Boolean);
  const tracked = new Set(rows.map((row) => row.slice(row.indexOf("\t") + 1)));
  for (const file of files) {
    const problem = rows.some((row) => row.startsWith("120000") && row.endsWith(`\t${file}`)) ? "link" : pathProblem(root, file, tracked, untracked);
    if (problem) throw new Error(`Job test file ${file}: ${problem}`);
  }
  const head = testParts(lane.command)?.head || lane.command;
  const command = [head, ...files].join(" ");
  const why = refusal(trust, command, pass, root, lane.testGlob, untracked ? files : undefined);
  if (why !== null) throw new Error(`Lane ${lane.name}: unapproved ${why}`);
  const [executable, ...args] = runnerWords(head);
  return { ...lane, command, executable, args: [...args, ...files] };
}

module.exports = { testFiles, testLane, unrunnable };
