// The PATH shim (spec setup-install, "PATH shim"; `trickster setup --shim | --remove-shim`): `trickster` in the user's own
// terminal. Windows: %USERPROFILE%\.trickster\bin\trickster.cmd, and that folder appended once to the USER Path
// (HKCU\Environment, kept REG_EXPAND_SZ, then a settings-change broadcast; never `setx`, which cuts at 1024 characters,
// and never the machine Path). Others: ~/.trickster/bin/trickster only; the one PATH line for the shell profile is
// printed by the command, no profile is edited. The shim runs shim-run.js (copied beside it), which runs the nearest
// project's pinned copy. Only on the user's yes. Tests: test/install/setup-install-part2.test.js (a fake registry, never HKCU).
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RUNNER = "trickster-shim.js";
// Older refreshes overwrite RUNNER; Windows must keep starting the runner that clears the raw command line.
const WIN_RUNNER = "trickster-shim-win.js";
// Match bin/trickster.cmd: cmd resumes an updated old shim at byte 45, where an exit prevents running a suffix.
// Capture line breaks, then disable delayed expansion so ! survives; the runner checks before an older pin can run.
const CMD = [
  "@echo off",
  "goto run",
  "rem old shim ends here",
  "exit /b %errorlevel%",
  ":run",
  "setlocal enabledelayedexpansion",
  'set "TRICKSTER_RAW=!cmdcmdline!"',
  "setlocal disabledelayedexpansion",
  `node "%~dp0${WIN_RUNNER}" %*`,
  "exit /b %errorlevel%",
  "",
].join("\r\n");
const KEY = "HKCU\\Environment";
const MACHINE_KEY = "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment";
// reg by its full path, in a temp folder: a reg.exe in the project folder is never run (#908, rule a)
let fake = null; // a test's own reg (useRegProgram); nothing in the product sets it
const useRegProgram = (file) => { fake = file; };
const reg = (args) => spawnSync(fake || path.join(process.env.SystemRoot || "C:\\Windows", "System32", "reg.exe"), args, { encoding: "utf8", windowsHide: true, cwd: require("node:os").tmpdir() });

/** The real user Path: { value, type }, null when the value is absent; any other read failure throws (a guess would wipe it) */
const userPath = {
  get() {
    const query = (...extra) => reg(["query", KEY, ...extra]);
    const ran = query("/v", "Path");
    const found = /^\s+Path\s+(REG_\w+)\s*(.*)$/im.exec(ran.stdout || "");
    if (ran.status === 0 && found) return { value: found[2].trim(), type: found[1] };
    // absent only when the key itself reads: reg's "not found" text is localised, so it is never parsed
    if (ran.status !== 0 && query().status === 0) return null;
    throw new Error(`could not read the user Path (${KEY}); it was left unchanged: ${(ran.stderr || ran.error?.message || "unreadable output").trim()}`);
  },
  set(value, type) {
    const ran = reg(["add", KEY, "/v", "Path", "/t", type, "/d", value, "/f"]);
    if (ran.status !== 0) throw new Error(`could not write the user Path: ${(ran.stderr || ran.error?.message || "").trim()}`);
  },
  /** The machine Path, read only: { value, type } or null */
  getMachine() {
    const found = /^\s+Path\s+(REG_\w+)\s*(.*)$/im.exec(reg(["query", MACHINE_KEY, "/v", "Path"]).stdout || "");
    return found ? { value: found[2].trim(), type: found[1] } : null;
  },
};

/** Tells running programs the environment changed (new terminals see the Path) */
function broadcastChange() {
  const script = "Add-Type -Namespace W -Name N -MemberDefinition '[DllImport(\"user32.dll\",SetLastError=true,CharSet=CharSet.Auto)] public static extern IntPtr SendMessageTimeout(IntPtr h,uint m,UIntPtr w,string l,uint f,uint t,out UIntPtr r);'; "
    + "$r=[UIntPtr]::Zero; [void][W.N]::SendMessageTimeout([IntPtr]0xffff,0x1A,[UIntPtr]::Zero,'Environment',2,5000,[ref]$r)";
  spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, timeout: 20000, cwd: require("node:os").tmpdir() });
}

/** A Path entry as comparable text: %USERPROFILE% expanded, no trailing slash, any case */
const entryOf = (text, home) => text.replace(/%USERPROFILE%/gi, home).replace(/[\\/]+$/, "").toLowerCase();

function targets({ home, platform = process.platform }) {
  const dir = path.join(home, ".trickster", "bin");
  return { dir, file: path.join(dir, platform === "win32" ? "trickster.cmd" : "trickster"), runner: path.join(dir, platform === "win32" ? WIN_RUNNER : RUNNER) };
}

