// Helpers of the agents-status hook (it stays under 260 lines): the builder's saved hand-off and the head of its branch
// for the built fact, the story an agent works on, and the retro intake's signals (#395): collected in ctx.problems while the hook decides, written in
// one `store.change` with a 2000 ms lock deadline when it is done, so a held lock never delays or changes its exit code.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");

const HOOK = "agents-status";
const STALE_MS = 12 * 3600000;
const CLAIM_MS = 5 * 60000;
// Imported entries have a pid but no agentId: they are running agents, never unclaimed starts.
const expiredStart = (entry, now) => !entry.agentId && !entry.cloud && !entry.pid && now - Date.parse(entry.since || 0) >= CLAIM_MS;
const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The agents' list changed under its lock; change(entries) → the new list, or null to leave it; expired starts and entries over 12 h dropped */
function edit(ctx, change) {
  return withLock(ctx.agentsFile, () => {
    let broken = false;
    const read = readJson(ctx.agentsFile, [], { warn: () => { broken = true; } });
    const entries = Array.isArray(read) ? read : [];
    const next = change(entries, broken || !Array.isArray(read));
    if (next) writeJson(ctx.agentsFile, next.filter((entry) => ctx.now - Date.parse(entry.since || 0) < STALE_MS && !expiredStart(entry, ctx.now)));
    return entries;
  });
}

// #1534: `note` is the text the hook could not save: kept whole (secrets scrubbed), never retried
const failed = (ctx, error, note) => { try { ctx.store.record({ kind: "hook-failed", by: "hook", data: { hook: HOOK, error: require("../lib/error-line")(error), ...(note && { note: require("../checks/secrets").scrubNote(note) }) } }, { reconcile: false }); } catch (lost) { process.stderr.write(`trickster: hook failure not recorded: ${require("../lib/error-line")(lost)}\n`); } };

function fact(ctx, id, kind, data) {
  if (kind === "built" && saidAlready(ctx, id, data)) return; // #1190: the stop hook may run twice
  const done = ctx.store.record({ story: String(id), kind, by: "hook", data });
  if (done.error) failed(ctx, `${kind} for #${id}: ${done.error}`);
}

/** This agent's built of this commit is recorded, with no start or resume on the story since */
function saidAlready(ctx, id, { agentId, commit }) {
  if (!agentId || !commit) return false;
  const facts = require("../story/facts").readFacts(ctx.store.factsFile).facts.filter((one) => String(one.story).replace(/^[a-z]-/, "") === String(id));
  const at = facts.findLastIndex((one) => one.kind === "built" && one.data?.agentId === agentId && one.data.commit === commit);
  return at >= 0 && !facts.slice(at + 1).some((one) => ["agent-started", "agent-resumed"].includes(one.kind));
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
  if (list.length) try { require("../story/retro-log").recordProblems(ctx.store, list, { lockMs: 2000 }); } catch (error) { process.stderr.write(`retro entry not recorded: ${require("../lib/error-line")(error)}\n`); }
}

/** The story is on the tiny route */
const isTiny = (ctx, id) => ctx.store.read().items.find((one) => one.id === id)?.route?.path === "tiny";

/** The fact lines waiting for a session's main conversation (agents-status-recover.js writes and hands them out) */
const queueOf = (dir, session) => path.join(dir, `untold-facts-${/^[\w-]+$/.test(session || "") ? session : "no-session"}.jsonl`);

/** A line queued for a session's main conversation, under the queue's lock; `later`: no news of its own (a built or merged time) */
function push(dir, session, text, later) {
  const file = queueOf(dir, session);
  withLock(file, () => fs.appendFileSync(file, `${JSON.stringify(later ? { later: text } : text)}\n`));
}

/** The whole queue file, taken: under the same lock, so two sessions never tell a line twice. Without `turn` (a watch),
 *  `later` lines alone stay queued: they end no watch and wake no session */
function take(file, turn) {
  if (!fs.existsSync(file)) return [];
  return withLock(file, () => {
    let lines;
    try {
      lines = fs.readFileSync(file, "utf8").split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
      if (!turn && lines.every((line) => line?.later)) return [];
      fs.rmSync(file, { force: true });
    } catch { return []; }
    return [...new Set(lines.map((line) => line?.later ?? line))];
  });
}

module.exports = { push, take, queueOf, HOOK, CLAIM_MS, expiredStart, clip, edit, failed, fact, entryFor, entryOf, ownStory, jobId, storyOfAgent, storyId, handoffOf, problem, rounds, changesBefore, flush, isTiny };
