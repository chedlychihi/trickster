// The one list of what waits for the owner (docs/specs/new-dashboard-data.md, Spec value 2; #947): `status.needsList`, one function,
// one row a story (its first kind), in the order of KINDS. Its length is the number on every new page; the Checks badge uses `redChecks`.
// Pure over the read state. Tests: test/journeys/dashboard-needs.test.js, test/dashboard/top-hotfix.test.js.
const { heldByTrain, isRunning } = require("./run-rows");
const { mergedByPr } = require("./board-truth");
const { isRoundCap } = require("../story/steps");

const KINDS = ["blocker", "round cap", "question", "look", "merge", "codex", "proposal", "check"];
const ANSWERS = ["more", "accept", "split", "drop"];
const proposals = (item) => (item.log || []).filter((entry) => entry.type === "proposal" || entry.kind === "later").length;

const diffs = new Map(); // job id + start + finish -> has changes; the Changes view's own diff (codex/tree.js) is read once a job
/** Does the finished job have changes to collect? The Codex pages' own diff says "No changes."; a job whose diff cannot be read is shown (unknown) */
function hasChanges(job) {
  const key = `${job.id}|${job.startedAt}|${job.finishedAt}|${job.worktree}`;
  if (!diffs.has(key)) {
    try { diffs.set(key, require("./story-codex").jobChanges(job).length > 0); } catch { diffs.set(key, true); }
  }
  return diffs.get(key);
}

/** The finished red runs still open that no agent works on: on main, or on a branch an open story holds, with no later green run of the branch */
function redChecks(state) {
  const done = (run) => !isRunning(run, state.now); // asked only of the runs it matters for: a process check of each of hundreds of old records took 2 s cold
  const open = new Map(state.list.items.filter((item) => item.stage !== "done" && item.link?.branch).map((item) => [item.link.branch, item]));
  const fixed = (run) => state.checks.some((one) => one.branch === run.branch && Date.parse(one.at) > Date.parse(run.at) && (run.branch === "main" || !one.red) && done(one)); // main: only its latest run counts
  const worked = (run) => { const id = run.story ?? open.get(run.branch)?.id; return id != null && (state.agents || []).some((agent) => agent.story === id); };
  return state.checks.filter((run) => run.red && done(run) && (!run.branch || run.branch === "main" || open.has(run.branch)) && !fixed(run) && !worked(run));
}

/** [{ kind, id?, run?, updatedAt?, address?, command?, answers? }] */
function needsList(state) {
  const items = state.list.items.filter((item) => item.level !== "main" && !["done", "inbox", "hold"].includes(item.stage));
  const rows = [];
  const add = (kind, item, more) => rows.push({ kind, id: item.id, updatedAt: item.updatedAt, ...more });
  const answer = (item) => ({ address: `/api/stories/${item.id}/answer` });
  for (const item of items) {
    const held = heldByTrain(item, state);
    if (item.needs && !(item.stage === "look" && item.needs.startsWith("your look:"))) {
      const cap = (item.steps || []).some((step) => !step.done && isRoundCap(step));
      add(item.needs.startsWith("Blocker:") ? "blocker" : cap ? "round cap" : "question", item, { ...answer(item), ...(cap ? { answers: ANSWERS } : {}) });
    } else if (item.stage === "look") add("look", item, { address: `/api/story/${item.id}/look` });
    else if ((item.stage === "merge" || mergedByPr(item, state.prs)) && !held) add("merge", item, { command: `trickster merge ${item.link?.pr || item.id}` });
    else if ((state.jobs || []).some((job) => job.id === item.id && job.state === "done" && hasChanges(job))) add("codex", item, { command: `trickster codex collect ${item.id}`, address: `/codex/${item.id}/changes` });
    else if (proposals(item)) add("proposal", item, { address: `/story/${item.id}` });
  }
  const seen = new Set(rows.map((row) => row.id));
  for (const run of redChecks(state)) {
    const id = run.story ?? state.list.items.find((item) => item.link?.branch === run.branch && run.branch !== "main")?.id;
    if (id != null && seen.has(id)) continue;
    if (id != null) seen.add(id);
    const story = state.list.items.find((item) => item.id === id);
    rows.push({ kind: "check", ...(id != null ? { id, updatedAt: story?.updatedAt } : {}), run: run.id, command: `trickster check${run.branch && run.branch !== "main" ? "" : " --all"}` });
  }
  return rows.map((row, at) => ({ row, at })).sort((a, b) => KINDS.indexOf(a.row.kind) - KINDS.indexOf(b.row.kind) || a.at - b.at).map((one) => one.row);
}

module.exports = { needsList, redChecks, hasChanges, KINDS };
