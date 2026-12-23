// #1001 (docs/specs/fact-recording.md Part B): the hand-back cap and the evidence `story refact` reads.
const fs = require("node:fs");
const path = require("node:path");
const lib = require("./agents-status-lib");

const evidenceFile = (ctx) => { const dir = require("../lib/main-checkout").trustDir(ctx.root, { exec: lib.commonDir }); return dir && path.join(dir, "report-lines.jsonl"); };
const rowsOf = (file) => { try { return fs.readFileSync(file, "utf8").split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } }); } catch { return []; } };
const linesOf = (text) => String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/** Last 8 lines per story, none older than 14 days. shortcut: no lock; upgrade if two stops race */
function keep(ctx, id, agentId, lines) {
  try {
    const file = evidenceFile(ctx), story = String(id);
    const fresh = [...new Set(lines)].slice(-8).map((line) => ({ story, agentId: String(agentId || ""), at: new Date(ctx.now).toISOString(), line: line.slice(0, 300) }));
    const old = rowsOf(file).filter((row) => row?.line && ctx.now - Date.parse(row.at) < 12096e5 && !fresh.some((one) => one.agentId === row.agentId && one.line === row.line));
    const mine = [...old.filter((row) => row.story === story), ...fresh].slice(-8);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, [...old.filter((row) => row.story !== story), ...mine].map((row) => JSON.stringify(row)).join("\n") + "\n");
  } catch (error) { lib.failed(ctx, error); } // evidence helps, never blocks
}

/** A refusal note on the story's log, with a finding when the hand-back passed the line */
function logCause(ctx, id, agentId, cause, passed) {
  const { logEntry } = require("../story/management");
  const at = { by: "hook", now: ctx.now };
  ctx.store.change((list) => require("../story/stories").withItem(list, String(id), (item) => {
    const note = logEntry(item, "note", `fact line refused (${agentId}): ${cause}`.slice(0, 300), at);
    return passed && !note.error ? logEntry(note.item, "finding", `fact line not recorded, the hand-back passed it: ${cause}`.slice(0, 300), { ...at, fields: { sha: "none" } }) : note;
  }, { now: ctx.now }));
}

const SAYS_NOT_RUN = /^[ \t*-]*Not run:[ \t]*\S/mi;
const NOT_RUN = 'The report does not say what it did not run: add, before "probe:", the line "Not run: <test files or lanes>: <why>" or "Not run: none", then report again';

/** #1208: a builder's and a test-writer's hand-back without the line is asked for it, once per agent (a note on the story remembers) */
function notRunAsk(ctx, { id, role, agentId, message }) {
  if (!id || !["builder", "test-writer"].includes(role) || SAYS_NOT_RUN.test(String(message ?? ""))) return null;
  const mark = `asked for the "Not run:" line (${agentId})`;
  if ((ctx.store.read().items.find((one) => one.id === id)?.log || []).some((one) => one.type === "note" && one.text === mark)) return null;
  const { logEntry } = require("../story/management");
  const done = ctx.store.change((list) => require("../story/stories").withItem(list, String(id), (item) => logEntry(item, "note", mark, { by: "hook", now: ctx.now }), { now: ctx.now }));
  return done.error ? null : NOT_RUN; // unrecorded it could be asked forever
}

/** A hand-back → the refusal text (exit 2), or null: it passes, and a cause it passes with is told */
function judge(ctx, { id, role, agentId = role, message }) {
  const check = require("../story/fact-check");
  keep(ctx, id, agentId, linesOf(message).slice(-8));
  const unsaid = notRunAsk(ctx, { id, role, agentId, message });
  const asked = check.refusal(ctx, { id, role, message });
  const cause = asked || require("../story/fact-lines").parseReport(message, role).facts.map((one) => check.factProblem(ctx, id, role, one, message)).find((one) => one.why && !one.ask)?.why;
  if (!cause) return unsaid;
  const mark = `fact line refused (${agentId})`;
  const earlier = (ctx.store.read().items.find((one) => one.id === id)?.log || []).filter((one) => one.type === "note" && String(one.text).startsWith(mark)).length;
  const refused = asked && earlier < 2;
  logCause(ctx, id, agentId, cause, !refused);
  if (refused) return [asked, unsaid].filter(Boolean).join("; ");
  fs.appendFileSync(lib.queueOf(ctx.store.dir, ctx.session.session_id), `${JSON.stringify(`trickster: #${id}'s ${role} fact line was not recorded, its hand-back passed (${cause.slice(0, 300)}); if the line is true: trickster story refact ${id}`)}\n`);
  return unsaid;
}

/** The text a card refusal adds: the story's last refusal note, or "" */
const lastRefusal = (item) => { const note = (item.log || []).findLast((one) => one.type === "note" && String(one.text).startsWith("fact line refused")); return note ? ` (last fact line: ${note.text})` : ""; };

module.exports = { judge, keep, rowsOf, linesOf, evidenceFile, logCause, lastRefusal };
