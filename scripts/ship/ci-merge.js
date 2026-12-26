// GitHub merge gates: the base chooses the route, a fresh fetched head supplies the diff and audit, and the final
// check read is bound to the same head after fetching the base again. proof.js chooses the single reader; these CI
// readers are never called for local or train proof. No clone-local green evidence is read here.
const fs = require("node:fs");
const path = require("node:path");
const { git, gitWith } = require("./context");
const gitQuick = gitWith(5000); // the gates' 5 second limit (#677 P4): a read that cannot finish is an unread one
const gitFetch = gitWith(60000); // the head fetch is a network call
const { remoteBase } = require("../lib/branches");
const { withBase } = require("../lanes/base-worktree");
const { auditChanged } = require("./merge-gate");
const { lintFile, linesOnBase } = require("../checks/cheap-gates");
const { specCasesOf } = require("../lib/config-work");
const { ghJson } = require("../lib/gh");
const { readChecks, report, refusal, clean } = require("./pr-checks");
const { workflowCheck } = require("./ci-workflow");
const { get, switchLine } = require("../lib/switches");
const { LIGHT_EXCLUDED } = require("../story/cards");
const { matches } = require("../story/route");

const baseOf = (gate, pr) => pr.baseRefName || gate.config.branches.base;
const headMoved = () => new Error("PR head moved during the wait; run merge again");

/** A fetched PR ref lives only for this operation. An unread or different head never supplies evidence. */
function fetched(ctx, pr, run, git = require("./context").git, fetch = git) {
  const ref = `refs/trickster-ci/${process.pid}-${pr.number}`;
  try {
    fetch(ctx.root, "fetch", "--quiet", "origin", `+refs/pull/${pr.number}/head:${ref}`);
    if (git(ctx.root, "rev-parse", ref).toLowerCase() !== pr.headRefOid.toLowerCase()) throw headMoved();
    return run(ref);
  } finally { git(ctx.root, "update-ref", "-d", ref); }
}

/** The PR's changed files (both names of a rename): its fetched head against the merge-base with the fetched base, the fetch limited to 60 seconds, each local git call to 5. Throws when unread. */
function diffOf(ctx, gate, pr) {
  return fetched(ctx, pr, (ref) => {
    const fork = gitQuick(ctx.root, "merge-base", remoteBase(baseOf(gate, pr)), ref);
    return gitQuick(ctx.root, "diff", "--name-only", "--no-renames", "-z", fork, ref).split("\0").filter(Boolean);
  }, gitQuick, gitFetch);
}

/** #1307: the same list for a head this checkout already holds, offline */
const localDiffOf = (ctx, gate, pr) => gitQuick(ctx.root, "diff", "--name-only", "--no-renames", "-z", gitQuick(ctx.root, "merge-base", remoteBase(baseOf(gate, pr)), pr.headRefOid).trim(), pr.headRefOid).split("\0").filter(Boolean);

/**
 * Read the diff and certify the workflow. The legacy fallback reason still screens the GitHub train; for a single PR,
 * proof.prepare selects the reader after ready computes its profile. → { fallback, files, reason, line, skipped }
 */
