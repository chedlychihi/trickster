// `trickster doctor --audit [--update-baseline]`: the offline audits of a project (doc sizes, doc templates, near
// copies over runtime.scanRoots) against their ratchets; --update-baseline lowers each ratchet to today's numbers
// (never raises one). Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Baseline = require("./baseline");
const Sizes = require("./doc-sizes");
const { scanDocs } = require("./doc-templates");
const Near = require("./near-copies");

/** The .js files under the scan roots: [{ file, text }] (node_modules and dot folders skipped) */
function sourcesOf(root, roots) {
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(c|m)?js$/.test(entry.name)) files.push({ file: path.relative(root, full).replace(/\\/g, "/"), text: fs.readFileSync(full, "utf8") });
    }
  };
  for (const one of roots) if (fs.existsSync(path.join(root, one))) walk(path.join(root, one));
  return files;
}

/** { problems: [text], updated: [area] } */
function audit(root, config, { update = false } = {}) {
  const sizes = Sizes.measureDocs(root);
  const sources = sourcesOf(root, config.runtime.scanRoots || []);
  const copies = Near.findNearCopies(sources);
  const counts = {};
  for (const copy of copies) counts[copy.file] = (counts[copy.file] || 0) + 1;
  const updated = [];
  if (update) {
    if (Baseline.write("docSizes", Sizes.nextDocBaseline(sizes, Baseline.read("docSizes", root)), root)) updated.push("docSizes");
    const before = Baseline.read("nearCopies", root);
    const next = Object.fromEntries(Object.entries(counts).map(([file, count]) => [file, before[file] === undefined ? count : Math.min(count, before[file])]));
    if (Baseline.write("nearCopies", next, root)) updated.push("nearCopies");
  }
  const nearBase = Baseline.read("nearCopies", root);
  const problems = [
    ...Sizes.docProblems(sizes, Baseline.read("docSizes", root)).map((one) => one.text),
    ...scanDocs(root).map((one) => one.text),
    ...copies.filter((copy) => counts[copy.file] > (nearBase[copy.file] || 0)).map((copy) => `${copy.file}: ${Near.describe(copy)}: pass the variant as data to the existing function (skill reuse-first)`),
  ];
  return { problems, updated };
}

module.exports = { audit, sourcesOf };