/** Adds `dir` to the user Path once (rtk's install shares this step); true when it was written */
function addToPath(dir, { home, registry = userPath, broadcast = broadcastChange }) {
  const value = registry.get()?.value ?? "";
  if (value.split(";").some((entry) => entry && entryOf(entry, home) === entryOf(dir, home))) return false;
  registry.set(!value ? dir : value.endsWith(";") ? `${value}${dir}` : `${value};${dir}`, "REG_EXPAND_SZ");
  broadcast();
  return true;
}

/** Takes `dir` off the user Path (other entries kept); true when it was there */
function removeFromPath(dir, { home, registry = userPath, broadcast = broadcastChange, current = registry.get() }) {
  const entries = current ? current.value.split(";") : [];
  const kept = entries.filter((entry) => entryOf(entry, home) !== entryOf(dir, home));
  if (kept.length === entries.length) return false;
  registry.set(kept.join(";"), "REG_EXPAND_SZ");
  broadcast();
  return true;
}

/** Writes the shim; on Windows adds its folder to the user Path once. Returns { file, dir } */
function installShim({ home = require("node:os").homedir(), platform = process.platform, registry = userPath, broadcast = broadcastChange } = {}) {
  const { dir, file, runner } = targets({ home, platform });
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(__dirname, "shim-run.js"), runner);
  if (platform === "win32") {
    fs.writeFileSync(file, CMD);
    addToPath(dir, { home, registry, broadcast });
  } else fs.writeFileSync(file, `#!/bin/sh\nexec node "$(dirname "$0")/${RUNNER}" "$@"\n`, { mode: 0o755 });
  return { file, dir };
}

/** Removes the shim files and its folder from the user Path (other entries kept). Returns { file, dir } */
function removeShim({ home = require("node:os").homedir(), platform = process.platform, registry = userPath, broadcast = broadcastChange } = {}) {
  const { dir, file, runner } = targets({ home, platform });
  const current = platform === "win32" ? registry.get() : null; // read first: an unreadable Path removes nothing
  for (const name of new Set([file, runner, path.join(dir, RUNNER)])) fs.rmSync(name, { force: true });
  try { fs.rmdirSync(dir); } catch { /* not empty or gone: left as it is */ }
  // rtk's hook needs the folder on the PATH: it stays while rtk is installed (a record or the program)
  const rtk = fs.existsSync(path.join(home, ".trickster", "rtk.json")) || fs.existsSync(path.join(dir, platform === "win32" ? "rtk.exe" : "rtk"));
  if (platform === "win32" && !rtk) removeFromPath(dir, { home, registry, broadcast, current });
  return { file, dir };
}

/** `trickster update` (#275): refreshes an installed runner and Windows launcher; no shim, nothing written; never the user Path */
function refreshShim({ home = require("node:os").homedir(), platform = process.platform } = {}) {
  const { file, runner } = targets({ home, platform });
  if (!fs.existsSync(file)) return;
  fs.copyFileSync(path.join(__dirname, "shim-run.js"), runner);
  if (platform === "win32") fs.writeFileSync(file, CMD);
}

/** doctor's note when an installed runner or Windows launcher differs from this package's, else null */
function shimNote({ home = require("node:os").homedir(), platform = process.platform } = {}) {
  const { file, runner } = targets({ home, platform });
  if (!fs.existsSync(file)) return null;
  const bytes = (name) => { try { return fs.readFileSync(name); } catch { return null; } };
  const staleRunner = !bytes(runner)?.equals(bytes(path.join(__dirname, "shim-run.js")));
  const staleCmd = platform === "win32" && !bytes(file)?.equals(Buffer.from(CMD));
  if (!staleRunner && !staleCmd) return null;
  return `note: the PATH shim ${staleRunner ? runner : file} differs from trickster ${require("../../package.json").version}'s: run trickster setup --shim (or trickster update in a project) to refresh it`;
}

/** `trickster setup --shim | --remove-shim`: what the CLI prints after it */
function main(args, { out = console.log, platform = process.platform } = {}) {
  try {
    if (args[0] === "--remove-shim") { removeShim({ platform }); out("Removed the trickster shim and its entry on your user PATH."); return 0; }
    const { file, dir } = installShim({ platform });
    out(`Wrote ${file}`);
    out(platform === "win32" ? `Added ${dir} to your user PATH: open a new terminal, then type trickster.`
      : `Add this line to your shell profile (~/.bashrc, ~/.zshrc), then open a new terminal:\n  export PATH="$HOME/.trickster/bin:$PATH"`);
    return 0;
  } catch (error) { out(`trickster setup: ${error.message}`); return 1; }
}

module.exports = { installShim, removeShim, addToPath, removeFromPath, entryOf, userPath, useRegProgram, refreshShim, shimNote, main };
