// `trickster check`: plans the lanes of a change, runs them, records and prints the result.
const { cleanState } = require("../lib/retention");
const { isApproved, approve, testParts } = require("./approval");
const { DEFAULT_CHECK, unapprovedLanes, unapprovedText, configChanges, screenshotCommand } = require("./unapproved");
const { allLanes, changedFiles, checkPlan, reachLines } = require("./plan");
const { cacheFor, runCachedLane, subset } = require("./cache");
const { runLane } = require("./runner");
const { batches, inBatches } = require("./schedule");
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
const { isEndCheck, staticGreen, leaveOut, rowOf, audited } = require("./end-check");
const { cpuCap, capWarning, capReason } = require("../lib/cpu");
const { sourceVersion, holdSource } = require("../lib/source");

function options(args) {
  const result = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--all") result.all = true;
    else if (args[i] === "--light") result.light = true;
    else if (args[i] === "--no-post") result.noPost = true;
    else if (args[i] === "--here") result.here = true;
    else if (args[i] === "--plan") result.plan = true;
    else if (args[i] === "--story" && args[i + 1] && !args[i + 1].startsWith("--")) result.story = args[++i];
    else if (args[i] === "--lane" && args[i + 1] && !args[i + 1].startsWith("--")) result.lane = args[++i];
    else throw new Error(`unknown or incomplete check option ${args[i]}`);
  }
  if (result.all && result.lane) throw new Error("choose --all or --lane <name>");
  if (result.light && (result.all || result.lane)) throw new Error("choose --light, --all or --lane <name>");
  return result;
}

async function lanes(ctx, plan, { failFast = false, times = [], reused = new Map(), remember, handlers = {}, noPost = false, all = false, only = {}, health, base, now } = {}) {
  const { root, config, trust } = ctx;
  const pass = config.env.pass;
  const env = shortTempEnv(process.env, { enabled: config.runtime.shortTemp }); // #636: TEMP/TMP short form on win32
  const cache = cacheFor(trust, config.state.retentionDays);
  const run = checkRecord(ctx, plan);
  const cap = cpuCap();
  if (cap.capped) console.log(capWarning(cap));
  const crash = new AbortController(); // #706: a lane that threw stops the ones beside it
  const signal = AbortSignal.any([run.signal, crash.signal]);
  const runOne = async ({ lane, index }, side, batch) => {
    // #228: the ship's check stops at its first red lane; the lanes after it are named, never run
    if ((failFast || handlers[lane.name]) && run.record.lanes.some((one) => one.status === "red")) { run.end(index, { name: lane.name, status: "unrun", seconds: 0, reason: "an earlier lane is red" }); return; }
    run.start(index, batch);
    // Approval precedes even a cache hit, so an unapproved changed command cannot borrow a green result.
    const approved = await approve(trust, lane.command, { pass, lane: lane.name, root, testGlob: lane.testGlob });
    let result;
    if (!approved) result = { name: lane.name, status: "red", reason: "unapproved", seconds: 0, attempts: [] };
    else if (reused.has(lane.name)) result = { name: lane.name, status: "skipped", reason: `reused green of ${reused.get(lane.name).sha}`, seconds: 0, attempts: [] };
    else if (handlers[lane.name]) result = await handlers[lane.name](signal);
    else {
      const files = only[lane.name]; // #677 A6: the affected test files of a narrowed lane
      console.log(`${lane.name}: running ${files ? `${files.length} affected files: ${files.join(" ")}` : lane.command}`);
      const rerun = all ? null : plan.forced?.includes(lane.name) ? "order" : "use"; // #700
      const options = { trust, pass, env, side, signal, onTail: (lines) => run.tail(index, lines), log: run.logFile(index) };
      const cached = { ...options, watch: health?.watch(lane), cache, rerun, only: files, noCache: plan.noCache || plan.forced?.includes(lane.name) || !lane.files?.length };
      result = noPost ? await runLane(root, lane, { ...options, reuse: files && (() => subset(lane, testParts(lane.command), files)) })
        : await runCachedLane(root, lane, cached);
    }
    const rawReason = result.reason;
    if (cap.capped && result.reason) result.reason = capReason(result.reason, cap);
    if (result.fileTimes) { times.push(result.fileTimes); delete result.fileTimes; }
    run.end(index, { ...result, command: lane.command, ...(rawReason === "timeout" ? { reason: rawReason } : {}) });
    remember?.(lane, result);
    console.log(`${lane.name}: ${result.status}${result.reason ? ` ${result.reason}` : ""} (${result.seconds.toFixed(3)}s)`);
  };
  try {
    const queue = batches(plan.lanes, { setting: config.runtime.parallelLanes, usable: cap.usable, handlers, reused, state: ctx.state });
    await inBatches(queue, runOne, { stopped: () => (run.poll(), run.signal.aborted), crash: () => crash.abort() });
    await require("./replay-red").replayReds(ctx, run, plan, { base, signal, ...now }); // #837: a red the merge base already has
  } finally { run.close(); }
  if (run.signal.aborted) console.log("Stopped from the dashboard");
  return run.record.lanes;
}

