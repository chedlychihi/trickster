// The merge train: `trickster merge --train [--max <n>]` takes every ready PR (all that
// `merge <pr>` checks, plus the story's approved fact), builds them onto the base without a checkout (merge-tree and
// commit-tree, held in refs/trickster-merge/<pid>), runs the merge gate once on that tip and merges each PR in order,
// pinned to its tested head. A red tip splits in halves until the one red PR is found (a red fact, a needs-you line and
// a PR comment); a base that moved rebuilds the rest; a PR pushed mid-train leaves it. On the dev channel the Version
// commit goes on the group's last PR, gated in the tip, pushed only when green. Tests: test/merge/merge-train.test.js (rules),
// test/merge/merge-train-journey.test.js.
const path = require("node:path");
const { context, baseGate, trustedBranches, requireRepo, git } = require("./context");
const { ghJson } = require("../lib/gh");
const { saveCause, saveRedLanes, causeTrust } = require("../lib/causes");
const { fact, redPr, firstLine } = require("./train-red");
const { writeJson } = require("../lib/artifacts");
const { appendRun } = require("../lib/runs");
const { remoteBase } = require("../lib/branches");
const { ready, mergeLock, mergePr, released, PR_FIELDS } = require("./merge");
const { localGate, clearStaleRefs, versionParent } = require("./merge-gate");
const { readChecks, report, refusal, clean } = require("./pr-checks");
const { publishes, versionCommit, publish } = require("./dev-release");
const AM = require("./away-merge");

const listOf = (prs) => prs.map((pr) => `#${pr.number ?? pr}`).join(", ");

/** The next train: at most `max` PR numbers, in the list's order (the others after), then oldest first; High risk rides alone */
function pick(prs, { max, order: list = [] }) {
  const rank = (pr) => (list.includes(pr.story) ? list.indexOf(pr.story) : Infinity);
  const order = prs.filter((pr) => !pr.isDraft).sort((a, b) => (rank(a) - rank(b)) || Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.number - b.number);
  if (order[0]?.risk === "High") return [order[0].number];
  return order.filter((pr) => pr.risk !== "High").slice(0, max).map((pr) => pr.number);
}

/** The orchestrator's rule: with autoMerge, a train starts at 2 ready PRs or one that waited `waitMinutes`; else one line */
function startRule(readyPrs, { autoMerge, waitMinutes, now = Date.now() }) {
  if (!readyPrs.length) return { start: false, line: null };
  const waited = readyPrs.some((one) => now - one.readyAt >= waitMinutes * 60000);
  return { start: Boolean(autoMerge) && (readyPrs.length >= 2 || waited), line: `${readyPrs.length} PR${readyPrs.length === 1 ? "" : "s"} ready: trickster merge --train` };
}

/** A red train split in order into halves, the first the longer */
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

/** The PRs `build` left out (a conflict, no change): each red, with its reason */
function redLeft(t, left) {
  for (const one of left) {
    t.red = true;
    redPr(t, one.pr, { reason: one.empty ? `changes no file over ${t.base} and the PRs before it: nothing to test` : one.with ? `conflicts with PR #${one.with.number}` : `conflicts with ${t.base}` });
  }
}

