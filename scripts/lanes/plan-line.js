// `trickster check --plan [--all]` (value 3): the one place the CI lane list is made.
// Prints `lanes=["a","b"]` (the $GITHUB_OUTPUT format); runs no lane, writes no state. It runs the cheap gates (secret
// scan, tests-first, rule churn) as the one-job form does, so a red gate makes the plan, and with it every result job, red.
// Refusals throw.
const { DEFAULT_CHECK, configChanges, configAtBase } = require("./unapproved");
const { allLanes, changedFiles, checkPlan, reachLines } = require("./plan");
const { cheapGates } = require("../checks/cheap-gates");

const SAFE = /^[A-Za-z0-9._-]+$/; // a lane name reaches a shell and a job name

function planLine(ctx, opts = {}) {
  let all = opts.all === true;
  if (opts.light || opts.lane || opts.noPost || opts.story) throw new Error("--plan takes only --all");
  const { config, root } = ctx;
  const { noLanes, noLaneLine } = require("./no-lanes");
  if (noLanes(config)) throw new Error(noLaneLine(root)); // #1193
  const { loadBaseConfig } = require("../lib/config-base");
  const pr = process.env.GITHUB_EVENT_NAME === "pull_request";
  let trusted, setup = false;
  try { trusted = loadBaseConfig(root); } // the BASE's: a PR can't choose its own systems (#957)
  catch (error) {
    if (!pr || !error.noConfig) throw error;
    trusted = config;
    setup = all = true; // #1326: the setup pull request runs every lane of its own, on Linux
  }
  const table = trusted.prGate.profiles;
  const parallel = table[table.default].ci.parallel;
  const requested = ["1", "true"].includes(process.env.TRICKSTER_SERIAL);
  if ((!DEFAULT_CHECK.test(config.prGate.localCheck) || config.ui?.screenshotLane))
    throw new Error("this project needs the one-job workflow: run trickster update --workflow (a lane run never runs the local check or the screenshots)");
  const base = config.branches.base;
  const changed = changedFiles(root, base);
  const log = console.log;
  console.log = console.error; // a gate note on stdout would corrupt the $GITHUB_OUTPUT line
  let clean;
  try { clean = cheapGates(ctx, changed, { base }); } finally { console.log = log; }
  if (!clean) throw new Error("the cheap gates are red (secret scan, tests-first or rule churn): see above");
  const plan = checkPlan(config, all ? [] : changed, { all, noPost: true, versionOnly: (file) => require("./readers").versionOnly(root, base, file), baseConfig: configAtBase(root, base), configLanes: configChanges(root, base, config),
    reach: require("./helper-reach").helperReach(root, allLanes(config)), readers: !all && changed.length && require("./readers").readersOf(root, allLanes(config), { base }) });
  for (const line of reachLines(plan)) console.error(line);
  if (!plan.lanes.length) throw new Error("no lane selected: the plan is empty");
  const bad = allLanes(config).find((lane) => ["_all", "_reads"].includes(lane.name) || !SAFE.test(lane.name));
  if (bad) throw new Error(`lane name ${JSON.stringify(bad.name)} must match [A-Za-z0-9._-]+; _all and _reads are reserved`);
  const serial = !setup && (requested || (!pr && !parallel));
  const event = process.env.GITHUB_EVENT_NAME, kind = pr ? (process.env.TRICKSTER_PR_DRAFT === "true" ? "build" : "pr") : event === "schedule" ? "nightly" : "main";
  const { systems, source, note } = setup ? { systems: ["linux"], source: "setup pull request" }
    : require("../lib/ci-systems").systemsFor({ config: trusted, variable: process.env.TRICKSTER_CI_SYSTEMS, check: kind });
  console.error(`ci systems (${kind}): ${systems.join(", ")} (${source})${note ? `; ${note}` : ""}`);
  if (!all && require("./version-proof").versionProof(ctx, trusted, systems)) {
    console.error("Version-only commit: this workflow's parent is green on the same base; no lanes run");
    return `lanes=[]\nsystems=${JSON.stringify(systems)}\nproof=version-parent`;
  }
  // #1269: the times are read only for a plan that has jobs
  const lanes = serial ? ["_all"] : require("./lane-times").jobNames(root, plan.lanes, { configured: allLanes(config), systems, base, pr, partMinutes: table[table.default].ci.partMinutes });
  if (!serial && (plan.unread || Object.entries(plan.readers || {}).some(([name, files]) => files.length && !plan.lanes.some((lane) => lane.name === name)))) lanes.push("_reads");
  return `lanes=${JSON.stringify(lanes)}\nsystems=${JSON.stringify(systems)}`;
}

module.exports = { planLine };
