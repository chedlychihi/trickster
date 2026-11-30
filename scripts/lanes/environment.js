// The spec's list (Spec values, "Process safety") plus PATHEXT, without which cmd finds no `npm`. Beyond it, libuv
// re-adds its own required set on Windows (HOMEDRIVE, HOMEPATH, LOGONSERVER, SYSTEMDRIVE, USERDOMAIN, WINDIR) and cmd
// sets PROMPT: none of them is a secret, and trickster cannot remove them.
const WINDOWS = "SystemRoot ComSpec PATH PATHEXT TEMP TMP USERPROFILE APPDATA LOCALAPPDATA ProgramData ProgramFiles USERNAME".split(" ");
const POSIX = "PATH HOME TMPDIR TEMP TMP LANG SHELL USER".split(" ");

function scrubEnvironment(env = process.env, pass = [], platform = process.platform) {
  const names = [...(platform === "win32" ? WINDOWS : POSIX), ...pass, "TRICKSTER_HEAVY_HELD"]; // the heavy-slot holder (#375), no secret
  const allowed = new Set(platform === "win32" ? names.map((name) => name.toUpperCase()) : names);
  return Object.fromEntries(Object.entries(env).filter(([name]) => allowed.has(platform === "win32" ? name.toUpperCase() : name)));
}

module.exports = { scrubEnvironment };