/** #934 R9: asked again right before a member's merge (a low, the night run's end); false after the line that says why it leaves */
function stillMay(t, pr, head = pr.headRefOid) {
  try { require("./review-refusal").stillClear(pr.store, pr.story, pr.changed, pr.standing); require("./main-red").gate(t.ctx, t.gate.config, { store: pr.store, story: pr.story, pr: { ...pr, headRefOid: head } }); // #1151, #1192, #1288: this one PR leaves, before mergePr could stop them all
    if (t.auto) require("./auto-merge").mayMerge(t.ctx, t.gate, { ...pr, headRefOid: head }, pr, { train: true }); return true; } catch (error) { console.log(`PR #${pr.number} left the train: ${clean(String(error.message).replace(/\s+/g, " "))}`); return false; }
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
  const reuseFrom = members.filter((pr) => !require("./proof").byProfile(gate, pr.profile?.proof)).map((pr) => pr.headRefOid);
  try { await localGate(ctx, gate, { ...last, headRefOid: tip }, { local: true, reuseFrom, proof: members.some((pr) => require("./proof").byProfile(gate, pr.profile?.proof)) ? "train" : "ci" }); } catch (error) {
    if (!error.red) throw error;
    t.red = true;
    step("merge gate", "red");
    const entry = { command: "merge --train", story: members.length === 1 ? last.story?.id : null,
      pr: members.length === 1 ? last.number : null, head: tip };
    const saved = error.red.lanes ? saveRedLanes(root, entry, error.red.lanes)
      : saveCause(causeTrust(root), { ...entry, reason: error.message, output: error.output || error.message });
    if (members.length === 1) return redPr(t, last, error.red, saved);
    console.log(`Train: PR ${listOf(members)}: red: split ${halves(members).map(listOf).join(" | ")}`);
    for (const half of halves(members)) await runGroup(t, half);
    return;
  }
  step("merge gate", "green"); step("merge", "running");
  const merged = [], done = [];
  const tidy = () => require("../story/worktree-do").afterMerge(ctx, done, gate.config); // #877: what merged is cleaned up last, also when the group stops or restarts
  let expected = base, lastMerge = null;
  for (const [i, pr] of members.entries()) {
    const now = remoteNow(t, pr);
    if (now.base !== expected) {
      console.log(`Train: ${t.base} moved; PR ${listOf(members.slice(i))} rebuilt on it`);
      await runGroup(t, members.slice(i));
      return tidy();
    }
    if (now.head !== pr.headRefOid.toLowerCase()) {
      console.log(`Train: PR #${pr.number} was pushed while in the train: it leaves; merge it again once it is checked`);
      await runGroup(t, members.slice(i + 1));
      return tidy();
    }
    const head = heads[i] === pr.headRefOid ? pr.headRefOid : await publish(ctx, require("./proof").byProfile(gate, pr.profile.proof) ? { ...gate, proof: "train" } : gate, repo, pr, { head: heads[i], version, before: pr.checks });
    // certifying the Version commit can wait for CI (up to 30 min): the base is checked again right before the merge
    if (head !== pr.headRefOid && remoteNow(t, pr).base !== expected) {
      console.log(`Train: ${t.base} moved while the Version commit ${head.slice(0, 7)} on ${pr.headRefName} was certified; PR #${pr.number} not merged: run trickster merge --train again`);
      t.stopped = true; // exit 1 and a "stopped" run, as a stopped check
      return tidy();
    }
    const required = gate.config.prGate.requiredChecks;
    const kinds = { repo, list: required };
    const parentGreen = versionParent(root, head) === pr.headRefOid && !refusal(pr.checks, required, kinds) ? required : [];
    const reads = !require("./proof").byProfile(gate, pr.profile.proof);
    const checks = reads ? readChecks(ctx, repo, pr.number) : { checks: [] };
    report(checks, required, kinds);
    const red = reads && refusal(checks, required, { anyRed: true, parentGreen, ...kinds });
    if (red) { // the gated tip held this PR: the later members are rebuilt and gated without it
      console.log(`PR #${pr.number} left the train: ${red}`); t.red = true;
      redPr(t, pr, { reason: red });
      await runGroup(t, members.slice(i + 1));
      return tidy();
    }
    if (!stillMay(t, pr, head)) {
      await runGroup(t, members.slice(i + 1));
      return tidy();
    }
    try { mergePr(ctx, repo, pr, head); } catch (error) { throw new Error(`Train: PR #${pr.number} not merged: ${firstLine(error.message)}; the train stops`); }
    lastMerge = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", "mergeCommit"], { cwd: root })?.mergeCommit?.oid || null;
    fact(pr, "merged", { pr: pr.number, base: t.base, sha: lastMerge, train: members.length, proof: "train" }); require("./look-gate").recordStanding(pr, pr.number);
    merged.push(pr); done.push({ number: pr.number, head, from: pr.headRefOid });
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
  console.log(`Train: PR ${listOf(merged)}: green, merged${as}${lastMerge ? ` (${lastMerge.slice(0, 7)})` : ""}`);
  tidy();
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
  const auto = args.includes("--auto"), typed = ["merge", "--train", ...args];
  args = args.filter((one) => one !== "--auto");
  const at = args.indexOf("--max");
  const max = at < 0 ? null : Number(args[at + 1]);
  if (args.length !== (at < 0 ? 0 : 2) || (at >= 0 && !(Number.isInteger(max) && max >= 1))) throw new Error("merge --train [--max <n>]: n is a whole number of at least 1");
  const ctx = context(cwd);
  ctx.caller = AM.agent(ctx, typed); ctx.auto = auto; // #934 R7
  if (auto) require("./auto-merge").enabled(ctx); // #978
  const repo = requireRepo(ctx), started = Date.now();
  // Away may merge a train (Flow 3); a single `merge <pr>` in Away stays refused
  const lock = await mergeLock(ctx.root, "train");
  const t = { ctx, repo, red: false, auto };
  let record = null;
  try {
    clearStaleRefs(ctx.root);
    const base = t.base = trustedBranches(ctx.root).base; // #671: never this checkout's config
    t.gate = require("../lib/ci-systems").atMerge(ctx.root, repo, baseGate(ctx.root, base), base); // #957
    t.away = AM.guard(ctx, t.gate, "train"); // #813: work.awayMerge, autoMerge and the main conversation while away; away's time up holds
    const github = t.gate.config.prGate.ci === "github", GH = github ? require("./train-github") : null; // the GitHub route: docs/specs/github-merge-train.md
    if (github) { const stop = GH.start(t); if (stop !== null) return stop; }
    t.dev = publishes(ctx.root, t.gate.config, base);
    const open = ghJson(["pr", "list", "--repo", repo, "--state", "open", "--base", base, "--json", `${PR_FIELDS},createdAt`, "--limit", "100"], { cwd: ctx.root }) || [];
    const candidates = [];
    for (const listed of open.sort((a, b) => a.number - b.number)) {
      try {
        const seen = require("./opens-green").forTrain({ ...ctx, config: t.gate.config }, repo, listed); // #1282
        if (!seen) continue;
        const pr = github ? GH.fresh(t, seen) : seen; // read once: the head `ready` judges is the head the train builds
        if (pr.isDraft) continue;
        if (t.away) AM.screen(ctx, t.gate, pr); // a config or workflow PR waits for the owner
        if (github && GH.screen(t, pr) === false) continue; // before ready: drafts leave silently, with no approved fact
        const got = ready(ctx, t.gate, repo, pr, { approved: true, plain: !(auto || t.away) });
        if (auto) require("./auto-merge").mayMerge(ctx, t.gate, pr, got, { train: true }); // #978: config and workflow PRs always, a risky PR by day wait
        candidates.push({ ...pr, ...got });
      } catch (error) { console.log(`PR #${listed.number} ${github ? "left the train" : "not ready"}: ${clean(String(error.message).replace(/\s+/g, " "))}`); }
    }
    const order = candidates[0] ? require("../story/next-list").orderOf({ list: candidates[0].store.read() }) : [];
    const numbers = pick(candidates.map((pr) => ({ number: pr.number, story: pr.story?.id, createdAt: pr.createdAt, risk: pr.story?.risk })), { max: max || t.gate.config.merge.trainMax, order });
    if (!numbers.length) { console.log("Train: no PR is ready"); return 0; }
    lock.relabel(listOf(numbers));
    console.log(`Train: PR ${listOf(numbers)}`);
    record = t.record = runRecord(ctx, numbers);
    const group = numbers.map((number) => candidates.find((pr) => pr.number === number));
    await (github && group.every((pr) => pr.profile.proof === "ci") ? GH.runGroup : runGroup)(t, group);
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

module.exports = { pick, startRule, halves, main, build, remoteNow, fact, redPr, redLeft, listOf, firstLine, runRecord, stillMay };
