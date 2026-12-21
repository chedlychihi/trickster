// The audits' ratchets (doc sizes, near copies), one committed file per area in the project's .trickster-baselines/,
// so updating one area leaves the others untouched; keys sorted, Unix line ends, a file unchanged when equal.
// Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");

const DIR = ".trickster-baselines";
const AREAS = Object.freeze({ docSizes: "doc-sizes", nearCopies: "near-copies", testQuality: "test-quality", codeSmells: "code-smells", budgets: "budgets" });

function fileOf(area, root) {
  if (!Object.hasOwn(AREAS, area)) throw new Error(`Unknown baseline area: ${area}`);
  return path.join(root, DIR, `${AREAS[area]}.json`);
}

const sorted = (value) => (Array.isArray(value) ? value.map(sorted) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])) : value);

/** The area's baseline; {} before the first --update-baseline. `dir`: a folder to read it from instead (the merge gate's base baselines) */
function read(area, root, dir) {
  const file = dir ? path.join(dir, `${AREAS[area]}.json`) : fileOf(area, root);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")) : {};
}

/** Writes the area's baseline; false when it was already that */
function write(area, data, root) {
  const file = fileOf(area, root);
  const text = `${JSON.stringify(sorted(data), null, 2)}\n`;
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") === text) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return true;
}

module.exports = { DIR, AREAS, read, write };
