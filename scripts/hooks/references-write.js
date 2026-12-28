#!/usr/bin/env node
// PreToolUse Write|Edit: a researcher may write only a direct docs/references/<slug>.md file, in any worktree of the repository (#1187).
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

/** Real paths for existing components, preserving the suffix of a file not created yet. */
function realFuture(file) {
  try { return fs.realpathSync.native(file); } catch (error) {
    if (error.code !== "ENOENT" || path.dirname(file) === file) throw error;
    try { fs.lstatSync(file); } catch (missing) {
      if (missing.code === "ENOENT") return path.join(realFuture(path.dirname(file)), path.basename(file));
      throw missing;
    }
    throw error; // an existing dangling link is not an ordinary file that has yet to be created
  }
}

/** Reject traversal, nested files and links outside the real project's reference folder. */
function referencePath(root, file, cwd = root) {
  if (typeof file !== "string" || !file || file.split(/[\\/]/).includes("..")) return null;
  const target = path.resolve(cwd, file);
  if (!/^[a-z0-9-]{1,40}\.md$/.test(path.basename(target))) return null;
  try {
    const project = fs.realpathSync.native(root);
    const folder = path.join(project, "docs", "references");
    const actualFolder = realFuture(folder);
    // A junction on docs/ or references/ must not redirect research outside the project.
    const inside = path.relative(project, actualFolder);
    if (path.isAbsolute(inside) || inside.split(path.sep).includes("..")) return null;
    if (path.relative(actualFolder, realFuture(path.dirname(target))) !== "") return null;
    if (path.relative(realFuture(path.dirname(folder)), realFuture(path.dirname(path.dirname(target)))) !== "") return null;
    const actual = realFuture(target);
    return path.relative(actualFolder, path.dirname(actual)) === "" ? target : null;
  } catch { return null; } // unreadable paths cannot be vouched for
}

/** The project's folder and every worktree of its repository; only the project when git cannot say */
function rootsOf(root) {
  const listed = spawnSync("git", ["-c", "core.quotepath=off", "worktree", "list", "--porcelain"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 20000 }).stdout || "";
  return [root, ...[...listed.matchAll(/^worktree (.+?)\r?$/gm)].map((one) => one[1])];
}

function main(raw) {
  let input;
  try { input = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; }
  if (input.agent_type !== "trickster:researcher") return 0;
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const allowed = (one) => referencePath(one, input.tool_input?.file_path, input.cwd || process.cwd());
  if (allowed(root) || rootsOf(root).some(allowed)) return 0;
  process.stderr.write(`Blocked: trickster:researcher writes one file only in docs/references/<name>.md; refused ${JSON.stringify(input.tool_input?.file_path)}\n`);
  try { require("../lib/causes").hookCause(input, "references-write", "trickster:researcher writes one file only in docs/references/<name>.md"); } catch { process.stderr.write("cause: could not save the cause record\n"); }
  return 2;
}

if (require.main === module) process.exitCode = main();
module.exports = { main, referencePath };
