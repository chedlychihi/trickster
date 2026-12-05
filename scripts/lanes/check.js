// `trickster check`: plans the lanes of a change, runs them, records and prints the result.
const { cleanState } = require("../lib/retention");
const { isApproved, approve } = require("./approval");
const { DEFAULT_CHECK, unapprovedLanes, unapprovedText, configChanges, screenshotCommand } = require("./unapproved");
const { changedFiles, allLanes, makePlan } = require("./plan");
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
const { sourceVersion } = require("../lib/source");

function options(args) {
  const result = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--all") result.all = true;
    else if (args[i] === "--light") result.light = true;
    else if (args[i] === "--no-post") result.noPost = true;
    else if (args[i] === "--story" && args[i + 1] && !args[i + 1].startsWith("--")) result.story = args[++i];
    else if (args[i] === "--lane" && args[i + 1] && !args[i + 1].startsWith("--")) result.lane = args[++i];
    else throw new Error(`unknown or incomplete check option ${args[i]}`);
  }
  if (result.all && result.lane) throw new Error("choose --all or --lane <name>");
  if (result.light && (result.all || result.lane)) throw new Error("choose --light, --all or --lane <name>");
  return result;
}

// An affected-lane CI check runs every lane when no glob matches, rather than only the configured fallback.
function checkPlan(config, files, opts) {
  const plan = makePlan(opts.noPost ? { ...config, fallbackLane: "" } : config, files, opts);
  if (opts.noPost && !opts.all && !opts.lane && !plan.lanes.length) {
    const full = makePlan(config, files, { all: true });
    return { ...full, noCache: false, forced: full.lanes.map((lane) => lane.name) };
  }
  if (opts.noPost && opts.all) plan.noCache = true;
  return plan;
}

async function lanes(ctx, plan, { failFast = false, times = [], reused = new Map(), remember, handlers = {}, trusted = new Set() } = {}) {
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
    if ((failFast || handlers[lane.name]) && run.record.lanes.some((one) => one.status === "red")) { run.end(index, { name: lane.name, status: "unrun", seconds: 0, reason: "an earlier lane is red" }); continue; }
    run.start(index);
    // Approval precedes even a cache hit, so an unapproved changed command cannot borrow a green result.
    const approved = trusted.has(lane.name) || await approve(trust, lane.command, { pass, lane: lane.name, root, testGlob: lane.testGlob });
    let result;
    if (!approved) result = { name: lane.name, status: "red", reason: "unapproved", seconds: 0, attempts: [] };
    else if (reused.has(lane.name)) result = { name: lane.name, status: "skipped", reason: `reused green of ${reused.get(lane.name).sha}`, seconds: 0, attempts: [] };
    else if (handlers[lane.name]) result = await handlers[lane.name](run.signal);
    else {
      console.log(`${lane.name}: running ${lane.command}`);
      const execute = trusted.has(lane.name) ? runLane : runCachedLane;
      result = await execute(root, lane, { trust, pass, env, cache, approved: trusted.has(lane.name), noCache: plan.noCache || plan.forced?.includes(lane.name) || !lane.files?.length, signal: run.signal, onTail: (lines) => run.tail(index, lines) });
    }
    if (cap.capped && result.reason) result.reason = capReason(result.reason, cap);
    if (result.fileTimes) { times.push(result.fileTimes); delete result.fileTimes; }
    run.end(index, result);
    remember?.(lane, result);
    console.log(`${lane.name}: ${result.status}${result.reason ? ` ${result.reason}` : ""} (${result.seconds.toFixed(3)}s)`);
  } } finally { run.close(); }
  if (run.signal.aborted) console.log("Stopped from the dashboard");
  return run.record.lanes;
}

// Any other form of `trickster check` as prGate.localCheck would run the check inside itself.
const SELF_CHECK = /^\s*(?:npx(?:\.cmd)?\s+)?(?:\S*[\\/])?trickster(?:\.js|\.cmd)?\s+check(?:\s|$)/i;

