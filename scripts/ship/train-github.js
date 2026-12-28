// The merge train on the GitHub CI route (story #702): the group's tip is built without a
// checkout, pushed to its own branch `trickster-train/<pid>-<8 hex>` and opened as a draft train PR; the one `trickster-ci`
// run on that tip decides; a green train PR is merged once (one Version commit, one tag, one `merged` fact per member), a red
// one is split in halves. The branch, PR and state file are touched only after the ownership proof (train-github-own.js).
// Tests: test/merge/github-merge-train.test.js, -refusals, -frame.
const crypto = require("node:crypto");
const { git } = require("./context");
const { gh, ghJson } = require("../lib/gh");
const { remoteBase, isProtected } = require("../lib/branches");
const CI = require("./ci-merge");
const { waitChecks, runHead, clean } = require("./pr-checks");
const { nextVersion, versionOn } = require("./dev-release");
const { VERSION_FILES } = require("./merge-gate");
const { released, PR_FIELDS } = require("./merge");
const T = require("./train");
const Own = require("./train-github-own");
const { trainText } = require("./train-github-text");
const { requiring, keyed, KEY } = require("../lib/config-ci");

const RENAMES = { renames: true };
const VIEW = "state,headRefName,headRefOid,baseRefName,isCrossRepository";
const FORBIDDEN = (file) => /^\.github\//i.test(file) || /^trickster\.config\.json$/i.test(file);
const diffFiles = (root, from, to) => git(root, "diff", "--name-only", "--no-renames", "-z", from, to).split("\0").filter(Boolean);
const view = (t, number, fields) => ghJson(["pr", "view", String(number), "--repo", t.repo, "--json", fields], { cwd: t.ctx.root });

/** Before anything (the away hold is train.js's, #813): a state file left by a run gives one line */
function start(t) {
  const { ctx } = t;
  if (!Own.read(ctx)) return null;
  console.log("Needs you: an earlier merge train left its state file (train-github.json in the state folder): close its PR trickster-train/* and delete that branch on GitHub, then delete the file. Nothing started");
  return 1;
}

/** One read of the PR (a list's `mergeable` is often unread): the head `ready` judges is the head the train builds */
const fresh = (t, listed) => ({ ...listed, ...view(t, listed.number, `${PR_FIELDS},createdAt`) });

/** A PR the train leaves out (a throw, one line `PR #n left the train: <why>`, no fact): after `ready` */
function screen(t, pr) {
  if (pr.isDraft) return false;
  if (pr.isCrossRepository) throw new Error("it comes from a fork: a fork's code never reaches origin through the train");
  if (isProtected(t.gate.config, pr.headRefName)) throw new Error(`its head ${clean(pr.headRefName)} is a protected branch`);
  const { fallback, reason } = CI.route(t.ctx, t.gate, pr);
  if (reason === "unread") throw new Error("its diff was not read: run the train again; if it stays unread, merge it alone (trickster merge <pr>)");
  if (fallback) throw new Error("it changes the config or .github/**: merge it alone (trickster merge <pr>)");
}

/** Closes our train PR (when it is ours and open), deletes our branch (lease on the tip) and the state file; `why` is a fixed text */
function abandon(t, why) {
  const st = t.own;
  if (!st) return;
  t.own = null;
  if (st.pr) {
    let now;
    try { now = view(t, st.pr, VIEW); } catch (error) { console.log(`Needs you: train PR #${st.pr} could not be read (${clean(T.firstLine(error.message))}); its branch ${st.branch} and the state file stay`); return; }
    if (Own.ours(now, st, { strict: false })) gh(["pr", "close", String(st.pr), "--repo", t.repo, "--comment", `Closed by the merge train: ${why}.`], { cwd: t.ctx.root });
  }
  if (!Own.deleteBranch(t.ctx, st)) console.log(`Needs you: ${st.branch} moved after the train's push: it is not deleted; look at it on GitHub`);
  Own.remove(t.ctx);
}

/** The end of every run: only this run's own branch and PR (never another train's) */
function cleanup(t) {
  try { abandon(t, "the train stopped before its merge"); } catch (error) { console.log(`note: the train's branch ${t.own?.branch || ""} was not cleaned up (${clean(T.firstLine(error.message))})`); }
}

