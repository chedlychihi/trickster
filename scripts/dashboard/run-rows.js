// Shared check states; the new dashboard draws them in Preact.
const { alive, pendingLane, isRunning } = require("../lib/check-runs");
const resultOf = (run, now) => run.stopped || (run.lanes.some(pendingLane) && !isRunning(run, now)) ? "stopped" : run.red || run.lanes.some((lane) => lane.status === "red") ? "failed" : "passed";
const heldByTrain = (item, state) => Boolean(item.link?.pr) && (state.checks || []).some((run) => run.kind === "train" && isRunning(run, state.now) && (run.prs || []).map(String).includes(String(item.link.pr)));
module.exports = { heldByTrain, alive, pendingLane, isRunning, resultOf };
