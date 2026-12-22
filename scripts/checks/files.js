// Shared file helpers of the checks: path slashes, under/matches, git file lists.
const { execFileSync } = require("node:child_process");

const slash = (file) => file.replace(/\\/g, "/").replace(/^\.\//, "");
const under = (file, folder) => {
  const prefix = slash(folder).replace(/\/+$/, "");
  return file === prefix || file.startsWith(`${prefix}/`);
};

/** git's first error line, else the error's own message (a timeout has none) */
const firstLine = (error) => error.line || String(error.stderr || "").trim().split(/\r?\n/)[0] || error.message;
/** #1184: a read that failed is never an empty answer */
const couldNot = (error) => new Error(`git could not answer: ${firstLine(error)}`);

/** git with an optional bound in ms, or a function giving it per call (#715: a hook's reads are cut, never waited for); none: unbounded */
const gitWith = (timeout) => (root, ...args) => {
  try {
    const ms = typeof timeout === "function" ? timeout() : timeout;
    return execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], ...(ms ? { timeout: ms } : {}) });
  } catch (error) {
    // Git's stderr can contain source bytes; checks report the operation only. #1184: the status and first line stay for `couldNot`.
    throw Object.assign(new Error(`git ${args[0]} failed while checking files`), { status: error.status, line: firstLine(error) });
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

module.exports = { slash, under, git, gitWith, couldNot, names, changedFiles, matches };
