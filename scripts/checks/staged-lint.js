// Non-safety pre-commit lint, strictly bounded by one 3 s budget across all git reads.
const { execFileSync } = require("node:child_process");
const { lintFile, countLines } = require("./cheap-gates");
const { remoteBase } = require("../lib/branches");
const { loadConfig } = require("../lib/config");
const { specCasesOf } = require("../lib/config-work");

function stagedLint(root, { budget = 3000, now = Date.now, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  const deadline = now() + budget;
  const git = (...args) => {
    const remaining = deadline - now();
    if (remaining <= 0) throw Object.assign(new Error("lint time"), { code: "ETIMEDOUT" });
    return execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: remaining,
      maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  };
  const config = loadConfig(root);
  const lint = config && { ...config.lint, specCases: specCasesOf(config.work) };
  try {
    const files = git("diff", "--cached", "--name-only", "--no-renames", "--diff-filter=ACMT", "-z").split("\0").filter((file) => /\.(js|md)$/.test(file));
    const problems = [];
    const was = (file) => () => { // #1172 value 26: the lines on the fetched base's tip
      try { return countLines(git("show", `${remoteBase(config.branches.base)}:${file}`)); } catch (error) { if (error.code === "ETIMEDOUT") throw error; return 0; }
    };
    for (const file of files) problems.push(...lintFile(file, git("show", `:${file}`), lint, was(file)));
    if (now() > deadline) throw Object.assign(new Error("lint time"), { code: "ETIMEDOUT" });
    return problems.length ? `Commit refused by lint:\n${problems.join("\n")}` : null;
  } catch (error) {
    if (error.code !== "ETIMEDOUT") throw error;
    err("lint skipped: time");
    return null;
  }
}
module.exports = { stagedLint };
