// `trickster ci-verdict --plan <result> --lanes <result>` (docs/specs/parallel-ci-jobs.md, value 5): the result job of a
// parallel CI run. A successful plan may explicitly prove a version parent instead of running lanes.
function verdict(args) {
  const at = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] ?? "" : "");
  if (at("--plan") === "success" && at("--lanes") === "skipped" && at("--proof") === "version-parent") {
    console.log("check green: plan proved the version parent; no lanes required"); return 0;
  }
  for (const [job, result] of [["plan", at("--plan")], ["lanes", at("--lanes")]]) {
    if (result !== "success") { process.stderr.write(`check red: ${job} ${result.replace(/[^\w-]/g, "?") || "(empty)"}\n`); return 1; }
  }
  console.log("check green: plan and lanes succeeded");
  return 0;
}

module.exports = { verdict };
