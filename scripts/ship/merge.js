// `trickster merge`: the local merge gate and the merge of an approved PR.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { context, baseGate, trustedBranches, requireRepo, git } = require("./context");
const { linkedStory, prStory } = require("./story");
const { checkBody } = require("../hooks/pr-format");
const { readFacts, codexVerdicts, handVerdicts } = require("../story/facts");
const { refOf } = require("../story/clone");
const { gh, ghJson } = require("../lib/gh");
const { mergeLock } = require("./merge-lock");
const { remoteBase } = require("../lib/branches");
const { waitChecks, clean } = require("./pr-checks");
const { stands } = require("../hooks/review-settle");
const CI = require("./ci-merge");
const { results } = require("./ci-result");
const { switchLine, lastChange } = require("../lib/switches");
const { localGate } = require("./merge-gate");
const { publishes, devHead, tagMerge } = require("./dev-release");
const { profileAt } = require("../lib/profile");
const { lineOf } = require("./profile-gate");
const { requiring, keyed, strictAdds } = require("../lib/config-ci"); const CS = require("../lib/ci-systems"), Full = require("./full-check"); const AC = require("./approval-carry"); // #611
const { needsLook, wordsRefusal } = require("../lib/ui-targets"); const AM = require("./away-merge"); // #813
const Refusal = require("./review-refusal");

const PR_FIELDS = "number,state,title,body,headRefName,headRefOid,baseRefName,url,isCrossRepository,files,mergeable,mergeStateStatus,isDraft,labels,author";

/** A story's names in its facts: its id and its clone-scoped ref */
const refsOf = (store, story) => [String(story.id), refOf(story.id, store.clone())];

/** A fact `kind` on the story (the user's Look OK: recorded by "you"; a step's text carries no author, so it proves nothing) */
function hasFact(store, id, kind, by, { forced = true } = {}) {
  const refs = refsOf(store, { id });
  return readFacts(store.factsFile).facts.some((one) => one.kind === kind && (!by || one.by === by) && (forced || one.via !== "forced") && refs.includes(String(one.story)));
}

/** #671: tests-first counted again at the PR's fetched head (never a local branch), since origin/<its base>, with that base's config; throws the refusal */
function testsFirstAtHead(ctx, gate, store, story, pr) {
  const { inspectFeatureTests } = require("../checks/feature-tests");
  const ref = `refs/trickster-merge/tests-${process.pid}-${pr.number}`;
  const config = { ...gate.config, branches: { ...gate.config.branches, base: pr.baseRefName || gate.config.branches.base } };
  let problems;
  try {
    git(ctx.root, "fetch", "--quiet", "origin", `+refs/pull/${pr.number}/head:${ref}`);
    if (git(ctx.root, "rev-parse", ref).trim().toLowerCase() !== pr.headRefOid.toLowerCase()) throw Object.assign(new Error("the PR head moved; run merge again"), { moved: true });
    problems = inspectFeatureTests(ctx.root, { ...store, config }, { ...story, link: { ...story.link, branch: ref } });
  } catch (error) {
    // #973: a docs or chore story asks no tests by its kind: the gate itself names the moved head and refuses
    if (error.moved && !require("../story/cards").needsTests(story, gate.config)) return;
    throw new Error(`#${story.id}: tests-first not read at PR #${pr.number}'s head: ${error.message}`);
  } finally { git(ctx.root, "update-ref", "-d", ref); }
  if (problems.length) throw new Error(`#${story.id}: ${problems.join("; ")}`);
}

