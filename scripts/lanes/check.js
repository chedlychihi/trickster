// `trickster check`: plans the lanes of a change, runs them, records and prints the result.
const { cleanState } = require("../lib/retention");
const { isApproved, approve } = require("./approval");
const { DEFAULT_CHECK, unapprovedLanes, unapprovedText } = require("./unapproved");
const { changedFiles, makePlan } = require("./plan");
const { cacheFor, runCachedLane } = require("./cache");
const { runLane } = require("./runner");
const { shortTempEnv } = require("./short-temp");
const { screenshotLane } = require("./screenshots");
const { linkedStory } = require("../ship/story");
const { context, source } = require("../ship/context");
const { cheapGates } = require("../checks/cheap-gates");
const { recordBuilt } = require("../checks/tool-facts");
const Status = require("../ship/status");
const { appendRun } = require("../lib/runs");
const { checkRecord } = require("./check-record");
const { slowestLine } = require("./slowest");
const { cpuCap, capWarning, capReason } = require("../lib/cpu");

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

async function lanes(ctx, plan, { failFast = false, times = [] } = {}) {
  const { root, config, trust } = ctx;
  const pass = config.env.pass;
  const env = shortTempEnv(process.env, { enabled: config.runtime.shortTemp }); // #636: TEMP/TMP short form on win32
  const cache = cacheFor(trust, config.state.retentionDays);
  const run = checkRecord(ctx, plan);
  const cap = cpuCap();
  if (cap.capped) console.log(capWarning(cap));
  try { for (const [index, lane] of plan.lanes.entries()) {
    run.poll();
    if (run.signal.aborted) break;
    // #228: the ship's check stops at its first red lane; the lanes after it are named, never run
    if (failFast && run.record.lanes.some((one) => one.status === "red")) { run.end(index, { name: lane.name, status: "unrun", seconds: 0, reason: "an earlier lane is red" }); continue; }
    run.start(index);
    // Approval precedes even a cache hit, so an unapproved changed command cannot borrow a green result.
    const approved = await approve(trust, lane.command, { pass, lane: lane.name, root, testGlob: lane.testGlob });
    let result;
    if (!approved) result = { name: lane.name, status: "red", reason: "unapproved", seconds: 0, attempts: [] };
    else {
      console.log(`${lane.name}: running ${lane.command}`);
      result = await runCachedLane(root, lane, { trust, pass, env, cache, noCache: plan.noCache, signal: run.signal, onTail: (lines) => run.tail(index, lines) });
    }
    if (cap.capped && result.reason) result.reason = capReason(result.reason, cap);
    if (result.fileTimes) { times.push(result.fileTimes); delete result.fileTimes; }
    run.end(index, result);
    console.log(`${lane.name}: ${result.status}${result.reason ? ` ${result.reason}` : ""} (${result.seconds.toFixed(3)}s)`);
  } } finally { run.close(); }
  if (run.signal.aborted) console.log("Stopped from the dashboard");
  return run.record.lanes;
}

// Any other form of `trickster check` as prGate.localCheck would run the check inside itself.
const SELF_CHECK = /^\s*(?:npx(?:\.cmd)?\s+)?(?:\S*[\\/])?trickster(?:\.js|\.cmd)?\s+check(?:\s|$)/i;

