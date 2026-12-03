// `runtime.shortTemp` (#636): on win32 the lanes run with TEMP and TMP set to the 8.3 short form of the temp folder, so a
// path-length or non-ASCII temp path cannot fail a test the short path would pass. Off win32, or off by config, nothing changes.
const os = require("node:os");
const { spawnSync } = require("node:child_process");

/** the short form of `dir` through cmd's %~s (an argument array, no shell string); null when cmd gives none */
function shortName(dir) {
  const result = spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"for %A in ("${dir}") do @echo %~sA"`], { windowsVerbatimArguments: true, encoding: "utf8", windowsHide: true, timeout: 10000 });
  const out = result.status === 0 ? String(result.stdout).trim() : "";
  return out && !/[ \u0080-￿]/.test(out) ? out : null;
}

function shortTempEnv(env = process.env, { enabled = true, platform = process.platform, log = console.log } = {}) {
  if (!enabled || platform !== "win32") return env;
  const dir = env.TEMP || env.TMP || os.tmpdir();
  const short = shortName(dir);
  if (!short) { log(`shortTemp: no short name for ${dir}; the long path stays`); return env; }
  return { ...env, TEMP: short, TMP: short };
}

module.exports = { shortTempEnv };
