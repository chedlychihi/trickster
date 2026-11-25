// `trickster doctor --audit [--update-baseline]`: the offline audits of a project (doc sizes, doc templates, near
// copies over runtime.scanRoots) against their ratchets; --update-baseline lowers each ratchet to today's numbers
// (never raises one). Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Baseline = require("./baseline");
const Sizes = require("./doc-sizes");
const { scanDocs } = require("./doc-templates");
const Near = require("./near-copies");
const Quality = require("./test-quality");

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
  let scripts = {};
  try { scripts = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts || {}; }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const quality = Quality.measure(sourcesOf(root, ["test"]), config, scripts);
  const counts = {};
  for (const copy of copies) counts[copy.file] = (counts[copy.file] || 0) + 1;
  const updated = [];
  if (update) {
    if (Baseline.write("docSizes", Sizes.nextDocBaseline(sizes, Baseline.read("docSizes", root)), root)) updated.push("docSizes");
    const before = Baseline.read("nearCopies", root);
    const next = Object.fromEntries(Object.entries(counts).map(([file, count]) => [file, before[file] === undefined ? count : Math.min(count, before[file])]));
    if (Baseline.write("nearCopies", next, root)) updated.push("nearCopies");
    const qualityBefore = Baseline.read("testQuality", root);
    const qualityNext = Object.fromEntries(Object.entries(quality).map(([key, count]) => [key, Math.min(count, qualityBefore[key] ?? count)]));
    if (Baseline.write("testQuality", qualityNext, root)) updated.push("testQuality");
  }
  const nearBase = Baseline.read("nearCopies", root);
  const qualityBase = Baseline.read("testQuality", root);
  const problems = [
    ...Sizes.docProblems(sizes, Baseline.read("docSizes", root)).map((one) => one.text),
    ...scanDocs(root).map((one) => one.text),
    ...copies.filter((copy) => counts[copy.file] > (nearBase[copy.file] || 0)).map((copy) => `${copy.file}: ${Near.describe(copy)}: pass the variant as data to the existing function (skill reuse-first)`),
    ...Object.entries(quality).filter(([key, count]) => count > (qualityBase[key] || 0))
      .map(([key, count]) => `${key}: ${count} call sites, baseline ${qualityBase[key] || 0} (rule test-quality)`),
  ];
  return { problems, updated };
}

module.exports = { audit, sourcesOf };
