// Usual check/agent times and activity counts; story and run signatures cache expensive reads independently of checks.
const fs = require("node:fs");
const path = require("node:path");
const { readAgentRuns } = require("../lib/agent-runs");
const { isRunning } = require("./run-rows");
const { failing } = require("../lib/failing-tests");
const { pidAlive } = require("../lib/parent-watch");
const { rowOf } = require("./rows");

const DAY = 86400000;
const CATCHERS = /^(?:card|security|isolation|spec|ux)-reviewer$/;
const LINE_MAX = 200;

/** The middle of the numbers, or undefined under `least` of them */
function middle(values, least) {
  if (values.length < least) return undefined;
  const sorted = [...values].sort((a, b) => a - b), at = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[at] : (sorted[at - 1] + sorted[at]) / 2;
}
const cut = (text) => (text.length > LINE_MAX ? `${text.slice(0, LINE_MAX - 1)}…` : text);

/** The first failed test's name with its file, else the output's last line */
function lineOf(output) {
  const text = String(output || "");
  const first = failing(text)[0];
  if (first) return cut(String(first));
  return cut(text.split(/\r?\n/).map((one) => one.trim()).filter(Boolean).pop() || "");
}

/** The lines under the first failing test (its TAP diagnostic), at most 4 */
function detailOf(output) {
  const lines = String(output || "").split(/\r?\n/), at = lines.findIndex((one) => /^\s*(?:✖|not ok \d+ -)\s/.test(one));
  if (at < 0) return [];
  const rest = lines.slice(at + 1), end = rest.findIndex((one) => /^(?:ok|not ok|✖|✔)\b/.test(one));
  return (end < 0 ? rest : rest.slice(0, end)).filter((one) => one.trim() && !/^\s*(?:---|\.\.\.)\s*$/.test(one)).slice(0, 4).map(cut);
}

/** The newest 10 runs' parts with the fields of value 1; `usual` from the last 5 whole green runs (not affected-only, not running) */
function checkParts(state, runs) {
  const whole = state.checks.filter((run) => !run.affected && run.lanes.length && run.lanes.every((lane) => ["green", "skipped"].includes(lane.status)) && !isRunning(run, state.now)).slice(0, 5);
  return runs.map((shown, at) => ({ ...shown, lanes: shown.lanes.map((part, index) => {
    const lane = state.checks[at]?.lanes[index] || {};
    const usual = middle(whole.flatMap((run) => run.lanes.filter((one) => one.name === lane.name && one.status === "green" && Number.isFinite(one.seconds)).map((one) => one.seconds)), 2);
    const extra = { usual, tail: Array.isArray(lane.tail) ? lane.tail.map((one) => cut(String(one))) : undefined, reason: typeof lane.reason === "string" ? cut(lane.reason) : undefined,
      startedAt: lane.startedAt, failCount: lane.failCount, batch: lane.batch, line: lane.status === "red" && lane.output ? lineOf(lane.output) : undefined,
      detail: lane.status === "red" && lane.output && detailOf(lane.output).length ? detailOf(lane.output) : undefined };
    return { ...part, ...Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== undefined)) };
  }) }));
}

/** The agents with `usual`: the middle of the last 10 finished runs of the role, none under 3 */
function agentUsual(state, agents) {
  const rows = state.allAgentRuns || [];
  return agents.map((agent) => {
    const usual = middle(rows.filter((row) => row.role === agent.role && Number.isFinite(row.seconds)).slice(0, 10).map((row) => row.seconds), 3);
    return usual === undefined ? agent : { ...agent, usual };
  });
}

const kept = new Map(); // state folder -> { key, rows }: the agent rows read whole, while runs.jsonl is the same
const stamp = (file) => { try { const one = fs.statSync(file); return `${one.size}:${one.mtimeMs}`; } catch { return "-"; } };
function allAgentRuns(dir, now) {
  const key = stamp(path.join(dir, "runs.jsonl")), old = kept.get(dir);
  if (old?.key === key) return old.rows;
  const rows = readAgentRuns(dir, now, Infinity);
  kept.set(dir, { key, rows });
  return rows;
}

/** { finished, runs, caught }, each { today, days7, days30 } */
function numbersOf(state) {
  const windows = (times) => Object.fromEntries([["today", 1], ["days7", 7], ["days30", 30]].map(([name, days]) => [name, times.filter((at) => state.now - at <= days * DAY).length]));
  const time = (at) => Date.parse(at);
  const rows = allAgentRuns(state.store.dir, state.now);
  const caught = new Map(rows.filter((row) => CATCHERS.test(row.role) && ["CHANGES", "BLOCKED"].includes(row.outcome)).map((row) => [row.agentId || `${row.at}|${row.role}|${row.story}`, time(row.at)]));
  return { finished: windows(state.list.items.map((item) => time(item.doneAt)).filter(Number.isFinite)), runs: windows(rows.map((row) => time(row.at))), caught: windows([...caught.values()]) };
}

/** The Codex jobs whose runner still lives: a killed runner leaves its job "running" (#1096) */
const codexRunning = (state) => (state.jobs || []).filter((job) => job.state === "running" && pidAlive(job.runnerPid)).map((job) => ({ story: job.id, since: job.startedAt }));

/** `data` of rows.js stateData with the new fields of value 1 and `status.needsList` */
function newState(state, data) {
  const { needsList } = require("./needs"), { planData } = require("./status-band");
  const withRuns = { ...state, allAgentRuns: allAgentRuns(state.store.dir, state.now) };
  // a finished story has no row on the page: its needs entry (drift's "Merged, but not done") carries what names it (#1175)
  const done = new Map(state.list.items.filter((item) => item.stage === "done").map((item) => [item.id, item]));
  const named = (entry) => {
    const item = done.get(entry.id);
    if (!item) return entry;
    const { id, title, short, link } = rowOf(item);
    return { ...entry, row: { id, title, short, link } };
  };
  return { ...data, status: { ...data.status, needsList: needsList(state).map(named) }, checks: checkParts(state, data.checks), agents: agentUsual(withRuns, data.agents), plan: planData(state), numbers: numbersOf(state), codex: codexRunning(state) };
}

module.exports = { newState, checkParts, agentUsual, numbersOf, allAgentRuns, middle };
