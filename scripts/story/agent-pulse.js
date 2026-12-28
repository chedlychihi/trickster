// The live pulse of agents and background commands (#983): background commands kept in
// <state>/background.json (never in agents-active.json, so they block no ship), what an agent waits on (its latest shell
// call in the call log with no later tool event), and the list lines. Tests: test/story/agent-pulse.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { edit, expiredStart } = require("../hooks/agents-status-lib");

const FILE = "background.json";
const EXPIRE_MS = 2 * 3600000;
const CMD_MAX = 80;
const SHELLS = ["Bash", "PowerShell"];
const WATCH = /^\s*(?:\S*[\\/])?trickster(?:\.\w+)?\s+agents\b.*--watch\b/; // the watch itself is never listed as a running thing

/** A command as stored: secrets scrubbed, one line, cut at 80 characters */
// the repo scrubber plus the space forms it leaves: `--password x`, `-u user:pass`
const FLAG_SECRET = /(--?(?:password|passwd|pass|secret|token|api-?key)\s+|\s-u\s+)\S+/gi;
const runText = (text) => require("../checks/secrets").scrub(String(text ?? "")).replace(FLAG_SECRET, "$1[redacted]").replace(/\s+/g, " ").trim().slice(0, CMD_MAX);

const alive = (rows, now) => (Array.isArray(rows) ? rows : []).filter((row) => now - Date.parse(row.since || 0) < EXPIRE_MS);
const notices = new Map(), NOTICE_KEEP = 4096;
/** Completion notices live in the transcript that started the command, including after its agent stops.
 *  A session's transcript reaches hundreds of MB: only what was added since the last read is read, first from the row's own end. */
function ended(row) {
  if (!row.transcript) return false;
  const key = `${row.transcript}@${row.from ?? 0}`;
  let file;
  try {
    const { size } = fs.statSync(row.transcript);
    let kept = notices.get(key);
    if (!kept || size < kept.at) kept = { at: Math.min(row.from ?? 0, size), rest: "", ids: new Set() };
    if (size > kept.at) {
      file = fs.openSync(row.transcript, "r");
      const part = Buffer.alloc(Math.min(size - kept.at, 1 << 22));
      while (kept.at < size) {
        const got = fs.readSync(file, part, 0, Math.min(part.length, size - kept.at), kept.at);
        if (!got) break;
        const text = kept.rest + part.toString("latin1", 0, got); // ids and states are ASCII; a cut letter does not matter
        for (const [notice] of text.matchAll(/<task-notification>[\s\S]*?<\/task-notification>/g)) {
          const id = /<task-id>([^<]+)<\/task-id>/.exec(notice)?.[1];
          if (id && /<status>(completed|failed|stopped|cancelled)<\/status>/.test(notice)) kept.ids.add(id);
        }
        kept.at += got;
        kept.rest = text.slice(-NOTICE_KEEP); // a notice cut in two by the read
      }
    }
    if (notices.size > 64) notices.clear();
    notices.set(key, kept);
    return kept.ids.has(row.id);
  } catch { return false; } finally { if (file !== undefined) fs.closeSync(file); }
}
const rowsOf = (dir, now = Date.now()) => alive(readJson(path.join(dir, FILE), [], { warn: () => {} }), now).filter((row) => !ended(row));

/** Hide expired starts before the next list write; an agent that stopped by itself stays while its commands run. */
function listed(entry, rows, now = Date.now()) {
  if (!entry || entry.handed || expiredStart(entry, now) || now - (Date.parse(entry.since) || 0) >= 12 * 3600000) return false;
  return !entry.stoppedAt || rows.some((row) => row.agentId && row.agentId === entry.agentId);
}

/** Rows changed under the file's lock; change(rows) → the new rows or null to leave them */
function editRows(dir, change) {
  const file = path.join(dir, FILE);
  return withLock(file, () => {
    const read = alive(readJson(file, [], { warn: () => {} }), Date.now());
    const next = change(read);
    if (next) writeJson(file, next);
  });
}

