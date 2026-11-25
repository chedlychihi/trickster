const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { cleanState } = require("../lib/retention");
const { writeJson } = require("../lib/artifacts");
const { isApproved, approve } = require("./approval");
const { changedFiles, makePlan } = require("./plan");
const { fingerprint, cacheFor } = require("./cache");
const { runLane } = require("./runner");
const { screenshotLane } = require("./screenshots");
const { linkedStory } = require("../ship/story");
const { context, source } = require("../ship/context");
const { cheapGates } = require("../checks/cheap-gates");
const Status = require("../ship/status");
const { appendRun } = require("../lib/runs");

function options(args) {
  const result = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--all") result.all = true;
    else if (args[i] === "--light") result.light = true;
    else if (args[i] === "--story" && args[i + 1] && !args[i + 1].startsWith("--")) result.story = args[++i];
    else if (args[i] === "--lane" && args[i + 1] && !args[i + 1].startsWith("--")) result.lane = args[++i];
    else throw new Error(`unknown or incomplete check option ${args[i]}`);
  }
  if (result.all && result.lane) throw new Error("choose --all or --lane <name>");
  if (result.light && (result.all || result.lane)) throw new Error("choose --light, --all or --lane <name>");
  return result;
}

async function lanes(ctx, plan) {
  const { root, config, state, trust } = ctx;
  const pass = config.env.pass;
  const cache = cacheFor(trust, config.state.retentionDays);
  cleanState(state, config.state);
  const results = [];
  for (const lane of plan.lanes) {
    // Approval precedes even a cache hit, so an unapproved changed command cannot borrow a green result.
    const approved = await approve(trust, lane.command, { pass, lane: lane.name });
    let result;
    if (!approved) result = { name: lane.name, status: "red", reason: "unapproved", seconds: 0, attempts: [] };
    else {
      const hash = lane.cache ? fingerprint(root, lane) : null;
      if (!plan.noCache && lane.cache && cache.has(lane.name, hash)) result = { name: lane.name, status: "skipped", reason: "cached", seconds: 0 };
      else {
        console.log(`${lane.name}: running ${lane.command}`);
        result = await runLane(root, lane, { trust, pass });
        // A lane may rewrite its own inputs; only cache the source that was actually tested.
        cache.save(lane.name, hash, lane.cache && result.status === "green" && hash === fingerprint(root, lane));
      }
    }
    results.push(result);
    console.log(`${lane.name}: ${result.status}${result.reason ? ` ${result.reason}` : ""} (${result.seconds.toFixed(3)}s)`);
  }
  writeJson(path.join(state, "checks", `${Date.now()}-${randomUUID()}.json`), { at: new Date().toISOString(), lanes: results });
  return results;
}

// prGate.localCheck is trickster's own check (these two forms) or a custom command run after the lanes; any other form
// of `trickster check` as the custom command would run the check inside itself.
const DEFAULT_CHECK = /^trickster check(?: --light)?$/;
const SELF_CHECK = /^\s*(?:npx(?:\.cmd)?\s+)?(?:\S*[\\/])?trickster(?:\.js|\.cmd)?\s+check(?:\s|$)/i;

async function runCheck(ctx, opts = {}, { post = true } = {}) {
  const localCheck = ctx.config.prGate.localCheck;
  if (!DEFAULT_CHECK.test(localCheck) && SELF_CHECK.test(localCheck))
    throw new Error(`prGate.localCheck ${JSON.stringify(localCheck)} runs trickster check inside the check: use "trickster check" or a custom command`);
  const started = Date.now();
  const before = source(ctx.root);
  let names = [], code = 1, certified = false;
  try {
    if (opts.all) {
      const selected = makePlan(ctx.config, [], opts).lanes;
      names = selected.map((lane) => lane.name);
      const refused = [];
      for (const lane of selected) if (!await approve(ctx.trust, lane.command, { pass: ctx.config.env.pass, lane: lane.name })) {
        console.log(`${lane.name}: red unapproved`);
        refused.push({ name: lane.name, status: "red", reason: "unapproved", seconds: 0, attempts: [] });
      }
      if (refused.length) {
        writeJson(path.join(ctx.state, "checks", `${Date.now()}-${randomUUID()}.json`), { at: new Date().toISOString(), lanes: refused });
        return { code, sha: before.sha, lanes: names };
      }
    }
    const files = opts.lane ? [] : changedFiles(ctx.root, opts.base || ctx.config.branches.base);
    const plan = makePlan(ctx.config, files, opts);
    names = plan.lanes.map((lane) => lane.name);
    if (plan.docsOnly) console.log("docs-only plan: no lanes");
    if (!opts.lane && !cheapGates(ctx, files, opts)) return { code, sha: before.sha, lanes: names };
    const custom = !opts.lane && !plan.docsOnly && !DEFAULT_CHECK.test(ctx.config.prGate.localCheck);
    const checked = [...plan.lanes];
    if (custom) checked.push({ name: "local-check", command: localCheck });
    if (custom) names.push("local-check");
    const approved = plan.lanes.every((lane) => isApproved(ctx.trust, lane.command, ctx.config.env.pass))
      && (!custom || isApproved(ctx.trust, ctx.config.prGate.localCheck, ctx.config.env.pass));
    const saved = approved && !before.dirty && !opts.all && !opts.lane && Status.reusable(ctx, before.sha, checked);
    if (saved) console.log(`Reused green check of ${before.sha}`);
    else {
      const results = await lanes(ctx, plan);
      if (custom && !results.some((item) => item.status === "red")) {
        const result = await runLane(ctx.root, { name: "local-check", command: ctx.config.prGate.localCheck }, { trust: ctx.trust, pass: ctx.config.env.pass });
        results.push(result); console.log(`local-check: ${result.status}`);
      }
      if (results.some((item) => item.status === "red")) return { code, sha: before.sha, lanes: names };
      if (!opts.lane && !plan.docsOnly && ctx.config.ui?.screenshotLane) {
        const { store, story } = linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch });
        const shots = await screenshotLane(ctx, store, story, { base: opts.base || ctx.config.branches.base });
        if (shots?.status === "red") return { code, sha: before.sha, lanes: names };
      }
    }
    const after = source(ctx.root);
    if (after.sha !== before.sha || after.dirty !== before.dirty) throw new Error("check source changed while running (HEAD or working tree); run check again");
    if (!before.dirty && !opts.lane) {
      Status.save(ctx, before.sha, checked);
      certified = true;
      // GitHub refuses a status for a commit it lacks (422): an unpushed HEAD is certified here and ship posts it.
      if (post && Status.pushed(ctx, before.sha)) Status.post(ctx, before.sha);
      else if (post) console.log("Check green: certified locally; ship posts it");
    } else console.log("Check passed on uncommitted changes or one lane; HEAD not certified");
    code = 0;
    return { code, sha: before.sha, lanes: names };
  } finally {
    if (code !== 0 && !certified) Status.invalidate(ctx, before.sha);
    appendRun(ctx, "check", { sha: before.sha, lanes: names, status: code === 0 ? "green" : "red", started });
  }
}

async function main(args, cwd = process.cwd()) {
  return (await runCheck(context(cwd), options(args))).code;
}

module.exports = { main, runCheck };
