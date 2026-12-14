// What became of the not-required trickster-ci runs of a head (docs/specs/windows-run-result.md, values 5 to 7).
// Prints only: no gate reads it, it never waits for a run and never throws. Tests: test/merge/ci-result.test.js.
const { ghJson } = require("../lib/gh");
const { NAMES, kindOf } = require("../lib/config-ci");
const { clean, shown, runHead } = require("./pr-checks");

const RESULT = { success: "green", failure: "red" };
const LOOK_BACK = 10; // shortcut: older results are not searched, raise it when most runs are superseded ones
const why = (error) => clean(error.message).replace(/[()]/g, "");

/** `cut` only when GitHub's own annotation says the time limit; anything else, unread included, is an unknown reason */
function cut(ctx, repo, link) {
  const unknown = "cut (reason unknown)";
  try {
    const job = /\/job\/(\d+)/.exec(link)[1];
    const notes = ghJson(["api", `repos/${repo}/check-runs/${job}/annotations`], { cwd: ctx.root, timeout: 15000 });
    if (notes.some((one) => /exceeded the maximum execution time/i.test(one.message))) return "cut";
    return unknown;
  } catch (error) { return unknown; }
}

/** The word for one check entry: "missing" unless its run is a finished one of `head` */
function word(ctx, repo, entry, head) {
  if (!["pass", "fail", "cancel"].includes(entry?.bucket) && !entry?.cancelled) return "missing";
  let sha = null, unread = "no head sha";
  try { sha = runHead(ctx, repo, entry.link); } catch (error) { unread = why(error); }
  if (sha && sha !== head.toLowerCase()) return "missing";
  if (entry.bucket === "cancel" || entry.cancelled) return cut(ctx, repo, entry.link);
  if (!sha) return `missing (run not read: ${unread})`; // never another head's green
  return entry.bucket === "pass" ? "green" : "red";
}

/** The system's newest green or red job of the workflow, with its commit and link */
function lastFinished(ctx, repo, name, { branch, event, raw } = {}) {
  const read = (...args) => ghJson([...args, "--repo", repo], { cwd: ctx.root, timeout: 15000 });
  try {
    const runs = read("run", "list", "--workflow", "trickster-ci", "--status", "completed", "--limit", String(LOOK_BACK), ...(branch ? ["--branch", branch] : []), ...(event ? ["--event", event] : []), "--json", "databaseId,headSha,url,updatedAt");
    for (const run of runs) {
      const job = read("run", "view", String(run.databaseId), "--json", "jobs").jobs.find((one) => one.name === name);
      if (RESULT[job?.conclusion] && raw) return { result: RESULT[job.conclusion], at: Date.parse(run.updatedAt) || 0, headSha: String(run.headSha || "") }; // #866: the streak limit reads it
      if (RESULT[job?.conclusion]) return `${RESULT[job.conclusion]} at ${clean(run.headSha).slice(0, 7)}${shown(run.url)}`;
    }
    if (raw) return null;
    return `none in the last ${LOOK_BACK} finished runs`;
  } catch (error) { if (raw) return null; return `not read (${why(error)})`; }
}

/** checks: readChecks' answer for the PR; list: the base's requiredChecks; head: the sha the lines speak of */
function results(ctx, repo, checks, list, head) {
  if (!Array.isArray(list)) return;
  for (const name of NAMES.filter((one) => !list.includes(one))) {
    const entries = (checks.checks || []).filter((one) => one.name === name && kindOf(one, list, repo) === "non-required");
    for (const entry of entries.length ? entries : [null]) {
      // #865: the generated workflow runs Windows on main and nightly only, so no entry on a PR is normal, not "missing"
      const said = entry || name !== NAMES[1] ? word(ctx, repo, entry, head) : "not run on pull requests (runs on main and nightly)";
      const missing = said.startsWith("missing") || said.startsWith("not run");
      console.log(`CI result ${name}, not required: ${said}${missing ? "" : shown(entry.link)}`);
      if (missing) console.log(`CI result ${name}, last finished: ${lastFinished(ctx, repo, name)}`);
    }
  }
}

module.exports = { results, lastFinished };
