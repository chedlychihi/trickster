// The Board's Checks section (docs/specs/board-agents-checks.md): this PC's running and red checks, GitHub's (read by prs.js) with their
// story, and today's passed ones. Its own list: the ten newest in `checks` stay as they are.
const { isRunning } = require("./run-rows");
const { linesOf } = require("./prs");
const { clip, MAX_TITLE } = require("../story/text");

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

module.exports = { boardChecks };
