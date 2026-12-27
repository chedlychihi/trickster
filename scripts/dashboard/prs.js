// Read open PRs at start and while a stream is open; unchanged replies keep the same list.
const { ghAsync } = require("../lib/gh");
const { git, repoOf } = require("../ship/context");
const { kindOf } = require("../lib/config-ci");
const { readRuns, forgetMain } = require("./github-runs");
const { stateDir } = require("../lib/main-checkout");

const GITHUB = /^(?:https?:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com(?::\d+)?\/)/i;
const SHOWN = 20, KEPT = 12, LINE = 500;
const FAILED = /^\s*(?:✖|not ok \d+)/;
const COLOUR = /(?:\x1b|\^\[)\[[0-9;]*m/g; // gh prints an escape it does not let through as "^["

/** The first failing test with its indented lines, else the last 20: { test, lines, passed?, failed? }. `github`: a log of `gh run view` */
function linesOf(text, { github = false } = {}) {
  const all = String(text || "").split(/\r?\n/).map((line) => (github ? line.replace(/^[^\t]*\t[^\t]*\t\uFEFF?\S+Z ?/, "") : line).replace(COLOUR, ""));
  const count = (word) => { const found = all.map((line) => new RegExp(`^(?:#|ℹ) ${word} (\\d+)`).exec(line)).filter(Boolean).pop(); return found ? Number(found[1]) : undefined; };
  const at = all.findIndex((line) => FAILED.test(line));
  let lines = all.filter((line) => line.trim()).slice(-SHOWN);
  if (at >= 0) {
    const rest = all.slice(at + 1), end = rest.findIndex((line) => !/^\s/.test(line));
    lines = [all[at], ...(end < 0 ? rest : rest.slice(0, end)).filter((line) => line.trim() && !/^\s*(?:---|\.\.\.)\s*$/.test(line)).slice(0, KEPT)];
  }
  return { test: at >= 0, lines: lines.map((line) => line.slice(0, LINE)), passed: count("pass"), failed: count("fail") };
}

const repos = new Map();
/** owner/repo when origin names github.com, else null. A draw takes the first read; only the PR poll reads again (`fresh`) */
function githubRepo(root, { fresh = false } = {}) {
  if (fresh || !repos.has(root)) {
    let repo = null;
    try {
      const origin = git(root, "config", "--get", "remote.origin.url");
      repo = GITHUB.test(origin) ? repoOf(origin) : null;
    } catch { repo = null; } // no origin
    repos.set(root, repo);
  }
  return repos.get(root);
}

// needs-you.js's `ok` rule; a check without a final state (a queued or running run, a pending status) is pending
const ok = (check) => ["SUCCESS", "NEUTRAL", "SKIPPED"].includes(String(check.conclusion || check.state).toUpperCase());
const pending = (check) => (check.status ? String(check.status).toUpperCase() !== "COMPLETED" : ["PENDING", "EXPECTED"].includes(String(check.state).toUpperCase()));
/** a rollup entry as kindOf reads it; a commit status has no workflowName, so it is never non-required */
const nonRequired = (check, { list, repo } = {}) => kindOf({ name: check.name, workflow: check.workflowName, link: check.detailsUrl }, list, repo) === "non-required";
/** One PR's CI state from its statusCheckRollup: failure | pending | success | none. opts { list, repo } (the checkout's
 * full requiredChecks and "<owner>/<repo>"): a non-required generated run counts as nothing (a display, never the gate) */
function ciOf(rollup, opts) {
  if (!Array.isArray(rollup) || !rollup.length) return "none";
  const checks = rollup.filter((check) => !nonRequired(check, opts));
  if (checks.some((check) => !pending(check) && !ok(check))) return "failure";
  return checks.some(pending) ? "pending" : "success";
}

const GITHUB_PAGE = "https://github.com/";
const linkOf = (url) => (String(url || "").startsWith(GITHUB_PAGE) ? String(url) : undefined);
const timeOf = (text) => (Date.parse(text) > 0 ? Date.parse(text) : null); // gh gives year 1 for "not yet"
const partState = (check) => (pending(check) ? (["IN_PROGRESS", "PENDING"].includes(String(check.status || check.state).toUpperCase()) ? "running" : "waiting")
  : !ok(check) ? "red" : String(check.conclusion).toUpperCase() === "SKIPPED" ? "skipped" : "green");

/** One open PR's checks for the Checks section, red, running or all passed (null: it has none): { pr, branch, state, parts, failed, startedAt, endedAt, url } and `job`, the failed Actions job */
function checkRowOf(pr, opts) {
  const checks = (Array.isArray(pr.statusCheckRollup) ? pr.statusCheckRollup : []).filter((check) => !nonRequired(check, opts));
  const parts = checks.map((check) => {
    const from = timeOf(check.startedAt), to = timeOf(check.completedAt);
    return { name: String(check.name || check.context || "check"), state: partState(check), ...(from && to ? { seconds: Math.round((to - from) / 1000) } : {}),
      ...(from ? { startedAt: check.startedAt } : {}), url: linkOf(check.detailsUrl || check.targetUrl) };
  });
  if (!parts.length) return null;
  const state = parts.some((part) => part.state === "red") ? "red" : parts.some((part) => ["running", "waiting"].includes(part.state)) ? "running" : "green";
  // the part whose log helps: a required check is often only the verdict over the others, so another red part goes first
  const red = parts.filter((part) => part.state === "red"), failed = red.find((part) => !opts.list?.includes(part.name)) || red[0];
  const times = (key) => checks.map((check) => timeOf(check[key])).filter(Boolean);
  const started = times("startedAt"), ended = times("completedAt");
  const job = failed?.url && new RegExp(`^${GITHUB_PAGE}${opts.repo}/actions/runs/\\d+/job/(\\d+)`, "i").exec(failed.url)?.[1];
  return { pr: pr.number, branch: pr.headRefName, state, parts, failed: failed?.name, url: failed?.url || parts.find((part) => part.url)?.url,
    startedAt: started.length ? new Date(Math.min(...started)).toISOString() : undefined, endedAt: state !== "running" && ended.length ? new Date(Math.max(...ended)).toISOString() : undefined, job: job || undefined };
}

/**
 * The cached read; `list()` is [{ number, ci, files? }] or null (unknown); `checks()` is { readAt, failed, rows } of the
 * open pull requests' checks, the failed lines read once a red job (absent: no GitHub; `failed`: the rows are older). `start()` reads once; `open()` (the first stream)
 * reads at once when the last read is over `everyMs` old and repeats every `everyMs`; `idle()` (the last stream gone) stops.
 */
function createPrs({ root, everyMs = 60000, now = Date.now }) {
  let prs = null, reading = null, readAt = null, timer = null, board, knowsEscapes = true, closed = false;
  const logs = new Map(); // "<pr> <job>" -> the failed lines; a read that failed is asked again at the next poll
  const unread = new Set(); // the reads that failed: shown as such until one succeeds
  // one read a red job, shared with the kept runs; a failed one is forgotten and asked again
  // shortcut: an entry stays for the server's life, one per red job
  const jobs = new Map();

  async function logOf(repo, job) {
    const read = (more) => (closed ? null : ghAsync(["run", "view", "--job", job, "--log-failed", "--repo", repo, ...more], { cwd: root, timeout: 30000, maxBuffer: 1 << 24 }));
    let out = knowsEscapes ? await read(["--allow-escape-sequences"]) : null;
    if (out === null) { out = await read([]); if (out !== null) knowsEscapes = false; } // this gh does not know the flag
    return out === null ? null : linesOf(out, { github: true });
  }

  function jobLines(repo, job) {
    if (!jobs.has(job)) jobs.set(job, logOf(repo, job).then((lines) => { if (!lines) jobs.delete(job); return lines; }));
    return jobs.get(job);
  }

  /** The new rows, or the kept object when nothing but the read's time changed: a new object means "draw again" */
  function publish(rows) {
    const next = { readAt: new Date(now()).toISOString(), failed: false, rows };
    if (board && !board.failed && JSON.stringify(board.rows) === JSON.stringify(rows)) board.readAt = next.readAt;
    else board = next;
  }

  async function readChecks(repo, rows) {
    const keyOfRow = (row) => `${row.pr} ${row.job}`;
    const withLines = () => rows.map(({ job, ...row }) => {
      const key = keyOfRow({ ...row, job });
      return job && (logs.has(key) || unread.has(key)) ? { ...row, lines: logs.get(key) ?? null } : row;
    });
    for (const key of [...logs.keys(), ...unread]) if (!rows.some((row) => keyOfRow(row) === key)) { logs.delete(key); unread.delete(key); }
    publish(withLines());
    for (const row of rows.filter((one) => one.job && !logs.has(keyOfRow(one)))) {
      const lines = await jobLines(repo, row.job);
      if (lines) { logs.set(keyOfRow(row), lines); unread.delete(keyOfRow(row)); } else unread.add(keyOfRow(row));
      publish(withLines());
    }
  }

  async function refresh() {
    if (reading) return reading;
    readAt = now();
    reading = (async () => {
      const repo = githubRepo(root, { fresh: true });
      if (!repo) { prs = null; board = undefined; forgetMain(root); return; }
      let config; // the main checkout's; unread: no required list, so every red shows red
      try { config = require("../lib/config").loadConfig(root); } catch { config = undefined; }
      const list = config?.prGate.requiredChecks;
      const asked = ghAsync(["pr", "list", "--repo", repo, "--state", "open", "--json", "number,headRefName,headRefOid,isDraft,statusCheckRollup,files"], { cwd: root, timeout: 10000, maxBuffer: 1 << 24 })
        .then((out) => { try { return out === null ? null : JSON.parse(out); } catch { return null; } }); // not gh's JSON: unknown
      const dir = config?.branches.base ? stateDir(root, { config }) : null;
      // the finished runs of all branches, for the Checks page and the Done section's words for main
      const runs = dir ? readRuns(root, repo, { base: config.branches.base, dir, prs: asked, linesOf: (job) => jobLines(repo, job), retentionDays: config.state?.retentionDays ?? 30, now, closed: () => closed }) : null;
      const answer = await asked;
      const next = Array.isArray(answer) ? answer.map((pr) => ({ number: pr.number, ci: ciOf(pr.statusCheckRollup, { list, repo }),
        ...(pr.isDraft ? { draft: true, branch: pr.headRefName } : {}), ...(Array.isArray(pr.files) ? { files: pr.files.map((file) => file.path) } : {}) })) : null;
      if (JSON.stringify(next) !== JSON.stringify(prs)) prs = next; // the same list object means nothing changed: nothing is drawn again
      if (next) await readChecks(repo, answer.map((pr) => checkRowOf(pr, { list, repo })).filter(Boolean));
      else if (!board?.failed) board = { readAt: board?.readAt ?? null, rows: board?.rows ?? [], failed: true };
      await runs;
    })().finally(() => { reading = null; });
    return reading;
  }
  const idle = () => { clearInterval(timer); timer = null; };
  // a closed server's running round starts no further gh
  const close = () => { closed = true; idle(); forgetMain(root); };
  return {
    close,
    list: () => prs,
    checks: () => board,
    refresh,
    start: refresh,
    open() {
      if (timer) return;
      if (readAt === null || now() - readAt > everyMs) refresh();
      timer = setInterval(refresh, everyMs);
      timer.unref();
    },
    idle,
  };
}

module.exports = { createPrs, ciOf, githubRepo, linesOf };
