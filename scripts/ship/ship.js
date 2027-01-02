// `trickster ship`: pushes the branch and opens or updates its PR from the template.
const fs = require("node:fs");
const path = require("node:path");
const { context, source, git, template, requireRepo, baseGate } = require("./context");
const { checkBody, healBody } = require("../hooks/pr-format");
const { withTurn } = require("./queue");
const { syncBase } = require("./base");
const { linkedStory, fixStory, shipRank } = require("./story");
const { runCheck } = require("../lanes/check");
const { changedFiles } = require("../lanes/plan");
const { auditChanged } = require("./merge-gate");
const { unapprovedLanes, unapprovedText } = require("../lanes/unapproved");
const { post } = require("./status");
const { appendRun, read: readRuns } = require("../lib/runs");
const { gh, ghJson } = require("../lib/gh");
const { readChecks, report } = require("./pr-checks");
const { results } = require("./ci-result");
const { refOf, prTitle, ruledTitle } = require("../story/clone");
const { isProtected } = require("../lib/branches");
const { acquireHeavy, waiting } = require("../lib/heavy-slot");
const { cheapGates } = require("../checks/cheap-gates");

function options(args) {
  const result = {};
  for (let at = 0; at < args.length; at += 1) {
    const key = args[at].replace(/^--/, "");
    if (!["title", "body", "story", "base", "part"].includes(key) || !args[at].startsWith("--") || !args[at + 1] || args[at + 1].startsWith("--"))
      throw new Error(`unknown or incomplete ship option ${args[at]}`);
    if (Object.hasOwn(result, key)) throw new Error(`duplicate ship option --${key}`);
    result[key] = args[++at];
  }
  if (!result.title || !result.body) throw new Error('ship --title "<title>" --body <file> [--story <id>] [--base <branch>] [--part <letters>]');
  return result;
}
async function ship(ctx, opts) {
  const started = Date.now();
  let code = 1, sha = source(ctx.root).sha, lanes = [], reason, shippedPr, draft, opensGreen;
  let said = "", held = false;
  const stop = (exit, line) => { code = exit; said = line; console.error(line); return exit; };
  // The In flight band's steps: sync, then the check's lanes, then push and PR, written into the
  // check record (check-record.js keeps ctx.steps and its writer)
  const steps = [{ name: "sync", status: "running", startedAt: new Date().toISOString() }, { name: "push", status: "waiting" }, { name: "PR", status: "waiting" }];
  const step = (name, status) => {
    const one = steps.find((entry) => entry.name === name), now = Date.now();
    Object.assign(one, status === "running" ? { status, startedAt: new Date(now).toISOString() } : { status, seconds: one.startedAt ? Math.round((now - Date.parse(one.startedAt)) / 1000) : 0 });
    ctx.recordWrite?.();
  };
  // The unapproved lanes stop the ship before a lane runs or anything is pushed; agents report the list, never approve.
  const unapproved = (base) => {
    if (ctx.config.prGate.ci === "github") return null;
    const rows = unapprovedLanes(ctx, { light: true, base });
    if (rows.length) reason = "unapproved";
    return rows.length ? stop(5, unapprovedText(rows, ctx.root)) : null;
  };
  try {
    if (!ctx.branch || isProtected(ctx.config, ctx.branch)) return stop(2, `Never ship ${ctx.branch || "a detached HEAD"}; use a work branch`);
    const dirty = source(ctx.root).dirty;
    if (dirty) {
      const untracked = dirty.split(/\r?\n/).filter((line) => line.startsWith("?? ")).map((line) => line.slice(3));
      const lines = ["Ship needs a clean working tree; commit or remove changes first"];
      if (untracked.length) lines.push("Untracked files:", ...untracked, "For each file: commit it, or add it to .gitignore.");
      return stop(2, lines.join("\n"));
    }
    const bodyFile = path.resolve(ctx.root, opts.body);
    let body = fs.readFileSync(bodyFile, "utf8");
    // Self-heal (#228): the template's own lines left in the body are dropped, written back so a re-run changes nothing
    const healed = (text) => {
      const next = healBody(body, text);
      if (next !== body) { fs.writeFileSync(bodyFile, next); body = next; console.log("PR body: template placeholder lines dropped"); }
      return checkBody(body, text);
    };
    const format = healed(template(ctx.root, ctx.config));
    if (!format.ok) return stop(2, format.errors.join("\n"));
    const linked = linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch });
    if (!linked.story && !opts.story) linked.story = fixStory(ctx.root, ctx.config, ctx.branch, opts.title);
    const wait = linked.story && require("../story/on-top").waits(linked.store, linked.story.id); // #1273: built on an unmerged story
    if (wait) { held = true; return stop(2, wait); } // waiting is no failure: no ship row
    // #1180: a story reopened over its merged PR ships again, from its own branch only
    const reopened = Boolean(linked.story?.link?.pr) && linked.story.reopenedPr === linked.story.link.pr && !linked.story.resolution;
    const takenBy = (match) => linked.store.read().items.find((one) => one.id !== linked.story.id && match(one.link || {}));
    if (reopened) {
      const { id, link } = linked.story, holder = takenBy((other) => other.branch === ctx.branch);
      if (holder) return stop(2, `${ctx.branch} is linked to #${holder.id}: one branch, one story; ship #${id} from a branch of its own`);
      if (link.branch !== ctx.branch)
        return stop(2, `#${id} was reopened and is linked to ${link.branch ? `branch ${link.branch}, not ${ctx.branch}` : "no branch"}; run trickster story set ${id} --branch ${ctx.branch}, then ship again`);
    }
    if (linked.story?.link?.pr && !reopened) {
      const { readFacts } = require("../story/facts");
      const merged = linked.story.resolution?.pr || readFacts(linked.store.factsFile).facts.some((fact) => fact.kind === "merged" && require("../story/sync").localIdOf(fact, linked.store.clone()) === linked.story.id && fact.data?.pr === linked.story.link.pr)
        || require("../story/view").readView(linked.store.dir).prs?.[linked.story.link.pr]?.state === "MERGED";
      if (merged && linked.story.specsPr !== linked.story.link.pr) return stop(2, require("../story/links").samePr(linked.story, 0).replace(/Put the rest.*/, (step) => (linked.story.stage !== "done" ? step : `#${linked.story.id} is Done. A red main's repair is always a new story, never this one reopened: trickster story add "Main is green again" --kind fix --repair, then build it on a new branch`)));
    }
    const base = opts.base || ctx.config.branches.base;
    const early = unapproved(base);
    if (early) return early;
    const BO = require("./behind-ok"); // #866: a head behind cleanly keeps its CI run and reviews: no merge-in
    const keep = BO.behindOk(ctx, { base, head: "HEAD" });
    if (keep.ok && keep.behind) console.log(`behind ${base}: kept as is (clean merge, ${keep.files} files of this branch, base ${keep.since.slice(0, 7)})`);
    const sync = keep.ok ? { behind: 0 } : syncBase(ctx.root, base);
    sha = source(ctx.root).sha;
    if (sync.conflicts) require("../story/retro-record").recordFor(ctx, [{ signal: "merge-conflict", subject: base, cause: `ship stopped: conflict with origin/${base}`, evidence: sync.conflicts.join(", "), by: "ship" }], { story: opts.story });
    if (sync.conflicts) return stop(3, `Conflict with origin/${base}: ${sync.conflicts.join(", ")}. Resolve the merge, then ship again`);
    Object.assign(ctx, context(ctx.root));
    step("sync", "green");
    // Files changed but never declared (story #742): another in-flight story declares one: stop before any lane or push
    const undeclared = linked.story ? require("../story/overlap").undeclaredChanges(linked.store, linked.story.id, changedFiles(ctx.root, base), { tree: ctx.root }) : { lines: [], warnings: [], notes: [] };
    require("../story/overlap").mainChanged(ctx.root, base, ctx.config).forEach((line) => console.log(line));
    undeclared.warnings.forEach((line) => console.error(`Warning: ${line}`));
    undeclared.notes.forEach((line) => console.log(line));
    if (undeclared.lines.length && ctx.config.planner?.overlap === "warn") undeclared.lines.forEach((line) => console.error(`Warning: ${line}`));
    else if (undeclared.lines.length) return stop(2, undeclared.lines.join("\n"));
    ctx.steps = steps;
    const currentFormat = healed(template(ctx.root, ctx.config));
    if (!currentFormat.ok) return stop(2, currentFormat.errors.join("\n"));
    if (isProtected(ctx.config, ctx.branch)) return stop(2, `Never ship protected branch ${ctx.branch}`);
    const merged = unapproved(base);
    if (merged) return merged;
    // Audit first (#228): a new audit finding in a file the branch changes stops the ship before any lane, nothing pushed
    // Both routes (#748): on github the audit would otherwise first show at merge, after CI and review
    const github = ctx.config.prGate.ci === "github";
    const profile = require("./profile-gate").printAt(ctx, { base, story: opts.story, files: () => changedFiles(ctx.root, base) }); // #677 P9
    // The merge gate's inputs: the base's config, a head lane credited only when approved. No base config (the install PR): its own
    let gate;
    try { gate = baseGate(ctx.root, base, { fetch: false }); } catch { gate = { config: ctx.config, install: true }; }
    opensGreen = gate.config.prGate.ci === "github" && !gate.install && base === gate.config.branches.base;
    const row = readRuns(path.join(ctx.state, "runs.jsonl")).some((one) => one.kind === "check" && one.status === "green" && one.sha === sha && one.branch === ctx.branch && !one.dirty);
    if (!row) { // #1002: no green end check at this head: the cheap known reds stop the ship first
      const mech = require("../checks/mechanical").step(ctx.root, changedFiles(ctx.root, base));
      if (mech.reds.length) { reason = "mechanical"; return stop(4, ["Mechanical check red:", ...mech.reds.map((text) => `- ${text}`)].join("\n")); }
    }
    const { blocked } = await auditChanged(ctx, gate, { dir: ctx.root, base, files: changedFiles(ctx.root, base) });
    if (blocked.length) { reason = "audit"; return stop(4, ["Audit red: doctor --audit finds new problems in files this branch changes:", ...blocked.map((one) => `- ${one.text}`)].join("\n")); }
    const { store, story } = linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch, spec: true });
    const old = story && require("../checks/old-tests").settle({ root: ctx.root, store, item: story, base, parts: require("../checks/old-tests").shipParts(story, opts.part) }); // #1208: before any lane or push
    if (old?.note) console.log(old.note);
    if (old?.refusals.length) return stop(4, ["Old tests still call what the spec removes:", ...old.refusals.map((text) => `- ${text}`), ...(old.hint ? ["A part's ship: add --part <letter>"] : [])].join("\n"));
    const words = require("../lib/ui-targets").wordsRefusal(ctx.root, { story, config: gate.config, base, head: sha }); // #973
    if (words) return stop(4, words);
    if (story && gate.config.ui) { // #1086 value 3: before any lane or push
      const ask = require("../lib/after-picture").shipAsk(ctx.root, store, { id: story.id, base, head: sha, config: gate.config, bodyFile });
      if (ask) return stop(4, ask);
      body = fs.readFileSync(bodyFile, "utf8");
      const written = healed(template(ctx.root, ctx.config));
      if (!written.ok) return stop(2, written.errors.join("\n"));
    }
    let checked;
    try {
      if (!row) {
        const early = await require("../checks/early-tests").run(ctx, { base });
        if (early.length) return stop(4, early.join("\n"));
      }
      if (github) {
        checked = { code: cheapGates(ctx, changedFiles(ctx.root, base), { story: opts.story, base }) ? 0 : 1, lanes: [] };
      } else {
        const slot = await acquireHeavy({ job: "ship-check", story: story?.id ?? opts.story ?? "-",
          clone: ctx.trust, branch: ctx.branch, rank: shipRank(store, story), heavySlots: ctx.config.heavySlots, root: ctx.root });
        process.env.TRICKSTER_HEAVY_HELD = String(process.pid); // a `trickster check` the lanes start takes no second slot
        try { checked = await runCheck(ctx, { light: true, shown: true, story: opts.story, base, failFast: true }, { post: false }); }
        finally { delete process.env.TRICKSTER_HEAVY_HELD; await slot.release(); }
      }
    } catch (error) { return stop(4, `Light check red: ${error.message}`); }
    lanes = checked.lanes;
    if (checked.code) return stop(4, "Light check red; fix it and ship again");
    if (source(ctx.root).sha !== sha || source(ctx.root).dirty) return stop(4, "HEAD or working tree changed after the light check");
    const repo = requireRepo(ctx);
    // gh's login first: a push whose PR step then fails leaves a pushed branch with no PR and no status
    try { gh(["auth", "status"], { cwd: ctx.root }); } catch (error) { return stop(1, `gh is not logged in or unreachable (${error.message}); run gh auth login, then ship again`); }
    // Match our branch in this repository even while GitHub reports a stale head SHA after the push.
    const find = () => ghJson(["pr", "list", "--repo", repo, "--state", "open", "--head", ctx.branch, "--base", base,
      "--json", "number,url,headRefName,headRefOid,state,isCrossRepository,isDraft,labels,body", "--limit", "100"], { cwd: ctx.root })
      .find((one) => one.headRefName === ctx.branch && !one.isCrossRepository);
    const open = reopened && find();
    const other = open && takenBy((link) => link.pr === open.number);
    if (other) return stop(2, `PR #${open.number} of ${ctx.branch} is linked to #${other.id}: one PR, one story; ship #${linked.story.id} from a branch of its own`);
    const secret = require("./pr-text").secretsIn(opts.title, bodyFile); if (secret) { reason = "secret"; return stop(4, secret); }
    step("push", "running");
    git(ctx.root, "push", "--set-upstream", "origin", `${sha}:refs/heads/${ctx.branch}`);
    step("push", "green"); step("PR", "running");
    let pr = find();
    const ref = story && refOf(story.id, store.clone());
    const title = ref ? ruledTitle(ctx.root, prTitle({ id: story.id, title: opts.title }, store.clone()), ref) : opts.title;
    let created = false; // a draft this ship makes has its title and body already
    if (!pr) {
      try {
        const create = (more) => gh(["pr", "create", "--repo", repo, "--head", ctx.branch, "--base", base, "--title", title, "--body-file", bodyFile, ...more], { cwd: ctx.root });
        try { create(opensGreen ? ["--draft"] : []); }
        catch (error) { if (!/draft pull requests are not supported/i.test(error.message)) throw error; create([]); } // such a repository opens at once
        created = true;
      } catch (error) { if (!/already exists/i.test(error.message)) throw error; }
      pr = find();
    }
    if (!pr?.number || !pr.url) throw new Error("GitHub did not return the open PR number and URL");
    try { require("./pr-text").sendText(ctx, { repo, pr, title, bodyFile, created }); }
    catch (error) { return stop(1, `PR text edit failed: ${error.message}; ship again`); }
    try { if (github) require("./proof").label(ctx, repo, pr, profile); }
    catch (error) { return stop(1, `PR label edit failed: ${error.message}; ship again`); }
    if (pr.isDraft) {
      if (opensGreen) {
        try { require("./opens-green").fullRun(ctx, repo, pr, gate, base); }
        catch (error) { return stop(1, `full check label failed: ${error.message}; trickster merge asks for the run again`); }
        pr = require("./opens-green").open({ ...ctx, config: gate.config }, repo, { ...pr, headRefOid: sha }, { store, shipping: true });
      } else {
        try { gh(["pr", "ready", String(pr.number), "--repo", repo], { cwd: ctx.root }); pr.isDraft = false; }
        catch (error) { return stop(1, `Draft PR ready failed: ${error.message}; ship again`); }
        try { if (github) require("./opens-green").fullRun(ctx, repo, pr, gate, base); }
        catch (error) { return stop(1, `full check label failed: ${error.message}; trickster merge asks for the run again`); }
      }
    }
    shippedPr = pr.number; draft = Boolean(pr.isDraft);
    // Seen open before the facts: the link rule lets a reopened story take only an observed open PR (#1180)
    const View = require("../story/view"), view = View.readView(store.dir);
    View.writeView(store.dir, { ...view, prs: { ...view.prs, [pr.number]: { state: "OPEN", branch: ctx.branch, draft: Boolean(pr.isDraft) } } });
    if (!github) post(ctx, sha);
    let kinds = {}; // the BASE's list sorts the checks (A7); unread (an install PR, base not fetched): today's text, no mark
    try { kinds = { repo, list: baseGate(ctx.root, base).config.prGate.requiredChecks }; } catch { kinds = {}; } // the merge decides
    const checks = readChecks(ctx, repo, pr.number);
    report(checks, ctx.config.prGate?.requiredChecks || [], kinds);
    if (github) results(ctx, repo, checks, kinds.list, sha);
    if (story) {
      for (const kind of ["pr", "shipped"]) {
        const recorded = store.record({ story: refOf(story.id, store.clone()), kind, by: "ship", data: { pr: pr.number, branch: ctx.branch } });
        if (recorded.error) throw new Error(recorded.error);
      }
      require("../hooks/review-gate").settle({ root: ctx.root, store, now: Date.now() }, story.id, sha, "check"); // #1490: a yes held for want of the PR fact counts now; never throws
    }
    step("PR", "green");
    require("./drawings").shipDrawings(ctx.root, base); // #1252: last, as a slow hook of the project may take minutes; never stops the ship
    console.log(pr.url); require("../story/retro-log").shipLines(story, changedFiles(ctx.root, base), ctx.config).forEach((line) => console.log(line)); if (pr.isDraft && opensGreen && !pr.part) console.log("draft until its check is green"); code = 0; return code;
  } finally {
    for (const one of steps) if (["running", "waiting"].includes(one.status)) one.status = one.status === "running" ? "red" : "skipped";
    ctx.recordWrite?.(); if (!held) appendRun(ctx, "ship", { sha, lanes, status: code === 0 ? "green" : "red", reason, started, story: opts.story, extra: opensGreen && shippedPr ? { pr: shippedPr, draft } : {}, red: [{ lane: ctx.redLanes?.[0] || "ship", text: said.split("\n")[0].trim() }] });
      if (code === 0 && opts.story) askMerge(ctx.root, opts.story); if (code === 0) require("./review-refusal").sayOwed(ctx, opts.story, sha); }
}
/** #1256 value 7: on the local route the approval ships and the merge follows the ship */
function askMerge(root, story) {
  try {
    const store = require("../story/store").openStore(root);
    require("./auto-next").startMerge(root, store, Number(String(story).replace(/^[a-z]-/, "")));
  } catch (error) { console.log(`merge not started: ${error.message.split("\n")[0]}`); }
}
/** `ship --queue` (#375): this clone's ships waiting for a heavy slot, in the order they take it */
async function queueText(ctx) {
  const rows = await waiting(ctx.trust);
  const time = (at) => new Date(at).toTimeString().slice(0, 5);
  console.log(rows.length ? rows.map((row) => `${row.branch}  story ${row.story}  rank ${row.rank ?? "-"}  waiting since ${time(row.at)}`).join("\n") : "No ship waits for a heavy slot in this clone");
  return 0;
}
async function main(args, cwd = process.cwd(), cause) {
  if (args[0] === "--queue") return queueText(context(cwd));
  let opts;
  try { opts = options(args); } catch (error) { console.error(error.message); return 2; }
  const ctx = context(cwd);
  console.log(require("../lib/switches").switchLine(ctx.root, "localGate"));
  ctx.cause = cause;
  cause.story = opts.story;
  return withTurn(ctx, () => ship(ctx, opts));
}

module.exports = { main: (args, cwd = process.cwd()) => require("../lib/causes").withCause(cwd, { command: "ship" }, (cause) => main(args, cwd, cause)) };
