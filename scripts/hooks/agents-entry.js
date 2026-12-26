// #1172 values 21 and 23, for agents-status.js: which entry of the running list an agent's event takes, and the report its
// hand-back leaves on that entry. Tests: test/story/gaps-run-22-12-loops.test.js, gaps-run-22-12-starts.test.js.
const fs = require("node:fs");
const path = require("node:path");
const lib = require("./agents-status-lib");
const { briefOf, briefFields } = require("./agents-status-recover");
const { linesOf, openOf, factLines, strayOf, findingsOf, gapLinesOf, gapsOf } = require("../story/fact-lines");

const KEPT = ["report", "lines", "handed", "findings", "stray", "callId", "gaps", "open", "refused"];
const drop = (entry) => KEPT.forEach((key) => delete entry[key]);
const firstLine = (text) => lib.clip(String(text || "").split("\n").find((line) => line.trim()) || "", 200);

/** The event's entry: its own by id, else the unclaimed one of its role with its brief's story and `Lens:` line.
 *  → { mine } (null: none), or { mine: null, wait: true }: the brief is not on disk and it could be any of several */
function find(entries, input, ctx) {
  const claimed = entries.find((entry) => !entry.cloud && input.agent_id && entry.agentId === input.agent_id);
  if (claimed) return { mine: claimed };
  if (lib.ownStory(input, ctx)) return { mine: null }; // an agent the facts know never takes another's unclaimed entry
  const waiting = entries.filter((entry) => !entry.cloud && entry.role === input.agent_type && !entry.agentId);
  if (!waiting.length) return { mine: null };
  const brief = briefOf(input, ctx);
  if (typeof brief !== "string") {
    const several = brief === null && new Set(waiting.map((entry) => `${lib.jobId(entry.job)}|${entry.lens || ""}`)).size > 1;
    return several ? { mine: null, wait: true } : { mine: waiting[0] };
  }
  const id = require("./agent-gates").storyIn(brief, ctx.store.read().items, { done: true }).story?.id ?? null;
  const lens = briefFields(brief, id).lens;
  return { mine: waiting.find((entry) => lib.jobId(entry.job) === id && (id === null || entry.lens === lens)) || null };
}

/** `trickster verdict` has no transcript: the entry with the agent's id; else, for an agent the facts know, its own story and its
 *  own recorded lens; else find() with no brief, then the running starts of its role.
 *  → { ref, lens, mine }; null: it could be either of two, or nothing made for this agent says its lens */
