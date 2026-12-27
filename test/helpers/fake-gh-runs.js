// The fake gh's workflow runs (#699): `run list`, `run view <id>` and a job's annotations, from FAKE_GH_FILE.runs
// ([{ databaseId, headSha, status, conclusion, url, workflowName, jobs: [{ databaseId, name, ..., annotations }] }],
// newest first). Without that file nothing is answered here. FAKE_GH_RUNS_DOWN: those three calls fail.
const fs = require("node:fs");

module.exports = function runs({ file, args, option }) {
  const list = args[0] === "run" && args[1] === "list";
  const view = args[0] === "run" && args[1] === "view";
  const job = args[0] === "api" && /\/check-runs\/(\d+)\/annotations/.exec(args[1])?.[1];
  const run = args[0] === "api" && /\/actions\/runs\/(\d+)$/.exec(args[1])?.[1];
  if (!list && !view && !job && !run) return false;
  if (process.env.FAKE_GH_RUNS_DOWN) { process.stderr.write("fake gh: HTTP 502\n"); process.exitCode = 1; return true; }
  if (!fs.existsSync(`${file}.runs`)) return false;
  const all = JSON.parse(fs.readFileSync(`${file}.runs`, "utf8"));
  const fields = option("--json")?.split(",");
  const pick = (one) => (fields ? Object.fromEntries(fields.filter((key) => key in one).map((key) => [key, one[key]])) : one);
  const bare = (one) => ({ ...one, ...(one.jobs && { jobs: one.jobs.map(({ annotations, ...rest }) => rest) }) });
  // `run view --job <id> --log-failed` (#1288): the job's `log` text
  if (view && args.includes("--log-failed") && option("--job")) {
    process.stdout.write(all.flatMap((one) => one.jobs).find((one) => String(one.databaseId) === option("--job"))?.log || "");
    return true;
  }
  let answer;
  if (run) {
    const found = all.find((one) => String(one.databaseId) === run);
    answer = found ? { ...found, head_sha: found.headSha } : null;
  } else if (job) answer = all.flatMap((one) => one.jobs).find((one) => String(one.databaseId) === job)?.annotations || [];
  else if (view) {
    const found = all.find((one) => String(one.databaseId) === args[2]);
    if (!found) return false;
    answer = pick(bare(found));
  } else {
    const status = option("--status"), commit = option("--commit"), workflow = option("--workflow");
    answer = all.filter((one) => (!workflow || !one.path || one.path.endsWith(`/${workflow}`)) && (!status || one.status === status || one.conclusion === status) && (!commit || one.headSha === commit))
      .slice(0, Number(option("--limit") || 20)).map(({ jobs, ...rest }) => pick(rest));
  }
  process.stdout.write(JSON.stringify(answer));
  return true;
};
