// The builder's bounded GitHub wait. PR heads bracket every checks read; each run is verified at the pushed SHA.
const { gh, ghJson } = require("../lib/gh");
const { readChecks, runHead, isRun } = require("../ship/pr-checks");
const { judge, latest, clip } = require("./check-github-rules");

function times() {
  let given; try { given = JSON.parse(process.env.TRICKSTER_CHECK_GITHUB_TIMES); } catch { given = {}; }
  return Object.fromEntries(Object.entries({ wait: 540, start: 120, poll: 15 }).map(([name, value]) =>
    [name, Number.isFinite(given?.[name]) && given[name] > 0 ? Math.min(value, given[name]) * 1000 : value * 1000]));
}

/** Show the log as data; test names are extracted from all lines before clipping the displayed output. */
function failed(ctx, repo, entries, timeout) {
  const runs = new Set();
  for (const one of entries.filter((entry) => ["fail", "skipping"].includes(entry.bucket))) {
    console.error(`Failed job: ${clip(one.name, 1)} ${clip(one.link, 1)}`);
    const id = /\/runs\/(\d+)/.exec(one.link)?.[1];
    if (!id || runs.has(id)) continue;
    runs.add(id);
    try {
      const log = gh(["run", "view", id, "--repo", repo, "--log-failed"], { cwd: ctx.root, timeout: timeout() });
      const clean = clip(log, Infinity);
      const names = clean.split("\n").map((line) => /(?:not ok \d+ -|✖)\s+(.+)/.exec(line)?.[1]).filter(Boolean);
      for (const name of new Set(names)) console.error(`Failing test: ${name}`);
      console.error(clip(log));
    } catch (error) { console.error(`Log not read: ${clip(error.message, 1)}`); }
  }
}

async function wait(ctx, { repo, pr, sha, required }) {
  const limit = times(), start = Date.now(), deadline = start + limit.wait;
  // The shortened polling clock is a test seam; starting the fake gh still needs a real process timeout on Windows.
  const shortened = Boolean(process.env.TRICKSTER_CHECK_GITHUB_TIMES);
  const timeout = () => shortened ? 120000 : Math.max(1, Math.min(15000, deadline - Date.now()));
  const view = (fields) => ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", fields], { cwd: ctx.root, timeout: timeout() });
  const head = () => ghJson(["pr", "list", "--repo", repo, "--state", "open", "--head", pr.headRefName,
    "--json", "number,headRefOid,isCrossRepository", "--limit", "100"], { cwd: ctx.root, timeout: timeout() })
    .find((one) => one.number === pr.number && !one.isCrossRepository)?.headRefOid;
  const done = (code, state, message) => { if (message) console.error(clip(`${message}${code === 3 ? "; run the same command again" : ""}`)); return { code, state }; };
  for (;;) {
    try {
      const headBefore = head();
      let mergeable = view("mergeable").mergeable;
      if (mergeable === "UNKNOWN") mergeable = view("mergeable").mergeable;
      if (mergeable === "CONFLICTING") return done(1, "conflict", "Conflict with the base: resolve, commit, run again");
      const result = readChecks(ctx, repo, pr.number, { timeout: timeout(), diagnostic: true });
      const checks = result.error ? null : latest(result.checks, repo);
      const headAfter = head();
      const verdict = judge({ sha, repo, required, checks, headBefore, headAfter });
      if (["unread", "moved", "cancelled"].includes(verdict.state)) return done(3, verdict.state, result.error || `GitHub check ${verdict.state}`);
      if (verdict.state === "red") { failed(ctx, repo, checks, timeout); return verdict; }
      if (verdict.code === 0) {
        const heads = new Map();
        for (const one of checks.filter((entry) => required.includes(entry.name))) {
          const id = /\/runs\/(\d+)/.exec(one.link)?.[1];
          if (!heads.has(id)) heads.set(id, runHead(ctx, repo, one.link, { timeout: timeout() }));
          if (heads.get(id) !== sha.toLowerCase()) return done(3, "unread", "Run is unread or belongs to another commit");
        }
      }
      // Check the head again after the run metadata as well as after the check list.
      if (verdict.code === 0 && head() !== sha) return done(3, "moved", "PR head moved");
      if (verdict.code === 0 && mergeable === "MERGEABLE") return verdict;
      const began = checks?.some((one) => isRun(one, repo));
      if (!began && Date.now() - start >= limit.start) return done(1, "missing", `no run started: ${result.note || "Actions may be disabled, or a run waits for approval"}`);
      if (Date.now() >= deadline) return done(3, "pending", "GitHub check not finished within 9 minutes");
      await new Promise((resolve) => setTimeout(resolve, Math.min(limit.poll, Math.max(1, deadline - Date.now()))));
    } catch (error) { return done(3, "unread", `GitHub not reachable: ${error.message}`); }
  }
}

module.exports = { wait };
