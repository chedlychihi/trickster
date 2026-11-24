const { loadConfig, withDefaults } = require("../lib/config");
const FLAGS = ["--secrets", "--packages", "--specs", "--docs-impact"];

function run(args) {
  const root = require("../../hooks/pinned").gitPaths(process.cwd())?.top || process.cwd();
  if (args.filter((arg) => FLAGS.includes(arg)).length !== 1) throw new Error("choose one doctor check at a time");
  let problems = [];
  let note = false;
  let label;
  if (args.includes("--secrets")) {
    const { scanSecrets, hitLine, skippedLine } = require("./secrets");
    const paths = args.filter((arg) => !["--secrets", "--staged"].includes(arg));
    const hits = scanSecrets(root, { paths, staged: args.includes("--staged") || paths.length === 0 });
    for (const file of hits.skipped) console.log(skippedLine(file));
    problems = hits.map(hitLine);
    label = "Secrets";
  } else if (args.includes("--packages")) {
    const result = require("./packages").checkPackages(root);
    problems = result.problems;
    label = result.skipped ? "Packages skipped (no package.json)" : "Packages";
  } else if (args.includes("--specs")) {
    const store = require("../story/store").openStore(root);
    problems = require("./specs-done").inspectSpecs(root, store);
    label = "Specs";
  } else {
    const config = loadConfig(root) || withDefaults({});
    const at = args.indexOf("--base");
    if (at >= 0 && (!args[at + 1] || args[at + 1].startsWith("-"))) throw new Error("--base needs a branch");
    problems = require("./docs-impact").inspectDocsImpact(root, config, at >= 0 ? args[at + 1] : undefined);
    label = "Docs impact";
    note = true;
  }
  for (const line of problems) console.log(`${note ? "note: " : ""}${line}`);
  if (!problems.length) console.log(`${label}: clean`);
  return problems.length && !note ? 1 : 0;
}

module.exports = { FLAGS, run };
