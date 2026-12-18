// Shared file helpers of the checks: path slashes, under/matches, git file lists.
const { execFileSync } = require("node:child_process");

const slash = (file) => file.replace(/\\/g, "/").replace(/^\.\//, "");
const under = (file, folder) => {
  const prefix = slash(folder).replace(/\/+$/, "");
  return file === prefix || file.startsWith(`${prefix}/`);
};

/** git with an optional bound in ms, or a function giving it per call (#715: a hook's reads are cut, never waited for); none: unbounded */
const gitWith = (timeout) => (root, ...args) => {
  try {
    const ms = typeof timeout === "function" ? timeout() : timeout;
    return execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], ...(ms ? { timeout: ms } : {}) });
  } catch {
    // Git's stderr can contain source bytes; checks report the operation only.
    throw new Error(`git ${args[0]} failed while checking files`);
  }
};
const git = gitWith();

const names = (text) => text.split("\0").filter(Boolean);

function changedFiles(root, base, head = "HEAD") {
  const fork = git(root, "merge-base", base, head).trim();
  return names(git(root, "diff", "--name-only", "--no-renames", "-z", fork, head, "--"));
}

function matches(file, pattern) {
  const parts = slash(pattern).match(/\*\*\/|\*\*|\*|\?|[^*?]+/g) || [];
  const regex = parts.map((part) => {
    if (part === "**/") return "(?:.*/)?";
    if (part === "**") return ".*";
    if (part === "*") return "[^/]*";
    if (part === "?") return "[^/]";
    return part.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }).join("");
  return new RegExp(`^${regex}$`).test(file);
}

module.exports = { slash, under, git, gitWith, names, changedFiles, matches };
