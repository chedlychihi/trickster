// Story #315 (docs/specs/lane-approval-test-files.md): an approved `node --test --test-timeout=N` lane may add or remove
// tracked test file paths without a new approval; any other change still asks the owner.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, check, put } = require("../helpers/lanes");
const { ROOT, minimalConfig, gitIn } = require("../helpers/project");

const PASSING = "require('node:test')('ok', () => {});\n";
const head = (flags = "--test --test-timeout=60000", runner = `"${process.execPath}"`) => `${runner} ${flags}`;
const cli = (p, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], {
  cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 30000,
});

/** a fixture with one lane T that runs `command`; tracked test files exist for the names given */
function approved(t, first = ["test/été.test.js"], tracked = ["test/été.test.js", "test/zweite.test.js", "test/third.test.js"]) {
  const lane = (command) => ({ name: "T", command, files: ["test/**"] });
  const p = fixture(t, { lanes: [lane(`${head()} ${first.join(" ")}`)], fallbackLane: "T" });
  for (const file of tracked) put(p.wt, file, PASSING);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "tests");
  p.set = (command) => put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, lanes: [lane(command)] }));
  const done = cli(p, ["approve", "T"]);
  assert.equal(done.status, 0, done.stderr);
  p.approveOut = done.stdout;
  return p;
}
const green = (p, command) => { p.set(command); const run = check(p, ["--all"]); assert.equal(run.status, 0, run.stdout + run.stderr); };
const refused = (p, command) => {
  p.set(command);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /approve T\b/);
};

test("approve says that test file paths under test/ may change without a new approval", (t) => {
  assert.match(approved(t).approveOut, /test file paths under test\/ may change without a new approval/);
});

test("an added tracked test file passes without a new approval, and so does a removed one", (t) => {
  const p = approved(t, ["test/été.test.js", "test/zweite.test.js"]);
  green(p, `${head()} test/été.test.js test/zweite.test.js test/third.test.js`);
  green(p, `${head()} test/third.test.js`);
});

test("a changed flag, timeout, runner or script still asks the owner", (t) => {
  const p = approved(t);
  refused(p, `${head("--test --test-timeout=90000")} test/été.test.js`);
  refused(p, `${head("--test --test-timeout=60000 --test-only")} test/été.test.js`);
  refused(p, `${head("--test --test-timeout=60000", "node")} test/été.test.js`);
  refused(p, `${head()} test/été.test.js scripts/evil.js`);
  refused(p, `${head()}`);
});

test("a path outside the rule still asks: .., untracked, not .test.js, a shell character", (t) => {
  const p = approved(t);
  put(p.wt, "test/untracked.test.js", PASSING);
  put(p.wt, "test/helper.js", PASSING); gitIn(p.wt, "add", "test/helper.js");
  put(p.wt, "test/semi.test.js", PASSING); gitIn(p.wt, "add", "test/semi.test.js");
  for (const bad of ["test/../été.test.js", "test/untracked.test.js", "test/helper.js", "test/semi.test.js;echo", "test/$HOME.test.js", "test/a&b.test.js"]) {
    refused(p, `${head()} test/été.test.js ${bad}`);
  }
});
