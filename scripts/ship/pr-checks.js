// The PR's remote checks (CI) through `gh pr checks --repo`: ship and merge report them; merge refuses a required check
// (the base's `prGate.requiredChecks`) that is not green. Tests: test/phase5b2.test.js.
const { ghRun } = require("../lib/gh");

/** { checks: [{ name, bucket }] } or { error } (never throws: callers decide whether an unread result refuses) */
function readChecks(ctx, repo, number) {
  let run;
  try { run = ghRun(["pr", "checks", String(number), "--repo", repo, "--json", "name,state,bucket"], { cwd: ctx.root }); } catch (error) { return { error: error.message }; }
  // gh exits 1 when a check failed and 8 when one is pending, with the JSON still printed
  try {
    const checks = JSON.parse(run.stdout);
    if (Array.isArray(checks)) return { checks: checks.map((one) => ({ name: String(one.name), bucket: String(one.bucket || "unknown").toLowerCase() })) };
  } catch { /* not JSON: see stderr */ }
  if (/no checks reported/i.test(run.stderr)) return { checks: [] };
  return { error: String(run.stderr || `gh exited ${run.status}`).trim().split("\n")[0] };
}

function report(result, required = []) {
  if (result.error) console.log(`PR checks: not read (${result.error})`);
  else if (!result.checks.length) console.log("PR checks: none yet");
  else for (const one of result.checks) console.log(`PR check ${one.name}: ${one.bucket}${one.bucket === "pending" && !required.includes(one.name) ? " (not required)" : ""}`);
}

/** The refusal of a merge with a required check still running or not green (every entry of a name is read), or null;
 * parentGreen carries only pending required names; anyRed also refuses unread checks or a failed or cancelled check
 * of any name. A pending non-required check never refuses */
function refusal(result, required, { anyRed = false, parentGreen = [] } = {}) {
  if ((anyRed || required.length) && result.error) return `PR checks not read (${result.error})${required.length ? `; required: ${required.join(", ")}` : ""}`;
  const checks = result.checks || [];
  const of = (name) => checks.filter((one) => one.name === name);
  const carried = (one) => one.bucket === "pending" && parentGreen.includes(one.name);
  const running = required.filter((name) => of(name).some((one) => one.bucket === "pending" && !carried(one))).map((name) => `${name} pending`);
  if (running.length) return `PR checks not done: ${running.join(", ")}; merge again when they are done`;
  const bad = required.map((name) => {
    const entries = of(name), notGreen = entries.find((one) => one.bucket !== "pass" && !carried(one));
    return [name, notGreen ? notGreen.bucket || "unknown" : entries.length ? "pass" : "missing"];
  }).filter(([, bucket]) => bucket !== "pass");
  if (bad.length) return `required PR checks not green: ${bad.map(([name, bucket]) => `${name} ${bucket}`).join(", ")}`;
  const red = anyRed ? checks.filter((one) => one.bucket === "fail" || one.bucket === "cancel") : [];
  return red.length ? `PR checks red: ${red.map((one) => `${one.name} ${one.bucket}`).join(", ")}` : null;
}

module.exports = { readChecks, report, refusal };