function pick(entries, input, ctx) {
  const claimed = entries.find((entry) => !entry.cloud && input.agent_id && entry.agentId === input.agent_id);
  const own = claimed ? null : lib.ownStory(input, ctx);
  const { mine, wait } = claimed ? { mine: claimed } : own ? {} : find(entries, input, { ...ctx, brief: null });
  if (wait || mine?.lensUnknown) return null;
  if (mine) return { ref: /^#((?:[a-z]-)?\d+)(?!\d)/.exec(String(mine.job))?.[1], lens: mine.lens || null, mine };
  const { facts } = require("../story/facts").readFacts(ctx.store.factsFile);
  if (own) {
    const said = facts.findLast((one) => one.data?.agentId === input.agent_id && "lens" in one.data);
    return said ? { ref: own, lens: said.data.lens || null, mine: null } : null;
  }
  const running = facts.filter((one, at) => one.kind === "agent-started" && one.data?.role === input.agent_type
    && !facts.slice(at + 1).some((later) => later.kind === "agent-stopped" && later.story === one.story && later.data?.role === input.agent_type));
  const distinct = [...new Set(running.map((one) => JSON.stringify([one.story, one.data.lens || null])))];
  if (distinct.length > 1) return null;
  const [ref, lens] = distinct.length ? JSON.parse(distinct[0]) : [null, null];
  return { ref, lens, mine: null };
}

/** The hand-back's report onto its entry, in place of an earlier one */
function keep(entry, input) {
  drop(entry);
  const message = input.tool_input?.message, report = firstLine(message);
  if (!report) return;
  const lines = linesOf(message).slice(-8).map((line) => lib.clip(line, 300));
  const stray = strayOf(message)[0];
  const gaps = gapLinesOf(message).slice(0, 8).map((line) => lib.clip(line, 400)); // #1190: their own field
  Object.assign(entry, { agentId: input.agent_id, report, handed: true, open: openOf(message), findings: findingsOf(message) }, gaps.length ? { gaps } : {},
    lines.length ? { lines } : {}, stray ? { stray: lib.clip(stray, 300) } : {}, input.tool_use_id ? { callId: input.tool_use_id } : {});
}

/** Did the hand-back go through (no error result in the agent's transcript)? null: the transcript cannot be read */
function delivered(input, callId) {
  const main = input.transcript_path;
  const file = input.agent_transcript_path
    || (typeof main === "string" && main.endsWith(".jsonl") && /^[\w-]+$/.test(input.agent_id || "") ? path.join(main.slice(0, -6), "subagents", `agent-${input.agent_id}.jsonl`) : null);
  if (!require("../lib/agent-runs").trusted(file)) return null;
  try {
    let last = callId;
    const failed = new Set();
    for (const line of require("../lib/transcript").lines(file)) {
      let row;
      try { row = JSON.parse(line); } catch { continue; }
      for (const block of Array.isArray(row?.message?.content) ? row.message.content : []) {
        if (!callId && block?.type === "tool_use" && block.name === "SubagentHandback") last = block.id;
        if (block?.type === "tool_result" && block.is_error) failed.add(block.tool_use_id);
      }
    }
    return !failed.has(last);
  } catch { return null; }
}

/** At the stop: the kept report counts only when the last message has no fact or verdict line of its own and the hand-back
 *  went through; else it comes off the entry. An unreadable transcript: the main conversation is told its lines */
function settleKept(mine, input, ctx, { id, role }) {
  const kept = settle(mine, input, ctx, { id, role });
  fileGaps(ctx, id, kept ? mine.gaps || [] : gapLinesOf(input.last_assistant_message));
}

/** #1190 (gap-place.md value 2): the report's gaps onto the gaps list, also of an agent without a story; a bad line is a
 *  finding on the story (none: a problem of the session) */
function fileGaps(ctx, id, lines) {
  if (!lines.length) return;
  try {
    const { gaps, bad } = gapsOf(lines);
    const wrong = [...bad.map((one) => `gap line not filed: "${lib.clip(one.line, 150)}": ${one.why}`), ...require("../story/gap-place").file(ctx.store, gaps, ctx.now).map((why) => `gap not filed: ${why}`)];
    for (const text of wrong) {
      if (!id) { lib.problem(ctx, null, "fact-line", "gap", text); continue; }
      ctx.store.change((list) => require("../story/stories").withItem(list, String(id), (item) => (item.log?.some((entry) => entry.text === text) ? { item }
        : require("../story/management").logEntry(item, "finding", text, { by: "hook", now: ctx.now, fields: { sha: "none" } })), { now: ctx.now }));
    }
  } catch (error) { lib.failed(ctx, error); }
}

/** true: the report kept on the entry is the one that counts */
function settle(mine, input, ctx, { id, role }) {
  if (!mine?.report) return false;
  const through = delivered(input, mine.callId);
  const sent = factLines(input.last_assistant_message).length ? false : through;
  if (sent) return true;
  if (sent === null && mine.lines?.length) {
    const text = `trickster: the ${role} agent's handed-back report${id ? ` on #${id}` : ""} was NOT used (its transcript could not be read), nothing of it is recorded; its lines:\n${mine.lines.join("\n")}`;
    fs.appendFileSync(lib.queueOf(ctx.store.dir, ctx.session.session_id), `${JSON.stringify(text)}\n`);
  }
  drop(mine);
  if (through === false) mine.refused = true; // #1386: the harness refused it: the last message takes its saved notes' place
  return false;
}

/** #1256 value 6, "looks finished": a stop without a hand-back or "Processes left: none" while a command of the agent's own is
 *  listed: the entry stays, marked `stoppedAt` */
function stillRuns(mine, input, ctx) {
  delete mine.stoppedAt;
  if (mine.handed || /^\W*Processes left:\s*none/im.test(String(input.last_assistant_message || ""))) return false;
  if (!require("../story/agent-pulse").stoppedWith(ctx.store.dir, input.agent_id, ctx.now)) return false;
  mine.stoppedAt = new Date(ctx.now).toISOString();
  return true;
}

module.exports = { stillRuns, find, pick, keep, drop, firstLine, settleKept };
