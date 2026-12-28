// #866, #1483: a PR head behind its base merges as it is when
// git shows the merge is clean and main's changes and the PR's share no path, mode or blob. Read from git alone, 8 s in all, and any
// failure is "not ok" (fails closed). Tests: test/unit/behind-ok.test.js, test/ship/behind-ok-merge.test.js.
const path = require("node:path");
const { gitWith } = require("./context");
const { remoteBase } = require("../lib/branches");
const { riskyHit } = require("../story/route");
const Facts = require("../story/facts");
const Marks = require("../story/behind-marks");

const BOUND_MS = 8000;
const STREAK = 3; // behind merges in a row with no green main run since: the next one waits
const VERSION_FILES = ["package.json", ".claude-plugin/plugin.json"]; // the dev Version commit bumps them on every merge
const FORCED = [/^\.github\//i, /^trickster\.config\.json$/i]; // the CI workflow and the config: a merge-in, as before

/** The last green push run on `base`, as { at, headSha }, or null (unread and red count as not green): lastFinished of ci-result.js */
function lastGreen(ctx, base) {
  const { lastFinished } = require("./ci-result");
  const got = ctx.repo ? lastFinished(ctx, ctx.repo, require("../lib/config-ci").NAMES[0], { branch: base, event: "push", raw: true }) : null;
  return got?.result === "green" ? { at: got.at, headSha: got.headSha } : null;
}

/** → { ok: true, files, since } or { ok: false, why }; never throws. read: the reader of the last green main run (tests stub it) */
function behindOk(ctx, { base, head }, { read = lastGreen } = {}) {
  const end = Date.now() + BOUND_MS;
  const git = gitWith(() => Math.max(1, end - Date.now()));
  try {
    const { root, config = {} } = ctx;
    git(root, "fetch", "--quiet", "origin", `refs/heads/${base}:${remoteBase(base)}`);
    const since = git(root, "rev-parse", "--verify", `${remoteBase(base)}^{commit}`);
    const tip = git(root, "rev-parse", "--verify", `${head}^{commit}`);
    const fork = git(root, "merge-base", since, tip);
    const names = (...args) => git(root, "diff-tree", "-r", "--no-renames", "--name-only", "-z", ...args).split("\0").filter(Boolean);
    let tree;
    try { tree = git(root, "merge-tree", "--write-tree", "--name-only", "--no-messages", since, tip).split("\n")[0]; } catch (error) {
      const clash = error.status === 1 ? String(error.stdout).split("\n").slice(1).filter(Boolean) : null;
      return { ok: false, why: clash ? `merging ${base} into the head conflicts in ${clash.slice(0, 3).join(", ")}` : `merge-tree failed: ${String(error.message).split("\n")[0]}` };
    }
    if (!/^[0-9a-f]{40,64}$/.test(tree)) return { ok: false, why: "merge-tree gave no result tree" };
    const mine = names(fork, tip);
    const same = new Set(mine.map((file) => file.toLowerCase())); // a Windows checkout folds case
    const shared = names(tip, tree).filter((file) => same.has(file.toLowerCase()) && !VERSION_FILES.includes(file));
    if (shared.length) return { ok: false, why: `${base} also changes ${shared.slice(0, 3).join(", ")}` };
    const theirs = names(fork, since);
    const strict = riskyHit(theirs, config, root) ?? theirs.find((file) => FORCED.some((one) => one.test(file)));
    if (strict) return { ok: false, why: `${base} changed ${strict}, a file that forces the merge-in` };
    // the streak: PRs this clone accepted behind (its marks, written at the merge) and the merged facts of the watcher, one per PR number
    const marks = Marks.all(ctx.state || root);
    if (!marks) return { ok: false, why: "behind-prs.json (the marks of behind merges) is not read: wait for a green run on " + base };
    const seen = new Map(Object.entries(marks).map(([pr, mark]) => [String(pr), String(mark?.sha || "")])); // PR number -> its merge commit ("" before it exists)
    for (const fact of Facts.readFacts(path.join(ctx.state || root, "facts.jsonl")).facts) {
      const key = String(fact.data?.pr ?? fact.story);
      if (fact.kind === "merged" && fact.data?.behind === true) seen.set(key, seen.get(key) || String(fact.data.sha || ""));
    }
    if (seen.size >= STREAK) {
      // a green run clears a PR only when its merge commit is an ancestor of the run's head (no time comparison; no sha or no run: not cleared)
      const green = read(ctx, base);
      // one git call for all of them (#1487): one per PR grew with every behind merge until it ate the time limit; a call that fails throws: "not read"
      const held = new Set(/^[0-9a-f]{40,64}$/i.test(green?.headSha || "") ? git(root, "rev-list", green.headSha).split("\n") : []);
      const cleared = (sha) => held.has(sha.toLowerCase());
      if ([...seen.values()].filter((sha) => !cleared(sha)).length >= STREAK) return { ok: false, why: `${STREAK} behind merges in a row and no green run on ${base} since: wait for one` };
    }
    return { ok: true, files: mine.length, since, behind: fork !== since, versionTouched: theirs.some((file) => VERSION_FILES.includes(file)) }; // dev: main's own Version bump clashes with ours
  } catch (error) { return { ok: false, why: `not read: ${String(error.message).split("\n")[0].slice(0, 160)}` }; }
}

/** #1232: a merge puts the base into a story's branch of this clone only; the story's link decides, never its title */
function ownerMerges(ctx, config, pr, base, why) {
  const items = require("../story/store").openStore(ctx.root, { config }).read().items;
  if (items.some((one) => one.link?.pr === pr.number || one.link?.branch === pr.headRefName)) return;
  throw new Error(`behind ${base}: the branch's owner merges the base in${why ? ` (${require("./pr-checks").clean(why).slice(0, 200)})` : ""}`);
}

module.exports = { ownerMerges, behindOk, STREAK };
