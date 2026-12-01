// #318: modes.awayPriority reaches the Codex job's process start in Away (an agent's own work), never in Normal mode.
// Lanes stay at normal priority: test/attended-away-rules.test.js. Only a fake Codex runs (a node script on PATH).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { put, read } = require("./helpers/lanes");
const { fixture } = require("./helpers/codex");

// #390: outside Away the job inherits the runner's class (Windows), so a check started below normal still passes
const RUNNER = os.getPriority();
const LOW = os.constants.priority.PRIORITY_BELOW_NORMAL;

/** A Codex job in the given mode; its fake writes its own priority as the report */
function priorityOf(t, mode, modes) {
  const p = fixture(t, true, "patches", modes ? { modes } : {});
  put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\n`
    + `process.stdin.on('end', () => fs.writeFileSync(args[args.indexOf('-o') + 1], String(require('node:os').getPriority())));\n`);
  if (process.platform !== "win32") fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  if (mode) { p.git("config", "--local", "trickster.mode", mode); p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString()); }
  const ran = p.run(["run", "1"]);
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  return Number(fs.readFileSync(read(path.join(p.store.dir, "codex/1.json")).report, "utf8"));
}

test("a Codex job in Away starts below normal with the default awayPriority", (t) => {
  assert.equal(priorityOf(t, "away"), LOW);
});

test("a Codex job in Away keeps the runner's priority when modes.awayPriority is normal", (t) => {
  assert.equal(priorityOf(t, "away", { awayPriority: "normal" }), RUNNER);
});

test("a Codex job outside Away starts at the runner's priority", (t) => {
  assert.equal(priorityOf(t, null), RUNNER);
});
