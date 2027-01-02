// #318, #813 (spec work-profiles, values 2 and 5): the work profile's priority reaches the Codex job's process
// start (an agent's own work); away alone lowers nothing.
// Lanes stay at normal priority: test/lib/attended-away-rules.test.js. Only a fake Codex runs (a node script on PATH).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");
const { seedAway } = require("../helpers/switch");

// #390: at normal priority the job inherits the runner's class (Windows), so a check started below normal still passes
const RUNNER = os.getPriority();
const LOW = os.constants.priority.PRIORITY_BELOW_NORMAL;

/** A Codex job in Away or not; its fake writes its own priority as the report */
function priorityOf(t, { away, config = {} } = {}) {
  const p = fixture(t, true, "patches", config);
  put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\n`
    + `process.stdin.on('end', () => fs.writeFileSync(args[args.indexOf('-o') + 1], String(require('node:os').getPriority())));\n`);
  if (process.platform !== "win32") fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  if (away) seedAway(p.main);
  const ran = p.run(["run", "1"]);
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  return Number(fs.readFileSync(read(path.join(p.store.dir, "codex/1.json")).report, "utf8"));
}

test("a Codex job of a normal profile set to priority low starts below normal", (t) => {
  assert.equal(priorityOf(t, { config: { work: { profiles: { normal: { priority: "low" } } } } }), LOW);
});

test("a Codex job in Away with the normal profile keeps the runner's priority", (t) => {
  assert.equal(priorityOf(t, { away: true }), RUNNER);
});

test("a Codex job with nothing chosen starts at the runner's priority", (t) => {
  assert.equal(priorityOf(t), RUNNER);
});