// Any other form of `trickster check` as prGate.localCheck would run the check inside itself.
const SELF_CHECK = /^\s*(?:npx(?:\.cmd)?\s+)?(?:\S*[\\/])?trickster(?:\.js|\.cmd)?\s+check(?:\s|$)/i;

async function runCheck(ctx, opts = {}, { post = true } = {}) {
  post = post && !opts.noPost;
  cleanState(ctx.state, ctx.config.state);
  const localCheck = ctx.config.prGate.localCheck;
  if (!DEFAULT_CHECK.test(localCheck) && SELF_CHECK.test(localCheck))
    throw new Error(`prGate.localCheck ${JSON.stringify(localCheck)} runs trickster check inside the check: use "trickster check" or a custom command`);
  const started = Date.now();
  const before = source(ctx.root);
  holdSource(ctx.root); // #744: one git read for the whole run, one more at its end
  const content = sourceVersion(ctx.root);
  const times = [];
  const health = opts.all || opts.noPost ? null : require("./history").health(ctx); // #704: --all and --no-post write none
  let names = [], code = 1, certified = false, stopped = false, reason, results = [], left = [];
  try {
    const base = opts.base || ctx.config.branches.base;
    let files = opts.lane || opts.all ? [] : changedFiles(ctx.root, base);
    const profile = opts.light && !opts.shown ? require("../ship/profile-gate").printAt(ctx, { base: opts.base, story: opts.story, files: () => files }) : null; // #677 P9 (ship prints its own)
    if (isEndCheck(opts) && !(await staticGreen(ctx, opts))) { reason = "static checks"; return { code, sha: before.sha, lanes: names }; } // #904
    const configLanes = configChanges(ctx.root, base, ctx.config);
    const plan = checkPlan(ctx.config, files, { ...opts, configLanes, reach: require("./helper-reach").helperReach(ctx.root, allLanes(ctx.config)) }); reachLines(plan).forEach((line) => console.log(line));
    const unapproved = unapprovedLanes(ctx, { ...opts, plan });
    left = leaveOut(ctx, opts, plan, unapproved); // #904: GitHub CI runs these
    if (unapproved.length && !left.length) {
      console.error(unapprovedText(unapproved, ctx.root, "Approve them from the main conversation, then check again. Agents never approve: report this list."));
      reason = "unapproved";
      const planned = plan.lanes;
      const rows = [...planned, ...unapproved.filter((lane) => !planned.some((one) => one.name === lane.name))];
      const record = checkRecord(ctx, { lanes: rows });
      try { rows.forEach((lane, index) => record.end(index, unapproved.some((one) => one.name === lane.name)
        ? { name: lane.name, status: "red", reason, seconds: 0, attempts: [] } : { name: lane.name, status: "unrun", seconds: 0, reason: "plan unapproved" })); }
      finally { record.close(); }
      results = record.record.lanes.map((item, index) => ({ ...item, command: rows[index].command }));
      return { code, sha: before.sha, lanes: names };
    }
    plan.lanes = plan.lanes.map((lane) => require("./globs").expandLane(ctx.root, lane));
    names = plan.lanes.map((lane) => lane.name);
    if (plan.docsOnly) console.log("docs-only plan: no lanes");
    // #677 G2: only on the base's GitHub route does `local` narrow (`none`: no lane); elsewhere the block is a plan
    const quick = !plan.docsOnly && profile?.github && profile.knobs.local === "none";
    let only = {};
    if (!plan.docsOnly && !quick && (profile?.github || profile?.knobs.local === "affected")) {
      const map = require("./import-map").affected(ctx.root, plan.lanes, files, { fallback: ctx.config.fallbackLane, configLanes, planOnly: !profile.github });
      console.log(map.lines.join("\n"));
      plan.affected = map.lanes;
      if (profile.github) only = map.only || {};
    }
    if (quick) console.log(`profile ${profile.name}: no lane runs here; CI runs them`);
    if (opts.all) files = changedFiles(ctx.root, base);
    if (!opts.lane && !cheapGates(ctx, files, opts)) return { code, sha: before.sha, lanes: names };
    const custom = !quick && !opts.lane && !plan.docsOnly && !left.includes("local-check") && !DEFAULT_CHECK.test(ctx.config.prGate.localCheck);
    const checked = quick ? [] : [...plan.lanes];
    const localLane = { name: "local-check", command: localCheck };
    const shotStory = !quick && !opts.lane && !plan.docsOnly && !left.includes("screenshot") && ctx.config.ui?.screenshotLane
      ? linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch }) : null;
    const shotLane = shotStory?.story
      ? { ...ctx.config.ui, name: "screenshot", command: screenshotCommand(ctx.config.ui) } : null;
    if (custom) checked.push(localLane);
    if (shotLane) checked.push(shotLane);
    if (custom) names.push("local-check");
    const approved = plan.lanes.every((lane) => isApproved(ctx.trust, lane.command, ctx.config.env.pass, ctx.root, lane.testGlob))
      && (!custom || isApproved(ctx.trust, ctx.config.prGate.localCheck, ctx.config.env.pass, ctx.root));
    const keys = Status.keysOf(ctx, checked, ctx.root);
    const reusedFrom = {};
    const green = (result) => result?.status === "green" || result?.status === "skipped" && /^(?:reused green of |cached)/.test(result.reason || "");
    const remember = (lane, result) => {
      if (opts.noPost) return; // This run leaves certification and reusable lane evidence alone, even on red.
      if (result.status === "red") Status.invalidate(ctx, before.sha, [lane], { keys });
      else if (green(result) && !before.dirty && !opts.lane && !only[lane.name]) {
        const after = sourceVersion(ctx.root, { again: true });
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
    const reusable = !opts.noPost && approved && !before.dirty && !opts.all && !opts.lane;
    const reused = reusable ? Status.findGreens(ctx, before.sha, checked, { forced: plan.forced }) : new Map();
    for (const [name, entry] of reused) { reusedFrom[name] = entry.sha; delete only[name]; } // a saved full green is not narrowed
    const narrowed = quick || Object.keys(only).length > 0;
    const saved = reused.size === checked.length && checked.length &&
      (Status.reusable(ctx, before.sha, checked) || Status.reusableTree(ctx, before.sha, checked));
    if (saved) console.log(saved.sha === before.sha ? `Reused green check of ${before.sha}` : `Reused (tree) green check of ${saved.sha}`);
    {
      if (!saved && reused.size) {
        const froms = [...new Set([...reused.values()].map((entry) => entry.sha))];
        for (const sha of froms) console.log(`reused green ${checked.filter((lane) => reused.get(lane.name)?.sha === sha).map((lane) => lane.name).join(", ")} of ${sha}; running ${checked.filter((lane) => !reused.has(lane.name)).map((lane) => lane.name).join(", ") || "none"}`);
      }
      results = await lanes(ctx, { ...plan, lanes: checked }, { failFast: opts.failFast, times, reused, remember, handlers, noPost: opts.noPost, all: opts.all, only, health, base, now: { sha: before.sha, dirty: before.dirty, full: opts.all && !opts.noPost } });
      if (stopped = results.some((item) => item.status === "stopped")) return { code, sha: before.sha, lanes: names };
      if (results.some((item) => item.status === "red")) return { code, sha: before.sha, lanes: names };
      if (opts.noPost && !quick && !results.length && !left.length) throw new Error("check failed: no lane ran");
    }
    const after = source(ctx.root);
    holdSource(ctx.root); // the end read: it judges the run and keys the saved green
    const unchanged = sourceVersion(ctx.root).fingerprint === content.fingerprint;
    if (after.sha !== before.sha || after.dirty !== before.dirty) throw new Error("check source changed while running (HEAD or working tree); run check again");
    if (!opts.noPost && !before.dirty && !opts.lane && unchanged) {
      // #677 A7: a narrowed run saves only the lanes run in full, is never complete and never posts the status
      Status.save(ctx, before.sha, checked.filter((lane) => !only[lane.name] && green(results.find((result) => result.name === lane.name))),
        { root: ctx.root, keys, reusedFrom, complete: !narrowed && !ctx.redOnBase?.length, affected: narrowed ? { profile: profile.name, lanes: only } : undefined });
      certified = true;
      holdSource(ctx.root, false);
      try { // Light mode: a green check on committed code is the built fact
        const { store, story } = linkedStory(ctx.root, ctx.config, { id: opts.story, branch: ctx.branch });
        if (story) recordBuilt(ctx.root, store, story, { branch: ctx.branch, base: opts.base || ctx.config.branches.base });
        // #715: a held APPROVED at this sha counts now (settle never throws; it writes only with its verdicts there)
        if (story && require("../hooks/review-gate").settle({ root: ctx.root, store, now: Date.now() }, story.id, before.sha, "check").written) {
          const line = require("../ship/auto-ship").autoShip(ctx.root, store, story.id);
          if (line) console.log(line);
        }
      } catch (error) { console.error(`built not recorded: ${error.message}`); }
      // GitHub refuses a status for a commit it lacks (422): an unpushed HEAD is certified here and ship posts it.
      if (narrowed) console.log("Check green on the affected tests only: no status; CI runs every lane");
      else if (post && Status.pushed(ctx, before.sha)) Status.post(ctx, before.sha);
      else if (post) console.log("Check green: certified locally; ship posts it");
    } else if (!opts.noPost) console.log("Check passed on uncommitted changes or one lane; HEAD not certified");
    code = 0;
    return { code, sha: before.sha, lanes: names };
  } finally {
    holdSource(ctx.root, false);
    const slowest = slowestLine(times);
    if (slowest) console.log(slowest);
    health?.report();
    if (!opts.noPost && code !== 0 && !certified) Status.uncertify(ctx, before.sha);
    // the red lanes with their first failing test: the retro's red-check entries (#395); ship reads ctx.redLanes
    const red = results.filter((item) => item.status === "red").map((item) => ({ lane: item.name, test: require("../lib/failing-tests").failing(item.output)[0] || item.reason }));
    ctx.redLanes = red.map((one) => one.lane);
    appendRun(ctx, "check", { sha: before.sha, lanes: names, status: code === 0 ? "green" : stopped ? "stopped" : "red", reason, started, red, story: opts.story, redOnBase: ctx.redOnBase, extra: rowOf(opts, before.dirty, left) });
    if (ctx.cause) Object.assign(ctx.cause, { head: before.sha, output: results.map((item) => item.output || "").join("\n"), red: results.filter((item) => item.status === "red"), printLog: Boolean(opts.noPost || ctx.redAlone), printBytes: ctx.config.prGate.redLogBytes });
  }
}

