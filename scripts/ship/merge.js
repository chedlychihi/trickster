// `trickster merge`: the local merge gate and the merge of an approved PR.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { context, baseGate, trustedBranches, requireRepo, git } = require("./context");
const { linkedStory } = require("./story");
const { needsTests } = require("../story/cards");
const { checkBody } = require("../hooks/pr-format");
const { readFacts } = require("../story/facts");
const { refOf } = require("../story/clone");
const { gh, ghJson } = require("../lib/gh");
const { tryMachineLock } = require("../lib/artifacts");
const { remoteBase } = require("../lib/branches");
const { readChecks, report, refusal, waitChecks, clean } = require("./pr-checks");
const { stands } = require("../hooks/review-settle");
const CI = require("./ci-merge");
const { results } = require("./ci-result");
const { switchLine, lastChange } = require("../lib/switches");
const { localGate, versionParent } = require("./merge-gate");
const { publishes, devHead, tagMerge } = require("./dev-release");
const { profileAt } = require("../lib/profile");
const { lineOf } = require("./profile-gate");
const { strictAdds, requiring, keyed } = require("../lib/config-ci"); const AC = require("./approval-carry"); // #611
const { needsLook } = require("../lib/ui-targets"); const AM = require("./away-merge"); // #813

const PR_FIELDS = "number,state,title,body,headRefName,headRefOid,baseRefName,url,isCrossRepository,files,mergeable,isDraft";

/** The names a story's facts carry: its id and its clone-scoped ref */
const refsOf = (store, story) => [String(story.id), refOf(story.id, store.clone())];

/** A fact `kind` on the story (the user's Look OK: recorded by "you"; a step's text carries no author, so it proves nothing) */
function hasFact(store, id, kind, by, { forced = true } = {}) {
  const refs = refsOf(store, { id });
  return readFacts(store.factsFile).facts.some((one) => one.kind === kind && (!by || one.by === by) && (forced || one.via !== "forced") && refs.includes(String(one.story)));
}

/**
 * The merge lock (docs/specs/merge-train.md, Flow 4): one `merge <pr>` or `merge --train` per repository at a time, in
 * <git common dir>/trickster/merge; a dead holder's lock is taken over. → { release, relabel(prs) }
 */
async function mergeLock(root, prs) {
  const file = path.join(path.resolve(root, git(root, "rev-parse", "--git-common-dir")), "trickster", "merge");
  for (;;) {
    const got = await tryMachineLock(file, { prs });
    if (got.again) continue;
    if (got.holder) throw new Error(`a merge is running (PR ${got.holder.prs || "?"}; pid ${got.holder.pid}); wait for it, then run this again`);
    let text = fs.readFileSync(file, "utf8");
    return {
      release: () => { try { if (fs.readFileSync(file, "utf8") === text) fs.unlinkSync(file); } catch (error) {
        if (error.code !== "ENOENT") console.error(`Merge lock not released: ${error.message}`);
      } },
      relabel: (label) => { const next = JSON.stringify({ ...JSON.parse(text), prs: label }); fs.writeFileSync(file, next); text = next; },
    };
  }
}

function openHead(pr) {
  if (pr.state !== "OPEN") throw new Error(`PR #${pr.number} is ${pr.state}; merge needs an open PR`);
  if (!/^[a-f0-9]{40}$/i.test(pr.headRefOid)) throw new Error("PR has no valid head sha");
}

