// The PR's remote checks (CI) through `gh pr checks --repo`: ship and merge report them; merge refuses a required check
// (the base's `prGate.requiredChecks`) that is not green. Tests: test/phase5b2.test.js.
const { ghRun } = require("../lib/gh");

/** { checks: [{ name, bucket }] } or { error } (never throws: reading CI is a report unless a check is required) */
function readChecks(ctx, repo, number) {
  let run;
  try { run = ghRun(["pr", "checks", String(number), "--repo", repo, "--json", "name,state,bucket"], { cwd: ctx.root }); } catch (error) { return { error: error.message }; }
  // gh exits 1 when a check failed and 8 when one is pending, with the JSON still printed
  try {
    const checks = JSON.parse(run.stdout);
    if (Array.isArray(checks)) return { checks: checks.map((one) => ({ name: String(one.name), bucket: String(one.bucket || one.state || "").toLowerCase() })) };
  } catch { /* not JSON: see stderr */ }
  if (/no checks reported/i.test(run.stderr)) return { checks: [] };
  return { error: String(run.stderr || `gh exited ${run.status}`).trim().split("\n")[0] };
}

function report(result) {
  if (result.error) console.log(`PR checks: not read (${result.error})`);
  else if (!result.checks.length) console.log("PR checks: none yet");
  else for (const one of result.checks) console.log(`PR check ${one.name}: ${one.bucket}`);
}

/** The refusal of a merge with a check still running or whose required checks are not all green, or null */
function refusal(result, required) {
  // any check still running, required or not: a merge never goes ahead of CI (real run 26-11, story #82)
  const running = (result.checks || []).filter((one) => one.bucket === "pending").map((one) => `${one.name} pending`);
  if (running.length) return `PR checks not done: ${running.join(", ")}; merge again when they are done`;
  if (!required.length) return null;
  if (result.error) return `PR checks not read (${result.error}); required: ${required.join(", ")}`;
  const bad = required.map((name) => [name, result.checks.find((one) => one.name === name)?.bucket || "missing"]).filter(([, bucket]) => bucket !== "pass");
  return bad.length ? `required PR checks not green: ${bad.map(([name, bucket]) => `${name} ${bucket}`).join(", ")}` : null;
}

module.exports = { readChecks, report, refusal };
