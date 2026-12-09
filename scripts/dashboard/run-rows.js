// Running and finished checks share one rule, including a record left behind by a crashed check process.
const fs = require("node:fs");
const path = require("node:path");
const { esc, ago, laneTime } = require("./html");
const { dot, STATUSES } = require("./ui/dot");
const { idPill } = require("./ui/id-pill");
const { waitingIn } = require("./registry");
const { alive, pendingLane, isRunning } = require("../lib/check-runs"); // moved to lib/check-runs.js (#698)
const resultOf = (run, now) => run.stopped || (run.lanes.some(pendingLane) && !isRunning(run, now)) ? "stopped" : run.red || run.lanes.some((lane) => lane.status === "red") ? "failed" : "passed";
const nameOf = (run) => run.pr ? `PR #${run.pr}` : run.branch || `check ${new Date(run.at || 0).toLocaleTimeString("en-GB")}`;
const minutes = (seconds) => `${Math.max(0, Math.round((seconds || 0) / 60))} min`;
const elapsed = (at, now) => minutes((now - Date.parse(at)) / 1000);
const ageOf = (at, now) => ago(at, Date.parse(at) + Math.max(0, Math.round((now - Date.parse(at)) / 60000)) * 60000);
const marks = STATUSES;
const laneDot = (lane) => dot({ status: Object.hasOwn(marks, lane.status) ? lane.status : "faint", title: lane.name });
/** Does a running merge train hold this story's PR (its record's `prs`)? Then the story is merging, not waiting on the owner (#363) */
const heldByTrain = (item, state) => Boolean(item.link?.pr) && (state.checks || []).some((run) => run.kind === "train" && isRunning(run, state.now) && (run.prs || []).map(String).includes(String(item.link.pr)));
function usual(run, checks, now) {
  if (!run.branch) return null;
  const names = (one) => one.lanes.map((lane) => lane.name).sort().join("\0");
  const totals = checks.filter((one) => one.id !== run.id && one.branch === run.branch && !isRunning(one, now)
    && resultOf(one, now) === "passed" && one.lanes.every((lane) => ["green", "skipped"].includes(lane.status))
    && names(one) === names(run))
    .slice(0, 5).map((one) => one.seconds).sort((a, b) => a - b);
  if (totals.length < 2) return null;
  const i = Math.floor(totals.length / 2);
  const median = totals.length % 2 ? totals[i] : (totals[i - 1] + totals[i]) / 2;
  return median > 0 ? median : null; // no usual time: the row shows only its elapsed time
}
/** A run chip's title (#237): `<Stage label> · #<id> <title>`, the registry's label (an extension stage it waits in first) */
function chipTitle(item, state, registry) {
  if (!item) return "";
  const stage = waitingIn(item, registry.stages, state.kinds?.get(item.id)) || registry.stages.find((one) => one.id === item.stage);
  return `${stage?.label || item.stage} · #${item.id} ${item.title}`;
}
const STATUS = { passed: "✓ passed", failed: "✕ failed", stopped: "stopped" };
/** Recent runs use the same tag; an empty cell keeps the row's grid. */
const runPill = (item, id, state, registry) => !id ? "<span></span>" : idPill({ id, stage: item?.stage, href: `/story/${encodeURIComponent(id)}`, shape: "tag", title: chipTitle(item, state, registry) });
/** One cell per lane: name, status mark, time */
const lanePills = (run) => `<div class="run-lanes">${run.lanes.map((lane) => `<span class="run-cell ${esc(lane.status)}" data-lane-pill="${esc(lane.name)}">${esc(lane.name)} ${laneDot(lane)} ${lane.seconds == null ? "" : laneTime(lane.seconds)}</span>`).join("")}</div>`;
/** The last `n` finished runs: one line each and their "1 passed · 2 failed" summary */
function recentRuns(state, registry, n) {
  const finished = state.checks.filter((run) => !isRunning(run, state.now)).slice(0, n);
  const results = finished.map((run) => resultOf(run, state.now));
  const rows = finished.map((run, i) => {
    const result = results[i], item = state.list.items.find((one) => one.id === run.story);
    const recent = result === "failed" && state.now - Date.parse(run.at) - run.seconds * 1000 < 10 * 60000;
    return `<div class="last-run${recent ? " recent-failure" : ""}" data-recent-run>${runPill(item, run.story, state, registry)}<span class="ellipsis">${esc(item?.title || nameOf(run))}</span><span class="check-dots">${run.lanes.map((lane) => laneDot(result === "stopped" && pendingLane(lane) ? { ...lane, status: "stopped" } : lane)).join("")}</span><span class="run-status ${result}">${STATUS[result]}</span><span class="muted">${minutes(run.seconds)}</span><span class="faint">${esc(ageOf(run.at, state.now))}</span><a class="button" href="/runs/${esc(run.id)}">Log</a></div>`;
  }).join("");
  const summary = ["passed", "failed", "stopped"].map((one) => [one, results.filter((result) => result === one).length]).filter(([, count]) => count).map(([one, count]) => `${count} ${one}`).join(" · ");
  return { count: finished.length, rows, summary };
}
module.exports = { heldByTrain, alive, pendingLane, isRunning, resultOf, nameOf, laneDot, minutes, elapsed, usual, lanePills, recentRuns };
