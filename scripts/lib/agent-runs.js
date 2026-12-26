// The agent run log (value 1): one row per agent's end in <state>/runs.jsonl (kind "agent":
// role, story, time, tokens, outcome). Display only: no gate reads it. The state folder is writable by agents, so every
// value is validated on read and write; a bad line is skipped, never set aside. Tests: test/lib/switch-part-d-log.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { withLock, writeText } = require("./artifacts");
const { retainRuns } = require("./retention");

const MAX_FILE = 50 * 1024 * 1024;
const MAX_LINE = 4 * 1024 * 1024;
const CAP = 1e12;
const OUTCOMES = ["DONE_WITH_CONCERNS", "DONE", "BLOCKED", "APPROVED", "CHANGES", "PARTIAL", "NEEDS_CONTEXT", "GREEN", "RED"];
const FIELDS = { input: "input_tokens", output: "output_tokens", cacheRead: "cache_read_input_tokens", cacheWrite: "cache_creation_input_tokens" };

const roleOk = (role) => (typeof role === "string" && /^[\w.-]{1,40}$/.test(role) && !role.includes("..") ? role : "unknown");
const outcomeOf = (report) => OUTCOMES.find((word) => new RegExp(`^${word}(?![A-Za-z0-9_])`).test(String(report || ""))) || "ended";
const LINE = 200;
/** The report's first line, as kept and as read back; anything else is dropped */
const firstLine = (text) => (typeof text === "string" ? text.trim().split(/\r?\n/)[0].slice(0, LINE) : "") || undefined;
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? Math.min(value, CAP) : 0);

/** The file as a regular file under <claude config>/projects with no link on the way, else null */
function trusted(file, env = process.env) {
  if (typeof file !== "string" || !file.endsWith(".jsonl") || file.includes("\0")) return null;
  try {
    const projects = path.resolve(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
    const rel = path.relative(projects, path.resolve(file));
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > MAX_FILE) return null;
    return fs.realpathSync.native(file) === path.join(fs.realpathSync.native(projects), rel) ? file : null;
  } catch { return null; }
}

/** Pure: the token sums of transcript lines, one usage per message id (the last wins); null when no line has usage */
function sumUsage(lines) {
  const byId = new Map();
  lines.forEach((line, i) => {
    let entry;
    try { entry = JSON.parse(line); } catch { return; }
    const usage = entry?.message?.usage;
    if (usage && typeof usage === "object") byId.set(typeof entry.message.id === "string" ? entry.message.id : `#${i}`, usage);
  });
  if (!byId.size) return null;
  const sums = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const usage of byId.values()) for (const [key, name] of Object.entries(FIELDS)) sums[key] = Math.min(CAP, sums[key] + count(usage[name]));
  return sums;
}

/** The tokens of an agent's transcript, or null (no readable transcript); never throws */
function tokensOf(file, env = process.env) {
  const safe = trusted(file, env);
  if (!safe) return null;
  const lines = [];
  let handle;
  try {
    handle = fs.openSync(safe, "r");
    const chunk = Buffer.alloc(1 << 20);
    let rest = "";
    let skipping = false;
    let total = 0;
    for (let n; (n = fs.readSync(handle, chunk, 0, chunk.length, null)) > 0;) {
      total += n;
      if (total > MAX_FILE) return null;
      const parts = (rest + chunk.toString("utf8", 0, n)).split("\n");
      rest = parts.pop();
      for (const part of parts) { if (!skipping && part.length <= MAX_LINE) lines.push(part); skipping = false; }
      if (rest.length > MAX_LINE) { rest = ""; skipping = true; }
    }
    if (rest && !skipping) lines.push(rest);
    return sumUsage(lines);
  } catch { return null; } finally { if (handle !== undefined) try { fs.closeSync(handle); } catch { /* closed */ } }
}

/** Tolerant read: the parsing rows of the file, a bad line skipped */
function readRows(file) {
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { return []; }
  return text.split(/\r?\n/).filter(Boolean).flatMap((line) => { try { const row = JSON.parse(line); return row && typeof row === "object" ? [row] : []; } catch { return []; } });
}

/** Appends the agent's row; `input` is the SubagentStop payload, `mine` the agents list entry (or null) */
function appendAgentRun({ state, config }, { input, mine, story, report, plain, now = Date.now(), env = process.env }) {
  const file = path.join(state, "runs.jsonl");
  const since = Date.parse(mine?.since);
  const row = { kind: "agent", role: roleOk(mine?.role || input.agent_type), story: Number.isSafeInteger(story) && story > 0 ? story : null,
    agentId: typeof input.agent_id === "string" ? input.agent_id.replace(/[^\w.-]/g, "").slice(0, 60) : null,
    at: new Date(now).toISOString(), seconds: Number.isFinite(since) && since <= now ? Math.round((now - since) / 1000) : null,
    tokens: tokensOf(input.agent_transcript_path, env), outcome: outcomeOf(report), line: firstLine(report), ...(plain ? { plain } : {}) };
  withLock(file, () => writeText(file, [...retainRuns(readRows(file), { ...(config?.state || {}), now }), row].map((one) => `${JSON.stringify(one)}\n`).join("")), { timeoutMs: 3000 });
  return row;
}

/** The agent rows that pass validation, newest first (the Runs page) */
function readAgentRuns(state, now = Date.now(), limit = 50) {
  return readRows(path.join(state, "runs.jsonl")).filter((row) => row.kind === "agent" && Number.isFinite(Date.parse(row.at))
    && !(row.role === "unknown" && !row.tokens && row.seconds == null)) // the host's own helper, not an agent
    .map((row) => ({ ...row, line: firstLine(row.line), at: new Date(Math.min(Date.parse(row.at), now)).toISOString() })).reverse().slice(0, limit);
}

module.exports = { trusted, appendAgentRun, readAgentRuns, tokensOf, sumUsage, outcomeOf, roleOk };
