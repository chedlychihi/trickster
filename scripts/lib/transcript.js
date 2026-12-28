// A Claude Code session transcript (one JSONL per session at <root>/projects/<folder>/<session-id>.jsonl): finding it
// and reading its turns ("Locating the transcript", "Extraction"). Shared by
// `story learn`, later #26 and #269. A line that does not parse is skipped; a missing field is no error.
// Tests: test/lib/watch-and-learn-lib.test.js, test/story/watch-and-learn.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { StringDecoder } = require("node:string_decoder");
const { notTheUser } = require("./not-the-user");
const { mainCheckout } = require("./main-checkout");

/** Claude Code's folder name for a project path: every character outside [A-Za-z0-9] becomes - */
const folderName = (dir) => String(dir).replace(/[^A-Za-z0-9]/g, "-");
const real = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } };
const isFile = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };

/** The newest *.jsonl of a folder changed at or after `since` (ms), or null */
function newest(dir, since) {
  let best = null;
  let names = [];
  try { names = fs.readdirSync(dir).filter((name) => name.endsWith(".jsonl")); } catch { return null; } // no such folder
  for (const name of names) {
    try {
      const mtime = fs.statSync(path.join(dir, name)).mtimeMs;
      if (mtime >= since && (!best || mtime > best.mtime)) best = { file: path.join(dir, name), mtime };
    } catch { /* removed meanwhile */ }
  }
  return best?.file ?? null;
}

/**
 * The session's transcript: the flag; else the path guided-collab recorded for this cwd (<state>/transcript-path.json);
 * else the newest *.jsonl of the cwd's folder, then of the main checkout's, changed since `since`. null: none.
 */
function locate({ flag, cwd = process.cwd(), state, since, env = process.env }) {
  if (flag) return isFile(flag) ? flag : null;
  if (state) {
    let map = {};
    try { map = JSON.parse(fs.readFileSync(path.join(state, "transcript-path.json"), "utf8")) || {}; } catch { map = {}; } // best-effort path hint: fall back to scanning session folders
    const here = real(cwd);
    const entry = Object.entries(map).find(([key]) => real(key) === here)?.[1];
    if (entry?.path && isFile(entry.path)) return entry.path;
  }
  const projects = path.join(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
  const main = mainCheckout(cwd);
  for (const dir of [cwd, real(cwd), ...(main ? [main, real(main)] : [])]) {
    const found = newest(path.join(projects, folderName(dir)), since);
    if (found) return found;
  }
  return null;
}

/** Every line of a file, read in 1 MB chunks (a transcript can be large). A line longer than `max` is never held:
 * its bytes go to `dropped` */
function* lines(file, { start = 0, end = Infinity, complete = false, max = Infinity, dropped } = {}) {
  const handle = fs.openSync(file, "r");
  const chunk = Buffer.alloc(1 << 20);
  const decoder = new StringDecoder("utf8"); // a letter split across two chunks stays whole
  let rest = "", skipped = 0; // bytes so far of a line being dropped
  try {
    for (let read; start < end && (read = fs.readSync(handle, chunk, 0, Math.min(chunk.length, end - start), start)) > 0;) {
      start += read;
      const parts = (rest + decoder.write(chunk.subarray(0, read))).split("\n");
      rest = parts.pop();
      for (const part of parts) {
        if (!skipped && part.length <= max) { yield part; continue; }
        dropped?.(skipped + Buffer.byteLength(part));
        skipped = 0;
      }
      if (skipped || rest.length > max) { skipped += Buffer.byteLength(rest); rest = ""; }
    }
    if (rest && !complete) yield rest;
  } finally { fs.closeSync(handle); }
}

const SKIPPED = /^(?:<command-name>|<command-message>|<command-args>|<local-command|\[Request interrupted by user)/;

/** The text of a message line (the user's or an agent's report), or null (a tool result, a sidechain, meta, a summary, a wrapper) */
function messageText(entry) {
  if (entry.isSidechain || entry.isMeta || entry.isCompactSummary) return null;
  const content = entry.message?.content;
  const blocks = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content : [];
  if (blocks.some((block) => block?.type === "tool_result")) return null;
  const text = blocks.filter((block) => block?.type === "text" && typeof block.text === "string")
    .map((block) => block.text).filter((one) => !one.trimStart().startsWith("<system-reminder>")).join("\n").trim();
  return !text || SKIPPED.test(text) ? null : text;
}

/** The text the user typed in a user line, or null (as messageText, and not an agent's report) */
function userText(entry) {
  const text = messageText(entry);
  return text && !notTheUser(text) ? text : null;
}

/**
 * The replies of the main conversation (#339): all its text between two messages, as { kind: "user"|"report", words },
 * kind of the message before; an empty reply is none. Counts only: the text is not kept.
 */
function replies(file) {
  const found = [];
  let kind = null;
  let words = 0;
  const close = () => { if (kind && words > 0) found.push({ kind, words }); words = 0; };
  for (const line of lines(file)) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; } // a torn or foreign line
    if (entry?.type === "user") {
      const text = messageText(entry);
      if (text === null) continue;
      close();
      kind = notTheUser(text) ? "report" : "user";
    } else if (entry?.type === "assistant" && !entry.isSidechain) {
      const content = entry.message?.content;
      const blocks = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content : [];
      for (const block of blocks) if (block?.type === "text" && typeof block.text === "string") words += block.text.split(/\s+/).filter(Boolean).length;
    }
  }
  close();
  return found;
}

/**
 * The turns of a transcript in order: { role: "user"|"assistant", text, at (ms or null), prompt (the user typed it) }.
 * A tool call is its name inside the turn before ("[Bash]"); tool results and lines without text are no turns.
 */
function readTurns(file) {
  const turns = [];
  for (const line of lines(file)) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; } // a torn or foreign line
    const at = Date.parse(entry?.timestamp) || null;
    if (entry?.type === "user") {
      const text = userText(entry);
      if (text) turns.push({ role: "user", text, at, prompt: true });
    } else if (entry?.type === "assistant" && !entry.isSidechain) {
      const content = entry.message?.content;
      const blocks = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content : [];
      const text = blocks.filter((block) => block?.type === "text" && typeof block.text === "string").map((block) => block.text).join("\n").trim();
      const tools = blocks.filter((block) => block?.type === "tool_use" && block.name).map((block) => `[${block.name}]`).join(" ");
      if (text) turns.push({ role: "assistant", text: tools ? `${text} ${tools}` : text, at, prompt: false });
      else if (tools && turns.length) turns[turns.length - 1].text += ` ${tools}`;
    }
  }
  return turns;
}

module.exports = { folderName, lines, locate, readTurns, replies, userText };