async function runCheck(ctx, opts = {}, { post = true, runnerTrust = false } = {}) {
  post = post && !opts.noPost && !runnerTrust;
  const trusted = new Set(runnerTrust ? allLanes(ctx.config).map((lane) => lane.name) : []);
  cleanState(ctx.state, ctx.config.state);
  const localCheck = ctx.config.prGate.localCheck;
  if (!DEFAULT_CHECK.test(localCheck) && SELF_CHECK.test(localCheck))
    throw new Error(`prGate.localCheck ${JSON.stringify(localCheck)} runs trickster check inside the check: use "trickster check" or a custom command`);
  const started = Date.now();
  const before = source(ctx.root);
  const content = sourceVersion(ctx.root);
  const times = [];
  let names = [], code = 1, certified = false, stopped = false, reason, results = [];
  try {
    const base = opts.base || ctx.config.branches.base;
    let files = opts.lane || opts.all ? [] : changedFiles(ctx.root, base);
    const plan = checkPlan(ctx.config, files, { ...opts, configLanes: configChanges(ctx.root, base, ctx.config) });
    const unapproved = unapprovedLanes(ctx, { ...opts, plan }, trusted);
    if (unapproved.length) {
      console.error(unapprovedText(unapproved, ctx.root, "Approve them from the main conversation, then check again. Agents never approve: report this list."));
      reason = "unapproved";
      const planned = plan.lanes;
      const rows = [...planned, ...unapproved.filter((lane) => !planned.some((one) => one.name === lane.name))];
      const record = checkRecord(ctx, { lanes: rows });
      try { rows.forEach((lane, index) => record.end(index, unapproved.some((one) => one.name === lane.name)
        ? { name: lane.name, status: "red", reason, seconds: 0, attempts: [] } : { name: lane.name, status: "unrun", seconds: 0, reason: "plan unapproved" })); }
      finally { record.close(); }
      return { code, sha: before.sha, lanes: names };
    }
    plan.lanes = plan.lanes.map((lane) => require("./globs").expandLane(ctx.root, lane));
    names = plan.lanes.map((lane) => lane.name);
    if (plan.docsOnly) console.log("docs-only plan: no lanes");
    if (opts.all) files = changedFiles(ctx.root, base);
    if (!opts.lane && !cheapGates(ctx, files, opts)) return { code, sha: before.sha, lanes: names };
    const custom = !opts.lane && !plan.docsOnly && !DEFAULT_CHECK.test(ctx.config.prGate.localCheck);
    const checked = [...plan.lanes];
    const localLane = { name: "local-check", command: localCheck };
    const shotStory = !opts.lane && !plan.docsOnly && ctx.config.ui?.screenshotLane
      ? linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch }) : null;
    const shotLane = shotStory?.story
      ? { ...ctx.config.ui, name: "screenshot", command: screenshotCommand(ctx.config.ui) } : null;
    if (custom) checked.push(localLane);
    if (shotLane) checked.push(shotLane);
    if (custom) names.push("local-check");
    const approved = !runnerTrust && plan.lanes.every((lane) => isApproved(ctx.trust, lane.command, ctx.config.env.pass, ctx.root, lane.testGlob))
      && (!custom || isApproved(ctx.trust, ctx.config.prGate.localCheck, ctx.config.env.pass, ctx.root));
    const keys = Status.keysOf(ctx, checked, ctx.root);
    const reusedFrom = {};
    const green = (result) => result?.status === "green" || result?.status === "skipped" && /^(?:reused green of |cached)/.test(result.reason || "");
    const remember = (lane, result) => {
      if (runnerTrust) return; // Runner trust never leaves local certification or reusable lane evidence.
      if (result.status === "red") Status.invalidate(ctx, before.sha, [lane], { keys });
      else if (!opts.noPost && green(result) && !before.dirty && !opts.lane) {
        const after = sourceVersion(ctx.root);
        if (!after.dirty && after.commit === content.commit && after.fingerprint === content.fingerprint)
          Status.save(ctx, before.sha, [lane], { root: ctx.root, complete: false, keys, reusedFrom });
      }
    };
    const handlers = {};
    if (custom) handlers[localLane.name] = (signal) => runLane(ctx.root, localLane, { trust: ctx.trust, pass: ctx.config.env.pass,
      env: shortTempEnv(process.env, { enabled: ctx.config.runtime.shortTemp }), keep: ["TRICKSTER_HEAVY_HELD"], signal });
    if (shotLane) handlers[shotLane.name] = async () => {
      const { store, story } = shotStory;
      const shots = await screenshotLane(ctx, store, story, { base });
      return { status: "skipped", reason: "no screenshots required", ...shots, name: "screenshot", seconds: 0 };
    };
    const reusable = !runnerTrust && !opts.noPost && approved && !before.dirty && !opts.all && !opts.lane;
    const reused = reusable ? Status.findGreens(ctx, before.sha, checked, { forced: plan.forced }) : new Map();
    for (const [name, entry] of reused) reusedFrom[name] = entry.sha;
    const saved = reused.size === checked.length && checked.length &&
      (Status.reusable(ctx, before.sha, checked) || Status.reusableTree(ctx, before.sha, checked));
    if (saved) console.log(saved.sha === before.sha ? `Reused green check of ${before.sha}` : `Reused (tree) green check of ${saved.sha}`);
    {
      if (!saved && reused.size) {
        const froms = [...new Set([...reused.values()].map((entry) => entry.sha))];
        for (const sha of froms) console.log(`reused green ${checked.filter((lane) => reused.get(lane.name)?.sha === sha).map((lane) => lane.name).join(", ")} of ${sha}; running ${checked.filter((lane) => !reused.has(lane.name)).map((lane) => lane.name).join(", ") || "none"}`);
      }
      results = await lanes(ctx, { ...plan, lanes: checked }, { failFast: opts.failFast, times, reused, remember, handlers, trusted });
      if (stopped = results.some((item) => item.status === "stopped")) return { code, sha: before.sha, lanes: names };
      if (results.some((item) => item.status === "red")) return { code, sha: before.sha, lanes: names };
      if ((opts.noPost || runnerTrust) && !results.length) throw new Error("check failed: no lane ran");
    }
    const after = source(ctx.root);
    const unchanged = sourceVersion(ctx.root).fingerprint === content.fingerprint;
    if (after.sha !== before.sha || after.dirty !== before.dirty) throw new Error("check source changed while running (HEAD or working tree); run check again");
    if (!runnerTrust && !opts.noPost && !before.dirty && !opts.lane && unchanged) {
      Status.save(ctx, before.sha, checked.filter((lane) => green(results.find((result) => result.name === lane.name))), { root: ctx.root, keys, reusedFrom });
      certified = true;
      try { // Light mode: a green check on committed code is the built fact
        const { store, story } = linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch });
        if (story) recordBuilt(ctx.root, store, story, { branch: ctx.branch, base: opts.base || ctx.config.branches.base });
      } catch (error) { console.error(`built not recorded: ${error.message}`); }
      // GitHub refuses a status for a commit it lacks (422): an unpushed HEAD is certified here and ship posts it.
      if (post && Status.pushed(ctx, before.sha)) Status.post(ctx, before.sha);
      else if (post) console.log("Check green: certified locally; ship posts it");
    } else if (!runnerTrust && !opts.noPost) console.log("Check passed on uncommitted changes or one lane; HEAD not certified");
    code = 0;
    return { code, sha: before.sha, lanes: names };
  } finally {
    const slowest = slowestLine(times);
    if (slowest) console.log(slowest);
    // A trusted run certifies nothing, so even a red run must not mutate clone-local evidence.
    if (!runnerTrust && code !== 0 && !certified) Status.uncertify(ctx, before.sha);
    // the red lanes with their first failing test: the retro's red-check entries (#395); ship reads ctx.redLanes
    const red = results.filter((item) => item.status === "red").map((item) => ({ lane: item.name, test: require("../lib/failing-tests").failing(item.output)[0] || item.reason }));
    ctx.redLanes = red.map((one) => one.lane);
    appendRun(ctx, "check", { sha: before.sha, lanes: names, status: code === 0 ? "green" : stopped ? "stopped" : "red", reason, started, red, story: opts.story });
    if (ctx.cause) Object.assign(ctx.cause, { head: before.sha, output: results.map((item) => item.output || "").join("\n"),
      ...(code && red.length ? { reason: `lane ${red.map((one) => one.lane).join(", ")} failed` } : {}) });
  }
}

