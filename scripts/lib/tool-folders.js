// The ignored tool folders a fresh worktree lacks (docs/specs/setup-sweep.md, "Linked tool folders"): ignored by git,
// named node_modules, .venv or venv, run from by a lane, or a Python environment a lane names. For setup and doctor.
// Tests: test/install/setup-link-dirs.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const NAMED = ["node_modules", ".venv", "venv"];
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
  // by use, never by name: a folder a lane only passes as an argument may be its output, which a link would share
  const runs = (dir) => {
    const program = new RegExp(`^[\\s("']*(\\./)?${escape(dir)}/(bin|Scripts)/`);
    return commands.some((command) => command.split(/[;&|\n]+/).some((part) => program.test(part)));
  };
  const environment = (dir) => runs(dir) || (inLane(dir) && fs.existsSync(path.join(top, dir, "pyvenv.cfg")));
  const nested = (dir) => dir.split("/").slice(0, -1).some((_, i, parts) => ignored.has(parts.slice(0, i + 1).join("/")));
  return [...ignored].filter((dir) => !never.some((parent) => inside(dir, parent)) && !nested(dir)
    && (NAMED.includes(path.posix.basename(dir)) || environment(dir))).sort();
}

module.exports = { toolFolders, folder };
