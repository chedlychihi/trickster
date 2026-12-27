// The one needs list for /api/state: exclude held work, keep every owner answer and finished Codex change.
const { isRunning } = require("./run-rows");
const { mergedByPr } = require("./placement");
const { isRoundCap } = require("../story/steps");
const { openProposals, mergeNeedsUser } = require("../story/needs-you");
const { refOf } = require("../story/clone");
const { viewsOf } = require("./story-view");
const { headOf } = require("./branch-heads");

const KINDS = ["blocker", "round cap", "question", "look", "merge", "codex", "proposal", "check", "drift"];
const ANSWERS = ["more", "accept", "split", "drop"];
const proposals = (item) => openProposals(item).length;

const diffs = new Map(); // job id + start + finish -> has changes; the Changes view's own diff (codex/tree.js) is read once a job
/** Does the finished job have changes to collect? The Codex pages' own diff says "No changes."; a job whose diff cannot be read is shown (unknown) */
function hasChanges(job) {
  if (typeof job.changed === "boolean") return job.changed; // saved when the job ended (#1175)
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

/** Since when the row waits: a question's or proposal's `at`, the newest look-asked fact, the approval of the branch head, the job's end.
 * Not known: undefined */
function sinceOf(state, kind, item) {
  const newest = (name, fits = () => true) => {
    const own = [String(item.id), refOf(item.id, state.store?.clone?.())];
    return (state.facts || []).findLast((fact) => fact.kind === name && own.includes(String(fact.story)) && fits(fact))?.ts;
  };
  if (kind === "look") return newest("look-asked");
  if (kind === "merge") { // an approval of an older commit is not when this one began to wait
    const head = item.link?.branch && headOf(state.root, item.link.branch);
    return head ? newest("approved", (fact) => fact.data?.sha === head) : undefined;
  }
  if (kind === "codex") return (state.jobs || []).find((job) => job.id === item.id && job.state === "done")?.finishedAt;
  if (kind === "proposal") return openProposals(item)[0]?.at;
  return (item.steps || []).find((step) => !step.done && (step.type === "question" || isRoundCap(step)))?.at;
}

/** A merge that waits for something else than the owner: it is queued or running, or the merge would refuse it (a red check, open steps,
 * unanswered lows) */
const mergeWaits = (record) => Boolean(record.merging || record.open || record.lows || record.check?.state === "failed");

/** [{ kind, id?, run?, since?, updatedAt?, address?, command?, answers? }], the longest wait first, an unknown one last */
function needsList(state) {
  const items = state.list.items.filter((item) => !["done", "inbox", "hold"].includes(item.stage));
  const rows = [];
  const known = (since) => (Number.isFinite(Date.parse(since)) ? { since } : {});
  const add = (kind, item, more) => rows.push({ kind, id: item.id, updatedAt: item.updatedAt, ...known(sinceOf(state, kind, item)), ...more });
  const drift = state.drift || [], merged = new Set(drift.filter((gap) => gap.gap === "merged-not-done").map((gap) => gap.id));
  const answer = (item) => ({ address: `/api/stories/${item.id}/answer` });
  let views; // the one record a story, made only when a row could be a merge
  const recordOf = (item) => (views ??= viewsOf(state))[item.id] || {};
  for (const item of items) {
    if (item.needs && !(item.stage === "look" && item.needs.startsWith("your look:"))) {
      const cap = (item.steps || []).some((step) => !step.done && isRoundCap(step));
      add(item.needs.startsWith("Blocker:") ? "blocker" : cap ? "round cap" : "question", item, { ...answer(item), ...(cap ? { answers: ANSWERS } : {}) });
    } else if (item.stage === "look") add("look", item, { address: `/api/story/${item.id}/look` });
    else if ((item.stage === "merge" || mergedByPr(item, state.prs)) && !merged.has(item.id) && !mergeWaits(recordOf(item)) && mergeNeedsUser(state.store, item, state.facts)) add("merge", item, { command: `trickster merge ${item.link?.pr || item.id}`, ...(recordOf(item).check?.state === "passed" ? { passed: true } : {}) });
    else if ((state.jobs || []).some((job) => job.id === item.id && job.state === "done" && hasChanges(job))) {
      const { files } = state.jobs.find((job) => job.id === item.id && job.state === "done"); // the count codexDone gives (numbers.js)
      add("codex", item, { command: `trickster codex collect ${item.id}`, address: `/codex/${item.id}/changes`, ...(files?.total ? { files: Number(files.total) } : {}) });
    }
    else if (proposals(item)) add("proposal", item, { address: `/story/${item.id}`, count: proposals(item) });
  }
  const seen = new Set(rows.map((row) => row.id));
  for (const run of redChecks(state)) {
    const id = run.story ?? state.list.items.find((item) => item.link?.branch === run.branch && run.branch !== "main")?.id;
    if (id != null && seen.has(id)) continue;
    if (id != null) seen.add(id);
    const story = state.list.items.find((item) => item.id === id);
    rows.push({ kind: "check", ...(id != null ? { id, updatedAt: story?.updatedAt } : {}), ...known(run.at), run: run.id, command: `trickster check${run.branch && run.branch !== "main" ? "" : " --all"}` });
  }
  for (const gap of drift.filter((one) => one.gap !== "merged-not-done")) { // that one stands in Done (#1194). A new idea has no track yet: it waits in To do, not in Needs you (#1021)
    const item = state.list.items.find((one) => one.id === gap.id);
    // no track is no gap (#1192): the page's "stories without a home" row is made from these two
    if (item.stage !== "inbox" && !["no-track", "general"].includes(gap.gap)) add("drift", item, { command: gap.command, gap: gap.gap });
  }
  const waited = (row) => Date.parse(row.since) || Number.MAX_SAFE_INTEGER, drifts = (row) => Number(row.kind === "drift");
  return rows.map((row, at) => ({ row, at })).sort((a, b) => drifts(a.row) - drifts(b.row) || waited(a.row) - waited(b.row) || KINDS.indexOf(a.row.kind) - KINDS.indexOf(b.row.kind) || a.at - b.at).map((one) => one.row);
}

module.exports = { needsList, redChecks, hasChanges, KINDS };