// Read fresh for each standalone check. No other command receives runner trust or saves an approval from it.
function githubRunner(root) {
  const fs = require("node:fs"), path = require("node:path"), env = process.env;
  const runnerOS = { win32: "Windows", linux: "Linux", darwin: "macOS" }[process.platform];
  if (!runnerOS || env.GITHUB_ACTIONS !== "true" || env.CI !== "true" || env.RUNNER_OS !== runnerOS) return false;
  if (!env.GITHUB_WORKSPACE || !env.GITHUB_EVENT_PATH) return false;
  try {
    const trust = require("../lib/main-checkout").trustDir(root);
    if (!trust) return false;
    try { if (fs.readdirSync(trust).length) return false; }
    catch (error) { if (error.code !== "ENOENT") return false; }
    const workspace = fs.realpathSync.native(env.GITHUB_WORKSPACE), checkout = fs.realpathSync.native(root);
    if (workspace !== checkout && fs.realpathSync.native(path.join(workspace, "project")) !== checkout) return false;
    fs.readFileSync(env.GITHUB_EVENT_PATH);
    return true;
  } catch { return false; } // A missing, unreadable or mismatched marker grants nothing.
}

/** #438 Fix 9d: `check --light` audits the files the branch changed, as ship does; a new finding is red (1), else 0 */
async function audited(ctx, opts, runnerTrust) {
  if (!opts.light) return 0;
  const base = opts.base || ctx.config.branches.base;
  const { blocked } = await require("../ship/merge-gate").auditChanged(ctx, { config: ctx.config }, { dir: ctx.root, base, files: changedFiles(ctx.root, base) });
  if (!blocked.length) return 0;
  console.error(["Audit red: doctor --audit finds new problems in files this branch changes:", ...blocked.map((one) => `- ${one.text}`)].join("\n"));
  if (!runnerTrust) Status.invalidate(ctx, source(ctx.root).sha);
  return 1;
}

