// The PR's remote checks (CI) through `gh pr checks --repo`: ship and merge report them; merge refuses a required check
// (the base's `prGate.requiredChecks`) that is not green. On the github route (docs/specs/ci-route.md) it also holds the
// green rule and the one wait. Tests: test/phase5b2.test.js, test/ci-route.test.js.
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const { ghRun, ghJson } = require("../lib/gh");
const { HIDING } = require("../lanes/approval");
const { DEFAULTS, NAMES, kindOf } = require("../lib/config-ci");

// names, buckets, links and gh's errors are GitHub's text: never printed with hidden characters
const clean = (text) => String(text).replace(new RegExp(HIDING.source, "g"), "");
const shown = (link) => (clean(link || "").startsWith("https://github.com/") ? ` ${clean(link)}` : "");
const isRed = (one) => one.bucket === "fail" || one.bucket === "cancel";
const pending = (one) => ["pending", "cancel"].includes(one.bucket);
// owner and repository names are case-insensitive on GitHub
const isRun = (one, repo) => one.workflow === "trickster-ci" && one.event === "pull_request" && String(one.link).toLowerCase().startsWith(`https://github.com/${repo}/actions/runs/`.toLowerCase());
const state = (one, github) => {
  const bucket = clean(one.cancelled ? "cancel" : one.bucket || "") || "unknown";
  return !github ? bucket : `${bucket === "cancel" ? "cancelled: run it again" : bucket}${shown(one.link)}`;
};
// required-ci-run.md A3, A4: a generated run outside the base's full list never blocks; with no repo or list it does
const nonRequired = (one, { repo, list } = {}) => kindOf({ name: one.name, workflow: one.workflow, link: one.link }, list, repo) === "non-required";
const redLine = (red, github) => `PR checks red: ${red.map((one) => `${clean(one.name)} ${state(one, github)}`).join(", ")}`;

/** { checks: [{ name, bucket, link, workflow, event }] } or { error } (never throws: callers decide whether an unread result refuses) */
function readChecks(ctx, repo, number, { timeout, diagnostic = false } = {}) {
  let run;
  try { run = ghRun(["pr", "checks", String(number), "--repo", repo, "--json", "name,bucket,link,workflow,event"], { cwd: ctx.root, ...(timeout ? { timeout } : {}) }); } catch (error) { return { error: error.message }; }
  // gh exits 1 when a check failed and 8 when one is pending, with the JSON still printed
  try {
    const checks = JSON.parse(run.stdout);
    if (Array.isArray(checks)) return { checks: checks.map((one) => ({ name: String(one.name), bucket: one.bucket === "cancel" ? "pending" : String(one.bucket || "unknown").toLowerCase(),
      link: String(one.link || ""), workflow: String(one.workflow || ""), event: String(one.event || ""), ...(one.bucket === "cancel" && { cancelled: true }) })) };
  } catch { /* not JSON: see stderr */ }
  if (/no checks reported/i.test(run.stderr)) return { checks: [], ...(diagnostic ? { note: clean(run.stderr).trim() } : {}) };
  return { error: String(run.stderr || `gh exited ${run.status}`).trim().split("\n")[0] };
}

/** opts { repo, list } (the base's full list): a non-required entry of any bucket reads "(not required)"; opts without a
 * readable list (ship's unread base): no mark at all; otherwise today's mark, a pending name outside `required` */
function report(result, required = [], opts = null) {
  if (result.error) console.log(`PR checks: not read (${clean(result.error)})`);
  else if (!result.checks.length) console.log("PR checks: none yet");
  else for (const one of result.checks) console.log(one.bucket === "skipping" && NAMES.includes(one.name) ? `PR check ${clean(one.name)}: off for this check` : `PR check ${clean(one.name)}: ${clean(one.bucket)}${nonRequired(one, opts || {}) || ((!opts || Array.isArray(opts.list)) && one.bucket === "pending" && !required.includes(one.name)) ? " (not required)" : ""}`);
}

/** The refusal of a merge with a required check still running or not green (every entry of a name is read), or null;
 * parentGreen carries only pending required names; anyRed also refuses unread checks or a failed or cancelled check
 * of any name. A non-required run (repo, list: the base's full list) never refuses; a pending other check neither. github ("<owner>/<repo>", the github route): an entry of a
 * required name counts only as a trickster-ci pull_request run of that repository */
