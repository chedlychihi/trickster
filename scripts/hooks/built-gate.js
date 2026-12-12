// A builder's `built` needs its green end check (#904, docs/specs/builder-end-check.md, values 5-7): one reading of the run log
// for the stop (no proof: no fact, one finding) and for the hand-back (no proof: refused with the command to run). The rows'
// `story`, `dirty` and `unapproved` are written by scripts/lanes/end-check.js. Tests: test/unit/builder-end-check-hook.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { builderCheckOf } = require("../story/builder-check");
const { parseRef } = require("../story/clone");
const { parseReport } = require("../story/fact-lines");
const { headOf } = require("./review-gate");

/** The run log's rows, read only: runs.js `read` would move a broken log aside. No file: no rows; a broken one throws */
function rowsOf(state) {
  try { return fs.readFileSync(path.join(state, "runs.jsonl"), "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse); } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

/**
 * The proof of a built claim at `commit` (the fact line's; none: the head of the story's branch) → {} (nothing asked),
 * { data } (proven; the built fact's extra fields) or { why, ask } (`ask` null: unreadable, never a reason to refuse)
 */
function proofOf(ctx, { id, role, commit }) {
  if (role !== "builder") return {};
  const cmd = `trickster check --no-post --story ${id}`;
  let sha9 = commit?.slice(0, 9) || "an unknown commit";
  const why = () => `built: no green "${cmd}" at ${sha9}`;
  try {
    if (builderCheckOf(ctx.root, ctx.store.config).value === "related") return {};
    const branch = ctx.store.read().items.find((one) => one.id === id)?.link?.branch;
    if (!branch) return {};
    const at = (commit || headOf(ctx, branch) || "").toLowerCase();
    if (!at) return { why: why(), ask: null };
    sha9 = at.slice(0, 9);
    const last = rowsOf(ctx.store.dir).findLast((row) => row.kind === "check" && row.branch === branch && parseRef(row.story)?.id === id);
    if (last?.status === "green" && !last.dirty && String(last.sha).toLowerCase().startsWith(at)) return { data: last.unapproved?.length ? { unapproved: last.unapproved } : {} };
    return { why: why(), ask: `Run ${cmd} at ${sha9}, then report again; if it stays red, report DONE_WITH_CONCERNS or BLOCKED without the fact line` };
  } catch { return { why: why(), ask: null }; }
}

/** A first line that says built without a fact line */
const saysDone = (report) => /^DONE(?!_WITH_CONCERNS)/.test(report);

/** Why the hand-back `message` is refused, or null: it claims built (fact line or first line DONE) with no proof */
function refusal(ctx, { id, role, message }) {
  const parsed = parseReport(message, role);
  const fact = parsed.facts.find((one) => one.kind === "built");
  if (!id || (!fact && (parsed.bad.some((one) => one.kind === "built") || !saysDone(String(message ?? "").trimStart())))) return null;
  return proofOf(ctx, { id, role, commit: fact?.data.commit }).ask || null;
}

module.exports = { proofOf, refusal, saysDone };
