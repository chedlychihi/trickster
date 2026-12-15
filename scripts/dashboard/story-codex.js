// A finished job is read once, through the safe staging clone; a changed git setup is refused even for a kept diff.
const { changeSet, checkGitSetup } = require("../codex/tree");
const kept = new Map();
function jobChanges(job) {
  checkGitSetup(job);
  const key = JSON.stringify([job.id, job.startedAt, job.finishedAt, job.worktree, job.base]);
  if (!kept.has(key)) kept.set(key, changeSet(job));
  return kept.get(key);
}
function codexOf(job) {
  if (!job) return null;
  const data = { state: job.state, reason: job.reason, startedAt: job.startedAt, finishedAt: job.finishedAt, collectedAt: job.collectedAt, files: [] };
  if (job.state === "done") {
    try { data.files = jobChanges(job).map(({ diff, ...file }) => file); }
    catch (error) { data.state = "unreadable"; data.reason = error.message; }
  }
  return data;
}
// The owner reads this before a collect with no sandbox: a cut diff says so.
function cut(text) {
  const lines = text.split("\n");
  return lines.length <= 2000 ? text : [...lines.slice(0, 1999), `… ${lines.length - 1999} more lines not shown: open Full change`].join("\n");
}
function fileDiff(state, rawId, params) {
  const job = state.jobs.find((one) => String(one.id) === rawId);
  if (!job) return { status: 404, body: { error: "No Codex job" } };
  const n = params.get("file");
  if (params.getAll("file").length !== 1 || !/^(0|[1-9]\d*)$/.test(n || "")) return { status: 400, body: { error: "file is a place in the job's file list" } };
  if (job.state !== "done") return { status: 409, body: { error: "The job has no change to read" } };
  try {
    const file = jobChanges(job)[Number(n)];
    return file ? { status: 200, body: { text: cut(file.diff) } } : { status: 404, body: { error: "No such file in the job" } };
  } catch (error) { return { status: 409, body: { error: error.message } }; }
}
module.exports = { codexOf, fileDiff, jobChanges };
