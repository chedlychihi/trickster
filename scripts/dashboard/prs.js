// The GitHub PR read (docs/specs/dashboard-colour-pass.md, "GitHub PR read"): the open PRs' CI state through the async gh
// helper, read at start and every 60 s while a stream is open, never per render; cached as [{ number, ci }]. gh missing,
// an error, a timeout or an origin off github.com: null (every PR dot `unknown`). Tests: test/dashboard-colour-pass.test.js.
const { ghAsync } = require("../lib/gh");
const { git, repoOf } = require("../ship/context");

const GITHUB = /^(?:https?:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com(?::\d+)?\/)/i;
/** owner/repo when origin names github.com, else null */
function githubRepo(root) {
  try {
    const origin = git(root, "config", "--get", "remote.origin.url");
    return GITHUB.test(origin) ? repoOf(origin) : null;
  } catch { return null; }
}

// needs-you.js's `ok` rule; a check without a final state (a queued or running run, a pending status) is pending
const ok = (check) => ["SUCCESS", "NEUTRAL", "SKIPPED"].includes(String(check.conclusion || check.state).toUpperCase());
const pending = (check) => (check.status ? String(check.status).toUpperCase() !== "COMPLETED" : ["PENDING", "EXPECTED"].includes(String(check.state).toUpperCase()));
/** One PR's CI state from its statusCheckRollup: failure | pending | success | none */
function ciOf(rollup) {
  if (!Array.isArray(rollup) || !rollup.length) return "none";
  if (rollup.some((check) => !pending(check) && !ok(check))) return "failure";
  return rollup.some(pending) ? "pending" : "success";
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
      if (!githubRepo(root)) { prs = null; return; }
      const out = await ghAsync(["pr", "list", "--state", "open", "--json", "number,statusCheckRollup"], { cwd: root, timeout: 10000 });
      let answer = null;
      try { answer = out === null ? null : JSON.parse(out); } catch { /* Not gh's JSON: unknown. */ }
      prs = Array.isArray(answer) ? answer.map((pr) => ({ number: pr.number, ci: ciOf(pr.statusCheckRollup) })) : null;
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
