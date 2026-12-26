// #1001 (docs/specs/fact-recording.md Part B): the hand-back cap and the evidence `story refact` reads.
const fs = require("node:fs");
const path = require("node:path");
const lib = require("./agents-status-lib");

const evidenceFile = (ctx) => { const dir = require("../lib/main-checkout").trustDir(ctx.root, { exec: lib.commonDir }); return dir && path.join(dir, "report-lines.jsonl"); };
const rowsOf = (file) => { try { return fs.readFileSync(file, "utf8").split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } }); } catch { return []; } };
const linesOf = (text) => String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/** Last 8 lines per story, each with its report's status word and `open` answer (#1293), none older than 14 days. shortcut: no lock; upgrade if two stops race */
function keep(ctx, id, agentId, lines, { first, open }) {
  const status = /^\W*(\w+)/.exec(first || "")?.[1];
  try {
    const file = evidenceFile(ctx), story = String(id);
    const fresh = [...new Set(lines)].slice(-8).map((line) => ({ story, agentId: String(agentId || ""), at: new Date(ctx.now).toISOString(), line: line.slice(0, 300), status, open }));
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
  return once(ctx, id, `asked for the "Not run:" line (${agentId})`, NOT_RUN);
}

/** #1386 value 4: a hand-back saying built, its tests-written fact needed and neither stored nor in the report, is asked once */
function testsLineAsk(ctx, { id, role, agentId, message }) {
  if (!id || role !== "builder") return null;
  try {
    const { facts } = require("../story/fact-lines").parseReport(message, role);
    const claim = facts.find((one) => one.kind === "built");
    if (facts.some((one) => one.kind === "tests-written") || (!claim && !require("./built-gate").saysDone(String(message ?? "").trimStart()))) return null;
    const story = ctx.store.read().items.find((one) => one.id === id);
    const branch = claim?.data.branch || story?.link?.branch;
    if (!branch) return null;
    const { inspectFeatureTests, onlyUnrecorded, branchCommits, testsFirst } = require("../checks/feature-tests");
    if (!onlyUnrecorded(inspectFeatureTests(ctx.root, ctx.store, { ...story, link: { ...story.link, branch } }, { factBranch: branch }))) return null;
    const commit = testsFirst(branchCommits(ctx.root, ctx.store, branch), ctx.store.config).tests[0].hash;
    return once(ctx, id, `asked for the tests-written line (${agentId})`, `The report says built with no tests-written fact: add "fact: tests-written branch=${branch} commit=${commit} failing=<n>" before the built line, then report again`);
  } catch (error) { lib.failed(ctx, error); return null; }
}

/** `text` the first time `mark` is not yet on the story's log, else null */
function once(ctx, id, mark, text) {
  if ((ctx.store.read().items.find((one) => one.id === id)?.log || []).some((one) => one.type === "note" && one.text === mark)) return null;
  const { logEntry } = require("../story/management");
  const done = ctx.store.change((list) => require("../story/stories").withItem(list, String(id), (item) => logEntry(item, "note", mark, { by: "hook", now: ctx.now }), { now: ctx.now }));
  return done.error ? null : text; // unrecorded it could be asked forever
}

const real = (file) => { try { return fs.realpathSync.native(file); } catch { const up = path.dirname(file); return up === file ? file : path.join(real(up), path.basename(file)); } };
const gone = (file) => { try { fs.statSync(file); return false; } catch (error) { return error.code === "ENOENT"; } };

/** #1190: a report naming a hand-off file that does not exist is asked for it, once; only an absolute path outside the main checkout */
function handoffAsk(ctx, { id, agentId, message }) {
  if (!id) return null;
  const main = require("../lib/main-checkout").mainCheckout(ctx.root, { exec: lib.commonDir });
  const absolute = process.platform === "win32" ? /^[A-Za-z]:[\\/]/ : /^\//;
  const file = [...String(message ?? "").matchAll(/`([^`\n]+)`|([^\s`'"()<>]+)/g)].map((hit) => (hit[1] || hit[2]).replace(/[.,;:]+$/, ""))
    .find((one) => absolute.test(one) && /hand-?off.*\.md$/i.test(one) && gone(one) && !(main && !/^\.\.([\\/]|$)/.test(path.relative(real(main), real(one))) && !path.isAbsolute(path.relative(real(main), real(one)))));
  return file ? once(ctx, id, `asked for the hand-off file (${agentId})`, `The hand-off file ${file} does not exist: write it, or name the right one, then report again`) : null;
}

/** A hand-back → the refusal text (exit 2), or null: it passes, and a cause it passes with is told */
function judge(ctx, { id, role, agentId = role, message }) {
  const check = require("../story/fact-check");
  keep(ctx, id, agentId, linesOf(message).slice(-8), { first: linesOf(message)[0], open: require("../story/fact-lines").openOf(message) });
  const unsaid = [notRunAsk(ctx, { id, role, agentId, message }), handoffAsk(ctx, { id, agentId, message }), testsLineAsk(ctx, { id, role, agentId, message })].filter(Boolean).join("; ") || null;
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
