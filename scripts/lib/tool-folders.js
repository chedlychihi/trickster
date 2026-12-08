// The ignored tool folders a fresh worktree lacks (docs/specs/setup-sweep.md, "Linked tool folders"): ignored by git,
// named node_modules, .venv or venv, or an environment a lane command names. Used by `setup --detect` and `doctor --setup`.
// Tests: test/install/setup-link-dirs.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const NAMED = ["node_modules", ".venv", "venv"];
// a lane writes these: linked, every worktree would share (and the gate would test) the main checkout's output
const OUTPUTS = ["build", "dist", "out", "target", "coverage"];
const MARKERS = ["pyvenv.cfg", "bin", "Scripts"];
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const folder = (name) => path.posix.normalize(name.replace(/\\/g, "/")).replace(/\/$/, "");
const inside = (dir, parent) => dir === parent || dir.startsWith(`${parent}/`);

/** Repo paths with `/`, sorted; never the state folder, the worktree root or a folder inside an ignored one */
function toolFolders(top, config) {
  const git = (args, input) => spawnSync("git", args, { cwd: top, input, encoding: "utf8", windowsHide: true, timeout: 30000, maxBuffer: 256 * 1024 * 1024 }).stdout || "";
  // a folder holding only ignored content is listed too, so check-ignore says which folders are ignored themselves
  const listed = git(["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"]).split("\0").filter((name) => name.endsWith("/"));
  const ignored = new Set(git(["check-ignore", "-z", "--stdin"], listed.join("\0")).split("\0").filter(Boolean).map(folder));
  const never = [config.state.dir, config.devEnv.worktreeRoot].map(folder);
  const commands = (config.lanes || []).map((lane) => String(lane.command).replace(/\\/g, "/"));
  const inLane = (dir) => {
    const word = new RegExp(`(^|[\\s"'=;&|(])(\\./)?${escape(dir)}($|[/\\s"';&|)])`);
    return commands.some((command) => word.test(command));
  };
  const environment = (dir) => !OUTPUTS.includes(path.posix.basename(dir)) && MARKERS.some((mark) => fs.existsSync(path.join(top, dir, mark)));
  const nested = (dir) => dir.split("/").slice(0, -1).some((_, i, parts) => ignored.has(parts.slice(0, i + 1).join("/")));
  return [...ignored].filter((dir) => !never.some((parent) => inside(dir, parent)) && !nested(dir)
    && (NAMED.includes(path.posix.basename(dir)) || (inLane(dir) && environment(dir)))).sort();
}

module.exports = { toolFolders, folder };
