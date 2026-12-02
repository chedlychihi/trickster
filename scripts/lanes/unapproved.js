// The unapproved lanes (spec ship-merge, "Spec values"): before a check or a ship runs a lane or pushes, the lanes it
// would run, and every lane the branch adds or changes against the merge-base's config, that this clone has not
// approved, each with the one line that approves it. Lane names: config and extension lanes, `screenshot` for
// ui.screenshotLane, `local-check` for a custom prGate.localCheck. Tests: test/ship-approvals.test.js.
const { refusal, approveLine, passNames } = require("./approval");
const { allLanes, changedFiles, mergeBase, makePlan } = require("./plan");
const { git } = require("../ship/context");
const { parseConfig, CONFIG_FILE } = require("../lib/config");

// prGate.localCheck is trickster's own check (these two forms) or a custom command run after the lanes
const DEFAULT_CHECK = /^trickster check(?: --light)?$/;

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
function configAtBase(root, base) {
  try { return parseConfig(git(root, "show", `${mergeBase(root, base)}:${CONFIG_FILE}`)); } catch { return null; }
}

/**
 * The unapproved lanes of a check of this checkout: [{ name, command, pass }]. `opts` as the check's (all, lane, light,
 * base); `plan` is the one the check made, so the list and the run agree.
 */
function unapprovedLanes(ctx, opts = {}) {
  const { config, trust } = ctx;
  const base = opts.base || config.branches.base;
  const plan = makePlan(config, opts.lane || opts.all ? [] : changedFiles(ctx.root, base), opts);
  const extras = !opts.lane && !plan.docsOnly; // the screenshot lane and a custom local-check follow the lanes
  const selected = new Set(plan.lanes.map((lane) => lane.name));
  const before = configAtBase(ctx.root, base);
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

module.exports = { DEFAULT_CHECK, screenshotCommand, laneRows, unapprovedLanes, unapprovedText };
