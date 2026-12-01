// Helpers of the agents-status hook (it stays under 260 lines): the builder's saved hand-off and the head of its branch
// for the built fact, and the retro intake's signals (#395): collected in ctx.problems while the hook decides, written in
// one `store.change` with a 2000 ms lock deadline when it is done, so a held lock never delays or changes its exit code.
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { readJson } = require("../lib/artifacts");

/** The builder's saved hand-off as the built fact carries it (status, branch, tests); none: nothing */
function handoffOf(id, ctx) {
  const saved = readJson(path.join(ctx.store.dir, "handoffs", `${id}.json`), null, { warn: () => {} });
  return saved ? { handoff: { status: saved.status, branch: saved.branch, tests: saved.tests } } : {};
}

/** The head commit of the branch the story's agent was started on (the card's brief names it), or null when none is known or it does not resolve */
function branchHead(ctx, id) {
  const { facts } = require("../story/facts").readFacts(ctx.store.factsFile);
  const branch = facts.findLast((one) => one.kind === "agent-started" && Number(String(one.story).replace(/^[a-z]-/, "")) === id && one.data?.branch)?.data.branch;
  if (!branch || !/^[\w./][\w./-]*$/.test(branch)) return null;
  try { return { branch, head: execFileSync("git", ["rev-parse", "--verify", "--quiet", `${branch}^{commit}`], { cwd: ctx.root, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).trim() }; } catch { return null; }
}

/** A signal waiting for the write at the hook's end (story: an id, or null for the session's retro story) */
function problem(ctx, story, signal, subject, evidence) {
  (ctx.problems ||= []).push({ story, signal, subject, cause: `${signal}: ${subject}`, evidence, by: "hook" });
}

/** A reviewer's CHANGES: the second on the story is a review round, the third the round cap ("Round cap", work-router.md); `before`: its earlier CHANGES reports */
function rounds(ctx, id, role, sha, before) {
  if (before >= 2) problem(ctx, id, "round-cap", role, `CHANGES ${before + 1} times on #${id} (sha ${sha}): the findings are still open`);
  else if (before === 1) problem(ctx, id, "review-round", role, `round 2 on #${id}: CHANGES again (sha ${sha})`);
}

/** The CHANGES reports of `role` already on the story's log */
const changesBefore = (ctx, id, role) => (ctx.store.read().items.find((one) => one.id === id)?.log || []).filter((entry) => entry.type === "report" && entry.role === role && entry.verdict === "CHANGES").length;

/** The collected signals written in one change; never throws, never changes the hook's exit code */
function flush(ctx) {
  const list = ctx.problems || [];
  ctx.problems = [];
  if (list.length) try { require("../story/retro-log").recordProblems(ctx.store, list, { lockMs: 2000 }); } catch (error) { process.stderr.write(`retro entry not recorded: ${error.message}\n`); }
}

module.exports = { handoffOf, branchHead, problem, rounds, changesBefore, flush };
