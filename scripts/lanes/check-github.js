// A builder's end check on GitHub (#956): the same proof at the pushed commit, without a local lane or heavy slot.
const { context, source, git, requireRepo, baseGate } = require("../ship/context");
const { gh, ghJson } = require("../lib/gh");
const { linkedStory } = require("../ship/story");
const { appendRun } = require("../lib/runs");
const { draftTitle, workBranchProblem, clip, AGAIN } = require("./check-github-rules");
const { cheapGates } = require("../checks/cheap-gates");
const { changedFiles } = require("./plan");

async function run(ctx, opts, { staticGreen, testsHere }) {
  const trusted = require("../lib/config-base").loadBaseConfig(ctx.root);
  const started = Date.now(), base = opts.base || trusted.branches.base;
  opts = { ...opts, base };
  const gatesGreen = async () => (await staticGreen(ctx, opts)) && cheapGates(ctx, changedFiles(ctx.root, base), { story: opts.story, base });
  let sha = source(ctx.root).sha, code = 1, reason = "GitHub check", lanes = [], testedBase, partsOpen = false, answer, red;
  const stop = (status, text) => { code = status; reason = text; console.error(clip(text)); return code; };
  try {
    const { story, store } = linkedStory(ctx.root, ctx.config, { id: opts.story });
    partsOpen = Boolean(story && require("../story/steps-ship").openPart(story));
    const problem = workBranchProblem({ branch: ctx.branch, storyBranch: story?.link?.branch,
      protectedBranches: require("../lib/branches").branches(trusted).protected, dirty: source(ctx.root).dirty });
    if (problem) return stop(1, problem);
    if (!(await gatesGreen())) return stop(1, "End check red before push");
    const BO = require("../ship/behind-ok");
    const keep = BO.enabled(ctx.root, ctx.config) && BO.behindOk(ctx, { base, head: "HEAD" });
    if (keep?.ok) console.log(`behind ${base}: kept as is (clean merge, base ${keep.since.slice(0, 7)})`);
    let sync;
    try { sync = keep?.ok ? {} : require("../ship/base").syncBase(ctx.root, base); }
    catch (error) { return stop(3, `Base not reachable: ${error.message}; ${AGAIN}`); }
    const beforeSync = sha;
    sha = source(ctx.root).sha;
    if (sync.conflicts) return stop(1, `Conflict with origin/${base}: ${sync.conflicts.join(", ")}; resolve, commit, run again`);
    if (sha !== beforeSync) {
      Object.assign(ctx, context(ctx.root));
      if (!(await gatesGreen())) return stop(1, "End check red after bringing in the base");
    }
    const gate = baseGate(ctx.root, base, { fetch: false });
    if (gate.config.prGate.ci !== "github") return stop(3, `The base's prGate.ci changed; ${AGAIN}`);
    let required = gate.config.prGate.requiredChecks;
    testedBase = git(ctx.root, "rev-parse", `refs/remotes/origin/${base}`);
    const repo = requireRepo(ctx);
    try { gh(["auth", "status"], { cwd: ctx.root }); }
    catch (error) { return stop(3, `GitHub not reachable: ${error.message}; ${AGAIN}`); }
    const CS = require("../lib/ci-systems"); // #957: a draft runs the systems of `build`
    if (!CS.older(ctx.root, base)) {
      try { required = CS.apply(gate, CS.readVariable(ctx.root, repo), "build").config.prGate.requiredChecks; }
      catch (error) { return stop(3, `${error.message}; ${AGAIN}`); }
    }
    if (source(ctx.root).sha !== sha || source(ctx.root).dirty) return stop(1, "HEAD or tree changed before the push; commit, run again");
    try { git(ctx.root, "push", "--set-upstream", "origin", `${sha}:refs/heads/${ctx.branch}`); }
    catch (error) { return stop(1, `Push refused: ${error.message}`); }
    testsHere(ctx, base);
    try {
      const profile = require("../lib/profile").profileAt(ctx, { config: gate.config, story, files: changedFiles(ctx.root, base), settings: require("../ship/settings-diff").ofWork(ctx.root, base) });
      console.log(require("../ship/profile-gate").lineOf(profile));
      const find = () => ghJson(["pr", "list", "--repo", repo, "--state", "open", "--head", ctx.branch, "--base", base,
        "--json", "number,url,headRefName,isCrossRepository,isDraft,labels", "--limit", "100"], { cwd: ctx.root })
        .find((one) => one.headRefName === ctx.branch && !one.isCrossRepository);
      let pr = find();
      if (!pr) {
        const serial = require("../ship/proof").serialLabel(ctx, repo, profile);
        const ref = require("../story/clone").refOf(story.id, store.clone());
        const { strict } = require("../lib/commit-words").unseen(require("../lib/main-checkout").mainCheckout(ctx.root) || ctx.root, { subject: story.title });
        try { gh(["pr", "create", "--repo", repo, "--head", ctx.branch, "--base", base, "--draft", "--title", draftTitle(ref, story.title, strict),
          "--body", "A builder works on this story.", ...(serial ? ["--label", serial] : [])], { cwd: ctx.root }); }
        catch (error) { if (!/already exists/i.test(error.message)) throw error; }
        pr = find();
      }
      if (!pr?.number) throw new Error("GitHub did not return the open PR number");
      if (pr.isDraft) {
        const View = require("../story/view"), view = View.readView(store.dir);
        View.writeView(store.dir, { ...view, prs: { ...view.prs, [pr.number]: { state: "OPEN", branch: ctx.branch, draft: true } } });
      }
      require("../ship/proof").label(ctx, repo, pr, profile);
      const verdict = await require("./check-github-wait").wait(ctx, { repo, pr, sha, required });
      code = verdict.code; reason = verdict.state; lanes = required;
      if (["green", "red"].includes(verdict.state)) answer = verdict.state;
      red = verdict.red;
      if (answer === "red" && ctx.cause) ctx.cause.redFiles = red?.length ? red.map((one) => one.file || one.lane) : required;
      if (code === 0) console.log(`Check green on GitHub at ${sha.slice(0, 9)} ${pr.url || ""}`);
      return code;
    } catch (error) { return stop(3, `GitHub not reachable: ${error.message}; ${AGAIN}`); }
  } finally {
    appendRun(ctx, "check", { sha, lanes, started, status: code === 0 ? "green" : code === 3 ? "stopped" : "red", reason, story: opts.story, red,
      extra: { story: opts.story, on: "github", partsOpen, ...(answer ? { answer } : {}), ...(opts.part ? { part: opts.part } : {}), ...(testedBase ? { base: testedBase } : {}) } });
  }
}

module.exports = { ...require("./check-github-rules"), run };
