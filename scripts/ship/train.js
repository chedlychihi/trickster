// The merge train (docs/specs/merge-train.md): `trickster merge --train [--max <n>]` takes every ready PR (all that
// `merge <pr>` checks, plus the story's approved fact), builds them onto the base without a checkout (merge-tree and
// commit-tree, held in refs/trickster-merge/<pid>), runs the merge gate once on that tip and merges each PR in order,
// pinned to its tested head. A red tip splits in halves until the one red PR is found (a red fact, a needs-you line and
// a PR comment); a base that moved rebuilds the rest; a PR pushed mid-train leaves it. On the dev channel the Version
// commit goes on the group's last PR, gated in the tip, pushed only when green. Tests: test/merge-train.test.js (rules),
// test/journeys/merge-train.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { context, baseGate, requireRepo, git } = require("./context");
const { gh, ghJson } = require("../lib/gh");
const { writeJson } = require("../lib/artifacts");
const { appendRun } = require("../lib/runs");
const { remoteBase } = require("../lib/branches");
const { ready, mergeLock, mergePr, released, rebuildGraph, PR_FIELDS } = require("./merge");
const { localGate, clearStaleRefs, versionParent } = require("./merge-gate");
const { readChecks, report, refusal, clean } = require("./pr-checks");
const { versionCommit, publish } = require("./dev-release");

const listOf = (prs) => prs.map((pr) => `#${pr.number ?? pr}`).join(", ");
const firstLine = (text) => String(text).split("\n").find(Boolean) || "";

/** The next train: at most `max` PR numbers, the batch's stories first (in its order), then oldest first; High risk rides alone */
function pick(prs, { max, batch = [] }) {
  const rank = (pr) => (batch.includes(pr.story) ? batch.indexOf(pr.story) : Infinity);
  const order = [...prs].sort((a, b) => (rank(a) - rank(b)) || Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.number - b.number);
  if (order[0]?.risk === "High") return [order[0].number];
  return order.filter((pr) => pr.risk !== "High").slice(0, max).map((pr) => pr.number);
}

/** The orchestrator's rule: with autoMerge, a train starts at 2 ready PRs or one that waited `waitMinutes`; else one line */
function startRule(readyPrs, { autoMerge, waitMinutes, now = Date.now() }) {
  if (!readyPrs.length) return { start: false, line: null };
  const waited = readyPrs.some((one) => now - one.readyAt >= waitMinutes * 60000);
  return { start: Boolean(autoMerge) && (readyPrs.length >= 2 || waited), line: `${readyPrs.length} PR${readyPrs.length === 1 ? "" : "s"} ready: trickster merge --train` };
}

/** A red train split by order into two halves, the first one the longer */
const halves = (list) => [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))];

/** The tip: each PR's `head` merged in order onto `base`, no checkout touched; a PR conflicting with the ones before, or
 * changing no file over them (its gate would test nothing, #312), leaves. `renames`: a directory rename on the base moves a PR's new files
 * with it (what GitHub's merge may do; the GitHub train's tip diff then sees where they land) */
function build(root, base, prs, { renames = false } = {}) {
  const tree = (onto, head) => { try { return git(root, ...(renames ? ["-c", "merge.directoryRenames=true"] : []), "merge-tree", "--write-tree", onto, head).split("\n")[0]; } catch { return null; } };
  const tips = [base], members = [], left = [];
  for (const pr of prs) {
    const made = tree(tips.at(-1), pr.head);
    if (made === git(root, "rev-parse", `${tips.at(-1)}^{tree}`)) { left.push({ pr, empty: true }); continue; }
    if (!made) {
      const at = tips.findIndex((tip) => !tree(tip, pr.head)); // the first PR it conflicts with (0: the base itself)
      left.push({ pr, with: at > 0 ? members[at - 1] : null });
      continue;
    }
    tips.push(git(root, "commit-tree", made, "-p", tips.at(-1), "-p", pr.head, "-m", `Merge train: PR #${pr.number}`));
    members.push(pr);
  }
  return { tip: tips.at(-1), members, left };
}

