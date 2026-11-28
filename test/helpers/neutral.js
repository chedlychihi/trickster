// The neutral scan of test/phase1-neutral.test.js: every file under some parts of a root, read as text and matched.
const fs = require("node:fs");
const path = require("node:path");

function filesOf(root, ...parts) {
  const files = [];
  const walk = (file) => (fs.statSync(file).isDirectory() ? fs.readdirSync(file).forEach((name) => walk(path.join(file, name))) : files.push(file));
  for (const part of parts) walk(path.join(root, part));
  return files;
}

/** The files (relative to root) under parts whose text matches pattern */
const offenders = (root, parts, pattern) => filesOf(root, ...parts)
  .filter((file) => pattern.test(fs.readFileSync(file, "utf8")))
  .map((file) => path.relative(root, file));

module.exports = { offenders };
