// The unapproved lanes (spec ship-merge, "Spec values"): before a check or a ship runs a lane or pushes, the lanes it
// would run, and every lane the branch adds or changes against the merge-base's config, that this clone has not
// approved, each with the one line that approves it. Lane names: config and extension lanes, `screenshot` for
// ui.screenshotLane, `local-check` for a custom prGate.localCheck. Tests: test/ship/ship-approvals.test.js.
const { refusal, approveLine, passNames } = require("./approval");
const { allLanes, changedFiles, mergeBase, makePlan } = require("./plan");
const { git } = require("../ship/context");
const { parseConfig, CONFIG_FILE } = require("../lib/config");
const { isDeepStrictEqual: equal } = require("node:util");

// prGate.localCheck is trickster's own check (these two forms) or a custom command run after the lanes
const DEFAULT_CHECK = /^trickster check(?: --light)?$/;

/** #1193: no lane at all (extension lanes included) and no own prGate.localCheck: nothing tests this project */
const noLanes = (config) => !allLanes(config).length && DEFAULT_CHECK.test(config.prGate.localCheck);

/** The screenshot lane's approvable command: the server command, and ui.browser when the branch names one (#287) */
const screenshotCommand = (ui) => (ui.browser ? `${ui.screenshotLane.command} with browser ${ui.browser}` : ui.screenshotLane.command);

/** [{ name, command }] every lane a check could run, with its approvable command */
function laneRows(config) {
  const rows = allLanes(config).map((lane) => ({ name: lane.name, command: lane.command, ...(lane.testGlob ? { testGlob: lane.testGlob } : {}) }));
  if (config.ui?.screenshotLane) rows.push({ name: "screenshot", command: screenshotCommand(config.ui) });
  if (!DEFAULT_CHECK.test(config.prGate.localCheck)) rows.push({ name: "local-check", command: config.prGate.localCheck });
  return rows;
}

/** The config at the merge-base of HEAD and the base; null when it has none or cannot be read */
function configAtBase(root, base, head = "HEAD") {
  try { return parseConfig(git(root, "show", `${mergeBase(root, base, head)}:${CONFIG_FILE}`)); } catch { return null; }
}

/** #1345: the lanes `commit`'s config adds or gives another command than `config`'s; an unreadable one: none */
function newCommands(root, config, commit) {
  let head;
  try { head = parseConfig(git(root, "show", `${commit}:${CONFIG_FILE}`)); } catch { return []; }
  const ran = new Map(allLanes(config).map((lane) => [lane.name, lane.command]));
  return allLanes(head).filter((lane) => ran.get(lane.name) !== lane.command).map((lane) => lane.name);
}

/** The same for the plan (#1274), read only when a group has no files: the check starts no git it does not need */
const baseForPlan = (root, base, config) => (allLanes(config).some((lane) => !lane.files?.length) ? configAtBase(root, base) : null);

const UNSELECTING = new Set(["heavySlots", "load", "state", "dashboard", "stories", "codex", "modes", "playbook", "merge", "learn"]);
const PR_UNSELECTING = new Set(["status", "ciSystems", "ciWaitMinutes", "requiredChecks", "testsFirst", "prTemplate", "router"]);
/** Names whose loaded entries differ; null means every lane. Git reads stay outside the pure planner. */
function configChanges(root, base, headConfig, head = "HEAD") {
  const before = configAtBase(root, base, head);
  let after = headConfig;
  if (!after) try { after = parseConfig(git(root, "show", `${head}:${CONFIG_FILE}`)); } catch { return null; }
  if (!before) return null;
  const rest = (config) => Object.fromEntries(Object.entries(config).filter(([key]) => key !== "lanes" && !UNSELECTING.has(key) && !key.startsWith("references"))
    .map(([key, value]) => [key, key === "extensions" ? value.filter((one) => one.kind !== "lane")
      : key === "prGate" ? Object.fromEntries(Object.entries(value).filter(([name]) => !PR_UNSELECTING.has(name))) : value]));
  if (!equal(rest(before), rest(after))) return null;
  const was = new Map(allLanes(before).map((lane) => [lane.name, lane]));
  return allLanes(after).filter((lane) => !equal(was.get(lane.name), lane)).map((lane) => lane.name);
}

/**
 * The unapproved lanes of a check of this checkout: [{ name, command, pass }]. `opts` as the check's (all, lane, light,
 * base); `plan` is the one the check made, so the list and the run agree.
 */
function unapprovedLanes(ctx, opts = {}) {
  const { config, trust } = ctx;
  const base = opts.base || config.branches.base;
  const before = configAtBase(ctx.root, base);
  const files = opts.plan || (opts.lane && opts.lane !== "_reads") || opts.all ? [] : changedFiles(ctx.root, base);
  const plan = opts.plan || makePlan(config, files, { ...opts, baseConfig: before, configLanes: configChanges(ctx.root, base, config),
    reach: require("./helper-reach").helperReach(ctx.root, allLanes(config)), readers: files.length && require("./readers").readersOf(ctx.root, allLanes(config), { base }) });
  const extras = !opts.lane && !plan.docsOnly; // the screenshot lane and a custom local-check follow the lanes
  const selected = new Set([...plan.lanes.map((lane) => lane.name), ...Object.keys(plan.readers || {})]);
  const command = require("./globs").approvalCommand;
  const was = new Map((before ? laneRows(before) : []).map((row) => [row.name, command(row)]));
  const passChanged = !before || passNames(before.env.pass).join() !== passNames(config.env.pass).join();
  return laneRows(config)
    .filter((row) => selected.has(row.name) || (extras && ["screenshot", "local-check"].includes(row.name)) || passChanged || was.get(row.name) !== command(row))
    .map((row) => ({ ...row, pass: passNames(config.env.pass), why: refusal(trust, row.command, config.env.pass, ctx.root, row.testGlob) }))
    .filter((row) => row.why !== null);
}

/** The stop text: each lane, its command and its approve line; `footer` says who approves and what follows */
function unapprovedText(rows, root, footer = "Approve them from the main conversation, then ship again. Agents never approve: report this list.") {
  return ["Unapproved lanes (the owner approves each in chat; Claude Code asks first):",
    ...rows.flatMap((row) => [`- ${row.name}: ${row.command}${row.testGlob ? `; testGlob ${JSON.stringify(row.testGlob)}` : ""}${row.pass.length ? ` with env.pass ${row.pass.join(", ")}` : ""}${row.why ? ` ${row.why}` : ""}`, `  ${approveLine(row.name, root)}`]),
    footer].join("\n");
}

module.exports = { noLanes, DEFAULT_CHECK, screenshotCommand, laneRows, unapprovedLanes, unapprovedText, configChanges, configAtBase, baseForPlan, newCommands };
