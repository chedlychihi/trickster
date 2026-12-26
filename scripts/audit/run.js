// `trickster doctor --audit [--update-baseline]`: the offline audits of a project (doc sizes, doc templates, near
// copies over runtime.scanRoots) against their ratchets; --update-baseline lowers each ratchet to today's numbers
// (never raises one). Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Baseline = require("./baseline");
const Sizes = require("./doc-sizes");
const { scanDocs } = require("./doc-templates");
const Near = require("./near-copies");
const Quality = require("./test-quality");
const { longDocs, trackedFiles } = require("./doc-lines");
const Smells = require("./smells");
const { hygiene } = require("./docs-hygiene");
const Budgets = require("./budget-rules");
const { FINISHED } = require("../lib/finished");

/** The .js files under the scan roots: [{ file, text }] (node_modules and dot folders skipped) */
function sourcesOf(root, roots, pattern = /\.(c|m)?js$/) {
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (pattern.test(entry.name)) files.push({ file: path.relative(root, full).replace(/\\/g, "/"), text: fs.readFileSync(full, "utf8") });
    }
  };
  for (const one of roots) if (fs.existsSync(path.join(root, one))) walk(path.join(root, one));
  // the built file (#948) is left out only while its sources are in the same tree
  return fs.existsSync(path.join(root, "dashboard-src", "package.json")) ? files.filter((one) => !FINISHED.includes(one.file)) : files;
}

/** { problems: [text], findings: [{ file, text }] (the problems with their files), updated: [area] }; `baselines`: a folder of baseline files that judges instead of root's;
 *  `tracked`: root's file list, for a tree that is no checkout;
 *  `timeoutLanes`: more lanes whose --test-timeout credits test files (nothing else of them is read) */
function audit(root, config, { update = false, baselines, timeoutLanes = [], specCases = "block", tracked = trackedFiles(root) } = {}) {
  const read = (area) => Baseline.read(area, root, baselines);
  const sizes = Sizes.measureDocs(root);
  const sources = sourcesOf(root, config.runtime.scanRoots || []);
  const copies = Near.findNearCopies(sources);
  let scripts = {};
  try { scripts = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts || {}; }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const quality = Quality.measure(sourcesOf(root, ["test"]), config, scripts, timeoutLanes);
  const smells = Smells.count(sourcesOf(root, config.runtime.scanRoots || [], /\.((c|m)?js|json)$/));
  const counts = {};
  for (const copy of copies) counts[copy.file] = (counts[copy.file] || 0) + 1;
  const updated = [];
  if (update) {
    if (Baseline.write("docSizes", Sizes.nextDocBaseline(sizes, read("docSizes")), root)) updated.push("docSizes");
    const before = read("nearCopies");
    const next = Object.fromEntries(Object.entries(counts).map(([file, count]) => [file, before[file] === undefined ? count : Math.min(count, before[file])]));
    if (Baseline.write("nearCopies", next, root)) updated.push("nearCopies");
    const qualityBefore = read("testQuality");
    const qualityNext = Object.fromEntries(Object.entries(quality).map(([key, count]) => [key, Math.min(count, qualityBefore[key] ?? count)]));
    if (Baseline.write("testQuality", qualityNext, root)) updated.push("testQuality");
    const smellsBefore = read("codeSmells");
    const smellsNext = Object.fromEntries(Object.entries(smells).map(([key, count]) => [key, Math.min(count, smellsBefore[key] ?? count)]));
    if (Baseline.write("codeSmells", smellsNext, root)) updated.push("codeSmells");
  }
  // budgets by text only (the ones by running are judged by test/unit/budgets.test.js), and only where the project keeps budgets.json
  const budgetFile = read("budgets");
  const budgetsOn = Object.keys(budgetFile).length > 0;
  const text = budgetsOn ? Budgets.measureText(root) : {};
  if (update && budgetsOn && Baseline.write("budgets", { ...budgetFile, text: Budgets.next(text, budgetFile.text) }, root)) updated.push("budgets");
  const docFindings = scanDocs(root, { specCases });
  const nearBase = read("nearCopies");
  const qualityBase = read("testQuality");
  const smellBase = read("codeSmells");
  const findings = [
    ...Sizes.docProblems(sizes, read("docSizes")),
    ...docFindings.filter((one) => one.level !== "warning"),
    ...longDocs(root, config, tracked),
    ...copies.filter((copy) => counts[copy.file] > (nearBase[copy.file] || 0)).map((copy) => ({ file: copy.file, text: `${copy.file}: ${Near.describe(copy)}: pass the variant as data to the existing function (skill reuse-first)` })),
    ...Object.entries(smells).filter(([key, count]) => count > (smellBase[key] || 0))
      .map(([key, count]) => ({ file: key.slice(0, key.lastIndexOf(":")), count, text: `${key.slice(0, key.lastIndexOf(":"))}: ${count} ${key.slice(key.lastIndexOf(":") + 1)}, baseline ${smellBase[key] || 0}` })),
    ...Object.entries(text).flatMap(([key, count]) => Budgets.judge({ [key]: count }, budgetFile.text || {}).map((line) => ({ file: `${Baseline.DIR}/budgets.json`, count, text: line }))),
    ...hygiene(root, sourcesOf(root, config.runtime.scanRoots || [])),
    ...Object.entries(quality).filter(([key, count]) => count > (qualityBase[key] || 0))
      .map(([key, count]) => ({ file: key.slice(0, key.lastIndexOf(":")), count, text: `${key}: ${count} call sites, baseline ${qualityBase[key] || 0} (rule test-quality)` })),
  ];
  return { problems: findings.map((one) => one.text), findings, tracked, warnings: docFindings.filter((one) => one.level === "warning").map((one) => one.text), updated };
}

module.exports = { audit, sourcesOf };
