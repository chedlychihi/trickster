// Story #711 (docs/specs/fixture-once-per-file.md, value 8): a lane attempt makes a `trickster-times-` folder; when the
// runner is killed mid-lane (safety.test.js does it) nobody removed it, and about a thousand sat in the temp folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const until = async (check, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (check()) return true; await new Promise((resolve) => setTimeout(resolve, 100)); } return check(); };

// extraEnv reaches the runner, and so the worker: a fake tree kill that throws makes the worker report to a stderr pipe
// whose reader is dead (the flake: the EPIPE crashed the worker before it removed the folder)
async function runnerKilledLeavesNothing(t, extraEnv = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster times é ü "));
  const temp = path.join(dir, "tmp é");
  fs.mkdirSync(temp);
  const started = path.join(dir, "lane started");
  // the lane ends itself after 25 s, so a failing run leaves no process
  fs.writeFileSync(path.join(dir, "lane.js"), `require("node:fs").writeFileSync(${JSON.stringify(started)}, "1"); setTimeout(() => {}, 25000);\n`);
  fs.writeFileSync(path.join(dir, "runner.js"), `const runner = require(${JSON.stringify(path.join(ROOT, "scripts", "lanes", "runner.js"))});
runner.attempt(${JSON.stringify(dir)}, { name: "hang", command: ${JSON.stringify(`"${process.execPath}" "${path.join(dir, "lane.js")}"`)} }, { ...process.env });\n`);
  const runner = spawn(process.execPath, [path.join(dir, "runner.js")], { env: { ...process.env, ...extraEnv, TEMP: temp, TMP: temp, TMPDIR: temp }, stdio: "ignore", windowsHide: true });
  t.after(() => {
    try { runner.kill("SIGKILL"); } catch { /* already gone */ }
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  });
  const timesFolders = () => fs.readdirSync(temp).filter((name) => name.startsWith("trickster-times-"));
  assert.ok(await until(() => fs.existsSync(started), 30000), "the lane started");
  assert.equal(timesFolders().length, 1, "the attempt made its folder");
  runner.kill("SIGKILL");
  assert.ok(await until(() => timesFolders().length === 0, 30000), `the folder stays after the runner died: ${timesFolders()}`);
}

test("a lane attempt whose runner is killed leaves no trickster-times folder behind", { timeout: 90000 }, (t) => runnerKilledLeavesNothing(t));

test("a tree kill that fails after the runner died (the report meets a broken pipe) still removes the folder", { timeout: 90000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "killer é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const killer = path.join(dir, "killer.js");
  fs.writeFileSync(killer, "exports.waitMs = 100; exports.kill = () => { throw new Error('tree kill failed'); };\n");
  await runnerKilledLeavesNothing(t, { TRICKSTER_TREE_KILL: killer });
});