function route(ctx, gate, pr) {
  if (pr.mergeable === "CONFLICTING") throw new Error(`PR #${pr.number} has merge conflicts with its base on GitHub: resolve them and run merge again`);
  let files = [], unread = false;
  try {
    files = diffOf(ctx, gate, pr);
  } catch (error) {
    if (error.message === headMoved().message) throw error;
    console.log("GitHub route: diff not read; using the local merge gate");
    unread = true;
  }
  workflowCheck(ctx, gate, pr, files);
  if (files.some((file) => /^trickster\.config\.json$/i.test(file))) pickNote(ctx, gate, pr);
  const edits = files.some((file) => /^\.github\//i.test(file) || /^trickster\.config\.json$/i.test(file));
  const guarded = [...LIGHT_EXCLUDED, ...(gate.config.runtime?.protected || [])].map((one) => one.toLowerCase());
  const risky = files.some((file) => guarded.some((one) => matches(one, file.toLowerCase())));
  const reason = unread ? "unread" : edits ? "files" : risky ? "risky" : "none";
  const off = get(ctx.root, "localGate").value === "off";
  return { fallback: unread || (edits && !off), files, reason, skipped: off && (edits || risky), line: switchLine(ctx.root, "localGate") };
}

/** A PR that edits the pick is judged by the base's list (A11): one note, never a refusal; an unreadable head config says nothing */
function pickNote(ctx, gate, pr) {
  try {
    const headConfig = fetched(ctx, pr, (ref) => JSON.parse(git(ctx.root, "show", `${ref}:trickster.config.json`)));
    const head = headConfig.prGate?.requiredChecks;
    const text = (list) => clean(list.join(", ")).slice(0, 200);
    if (Array.isArray(head) && text(head) !== text(gate.config.prGate.requiredChecks))
      console.log(`note: this PR changes prGate.requiredChecks from ${text(gate.config.prGate.requiredChecks)} to ${text(head)}; the base's list judged this merge`);
    for (const key of ["pin", "minVersion", "channel"]) { // which trickster version judges later PRs (#872)
      const [a, b] = [gate.config[key], headConfig[key] ?? (key === "channel" ? "stable" : undefined)].map((v) => clean(String(v ?? "none")).slice(0, 200));
      if (a !== b) console.log(`note: this PR changes ${key} from ${a} to ${b}; it changes which trickster version judges later PRs`);
    }
  } catch (error) { return error.message; } // an unreadable head config: no note, never a refusal
}

/**
 * #866: with merge.behindOk "clean" in the BASE's config (never the PR's) and the clone's switch on, a head behind its base that git shows
 * clean and disjoint (behind-ok.js) is accepted → the judged result, or null. A fork PR is never accepted. A moved head throws.
 * `said.why` gets the reason of a refusal (smoother-work.md value 9).
 * A final call (`after`) says so once and marks the PR for the merged fact (the watcher adds `behind: true`).
 */
function acceptBehind(ctx, gate, pr, { after = false, said = {} } = {}) {
  const BO = require("./behind-ok"), base = baseOf(gate, pr);
  if (!BO.enabled(ctx.root, gate.config) || pr.isCrossRepository !== false) return null;
  let got;
  try { got = fetched(ctx, pr, (ref) => BO.behindOk({ root: ctx.root, config: gate.config, state: ctx.state, repo: ctx.repo }, { base, head: ref })); } catch (error) {
    if (error.message === headMoved().message) throw error;
    return null;
  }
  if (!got.ok) { said.why = got.why; return null; }
  if (after) {
    console.log(`behind ${base} accepted: clean merge, ${got.files} PR files, base ${got.since.slice(0, 7)}`);
    try { require("../story/behind-marks").mark(ctx.state, pr.number); } catch (error) { throw new Error(`behind ${base} not accepted: the mark of this merge is not written (${String(error.message).slice(0, 120)}); nothing merged`); }
  }
  return got;
}

/** After the merge: the PR's merge commit goes into its mark (a green main run clears it only through that commit); unread = never cleared */
function recordMerge(ctx, repo, pr) {
  try {
    const Marks = require("../story/behind-marks");
    if (!Marks.marked(ctx.state, pr.number)) return;
    const sha = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", "mergeCommit"], { cwd: ctx.root })?.mergeCommit?.oid;
    if (sha) Marks.setSha(ctx.state, pr.number, sha);
  } catch (error) { console.log(`behind: merge commit of PR #${pr.number} not recorded (${String(error.message).split("\n")[0].slice(0, 100)}); its mark stays uncleared`); }
}

/** Unknown ancestry is behind, never permission to merge. The second call follows the wait, under the merge lock. */
function upToDate(ctx, gate, pr, { after = false } = {}) {
  const base = baseOf(gate, pr);
  const behind = after ? "base moved during the wait: merge it in, CI runs again" : `behind ${base}: merge it in, CI runs again`;
  if (after) {
    const current = ghJson(["pr", "view", String(pr.number), "--repo", ctx.repo, "--json", "headRefOid"], { cwd: ctx.root });
    if (current.headRefOid !== pr.headRefOid) throw headMoved();
  }
  try {
    git(ctx.root, "fetch", "--quiet", "origin", `refs/heads/${base}:${remoteBase(base)}`);
    fetched(ctx, pr, (ref) => git(ctx.root, "merge-base", "--is-ancestor", remoteBase(base), ref));
  } catch (error) {
    if (error.message === headMoved().message) throw error;
    const said = {};
    if (acceptBehind(ctx, gate, pr, { after, said })) return;
    throw new Error(said.why ? `${behind} (${clean(said.why).slice(0, 200)})` : behind); // the reason can hold a file name from the base
  }
}

/** The audit still judges the PR's tree against the base's baselines, with no lane execution or green reuse. */
async function auditHead(ctx, gate, pr, files) {
  const base = baseOf(gate, pr);
  await withBase(ctx, base, async (dir) => {
    const { blocked, notes } = await auditChanged(ctx, gate, { dir, base, files });
    if (blocked.length) throw new Error(["Merge gate: doctor --audit finds new problems in files this PR changes:", ...blocked.map((one) => `- ${one.text}`)].join("\n"));
    const oversize = files.filter((file) => fs.existsSync(path.join(dir, file)))
      .flatMap((file) => lintFile(file, fs.readFileSync(path.join(dir, file), "utf8"), { ...gate.config.lint, specCases: specCasesOf(gate.config.work) }, linesOnBase(ctx.root, base, file)));
    if (oversize.length) throw new Error(["Merge gate: lint finds problems in files this PR changes:", ...oversize].join("\n"));
    if (notes.length) console.log(`Audit note (not blocking): ${notes.join(", ")}`);
  }, { commit: pr.headRefOid, config: gate.config, prefix: "trickster-ci-", label: "CI audit" });
}

/** The last decision, after the base/head re-check. A new head, unread checks or an unknown required entry refuses. */
function finalChecks(ctx, gate, repo, pr, { fallback = false, carry = [] } = {}) {
  const { result, required, list, why } = decideChecks(ctx, gate, repo, pr, { fallback, carry });
  report(result, required, { repo, list });
  if (why) throw new Error(why);
  return result;
}

/**
 * The merge's own decision, printing nothing (finalChecks reports it; the review gate's `greenAt` reads it, #715): the PR's head
 * is read before and after the checks and must be `pr.headRefOid` → { result, required, list, why: refusal or null }; a moved
 * head, a conflict or a failed gh read throws (a moved head or conflict: `.held`). carry: required names whose pending state counts as green (a version
 * commit carrying its parent's green, #953; empty for the review gate and the train). timeout: ms, or a function giving it, for each gh call
 */
function decideChecks(ctx, gate, repo, pr, { fallback = false, timeout, carry = [] } = {}) {
  const bound = () => { const ms = typeof timeout === "function" ? timeout() : timeout; return ms ? { timeout: ms } : {}; };
  const checkHead = () => {
    const current = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", "headRefOid,mergeable"], { cwd: ctx.root, ...bound() });
    if (current.headRefOid !== pr.headRefOid) throw Object.assign(headMoved(), { held: true });
    if (current.mergeable === "CONFLICTING") throw Object.assign(new Error(`PR #${pr.number} has merge conflicts with its base on GitHub`), { held: true });
  };
  checkHead();
  const result = readChecks(ctx, repo, pr.number, bound());
  checkHead();
  const required = requiredFor(gate, result, fallback);
  const list = gate.config.prGate.requiredChecks;
  const kinds = { anyRed: true, repo, list, ...(fallback ? {} : { github: repo }) };
  // a carried head: a red or cancelled check of any name is named first (the pending state of a carried name is no news)
  return { result, required, list, why: (carry.length && refusal(result, [], kinds)) || refusal(result, required, { ...kinds, parentGreen: carry }) };
}

// Fallback is certified locally: absent required runs are not demanded, existing pending/red entries still refuse.
const requiredFor = (gate, result, fallback) => gate.config.prGate.requiredChecks
  .filter((name) => !fallback || result.checks?.some((one) => one.name === name));

module.exports = { recordMerge, acceptBehind, route, diffOf, localDiffOf, upToDate, auditHead, finalChecks, decideChecks, requiredFor };
