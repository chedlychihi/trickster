// Fixture for test/unit/replay-red-lane.test.js (docs/specs/replay-red-lane.md): a project whose base (main) holds the lane's
// test files, then a feature branch from that base. Every test file appends "<name> <cwd>" to cwds.log (an absolute path
// in the project folder), so a test sees which folder each file ran in. T/a.test.js fails on the base (CRASHES_ON_BASE: it
// kills its runner there).
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig, gitIn } = require("./project");
const { put, command, check } = require("./lanes");

const nodeTest = (...files) => `"${process.execPath}" --test ${files.join(" ")}`;
const testFile = (log, body) => `const fs = require("node:fs");\nfs.appendFileSync(${JSON.stringify(log)}, \`\${require("node:path").basename(__filename)} \${process.cwd()}\n\`);\n${body}\n`;
const FAILS = 'require("node:test")("fails", { timeout: 20000 }, () => { require("node:assert").fail("broken"); });';
const PASSES = 'require("node:test")("passes", { timeout: 20000 }, () => {});';
/** kills its own test runner on the replay (cwd inside a trickster-replay- folder): the replay ends with no complete failure list */
const CRASHES_ON_BASE = `if (/trickster-replay-/.test(process.cwd())) process.kill(process.ppid, "SIGKILL");
else ${FAILS}`;

/** a project on main with lane `unit` (T/a.test.js, T/b.test.js); `config` is merged into the config; the branch starts at main */
function replayFixture(t, { config = {}, aBody = FAILS, lane = {} } = {}) {
  const log = "cwds.log";
  const unit = { name: "unit", command: nodeTest("T/a.test.js", "T/b.test.js"), files: ["T/**"], ...lane };
  const full = { branches: { base: "main" }, lanes: [unit], fallbackLane: unit.name, ...config };
  const p = project(t, { config: minimalConfig(full) });
  p.state = path.join(p.main, ".trickster");
  p.trust = path.join(p.main, ".git", "trickster");
  p.config = full;
  p.log = path.join(p.dir, log);
  put(p.main, "T/a.test.js", testFile(p.log, aBody));
  put(p.main, "T/b.test.js", testFile(p.log, PASSES));
  put(p.main, "red.js", "process.exitCode = 1;");
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-qm", "base tests");
  gitIn(p.wt, "reset", "--hard", "main");
  p.baseSha = gitIn(p.main, "rev-parse", "main").trim();
  p.commit = (file, text) => { put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `change ${file}`); };
  p.editB = () => p.commit("T/b.test.js", testFile(p.log, `${PASSES} // branch edit`));
  p.ran = () => (fs.existsSync(p.log) ? fs.readFileSync(p.log, "utf8").trim().split(/\r?\n/).map((line) => { const at = line.indexOf(" "); return { name: line.slice(0, at), cwd: line.slice(at + 1) }; }) : []);
  require("./lanes").seed(p, full.lanes.map((one) => one.command));
  return p;
}
const checkAll = (p) => check(p, ["--all", "--no-post"], { timeout: 90000 });
const runsRows = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split(/\r?\n/).map((line) => JSON.parse(line));

module.exports = { replayFixture, checkAll, runsRows, nodeTest, command, testFile, FAILS, PASSES, CRASHES_ON_BASE };