/** #671: tests-first counted again at the PR's fetched head (never a local branch), since origin/<its base>, with that base's config; throws the refusal */
function testsFirstAtHead(ctx, gate, store, story, pr) {
  const { inspectFeatureTests } = require("../checks/feature-tests");
  const ref = `refs/trickster-merge/tests-${process.pid}-${pr.number}`;
  const config = { ...gate.config, branches: { ...gate.config.branches, base: pr.baseRefName || gate.config.branches.base } };
  let problems;
  try {
    git(ctx.root, "fetch", "--quiet", "origin", `+refs/pull/${pr.number}/head:${ref}`);
    if (git(ctx.root, "rev-parse", ref).trim().toLowerCase() !== pr.headRefOid.toLowerCase()) throw new Error("the PR head moved; run merge again");
    problems = inspectFeatureTests(ctx.root, { ...store, config }, { ...story, link: { ...story.link, branch: ref } }, { factBranch: pr.headRefName });
  } catch (error) {
    throw new Error(`#${story.id}: tests-first not read at PR #${pr.number}'s head: ${error.message}`);
  } finally { git(ctx.root, "update-ref", "-d", ref); }
  if (problems.length) throw new Error(`#${story.id}${problems.includes("missing tests-written fact") ? " has no tests-written fact" : ""}: ${problems.join("; ")}`);
}

/** P6: the security-reviewer's latest verdict at the PR head is APPROVED (none blocks as CHANGES does); the refusal names the command that fixes it */
function securityAt(pr, story, store, { file, why }, unread, carry, held) {
  const touches = unread ? `diff not read (${unread})` : file ? `touches ${file} (strict)` : `is strict (${why})`, sha = String(pr.headRefOid).slice(0, 7);
  if (!story) throw new Error(`PR #${pr.number} ${touches}: its security review needs a story. Run trickster story add "<title>", then trickster story set <id> --branch ${pr.headRefName}, then the security-reviewer`);
  const { verdictAt, readFacts } = require("../story/facts");
  if (verdictAt(readFacts(store.factsFile).facts, refsOf(store, story), "security-reviewer", pr.headRefOid) === "APPROVED" || carry?.roles.security || held?.()) return;
  if (unread) throw new Error(`#${story.id} ${touches}: run merge again; if it stays unread, run the security-reviewer on PR head ${sha}`);
  throw new Error(why === "risky route" ? `risky route needs the security-reviewer's APPROVED at ${sha}${AC.behind(store, story)}` : `#${story.id} ${touches}: run the security-reviewer on PR head ${sha}${AC.behind(store, story)}, then merge again`);
}

/** The owner's shortest way to the Look OK: the dashboard has its button only on a Your look card */
function lookWay(story) {
  if (story.stage === "look") return "press Look OK on its card on the dashboard";
  // the fallback is always named: this process's PATH (Claude Code adds the plugin's trickster) says nothing about the owner's terminal
  return `the owner records it: trickster story fact ${story.id} look-ok --by you; no trickster in your terminal: run trickster setup --shim in Claude Code first`;
}

