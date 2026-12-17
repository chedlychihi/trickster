// #839 (docs/specs/exit-code-and-swallows.md, Test plan 1): CLAUDE.md says a child never calls process.exit() (pipe writes
// are lost): it sets process.exitCode and lets the loop end. A rule test over every script; full-line comments are skipped.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SCRIPTS = path.join(__dirname, "..", "..", "scripts");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  (entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.name.endsWith(".js") ? [path.join(dir, entry.name)] : []));

test("no script under scripts/ calls process.exit(", { timeout: 60000 }, () => {
  const hits = walk(SCRIPTS).flatMap((file) => fs.readFileSync(file, "utf8").split(/\r?\n/).flatMap((line, index) =>
    (!/^\s*(\/\/|\*|\/\*)/.test(line) && /\bprocess\.exit\s*\(/.test(line) ? [`${path.relative(SCRIPTS, file)}:${index + 1}`] : [])));
  assert.deepEqual(hits, [], `process.exit( found: set process.exitCode and close instead:\n${hits.join("\n")}`);
});
