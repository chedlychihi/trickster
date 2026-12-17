// #838: a child a test leaked must not hang npm test: every package.json script that runs node --test with
// --test-timeout also passes --test-force-exit. (No lockfile or node_modules here, so no stale-install stamp.)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("838. package.json test scripts pair --test-timeout with --test-force-exit", { timeout: 30000 }, () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8"));
  const timed = Object.entries(scripts).filter(([, cmd]) => cmd.includes("--test-timeout"));
  assert.ok(timed.length >= 2, "the test scripts are found");
  for (const [name, cmd] of timed) assert.match(cmd, /--test-force-exit/, `script "${name}" lacks --test-force-exit`);
});
