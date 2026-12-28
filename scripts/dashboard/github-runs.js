// GitHub's finished runs of all branches, kept in <state>/github-runs.json (a cache; docs/specs/story-window-checks-data.md, "A run of
// GitHub", #1186), and from them the Done section's words for main (done-section-data.md, "Main's words", #1194). The PR read of prs.js
// starts a round; a page request only reads what is kept.
const fs = require("node:fs");
const path = require("node:path");
const { ghAsync } = require("../lib/gh");
const { writeJson } = require("../lib/artifacts");

const LIMIT = 50, ALL = 100, MORE = 500, KEPT = 500, JOB_READS = 20, AT_ONCE = 5, LOG_READS = 5, STALE_MS = 120000, DAY = 86400000;
const FILE = "github-runs.json", LINES = 20, LINE = 200;
const FAILED = ["failure", "timed_out", "startup_failure"], PASSED = ["success", "neutral"];
const SYSTEMS = { windows: "Windows", ubuntu: "Linux", linux: "Linux", macos: "macOS" };
const FIELDS = "databaseId,attempt,workflowName,event,headBranch,headSha,status,conclusion,displayTitle,createdAt,startedAt,updatedAt,url";
const memory = new Map(); // checkout -> { repo, dir, base, failed, live, main, reading }: what the file does not hold
// a read can end after its checkout is gone: never a throw inside the server's background read
const keyOf = (root) => { try { return fs.realpathSync.native(root); } catch { return root; } };
const time = (run) => Date.parse(run.createdAt) || 0;
const failed = (run) => FAILED.includes(run.conclusion);
const newestFirst = (a, b) => time(b) - time(a);
const resultOf = (conclusion) => (PASSED.includes(conclusion) ? "green" : FAILED.includes(conclusion) ? "red" : "stopped");
const isMain = (run, base) => run.branch === base && run.event !== "pull_request";

/** The runs that count for Done, by workflow, newest first: cancelled, skipped, unfinished and pull request runs say nothing */
function flowsOf(runs) {
  const flows = new Map();
  for (const run of [...runs].sort(newestFirst)) {
    if (![...FAILED, ...PASSED].includes(run.conclusion)) continue;
    flows.set(run.workflowName, [...(flows.get(run.workflowName) || []), run]);
  }
  return [...flows.values()];
}
/** The red workflow with the newest failure */
const redOf = (flows) => flows.filter((list) => failed(list[0])).sort((a, b) => newestFirst(a[0], b[0]))[0];

async function json(root, args, closed) {
  if (closed()) return null;
  const out = await ghAsync(args, { cwd: root, timeout: 10000, maxBuffer: 1 << 24 });
  try { return out === null ? null : JSON.parse(out); } catch { return null; } // not gh's JSON: not read
}

/** The kept file of this repository; broken or another one's: empty */
function load(dir, repo) {
  try {
    const file = JSON.parse(fs.readFileSync(path.join(dir, FILE), "utf8"));
    if (file.repository === repo && Array.isArray(file.runs)) return { ...file, holes: file.holes || [], pending: file.pending || [] };
  } catch { return { repository: repo, readAt: null, runs: [], holes: [], pending: [] }; } // none yet, or broken: starts empty
  return { repository: repo, readAt: null, runs: [], holes: [], pending: [] };
}

/** A run of `gh run list` as it is kept; `pr`: found by commit, then by branch */
function shapeOf(run, prs, base) {
  const one = { id: run.databaseId, attempt: run.attempt || 1, event: run.event, branch: run.headBranch, sha: run.headSha, workflow: run.workflowName,
    createdAt: run.createdAt, ...(run.displayTitle ? { title: String(run.displayTitle).slice(0, LINE) } : {}), startedAt: run.startedAt, updatedAt: run.updatedAt, url: run.url };
  const pr = prs.find((each) => each.headRefOid && each.headRefOid === run.headSha) || (!isMain(one, base) && prs.find((each) => each.headRefName === run.headBranch));
  return { ...one, ...(pr ? { pr: pr.number } : {}), conclusion: run.conclusion };
}

