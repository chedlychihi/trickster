// The detached setup-check runner (setup-check.js starts it, docs/specs/switch-part-c.md Spec values 2): it holds
// <state>/setup-check.lock with its pid and start, runs the check (argument array, no shell) and stops it by its pid at
// the timeout (no result then), else writes <state>/setup-check.json { top, lines, at } atomically. Tests:
// test/switch-part-c-setup.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { writeJson } = require("../lib/artifacts");
const { ownStart } = require("../lib/process-start");
const { noticeLines } = require("./setup-check");

async function main([job]) {
  const { state, top, timeoutMs, check } = JSON.parse(job);
  const lock = path.join(state, "setup-check.lock");
  const mine = JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), start: await ownStart() });
  fs.writeFileSync(lock, mine);
  try {
    const out = await new Promise((resolve) => {
      // its own children go with it at the timeout: on Windows libuv's kill-on-close job, elsewhere its process group
      const group = process.platform !== "win32";
      const child = spawn(check[0], check.slice(1), { cwd: top, stdio: ["ignore", "pipe", "ignore"], windowsHide: true, detached: group });
      let text = "";
      const timer = setTimeout(() => { try { if (group) process.kill(-child.pid); else child.kill(); } catch { /* gone already */ } resolve(null); }, timeoutMs);
      child.stdout.on("data", (chunk) => { text += chunk; });
      child.on("error", () => { clearTimeout(timer); resolve(null); });
      child.on("close", () => { clearTimeout(timer); resolve(text); });
    });
    let found = null;
    try { found = JSON.parse(out); } catch { /* timed out or not JSON: no result */ }
    if (found) writeJson(path.join(state, "setup-check.json"), { top, lines: noticeLines(found), at: new Date().toISOString() });
  } finally {
    try { if (fs.readFileSync(lock, "utf8") === mine) fs.rmSync(lock, { force: true }); } catch { /* gone already */ }
  }
}

if (require.main === module) main(process.argv.slice(2)).then(() => { process.exitCode = 0; }, () => { process.exitCode = 1; });
