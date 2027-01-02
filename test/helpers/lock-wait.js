// #1534: a child that says when it first finds the story list's lock taken, so a test frees the lock only after the
// child has waited long enough, however slowly it started.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { CLI } = require("./story-mgmt");

/** Runs `story ...args` while the lock is held, frees it `holdMs` after the child first met it → { status, stderr, met } */
async function runBehindLock(t, p, args, holdMs) {
  const lock = path.join(p.state, "stories.json.lock"), mark = path.join(p.dir, "met lock é"), preload = path.join(p.dir, "met-lock.js");
  fs.writeFileSync(preload, `const fs = require("node:fs"); const write = fs.writeFileSync;
fs.writeFileSync = function (file, ...rest) {
  try { return write.call(this, file, ...rest); }
  catch (error) { if (String(file).endsWith("stories.json.lock") && error.code === "EEXIST") write(${JSON.stringify(mark)}, ""); throw error; }
};
`);
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const child = spawn(process.execPath, ["--require", preload, CLI, "story", ...args], { cwd: p.wt, windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, ...p.env, TRICKSTER_AGENT: "" } });
  let stderr = "", free = null, met = false;
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const watch = setInterval(() => {
    if (met || !fs.existsSync(mark)) return;
    met = true;
    free = setTimeout(() => fs.rmSync(lock, { force: true }), holdMs);
  }, 50);
  const stop = () => { clearInterval(watch); clearTimeout(free); child.kill(); try { fs.rmSync(lock, { force: true }); } catch { /* a later cleanup still runs */ } };
  t.after(stop);
  const status = await new Promise((resolve) => child.on("close", resolve));
  stop();
  return { status, stderr, met };
}

module.exports = { runBehindLock };
