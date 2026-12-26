// A git command that can start the project's own hooks, with a limit that ends the whole tree (#1252): a synchronous call
// ends git and not what git started, so a runner owns the child, as scripts/hooks/head-fetch.js does for its fetch.
// Run as `node git-bounded.js <ms> <git args...>`; git's output passes through; exit 124: cut.
const { spawn, spawnSync } = require("node:child_process");
const { redact } = require("./address");

const CUT = 124;

/** `git <args>` in `cwd`, ended with all it started after `ms` → spawnSync's result; status CUT: cut */
const run = (cwd, args, ms) => spawnSync(process.execPath, [__filename, String(ms), ...args], { cwd, encoding: "utf8", windowsHide: true,
  timeout: ms + 30000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });

function main([ms, ...args]) {
  const child = spawn("git", args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });
  child.stdout.pipe(process.stdout);
  let said = ""; // whole, then redacted: a chunk can end inside an address
  child.stderr.setEncoding("utf8").on("data", (chunk) => { said += chunk; });
  let cut = false;
  const timer = setTimeout(() => {
    cut = true;
    try { require("../lanes/tree-kill").killTree(child.pid); } catch (error) { process.stderr.write(`kill: ${error.message}\n`); }
  }, Number(ms));
  child.on("error", (error) => { clearTimeout(timer); process.stderr.write(error.message); process.exitCode = 1; });
  child.on("close", (code) => {
    clearTimeout(timer);
    process.stderr.write(redact(said));
    if (cut) process.stderr.write(`cut after ${ms} ms`);
    process.exitCode = cut ? CUT : code ?? 1;
  });
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { run, CUT };
