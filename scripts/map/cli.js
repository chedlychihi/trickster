// `trickster map parts|uses|touches [--json]` (docs/specs/code-map.md, story #314): reads the project, writes nothing.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const toplevel = (cwd) => {
  try { return fs.realpathSync.native(execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim()); } catch { throw new Error("not in a git checkout"); }
};

/** argv after `map` -> the exit code */
function main(argv, { cwd = process.cwd(), out = (text) => process.stdout.write(text), err = (text) => process.stderr.write(text), now, budgetMs } = {}) {
  const args = argv.filter((arg) => arg !== "--json");
  try {
    const { lines, data } = require("./answers").ask(toplevel(cwd), args, { ...(now ? { now } : {}), ...(budgetMs ? { budgetMs } : {}) });
    // a file name or comment may hold control or bidi characters: a terminal would obey them
    out(`${argv.includes("--json") ? JSON.stringify(data) : lines.map((line) => line.replace(/[\p{Cc}\p{Cf}]/gu, " ")).join("\n")}\n`);
    return 0;
  } catch (error) {
    err(`trickster map: ${error.message}\n`);
    return 1;
  }
}

module.exports = { main };
