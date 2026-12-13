// Preload inherited by Node children: git counts are a lower bound when a child clears its environment.
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const { performance } = require("node:perf_hooks");
const folder = process.env.TRICKSTER_WHY_TRACE;

if (folder) {
  const log = (event) => { try { fs.appendFileSync(path.join(folder, `${process.pid}.jsonl`), `${JSON.stringify(event)}\n`); } catch { return; /* the measuring parent already cleaned up */ } };
  const command = (file, args = []) => {
    if (!/^git(?:\.exe)?$/i.test(path.basename(file))) return null;
    for (let at = 0; at < args.length; at += 1) {
      if (["-c", "-C", "--git-dir", "--work-tree", "--namespace", "--config-env"].includes(args[at])) { at += 1; continue; }
      if (!args[at].startsWith("-")) return args[at];
    }
    return "(options)";
  };
  const spawn = cp.ChildProcess.prototype.spawn;
  cp.ChildProcess.prototype.spawn = function(options) {
    const git = command(options.file, options.args?.slice(1)), at = performance.now();
    const result = spawn.call(this, options);
    if (this.pid) {
      log({ type: "spawn", pid: this.pid, at: Date.now() });
      this.once("exit", () => log({ type: "exit", pid: this.pid }));
    }
    if (git) this.once("close", () => log({ type: "git", command: git, ms: performance.now() - at }));
    return result;
  };
  for (const name of ["spawnSync", "execFileSync", "execSync"]) {
    const original = cp[name];
    cp[name] = function(file, ...rest) {
      const words = name === "execSync" ? String(file).trim().split(/\s+/) : null;
      const git = words ? command(words[0], words.slice(1)) : command(file, Array.isArray(rest[0]) ? rest[0] : []);
      const at = performance.now();
      // A synchronous child cannot publish its pid until it returns. Bound it by the same deadline.
      const index = Array.isArray(rest[0]) ? 1 : 0;
      const options = rest[index] || {};
      const left = Math.max(1, Number(process.env.TRICKSTER_WHY_DEADLINE) - Date.now());
      rest[index] = { ...options, timeout: Math.min(options.timeout || Infinity, left), killSignal: "SIGKILL" };
      try { return original.call(this, file, ...rest); }
      finally { if (git) log({ type: "git", command: git, ms: performance.now() - at }); }
    };
  }
  require("node:module").syncBuiltinESMExports();
}
