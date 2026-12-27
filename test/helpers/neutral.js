// The neutral scan of test/docs/phase1-neutral.test.js: project files under some parts of a root, read as text and matched.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

function filesOf(root, ...parts) {
  const files = [];
  for (const part of parts) {
    const listed = execFileSync("git", ["ls-files", "-z", "-co", "--exclude-standard", "--", part], {
      cwd: root, encoding: "utf8", shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    }).split("\0").filter(Boolean).map((file) => path.resolve(root, file)).filter((file) => fs.existsSync(file));
    if (!listed.length) throw new Error(`No project files found for ${part}`);
    files.push(...listed);
  }
  return files;
}

// A binary file's random bytes can spell a word: skipped by its extension, or a NUL byte in its first 8000 bytes
const BINARY = /\.(png|jpe?g|gif|ico|woff2?)$/i;
const binary = (bytes, file) => BINARY.test(file) || bytes.subarray(0, 8000).includes(0);

/** The text files (relative to root) under parts whose text matches pattern */
const offenders = (root, parts, pattern) => filesOf(root, ...parts)
  .filter((file) => { const bytes = fs.readFileSync(file); return !binary(bytes, file) && pattern.test(bytes.toString("utf8")); })
  .map((file) => path.relative(root, file));

module.exports = { filesOf, offenders };
