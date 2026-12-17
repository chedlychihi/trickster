// A builder's `built` needs its green end check (#904, docs/specs/builder-end-check.md, values 5-7): one reading of the run log
// for the stop (no proof: no fact, one finding) and for the hand-back (no proof: refused with the command to run). The rows'
// `story`, `dirty` and `unapproved` are written by scripts/lanes/end-check.js. Tests: test/unit/builder-end-check-hook.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { builderCheckOf } = require("../story/builder-check");
const { parseRef } = require("../story/clone");
const { parseReport } = require("../story/fact-lines");
const { headOf } = require("./review-gate");

/** The line a builder reports instead of an After picture (#892 value 11); the stop copies it into the story's log */
const noPictureOf = (message) => /^[ \t]*no picture:[ \t]*\S.*$/m.exec(String(message ?? ""))?.[0].trim() || null;

/**
 * #892 value 11: a screen change (the branch's files against the base) needs an `After: <screen> <width>` newer than the last
 * tests-written fact, one for each `<screen> <width>: final` picture, or one at all without a drawing → the refusal text, or null.
 * Anything unreadable (git, the base, the lists) asks nothing.
 */
function picturesAsk(ctx, { id, branch, message }) {
  try {
    const config = ctx.store.config;
    if (!config.ui || noPictureOf(message) || require("./agents-status-lib").isTiny(ctx, id)) return null;
    const files = require("../checks/files").changedFiles(ctx.root, config.branches.base, branch);
    if (!require("../lib/ui-targets").isScreenChange(files, config)) return null;
    const pictures = ctx.store.read().items.find((one) => one.id === id)?.pictures || [];
    const tests = require("../story/facts").readFacts(ctx.store.factsFile).facts.findLast((one) => one.kind === "tests-written" && parseRef(one.story)?.id === id);
    const since = tests ? Date.parse(tests.ts) : -1;
    const label = (one) => String(one?.label ?? "").trim();
    const fresh = pictures.filter((one) => /^after\b/i.test(label(one)) && (Date.parse(one.at) || 0) > since);
    const afterOf = (screen) => fresh.some((one) => label(one).replace(/^after:?\s*/i, "").toLowerCase() === screen.toLowerCase());
    const finals = [...new Set(pictures.map(label).filter((one) => /: final$/i.test(one)).map((one) => one.replace(/: final$/i, "").trim()))];
    const missing = finals.length ? finals.filter((screen) => !afterOf(screen)) : fresh.length ? [] : ["<screen> <width>"];
    if (!missing.length) return null;
    const cmd = (screen) => `trickster story picture ${id} <png> --label "After: ${screen}"`;
    return `built: no After picture newer than the tests for ${missing.map((screen) => `"After: ${screen}"`).join(", ")}. Add each: ${missing.map(cmd).join(" ; ")}. A picture that cannot be shot: report a line "no picture: <reason>"`;
  } catch { return null; }
}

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
function proofOf(ctx, { id, role, commit, branch: named, message }) {
  if (role !== "builder") return {};
  const cmd = `trickster check --no-post --story ${id}`;
  let sha9 = commit?.slice(0, 9) || "an unknown commit";
  const why = () => `built: no green "${cmd}" at ${sha9} (no green check at ${sha9})`;
  try {
    const { name, value } = builderCheckOf(ctx.root, ctx.store.config);
    // #973: only light asks no After picture; every other profile does, whatever its builderCheck
    const picturesOf = (branch) => (name === "light" ? null : picturesAsk(ctx, { id, branch, message }));
    const linked = ctx.store.read().items.find((one) => one.id === id)?.link?.branch;
    if (!linked) return {};
    const branch = named || linked; // #997: the line's own branch decides; the link is the fallback
    const proven = (data) => { const pictures = picturesOf(branch); return pictures ? { why: pictures, ask: pictures } : { data }; };
    if (value === "related") { const pictures = picturesOf(branch); return pictures ? { why: pictures, ask: pictures } : {}; }
    const head = (headOf(ctx, branch) || "").toLowerCase();
    if (!head) return { why: `built: branch ${branch} not found`, ask: null };
    const at = (commit || head).toLowerCase();
    sha9 = at.slice(0, 9);
    if (!head.startsWith(at)) // #997: a commit that is not the head proves nothing, for every value
      return { why: `built: commit ${sha9} is not the head ${head.slice(0, 9)} of ${branch}`, ask: `Report built at the current branch head ${head.slice(0, 9)}; run ${cmd} there when builderCheck is new` };
    if (value === "none") return proven({});
    const last = rowsOf(ctx.store.dir).findLast((row) => row.kind === "check" && row.branch === branch && parseRef(row.story)?.id === id);
    // a row written under another builderCheck (the worktree's config) proves nothing; a full lanes run names none
    const other = last?.builderCheck && last.builderCheck !== value;
    if (last?.status === "green" && !last.dirty && !other && !(value === "new" && last.unapproved?.length) && String(last.sha).toLowerCase().startsWith(at)) {
      return proven(last.unapproved?.length ? { unapproved: last.unapproved } : {});
    }
    return { why: why(), ask: `Run ${cmd} at ${sha9}, then report again; if it stays red, report DONE_WITH_CONCERNS or BLOCKED without the fact line` };
  } catch { return { why: why(), ask: null }; }
}

/** A first line that says built without a fact line */
const saysDone = (report) => /^DONE(?!_WITH_CONCERNS)/.test(report);

/** Why the hand-back `message` is refused, or null: it claims built (fact line or first line DONE) with no proof */
function refusal(ctx, { id, role, message }) {
  const parsed = parseReport(message, role);
  const fact = parsed.facts.find((one) => one.kind === "built");
  if (!id) return null;
  const asks = parsed.facts.map((one) => require("../story/fact-check").factProblem(ctx, id, role, one, message).ask).filter(Boolean);
  if (asks.length) return asks.join("; ");
  if (fact || parsed.bad.some((one) => one.kind === "built") || !saysDone(String(message ?? "").trimStart())) return null;
  return proofOf(ctx, { id, role, message }).ask || null;
}

/** Would the gate ask this story for a picture (a `no picture:` line aside)? Only then the line is worth a log entry */
const asked = (ctx, id) => { const branch = ctx.store.read().items.find((one) => one.id === id)?.link?.branch; return !!branch && !!picturesAsk(ctx, { id, branch }); };

module.exports = { asked, proofOf, refusal, saysDone, noPictureOf };