/** "lane unit (ubuntu-latest)" is the lane "unit"; another job keeps its name */
const LANE = /^lane ([\w.-]+) \((\w+)-latest\)$/;
const laneName = (name) => LANE.exec(name)?.[1] || name;

/** The jobs that are parts: a lane a system; `plan` and the closing `check (…)` only when no lane job ran. A red run is never without one */
function partsOf(jobs, red) {
  const ran = jobs.filter((job) => job.conclusion !== "skipped");
  const laneOf = (job) => LANE.exec(job.name);
  const lanes = ran.some(laneOf), closing = (job) => job.name === "plan" || /^check \(/.test(job.name);
  const part = (job) => {
    const lane = laneOf(job), system = lane?.[2] || /\((ubuntu|windows|macos)-latest\)/.exec(job.name)?.[1];
    const seconds = Math.round((Date.parse(job.completedAt) - Date.parse(job.startedAt)) / 1000);
    return { name: lane ? lane[1] : job.name, ...(system ? { system } : {}), result: resultOf(job.conclusion), ...(seconds > 0 ? { seconds } : {}), job: job.databaseId, jobName: job.name, url: job.url };
  };
  const parts = ran.filter((job) => !(lanes && closing(job))).map(part);
  return red && !parts.some((one) => one.result === "red") ? [...parts, ...ran.filter((job) => lanes && closing(job) && failed(job)).map(part)] : parts;
}

/** The newest 500 and always the newest 50 of main, none older than `since` */
function trim(runs, base, since) {
  const sorted = [...runs].sort(newestFirst), keep = new Set([...sorted.slice(0, KEPT), ...sorted.filter((run) => isMain(run, base)).slice(0, LIMIT)]);
  return sorted.filter((run) => keep.has(run) && time(run) >= since);
}

/** One round. `prs`: the open pull requests; `linesOf(job)`: a red job's failing lines, shared with the board's checks */
async function round(root, repo, { base, dir, prs, linesOf, retentionDays, now, closed }, entry) {
  const list = (more) => json(root, ["run", "list", "--repo", repo, ...more, "--json", FIELDS], closed);
  const main = await list(["--branch", base, "--limit", String(LIMIT)]), all = await list(["--limit", String(ALL)]);
  if (!Array.isArray(main) || !Array.isArray(all)) { entry.failed = true; return; }
  const file = load(dir, repo);
  const newest = [...file.runs].sort(newestFirst)[0];
  const apart = (runs) => newest && runs.length && runs.every((run) => time(run) > time(newest));
  let seen = all;
  if (all.length >= ALL && apart(all)) {
    seen = await list(["--limit", String(MORE)]);
    if (!Array.isArray(seen)) { entry.failed = true; return; }
    if (seen.length >= MORE && apart(seen)) file.holes.push({ from: newest.createdAt, to: [...seen].sort(newestFirst).at(-1).createdAt });
  }
  const open = (await prs) || [];
  const since = now() - retentionDays * DAY;
  const listed = [...seen, ...main];
  entry.live = listed.filter((run, at) => run.status !== "completed" && listed.findIndex((one) => one.databaseId === run.databaseId) === at).map((run) => shapeOf(run, open, base));
  const held = new Map(file.runs.map((run) => [run.id, run]));
  const wanted = new Map(file.pending.map((run) => [run.id, run]));
  for (const run of listed) if (run.status === "completed") wanted.set(run.databaseId, shapeOf(run, open, base));
  const queue = [...wanted.values()].filter((run) => time(run) >= since && held.get(run.id)?.attempt !== run.attempt).sort(newestFirst);
  const left = queue.slice(JOB_READS), take = queue.slice(0, JOB_READS);
  for (let from = 0; from < take.length; from += AT_ONCE) {
    await Promise.all(take.slice(from, from + AT_ONCE).map(async ({ conclusion, ...run }) => {
      const view = await json(root, ["run", "view", String(run.id), "--repo", repo, "--json", "jobs"], closed);
      if (!Array.isArray(view?.jobs)) { left.push({ ...run, conclusion }); return; } // not kept: the next round tries again
      held.set(run.id, { ...run, result: resultOf(conclusion), parts: partsOf(view.jobs, FAILED.includes(conclusion)) });
    }));
  }
  const runs = trim(held.values(), base, since);
  let reads = 0;
  for (const part of runs.flatMap((run) => run.parts)) {
    if (part.result !== "red" || part.lines || !part.job || reads >= LOG_READS) continue;
    reads += 1;
    const got = await linesOf(String(part.job));
    if (got) Object.assign(part, { test: got.test, lines: got.lines.slice(0, LINES).map((line) => line.slice(0, LINE)) });
  }
  entry.main = main.filter((run) => run.status === "completed").map((run) => shapeOf(run, [], base)); // after the jobs, so Done names a system
  const oldest = runs.length ? time(runs.at(-1)) : 0;
  entry.failed = false;
  if (!fs.existsSync(dir)) return; // the checkout is gone
  writeJson(path.join(dir, FILE), { repository: repo, readAt: new Date(now()).toISOString(), runs, holes: file.holes.filter((hole) => Date.parse(hole.to) >= oldest), pending: left });
}

/** One round at a time for a checkout */
function readRuns(root, repo, options) {
  const key = keyOf(root);
  const entry = memory.get(key)?.repo === repo ? memory.get(key) : { repo, live: [], failed: false, reading: null };
  Object.assign(entry, { dir: options.dir, base: options.base });
  memory.set(key, entry);
  entry.reading ??= round(root, repo, options, entry).catch(() => { entry.failed = true; }).finally(() => { entry.reading = null; });
  return entry.reading;
}

const forgetMain = (root) => memory.delete(keyOf(root));

/** What is kept for a page: { repo (null: no github.com origin), readAt, failed, holes, runs, live } */
function keptRuns(root, dir, now, repo) {
  if (!repo) return { repo: null, readAt: null, failed: false, holes: [], runs: [], live: [] };
  const file = load(dir, repo), entry = memory.get(keyOf(root));
  return { repo, readAt: file.readAt, failed: Boolean(entry?.failed) || !file.readAt || now - Date.parse(file.readAt) > STALE_MS, holes: file.holes, runs: file.runs, live: entry?.live || [] };
}

/** { state: red | green | unread, system, since, runs, passed, capped, url }; undefined: nothing to say */
function mainOf(root, since) {
  const got = memory.get(keyOf(root));
  if (!got) return undefined;
  // the kept runs, and those of the last round that still wait for their jobs
  const kept = load(got.dir, got.repo).runs, byId = new Map([...(got.main || []), ...kept].map((run) => [run.id, run]));
  for (const run of got.main || []) if (byId.get(run.id).attempt !== run.attempt) byId.set(run.id, run);
  const runs = [...byId.values()].filter((run) => isMain(run, got.base)).map((run) => ({ workflowName: run.workflow, createdAt: run.createdAt, url: run.url, parts: run.parts || [],
    conclusion: run.conclusion || { green: "success", red: "failure" }[run.result] || "cancelled" }));
  if (got.failed) return { state: "unread" };
  if (!runs.length) return undefined;
  const own = `https://github.com/${got.repo}/`.toLowerCase();
  const link = (run) => (String(run.url || "").toLowerCase().startsWith(own) ? { url: run.url } : {});
  const flows = flowsOf(runs), red = redOf(flows);
  if (red) {
    const pass = red.findIndex((run) => !failed(run)), streak = pass < 0 ? red : red.slice(0, pass);
    const names = streak[0].parts.filter((part) => part.result === "red").map((part) => SYSTEMS[part.system]);
    const system = names.length && names.every((name) => name && name === names[0]) ? names[0] : undefined;
    return { state: "red", ...(system ? { system } : {}), since: streak.at(-1).createdAt, runs: streak.length,
      passed: red.filter((run) => !failed(run) && time(run) > since).length, capped: pass < 0 && runs.length >= LIMIT, ...link(streak[0]) };
  }
  // green again: the first pass after a workflow's last failure
  const again = flows.map((list) => list[list.findIndex(failed) - 1]).filter((run) => run && time(run) > since).sort(newestFirst)[0];
  return again && { state: "green", since: again.createdAt, ...link(again) };
}

module.exports = { readRuns, forgetMain, mainOf, keptRuns, laneName };