async function runCheck(ctx, opts = {}, { post = true } = {}) {
  cleanState(ctx.state, ctx.config.state);
  const localCheck = ctx.config.prGate.localCheck;
  if (!DEFAULT_CHECK.test(localCheck) && SELF_CHECK.test(localCheck))
    throw new Error(`prGate.localCheck ${JSON.stringify(localCheck)} runs trickster check inside the check: use "trickster check" or a custom command`);
  const started = Date.now();
  const before = source(ctx.root);
  const times = [];
  let names = [], code = 1, certified = false, stopped = false, reason, results = [];
  try {
    const unapproved = unapprovedLanes(ctx, opts);
    if (unapproved.length) {
      console.error(unapprovedText(unapproved, ctx.root, "Approve them from the main conversation, then check again. Agents never approve: report this list."));
      reason = "unapproved";
      const planned = makePlan(ctx.config, opts.lane || opts.all ? [] : changedFiles(ctx.root, opts.base || ctx.config.branches.base), opts).lanes;
      const rows = [...planned, ...unapproved.filter((lane) => !planned.some((one) => one.name === lane.name))];
      const record = checkRecord(ctx, { lanes: rows });
      try { rows.forEach((lane, index) => record.end(index, unapproved.some((one) => one.name === lane.name)
        ? { name: lane.name, status: "red", reason, seconds: 0, attempts: [] } : { name: lane.name, status: "unrun", seconds: 0, reason: "plan unapproved" })); }
      finally { record.close(); }
      return { code, sha: before.sha, lanes: names };
    }
    const files = opts.lane ? [] : changedFiles(ctx.root, opts.base || ctx.config.branches.base);
    const plan = makePlan(ctx.config, files, opts);
    plan.lanes = plan.lanes.map((lane) => require("./globs").expandLane(ctx.root, lane));
    names = plan.lanes.map((lane) => lane.name);
    if (plan.docsOnly) console.log("docs-only plan: no lanes");
    if (!opts.lane && !cheapGates(ctx, files, opts)) return { code, sha: before.sha, lanes: names };
    const custom = !opts.lane && !plan.docsOnly && !DEFAULT_CHECK.test(ctx.config.prGate.localCheck);
    const checked = [...plan.lanes];
    if (custom) checked.push({ name: "local-check", command: localCheck });
    if (custom) names.push("local-check");
    const approved = plan.lanes.every((lane) => isApproved(ctx.trust, lane.command, ctx.config.env.pass, ctx.root, lane.testGlob))
      && (!custom || isApproved(ctx.trust, ctx.config.prGate.localCheck, ctx.config.env.pass, ctx.root));
    const saved = approved && !before.dirty && !opts.all && !opts.lane
      && (Status.reusable(ctx, before.sha, checked) || Status.reusableTree(ctx, before.sha, checked));
    if (saved) console.log(saved.sha === before.sha ? `Reused green check of ${before.sha}` : `Reused (tree) green check of ${saved.sha}`);
    else {
      results = await lanes(ctx, plan, { failFast: opts.failFast, times });
      if (stopped = results.some((item) => item.status === "stopped")) return { code, sha: before.sha, lanes: names };
      if (custom && !results.some((item) => item.status === "red")) {
        const result = await runLane(ctx.root, { name: "local-check", command: ctx.config.prGate.localCheck }, { trust: ctx.trust, pass: ctx.config.env.pass, env: shortTempEnv(process.env, { enabled: ctx.config.runtime.shortTemp }), keep: ["TRICKSTER_HEAVY_HELD"] }); // it may run trickster check itself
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
      if (saved) { if (saved.sha !== before.sha) Status.reuse(ctx, before.sha, saved); }
      else Status.save(ctx, before.sha, checked, { root: ctx.root });
      certified = true;
      try { // Light mode: a green check on committed code is the built fact
        const { store, story } = linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch });
        if (story) recordBuilt(ctx.root, store, story, { branch: ctx.branch, base: opts.base || ctx.config.branches.base });
      } catch (error) { console.error(`built not recorded: ${error.message}`); }
      // GitHub refuses a status for a commit it lacks (422): an unpushed HEAD is certified here and ship posts it.
      if (post && Status.pushed(ctx, before.sha)) Status.post(ctx, before.sha);
      else if (post) console.log("Check green: certified locally; ship posts it");
    } else console.log("Check passed on uncommitted changes or one lane; HEAD not certified");
    code = 0;
    return { code, sha: before.sha, lanes: names };
  } finally {
    const slowest = slowestLine(times);
    if (slowest) console.log(slowest);
    if (code !== 0 && !certified) Status.invalidate(ctx, before.sha);
    // the red lanes with their first failing test: the retro's red-check entries (#395); ship reads ctx.redLanes
    const red = results.filter((item) => item.status === "red").map((item) => ({ lane: item.name, test: require("../lib/failing-tests").failing(item.output)[0] || item.reason }));
    ctx.redLanes = red.map((one) => one.lane);
    appendRun(ctx, "check", { sha: before.sha, lanes: names, status: code === 0 ? "green" : stopped ? "stopped" : "red", reason, started, red, story: opts.story });
    if (ctx.cause) Object.assign(ctx.cause, { head: before.sha, output: results.map((item) => item.output || "").join("\n"),
      ...(code && red.length ? { reason: `lane ${red.map((one) => one.lane).join(", ")} failed` } : {}) });
  }
}

/** #438 Fix 9d: `check --light` audits the files the branch changed, as ship does; a new finding is red (1), else 0 */
async function audited(ctx, opts) {
  if (!opts.light) return 0;
  const base = opts.base || ctx.config.branches.base;
  const { blocked } = await require("../ship/merge-gate").auditChanged(ctx, { config: ctx.config }, { dir: ctx.root, base, files: changedFiles(ctx.root, base) });
  if (!blocked.length) return 0;
  console.error(["Audit red: doctor --audit finds new problems in files this branch changes:", ...blocked.map((one) => `- ${one.text}`)].join("\n"));
  Status.invalidate(ctx, source(ctx.root).sha);
  return 1;
}

// #375: a check run on its own takes a heavy slot like ship and Codex; ship's own check (runCheck) runs inside ship's slot
async function main(args, cwd = process.cwd(), cause) {
  const opts = options(args);
  const ctx = context(cwd);
  ctx.cause = cause;
  cause.story = opts.story;
  const { acquireHeavy, holdsSlot } = require("../lib/heavy-slot");
  // started under a slot holder (ship's custom localCheck, a Codex agent) that holds a slot of this lock folder: its slot
  // covers this check, never a wait on it; a marker naming any other process is ignored
  if (await holdsSlot(Number(process.env.TRICKSTER_HEAVY_HELD))) return (await audited(ctx, opts)) || (await runCheck(ctx, opts)).code;
  const { lockFolder } = require("../lib/artifacts");
  let said = false;
  const inUse = () => { try { return require("node:fs").readdirSync(lockFolder()).filter((name) => /^heavy-\d+\.json$/.test(name)).length; } catch { return 0; } };
  const slot = await acquireHeavy({ mode: require("../lib/workflow-mode").currentMode(ctx.root, ctx.config), job: "check", story: opts.story ?? "-", heavySlots: ctx.config.heavySlots,
    onWait: () => { if (!said) { said = true; console.log(`Waiting for a heavy slot (${inUse()} in use)`); } } });
  try { return (await audited(ctx, opts)) || (await runCheck(ctx, opts)).code; } finally { await slot.release(); }
}

module.exports = { main: (args, cwd = process.cwd()) => require("../lib/causes").withCause(cwd,
  { command: "check" }, (cause) => main(args, cwd, cause)), runCheck };
