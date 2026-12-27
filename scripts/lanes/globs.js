// Expand tracked test globs before approval, caching and execution, using the existing free-path rule.
const { git } = require("../ship/context");
const { matches } = require("./plan");
const { pathProblem, testParts } = require("./approval");
const { partFiles } = require("./lane-parts");
const { validGlob } = require("../lib/config-workflow");

const approvalCommand = (lane) => lane.testGlob ? `${testParts(lane.command)?.head || lane.command}\0testGlob=${JSON.stringify(lane.testGlob)}` : lane.command;

/** An approved test runner as argument words, preserving quoted Windows paths without invoking a shell. */
function runnerWords(head) {
  const tokens = head.match(/"[^"\r\n]*"|'[^'\r\n]*'|[^\s"'|;&<>`$]+/g) || [];
  if (tokens.join(" ") !== head.trim()) throw new Error("testGlob needs a test runner and flags, without shell expressions");
  return tokens.map((word) => /^["']/.test(word) ? word.slice(1, -1) : word);
}

function expandLane(root, lane) {
  if (!lane.testGlob) return lane;
  const globs = [].concat(lane.testGlob);
  if (!globs.length || !globs.every(validGlob)) throw new Error(`${lane.name}: testGlob must stay inside the repository`);
  const entries = git(root, "ls-files", "--stage", "-z").split("\0").filter(Boolean).map((row) => ({ mode: row.slice(0, 6), file: row.slice(row.indexOf("\t") + 1) }));
  const tracked = new Set(entries.map((one) => one.file));
  const paths = [...tracked].filter((file) => matches(file, globs)).sort();
  if (paths.length > 400) throw new Error(`${lane.name}: testGlob matches ${paths.length} files (maximum 400)`);
  if (!paths.length) throw new Error(`${lane.name}: testGlob matches no tracked tests`);
  for (const file of paths) {
    const problem = entries.some((one) => one.file === file && one.mode === "120000") ? "link" : pathProblem(root, file, tracked);
    if (problem) throw new Error(`${lane.name}: testGlob ${file}: ${problem}`);
  }
  // #1269: the number of parts may come from an older main with more files
  if (lane.part?.n > paths.length) throw new Error(`${lane.part.lane} has ${paths.length} test files, no part ${lane.part.i} of ${lane.part.n}`);
  const head = testParts(lane.command)?.head || lane.command;
  const command = [head, ...paths].join(" ");
  if (!testParts(command)) throw new Error(`${lane.name}: testGlob needs a test runner with --test --test-timeout=N`);
  const [executable, ...args] = runnerWords(head);
  const mine = lane.part ? partFiles(paths, lane.part) : paths; // the cut comes after every link and path check
  return { ...lane, command: lane.part ? [head, ...mine].join(" ") : command, executable, args: [...args, ...mine], count: paths.length, files: [...new Set([...lane.files, ...globs])] };
}

// Only lists entirely described by one folder are safe to migrate automatically.
function migrateLane(lane) {
  if (lane.testGlob) return lane;
  const parts = testParts(lane.command);
  if (!parts || !parts.paths.every((file) => /^test\/[^\s]+\.test\.js$/.test(file))) return lane;
  const folders = new Set(parts.paths.map((file) => file.slice(0, file.lastIndexOf("/"))));
  if (folders.size !== 1 || !parts.paths.every((file) => lane.files.includes(file))) return lane;
  const testGlob = `${[...folders][0]}/*.test.js`;
  return { ...lane, command: parts.head, testGlob, files: [...lane.files.filter((file) => !parts.paths.includes(file)), testGlob] };
}
const migrateConfig = (raw) => ({ ...raw, ...(raw.lanes ? { lanes: raw.lanes.map(migrateLane) } : {}),
  ...(raw.extensions ? { extensions: raw.extensions.map((one) => one.kind === "lane" ? migrateLane(one) : one) } : {}) });
module.exports = { expandLane, approvalCommand, migrateConfig, migrateLane, runnerWords };
