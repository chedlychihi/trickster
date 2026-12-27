// A builder's `built` needs its green end check (#904, values 5-7): one reading of the run log
// for the stop (no proof: no fact, one finding) and for the hand-back (no proof: refused with the command to run). The rows'
// `story`, `dirty` and `unapproved` are written by scripts/lanes/end-check.js. Tests: test/unit/builder-end-check-hook.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { builderCheckOf } = require("../story/builder-check");
const { parseRef } = require("../story/clone");
const { headOf } = require("./review-gate");

const noPictureOf = (message) => require("../lib/after-picture").noPictureOf(message);

/** The builder's stop asks ship's question (lib/after-picture.js) → the refusal text, or null */
function picturesAsk(ctx, { id, branch, message }) {
  const config = ctx.store.config;
  if (!config.ui) return null;
  const found = require("../lib/after-picture").afterPicture(ctx.root, ctx.store, { id, base: config.branches.base, head: branch, config, message });
  return found?.ask ? `built: ${found.ask}` : null;
}

/** The run log's rows, read only: runs.js `read` would move a broken log aside. No file: no rows; a broken one throws */
function rowsOf(state) {
  try { return fs.readFileSync(path.join(state, "runs.jsonl"), "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse); } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

/** Does a check row prove a build? Green, clean, run under this builderCheck (a full lanes run names none), under `new`
 *  no unapproved lane, and no part of the story still open (#1208) */
function proves(row, value, item) {
  return row?.status === "green" && !row.dirty && !(row.builderCheck && row.builderCheck !== value) && !(value === "new" && row.unapproved?.length)
    && !(row.part && !require("../checks/old-tests").shipParts(item, row.part));
}

/**
 * The proof of a built claim at `commit` (the fact line's; none: the head of the story's branch) → {} (nothing asked),
 * { data } (proven; the built fact's extra fields) or { why, ask } (`ask` null: unreadable, never a reason to refuse)
 */
function proofOf(ctx, { id, role, commit, branch: named, part, message }) {
  if (role !== "builder") return {};
  const cmd = `trickster check --no-post --story ${id}`;
  let sha9 = commit?.slice(0, 9) || "an unknown commit";
  const why = () => `built: no green "${cmd}" at ${sha9} (no green check at ${sha9})`;
  try {
    const story = ctx.store.read().items.find((one) => one.id === id);
    const lacking = story && require("../story/steps-ship").partMissing(story, part);
    if (lacking) return { why: `built: ${lacking}`, ask: lacking };
    const { name, value } = builderCheckOf(ctx.root, ctx.store.config);
    // #973: only light asks no After picture; every other profile does, whatever its builderCheck
    const picturesOf = (branch) => (name === "light" ? null : picturesAsk(ctx, { id, branch, message }));
    const linked = ctx.store.read().items.find((one) => one.id === id)?.link?.branch;
    if (!linked) return {};
    const branch = named || linked; // #997: the line's own branch decides; the link is the fallback
    const proven = (data) => { const pictures = picturesOf(branch); return pictures ? { why: pictures, ask: pictures } : { data }; };
    if (value === "related") { // headOf refuses a malformed name before git sees it; no such branch: nothing to judge
      const pictures = headOf(ctx, branch) ? picturesOf(branch) : null;
      return pictures ? { why: pictures, ask: pictures } : {};
    }
    const head = (headOf(ctx, branch) || "").toLowerCase();
    if (!head) return { why: `built: branch ${branch} not found`, ask: null };
    const at = (commit || head).toLowerCase();
    sha9 = at.slice(0, 9);
    if (["new", "none"].includes(value) && !head.startsWith(at))
      return { why: `built: commit ${sha9} is not the head ${head.slice(0, 9)} of ${branch}`, ask: `Report built at the current branch head ${head.slice(0, 9)}; run ${cmd} there when builderCheck is new` };
    if (value === "none") return proven({});
    const last = rowsOf(ctx.store.dir).findLast((row) => row.kind === "check" && row.branch === branch && parseRef(row.story)?.id === id);
    if (proves(last, value, ctx.store.read().items.find((one) => one.id === id)) && String(last.sha).toLowerCase().startsWith(at)) {
      return proven(last.unapproved?.length ? { unapproved: last.unapproved } : {});
    }
    return { why: why(), ask: `Run ${cmd} at ${sha9}, then report again; if it stays red, report DONE_WITH_CONCERNS or BLOCKED without the fact line` };
  } catch { return { why: why(), ask: null }; }
}

/** Does the last end check of the story at `commit` prove it? Unreadable or none: no */
function greenAt(ctx, id, commit) {
  try {
    const last = rowsOf(ctx.store.dir).findLast((row) => row.kind === "check" && parseRef(row.story)?.id === id && commit && String(row.sha).startsWith(commit));
    return proves(last, builderCheckOf(ctx.root, ctx.store.config).value, ctx.store.read().items.find((one) => one.id === id));
  } catch { return false; }
}

/** A first line that says built without a fact line */
const saysDone = (report) => /^DONE(?!_WITH_CONCERNS)/.test(report);

/** Would the gate ask this story for a picture (a `no picture:` line aside)? Only then the line is worth a log entry */
const asked = (ctx, id) => { const branch = ctx.store.read().items.find((one) => one.id === id)?.link?.branch; return !!branch && !!picturesAsk(ctx, { id, branch }); };

module.exports = { greenAt, asked, proofOf, saysDone, noPictureOf };
