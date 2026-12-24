// The finished runs of the base branch on GitHub and the Done section's words for main (docs/specs/done-section-data.md, "Main's words",
// #1194). The PR read of prs.js starts the read; the last answer is kept here and judged on each request: a redraw starts nothing.
const fs = require("node:fs");
const { ghAsync } = require("../lib/gh");

const LIMIT = 50, FAILED = ["failure", "timed_out", "startup_failure"], PASSED = ["success", "neutral"];
const SYSTEMS = { windows: "Windows", ubuntu: "Linux", linux: "Linux", macos: "macOS" };
const FIELDS = "databaseId,workflowName,event,headBranch,status,conclusion,createdAt,url";
const kept = new Map(); // checkout -> { repo, runs (null: not read), system: { id, name } of the red run }
// a read can end after its checkout is gone: never a throw inside the server's background read
const keyOf = (root) => { try { return fs.realpathSync.native(root); } catch { return root; } };
const time = (run) => Date.parse(run.createdAt) || 0;
const failed = (run) => FAILED.includes(run.conclusion);
const newestFirst = (a, b) => time(b) - time(a);

/** The runs that count, by workflow, newest first: cancelled, skipped, unfinished and pull request runs say nothing */
function flowsOf(runs) {
  const flows = new Map();
  for (const run of [...runs].sort(newestFirst)) {
    if (run.status !== "completed" || run.event === "pull_request" || ![...FAILED, ...PASSED].includes(run.conclusion)) continue;
    flows.set(run.workflowName, [...(flows.get(run.workflowName) || []), run]);
  }
  return [...flows.values()];
}
/** The red workflow with the newest failure */
const redOf = (flows) => flows.filter((list) => failed(list[0])).sort((a, b) => newestFirst(a[0], b[0]))[0];

/** The system every failed job names, else undefined */
function systemOf(jobs) {
  const names = jobs.filter((job) => FAILED.includes(job.conclusion)).map((job) => SYSTEMS[/windows|ubuntu|linux|macos/i.exec(job.name)?.[0].toLowerCase()]);
  return names.length && names.every((name) => name && name === names[0]) ? names[0] : undefined;
}

async function json(root, args) {
  const out = await ghAsync(args, { cwd: root, timeout: 10000, maxBuffer: 1 << 22 });
  try { return out === null ? null : JSON.parse(out); } catch { return null; } // not gh's JSON: not read
}

async function readMain(root, repo, base) {
  const list = await json(root, ["run", "list", "--repo", repo, "--branch", base, "--limit", String(LIMIT), "--json", FIELDS]);
  const runs = Array.isArray(list) ? list : null;
  let system = kept.get(keyOf(root))?.system;
  const red = runs && redOf(flowsOf(runs))?.[0];
  if (red && system?.id !== red.databaseId) {
    const view = await json(root, ["run", "view", String(red.databaseId), "--repo", repo, "--json", "jobs"]);
    system = Array.isArray(view?.jobs) ? { id: red.databaseId, name: systemOf(view.jobs) } : undefined;
  }
  kept.set(keyOf(root), { repo, runs, system });
}

const forgetMain = (root) => kept.delete(keyOf(root));

/** { state: red | green | unread, system, since, runs, passed, capped, url }; undefined: nothing to say */
function mainOf(root, since) {
  const got = kept.get(keyOf(root));
  if (!got) return undefined;
  if (!got.runs) return { state: "unread" };
  const own = `https://github.com/${got.repo}/`.toLowerCase();
  const link = (run) => (String(run.url || "").toLowerCase().startsWith(own) ? { url: run.url } : {});
  const flows = flowsOf(got.runs), red = redOf(flows);
  if (red) {
    const pass = red.findIndex((run) => !failed(run)), streak = pass < 0 ? red : red.slice(0, pass);
    const system = got.system?.id === streak[0].databaseId ? got.system.name : undefined;
    return { state: "red", ...(system ? { system } : {}), since: streak.at(-1).createdAt, runs: streak.length,
      passed: red.filter((run) => !failed(run) && time(run) > since).length, capped: pass < 0 && got.runs.length >= LIMIT, ...link(streak[0]) };
  }
  // green again: the first pass after a workflow's last failure
  const again = flows.map((list) => list[list.findIndex(failed) - 1]).filter((run) => run && time(run) > since).sort(newestFirst)[0];
  return again && { state: "green", since: again.createdAt, ...link(again) };
}

/** The kept runs of all branches (part F) */
const keptRuns = () => ({ repo: null, readAt: null, failed: false, holes: [], runs: [], live: [] });

module.exports = { readMain, forgetMain, mainOf, keptRuns };