// #375: a check run on its own takes a heavy slot like ship and Codex; ship's own check (runCheck) runs inside ship's slot
async function standalone(ctx, opts, runnerTrust) {
  const check = () => runCheck(ctx, opts, { runnerTrust });
  const { acquireHeavy, holdsSlot } = require("../lib/heavy-slot");
  // started under a slot holder (ship's custom localCheck, a Codex agent) that holds a slot of this lock folder: its slot
  // covers this check, never a wait on it; a marker naming any other process is ignored
  if (await holdsSlot(Number(process.env.TRICKSTER_HEAVY_HELD))) return (await audited(ctx, opts, runnerTrust)) || (await check()).code;
  const { lockFolder } = require("../lib/artifacts");
  let said = false;
  const inUse = () => { try { return require("node:fs").readdirSync(lockFolder()).filter((name) => /^heavy-\d+\.json$/.test(name)).length; } catch { return 0; } };
  const slot = await acquireHeavy({ mode: require("../lib/workflow-mode").currentMode(ctx.root, ctx.config), job: "check", story: opts.story ?? "-", heavySlots: ctx.config.heavySlots,
    onWait: () => { if (!said) { said = true; console.log(`Waiting for a heavy slot (${inUse()} in use)`); } } });
  try { return (await audited(ctx, opts, runnerTrust)) || (await check()).code; } finally { await slot.release(); }
}

function main(args, cwd = process.cwd()) {
  let opts, ctx;
  try { opts = options(args); ctx = context(cwd); }
  catch (error) { return require("../lib/causes").withCause(cwd, { command: "check" }, () => { throw error; }); }
  const runnerTrust = githubRunner(ctx.root);
  const run = (cause = {}) => {
    ctx.cause = cause;
    cause.story = opts.story;
    return standalone(ctx, opts, runnerTrust);
  };
  // Runner failures belong to the CI log; saving a cause would populate its deliberately absent approval store.
  return runnerTrust ? run() : require("../lib/causes").withCause(cwd, { command: "check" }, run);
}

module.exports = { main, runCheck };
