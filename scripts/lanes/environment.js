// libuv and cmd also supply SYSTEMDRIVE, USERDOMAIN, LOGONSERVER and PROMPT on Windows.
const WINDOWS = "SystemRoot ComSpec PATH PATHEXT TEMP TMP USERPROFILE APPDATA LOCALAPPDATA HOMEDRIVE HOMEPATH ProgramData ProgramFiles NUMBER_OF_PROCESSORS OS windir USERNAME SYSTEMDRIVE USERDOMAIN LOGONSERVER PROMPT".split(" ");
const POSIX = "PATH HOME TMPDIR TEMP TMP LANG SHELL USER".split(" ");

function scrubEnvironment(env = process.env, pass = [], platform = process.platform) {
  const names = [...(platform === "win32" ? WINDOWS : POSIX), ...pass];
  const allowed = new Set(platform === "win32" ? names.map((name) => name.toUpperCase()) : names);
  return Object.fromEntries(Object.entries(env).filter(([name]) => allowed.has(platform === "win32" ? name.toUpperCase() : name)));
}

module.exports = { scrubEnvironment };