/** Every check `merge <pr>` makes before its gate (and a train's ready rule: `approved` too); throws the first refusal */
function ready(ctx, gate, repo, pr, { approved = false, fallback = false, show = false, wait = false } = {}) {
  openHead(pr);
  if (/^trickster-train\//i.test(String(pr.headRefName))) throw new Error(`PR #${pr.number} is a merge train's own PR (${clean(pr.headRefName)}): the train merges it, never merge it by hand`);
  const github = gate.config.prGate.ci === "github";
  if (!github) {
    const statuses = ghJson(["api", `repos/${repo}/commits/${pr.headRefOid}/statuses`, "--paginate", "--slurp"], { cwd: ctx.root }).flat();
    if (statuses.find((one) => one.context === gate.config.prGate.status)?.state !== "success")
      throw new Error(`PR head ${pr.headRefOid} has no green ${gate.config.prGate.status} status; run trickster check on that commit`);
  }
  const { story, store } = linkedStory(ctx.root, gate.config, { number: pr.number, title: pr.title, branch: pr.headRefName });
  // the profile is worked out here once (#677 P5): the base's definitions over the PR's own diff
  let files = null, unread = null;
  try { files = CI.diffOf(ctx, gate, pr); } catch (error) { unread = clean((String(error.stderr || "").trim() || error.message).split(/\r?\n/)[0]); /* unread diff: strict, forced */ }
  const profile = profileAt(ctx, { config: gate.config, story, files });
  if (show) console.log(lineOf(profile));
  // C1: on CI, never for a fallback PR (judged by the local gate), strict adds its systems to the base's list
  const added = github && !fallback ? strictAdds(gate.config.prGate, profile) : [];
  // gh pr checks reads the PR's current head; --match-head-commit refuses a head that moved since pr view
  const checks = readChecks(ctx, repo, pr.number);
  const list = requiring(gate, added).config.prGate.requiredChecks, kinds = { repo, list };
  report(checks, list, kinds);
  // #739: a merge that will wait leaves the pending required checks to its wait; red ones still refuse here
  const waited = (name) => wait && github && (checks.checks || []).some((one) => one.name === name && one.bucket === "pending");
  const red = !github || fallback ? refusal(checks, CI.requiredFor(gate, checks, fallback).filter((name) => !waited(name)), { anyRed: true, ...kinds }) : null;
  if (red) throw new Error(red);
  const format = checkBody(pr.body, gate.template);
  if (!format.ok) throw new Error(format.errors.join("\n"));
  if (story && needsTests(story, gate.config)) testsFirstAtHead(ctx, gate, store, story, pr);
  if (story && gate.config.ui?.lookStep && needsLook(files, gate.config) && !hasFact(store, story.id, "look-ok", "you"))
    throw new Error(`#${story.id} needs the user's Look OK before merge (${lookWay(story)}; an agent's is refused)`);
  const carry = AC.atGate(ctx, gate, store, story, pr); // #611: an approval carried over a clean merge of the base
  if (profile.knobs.review === "risky" && (story || profile.source === "forced")) securityAt(pr, story, store, profile, unread, carry, () => story && AC.securityCarried(ctx, gate, store, story, pr));
  // the train merges only on an approved fact the hook, the check or the merge wrote (#715: `ready` proved the head's status and checks, so a held
  // APPROVED at this head counts now); a round-cap accept's forced one is the owner's own `trickster merge` (#84 Part 0); #702: `stands` counts the head only
  const standing = () => Boolean(story) && stands(readFacts(store.factsFile).facts.filter((one) => refsOf(store, story).includes(String(one.story))), String(pr.headRefOid).toLowerCase());
  if (approved && story && !standing()) settleAtHead(ctx, store, story, pr, carry);
  if (story && !(approved && standing())) AC.staleRefusal(ctx, gate, store, story, pr, { approved, carry }); // #730: refuses an approval left behind
  if (approved && !standing() && !(story && AC.approvedAt(ctx, gate, store, story, pr).counts)) throw new Error(`PR #${pr.number}: ${story ? `#${story.id} has no approved fact` : "no story linked"}`);
  return { story, store, checks, added, carry };
}

/** #715: the approval of the story's verdicts at the PR head, written by the merge (its gates passed: the green is given); never refuses */
const settleAtHead = (ctx, store, story, pr, carry) => require("../hooks/review-gate").settle({ root: ctx.root, store, now: Date.now() }, story.id, pr.headRefOid, "merge", { green: true, carry });

/** A failing test's name without colour escapes or control characters (it comes from a lane's output) */
const plain = (line) => String(line).replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, "").replace(/[\x00-\x1f\x7f-\x9f]/g, "");

/** A refused gate as a retro entry (#395): the red lane, or a conflict with the base; never changes the refusal */
function redGate(ctx, story, pr, error) {
  const lane = error.red?.lane, tests = (error.red?.tests || [])[0];
  // #438 Fix 9d: the record keeps every failing line, and the refusal prints them (the lane's output tail may drop them)
  if (lane && error.red.tests?.length) {
    try { require("../lib/runs").appendRun(ctx, "merge", { sha: pr.headRefOid, status: "red", started: Date.now(), red: [{ lane, tests: error.red.tests.map(plain) }] }); } catch (failure) { console.error(`note: the red merge was not recorded: ${failure.message}`); }
    error.message += `\nFailing tests:\n${error.red.tests.map((line) => `- ${plain(line)}`).join("\n")}`;
  }
  const problem = error.conflict ? { signal: "merge-conflict", subject: error.conflict.base, cause: `PR #${pr.number} conflicts with ${error.conflict.base}`, evidence: error.conflict.files.join(", ") }
    : lane && { signal: "merge-gate", subject: `PR #${pr.number}`, cause: `merge gate red: lane ${lane}`, evidence: `lane ${lane}${tests ? `: ${tests}` : ""}; log ${path.join(ctx.state, "runs.jsonl")}` };
  if (problem) require("../story/retro-record").recordFor(ctx, [{ ...problem, by: "merge" }], { story: story?.id });
}

async function main(args, cwd = process.cwd(), cause) {
  if (args[0] === "--train") return require("./train").main(args.slice(1), cwd);
  const wait = !args.includes("--no-wait");
  args = args.filter((one) => one !== "--no-wait");
  if (args.length !== 1 || !/^[1-9]\d*$/.test(args[0])) throw new Error("merge <pr> [--no-wait] | merge --train [--max <n>]: name the PR number");
  const ctx = context(cwd);
  AM.early(ctx); // away's time up
  const repo = requireRepo(ctx);
  const lock = await mergeLock(ctx.root, `#${args[0]}`);
  let added = [];
  try {
    const pr = ghJson(["pr", "view", args[0], "--repo", repo, "--json", PR_FIELDS], { cwd: ctx.root });
    Object.assign(cause, { pr: pr.number, head: pr.headRefOid });
    openHead(pr);
    const trusted = trustedBranches(ctx.root), base = pr.baseRefName || trusted.base, into = [...new Set([trusted.base, trusted.live])];
    if (!into.includes(base)) throw new Error(`PR #${pr.number} goes into ${clean(base)}: merge takes a PR into ${into.join(" or ")} only (branches.base and branches.live of origin's config); retarget it to ${trusted.base} on GitHub`);
    // The base's config and template, never the checkout's: the PR's branch could weaken its own gate.
    let gate = baseGate(ctx.root, base);
    const away = AM.guard(ctx, gate, "single", pr); // away: work.awayMerge of the base, autoMerge, the main conversation, no config or workflow change; away's time up holds
    const github = gate.config.prGate.ci === "github";
    const judged = git(ctx.root, "rev-parse", remoteBase(base)); // as baseGate fetched it, before any gate runs
    const route = github ? CI.route(ctx, gate, pr) : { fallback: false };
    gate.githubFallback = route.fallback;
    console.log(route.line || switchLine(ctx.root, "localGate"));
    const changed = lastChange(ctx.state); if (changed) console.log(changed);
    if (route.skipped) console.log("local gate: off, skipped for this PR (config, workflow or risky path); the required check decides");
    const got = ready(ctx, gate, repo, pr, { ...route, wait, show: true, approved: away }), { checks, story, store } = got;
    gate = requiring(gate, added = got.added);
    cause.story = story?.id;
    const broken = require("../story/check-invariants").gate(ctx.root, { repo, pr, story }); // a break new on this PR's stories since the last story check
    if (broken) throw new Error(broken);
    const dev = publishes(ctx.root, gate.config, base);
    let built; // dev channel, local gate: the one gate runs inside devHead, on the Version commit (#733)
    try {
      if (dev && !(github && !route.fallback)) built = await devHead(ctx, gate, repo, pr, checks);
      else if (github && !route.fallback) {
        CI.upToDate(ctx, gate, pr);
        await CI.auditHead(ctx, gate, pr, route.files);
      } else await localGate(ctx, gate, pr);
    } catch (error) { redGate(ctx, story, pr, error); throw error; }
    // a publishing dev project: the version commit on the PR's branch, certified, is the head that merges
    const { head, version } = built || (dev ? await devHead(ctx, gate, repo, pr, checks) : { head: pr.headRefOid });
    const required = gate.config.prGate.requiredChecks;
    if (github) {
      const current = { ...pr, headRefOid: head };
      // publish already waited for a new version head (not on the fallback); a rerun with the version already present waits here again.
      if (wait && (route.fallback || head === pr.headRefOid)) {
        // fallback: only the required runs this PR has (seen before the gate or now) are demanded, from any workflow
        const demanded = route.fallback ? CI.requiredFor(gate, { checks: [...(checks.checks || []), ...(readChecks(ctx, repo, pr.number).checks || [])] }, true) : required;
        await waitChecks(ctx, repo, current, demanded, { minutes: gate.config.prGate.ciWaitMinutes, list: required, fallback: route.fallback });
        if (route.fallback) { // the local gate's verdict holds for that base only; the normal route has upToDate below
          git(ctx.root, "fetch", "--quiet", "origin", `+refs/heads/${base}:${remoteBase(base)}`);
          if (git(ctx.root, "rev-parse", remoteBase(base)) !== judged) throw new Error("base moved during the wait: run merge again");
        }
      }
      if (!route.fallback) CI.upToDate(ctx, gate, current, { after: true });
      results(ctx, repo, CI.finalChecks(ctx, gate, repo, current, route), required, head);
    } else {
      const kinds = { repo, list: required };
      const parentGreen = versionParent(ctx.root, head) === pr.headRefOid && !refusal(checks, required, kinds) ? required : [];
      const finalChecks = readChecks(ctx, repo, pr.number);
      report(finalChecks, required, kinds);
      const red = refusal(finalChecks, required, { anyRed: true, parentGreen, ...kinds });
      if (red) throw new Error(red);
    }
    if (story) settleAtHead(ctx, store, story, pr, got.carry); // for the record: nothing reads it here
    mergePr(ctx, repo, pr, head); CI.recordMerge(ctx, repo, pr); // #866
    require("../story/check-invariants").refresh(ctx.root, { repo }); // what the merge leaves is known, never blocks the next
    console.log(pr.url || `PR #${args[0]} merged`);
    if (version) released(ctx, repo, pr, version);
    rebuildGraph(ctx, gate.config, base);
    return 0;
  } catch (error) {
    error.message = keyed(error.message, added); // #677 C3
    throw error;
  } finally { lock.release(); }
}

/** gh pr merge with a merge commit, pinned to `head` (GitHub refuses a head that moved), the PR's body as the message */
function mergePr(ctx, repo, pr, head) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-merge-"));
  try {
    const body = path.join(dir, "body.md");
    fs.writeFileSync(body, pr.body || "");
    gh(["pr", "merge", String(pr.number), "--repo", repo, "--merge", "--match-head-commit", head, "--body-file", body], { cwd: ctx.root });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** The dev channel after its merge: tag v<version>, then the dev pin moves the main checkout (docs/specs/dev-pin.md) */
function released(ctx, repo, pr, version) {
  tagMerge(ctx, repo, pr.number, version);
  try { require("../install/latest").afterMerge(ctx.root, { version, base: pr.baseRefName || ctx.config.branches.base }); } catch (error) {
    console.log(`Update skipped: ${error.message}; run /trickster:update`);
  }
}

/** The opt-in graph rebuild (graph.afterMerge of the base's config): silent, never fails the merge */
function rebuildGraph(ctx, config, base) {
  try {
    const main = require("../../hooks/pinned").gitPaths(ctx.root)?.main;
    if (main) require("../install/graph").graphAfterMerge(main, { config, base });
  } catch { /* a graph that did not start never fails a merge */ }
}

module.exports = { main: (args, cwd = process.cwd()) => require("../lib/causes").withCause(cwd, { command: "merge" }, (cause) => main(args, cwd, cause)), ready, mergeLock, mergePr, released, rebuildGraph, hasFact, PR_FIELDS };
