// One validator for a `tests-written` or `built` fact line (#997 Part A): the hand-back and the stop
// judge the same line the same way, against the branch the line names (the story's link is only the fallback), and a refusal
// states its one cause. Tests: test/story/fact-recording.test.js, test/unit/builder-end-check-hook*.test.js.
const { parseRef } = require("./clone");
const { parseReport } = require("./fact-lines");
const { proofOf, saysDone } = require("../hooks/built-gate");

/** The branch of the agent's brief: its start's `branch` on the story's facts, or null */
function briefBranch(ctx, id, role) {
  const { facts } = require("./facts").readFacts(ctx.store.factsFile);
  return facts.findLast((one) => one.kind === "agent-started" && parseRef(one.story)?.id === id && one.data?.role === role && one.data?.branch)?.data.branch || null;
}

/** `tests-written`: the branch exists, the line's commit has a Tests first: line (before any code), failing > 0 → { why, ask } or {} */
function testsProblem(ctx, { branch, commit, failing }) {
  const { headOf } = require("../hooks/review-gate");
  const { branchCommits, testsFirst, laterTests } = require("../checks/feature-tests");
  const bad = (why) => ({ why, ask: `${why}; send the line again for a commit of the branch with a Tests first: line, with failing=<n> above 0, or report BLOCKED without the fact line` });
  if (!headOf(ctx, branch)) return { why: `branch ${branch} not found`, ask: null }; // gone or force-pushed: no line fixes it
  const commits = branchCommits(ctx.root, ctx.store, branch).filter((one) => !one.merge);
  const { tests } = testsFirst(commits, ctx.store.config); // before any code commit; a spec or docs commit may precede it (#1012)
  if (!tests.length) return bad(`first commit "${commits[0]?.subject ?? "none"}" is not Tests first:`);
  const named = commits.find((one) => one.hash.startsWith(commit.toLowerCase()));
  // a part's tests-only commit after a sibling's code (#1121) counts too
  if (named && !tests.includes(named) && laterTests(commits, named.hash, ctx.store.config)) return failing > 0 ? {} : bad("failing=0: the tests must fail before the code exists");
  if (!tests.some((one) => one.hash.startsWith(commit.toLowerCase()))) return bad(`commit ${commit.slice(0, 9)} is not a Tests first: commit of ${branch} before its code (the first: ${tests[0].hash.slice(0, 9)})`);
  return failing > 0 ? {} : bad("failing=0: the tests must fail before the code exists");
}

/**
 * The verdict on one fact line → {} (nothing asked), { data } (proven; the fact's extra fields) or { why, ask } (`ask` null: the
 * agent cannot fix it, never a reason to refuse the hand-back). `message` is the report (for the `no picture:` line).
 */
function factProblem(ctx, id, role, fact, message) {
  const { kind, data } = fact;
  if (!["tests-written", "built"].includes(kind) || !id) return {};
  try {
    // the base, a protected branch or HEAD, however spelled (the review gate's list): never a story's own branch
    const plain = (name) => String(name).replace(/^(?:refs\/)?heads\//i, "").toLowerCase();
    const { base, protected: guarded = [] } = ctx.store.config.branches || {};
    if (plain(data.branch) === "head" || [base, ...guarded].some((one) => one && plain(one) === plain(data.branch))) {
      const why = `${kind} names branch ${data.branch}, the base, a protected branch or HEAD: report the story's own branch`;
      return { why, ask: `${why}, or report BLOCKED without the fact line` };
    }
    const brief = briefBranch(ctx, id, role);
    if (brief && data.branch && brief !== data.branch) {
      const why = `${kind} names branch ${data.branch}, the brief says ${brief}`;
      return { why, ask: `${why}; report the branch the brief names` };
    }
    // #1225: with no brief to name it, a built line may not claim another open story's branch
    const list = kind === "built" && !brief && ctx.store.read();
    const item = list && list.items.find((one) => one.id === id);
    const taken = item && require("./links").takenBranch(list.items, item, data.branch, ctx.store.config);
    if (taken) return { why: taken, ask: `${taken}; report your own story's branch` };
    if (kind === "built") return proofOf(ctx, { id, role, commit: data.commit, branch: data.branch, part: data.part, message });
    if (require("../hooks/agents-status-lib").isTiny(ctx, id)) return {};
    return testsProblem(ctx, data);
  } catch (error) { return { why: `${kind} unreadable: ${error.message}`, ask: null }; }
}

/** Why the hand-back `message` is refused, or null: a fact line that fails the validator, or a first line DONE claiming built with no proof */
function refusal(ctx, { id, role, message }) {
  if (!id) return null;
  const parsed = parseReport(message, role);
  const asks = parsed.facts.map((one) => factProblem(ctx, id, role, one, message).ask).filter(Boolean);
  if (asks.length) return asks.join("; ");
  const built = parsed.facts.some((one) => one.kind === "built") || parsed.bad.some((one) => one.kind === "built");
  if (built || !saysDone(String(message ?? "").trimStart())) return null;
  return proofOf(ctx, { id, role, message }).ask || null;
}

module.exports = { factProblem, refusal };
