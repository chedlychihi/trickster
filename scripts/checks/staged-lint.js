// Non-safety pre-commit lint, strictly bounded by one 3 s budget across all git reads.
const { execFileSync } = require("node:child_process");
const { lintFile, countLines } = require("./cheap-gates");
const { remoteBase } = require("../lib/branches");
const { loadConfig } = require("../lib/config");
const { specCasesOf, docsOf } = require("../lib/config-work");
const { sizeProblem, NOT_JUDGED } = require("./doc-growth");

/** #1208: the check's size refusals for the staged docs, against the fetched base's tip (no such ref: the check judges) */
function sizeProblems(git, config, files) {
  const { growth, sizes } = docsOf(config?.work);
  if (growth === "off") return { growth, lines: [] };
  const name = config.branches.base, ref = remoteBase(name);
  const lines = [];
  try {
  for (const file of files.filter((one) => one.endsWith(".md") && !NOT_JUDGED.test(one))) {
    const text = git("show", `:${file}`);
    if (!sizeProblem(file, text, null, sizes, name)) continue; // within the limit: nothing more to read
    try { git("rev-parse", "--verify", "-q", ref); } catch (error) { if (error.code === "ETIMEDOUT") throw error; break; }
    let before = null;
    try { before = git("show", `${ref}:${file}`); } catch (error) {
      if (error.code === "ETIMEDOUT") throw error;
      const moved = git("diff", "--cached", "--name-status", "-z", "-M", ref).split("\0"); // a moved doc is measured against its old name
      const at = moved.findIndex((one, index) => /^R\d*$/.test(one) && moved[index + 2] === file);
      if (at >= 0) before = git("show", `${ref}:${moved[at + 1]}`);
    }
    const problem = sizeProblem(file, text, before, sizes, name);
    if (problem) lines.push(problem);
  }
  } catch (error) {
    if (error.code !== "ETIMEDOUT") throw error;
    return { growth, lines, late: true }; // what was found stands
  }
  return { growth, lines };
}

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
    const size = sizeProblems(git, config, files);
    if (size.growth === "warn") size.lines.forEach(err);
    else problems.push(...size.lines);
    if (size.late) err("doc size not judged: time");
    else if (now() > deadline) throw Object.assign(new Error("lint time"), { code: "ETIMEDOUT" });
    return problems.length ? `Commit refused by lint:\n${problems.join("\n")}` : null;
  } catch (error) {
    if (error.code !== "ETIMEDOUT") throw error;
    err("lint skipped: time");
    return null;
  }
}
module.exports = { stagedLint };
