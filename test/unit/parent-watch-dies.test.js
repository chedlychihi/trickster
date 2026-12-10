// #839 security review: a watched child that holds an open handle still ends once its parent is gone
// (the default exit used to set only process.exitCode, so a screenshot child with a browser pipe lived on).
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const LIMIT_MS = 5000; // the orphan must be gone well before this
const WATCH = path.join(__dirname, "..", "..", "scripts", "lib", "parent-watch.js");

test("a child whose parent pid is dead exits even with a handle open", async () => {
  const gone = spawnSync(process.execPath, ["-e", "process.pid"], { encoding: "utf8" });
  const deadPid = gone.pid;
  const code = `require(${JSON.stringify(WATCH)}).exitWithParent({ everyMs: 50 }); setInterval(() => {}, 1000);`;
  const child = spawn(process.execPath, ["-e", code], { env: { ...process.env, TRICKSTER_PARENT_PID: String(deadPid) }, stdio: "ignore" });
  const ended = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), LIMIT_MS);
    child.on("exit", () => { clearTimeout(timer); resolve(true); });
  });
  if (!ended) child.kill();
  assert.ok(ended, "the orphan is still alive 5 s after its parent died");
});
