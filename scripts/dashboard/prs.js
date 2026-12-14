// The GitHub PR read (docs/specs/dashboard-colour-pass.md, "GitHub PR read"): the open PRs' CI state through the async gh
// helper, read at start and every 60 s while a stream is open, never per render; cached as [{ number, ci }]. gh missing,
// an error, a timeout or an origin off github.com: null (CI unknown; Board dots fall back to the local check).
const { ghAsync } = require("../lib/gh");
const { git, repoOf } = require("../ship/context");
const { kindOf } = require("../lib/config-ci");

const GITHUB = /^(?:https?:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com(?::\d+)?\/)/i;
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

/**
 * The cached read; `list()` is [{ number, ci }] or null (unknown). `start()` reads once; `open()` (the first stream)
 * reads at once when the last read is over `everyMs` old and repeats every `everyMs`; `idle()` (the last stream gone) stops.
 */
function createPrs({ root, everyMs = 60000, now = Date.now }) {
  let prs = null, reading = null, readAt = null, timer = null;
  async function refresh() {
    if (reading) return reading;
    readAt = now();
    reading = (async () => {
      const repo = githubRepo(root, { fresh: true });
      if (!repo) { prs = null; return; }
      let list; // the main checkout's list; unread: undefined, so every red shows red
      try { list = require("../lib/config").loadConfig(root)?.prGate.requiredChecks; } catch { list = undefined; }
      const out = await ghAsync(["pr", "list", "--repo", repo, "--state", "open", "--json", "number,headRefName,isDraft,statusCheckRollup"], { cwd: root, timeout: 10000 });
      let answer = null;
      try { answer = out === null ? null : JSON.parse(out); } catch { /* Not gh's JSON: unknown. */ }
      const next = Array.isArray(answer) ? answer.map((pr) => ({ number: pr.number, ci: ciOf(pr.statusCheckRollup, { list, repo }),
        ...(pr.isDraft ? { draft: true, branch: pr.headRefName } : {}) })) : null;
      if (JSON.stringify(next) !== JSON.stringify(prs)) prs = next; // the same list object means nothing changed: nothing is drawn again
    })().finally(() => { reading = null; });
    return reading;
  }
  const idle = () => { clearInterval(timer); timer = null; };
  return {
    list: () => prs,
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

module.exports = { createPrs, ciOf, githubRepo };