/** A tool use that starts a background command (Bash with run_in_background) or stops a command or an agent (TaskStop: Claude Code ends the agent's commands with it); true when one started. Never throws */
function note(dir, input, now) {
  try {
    const args = input.tool_input || {};
    // #1256 value 6: the agent is back after a stop with a command listed: that command's row ends here
    const back = (row) => row.stopped && row.agentId === input.agent_id;
    if (input.agent_id && rowsOf(dir, now).some(back)) editRows(dir, (rows) => rows.filter((row) => !back(row)));
    if (input.hook_event_name === "PostToolUseFailure") return false; // a failed stop (any agent, any id) ends nothing
    if (input.tool_name === "TaskStop" && args.task_id) {
      const id = String(args.task_id);
      editRows(dir, (rows) => rows.filter((row) => row.id !== id && row.agentId !== id));
      edit({ agentsFile: path.join(dir, "agents-active.json"), now }, (entries) => entries.filter((entry) => entry.agentId !== id));
      return false;
    }
    const id = input.tool_response?.backgroundTaskId;
    if (!SHELLS.includes(input.tool_name) || !args.run_in_background || !id) return false;
    if (!WATCH.test(args.command || "")) {
      const row = { id: String(id), command: runText(args.command), since: new Date(now).toISOString(), ...(input.session_id ? { session_id: String(input.session_id) } : {}), ...(input.agent_id ? { agentId: String(input.agent_id) } : {}) };
      if (input.transcript_path) {
        row.transcript = String(input.transcript_path);
        row.from = fs.statSync(row.transcript, { throwIfNoEntry: false })?.size ?? 0; // no transcript yet: read from its start
      }
      editRows(dir, (rows) => [...rows.filter((one) => one.id !== row.id), row]);
    }
    return true;
  } catch { return false; }
}

/** The agent stopped: true when a background command of its own is listed (its row is marked, its next event ends it) */
function stoppedWith(dir, agentId, now) {
  const own = (row) => row.agentId === agentId;
  if (!agentId || !rowsOf(dir, now).some(own)) return false;
  editRows(dir, (rows) => rows.map((row) => (own(row) ? { ...row, stopped: true } : row)));
  return true;
}
/** An entry that stopped with a command listed counts as working for `quietMinutes` (0: 10), then as gone */
const gone = (entry, now, quietMinutes) => Boolean(entry.stoppedAt) && minutes(entry.stoppedAt, now) >= (quietMinutes || 10);
/** `gone` by the profile's quietMinutes, read (a git call) only for an entry that stopped */
const goneBy = (root, config) => {
  let quiet;
  return (entry, now) => Boolean(entry.stoppedAt) && gone(entry, now, quiet ??= require("../lib/workflow-mode").profileOf(root, config).quietMinutes);
};

/** One line per gone agent of the running list */
function goneLines(dir, now, quietMinutes) {
  const entries = readJson(path.join(dir, "agents-active.json"), [], { warn: () => {} });
  return (Array.isArray(entries) ? entries : []).filter((entry) => gone(entry, now, quietMinutes))
    .map((entry) => `${entry.role} ${/^#\d+/.exec(String(entry.job))?.[0] || entry.job}: stopped without a report, its command may still run`);
}

/** What the agent waits on: its latest logged shell call, if no tool event of it came after (equal times: the event cleared it) */
function waitsOn(calls, entry) {
  if (!entry.agentId) return null;
  const call = calls.findLast((one) => one.agentId === entry.agentId && one.run);
  return call && Date.parse(call.at) > Date.parse(entry.doingAt || entry.since || 0) ? call.run : null;
}

function callsOf(dir) {
  try { return fs.readFileSync(path.join(dir, require("./call-log").FILE), "utf8").split("\n").filter(Boolean).map((line) => { try { return JSON.parse(line); } catch { return {}; } }); } catch { return []; }
}

const minutes = (iso, now) => Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
const quietFor = (entry, now) => minutes(entry.doingAt || entry.since, now);

/** `builder #12 · Edit: scripts/a.js 12 min ago · waits on: npm test` */
function agentLine(entry, now, waits) {
  const story = /^#(\d+)(?!\d)/.exec(String(entry.job ?? ""))?.[1];
  return `${entry.role} ${story ? `#${story}` : entry.job || ""} · ${entry.doing || "started"} ${quietFor(entry, now)} min ago${entry.stoppedAt ? " · waits for its run" : waits ? ` · waits on: ${waits}` : ""}`.replace(/\s+/g, " ");
}
const rowLine = (row, now) => `${row.command} ${minutes(row.since, now)} min`;

/** The one change to `askedAt`: entries (or rows) of `file` matched by `same` get the time */
function markAsked(file, same, now) {
  withLock(file, () => {
    const read = readJson(file, [], { warn: () => {} });
    if (Array.isArray(read) && read.some(same)) writeJson(file, read.map((one) => (same(one) ? { ...one, askedAt: new Date(now).toISOString() } : one)));
  });
}

module.exports = { note, stoppedWith, gone, goneBy, goneLines, rowsOf, listed, waitsOn, callsOf, agentLine, rowLine, quietFor, minutes, markAsked, runText, FILE, EXPIRE_MS };
