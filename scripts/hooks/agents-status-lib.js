// Helpers of the agents-status hook (it stays under 260 lines): the builder's saved hand-off and the head of its branch
// for the built fact, the story an agent works on, and the retro intake's signals (#395): collected in ctx.problems while the hook decides, written in
// one `store.change` with a 2000 ms lock deadline when it is done, so a held lock never delays or changes its exit code.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");

const HOOK = "agents-status";
const STALE_MS = 12 * 3600000;
const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The agents' list changed under its lock; change(entries) → the new list, or null to leave it; entries over 12 h dropped */
function edit(ctx, change) {
  return withLock(ctx.agentsFile, () => {
    const read = readJson(ctx.agentsFile, [], { warn: () => {} });
    const entries = Array.isArray(read) ? read : [];
    const next = change(entries);
    if (next) writeJson(ctx.agentsFile, next.filter((entry) => ctx.now - Date.parse(entry.since || 0) < STALE_MS));
    return entries;
  });
}

const failed = (ctx, error) => { try { ctx.store.record({ kind: "hook-failed", by: "hook", data: { hook: HOOK, error: String(error?.message || error).slice(0, 300) } }, { reconcile: false }); } catch (lost) { process.stderr.write(`trickster: hook failure not recorded: ${lost.message}\n`); } };

function fact(ctx, id, kind, data) {
  const done = ctx.store.record({ story: String(id), kind, by: "hook", data });
  if (done.error) failed(ctx, `${kind} for #${id}: ${done.error}`);
}

const entryFor = (role, story, since, more = {}) => ({ role, job: clip(`#${story.id} ${story.title || ""}`, 40), since, ...more });

/** The entry of an agent: by its id, else the oldest of its role nobody claimed yet; a cloud session's entry is never a local agent's (#386) */
const entryOf = (entries, input) => entries.find((entry) => !entry.cloud && input.agent_id && entry.agentId === input.agent_id)
  || entries.find((entry) => !entry.cloud && entry.role === input.agent_type && !entry.agentId);

const jobId = (job) => Number(/^#(\d+)(?!\d)/.exec(String(job ?? ""))?.[1]) || null;

/** The story of this agent's own last fact, or null */
function ownStory(input, ctx) {
  const { facts } = require("../story/facts").readFacts(ctx.store.factsFile);
  return facts.findLast((one) => one.story && input.agent_id && one.data?.agentId === input.agent_id)?.story || null;
}

/** The story of an agent with no entry, from the facts: its own id's last fact, else its role's last start never stopped */
function storyOfAgent(input, ctx) {
  const own = ownStory(input, ctx);
  if (own) return own;
  const { facts } = require("../story/facts").readFacts(ctx.store.factsFile);
  const at = facts.findLastIndex((one) => one.kind === "agent-started" && one.data?.role === input.agent_type);
  if (at < 0) return null;
  const stopped = facts.slice(at + 1).some((later) => later.story === facts[at].story && later.kind === "agent-stopped");
  return stopped ? null : facts[at].story;
}

/** The story's number of an agent: its entry's job, else the facts */
const storyId = (mine, input, ctx) => Number(String((mine ? jobId(mine.job) : storyOfAgent(input, ctx)) ?? "").replace(/^[a-z]-/, "")) || null;

/** The builder's saved hand-off as the built fact carries it (status, branch, tests); none: nothing */
function handoffOf(id, ctx) {
  const saved = readJson(path.join(ctx.store.dir, "handoffs", `${id}.json`), null, { warn: () => {} });
  return saved ? { handoff: { status: saved.status, branch: saved.branch, tests: saved.tests } } : {};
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
const changesBefore = (ctx, id, role) => (ctx.store.read().items.find((one) => one.id === id)?.log || []).filter((entry) => entry.type === "report" && entry.role === role && entry.verdict === "CHANGES" && entry.sha).length; // a verdict entry carries its sha; the stop's plain report of the same words does not count twice

/** The collected signals written in one change; never throws, never changes the hook's exit code */
function flush(ctx) {
  const list = ctx.problems || [];
  ctx.problems = [];
  if (list.length) try { require("../story/retro-log").recordProblems(ctx.store, list, { lockMs: 2000 }); } catch (error) { process.stderr.write(`retro entry not recorded: ${error.message}\n`); }
}

/** The story is on the tiny route */
const isTiny = (ctx, id) => ctx.store.read().items.find((one) => one.id === id)?.route?.path === "tiny";

/** Check the builder's tests-written line against the branch's first own commit. */
function testsProblem(ctx, data, id) {
  if (isTiny(ctx, id)) return null;
  let certified;
  try {
    const { branchCommits, testsFirst } = require("../checks/feature-tests");
    const commits = branchCommits(ctx.root, ctx.store, data.branch).filter((one) => !one.merge);
    const first = commits[0];
    certified = data.failing > 0 && first?.hash.startsWith(data.commit) && testsFirst(commits, ctx.store.config).tests.includes(first);
  } catch { certified = false; /* an unreadable branch cannot certify tests */ }
  return certified ? null : NEEDS_TESTS;
}

const NEEDS_TESTS = "tests-written needs the branch's first Tests first: commit and failing tests";

/** git's common dir read from disk: the main conversation's every tool use asks, so no program starts (test/unit/budgets.test.js) */
function commonDir(root) {
  for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
    const dot = path.join(dir, ".git");
    if (fs.existsSync(dot)) {
      if (fs.statSync(dot).isDirectory()) return dot;
      const own = path.resolve(dir, fs.readFileSync(dot, "utf8").replace(/^gitdir:/, "").trim());
      const common = path.join(own, "commondir");
      return fs.existsSync(common) ? path.resolve(own, fs.readFileSync(common, "utf8").trim()) : own;
    }
    if (path.dirname(dir) === dir) throw new Error("not in a git checkout");
  }
}

/** The fact lines waiting for a session's main conversation (agents-status-recover.js writes and hands them out) */
const queueOf = (dir, session) => path.join(dir, `untold-facts-${/^[\w-]+$/.test(session || "") ? session : "no-session"}.jsonl`);

module.exports = { commonDir, queueOf, HOOK, clip, edit, failed, fact, entryFor, entryOf, ownStory, jobId, storyOfAgent, storyId, handoffOf, problem, rounds, changesBefore, flush, testsProblem, isTiny };
