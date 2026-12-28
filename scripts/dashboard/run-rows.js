// Shared check states; the new dashboard draws them in Preact.
const { alive, pendingLane, isRunning } = require("../lib/check-runs");
const { pidAlive } = require("../lib/parent-watch");
const resultOf = (run, now) => run.stopped || (run.lanes.some(pendingLane) && !isRunning(run, now)) ? "stopped" : run.red || run.lanes.some((lane) => lane.status === "red") ? "failed" : "passed";
/** The Codex jobs whose runner lives: { story, since } */
const codexRunning = (state) => (state.jobs || []).filter((job) => job.state === "running" && pidAlive(job.runnerPid)).map((job) => ({ story: job.id, since: job.startedAt }));

module.exports = { codexRunning, alive, pendingLane, isRunning, resultOf };