/** Every check before the gate; one refusal collects the known blockers. */
function ready(ctx, gate, repo, pr, { approved = false, plain = !approved, fallback = false, show = false, wait = false } = {}) {
  require("./opens-green").openHead(ctx, pr);
  if (/^trickster-train\//i.test(String(pr.headRefName))) throw new Error(`PR #${pr.number} is a merge train's own PR (${clean(pr.headRefName)}): nobody reviewed it as one PR, never merge it`);
  const { story, store } = linkedStory(ctx.root, gate.config, { number: pr.number, title: pr.title, branch: pr.headRefName, cross: pr.isCrossRepository !== false });
  // the profile is worked out here once (#677 P5): the base's definitions over the PR's own diff
  let files = null, unread = null;
  try { files = CI.diffOf(ctx, gate, pr); } catch (error) { unread = clean((String(error.stderr || "").trim() || error.message).split(/\r?\n/)[0]); /* unread diff: strict, forced */ }
  const profile = profileAt(ctx, { config: gate.config, story, files, settings: require("./settings-diff").sinceFork(ctx.root, remoteBase(pr.baseRefName || gate.config.branches.base), String(pr.headRefOid)) });
  if (show) console.log(lineOf(profile, gate.config.prGate.prRuns));
  const problems = [], collect = (run) => { try { run(); } catch (error) { problems.push(error.message); } }; let checks = { checks: [] }, added = [];
  collect(() => { const got = require("./proof").checks(ctx, gate, repo, pr, profile, { wait, fallback }); ({ checks, added } = got); problems.push(got.refusal); });
  const format = checkBody(pr.body, gate.template);
  if (!format.ok) problems.push(format.errors.join("; "));
  if (story?.repair) require("./main-red").gate(ctx, gate.config, { store, story, pr }); // #1288: a marked PR hears the red hold first
  if (story && require("../checks/feature-tests").mayNeedTests(story, gate.config)) collect(() => testsFirstAtHead(ctx, gate, store, story, pr));
  const look = story && gate.config.ui?.lookStep && needsLook(files, gate.config) ? require("./look-gate").lookRefusal(store, story, pr, { root: ctx.root, config: gate.config, base: pr.baseRefName || gate.config.branches.base }) : null; // #962: the stale rule and the chat way
  if (look?.refusal) problems.push(look.refusal);
  if (!unread) collect(() => problems.push(wordsRefusal(ctx.root, { story, config: gate.config, base: pr.baseRefName || gate.config.branches.base, head: pr.headRefOid }))); // #973
  const carry = AC.atGate(ctx, gate, store, story, pr, { unread: Boolean(unread) });
  // #1181: a screen story needs its design check; every merge path comes through here
  collect(() => problems.push(require("./design-gate").refusal(ctx.root, { store, config: gate.config, story, base: pr.baseRefName || gate.config.branches.base, head: pr.headRefOid, files })));
  if (story) for (const line of [codexVerdicts(store, story, pr.headRefOid, carry), ...handVerdicts(store, story, pr.headRefOid, carry)]) if (line) console.log(line);
  problems.push(...Refusal.reviews(ctx, gate, store, story, pr, profile, unread, carry, approved), story && Refusal.lows(store, story), story && Refusal.lines(store, story, files || undefined));
  // #1172 value 16: a round cap the orchestrator answered: its approval holds at its sha, and while unattended only --auto takes it
  const head = String(pr.headRefOid).toLowerCase(), list = story ? readFacts(store.factsFile).facts : [], refs = story ? refsOf(store, story) : [];
  const accept = AC.latestAccept(list, refs), mine = accept?.by === "orchestrator";
  // by day it is the owner's plain merge that takes it: --auto does not, unless the card-reviewer itself approved the head since
  const unattended = mine && require("../story/round-cap").unattendedSince(ctx.root, ctx.config) !== null;
  const capped = mine && (plain ? unattended : !unattended && require("../story/facts").verdictAt(list, refs, "card-reviewer", head) !== "APPROVED");
  if (capped) problems.push(`PR #${pr.number}: #${story.id}'s round cap was answered by the orchestrator: while unattended merge it with trickster merge ${pr.number} --auto; by day it is the owner's`);
  if (problems.some(Boolean)) problems.push(Refusal.reds(checks, requiring(gate, added).config.prGate.requiredChecks, repo, gate.config.prGate.ci === "github" && repo)); // a red check alone keeps its own reader: the merge's wait
  Refusal.refuse(problems, added, capped || Boolean(look?.refusal)); // before settling an approval or starting the existing CI wait
  // an unattended merge needs an approved fact the hook, the check or the merge wrote (#715: `ready` proved the head's status and checks, so a held
  // APPROVED at this head counts now); a round-cap accept's forced one is the owner's own `trickster merge` (#84 Part 0); #702: `stands` counts the head only
  const standing = () => Boolean(story) && stands(readFacts(store.factsFile).facts.filter((one) => refsOf(store, story).includes(String(one.story))), String(pr.headRefOid).toLowerCase());
  if (approved && story && !standing()) settleAtHead(ctx, store, story, pr, carry);
  if (approved && !standing() && !(mine && AC.forcedAccept(list, refs, ctx.root, head, { config: gate.config, pr })) && !(story && AC.approvedAt(ctx, gate, store, story, pr, { unread: Boolean(unread) }).counts)) throw new Error(`PR #${pr.number}: ${story ? `#${story.id} has no approved fact` : "no story linked"}`);
  require("./main-red").gate(ctx, gate.config, { store, story, pr }); // #1288: last, so a PR with another blocker names that one
  return { story, store, checks, added, carry, profile, changed: files || undefined };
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
  const typed = ["merge", ...args];
  const wait = !args.includes("--no-wait"), auto = args.includes("--auto");
  args = args.filter((one) => one !== "--no-wait" && one !== "--auto");
  if (args.length !== 1 || !/^[1-9]\d*$/.test(args[0])) throw new Error("merge <pr> [--no-wait] [--auto]: name the PR number");
  const ctx = context(cwd); ctx.auto = auto;
  const note = require("../lib/workflow-mode").awayNote(ctx.root); if (note) console.log(`Away is off${note}`);
  ctx.caller = cause.fromQueue ? process.env.TRICKSTER_AGENT || null : AM.agent(ctx, typed); require("./own-start").begin(ctx, args[0], auto, cause); // #934 R7; a queued run is judged as who queued it; #1289
  if (auto) require("./auto-merge").enabled(ctx); // #978: the owner's switch, before any repository work
  const repo = requireRepo(ctx);
  let lock;
  try { lock = await mergeLock(ctx.root, `#${args[0]}`); } catch (error) { // #756: a held lock queues this merge; the running one takes it
    if (!error.holder) throw error;
    // #1512: the entry keeps the head asked for (a queued run that queues itself again keeps its own)
    let head = cause.want;
    if (!cause.fromQueue) try { head = ghJson(["pr", "view", args[0], "--repo", repo, "--json", "headRefOid"], { cwd: ctx.root }).headRefOid; } catch (unread) { throw Object.assign(unread, { holder: error.holder }); } // not queued; the held lock takes nothing
    const kept = require("./merge-queue").add(ctx.root, [...args, ...(auto ? ["--auto"] : []), ...(wait ? [] : ["--no-wait"])], AM.agent(ctx), cause.fromQueue ? cause.session : process.env.CLAUDE_CODE_SESSION_ID, ctx.ownStart, head); // the queued run is judged as this caller
    console.log(kept || `queued behind PR ${String(error.holder.prs || "?").replace(/^#/, "")} (pid ${error.holder.pid})`);
    cause.queued = true;
    return 0;
  }
  let added = [];
  try {
    let pr = ghJson(["pr", "view", args[0], "--repo", repo, "--json", PR_FIELDS], { cwd: ctx.root });
    Object.assign(cause, { pr: pr.number, head: pr.headRefOid }); require("./own-start").seen(ctx, pr);
    if (cause.fromQueue && pr.state === "MERGED") { console.log(`queued merge ${pr.number}: already merged`); return 0; }
    const now = String(pr.headRefOid);
    if (cause.fromQueue && String(cause.want).toLowerCase() !== now.toLowerCase()) throw new Error(`PR #${pr.number} changed since this merge was asked (${cause.want ? String(cause.want).slice(0, 7) : "no head kept"}, now ${now.slice(0, 7)}): nothing merged; run trickster merge ${pr.number} again`);
    require("./opens-green").openHead(ctx, pr);
    const trusted = trustedBranches(ctx.root), base = pr.baseRefName || trusted.base, into = [...new Set([trusted.base, trusted.live])];
    if (!into.includes(base)) throw new Error(`PR #${pr.number} goes into ${clean(base)}: merge takes a PR into ${into.join(" or ")} only (branches.base and branches.live of origin's config); retarget it to ${trusted.base} on GitHub`);
    // The base's config and template, never the checkout's: the PR's branch could weaken its own gate.
    let gate = baseGate(ctx.root, base);
    const away = AM.guard(ctx, gate, pr); // away: autoMerge, the main conversation, no config or workflow change; away's time up holds
    // #1512, before any gate or push: the dev channel commits on the PR's branch, so never on another author's; then the PR's story
    const dev = publishes(ctx.root, gate.config, base);
    if (dev && !pr.isCrossRepository && !require("./behind-ok").isOwn(ctx, pr)) throw new Error(`PR #${pr.number}: channel "dev" commits the version on ${clean(pr.headRefName)}, which is ${clean(pr.author?.login || "another person")}'s: merge it on GitHub`);
    if (pr.state === "OPEN" && !/^trickster-train\//i.test(String(pr.headRefName))) prStory(ctx.root, gate.config, pr);
    if (pr.isDraft) pr = require("./opens-green").open({ ...ctx, config: gate.config }, repo, pr); // #1282: a reader of a green run opens it, whatever a later gate says
    const github = gate.config.prGate.ci === "github";
    if (github) cause.head = (pr = await require("./bring-in").bringIn(ctx, gate, repo, pr, PR_FIELDS, () => { // #756: behind, cleanly, our own branch: the gates at the old head, then merged in and pushed
      const at = CS.atMerge(ctx.root, repo, gate, base), got = ready(ctx, at, repo, pr, { wait, approved: away || auto, plain: !auto });
      if (auto) require("./auto-merge").mayMerge(ctx, at, pr, got); // #1256 S3: a PR that waits for the owner is pushed nothing
    })).headRefOid;
    const judged = git(ctx.root, "rev-parse", remoteBase(base)); // as baseGate fetched it, before any gate runs
    const route = github ? CI.route(ctx, gate, pr) : { fallback: false };
    console.log(route.line || switchLine(ctx.root, "localGate"));
    const changed = lastChange(ctx.state); if (changed) console.log(changed);
    if (route.skipped) console.log("local gate: off, skipped for this PR (config, workflow or risky path); the required check decides");
    const plain = gate; // #957: what a merge waits for follows the systems `pr` runs
    gate = CS.atMerge(ctx.root, repo, plain, base);
    const own = gate.config; // #1288: main is judged by the base's own checks, without the PR's strict adds
    const got = ready(ctx, gate, repo, pr, { ...route, wait, show: true, approved: away || auto, plain: !auto }), { checks, story, store } = got;
    if (auto) require("./auto-merge").mayMerge(ctx, gate, pr, got); // #978: config and workflow PRs always, a risky PR by day wait
    require("./proof").prepare(gate, route);
    gate = requiring(gate, added = got.added);
    cause.story = story?.id;
    const broken = require("../story/check-invariants").gate(ctx.root, { repo, pr, story }); // a break new on this PR's stories since the last story check
    if (broken) throw new Error(broken);
    if (github && wait && !CS.older(ctx.root, base)) await Full.ensure(ctx, repo, pr, gate.config.prGate.requiredChecks, { minutes: gate.config.prGate.ciWaitMinutes });
    let built; // dev channel, local gate: the one gate runs inside devHead, on the Version commit (#733)
    try {
      if (dev && !(github && !route.fallback)) built = await devHead(ctx, gate, repo, pr, checks, { wait });
      else if (github && !route.fallback) {
        CI.upToDate(ctx, gate, pr);
        await CI.auditHead(ctx, gate, pr, route.files);
      } else await localGate(ctx, gate, pr);
    } catch (error) { redGate(ctx, story, pr, error); throw error; }
    // a publishing dev project: the version commit on the PR's branch, certified, is the head that merges
    const { head, version, carried } = built || (dev ? await devHead(ctx, gate, repo, pr, checks, { wait }) : { head: pr.headRefOid });
    const required = gate.config.prGate.requiredChecks;
    let demanded = required;
    if (github) {
      const current = { ...pr, headRefOid: head };
      // publish already waited for a new version head (not on the fallback); a rerun with the version already present waits here again.
      if (wait && (route.fallback || head === pr.headRefOid)) {
        // fallback: only the required runs this PR has (seen before the gate or now) are demanded, from any workflow
        demanded = route.fallback ? CI.requiredFor(gate, { checks: [...(checks.checks || []), ...(require("./pr-checks").readChecks(ctx, repo, pr.number).checks || [])] }, true) : required;
        await waitChecks(ctx, repo, current, demanded, { minutes: gate.config.prGate.ciWaitMinutes, list: required, fallback: route.fallback });
        if (route.fallback) { // the local gate's verdict holds for that base only
          git(ctx.root, "fetch", "--quiet", "origin", `+refs/heads/${base}:${remoteBase(base)}`);
          if (git(ctx.root, "rev-parse", remoteBase(base)) !== judged) throw new Error("base moved during the wait: run merge again");
        }
      }
      CI.upToDate(ctx, gate, current, { after: true });
      const last = CS.atMerge(ctx.root, repo, plain, base); // read once more: the owner may have changed it during the wait
      gate = requiring(last, strictAdds(last.config.prGate, got.profile));
      results(ctx, repo, CI.finalChecks(ctx, gate, repo, current, { ...route, fallback: false, carry: carried ? required : [] }) /* strict's whole CI list, also beside the base's lanes */, gate.config.prGate.requiredChecks, head);
    } else require("./proof").finalLocal(ctx, gate, repo, pr, head, judged, checks);
    if (story) settleAtHead(ctx, store, story, pr, got.carry); // for the record: nothing reads it here
    if (auto) require("./auto-merge").mayMerge(ctx, gate, { ...pr, headRefOid: head }, got); // #978: the night run may have lapsed during the CI wait; #756: at the head certified (the merge's own Version commit moves it), a head someone else moved still refuses
    if (pr.isDraft) {
      Object.assign(pr, require("./opens-green").open({ ...ctx, config: gate.config }, repo, { ...pr, headRefOid: head }, { required: route.fallback ? demanded : gate.config.prGate.requiredChecks }));
      if (pr.isDraft) throw new Error(`PR ${pr.number}: draft until its check is green; run merge again`);
    }
    require("./main-red").gate(ctx, own, { store, story, pr: { ...pr, headRefOid: head } }); // #1288: main may have turned red during the wait
    mergePr(ctx, repo, pr, head, got); CI.recordMerge(ctx, repo, pr); // #866
    require("../story/check-invariants").refresh(ctx.root, { repo }); // what the merge leaves is known, never blocks the next
    console.log(pr.url || `PR #${args[0]} merged`);
    const untried = require("./design-gate").notTried(ctx.root, { store, config: gate.config, story, base: pr.baseRefName || gate.config.branches.base, head: pr.headRefOid });
    if (untried) console.log(untried);
    if (version) released(ctx, repo, pr, version);
    require("../story/worktree-do").afterMerge(ctx, [{ number: pr.number, head, from: pr.headRefOid }], gate.config); // #877: last, after the tag and the install
    lock.release(); // the watcher never holds the merge lock while it reads GitHub or repairs a story
    try {
      const repaired = require("../story/watcher").tick(store, { cwd: ctx.root, pr: pr.number, repo });
      if (repaired.error) throw new Error(repaired.error);
    } catch (error) { console.log(`Story repair skipped: ${error.message}; run trickster story watch --once`); }
    if (!auto) require("../lib/offers").offer(store, "autoMerge", ctx.caller); return 0;
  } catch (error) {
    error.message = keyed(error.message, added); // #677 C3
    throw error;
  } finally { lock.release(); }
}

/** gh pr merge with a merge commit, pinned to `head` (GitHub refuses a head that moved), the PR's body as the message */
function mergePr(ctx, repo, pr, head, linked) {
  Refusal.stillClear(linked?.store, linked?.story, linked?.changed); // #1151, #1192: a low or a line may have arrived during the wait
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-merge-"));
  try {
    const body = path.join(dir, "body.md");
    fs.writeFileSync(body, pr.body || "");
    try { gh(["pr", "merge", String(pr.number), "--repo", repo, "--merge", "--match-head-commit", head, "--body-file", body], { cwd: ctx.root }); } catch (error) {
      let now = {}; // #1484: GitHub may answer with an error after it took the merge: the PR says what happened
      try { now = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", "headRefOid,state"], { cwd: ctx.root }); } catch (unread) { error.message += `; the PR could not be read again: ${unread.message}`; }
      if (now.state !== "MERGED" || now.headRefOid !== head) throw error; // another head: somebody else's merge
    }
    require("../story/steps-merge").noteMerge(ctx.root, ctx.config, pr.number, process.env.CLAUDE_CODE_SESSION_ID); // #1256 value 8
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** The dev channel after its merge: tag v<version>, then the dev pin moves the main checkout (docs/specs/dev-pin.md) */
function released(ctx, repo, pr, version) {
  tagMerge(ctx, repo, pr.number, version);
  try { require("../install/latest").afterMerge(ctx.root, { version, base: pr.baseRefName || ctx.config.branches.base }); } catch (error) {
    console.log(`Update skipped: ${error.message}; run /trickster:update`);
  }
}

module.exports = { main: (args, cwd = process.cwd(), from = {}) => require("../lib/causes").withCause(cwd, { command: "merge", ...from }, (cause) => require("./merge-queue").around(args, cwd, cause, main, (more, session, own, want) => module.exports.main(more, cwd, { fromQueue: true, session, own, want }))), ready, mergePr, released, hasFact };
