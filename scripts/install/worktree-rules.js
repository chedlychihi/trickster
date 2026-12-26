// #1234: a terminal session in an older worktree runs without the newest ask and deny rules; the update names those
// folders and writes nothing there. Tests: test/install/worktree-rules.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { gitPaths } = require("../../hooks/pinned");
const { ASK, DENY, SETTINGS } = require("./plugin-settings");

/** A missing or malformed settings file holds no rule */
function lacks(folder) {
  try {
    const { ask, deny } = JSON.parse(fs.readFileSync(path.join(folder, SETTINGS), "utf8").trimStart()).permissions;
    return ASK.some((rule) => !ask.includes(rule)) || DENY.some((rule) => !deny.includes(rule));
  } catch { return true; }
}

/** The line about every other worktree (never the main checkout, never `top`) that lacks a rule, else none; never throws */
function rulesBehind(top) {
  let folders;
  try {
    const where = gitPaths(top);
    const skip = [where.top, where.main].map((folder) => fs.realpathSync.native(folder));
    folders = execFileSync("git", ["worktree", "list", "--porcelain"], { cwd: top, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] })
      .split(/\r?\n/).filter((line) => line.startsWith("worktree "))
      .flatMap((line) => { try { return [fs.realpathSync.native(line.slice(9))]; } catch { return []; } }) // a pruned folder
      .filter((folder) => !skip.includes(folder) && lacks(folder));
  } catch { return []; }
  return folders.length ? [`older rules in ${folders.length} worktree(s), a terminal session there runs without the newest ones: ${folders.map((folder) => folder.replace(/\\/g, "/")).join(", ")}; merge the base branch in`] : [];
}

module.exports = { rulesBehind };
