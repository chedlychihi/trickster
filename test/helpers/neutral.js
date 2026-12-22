// The neutral scan of test/docs/phase1-neutral.test.js: every file under some parts of a root, read as text and matched.
const fs = require("node:fs");
const path = require("node:path");

function filesOf(root, ...parts) {
  const files = [];
  const walk = (file) => (fs.statSync(file).isDirectory() ? fs.readdirSync(file).forEach((name) => walk(path.join(file, name))) : files.push(file));
  for (const part of parts) walk(path.join(root, part));
  return files;
}

// A binary file's random bytes can spell a word: skipped by its extension, or a NUL byte in its first 8000 bytes
const BINARY = /\.(png|jpe?g|gif|ico|woff2?)$/i;
const binary = (bytes, file) => BINARY.test(file) || bytes.subarray(0, 8000).includes(0);

/** The text files (relative to root) under parts whose text matches pattern */
const offenders = (root, parts, pattern) => filesOf(root, ...parts)
  .filter((file) => { const bytes = fs.readFileSync(file); return !binary(bytes, file) && pattern.test(bytes.toString("utf8")); })
  .map((file) => path.relative(root, file));

module.exports = { offenders };
