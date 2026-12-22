// #1172 value 21, for agents-status.js: which entry of the running list an agent's event takes, and the report its
// hand-back leaves on that entry. Tests: test/story/gaps-run-22-12-loops.test.js, gaps-run-22-12-starts.test.js.
const fs = require("node:fs");
const path = require("node:path");
const lib = require("./agents-status-lib");
const { ownEntry } = require("./agents-status-recover");
const { linesOf, strayOf, findingsOf } = require("../story/fact-lines");

const KEPT = ["report", "lines", "handed", "findings", "stray", "callId"];
const drop = (entry) => KEPT.forEach((key) => delete entry[key]);
const firstLine = (text) => lib.clip(String(text || "").split("\n").find((line) => line.trim()) || "", 200);

/** The event's entry → { mine } (null: none) */
const find = (entries, input, ctx) => ({ mine: ownEntry(entries, input, ctx) });

/** The hand-back's report onto its entry, in place of an earlier one */
function keep(entry, input) {
  drop(entry);
  const message = input.tool_input?.message, report = firstLine(message);
  if (!report) return;
  const lines = linesOf(message).slice(-8).map((line) => lib.clip(line, 300));
  const stray = strayOf(message)[0];
  Object.assign(entry, { agentId: input.agent_id, report, handed: true, findings: findingsOf(message) },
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
  if (!mine?.report) return;
  const sent = linesOf(input.last_assistant_message).length ? false : delivered(input, mine.callId);
  if (sent) return;
  if (sent === null && mine.lines?.length) {
    const text = `trickster: the ${role} agent's handed-back report${id ? ` on #${id}` : ""} was NOT used (its transcript could not be read), nothing of it is recorded; its lines:\n${mine.lines.join("\n")}`;
    fs.appendFileSync(lib.queueOf(ctx.store.dir, ctx.session.session_id), `${JSON.stringify(text)}\n`);
  }
  drop(mine);
}

module.exports = { find, keep, drop, firstLine, settleKept };