// #375: a check run on its own takes a heavy slot like ship and Codex; ship's own check (runCheck) runs inside ship's slot
async function standalone(ctx, opts) {
  const inSlot = (work) => withSlot(ctx, opts, work);
  const github = await require("./end-check").githubCheck(ctx, opts, inSlot);
  return github ?? inSlot(async () => (await audited(ctx, opts)) || (await runCheck(ctx, opts)).code);
}

async function withSlot(ctx, opts, work) {
  const { acquireHeavy, holdsSlot } = require("../lib/heavy-slot");
  // started under a slot holder (ship's custom localCheck, a Codex agent) that holds a slot of this lock folder: its slot
  // covers this check, never a wait on it; a marker naming any other process is ignored
  if (await holdsSlot(Number(process.env.TRICKSTER_HEAVY_HELD))) return work();
  const { lockFolder } = require("../lib/artifacts");
  let said = false;
  const inUse = () => { try { return require("node:fs").readdirSync(lockFolder()).filter((name) => /^heavy-\d+\.json$/.test(name)).length; } catch { return 0; } };
  const slot = await acquireHeavy({ mode: require("../lib/workflow-mode").currentMode(ctx.root, ctx.config), job: "check", story: opts.story ?? "-", heavySlots: ctx.config.heavySlots, root: ctx.root,
    onWait: () => { if (!said) { said = true; console.log(`Waiting for a heavy slot (${inUse()} in use)`); } } });
  try { return await work(); } finally { await slot.release(); }
}

function main(args, cwd = process.cwd()) {
  let opts, ctx;
  try { opts = options(args); ctx = context(cwd); }
  catch (error) { return require("../lib/causes").withCause(cwd, { command: "check" }, () => { throw error; }); }
  if (opts.plan) { console.log(require("./plan-line").planLine(ctx, opts)); return 0; }
  const run = (cause = {}) => {
    console.log(require("../lib/switches").switchLine(ctx.root, "localGate"));
    ctx.cause = cause;
    cause.story = opts.story;
    return standalone(ctx, opts);
  };
  return require("../lib/causes").withCause(cwd, { command: "check" }, run);
}

module.exports = { main, runCheck };
