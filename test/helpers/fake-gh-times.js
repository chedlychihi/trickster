// The fake `gh` of the measured test groups (#1269), run by node through TRICKSTER_GH: the workflow runs and their jobs
// from FAKE_TIMES ({ mode, runs }). Answers `run list`, `run view <id> --json jobs` and the same three reads through
// `api`. Like the real one it needs a token. mode: "down" (always fails), "once" (the first call fails), "broken" (no JSON),
// "slow" (answers only after 40 s). Every call is one line of <FAKE_TIMES>.calls.
const fs = require("node:fs");

const LATE = 40000; // past the 30 seconds the plan reads
const file = process.env.FAKE_TIMES, args = process.argv.slice(2);
const { mode, runs } = JSON.parse(fs.readFileSync(file, "utf8"));
const calls = `${file}.calls`;
const first = !fs.existsSync(calls);
fs.appendFileSync(calls, `${args.join(" ")}\n`);
const option = (...names) => args[args.findIndex((one) => names.includes(one)) + 1 || args.length];
const fail = (text) => { process.stderr.write(`fake gh: ${text}\n`); process.exitCode = 1; };
const listed = (run) => ({ databaseId: run.id, event: run.event, headBranch: run.branch, headSha: run.sha, status: "completed", conclusion: run.conclusion,
  workflowName: "trickster-ci", createdAt: run.at, updatedAt: run.at, number: run.id, attempt: 1 });
const rest = (run) => ({ id: run.id, event: run.event, head_branch: run.branch, head_sha: run.sha, status: "completed", conclusion: run.conclusion,
  name: "trickster-ci", path: ".github/workflows/trickster-ci.yml", created_at: run.at, run_number: run.id, run_attempt: 1 });
const step = (one, snake) => ({ name: one.name, number: one.number, status: "completed", conclusion: one.conclusion,
  ...(snake ? { started_at: one.from, completed_at: one.to } : { startedAt: one.from, completedAt: one.to }) });
const job = (one, snake) => ({ ...(snake ? { id: one.id, started_at: one.from, completed_at: one.to } : { databaseId: one.id, startedAt: one.from, completedAt: one.to }),
  name: one.name, status: "completed", conclusion: one.conclusion, steps: one.steps.map((s) => step(s, snake)) });
const matching = (event, branch, status) => runs.filter((run) => (!event || run.event === event) && (!branch || run.branch === branch) && (!status || status === "completed" || run.conclusion === status));

function answer() {
  if (args[0] === "run" && args[1] === "list") {
    const fields = option("--json")?.split(",");
    return matching(option("--event", "-e"), option("--branch", "-b"), option("--status", "-s")).slice(0, Number(option("--limit", "-L") || 20))
      .map(listed).map((one) => (fields ? Object.fromEntries(fields.map((key) => [key, one[key]])) : one));
  }
  if (args[0] === "run" && args[1] === "view") {
    const run = runs.find((one) => String(one.id) === args[2]);
    return run && { ...listed(run), jobs: run.jobs.map((one) => job(one)) };
  }
  const path = args[0] === "api" && args.find((one) => /\/actions\//.test(one));
  if (!path) return undefined;
  const url = new URL(path.replace(/^\//, ""), "https://api.github.com/");
  for (let i = 0; i < args.length; i += 1) if (["-f", "-F", "--field", "--raw-field"].includes(args[i])) url.searchParams.set(...args[i + 1].split("="));
  const one = /\/actions\/runs\/(\d+)(\/jobs|\/attempts\/\d+\/jobs)?$/.exec(url.pathname);
  if (one) {
    const run = runs.find((r) => String(r.id) === one[1]);
    return run && (one[2] ? { total_count: run.jobs.length, jobs: run.jobs.map((j) => job(j, true)) } : rest(run));
  }
  if (!/\/actions(\/workflows\/[^/]+)?\/runs$/.test(url.pathname)) return undefined;
  const found = matching(url.searchParams.get("event"), url.searchParams.get("branch"), url.searchParams.get("status"));
  return { total_count: found.length, workflow_runs: found.slice(0, Number(url.searchParams.get("per_page") || 30)).map(rest) };
}

function reply() {
  const found = answer();
  if (found === undefined || args.includes("--jq") || args.includes("-q")) return fail(`no answer for: ${args.join(" ")}`);
  process.stdout.write(JSON.stringify(found));
}

if (!process.env.GH_TOKEN && !process.env.GITHUB_TOKEN) fail("set the GH_TOKEN environment variable");
else if (mode === "down" || (mode === "once" && first)) fail("HTTP 502");
else if (mode === "broken") process.stdout.write("<html>oh no");
else if (mode === "slow") setTimeout(reply, LATE);
else reply();
