// #1028 part A, R3 (docs/specs/punch-list-speed.md): sweep() of a missing, undefined or empty folder returns at once:
// no throw, no process query. Run in a child process because scripts/codex/sweep.js destructures execFileSync at load.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const SWEEP = path.resolve(__dirname, "../../scripts/codex/sweep.js");
// the child stubs execFileSync (never the real PowerShell or ps), then calls sweep(<argument>)
const CHILD = `
const cp = require("node:child_process"); let called = 0;
cp.execFileSync = () => { called += 1; return ""; };
const { sweep } = require(process.argv[1]);
const target = process.argv[2] === "undefined" ? undefined : process.argv[2];
try { sweep(target); } catch (error) { console.log("THROWN " + error.code + " " + error.message); process.exitCode = 3; }
console.log("CALLS " + called);
`;
const run = (target) => spawnSync(process.execPath, ["-e", CHILD, SWEEP, target], { encoding: "utf8", windowsHide: true, timeout: 60000 });
const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster sweep é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};

test("sweep of a missing folder returns without throwing and without a process query", { timeout: 90000 }, (t) => {
  const done = run(path.join(tmp(t), "gone clone"));
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`); assert.match(done.stdout, /CALLS 0/);
});

for (const [name, target] of [["undefined", "undefined"], ["an empty string", ""]]) {
  test(`sweep of ${name} is skipped`, { timeout: 90000 }, () => {
    const done = run(target);
    assert.equal(done.status, 0, `${done.stdout}${done.stderr}`); assert.match(done.stdout, /CALLS 0/);
  });
}

test("sweep of an existing folder still runs its process query", { timeout: 90000 }, (t) => {
  const done = run(tmp(t));
  assert.match(done.stdout, /CALLS 1/, `${done.stdout}${done.stderr}`);
});