/** Steps 3-4: the tip on origin/<base> and its checks → { base, tip, members, version }, or null (no member left, or split) */
async function make(t, prs) {
  const { ctx, gate, repo } = t, root = ctx.root;
  git(root, "fetch", "--quiet", "origin", `+refs/heads/${t.base}:${remoteBase(t.base)}`);
  const base = git(root, "rev-parse", remoteBase(t.base));
  const first = T.build(root, base, prs.map((pr) => ({ ...pr, head: pr.headRefOid })), RENAMES);
  T.redLeft(t, first.left);
  const members = first.members.map(({ head, ...pr }) => pr);
  if (!members.length) return null;
  const bad = diffFiles(root, base, first.tip).filter(FORBIDDEN);
  if (bad.length) { // a rename on the base carried a member's file into config or .github: name the member, else refuse
    const causes = members.filter((pr) => diffFiles(root, base, T.build(root, base, [{ ...pr, head: pr.headRefOid }], RENAMES).tip).some(FORBIDDEN));
    t.stopped = true;
    for (const pr of causes.length ? causes : [null]) console.log(`Needs you: ${clean(bad.join(", "))} would land on ${t.base} from ${pr ? `PR #${pr.number}` : `the train of ${T.listOf(members)}`} through a rename on ${t.base}; ${pr ? "it stays out of the train" : "the train is refused"}. Nothing pushed`);
    return causes.length ? make(t, members.filter((pr) => !causes.includes(pr))) : null;
  }
  let tip = first.tip, version = null;
  if (t.dev) {
    version = nextVersion(ctx, repo);
    tip = versionOn(root, first.tip, version, "the train tip");
    const files = diffFiles(root, first.tip, tip);
    if (tip === first.tip || files.length !== VERSION_FILES.length || !VERSION_FILES.every((file) => files.includes(file))) throw new Error(`Train: the Version commit does not touch exactly ${VERSION_FILES.join(" and ")}: nothing pushed`);
  }
  try { await CI.auditHead(ctx, gate, { baseRefName: t.base, headRefOid: tip }, diffFiles(root, base, tip)); } catch (error) {
    if (!/^Merge gate:/.test(error.message)) throw error;
    return split(t, members, Object.assign(error, { red: { lane: "audit", tests: error.message.split("\n").slice(1).map((line) => line.replace(/^- /, "")) } }));
  }
  return { base, tip, members, version };
}

/** A red group: one member is red itself, more are split in halves, each its own train */
async function split(t, members, error) {
  t.red = true;
  if (members.length === 1) return T.redPr(t, members[0], error.red);
  const parts = T.halves(members);
  console.log(`Train: PR ${T.listOf(members)}: red: split ${parts.map(T.listOf).join(" | ")}`);
  for (const half of parts) await runGroup(t, half);
  return null;
}

/** Step 5: the state file, the lease push, the draft train PR and its proof → the state ({ branch, tip, pr, base, version, members }) */
function open(t, made) {
  const { ctx, repo } = t, branch = `trickster-train/${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
  const st = { branch, tip: made.tip, pr: null, base: t.base, version: made.version, members: made.members.map((pr) => ({ pr: pr.number, story: pr.story?.id ?? null, head: pr.headRefOid })) };
  Own.write(ctx, st);
  try { git(ctx.root, "push", "--quiet", `--force-with-lease=refs/heads/${branch}:`, "origin", `${made.tip}:refs/heads/${branch}`); } catch (error) {
    Own.remove(ctx); // the ref was not ours: nothing deleted
    throw new Error(`Train: the push of ${branch} was refused (${clean(T.firstLine(error.message))}); nothing deleted`);
  }
  t.own = st; t.tip = made.tip;
  const { title, body } = trainText(made.members);
  const out = gh(["pr", "create", "--repo", repo, "--draft", "--base", t.base, "--head", branch, "--title", title, "--body", body], { cwd: ctx.root });
  st.pr = Number(/\/(\d+)\s*$/.exec(out.trim())?.[1]);
  if (!(st.pr > 0)) throw new Error("Train: gh did not name the train PR it made");
  if (!Own.ours(view(t, st.pr, VIEW), st)) throw new Error(`Train: PR #${st.pr} is not this train's branch at its tip on ${t.base}: refused`);
  Own.write(ctx, st);
  return st;
}

/** Step 6: the one wait; the base's required list green, each run of this repo for the tip (a throw with `.red` is a red tip) */
async function certify(t, st) {
  const { ctx, gate, repo } = t, pr = { number: st.pr, headRefOid: st.tip }, required = gate.config.prGate.requiredChecks;
  await waitChecks(ctx, repo, pr, required, { minutes: gate.config.prGate.ciWaitMinutes, list: required });
  const { result, why } = CI.decideChecks(ctx, gate, repo, pr);
  if (why) throw new Error(why);
  for (const one of result.checks.filter((check) => required.includes(check.name))) {
    const sha = runHead(ctx, repo, one.link);
    if (sha !== st.tip) throw new Error(`the run of ${clean(one.name)} is for ${sha ? sha.slice(0, 7) : "no commit"}, not the train's tip ${st.tip.slice(0, 7)}`);
  }
}

/** Step 7: who is still open at the head the tip holds, and whether the base moved or a member left → { keep, changed } */
function reread(t, made) {
  const keep = [];
  for (const pr of made.members) {
    const now = view(t, pr.number, "state,headRefOid");
    if (now.state !== "OPEN") continue; // merged or closed by hand: dropped silently
    if (String(now.headRefOid).toLowerCase() !== pr.headRefOid.toLowerCase()) console.log(`Train: PR #${pr.number} was pushed while in the train: it leaves; merge it again once it is checked`);
    else if (T.stillMay(t, pr)) keep.push(pr); // #934 R9
  }
  return { keep, changed: T.remoteNow(t, made.members[0]).base !== made.base || keep.length !== made.members.length };
}

/**
 * Step 13, before every write to the train PR: it is still ours (OPEN, our branch, base, repo, head = tip) and its required checks are
 * still green at the tip; `onto` ({ sha, pr }: the base read at the build, any member): the base is where it was too. false after
 * one line, no write, our branch deleted, exit 1 (a PR that is no longer ours is never closed: `abandon` proves it first)
 */
function stillOurs(t, st, onto) {
  let why = null;
  try {
    if (!Own.ours(view(t, st.pr, VIEW), st)) why = "is no longer this train's own (closed, retargeted or its head moved)";
    else if ((why = CI.decideChecks(t.ctx, t.gate, t.repo, { number: st.pr, headRefOid: st.tip }).why)) why = `has no green required checks at its tip any more (${keyed(clean(why), t.added)})`;
    else if (onto && T.remoteNow(t, onto.pr).base !== onto.sha) why = "was built on a base that moved: run again";
  } catch (error) { t.own = null; why = `could not be read (${clean(T.firstLine(error.message))}); its branch ${st.branch} and the state file stay`; }
  if (!why) return true;
  console.log(`Needs you: train PR #${st.pr} ${why}; nothing was written to it`);
  t.stopped = true;
  abandon(t, "it was no longer the train's own");
  return false;
}

/** Steps 8-9: ready, merge pinned to the tip, the proof, then the facts, the tag and the cleanup */
function land(t, st, made) {
  const { ctx, gate, repo } = t, n = String(st.pr), step = t.record.step, members = made.members;
  step("merge", "running");
  let failure = null;
  if (!stillOurs(t, st, { sha: made.base, pr: members[0] })) return;
  gh(["pr", "ready", n, "--repo", repo], { cwd: ctx.root });
  if (!stillOurs(t, st)) return; // the base may move in this window (accepted, step 8); the PR and its checks may not
  for (const pr of members) require("./review-refusal").stillClear(pr.store, pr.story, pr.changed, pr.standing); // #1328: the switch read again
  // fixed commit text: a repo set to take it from the PR would put titles on the base, where `Fix #12` closes and `@name` pings
  const message = ["--subject", `Merge pull request #${n} from ${st.branch}`, "--body", `Merge train: PR ${T.listOf(members)}`];
  try { gh(["pr", "merge", n, "--repo", repo, "--merge", "--match-head-commit", st.tip, ...message], { cwd: ctx.root }); } catch (error) { failure = error; }
  let now;
  try { now = view(t, n, "state,mergeCommit"); } catch (error) {
    t.own = null; // unreadable: the file and the branch stay, recover decides
    throw new Error(`Train: PR #${n} could not be read after its merge (${clean(T.firstLine(error.message))}); its branch ${st.branch} and the state file stay`);
  }
  if (now.state !== "MERGED") throw new Error(`Train: PR #${n} (the train) was not merged: ${clean(T.firstLine(failure?.message || `it is ${now.state}`))}`);
  git(ctx.root, "fetch", "--quiet", "origin", `+refs/heads/${t.base}:${remoteBase(t.base)}`);
  const merge = now.mergeCommit?.oid, bad = Own.mergedProof(ctx, gate, repo, st, merge);
  if (bad) {
    t.stopped = true; // GitHub merged something no run saw: no tag, no fact, no split
    console.log(`Needs you: ${t.base} holds an untested merge ${String(merge).slice(0, 7)} (${clean(bad)}): look at it before anything else merges`);
    abandon(t, "merged without its own gate");
    return;
  }
  const landed = [];
  for (const pr of members) {
    const one = view(t, pr.number, "state,headRefOid"), head = String(one.headRefOid).toLowerCase();
    let inside = true;
    try { git(ctx.root, "merge-base", "--is-ancestor", head, merge); } catch { inside = false; }
    if (inside) {
      landed.push({ number: pr.number, head, from: head });
      T.fact(pr, "merged", { pr: pr.number, base: t.base, sha: merge, train: members.length, via: "github-train", proof: "train" }); require("./look-gate").recordStanding(pr, pr.number);
      if (one.state === "OPEN") gh(["pr", "close", String(pr.number), "--repo", repo, "--comment", `Merged by the merge train, PR #${n}.`], { cwd: ctx.root });
    } else if (one.state === "OPEN") {
      gh(["pr", "comment", String(pr.number), "--repo", repo, "--body", `This PR was pushed after merge train PR #${n} was built: the push is not in the train's merge.`], { cwd: ctx.root });
      console.log(`Needs you: PR #${pr.number} was pushed while the train merged: its new head is not merged; it stays open`);
    }
  }
  step("merge", "green");
  let tagged = null;
  if (st.version) {
    step("tag", "running");
    try { released(ctx, repo, { number: st.pr, baseRefName: t.base }, st.version); step("tag", "green"); } catch (error) { tagged = error; step("tag", "red"); }
  }
  abandon(t, "merged");
  if (tagged) { t.stopped = true; console.log(clean(tagged.message)); } // the merge and the facts stay, exit 1
  else console.log(`Train: PR ${T.listOf(members)}: green, merged${st.version ? ` as v${st.version}` : ""} (${merge.slice(0, 7)})`);
  require("../story/worktree-do").afterMerge(ctx, landed, gate.config); // #877: last; the members are closed here, not merged on GitHub: kept, said so
}

/** One group: built on the current base, one train PR, one CI wait; merged when green, split when red, rebuilt (at most `merge.trainRebuilds` times a run) when the base or a member moved */
async function runGroup(t, prs) {
  const step = t.record.step, cap = t.gate.config.merge.trainRebuilds;
  t.plain ||= t.gate; // the base's own list: each group, a split half included, adds what its own members ask (#677 C1)
  for (let todo = prs; todo.length;) {
    step("sync", "running");
    const made = await make(t, todo);
    if (!made) return;
    t.added = [...new Set(made.members.flatMap((pr) => pr.added))];
    t.gate = requiring(t.plain, t.added);
    const st = open(t, made);
    step("sync", "green"); step("merge gate", "running");
    try { await certify(t, st); } catch (error) {
      if (!error.red) { error.message = keyed(error.message, t.added); throw error; }
      if (t.added.includes(error.red.lane)) error.red.note = KEY; // C3: the red run is one only strict asks for
      step("merge gate", "red");
      abandon(t, "red, split in halves");
      return split(t, made.members, error);
    }
    step("merge gate", "green");
    const { keep, changed } = reread(t, made);
    if (!keep.length) { abandon(t, "every PR left it"); console.log("Train: every PR left the train: nothing merged"); return; }
    if (!changed) return land(t, st, made);
    if ((t.rebuilds = (t.rebuilds || 0) + 1) > cap) throw new Error("Train: base keeps moving: run again");
    abandon(t, "rebuilt");
    console.log(`Train: ${t.base} or a PR moved; rebuilt (${t.rebuilds} of ${cap})`);
    todo = keep;
  }
}

module.exports = { start, fresh, screen, runGroup, cleanup, abandon };