function refusal(result, required, { anyRed = false, parentGreen = [], github, repo, list } = {}) {
  if ((anyRed || required.length) && result.error) return `PR checks not read (${clean(result.error)})${required.length ? `; required: ${clean(required.join(", "))}` : ""}`;
  const checks = (result.checks || []).filter((one) => !nonRequired(one, { repo, list }));
  const of = (name) => checks.filter((one) => one.name === name);
  const carried = (one) => pending(one) && parentGreen.includes(one.name);
  const running = required.filter((name) => of(name).some((one) => pending(one) && !carried(one))).map((name) => `${clean(name)} pending`);
  if (running.length) return `PR checks not done: ${running.join(", ")}; merge again when they are done`;
  const problem = (one) => {
    if (one.bucket !== "pass" && !carried(one)) return state(one, github);
    return github && !isRun(one, github) ? `not a trickster-ci pull_request run of ${github}${shown(one.link)}` : null;
  };
  const bad = required.map((name) => [name, of(name).length ? of(name).map(problem).find(Boolean) : "missing"]).filter(([, why]) => why);
  if (bad.length) return `required PR checks not green: ${bad.map(([name, why]) => `${clean(name)} ${why}`).join(", ")}`;
  const red = anyRed ? checks.filter((one) => isRed(one) || one.cancelled) : [];
  return red.length ? redLine(red, github) : null;
}

/** The one wait of the github route (value 6): resolves the last read ({ checks }) once every required check on the PR's
 * head is green; rejects with the refusal. A non-required check is never waited for */
async function waitChecks(ctx, repo, { number, headRefOid }, required, { minutes = DEFAULTS.ciWaitMinutes, now = Date.now, sleep = pause, list, fallback = false } = {}) {
  const look = () => {
    const pr = ghJson(["pr", "view", String(number), "--repo", repo, "--json", "headRefOid,mergeable"], { cwd: ctx.root });
    if (pr?.headRefOid !== headRefOid) throw new Error("PR head moved during the wait; run merge again");
    if (pr.mergeable === "CONFLICTING") throw new Error(`PR #${number} has merge conflicts with its base on GitHub: resolve them and run merge again`);
  };
  look();
  const start = now();
  for (;;) {
    const result = readChecks(ctx, repo, number);
    look(); // after the read: checks of a head that moved meanwhile never count
    const red = (result.checks || []).filter((one) => isRed(one) && !nonRequired(one, { repo, list }));
    if (red.length) throw Object.assign(new Error(redLine(red, repo)), { red: { lane: clean(red[0].name), tests: [] } }); // the train splits on it (#702)
    const of = (name) => (result.checks || []).filter((one) => one.name === name);
    const missing = required.filter((name) => !of(name).length);
    if (result.error || (!missing.length && !required.some((name) => of(name).some((one) => one.bucket === "pending")))) {
      const why = refusal(result, required, { anyRed: true, repo, list, ...(fallback ? {} : { github: repo }) });
      if (why) throw new Error(why);
      return result;
    }
    // a result job's check run may exist only after the plan and its lane jobs are done: only those pending jobs hold the 2 minute refusal (parallel-ci-jobs value 6)
    const pending = (result.checks || []).some((one) => one.bucket === "pending" && isRun(one, repo) && /^(?:plan|lane [\w.-]+ \((?:ubuntu|windows)-latest\))$/.test(one.name));
    if (missing.length && !pending && now() - start >= 2 * 60000) throw new Error(`no CI run started for ${clean(missing.join(", "))} (Actions may be disabled, or a fork run waits for approval)`);
    if (now() - start >= minutes * 60000) throw new Error(`CI still running after ${minutes} min`);
    await sleep(15000);
  }
}

/** The head sha of the run behind a check's `link` (…/actions/runs/<id>/…), lower case, or null; the one place that asks gh */
function runHead(ctx, repo, link, options = {}) {
  const id = /\/actions\/runs\/(\d+)(?:\/|$)/.exec(String(link))?.[1];
  if (!id) return null;
  // shortcut: `gh run view <id> --json headSha` is assumed, not verified against real GitHub; upgrade when a gh answers otherwise
  const sha = ghJson(["run", "view", id, "--repo", repo, "--json", "headSha"], { cwd: ctx.root, ...options })?.headSha;
  return sha ? String(sha).toLowerCase() : null;
}

module.exports = { readChecks, report, refusal, waitChecks, clean, shown, runHead, isRun };
