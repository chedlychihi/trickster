// `trickster check --plan [--all]` (docs/specs/parallel-ci-jobs.md, value 3): the one place the CI lane list is made.
// Prints `lanes=["a","b"]` (the $GITHUB_OUTPUT format); runs no lane and no gate, writes no state. Refusals throw.
const { DEFAULT_CHECK, configChanges } = require("./unapproved");
const { changedFiles, checkPlan } = require("./plan");

const SAFE = /^[A-Za-z0-9._-]+$/; // a lane name reaches a shell and a job name

function planLine(ctx, opts = {}) {
  const all = opts.all === true;
  if (opts.light || opts.lane || opts.noPost || opts.story) throw new Error("--plan takes only --all");
  const { config, root } = ctx;
  if (!DEFAULT_CHECK.test(config.prGate.localCheck) || config.ui?.screenshotLane)
    throw new Error("this project needs the one-job workflow: run trickster update --workflow (a lane run never runs the local check or the screenshots)");
  const base = config.branches.base;
  const files = all ? [] : changedFiles(root, base);
  const plan = checkPlan(config, files, { all, noPost: true, configLanes: configChanges(root, base, config) });
  if (!plan.lanes.length) throw new Error("no lane selected: the plan is empty");
  const bad = plan.lanes.find((lane) => !SAFE.test(lane.name));
  if (bad) throw new Error(`lane name ${JSON.stringify(bad.name)} must match [A-Za-z0-9._-]+`);
  return `lanes=${JSON.stringify(plan.lanes.map((lane) => lane.name))}`;
}

module.exports = { planLine };
