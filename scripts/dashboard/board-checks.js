// The Board's Checks section (docs/specs/board-agents-checks.md): this PC's running and red checks, GitHub's (read by prs.js) with their
// story, and today's passed ones. Its own list: the ten newest in `checks` stay as they are.
const { isRunning } = require("./run-rows");
const { clip, MAX_TITLE } = require("../story/text");

const SHOWN = 20, KEPT = 12, LINE = 500;
const FAILED = /^\s*(?:✖|not ok \d+)/;
const COLOUR = /(?:\x1b|\^\[)\[[0-9;]*m/g; // gh prints an escape it does not let through as "^["

/** The first failing test with its indented lines, else the last 20: { test, lines, passed?, failed? }. `github`: a log of `gh run view` */
function linesOf(text, { github = false } = {}) {
  const all = String(text || "").split(/\r?\n/).map((line) => (github ? line.replace(/^[^\t]*\t[^\t]*\t\uFEFF?\S+Z ?/, "") : line).replace(COLOUR, ""));
  const count = (word) => { const found = all.map((line) => new RegExp(`^(?:#|ℹ) ${word} (\\d+)`).exec(line)).filter(Boolean).pop(); return found ? Number(found[1]) : undefined; };
  const at = all.findIndex((line) => FAILED.test(line));
  let lines = all.filter((line) => line.trim()).slice(-SHOWN);
  if (at >= 0) {
    const rest = all.slice(at + 1), end = rest.findIndex((line) => !/^\s/.test(line));
    lines = [all[at], ...(end < 0 ? rest : rest.slice(0, end)).filter((line) => line.trim() && !/^\s*(?:---|\.\.\.)\s*$/.test(line)).slice(0, KEPT)];
  }
  return { test: at >= 0, lines: lines.map((line) => line.slice(0, LINE)), passed: count("pass"), failed: count("fail") };
}

const passed = (run) => run.lanes.length > 0 && run.lanes.every((lane) => ["green", "skipped"].includes(lane.status));
/** The parts that run together (one batch) take the longest one's time; unknown when one part has no usual time */
function usualOf(lanes) {
  if (!lanes.every((lane) => lane.usual)) return undefined;
  const batches = new Map();
  lanes.forEach((lane, at) => { const key = lane.batch ?? `own ${at}`; batches.set(key, Math.max(batches.get(key) || 0, lane.usual)); });
  return [...batches.values()].reduce((sum, seconds) => sum + seconds, 0);
}

/** { boardChecks, prChecks, passedToday }: red first, then the newest */
function boardChecks(state) {
  const { redChecks } = require("./needs"), { checkParts } = require("./numbers");
  const byId = new Map(state.list.items.map((item) => [item.id, item]));
  const named = (branch, story, pr) => {
    const item = byId.get(story) || state.list.items.find((one) => (pr && one.link?.pr === pr) || (branch && branch !== "main" && one.link?.branch === branch));
    return item ? { story: item.id, title: clip(item.title, MAX_TITLE), ...(item.short ? { short: item.short } : {}) } : { story: undefined };
  };
  const running = state.checks.filter((run) => isRunning(run, state.now));
  const redOnes = redChecks({ ...state, agents: [] }); // also the ones an agent works on
  // newest first: a branch shows its newest red run, and none once a newer run of it has started
  const red = redOnes.filter((run, at) => !run.branch || (redOnes.findIndex((one) => one.branch === run.branch) === at
    && !running.some((one) => one.branch === run.branch && Date.parse(one.at) > Date.parse(run.at))));
  const picked = [...red, ...running];
  const list = checkParts({ ...state, checks: [...picked, ...state.checks] }, picked).map((run) => ({ // checkParts reads a run by its place
    id: run.id, at: run.at, branch: run.branch, ...named(run.branch, run.story), running: running.some((one) => one.id === run.id), usual: usualOf(run.lanes),
    lanes: run.lanes.map(({ name, status, seconds, startedAt, batch, usual, tail, output }) => ({ name, status, seconds, startedAt, batch, usual, tail,
      lines: status === "red" && output ? linesOf(output) : undefined })),
  }));
  const green = state.checks.filter(passed), today = new Date(state.now).toDateString();
  let last; // the newest passed run that names a story
  for (const run of green) { const story = named(run.branch, run.story); if (story.story !== undefined) { last = { at: run.at, ...story }; break; } }
  return {
    boardChecks: list,
    prChecks: state.prChecks && { ...state.prChecks, rows: state.prChecks.rows.map((row) => ({ ...row, ...named(row.branch, undefined, row.pr) })) },
    passedToday: { count: green.filter((run) => new Date(run.at).toDateString() === today).length, last },
  };
}

module.exports = { boardChecks, linesOf };