/** origin's base and the PR's head now (a fork's PR: its refs/pull/<n>/head) */
function remoteNow(t, pr) {
  const head = pr.isCrossRepository ? `refs/pull/${pr.number}/head` : `refs/heads/${pr.headRefName}`;
  const refs = Object.fromEntries(git(t.ctx.root, "ls-remote", "origin", `refs/heads/${t.base}`, head).split(/\r?\n/).filter(Boolean)
    .map((line) => line.split("\t").reverse()));
  return { base: refs[`refs/heads/${t.base}`], head: refs[head]?.toLowerCase() };
}

function fact(pr, kind, data) {
  if (pr.story) pr.store.record({ story: String(pr.story.id), kind, by: "merge-train", data });
}

/** A PR that leaves the train red: its fact, a needs-you line and (a gate red) a PR comment naming the lane and tests */
function redPr(t, pr, { lane, tests = [], reason }) {
  fact(pr, "red", reason ? { pr: pr.number, reason } : { pr: pr.number, lane, tests });
  const what = reason || `lane ${lane} failed${tests.length ? ` (${tests.join(", ")})` : ""}`;
  console.log(`Needs you: PR #${pr.number} is red in the merge train: ${what}; fix it on its branch and ship again`);
  require("../story/retro-log").recordProblems(pr.store, [{ story: pr.story?.id, signal: "merge-gate", subject: `PR #${pr.number}`, cause: `merge train red: ${what}`, evidence: `${what}; log ${path.join(t.ctx.state, "runs.jsonl")}`, by: "merge" }]);
  if (reason) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-train-"));
  try {
    const body = path.join(dir, "comment.md");
    fs.writeFileSync(body, `Merge train: lane ${lane} failed on this PR merged onto ${t.base}.\n${tests.map((one) => `- ${one}`).join("\n")}\nFix it on the branch and ship again.\n`);
    gh(["pr", "comment", String(pr.number), "--repo", t.repo, "--body-file", body], { cwd: t.ctx.root });
  } catch (error) { console.log(`Train: the comment on PR #${pr.number} was not posted (${firstLine(error.message)})`); } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The PRs `build` left out (a conflict, no change): each red, with its reason */
function redLeft(t, left) {
  for (const one of left) {
    t.red = true;
    redPr(t, one.pr, { reason: one.empty ? `changes no file over ${t.base} and the PRs before it: nothing to test` : one.with ? `conflicts with PR #${one.with.number}` : `conflicts with ${t.base}` });
  }
}

/** One group of the train: built on the current base, gated once, merged in order, split in halves when red */
async function runGroup(t, prs) {
  if (!prs.length) return;
  const { ctx, gate, repo } = t, root = ctx.root, step = t.record?.step || (() => {});
  step("sync", "running");
  git(root, "fetch", "--quiet", "origin", `+refs/heads/${t.base}:${remoteBase(t.base)}`);
  const base = git(root, "rev-parse", remoteBase(t.base));
  const first = build(root, base, prs.map((pr) => ({ ...pr, head: pr.headRefOid })));
  redLeft(t, first.left);
  const members = first.members.map(({ head, ...pr }) => pr);
  if (!members.length) return;
  const last = members.at(-1);
  // the dev channel: the Version commit on the group's last PR (its branch merged up to date with the base first),
  // inside the gated tip, pushed only once it is green
  const { head: lastHead, version } = t.dev ? versionCommit(ctx, gate, repo, last, { sha: base, name: `origin/${t.base}` }) : { head: last.headRefOid };
  const heads = members.map((pr) => (pr === last ? lastHead : pr.headRefOid));
  const { tip, left } = build(root, base, members.map((pr, i) => ({ ...pr, head: heads[i] })));
  // every PR of the group is in the gated tip, or nothing is gated or pushed
  if (left.length) throw new Error(`Train: PR #${last.number}'s Version commit does not merge onto ${t.base} with PR ${listOf(members)}: nothing pushed`);
  t.tip = tip;
  step("sync", "green"); step("merge gate", "running");
  // #375: each PR reuses its head's green lanes that neither the base nor another PR of the group touched
  const reuseFrom = members.map((pr) => pr.headRefOid);
  try { await localGate(ctx, gate, { ...last, headRefOid: tip }, { local: true, reuseFrom }); } catch (error) {
    if (!error.red) throw error;
    t.red = true;
    step("merge gate", "red");
    if (members.length === 1) return redPr(t, last, error.red);
    console.log(`Train: PR ${listOf(members)}: red: split ${halves(members).map(listOf).join(" | ")}`);
    for (const half of halves(members)) await runGroup(t, half);
    return;
  }
  step("merge gate", "green"); step("merge", "running");
  const merged = [];
  let expected = base, lastMerge = null;
  for (const [i, pr] of members.entries()) {
    const now = remoteNow(t, pr);
    if (now.base !== expected) {
      console.log(`Train: ${t.base} moved; PR ${listOf(members.slice(i))} rebuilt on it`);
      return runGroup(t, members.slice(i));
    }
    if (now.head !== pr.headRefOid.toLowerCase()) {
      console.log(`Train: PR #${pr.number} was pushed while in the train: it leaves; merge it again once it is checked`);
      return runGroup(t, members.slice(i + 1));
    }
    const head = heads[i] === pr.headRefOid ? pr.headRefOid : await publish(ctx, gate, repo, pr, { head: heads[i], version, before: pr.checks });
    // certifying the Version commit can wait for CI (up to 30 min): the base is checked again right before the merge
    if (head !== pr.headRefOid && remoteNow(t, pr).base !== expected) {
      console.log(`Train: ${t.base} moved while the Version commit ${head.slice(0, 7)} on ${pr.headRefName} was certified; PR #${pr.number} not merged: run trickster merge --train again`);
      t.stopped = true; // exit 1 and a "stopped" run, as a stopped check
      return;
    }
    const required = gate.config.prGate.requiredChecks;
    const kinds = { repo, list: required };
    const parentGreen = versionParent(root, head) === pr.headRefOid && !refusal(pr.checks, required, kinds) ? required : [];
    const checks = readChecks(ctx, repo, pr.number);
    report(checks, required, kinds);
    const red = refusal(checks, required, { anyRed: true, parentGreen, ...kinds });
    if (red) { // the gated tip held this PR: the later members are rebuilt and gated without it
      console.log(`PR #${pr.number} left the train: ${red}`); t.red = true;
      redPr(t, pr, { reason: red });
      return runGroup(t, members.slice(i + 1));
    }
    try { mergePr(ctx, repo, pr, head); } catch (error) { throw new Error(`Train: PR #${pr.number} not merged: ${firstLine(error.message)}; the train stops`); }
    lastMerge = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", "mergeCommit"], { cwd: root })?.mergeCommit?.oid || null;
    fact(pr, "merged", { pr: pr.number, base: t.base, sha: lastMerge, train: members.length });
    merged.push(pr);
    expected = lastMerge;
  }
  step("merge", "green");
  if (!merged.length) return;
  let as = "";
  if (version) {
    step("tag", "running");
    git(root, "fetch", "--quiet", "origin", `+refs/heads/${t.base}:${remoteBase(t.base)}`);
    // one tag for the group, only on the tree the gate tested
    if (git(root, "rev-parse", `${remoteBase(t.base)}^{tree}`) === git(root, "rev-parse", `${tip}^{tree}`)) { released(ctx, repo, last, version); as = ` as v${version}`; step("tag", "green"); }
    else console.log(`Train: ${t.base} is not the gated tree after the merges; v${version} not tagged`);
  }
  rebuildGraph(ctx, gate.config, t.base);
  console.log(`Train: PR ${listOf(merged)}: green, merged${as}${lastMerge ? ` (${lastMerge.slice(0, 7)})` : ""}`);
}

/**
 * The train's In flight row (the dashboard reads <state>/checks/<id>.json): one per train, with its steps sync, merge
 * gate, merge, tag ({ name, status, startedAt, seconds }; docs/specs/board-redesign.md "In flight band") → { step, write }
 */
function runRecord(ctx, numbers) {
  const count = numbers.length;
  const file = path.join(ctx.state, "checks", `${Date.now()}-train-${process.pid}.json`), at = new Date().toISOString();
  const steps = ["sync", "merge gate", "merge", "tag"].map((name) => ({ name, status: "waiting" }));
  const write = (status) => writeJson(file, { at, pid: process.pid, kind: "train", prs: numbers, branch: `train · ${count} PR${count === 1 ? "" : "s"}`, steps,
    lanes: [{ name: "merge gate", status }] });
  const step = (name, status) => {
    const one = steps.find((entry) => entry.name === name), now = new Date().toISOString();
    if (status === "running") Object.assign(one, { status, startedAt: one.startedAt || now });
    else Object.assign(one, { status, seconds: one.startedAt ? Math.round((Date.parse(now) - Date.parse(one.startedAt)) / 1000) : 0 });
    write(status === "red" ? "red" : "running");
  };
  const finish = (status) => {
    for (const one of steps) if (["waiting", "running"].includes(one.status)) one.status = one.status === "running" && status !== "green" ? status : "skipped";
    write(status);
  };
  step("sync", "running");
  return { step, finish };
}

async function main(args, cwd = process.cwd()) {
  const at = args.indexOf("--max");
  const max = at < 0 ? null : Number(args[at + 1]);
  if (args.length !== (at < 0 ? 0 : 2) || (at >= 0 && !(Number.isInteger(max) && max >= 1))) throw new Error("merge --train [--max <n>]: n is a whole number of at least 1");
  const ctx = context(cwd);
  const repo = requireRepo(ctx), base = ctx.config.branches.base, started = Date.now();
  // Away may merge a train (docs/specs/merge-train.md, Flow 3); a single `merge <pr>` in Away stays refused
  const lock = await mergeLock(ctx.root, "train");
  const t = { ctx, repo, base, red: false };
  let record = null;
  try {
    clearStaleRefs(ctx.root);
    t.gate = baseGate(ctx.root, base);
    const github = t.gate.config.prGate.ci === "github", GH = github ? require("./train-github") : null; // the GitHub route: docs/specs/github-merge-train.md
    if (github) { const stop = GH.start(t); if (stop !== null) return stop; }
    t.dev = t.gate.config.channel === "dev";
    const open = ghJson(["pr", "list", "--repo", repo, "--state", "open", "--base", base, "--json", `${PR_FIELDS},createdAt`, "--limit", "100"], { cwd: ctx.root }) || [];
    const candidates = [];
    for (const listed of open.sort((a, b) => a.number - b.number)) {
      try {
        const pr = github ? GH.fresh(t, listed) : listed; // read once: the head `ready` judges is the head the train builds
        if (github) GH.screen(t, pr); // before ready: a PR the train never checks gets no approved fact from settleAtHead
        const got = ready(ctx, t.gate, repo, pr, { approved: true });
        candidates.push({ ...pr, ...got });
      } catch (error) { console.log(`PR #${listed.number} ${github ? "left the train" : "not ready"}: ${clean(firstLine(error.message))}`); }
    }
    const batch = candidates[0]?.store.read().batch?.ids || [];
    const numbers = pick(candidates.map((pr) => ({ number: pr.number, story: pr.story?.id, createdAt: pr.createdAt, risk: pr.story?.risk })), { max: max || t.gate.config.merge.trainMax, batch });
    if (!numbers.length) { console.log("Train: no PR is ready"); return 0; }
    lock.relabel(listOf(numbers));
    console.log(`Train: PR ${listOf(numbers)}`);
    record = t.record = runRecord(ctx, numbers);
    await (github ? GH.runGroup : runGroup)(t, numbers.map((number) => candidates.find((pr) => pr.number === number)));
    t.done = true;
    return t.stopped ? 1 : 0;
  } finally {
    try { git(ctx.root, "update-ref", "-d", `refs/trickster-merge/${process.pid}`); } catch { /* none left */ }
    if (t.own) require("./train-github").cleanup(t); // this run's own branch and PR, never another's
    lock.release();
    const status = t.stopped ? "stopped" : t.done && !t.red ? "green" : "red";
    if (record) { record.finish(status); appendRun(ctx, "train", { sha: t.tip, lanes: [], status, started }); }
  }
}

module.exports = { pick, startRule, halves, main, build, remoteNow, fact, redPr, redLeft, listOf, firstLine, runRecord };
