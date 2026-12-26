// The builder's bounded GitHub wait. PR heads bracket every checks read; each run is verified at the pushed SHA.
const { gh, ghJson } = require("../lib/gh");
const { readChecks, runHead, isRun } = require("../ship/pr-checks");
const { judge, latest, clip, AGAIN } = require("./check-github-rules");

function times() {
  let given; try { given = JSON.parse(process.env.TRICKSTER_CHECK_GITHUB_TIMES); } catch { given = {}; }
  return Object.fromEntries(Object.entries({ wait: 540, start: 120, poll: 15 }).map(([name, value]) =>
    [name, Number.isFinite(given?.[name]) && given[name] > 0 ? Math.min(value, given[name]) * 1000 : value * 1000]));
}

/** Show the log as data; test names are read from all lines before clipping. `names`: each failed job's test files, else its name. */
function failed(ctx, repo, entries, required, timeout) {
  const logs = new Map(), red = [], names = [];
  for (const one of entries.filter((entry) => entry.bucket === "fail" || (entry.bucket === "skipping" && required.includes(entry.name)))) {
    console.error(`Failed job: ${clip(one.name, 1)} ${clip(one.link, 1)}`);
    const [, id, job] = /\/runs\/(\d+)(?:\/job\/(\d+))?/.exec(one.link) || [];
    const key = `${id}/${job || ""}`;
    const files = logs.get(key) || new Set();
    if (id && !logs.has(key)) try {
      logs.set(key, files);
      const log = gh(["run", "view", id, "--repo", repo, ...(job ? ["--job", job] : []), "--log-failed"], { cwd: ctx.root, timeout: timeout() });
      const clean = clip(require("../checks/secrets").scrub(log), Infinity); // test names are stored: no token stays in them
      let file;
      for (const line of clean.split("\n")) {
        const location = /test at (.+?\.test\.[cm]?js)(?::\d+){0,2}(?:\s|$)/.exec(line);
        if (location) files.add(file = location[1].replace(/\\/g, "/"));
        const name = /(?:not ok \d+ -|✖)\s+(.+)/.exec(line)?.[1]?.replace(/\s+\([\d.]+m?s\)$/, "");
        if (!name || name === "failing tests:") continue;
        const prior = red.find((row) => row.test === name && (!row.file || row.file === file));
        if (prior) { if (file) prior.file = file; continue; }
        red.push({ lane: clip(one.name, 1), test: name, ...(file ? { file } : {}) });
        console.error(`Failing test: ${name}`);
      }
      console.error(clip(clean));
    } catch (error) { console.error(`Log not read: ${clip(error.message, 1)}`); }
    names.push(...(files.size ? files : [clip(one.name, 1)]));
  }
  return { red, names: [...new Set(names)] };
}

async function wait(ctx, { repo, pr, sha, required }) {
  const limit = times(), start = Date.now(), deadline = start + limit.wait;
  // The shortened polling clock is a test seam; starting the fake gh still needs a real process timeout on Windows.
  const shortened = Boolean(process.env.TRICKSTER_CHECK_GITHUB_TIMES);
  const expired = () => !shortened && Date.now() >= deadline;
  const timeout = () => {
    if (expired()) throw new Error("GitHub check not finished within 9 minutes");
    return shortened ? 120000 : Math.max(1, Math.min(15000, deadline - Date.now()));
  };
  const view = (fields) => ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", fields], { cwd: ctx.root, timeout: timeout() });
  const head = () => ghJson(["pr", "list", "--repo", repo, "--state", "open", "--head", pr.headRefName,
    "--json", "number,headRefOid,isCrossRepository", "--limit", "100"], { cwd: ctx.root, timeout: timeout() })
    .find((one) => one.number === pr.number && !one.isCrossRepository)?.headRefOid;
  const done = (code, state, message) => { if (message) console.error(clip(`${message}${code === 3 ? `; ${AGAIN}` : ""}`)); return { code, state }; };
  for (;;) {
    try {
      const headBefore = head();
      let mergeable = view("mergeable").mergeable;
      if (mergeable === "UNKNOWN") mergeable = view("mergeable").mergeable;
      if (mergeable === "CONFLICTING") return done(1, "conflict", "Conflict with the base: resolve, commit, run again");
      const result = readChecks(ctx, repo, pr.number, { timeout: timeout(), diagnostic: true });
      let checks = result.error ? null : latest(result.checks, repo);
      const headAfter = head();
      const readVerdict = judge({ sha, repo, required, checks, headBefore, headAfter });
      if (["unread", "moved", "cancelled"].includes(readVerdict.state)) return done(3, readVerdict.state, result.error || `GitHub check ${readVerdict.state}`);
      if (readVerdict.state === "red") return { ...readVerdict, ...failed(ctx, repo, checks, required, timeout) };
      if (checks) {
        const heads = new Map(), current = [];
        // Once the required jobs pass, unrelated jobs cannot hold up their proof.
        const candidates = readVerdict.code === 0 ? checks.filter((one) => required.includes(one.name)) : checks;
        for (const one of candidates) {
          const id = /\/runs\/(\d+)/.exec(one.link)?.[1];
          if (!heads.has(id)) heads.set(id, runHead(ctx, repo, one.link, { timeout: timeout() }));
          const head = heads.get(id);
          if (!head && required.includes(one.name)) return done(3, "unread", "Run is unread");
          if (head === sha.toLowerCase()) current.push(one);
          // Old pending jobs cannot stand in for a run starting at the pushed commit.
          else if (required.includes(one.name) && (one.bucket !== "pending" || one.cancelled)) return done(3, "unread", "Run belongs to another commit");
        }
        checks = current;
      }
      const verdict = judge({ sha, repo, required, checks, headBefore, headAfter });
      // Check the head again after the run metadata as well as after the check list.
      if (verdict.code === 0 && head() !== sha) return done(3, "moved", "PR head moved");
      if (verdict.code === 0 && mergeable === "MERGEABLE" && !expired()) return verdict;
      const began = checks?.some((one) => isRun(one, repo));
      if (!began && Date.now() - start >= limit.start) return done(1, "missing", `no run started: ${result.note || "Actions may be disabled, or a run waits for approval"}`);
      if (Date.now() >= deadline) return done(3, "pending", "GitHub check not finished within 9 minutes");
      await new Promise((resolve) => setTimeout(resolve, Math.min(limit.poll, Math.max(1, deadline - Date.now()))));
    } catch (error) { return done(3, expired() ? "pending" : "unread", expired() ? "GitHub check not finished within 9 minutes" : `GitHub not reachable: ${error.message}`); }
  }
}

module.exports = { wait };
